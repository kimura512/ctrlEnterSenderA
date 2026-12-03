import { getAdapter } from './adapters/registry';
import { getDomainConfig } from './configLoader';
import { DomainConfig } from '../types';
import { shouldIgnoreKeyEvent } from './keyClassifier';
import { matchesSelectorList, resolveEventTarget } from './domUtils';

let currentConfig: DomainConfig | null = null;
const origin = window.location.origin;
const hostname = window.location.hostname;

// Resolve the adapter for this site (once, at load time)
const adapter = getAdapter(hostname);

// Track documents that already have listeners attached to prevent duplicates
const attachedDocs = new WeakSet<Document>();

// Initial config load
getDomainConfig(origin).then(config => {
    currentConfig = config;
});

// Listen for storage changes
chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes['ctrl_enter_sender_config']) {
        getDomainConfig(origin).then(config => {
            currentConfig = config;
        });
    }
});

function isTargetEditable(target: HTMLElement, config: DomainConfig): boolean {
    if (matchesSelectorList(target, config.customExcludes)) return false;
    if (matchesSelectorList(target, config.customTargets)) return true;
    return adapter.isEditable(target, config);
}

function attachListeners(doc: Document) {
    if (attachedDocs.has(doc)) return;
    attachedDocs.add(doc);

    const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;

    // Determine listener target based on adapter config
    const listenerTarget: EventTarget = adapter.listenerTarget === 'window'
        ? (doc.defaultView || window)
        : doc;

    // --- Capture Phase Listener ---
    // Handles ALL key interception for this adapter.
    listenerTarget.addEventListener('keydown', (evt) => {
        const event = evt as KeyboardEvent;
        if (!event.isTrusted) return;
        if (shouldIgnoreKeyEvent(event)) return;
        if (!currentConfig || !currentConfig.enabled) return;

        const target = resolveEventTarget(event);
        if (!target || !isTargetEditable(target, currentConfig)) return;

        const isSendKey = isMac
            ? event.metaKey && event.key === 'Enter'
            : event.ctrlKey && event.key === 'Enter';
        const isPlainEnter = event.key === 'Enter'
            && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey;

        if (adapter.nativeSendKey === 'enter') {
            // --- Enter-to-Send apps (Discord, Claude, Grok, Teams, ChatGPT, Gemini, Slack) ---
            // We intercept BOTH Enter and Ctrl+Enter in capture phase.
            if (isSendKey) {
                event.preventDefault();
                event.stopImmediatePropagation();
                adapter.triggerSend(target);
                return;
            }
            if (isPlainEnter) {
                event.preventDefault();
                event.stopImmediatePropagation();
                adapter.insertNewline(target);
                return;
            }
        } else if (adapter.nativeSendKey === 'ctrl+enter' || adapter.nativeSendKey === 'none') {
            // --- Standard apps and Native-send apps ---
            // Only handle plain Enter in capture phase (to prevent default send/newline).
            // Ctrl+Enter is either handled in bubble phase ('ctrl+enter') or completely ignored ('none').
            if (isPlainEnter) {
                event.preventDefault();
                event.stopImmediatePropagation();
                adapter.insertNewline(target);
                return;
            }
        }
    }, true);

    // --- Bubble Phase Listener (Standard apps only) ---
    // For sites where nativeSendKey is 'ctrl+enter', we handle Ctrl+Enter in bubble phase.
    // This allows the site to handle it first (e.g., Gmail).
    if (adapter.nativeSendKey === 'ctrl+enter') {
        listenerTarget.addEventListener('keydown', (evt) => {
            const event = evt as KeyboardEvent;
            if (!event.isTrusted) return;
            if (shouldIgnoreKeyEvent(event)) return;
            if (!currentConfig || !currentConfig.enabled) return;

            const target = resolveEventTarget(event);
            if (!target || !isTargetEditable(target, currentConfig)) return;

            const isSendKey = isMac
                ? event.metaKey && event.key === 'Enter'
                : event.ctrlKey && event.key === 'Enter';

            if (isSendKey) {
                // If the site already handled it, don't interfere.
                if (event.defaultPrevented) return;

                event.preventDefault();
                event.stopImmediatePropagation();
                adapter.triggerSend(target);
            }
        }, false);
    }
}

function isBlankOrSrcdocFrame(doc: Document): boolean {
    const href = doc.location?.href ?? '';
    return href === '' || href === 'about:blank' || href === 'about:srcdoc';
}

function isSameOriginInlineIframe(iframe: HTMLIFrameElement, doc: Document): boolean {
    if (isBlankOrSrcdocFrame(doc)) return true;
    // document.open()/write() on an about:blank iframe updates doc.location.href to the parent URL,
    // even though the iframe itself had no http(s) src and did not receive a separate content script.
    const rawSrc = iframe.getAttribute('src')?.trim() ?? '';
    return rawSrc === '' || rawSrc === 'about:blank' || iframe.hasAttribute('srcdoc');
}

function attachToSameOriginBlankIframe(iframe: HTMLIFrameElement) {
    try {
        const iframeDoc = iframe.contentDocument;
        if (iframeDoc && isSameOriginInlineIframe(iframe, iframeDoc)) {
            attachListeners(iframeDoc);
        } else if (!iframeDoc) {
            iframe.addEventListener('load', () => {
                try {
                    const loadedDoc = iframe.contentDocument;
                    if (loadedDoc && isSameOriginInlineIframe(iframe, loadedDoc)) {
                        attachListeners(loadedDoc);
                    }
                } catch {
                    // Cross-origin iframe; handled directly by all_frames content script
                }
            }, { once: true });
        }
    } catch {
        // Cross-origin iframe; handled directly by all_frames content script
    }
}

function setupIframeObserver() {
    if (!document.body) return;

    const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            mutation.addedNodes.forEach((node) => {
                if (node instanceof HTMLIFrameElement) {
                    attachToSameOriginBlankIframe(node);
                } else if (node.nodeType === 1) {
                    (node as Element).querySelectorAll('iframe').forEach(attachToSameOriginBlankIframe);
                }
            });
        });
    });

    observer.observe(document.body, { childList: true, subtree: true });
    document.querySelectorAll('iframe').forEach(attachToSameOriginBlankIframe);
}

// Attach to main document immediately (works at document_start before page listeners register)
attachListeners(document);

// Observe only about:blank / srcdoc same-origin iframes once DOM is ready;
// regular http(s) frames receive this content script directly via manifest all_frames: true.
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupIframeObserver, { once: true });
} else {
    setupIframeObserver();
}
