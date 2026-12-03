import readline from 'node:readline';
import { openExtensionBrowser, DEFAULT_PROFILE_DIR } from './browser.mjs';
import { loadSites } from './sites.mjs';

function printHelp() {
    console.log(`使い方: pnpm run test:e2e:login [options]

永続テストプロファイルでブラウザを開き、各対象サイトへの初回ログインを行います。
ログインしたセッションはプロファイルに保存され、次回以降の "pnpm run test:e2e:live" で再利用されます。

オプション:
  --site=<id1,id2>   開くサイトIDをカンマ区切りで指定（例: --site=chatgpt,gemini）
  --cdp=<url>        既存の Chrome デバッグポートへ接続（例: --cdp=http://localhost:9222）
  --profile=<dir>    プロファイル保存先を上書き（既定: ${DEFAULT_PROFILE_DIR}）
  -h, --help         このヘルプを表示
`);
}

function parseArgs(argv) {
    const opts = { sites: [], cdp: null, profile: DEFAULT_PROFILE_DIR, help: false };
    for (const arg of argv) {
        if (arg === '-h' || arg === '--help') {
            opts.help = true;
        } else if (arg.startsWith('--site=')) {
            opts.sites = arg.slice('--site='.length).split(',').map((s) => s.trim()).filter(Boolean);
        } else if (arg.startsWith('--cdp=')) {
            opts.cdp = arg.slice('--cdp='.length).trim();
        } else if (arg.startsWith('--profile=')) {
            opts.profile = arg.slice('--profile='.length).trim();
        }
    }
    return opts;
}

function waitForEnter(promptText) {
    return new Promise((resolve) => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        rl.question(promptText, () => {
            rl.close();
            resolve();
        });
    });
}

async function main() {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
        printHelp();
        return;
    }

    const allSites = loadSites(opts.sites);
    const targetSites = opts.sites.length > 0
        ? allSites
        : allSites.filter((s) => s.enabled || !s.requiresLocalUrl);

    if (targetSites.length === 0) {
        console.log('開く対象サイトがありません。--site= や e2e/sites.local.json を確認してください。');
        return;
    }

    console.log(`ブラウザを起動します（プロファイル: ${opts.cdp ? opts.cdp : opts.profile}）`);
    const session = await openExtensionBrowser({
        cdpUrl: opts.cdp,
        headless: false,
        profileDir: opts.profile,
    });

    try {
        const existingPages = session.context.pages();
        for (let i = 0; i < targetSites.length; i++) {
            const site = targetSites[i];
            const page = (i === 0 && existingPages.length > 0)
                ? existingPages[0]
                : await session.context.newPage();

            console.log(`- [${site.id}] ${site.name}: ${site.url}`);
            await page.goto(site.url, { waitUntil: 'domcontentloaded', timeout: 25000 }).catch((err) => {
                console.warn(`  読み込み警告 (${site.id}): ${err.message}`);
            });
        }

        console.log('\n各タブで必要なサイトにログインしてください。');
        console.log('Google ログイン等が Chromium で弾かれる場合は ./e2e/launch-chrome-cdp.sh で通常 Chrome を使えます。');
        await waitForEnter('\nすべてのログインが終わったら Enter キーを押してセッションを保存・終了します... ');
    } finally {
        await session.close();
    }

    console.log('完了しました！次回からは "pnpm run test:e2e:live" で自動検証できます。');
}

main().catch((err) => {
    console.error('ログインセットアップエラー:', err);
    process.exit(1);
});
