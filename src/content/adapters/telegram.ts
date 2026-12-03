import { SiteAdapter } from '../types';
import { DomainConfig } from '../../types';
import {
    clickElementWithPointerEvents,
    dispatchShiftEnter,
    isButtonClickable,
    matchesSelectorList,
} from '../domUtils';

/**
 * Telegram Web (web.telegram.org /k/ and /a/) adapter.
 * Uses TipTap/ProseMirror (.input-message-input) or contentEditable composer.
 * Native behavior: Enter sends message. Listen on 'window' to intercept first.
 */
export const telegramAdapter: SiteAdapter = {
    name: 'telegram',

    matches(hostname: string): boolean {
        return hostname.includes('telegram.org');
    },

    listenerTarget: 'window',
    nativeSendKey: 'enter',

    isEditable(element: Element, config?: DomainConfig): boolean {
        if (!element) return false;

        if (matchesSelectorList(element, config?.customExcludes)) return false;

        const editorEl = element.closest(
            '.input-message-input, [data-testid="message-input"], .composer_rich_textarea, [role="textbox"].ProseMirror',
        );
        return !!editorEl && (editorEl as HTMLElement).isContentEditable;
    },

    insertNewline(target: HTMLElement): void {
        dispatchShiftEnter(target);
    },

    triggerSend(target: HTMLElement): void {
        const selectors = [
            'button.btn-send:not(.record)',
            'button.send',
            'button[aria-label="Send Message"]',
            'button[aria-label="メッセージを送信"]',
            'button[aria-label="Send"]',
            'button[aria-label="送信"]',
        ];
        const view = target.ownerDocument?.defaultView || window;

        let container: Element | null =
            target.closest('.chat-input-container, .chat-input, .input-message-container, form') ||
            target.parentElement;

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
