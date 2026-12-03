import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(__dirname, '..');
export const DIST_DIR = path.join(PROJECT_ROOT, 'dist');
export const DEFAULT_PROFILE_DIR = process.env.E2E_PROFILE_DIR
    || path.join(os.homedir(), '.ctrl-enter-sender-e2e-profile');

export function assertDistExists() {
    const manifestPath = path.join(DIST_DIR, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
        throw new Error(
            `ビルド済み拡張機能が見つかりません: ${manifestPath}\n先に "pnpm run build" を実行してください。`,
        );
    }
}

/**
 * Launch Playwright persistent context with built ./dist extension loaded,
 * or connect to an existing Chrome instance via --cdp.
 */
export async function openExtensionBrowser({
    cdpUrl = null,
    headless = false,
    profileDir = DEFAULT_PROFILE_DIR,
} = {}) {
    if (cdpUrl) {
        const browser = await chromium.connectOverCDP(cdpUrl);
        const context = browser.contexts()[0] || await browser.newContext();
        return {
            mode: 'cdp',
            browser,
            context,
            profileDir: null,
            async close() {
                await browser.close();
            },
        };
    }

    assertDistExists();
    fs.mkdirSync(profileDir, { recursive: true });

    const context = await chromium.launchPersistentContext(profileDir, {
        channel: 'chromium',
        headless,
        args: [
            `--disable-extensions-except=${DIST_DIR}`,
            `--load-extension=${DIST_DIR}`,
            '--no-first-run',
            '--no-default-browser-check',
        ],
    });

    // Wait briefly for MV3 service worker initialization
    let [serviceWorker] = context.serviceWorkers();
    if (!serviceWorker) {
        serviceWorker = await context.waitForEvent('serviceworker', { timeout: 10000 }).catch(() => null);
    }

    return {
        mode: 'persistent',
        browser: null,
        context,
        serviceWorker,
        profileDir,
        async close() {
            await context.close();
        },
    };
}
