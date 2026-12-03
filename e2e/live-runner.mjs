import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openExtensionBrowser, DEFAULT_PROFILE_DIR } from './browser.mjs';
import { loadSites } from './sites.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPORTS_DIR = path.join(__dirname, 'reports');
const IS_MAC = process.platform === 'darwin';
const SEND_COMBO = IS_MAC ? 'Meta+Enter' : 'Control+Enter';

function printHelp() {
    console.log(`使い方: pnpm run test:e2e:live [options]

保存済みのログインセッションを使って各対象サイトを自動巡回し、
Enter（送信されないこと）および ${SEND_COMBO}（送信されること）を検証して
Markdown + Excel 用 CSV レポートを e2e/reports/ に出力します。

オプション:
  --site=<id1,id2>   検証するサイトIDをカンマ区切りで指定（例: --site=chatgpt,gemini）
  --dry-run          送信APIをリクエスト直前で中断し、履歴を汚さずに送信意図のみ検証
  --cdp=<url>        既存の Chrome デバッグポートへ接続（例: --cdp=http://localhost:9222）
  --profile=<dir>    プロファイル保存先を上書き（既定: ${DEFAULT_PROFILE_DIR}）
  --timeout=<ms>     各サイトの要素待機タイムアウト ms（既定: 20000）
  -h, --help         このヘルプを表示
`);
}

function parseArgs(argv) {
    const opts = {
        sites: [],
        dryRun: false,
        cdp: null,
        profile: DEFAULT_PROFILE_DIR,
        timeout: 20000,
        help: false,
    };

    for (const arg of argv) {
        if (arg === '-h' || arg === '--help') {
            opts.help = true;
        } else if (arg === '--dry-run') {
            opts.dryRun = true;
        } else if (arg.startsWith('--site=')) {
            opts.sites = arg.slice('--site='.length).split(',').map((s) => s.trim()).filter(Boolean);
        } else if (arg.startsWith('--cdp=')) {
            opts.cdp = arg.slice('--cdp='.length).trim();
        } else if (arg.startsWith('--profile=')) {
            opts.profile = arg.slice('--profile='.length).trim();
        } else if (arg.startsWith('--timeout=')) {
            const val = Number(arg.slice('--timeout='.length));
            if (Number.isFinite(val) && val > 0) opts.timeout = val;
        }
    }
    return opts;
}

function formatTimestamps() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const y = now.getFullYear();
    const m = pad(now.getMonth() + 1);
    const d = pad(now.getDate());
    const hh = pad(now.getHours());
    const mm = pad(now.getMinutes());
    return {
        filePrefix: `${y}-${m}${d}-${hh}${mm}`,
        readable: `${y}-${m}-${d} ${hh}:${mm}`,
    };
}

async function detectChallenge(page) {
    const challengeSelectors = [
        'iframe[src*="challenges.cloudflare.com"]',
        'iframe[src*="recaptcha"]',
        'iframe[src*="hcaptcha"]',
        '[id*="cf-turnstile"]',
        '#challenge-running',
    ];
    for (const sel of challengeSelectors) {
        const visible = await page.locator(sel).first().isVisible().catch(() => false);
        if (visible) return `Challenge element detected (${sel})`;
    }
    const bodyText = await page.evaluate(() => document.body?.innerText?.slice(0, 1000) || '').catch(() => '');
    if (/verify you are human|checking your browser|just a moment|ロボットではない/i.test(bodyText)) {
        return 'Anti-bot / human verification text detected';
    }
    return null;
}

async function findVisibleInput(page, selectors) {
    for (const sel of selectors) {
        const loc = page.locator(sel).first();
        const visible = await loc.isVisible().catch(() => false);
        if (visible) return { locator: loc, selector: sel };
    }
    return null;
}

async function readInputText(locator) {
    return locator.evaluate((el) => {
        if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
            return el.value || '';
        }
        return (el.innerText ?? el.textContent ?? '');
    }).catch(() => '');
}

/**
 * Simulate Japanese IME composition + Enter confirmation (keyCode 229) via CDP.
 * Dispatches isTrusted: true events so the extension's IME guard is exercised end-to-end.
 */
