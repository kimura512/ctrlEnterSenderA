import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const LOCAL_CONFIG_PATH = path.join(__dirname, 'sites.local.json');

/**
 * Default site catalog covering supported AI chats and messaging platforms.
 * Sites with `requiresLocalUrl: true` need a personal test channel URL in `e2e/sites.local.json`.
 */
export const DEFAULT_SITES = [
    {
        id: 'chatgpt',
        name: 'ChatGPT',
        url: 'https://chatgpt.com/',
        enabled: true,
        inputSelectors: [
            '#prompt-textarea',
            'div.ProseMirror[contenteditable="true"]',
            'textarea:not(#pending-home-input)',
        ],
        loginCheckSelectors: [
            'button[data-testid="login-button"]',
            'a[href*="/auth/login"]',
        ],
        loginUrlPatterns: [/auth\.openai\.com/, /\/auth\/login/],
        sendApiPattern: /backend-api\/(f\/)?conversation/,
        expectUrlPatternAfterSend: /\/c\//,
        notes: '新規チャット画面でCmd/Ctrl+Enter後に現在のタブが /c/ へ遷移すること（バックグラウンド送信防止）',
    },
    {
        id: 'claude',
        name: 'Claude',
        url: 'https://claude.ai/new',
        enabled: true,
        inputSelectors: [
            'div.tiptap.ProseMirror[contenteditable="true"]',
            'div[contenteditable="true"][role="textbox"]',
        ],
        loginCheckSelectors: [
            'input[type="email"]',
            'button:has-text("Continue with Google")',
        ],
        loginUrlPatterns: [/\/login/],
        sendApiPattern: /api\/organizations\/.*\/(completion|chat_conversations)/,
        notes: 'TipTap/ProseMirror エディタ',
    },
    {
        id: 'gemini',
        name: 'Gemini (Web)',
        url: 'https://gemini.google.com/app',
        enabled: true,
        inputSelectors: [
            'rich-textarea .ql-editor[contenteditable="true"]',
            '.ql-editor[contenteditable="true"]',
            '[role="textbox"][contenteditable="true"]',
        ],
        loginCheckSelectors: [
            'a[href*="accounts.google.com"]',
            'button:has-text("Sign in")',
            'button:has-text("ログイン")',
        ],
        loginUrlPatterns: [/accounts\.google\.com/],
        sendApiPattern: /StreamGenerate/,
        notes: 'Chrome組み込みの「Gemini に相談」ではなく Web 版 gemini.google.com が対象',
    },
    {
        id: 'perplexity',
        name: 'Perplexity',
        url: 'https://www.perplexity.ai/',
        enabled: true,
        inputSelectors: [
            '#ask-input[contenteditable="true"]',
            '[role="textbox"][contenteditable="true"]',
            'textarea',
        ],
        loginCheckSelectors: [],
        loginUrlPatterns: [/\/auth/],
        sendApiPattern: /rest\/sse\/perplexity_ask/,
        notes: 'Lexical エディタ（nativeSendKey: none）',
    },
    {
        id: 'grok',
        name: 'Grok',
        url: 'https://grok.com/',
        enabled: true,
        inputSelectors: [
            'div.tiptap.ProseMirror[contenteditable="true"]',
            'textarea',
        ],
        loginCheckSelectors: [
            'a[href*="accounts.x.ai"]',
            'a[href*="/sign-in"]',
        ],
        loginUrlPatterns: [/accounts\.x\.ai/, /\/sign-in/],
        sendApiPattern: /rest\/app-chat\/conversations/,
        notes: 'TipTap/ProseMirror エディタ',
    },
    {
        id: 'deepseek',
        name: 'DeepSeek',
        url: 'https://chat.deepseek.com/',
        enabled: true,
        inputSelectors: [
            'textarea#chat-input',
            'textarea',
            '[contenteditable="true"][role="textbox"]',
        ],
        loginCheckSelectors: [
            'input[type="password"]',
            'a[href*="/sign_in"]',
        ],
        loginUrlPatterns: [/\/sign_in/],
        sendApiPattern: /api\/v0\/chat\/completion/,
        notes: 'textarea / contentEditable',
    },
    {
        id: 'zai',
        name: 'z.ai',
        url: 'https://chat.z.ai/',
        enabled: true,
        inputSelectors: [
            'textarea#chat-input',
            'textarea',
            '[contenteditable="true"][role="textbox"]',
        ],
        loginCheckSelectors: [
            'button:has-text("Sign in")',
            'button:has-text("ログイン")',
        ],
        loginUrlPatterns: [/\/auth/, /\/login/],
        sendApiPattern: /api\/(v[0-9]+\/)?chat\/completions/,
        notes: 'z.ai チャット画面',
    },
    {
        id: 'discord',
        name: 'Discord',
        url: 'https://discord.com/app',
        enabled: false,
        requiresLocalUrl: true,
        inputSelectors: [
            '[role="textbox"][contenteditable="true"]',
        ],
        loginCheckSelectors: [
            'input[name="email"]',
        ],
        loginUrlPatterns: [/\/login/],
        sendApiPattern: /api\/v[0-9]+\/channels\/.*\/messages/,
        notes: 'e2e/sites.local.json にテスト用チャンネル URL を設定して有効化',
    },
    {
        id: 'slack',
        name: 'Slack',
        url: 'https://app.slack.com/',
        enabled: false,
        requiresLocalUrl: true,
        inputSelectors: [
            '.ql-editor[contenteditable="true"]',
        ],
        loginCheckSelectors: [
            'input[type="email"]',
        ],
        loginUrlPatterns: [/\/signin/],
        sendApiPattern: /api\/chat\.postMessage/,
        notes: 'e2e/sites.local.json にテスト用チャンネル URL を設定して有効化',
    },
    {
        id: 'teams',
        name: 'Microsoft Teams',
        url: 'https://teams.live.com/',
        enabled: false,
        requiresLocalUrl: true,
        inputSelectors: [
            '[role="textbox"][contenteditable="true"]',
        ],
        loginCheckSelectors: [
            'input[type="email"]',
        ],
        loginUrlPatterns: [/login\.microsoftonline\.com/, /login\.live\.com/],
        sendApiPattern: /chatsvc|messages/,
        notes: 'e2e/sites.local.json に自分用チャット URL を設定して有効化',
    },
    {
        id: 'telegram',
        name: 'Telegram Web',
        url: 'https://web.telegram.org/k/',
        enabled: false,
        requiresLocalUrl: true,
        inputSelectors: [
            '.input-message-input[contenteditable="true"]',
            '[contenteditable="true"]',
        ],
        loginCheckSelectors: [
            'button:has-text("Log in by QR Code")',
        ],
        loginUrlPatterns: [],
        sendApiPattern: null,
        notes: 'e2e/sites.local.json に Saved Messages 等の URL を設定して有効化',
    },
];

