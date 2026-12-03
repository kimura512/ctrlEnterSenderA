import { SiteAdapter } from '../types';
import { DomainConfig } from '../../types';
import {
    clickElementWithPointerEvents,
    dispatchShiftEnter,
    isButtonClickable,
    matchesSelectorList,
} from '../domUtils';

/**
 * Google Gemini (web: gemini.google.com) adapter.
 * Uses Quill (.ql-editor) inside <rich-textarea> or [role="textbox"].
 * Note: Chrome's built-in "Gemini in Chrome" side panel (chrome://glic / chrome-untrusted://glic)
 * cannot be injected by extensions due to Chromium security boundaries.
 */
export const geminiAdapter: SiteAdapter = {
    name: 'gemini',

    matches(hostname: string): boolean {
        return hostname === 'gemini.google.com' || hostname.endsWith('.gemini.google.com');
    },

    listenerTarget: 'window',
    nativeSendKey: 'enter',

    isEditable(element: Element, config?: DomainConfig): boolean {
        if (!element) return false;

        if (matchesSelectorList(element, config?.customExcludes)) return false;

        if (element.tagName === 'TEXTAREA') return true;

        if ((element as HTMLElement).isContentEditable) {
            const editorEl = element.closest('.ql-editor, rich-textarea [contenteditable="true"], [role="textbox"]');
            if (editorEl && (editorEl as HTMLElement).isContentEditable) {
                return true;
            }
        }

        return false;
    },

    insertNewline(target: HTMLElement): void {
        if (target.tagName === 'TEXTAREA') {
            const textarea = target as HTMLTextAreaElement;
            textarea.setRangeText('\n', textarea.selectionStart, textarea.selectionEnd, 'end');
            textarea.dispatchEvent(new Event('input', { bubbles: true }));
            return;
        }

        const beforeHtml = target.innerHTML;
        dispatchShiftEnter(target);
        if (target.innerHTML !== beforeHtml) {
            return;
        }

        const doc = target.ownerDocument || document;
        if (typeof doc.execCommand === 'function') {
            if (doc.execCommand('insertLineBreak') || doc.execCommand('insertText', false, '\n')) {
                return;
            }
        }

        const view = doc.defaultView || window;
        const selection = view.getSelection();
        if (selection && selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);
            const newlineNode = doc.createTextNode('\n');
            range.deleteContents();
            range.insertNode(newlineNode);
            range.setStartAfter(newlineNode);
            range.setEndAfter(newlineNode);
            selection.removeAllRanges();
            selection.addRange(range);
            target.dispatchEvent(new Event('input', { bubbles: true }));
        }
    },

    triggerSend(target: HTMLElement): void {
        const selectors = [
            'button.send-button',
            'button[data-test-id="send-button"]',
            'button[aria-label="Send message"]',
            'button[aria-label="メッセージを送信"]',
            'button[aria-label="プロンプトを送信"]',
            'button[aria-label*="Send"]',
            'button[aria-label*="送信"]',
        ];

        const view = target.ownerDocument?.defaultView || window;
        let container: Element | null =
            target.closest('input-area-v2, .input-area-container, form') || target.parentElement;

        for (let i = 0; i < 12 && container; i++) {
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
    },
};