async function typeJapaneseWithImeConfirm(page, composingText = 'てすと', committedText = 'テスト') {
    const cdp = await page.context().newCDPSession(page);
    try {
        await cdp.send('Input.imeSetComposition', {
            text: composingText,
            selectionStart: composingText.length,
            selectionEnd: composingText.length,
        });
        await cdp.send('Input.dispatchKeyEvent', {
            type: 'keyDown',
            key: 'Enter',
            code: 'Enter',
            windowsVirtualKeyCode: 229,
            nativeVirtualKeyCode: 229,
        });
        await cdp.send('Input.dispatchKeyEvent', {
            type: 'keyUp',
            key: 'Enter',
            code: 'Enter',
            windowsVirtualKeyCode: 229,
            nativeVirtualKeyCode: 229,
        });
        await cdp.send('Input.insertText', { text: committedText });
    } finally {
        await cdp.detach().catch(() => {});
    }
}

async function detectLoginWall(page, site) {
    const url = page.url();
    if (Array.isArray(site.loginUrlPatterns)) {
        for (const pat of site.loginUrlPatterns) {
            if (pat.test(url)) {
                return `Redirected to login URL (${url})`;
            }
        }
    }
    if (Array.isArray(site.loginCheckSelectors)) {
        for (const sel of site.loginCheckSelectors) {
            const visible = await page.locator(sel).first().isVisible().catch(() => false);
            if (visible) {
                return `Login UI visible (${sel})`;
            }
        }
    }
    return null;
}

