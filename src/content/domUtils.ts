/**
 * DOM utilities for content script and site adapters.
 * Uses nodeType checks rather than instanceof HTMLElement so logic stays safe across iframe realms.
 */

/**
 * Resolve the actual target element from an event, traversing open Shadow DOM via composedPath().
 */
export function resolveEventTarget(event: Event): HTMLElement | null {
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    const candidate = path.length > 0 ? path[0] : event.target;

    if (!candidate || typeof candidate !== 'object') {
        return null;
    }

    const node = candidate as Node;
    if (node.nodeType === 1) {
        return node as HTMLElement;
    }
    if (node.nodeType === 3) {
        return (node as Text).parentElement;
    }

    return null;
}

/**
 * Safely match an element against a list of CSS selectors.
 * Guards against empty arrays, empty selector strings, and invalid selector syntax.
 */
export function matchesSelectorList(element: Element, selectors?: string[]): boolean {
    if (!selectors || selectors.length === 0) {
        return false;
    }

    for (const raw of selectors) {
        const selector = raw.trim();
        if (!selector) continue;
        try {
            if (element.matches(selector)) {
                return true;
            }
        } catch {
            // Ignore invalid user-supplied CSS selector
        }
    }

    return false;
}

/**
 * Check whether an element is a clickable button (exists, is an Element, and is not disabled or hidden).
 */
export function isButtonClickable(el: Element | null): el is HTMLElement {
    if (!el || el.nodeType !== 1) {
        return false;
    }

    if ((el as HTMLButtonElement).disabled) {
        return false;
    }

    if (el.getAttribute('aria-disabled') === 'true') {
        return false;
    }

    if (el.getAttribute('hidden') !== null) {
        return false;
    }

    return true;
}

/**
 * Dispatch mousedown -> mouseup -> click sequence for React/SPA button compatibility.
 */
export function clickElementWithPointerEvents(el: HTMLElement, view: Window = window): void {
    const eventOptions: MouseEventInit = { bubbles: true, cancelable: true, view };
    el.dispatchEvent(new MouseEvent('mousedown', eventOptions));
    el.dispatchEvent(new MouseEvent('mouseup', eventOptions));
    el.click();
}

/**
 * Dispatch synthetic Shift+Enter key sequence to insert a newline in rich text editors.
 */
export function dispatchShiftEnter(target: HTMLElement): void {
    const view = target.ownerDocument?.defaultView || window;
    const events = ['keydown', 'keypress', 'keyup'] as const;
    for (const eventType of events) {
        target.dispatchEvent(new KeyboardEvent(eventType, {
            key: 'Enter',
            code: 'Enter',
            keyCode: 13,
            which: 13,
            shiftKey: true,
            bubbles: true,
            cancelable: true,
            composed: true,
            view,
        }));
    }
}