function reviveRegExp(value) {
    if (value instanceof RegExp) return value;
    if (typeof value === 'string' && value.length > 0) {
        return new RegExp(value);
    }
    return null;
}

/**
 * Load site catalog merged with optional `e2e/sites.local.json` overrides and custom sites.
 */
export function loadSites(siteFilterIds = []) {
    const sites = DEFAULT_SITES.map((s) => ({ ...s }));

    if (fs.existsSync(LOCAL_CONFIG_PATH)) {
        const raw = fs.readFileSync(LOCAL_CONFIG_PATH, 'utf8');
        const localConfig = JSON.parse(raw);

        if (localConfig?.sites && typeof localConfig.sites === 'object') {
            for (const site of sites) {
                const override = localConfig.sites[site.id];
                if (!override) continue;
                const hadExplicitEnabled = typeof override.enabled === 'boolean';
                Object.assign(site, override);
                if (site.requiresLocalUrl && override.url && !hadExplicitEnabled) {
                    site.enabled = true;
                }
                if (override.sendApiPattern) {
                    site.sendApiPattern = reviveRegExp(override.sendApiPattern);
                }
                if (override.expectUrlPatternAfterSend) {
                    site.expectUrlPatternAfterSend = reviveRegExp(override.expectUrlPatternAfterSend);
                }
            }
        }

        if (Array.isArray(localConfig?.customSites)) {
            for (const custom of localConfig.customSites) {
                if (!custom?.id || !custom?.url) continue;
                sites.push({
                    name: custom.name || custom.id,
                    enabled: true,
                    inputSelectors: ['textarea', '[contenteditable="true"][role="textbox"]', '[contenteditable="true"]'],
                    loginCheckSelectors: [],
                    loginUrlPatterns: [],
                    sendApiPattern: reviveRegExp(custom.sendApiPattern),
                    expectUrlPatternAfterSend: reviveRegExp(custom.expectUrlPatternAfterSend),
                    ...custom,
                });
            }
        }
    }

    if (siteFilterIds.length > 0) {
        const filterSet = new Set(siteFilterIds);
        return sites.filter((s) => filterSet.has(s.id));
    }

    return sites;
}
