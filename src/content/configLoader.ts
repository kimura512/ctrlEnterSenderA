import type { DomainConfig, StorageSchema } from '../types';

const STORAGE_KEY = 'ctrl_enter_sender_config';

// Domains that are disabled by default
// Note: google.com is added but only exact match (not subdomains) to allow gemini.google.com and other Google services
export const DEFAULT_DISABLED_DOMAINS = ['x.com', 'twitter.com', 'google.com', 'docs.google.com'];

// Domains that are enabled by default in whitelist mode
export const DEFAULT_WHITELIST_DOMAINS = [
    'chatgpt.com',
    'claude.ai',
    'gemini.google.com',
    'grok.com',
    'chat.deepseek.com',
    'z.ai',
    'chat.z.ai',
    'perplexity.ai',
    'web.telegram.org',
    'app.slack.com',
    'discord.com',
    'teams.live.com',
    'wechat.com',
];

function getHostnameFromOrigin(origin: string): string {
    try {
        const url = new URL(origin);
        // Remove 'www.' prefix if present for consistent comparison
        return url.hostname.replace(/^www\./, '');
    } catch {
        return '';
    }
}

function isDefaultDisabledDomain(origin: string): boolean {
    const hostname = getHostnameFromOrigin(origin);
    return DEFAULT_DISABLED_DOMAINS.some(domain => {
        if (domain === 'google.com') {
            return hostname === domain;
        }
        return hostname === domain || hostname.endsWith('.' + domain);
    });
}

function isDefaultWhitelistedDomain(origin: string): boolean {
    const hostname = getHostnameFromOrigin(origin);
    return DEFAULT_WHITELIST_DOMAINS.some(domain => {
        return hostname === domain || hostname.endsWith('.' + domain);
    });
}

/**
 * Standalone domain config loader for content scripts.
 * Kept separate from src/background/storage.ts so Vite/CRXJS bundles the content script
 * as a single synchronous IIFE with zero shared chunk imports (required for document_start).
 */
export async function getDomainConfig(origin: string): Promise<DomainConfig> {
    const data = await chrome.storage.sync.get(STORAGE_KEY);
    const config = data[STORAGE_KEY] as StorageSchema | undefined;
    const mode = config?.activationMode || 'blacklist';

    if (config?.domains?.[origin]) {
        const savedConfig = config.domains[origin];
        const cleanConfig: DomainConfig = {
            enabled: savedConfig.enabled,
            ...(savedConfig.customTargets && { customTargets: savedConfig.customTargets }),
            ...(savedConfig.customExcludes && { customExcludes: savedConfig.customExcludes }),
        };
        return cleanConfig;
    }

    // Whitelist mode: default OFF for all sites, unless it's a default whitelist domain
    if (mode === 'whitelist') {
        if (isDefaultWhitelistedDomain(origin)) {
            return { enabled: true };
        }
        return { enabled: false };
    }

    // Blacklist mode: check if this is a default disabled domain
    if (isDefaultDisabledDomain(origin)) {
        return { enabled: false };
    }

    // Blacklist mode: default ON
    return { enabled: true };
}
