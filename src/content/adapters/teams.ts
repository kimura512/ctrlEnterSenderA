import { SiteAdapter } from '../types';
import {
    clickElementWithPointerEvents,
    dispatchShiftEnter,
    isButtonClickable,
} from '../domUtils';

/**
 * Microsoft Teams adapter
 * Teams uses a contentEditable div for message input.
 * Native behavior: Enter sends message.
 */
export const teamsAdapter: SiteAdapter = {
    name: 'teams',

    matches(hostname: string): boolean {
        return hostname.includes('teams.microsoft.com') || hostname.includes('teams.live.com');
    },

    listenerTarget: 'document',
    nativeSendKey: 'enter',

    isEditable(element: Element): boolean {
        if (!element) return false;

        // Teams uses contentEditable with role="textbox"
        if ((element as HTMLElement).isContentEditable) {
            const role = element.getAttribute('role');
            if (role === 'textbox') return true;
        }

        // Check for child elements inside the textbox
        const textbox = (element as HTMLElement).closest('[role="textbox"]');
        if (textbox && (textbox as HTMLElement).isContentEditable) {
            return true;
        }

        return false;
    },

    insertNewline(target: HTMLElement): void {
        // Teams accepts Shift+Enter for newline
        dispatchShiftEnter(target);
    },

    triggerSend(target: HTMLElement): void {
        const selectors = [
            'button[data-tid="sendMessageCommands-send"]',
            'button[data-tid="newMessageCommands-send"]',
            'button[aria-label="Send"]',
            'button[aria-label="送信"]',
            'button[aria-label*="Send"]',
            'button[aria-label*="送信"]',
        ];
        const view = target.ownerDocument?.defaultView || window;

        // Strategy 1: Find active send button (walk up to 15 levels for Teams v2 layout)
        let container: Element | null = target.parentElement;
        for (let i = 0; i < 15 && container; i++) {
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

        // Strategy 2: Simulate plain Enter
        const events = ['keydown', 'keypress', 'keyup'] as const;
        for (const eventType of events) {
            target.dispatchEvent(new KeyboardEvent(eventType, {
                key: 'Enter', code: 'Enter', keyCode: 13, which: 13,
                bubbles: true, cancelable: true, view,
            }));
        }
    },
};