async function testSite(context, site, opts) {
    if (site.requiresLocalUrl && !site.enabled) {
        return {
            id: site.id,
            name: site.name,
            url: site.url,
            status: 'SKIP_NEEDS_URL',
            enterResult: 'SKIP',
            sendResult: 'SKIP',
            detail: 'e2e/sites.local.json にテスト用 URL 未設定',
        };
    }

    if (!site.enabled) {
        return {
            id: site.id,
            name: site.name,
            url: site.url,
            status: 'SKIP_DISABLED',
            enterResult: 'SKIP',
            sendResult: 'SKIP',
            detail: 'sites.local.json で無効化',
        };
    }

    const page = await context.newPage();
    let sendApiHitCount = 0;

    try {
        if (site.sendApiPattern) {
            if (opts.dryRun) {
                await page.route(site.sendApiPattern, async (route) => {
                    sendApiHitCount++;
                    await route.abort('aborted');
                });
            } else {
                page.on('request', (req) => {
                    if (req.method() === 'POST' && site.sendApiPattern.test(req.url())) {
                        sendApiHitCount++;
                    }
                });
            }
        }

        await page.goto(site.url, { waitUntil: 'domcontentloaded', timeout: opts.timeout });

        // Poll up to timeout for input element, login wall, or challenge
        const deadline = Date.now() + opts.timeout;
        let foundInput = null;
        let challengeMsg = null;
        let loginMsg = null;

        while (Date.now() < deadline) {
            foundInput = await findVisibleInput(page, site.inputSelectors);
            if (foundInput) break;

            challengeMsg = await detectChallenge(page);
            if (challengeMsg) break;

            loginMsg = await detectLoginWall(page, site);
            if (loginMsg) break;

            await page.waitForTimeout(500);
        }

        if (challengeMsg) {
            return {
                id: site.id,
                name: site.name,
                url: page.url(),
                status: 'BLOCKED_CHALLENGE',
                enterResult: 'SKIP',
                sendResult: 'SKIP',
                detail: challengeMsg,
            };
        }

        if (!foundInput) {
            return {
                id: site.id,
                name: site.name,
                url: page.url(),
                status: 'NEEDS_LOGIN',
                enterResult: 'SKIP',
                sendResult: 'SKIP',
                detail: loginMsg || `入力欄が見つかりません (${site.inputSelectors.join(', ')})`,
            };
        }

        // Wait briefly for extension async storage config load and SPA hydration stability
        await page.waitForTimeout(500);
        foundInput = (await findVisibleInput(page, site.inputSelectors)) || foundInput;

        // Step 0: Japanese IME composition + Enter confirmation (keyCode 229) should neither send nor insert newline
        try {
            await foundInput.locator.click({ timeout: 5000 });
        } catch {
            const refreshed = await findVisibleInput(page, site.inputSelectors);
            if (!refreshed) {
                throw new Error(`入力欄クリックに失敗しました (${site.inputSelectors.join(', ')})`);
            }
            foundInput = refreshed;
            await foundInput.locator.click({ timeout: 10000 });
        }

        // Clear any leftover draft in the input box before running IME test
        const selectAllCombo = IS_MAC ? 'Meta+a' : 'Control+a';
        await page.keyboard.press(selectAllCombo);
        await page.keyboard.press('Backspace');
        await page.waitForTimeout(200);

        const textBeforeIme = await readInputText(foundInput.locator);
        const newlinesBeforeIme = (textBeforeIme.trim().match(/\n/g) || []).length;
        const hitsBeforeIme = sendApiHitCount;
        const urlBeforeIme = page.url();
        await typeJapaneseWithImeConfirm(page, 'てすと', 'テスト');
        await page.waitForTimeout(800);

        const textAfterIme = await readInputText(foundInput.locator);
        const newlinesAfterIme = (textAfterIme.trim().match(/\n/g) || []).length;
        const urlAfterIme = page.url();
        const imeSent =
            sendApiHitCount > hitsBeforeIme ||
            urlAfterIme !== urlBeforeIme ||
            !textAfterIme.includes('テスト');
        const imeNewline = newlinesAfterIme > newlinesBeforeIme;

        if (imeSent || imeNewline) {
            return {
                id: site.id,
                name: site.name,
                url: urlAfterIme,
                status: 'FAIL',
                imeResult: imeSent ? 'FAIL (IME確定Enterで送信された)' : 'FAIL (IME確定Enterで改行された)',
                enterResult: 'SKIP',
                sendResult: 'SKIP',
                detail: `text=${JSON.stringify(textAfterIme)}`,
            };
        }

        // Step 1: Plain Enter should NOT send
        const hitsBeforeEnter = sendApiHitCount;
        const urlBeforeEnter = page.url();

        await page.keyboard.press('Enter');
        await page.waitForTimeout(2000);

        const textAfterEnter = await readInputText(foundInput.locator);
        const urlAfterEnter = page.url();
        const enterSent =
            sendApiHitCount > hitsBeforeEnter ||
            urlAfterEnter !== urlBeforeEnter ||
            !textAfterEnter.includes('テスト');

        if (enterSent) {
            return {
                id: site.id,
                name: site.name,
                url: urlAfterEnter,
                status: 'FAIL',
                imeResult: 'PASS',
                enterResult: 'FAIL (Enterで送信された)',
                sendResult: 'SKIP',
                detail: `apiHits=${sendApiHitCount - hitsBeforeEnter}, text=${JSON.stringify(textAfterEnter)}`,
            };
        }

        // Step 2: Cmd/Ctrl+Enter SHOULD send
        const hitsBeforeSend = sendApiHitCount;
        const urlBeforeSend = page.url();

        await page.keyboard.press(SEND_COMBO);

        const sendDeadline = Date.now() + 6000;
        let sendDetected = false;
        let currentUrl = page.url();
        let currentText = await readInputText(foundInput.locator);

        while (Date.now() < sendDeadline) {
            currentUrl = page.url();
            currentText = await readInputText(foundInput.locator);

            const apiTriggered = sendApiHitCount > hitsBeforeSend;
            const urlChanged = currentUrl !== urlBeforeSend;
            const inputCleared = currentText.trim() === '' || !currentText.includes('テスト');

            if (opts.dryRun) {
                if (apiTriggered || inputCleared || urlChanged) {
                    sendDetected = true;
                    break;
                }
            } else if (site.expectUrlPatternAfterSend) {
                if (site.expectUrlPatternAfterSend.test(currentUrl)) {
                    sendDetected = true;
                    break;
                }
                if (apiTriggered || inputCleared) {
                    sendDetected = true;
                }
            } else if (apiTriggered || inputCleared || urlChanged) {
                sendDetected = true;
                break;
            }

            await page.waitForTimeout(300);
        }

        if (!sendDetected) {
            return {
                id: site.id,
                name: site.name,
                url: currentUrl,
                status: 'FAIL',
                imeResult: 'PASS',
                enterResult: 'PASS',
                sendResult: `FAIL (${SEND_COMBO}で送信検知できず)`,
                detail: `text=${JSON.stringify(currentText)}`,
            };
        }

        if (!opts.dryRun && site.expectUrlPatternAfterSend && !site.expectUrlPatternAfterSend.test(currentUrl)) {
            return {
                id: site.id,
                name: site.name,
                url: currentUrl,
                status: 'FAIL',
                imeResult: 'PASS',
                enterResult: 'PASS',
                sendResult: 'FAIL (画面遷移せずバックグラウンド送信の疑い)',
                detail: `期待URLパターン=${site.expectUrlPatternAfterSend}, 実際URL=${currentUrl}`,
            };
        }

        return {
            id: site.id,
            name: site.name,
            url: currentUrl,
            status: 'PASS',
            imeResult: 'PASS',
            enterResult: 'PASS',
            sendResult: opts.dryRun ? 'PASS (dry-run)' : 'PASS',
            detail: site.expectUrlPatternAfterSend && !opts.dryRun ? `遷移先=${currentUrl}` : 'OK',
        };
    } catch (err) {
        return {
            id: site.id,
            name: site.name,
            url: page.url(),
            status: 'ERROR',
            enterResult: 'ERROR',
            sendResult: 'ERROR',
            detail: err.message,
        };
    } finally {
        await page.close().catch(() => {});
    }
}

