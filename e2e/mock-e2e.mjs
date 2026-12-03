import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { assertDistExists, DIST_DIR } from './browser.mjs';

const IS_MAC = process.platform === 'darwin';
const SEND_COMBO = IS_MAC ? 'Meta+Enter' : 'Control+Enter';
const HEADED = process.argv.includes('--headed');

function assert(condition, message) {
    if (!condition) {
        throw new Error(`Assertion failed: ${message}`);
    }
}

function startHttpServer(handler) {
    return new Promise((resolve) => {
        const server = http.createServer(handler);
        server.listen(0, '127.0.0.1', () => {
            const addr = server.address();
            resolve({ server, port: addr.port });
        });
    });
}

function buildIframeInnerHtml() {
    return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Iframe Inner</title></head>
<body>
  <form id="chat-form">
    <textarea id="iframe-textarea" rows="3"></textarea>
    <button id="iframe-send" type="submit">Send</button>
  </form>
  <script>
    window.__sendCount = 0;
    window.__newlineCount = 0;
    const ta = document.getElementById('iframe-textarea');
    ta.addEventListener('input', () => {
      const matches = ta.value.match(/\\n/g);
      window.__newlineCount = matches ? matches.length : 0;
    });
    document.getElementById('chat-form').addEventListener('submit', (e) => {
      e.preventDefault();
      window.__sendCount++;
      ta.value = '';
    });
  </script>
</body>
</html>`;
}

function buildChatGptMockHtml() {
    return `<!doctype html>
<html>
<head>
  <meta charset="utf-8"><title>ChatGPT Mock</title>
  <script>
    // Synchronous <head> script registering a window capture shortcut immediately
    window.__bgSendTriggered = false;
    window.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        window.__bgSendTriggered = true;
      }
    }, true);
  </script>
</head>
<body>
  <form id="composer">
    <div id="prompt-textarea" class="ProseMirror" contenteditable="true"><p><br></p></div>
    <button type="button" data-testid="send-button" aria-label="Send prompt">Send</button>
  </form>
  <script>
    window.__plainEnterLeakCount = 0;
    window.__shiftEnterCount = 0;
    window.__sendCount = 0;

    const editor = document.getElementById('prompt-textarea');
    const sendBtn = document.querySelector('button[data-testid="send-button"]');

    editor.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.shiftKey) {
        window.__shiftEnterCount++;
        const p = document.createElement('p');
        p.textContent = 'line2';
        editor.appendChild(p);
      } else if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey && e.keyCode !== 229 && !e.isComposing) {
        window.__plainEnterLeakCount++;
      }
    });

    sendBtn.addEventListener('click', () => {
      window.__sendCount++;
      history.pushState({}, '', '/c/mock-chat-123');
    });

    window.__chatgptReady = true;
  </script>
</body>
</html>`;
}

function buildGeminiMockHtml() {
    return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Gemini Mock</title></head>
<body>
  <div class="input-area-container">
    <rich-textarea>
      <div class="ql-editor" contenteditable="true"><p id="gemini-p">init</p></div>
    </rich-textarea>
    <button class="send-button" type="button" aria-label="Send message">Send</button>
  </div>
  <script>
    window.__shiftEnterCount = 0;
    window.__plainEnterLeakCount = 0;
    window.__sendEvents = [];

    setTimeout(() => {
      const editor = document.querySelector('.ql-editor');
      const btn = document.querySelector('button.send-button');

      editor.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.shiftKey) {
          window.__shiftEnterCount++;
          const p = document.createElement('p');
          p.textContent = 'next-line';
          editor.appendChild(p);
        } else if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
          window.__plainEnterLeakCount++;
        }
      });

      ['mousedown', 'mouseup', 'click'].forEach((type) => {
        btn.addEventListener(type, () => window.__sendEvents.push(type));
      });

      window.__geminiReady = true;
    }, 50);
  </script>
</body>
</html>`;
}

function buildShadowDomMockHtml() {
    return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Shadow DOM Mock</title></head>
<body>
  <chat-widget id="widget"></chat-widget>
  <script>
    window.__sendCount = 0;
    const host = document.getElementById('widget');
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = \`
      <form id="shadow-form">
        <textarea id="shadow-ta" rows="3"></textarea>
        <button type="submit">Send</button>
      </form>
    \`;
    shadow.getElementById('shadow-form').addEventListener('submit', (e) => {
      e.preventDefault();
      window.__sendCount++;
      shadow.getElementById('shadow-ta').value = '';
    });
  </script>
</body>
</html>`;
}

