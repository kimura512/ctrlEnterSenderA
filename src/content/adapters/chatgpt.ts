import { SiteAdapter } from '../types';
import { DomainConfig } from '../../types';
import {
    clickElementWithPointerEvents,
    dispatchShiftEnter,
    isButtonClickable,
    matchesSelectorList,
} from '../domUtils';

/**
 * ChatGPT adapter
 * ChatGPT uses a textarea (#prompt-textarea) or contentEditable (.ProseMirror).
 * Native behavior: Enter sends message, and recent versions also map Ctrl/Cmd+Enter
 * to background-send shortcuts. Listen on 'window' at document_start to intercept first.
 */
export const chatgptAdapter: SiteAdapter = {
    name: 'chatgpt',

    matches(hostname: string): boolean {
        return hostname.includes('chatgpt.com') || hostname.includes('openai.com');
    },

    listenerTarget: 'window',
    nativeSendKey: 'enter',

    isEditable(element: Element, config?: DomainConfig): boolean {
        if (!element) return false;

        // Check custom excludes safely
        if (matchesSelectorList(element, config?.customExcludes)) return false;

        // ChatGPT uses #prompt-textarea or a contentEditable div
        if (element.tagName === 'TEXTAREA') return true;

        if ((element as HTMLElement).isContentEditable) {
            const id = element.getAttribute('id');
            const role = element.getAttribute('role');
            if (id === 'prompt-textarea' || role === 'textbox') return true;

            // ProseMirror-based editor (newer ChatGPT)
            const editorEl = element.closest('.ProseMirror');
            if (editorEl && (editorEl as HTMLElement).isContentEditable) return true;
        }

        return false;
    },

    insertNewline(target: HTMLElement): void {
        if (target.tagName === 'TEXTAREA') {
            const textarea = target as HTMLTextAreaElement;
            textarea.setRangeText('\n', textarea.selectionStart, textarea.selectionEnd, 'end');
            textarea.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
            dispatchShiftEnter(target);
        }
    },

    triggerSend(target: HTMLElement): void {
        const selectors = [
            'button[data-testid="send-button"]',
            'button[aria-label="Send prompt"]',
            'button[aria-label="プロンプトを送信する"]',
            'button[type="submit"][data-testid]',
            'button[type="submit"]',
            'button[aria-label*="Send"]',
            'button[aria-label*="送信"]',
        ];

        const view = target.ownerDocument?.defaultView || window;

        // Strategy 1: Find the active send button within the prompt form / composer container
        let container: Element | null = target.closest('form') || target.parentElement;
        for (let i = 0; i < 10 && container; i++) {
            for (const selector of selectors) {
                const candidates = container.querySelectorAll(selector);
                for (const candidate of candidates) {
                    if (isButtonClickable(candidate)) {
                        clickElementWithPointerEvents(candidate, view);
                        return;
                    }
                }
            }
            container = container.parentElement;
        }

        // Strategy 2: Form submit fallback
        const form = target.closest('form');
        if (form && typeof form.requestSubmit === 'function') {
            form.requestSubmit();
        }
    },
};