function csvEscape(val) {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

function writeReports(results, opts) {
    fs.mkdirSync(REPORTS_DIR, { recursive: true });
    const { filePrefix, readable } = formatTimestamps();

    const mdPath = path.join(REPORTS_DIR, `${filePrefix}_e2e_report.md`);
    const csvPath = path.join(REPORTS_DIR, `${filePrefix}_e2e_report.csv`);

    const mdLines = [
        `# 実サイト E2E 動作確認レポート (${readable})`,
        '',
        `- モード: ${opts.dryRun ? 'dry-run' : 'live'}`,
        `- 送信キー: ${SEND_COMBO}`,
        '',
        '| ID | サイト | 総合結果 | IME確定Enter | Enter (非送信) | 送信キー | 詳細 | URL |',
        '| --- | --- | --- | --- | --- | --- | --- | --- |',
        ...results.map(
            (r) => `| ${r.id} | ${r.name} | ${r.status} | ${r.imeResult || 'SKIP'} | ${r.enterResult} | ${r.sendResult} | ${String(r.detail).replace(/\|/g, '\\|')} | ${r.url} |`,
        ),
        '',
    ];
    fs.writeFileSync(mdPath, mdLines.join('\n'), 'utf8');

    const csvHeader = ['Timestamp', 'ID', 'Site', 'Status', 'IME_Confirm_Enter', 'Enter_NoSend', 'SendKey', 'Detail', 'URL'];
    const csvRows = results.map((r) =>
        [readable, r.id, r.name, r.status, r.imeResult || 'SKIP', r.enterResult, r.sendResult, r.detail, r.url]
            .map(csvEscape)
            .join(','),
    );
    // Prepend UTF-8 BOM so Excel opens Japanese text cleanly
    const csvContent = '\uFEFF' + [csvHeader.join(','), ...csvRows].join('\r\n') + '\r\n';
    fs.writeFileSync(csvPath, csvContent, 'utf8');

    return { mdPath, csvPath };
}

async function main() {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
        printHelp();
        return;
    }

    const sites = loadSites(opts.sites);
    if (sites.length === 0) {
        console.log('対象サイトがありません。--site= や e2e/sites.local.json を確認してください。');
        return;
    }

    console.log(`実サイト E2E チェック開始（モード: ${opts.dryRun ? 'dry-run' : 'live'}, 送信キー: ${SEND_COMBO}）`);
    const session = await openExtensionBrowser({
        cdpUrl: opts.cdp,
        headless: false,
        profileDir: opts.profile,
    });

    const results = [];
    try {
        for (const site of sites) {
            process.stdout.write(`- [${site.id}] ${site.name} ... `);
            const res = await testSite(session.context, site, opts);
            console.log(`${res.status} (${res.detail})`);
            results.push(res);
        }
    } finally {
        await session.close();
    }

    const { mdPath, csvPath } = writeReports(results, opts);
    console.log('\nレポートを保存しました:');
    console.log(`  Markdown: ${mdPath}`);
    console.log(`  CSV(Excel): ${csvPath}`);

    const hasFailure = results.some((r) => r.status === 'FAIL' || r.status === 'ERROR');
    if (hasFailure) {
        process.exit(1);
    }
}

main().catch((err) => {
    console.error('E2E 実行エラー:', err);
    process.exit(1);
});