function buildRichChildDefaultHtml() {
    return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Default Adapter Rich Child Mock</title></head>
<body>
  <form id="default-form">
    <div id="rich-box" contenteditable="true" role="textbox"><p id="child-p">hello</p></div>
    <button type="submit">Send</button>
  </form>
  <script>
    window.__sendCount = 0;
    window.__plainEnterLeakCount = 0;
    document.getElementById('rich-box').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
        window.__plainEnterLeakCount++;
      }
    });
    document.getElementById('default-form').addEventListener('submit', (e) => {
      e.preventDefault();
      window.__sendCount++;
    });
  </script>
</body>
</html>`;
}

async function runScenario(name, fn) {
    process.stdout.write(`▶ ${name} ... `);
    await fn();
    console.log('PASS');
}

async function main() {
    assertDistExists();

    const innerHtml = buildIframeInnerHtml();
    const escapedInnerHtml = JSON.stringify(innerHtml).replace(/<\//g, '<\\/');
    const shadowHtml = buildShadowDomMockHtml();
    const richChildHtml = buildRichChildDefaultHtml();

    const s2 = await startHttpServer((req, res) => {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(innerHtml);
    });

    const s1 = await startHttpServer((req, res) => {
        const url = req.url || '/';
        if (url === '/cross-host') {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(`<!doctype html><html><head><meta charset="utf-8"></head><body>
              <iframe id="cross-frame" src="http://localhost:${s2.port}/iframe-inner"></iframe>
            </body></html>`);
            return;
        }
        if (url === '/shadow') {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(shadowHtml);
            return;
        }
        if (url === '/rich-child') {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(richChildHtml);
            return;
        }
        if (url === '/iframe-inner') {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(innerHtml);
            return;
        }
        if (url === '/same-iframe') {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(`<!doctype html><html><head><meta charset="utf-8"></head><body>
              <iframe id="same-frame" src="/iframe-inner"></iframe>
              <iframe id="blank-frame"></iframe>
              <script>
                const blank = document.getElementById('blank-frame');
                blank.contentDocument.open();
                blank.contentDocument.write(${escapedInnerHtml});
                blank.contentDocument.close();
              </script>
            </body></html>`);
            return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<html><body>ok</body></html>');
    });

    const crossParentUrl = `http://127.0.0.1:${s1.port}/cross-host`;

    const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'ces-mock-e2e-'));
    let context = null;

    try {
        context = await chromium.launchPersistentContext(tmpProfile, {
            channel: 'chromium',
            headless: !HEADED,
            args: [
                `--disable-extensions-except=${DIST_DIR}`,
                `--load-extension=${DIST_DIR}`,
            ],
        });

        let [sw] = context.serviceWorkers();
        if (!sw) {
            sw = await context.waitForEvent('serviceworker', { timeout: 10000 });
        }
        assert(Boolean(sw), 'Extension service worker did not start');

        // Route real origins for adapter-specific testing offline
        await context.route('https://chatgpt.com/*', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'text/html; charset=utf-8',
                body: buildChatGptMockHtml(),
            });
        });
        await context.route('https://gemini.google.com/*', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'text/html; charset=utf-8',
                body: buildGeminiMockHtml(),
            });
        });

        // 1. ChatGPT New Chat mock (window capture beats page background-send shortcut)
        await runScenario(`1. ChatGPT 新規チャット模擬 (${SEND_COMBO} でバックグラウンド送信を阻止 & /c/ 遷移)`, async () => {
            const page = await context.newPage();
            await page.goto('https://chatgpt.com/', { waitUntil: 'load' });
            await page.waitForFunction(() => window.__chatgptReady === true);
            await page.waitForTimeout(200); // allow chrome.storage async config load

            await page.locator('#prompt-textarea').click();

            // IME composition + Enter (keyCode 229) should neither send nor insert Shift+Enter newline
            const cdp = await context.newCDPSession(page);
            await cdp.send('Input.imeSetComposition', { text: 'てすと', selectionStart: 3, selectionEnd: 3 });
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
            await cdp.send('Input.insertText', { text: 'テスト' });
            await cdp.detach();

            const afterIme = await page.evaluate(() => ({
                plainLeak: window.__plainEnterLeakCount,
                shiftCount: window.__shiftEnterCount,
                sendCount: window.__sendCount,
            }));
            assert(afterIme.shiftCount === 0, `IME confirm Enter triggered Shift+Enter (${afterIme.shiftCount})`);
            assert(afterIme.sendCount === 0, `IME confirm Enter accidentally sent (${afterIme.sendCount})`);

            await page.keyboard.press('Enter');

            const afterEnter = await page.evaluate(() => ({
                plainLeak: window.__plainEnterLeakCount,
                shiftCount: window.__shiftEnterCount,
                sendCount: window.__sendCount,
                href: location.pathname,
            }));
            assert(afterEnter.plainLeak === 0, `plain Enter leaked (${afterEnter.plainLeak})`);
            assert(afterEnter.shiftCount === 1, `Shift+Enter newline did not trigger (${afterEnter.shiftCount})`);
            assert(afterEnter.sendCount === 0, `Enter accidentally sent (${afterEnter.sendCount})`);
            assert(afterEnter.href === '/', `Unexpected navigation on Enter: ${afterEnter.href}`);

            await page.keyboard.press(SEND_COMBO);
            const afterSend = await page.evaluate(() => ({
                bgTriggered: window.__bgSendTriggered,
                sendCount: window.__sendCount,
                href: location.pathname,
            }));
            assert(afterSend.bgTriggered === false, 'ChatGPT background-send listener fired!');
            assert(afterSend.sendCount === 1, `Expected sendCount=1, got ${afterSend.sendCount}`);
            assert(afterSend.href === '/c/mock-chat-123', `Expected /c/mock-chat-123, got ${afterSend.href}`);
            await page.close();
        });

        // 2. Open Shadow DOM
        await runScenario('2. Open Shadow DOM 内の textarea', async () => {
            const page = await context.newPage();
            await page.goto(`http://127.0.0.1:${s1.port}/shadow`, { waitUntil: 'load' });
            await page.waitForTimeout(200);

            const shadowTextarea = page.locator('chat-widget').locator('#shadow-ta');
            await shadowTextarea.click();
            await page.keyboard.type('shadow');
            await page.keyboard.press('Enter');

            const afterEnter = await page.evaluate(() => ({
                val: document.getElementById('widget').shadowRoot.getElementById('shadow-ta').value,
                sendCount: window.__sendCount,
            }));
            assert(afterEnter.sendCount === 0, 'Shadow DOM Enter accidentally submitted');
            assert(afterEnter.val === 'shadow\n', `Expected newline in Shadow DOM, got ${JSON.stringify(afterEnter.val)}`);

            await page.keyboard.press(SEND_COMBO);
            const sendCount = await page.evaluate(() => window.__sendCount);
            assert(sendCount === 1, `Expected Shadow DOM sendCount=1, got ${sendCount}`);
            await page.close();
        });

        // 3. Cross-origin iframe (127.0.0.1 -> localhost)
        await runScenario('3. クロスオリジン iframe 内の textarea (all_frames: true)', async () => {
            const page = await context.newPage();
            await page.goto(crossParentUrl, { waitUntil: 'load' });
            await page.waitForTimeout(300);

            const frame = page.frameLocator('#cross-frame');
            await frame.locator('#iframe-textarea').click();
            await page.keyboard.type('cross');
            await page.keyboard.press('Enter');

            const iframeHandle = await page.locator('#cross-frame').elementHandle();
            const contentFrame = await iframeHandle.contentFrame();
            const afterEnter = await contentFrame.evaluate(() => ({
                val: document.getElementById('iframe-textarea').value,
                sendCount: window.__sendCount,
            }));
            assert(afterEnter.sendCount === 0, 'Cross-origin iframe Enter accidentally submitted');
            assert(afterEnter.val === 'cross\n', `Expected newline in cross iframe, got ${JSON.stringify(afterEnter.val)}`);

            await page.keyboard.press(SEND_COMBO);
            const sendCount = await contentFrame.evaluate(() => window.__sendCount);
            assert(sendCount === 1, `Expected cross iframe sendCount=1, got ${sendCount}`);
            await page.close();
        });

        // 4. Gemini Web + Default rich-text child <p>
        await runScenario('4. Gemini Web アダプター & DefaultAdapter 子要素 <p> 判定', async () => {
            const page = await context.newPage();
            await page.goto('https://gemini.google.com/app', { waitUntil: 'load' });
            await page.waitForFunction(() => window.__geminiReady === true);
            await page.waitForTimeout(200);

            await page.locator('#gemini-p').click();
            await page.keyboard.press('Enter');
            const gEnter = await page.evaluate(() => ({
                plainLeak: window.__plainEnterLeakCount,
                shiftCount: window.__shiftEnterCount,
                sendEvents: window.__sendEvents,
            }));
            assert(gEnter.plainLeak === 0, 'Gemini plain Enter leaked');
            assert(gEnter.shiftCount === 1, 'Gemini Shift+Enter did not trigger');
            assert(gEnter.sendEvents.length === 0, 'Gemini Enter accidentally sent');

            await page.keyboard.press(SEND_COMBO);
            const gSend = await page.evaluate(() => window.__sendEvents);
            assert(
                JSON.stringify(gSend) === JSON.stringify(['mousedown', 'mouseup', 'click']),
                `Unexpected Gemini send events: ${JSON.stringify(gSend)}`,
            );
            await page.close();

            const page2 = await context.newPage();
            await page2.goto(`http://127.0.0.1:${s1.port}/rich-child`, { waitUntil: 'load' });
            await page2.waitForTimeout(200);

            await page2.locator('#child-p').click();
            await page2.keyboard.press('Enter');
            const dEnter = await page2.evaluate(() => ({
                plainLeak: window.__plainEnterLeakCount,
                sendCount: window.__sendCount,
            }));
            assert(dEnter.plainLeak === 0, 'Default child <p> plain Enter leaked');
            assert(dEnter.sendCount === 0, 'Default child <p> Enter submitted');

            await page2.keyboard.press(SEND_COMBO);
            const dSend = await page2.evaluate(() => window.__sendCount);
            assert(dSend === 1, `Default child <p> expected sendCount=1, got ${dSend}`);
            await page2.close();
        });

        // 5. Same-origin iframe + about:blank iframe no-double-fire
        await runScenario('5. 同一オリジン iframe & about:blank iframe 二重発火防止', async () => {
            const page = await context.newPage();
            await page.goto(`http://127.0.0.1:${s1.port}/same-iframe`, { waitUntil: 'load' });
            await page.waitForTimeout(300);

            const sameFrame = await (await page.locator('#same-frame').elementHandle()).contentFrame();
            await page.frameLocator('#same-frame').locator('#iframe-textarea').click();
            await page.keyboard.type('once');
            await page.keyboard.press('Enter');

            const sameState = await sameFrame.evaluate(() => ({
                val: document.getElementById('iframe-textarea').value,
                newlines: window.__newlineCount,
                sendCount: window.__sendCount,
            }));
            assert(sameState.sendCount === 0, 'Same-origin iframe Enter submitted');
            assert(sameState.newlines === 1, `Expected 1 newline in same-origin iframe, got ${sameState.newlines}`);

            await page.keyboard.press(SEND_COMBO);
            const sameSend = await sameFrame.evaluate(() => window.__sendCount);
            assert(sameSend === 1, `Expected 1 send in same-origin iframe, got ${sameSend}`);

            const blankFrame = await (await page.locator('#blank-frame').elementHandle()).contentFrame();
            await page.frameLocator('#blank-frame').locator('#iframe-textarea').click();
            await page.keyboard.type('blank');
            await page.keyboard.press('Enter');

            const blankState = await blankFrame.evaluate(() => ({
                newlines: window.__newlineCount,
                sendCount: window.__sendCount,
            }));
            assert(blankState.sendCount === 0, 'about:blank iframe Enter submitted');
            assert(blankState.newlines === 1, `Expected 1 newline in about:blank iframe, got ${blankState.newlines}`);

            await page.keyboard.press(SEND_COMBO);
            const blankSend = await blankFrame.evaluate(() => window.__sendCount);
            assert(blankSend === 1, `Expected 1 send in about:blank iframe, got ${blankSend}`);

            await page.close();
        });

        console.log('\n全 5 シナリオ PASS!');
    } finally {
        if (context) {
            await context.close().catch(() => {});
        }
        s1.server.close();
        s2.server.close();
        fs.rmSync(tmpProfile, { recursive: true, force: true });
    }
}

main().catch((err) => {
    console.error('\nFAIL:', err);
    process.exit(1);
});
