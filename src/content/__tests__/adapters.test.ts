import { resolveEventTarget, matchesSelectorList } from '../domUtils';
import { chatgptAdapter } from '../adapters/chatgpt';
import { geminiAdapter } from '../adapters/gemini';
import { perplexityAdapter } from '../adapters/perplexity';
import { teamsAdapter } from '../adapters/teams';
import { telegramAdapter } from '../adapters/telegram';
import { defaultAdapter } from '../adapters/default';
import { getAdapter } from '../adapters/registry';
import { migrateStorage, getDomainConfig as getStorageDomainConfig, DEFAULT_DISABLED_DOMAINS as STORAGE_DISABLED_DOMAINS, DEFAULT_WHITELIST_DOMAINS as STORAGE_WHITELIST_DOMAINS } from '../../background/storage';
import { getDomainConfig as getContentDomainConfig, DEFAULT_DISABLED_DOMAINS as CONTENT_DISABLED_DOMAINS, DEFAULT_WHITELIST_DOMAINS as CONTENT_WHITELIST_DOMAINS } from '../configLoader';

/**
 * Helper to ensure jsdom elements expose isContentEditable accurately.
 * jsdom does not always compute isContentEditable from parent contenteditable attributes.
 */
function markContentEditable(el: HTMLElement, value = true): void {
    Object.defineProperty(el, 'isContentEditable', {
        value,
        configurable: true,
    });
}

describe('domUtils', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    describe('resolveEventTarget', () => {
        it('returns normal Element event target', () => {
            const textarea = document.createElement('textarea');
            document.body.appendChild(textarea);

            const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true });
            textarea.dispatchEvent(event);

            expect(resolveEventTarget(event)).toBe(textarea);
        });

        it('returns parentElement when event target is a Text node', () => {
            const div = document.createElement('div');
            const text = document.createTextNode('hello');
            div.appendChild(text);
            document.body.appendChild(div);

            const fakeEvent = {
                target: text,
                composedPath: () => [text, div, document.body],
            } as unknown as Event;

            expect(resolveEventTarget(fakeEvent)).toBe(div);
        });

        it('resolves inner target inside Open Shadow DOM via composedPath()', () => {
            const host = document.createElement('chat-widget');
            const shadow = host.attachShadow({ mode: 'open' });
            const innerTextarea = document.createElement('textarea');
            shadow.appendChild(innerTextarea);
            document.body.appendChild(host);

            let resolved: HTMLElement | null = null;
            document.addEventListener('keydown', (evt) => {
                resolved = resolveEventTarget(evt);
            }, { once: true });

            innerTextarea.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Enter',
                bubbles: true,
                composed: true,
            }));

            expect(resolved).toBe(innerTextarea);
        });
    });

    describe('matchesSelectorList', () => {
        it('returns false for undefined, empty array, or whitespace-only selectors without throwing', () => {
            const el = document.createElement('div');
            expect(matchesSelectorList(el, undefined)).toBe(false);
            expect(matchesSelectorList(el, [])).toBe(false);
            expect(matchesSelectorList(el, ['', '   '])).toBe(false);
        });

        it('ignores invalid CSS selectors without throwing', () => {
            const el = document.createElement('div');
            el.className = 'chat-box';

            expect(matchesSelectorList(el, ['[invalid'])).toBe(false);
            expect(matchesSelectorList(el, ['[invalid', '.chat-box'])).toBe(true);
        });
    });
});

describe('chatgptAdapter', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    it('uses window as listenerTarget to intercept before page shortcuts', () => {
        expect(chatgptAdapter.listenerTarget).toBe('window');
        expect(getAdapter('chatgpt.com')).toBe(chatgptAdapter);
    });

    it('blocks later window/document background-send listeners via stopImmediatePropagation on window capture', () => {
        const editor = document.createElement('div');
        editor.id = 'prompt-textarea';
        editor.className = 'ProseMirror';
        markContentEditable(editor, true);
        document.body.appendChild(editor);

        let pageBgTriggered = false;
        let docTriggered = false;
        let extensionTriggered = false;

        // Register extension capture listener on window first (as with document_start)
        const extHandler = (evt: Event) => {
            const e = evt as KeyboardEvent;
            if (e.metaKey && e.key === 'Enter') {
                extensionTriggered = true;
                e.preventDefault();
                e.stopImmediatePropagation();
            }
        };
        const pageWindowHandler = (evt: Event) => {
            const e = evt as KeyboardEvent;
            if (e.metaKey && e.key === 'Enter') {
                pageBgTriggered = true;
            }
        };
        const pageDocHandler = (evt: Event) => {
            const e = evt as KeyboardEvent;
            if (e.metaKey && e.key === 'Enter') {
                docTriggered = true;
            }
        };

        window.addEventListener('keydown', extHandler, true);
        window.addEventListener('keydown', pageWindowHandler, true);
        document.addEventListener('keydown', pageDocHandler, true);

        try {
            editor.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Enter',
                metaKey: true,
                bubbles: true,
                cancelable: true,
            }));

            expect(extensionTriggered).toBe(true);
            expect(pageBgTriggered).toBe(false);
            expect(docTriggered).toBe(false);
        } finally {
            window.removeEventListener('keydown', extHandler, true);
            window.removeEventListener('keydown', pageWindowHandler, true);
            document.removeEventListener('keydown', pageDocHandler, true);
        }
    });

    it('triggerSend skips disabled buttons and dispatches pointer events + click on active send button', () => {
        const form = document.createElement('form');
        const editor = document.createElement('div');
        editor.id = 'prompt-textarea';

        const disabledBtn = document.createElement('button');
        disabledBtn.setAttribute('data-testid', 'send-button');
        disabledBtn.disabled = true;

        const activeBtn = document.createElement('button');
        activeBtn.setAttribute('data-testid', 'send-button');

        const events: string[] = [];
        disabledBtn.addEventListener('click', () => events.push('disabled-click'));
        activeBtn.addEventListener('mousedown', () => events.push('mousedown'));
        activeBtn.addEventListener('mouseup', () => events.push('mouseup'));
        activeBtn.addEventListener('click', (e) => {
            e.preventDefault();
            events.push('click');
        });

        form.append(editor, disabledBtn, activeBtn);
        document.body.appendChild(form);

        chatgptAdapter.triggerSend(editor);

        expect(events).toEqual(['mousedown', 'mouseup', 'click']);
    });
});

describe('geminiAdapter', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    it('matches gemini.google.com and not google.com', () => {
        expect(geminiAdapter.matches('gemini.google.com')).toBe(true);
        expect(geminiAdapter.matches('google.com')).toBe(false);
        expect(getAdapter('gemini.google.com')).toBe(geminiAdapter);
    });

    it('detects child <p> inside rich-textarea > .ql-editor as editable', () => {
        const richTextarea = document.createElement('rich-textarea');
        const qlEditor = document.createElement('div');
        qlEditor.className = 'ql-editor';
        qlEditor.setAttribute('contenteditable', 'true');
        const p = document.createElement('p');
        p.textContent = 'hello';

        markContentEditable(qlEditor, true);
        markContentEditable(p, true);

        qlEditor.appendChild(p);
        richTextarea.appendChild(qlEditor);
        document.body.appendChild(richTextarea);

        expect(geminiAdapter.isEditable(p)).toBe(true);
    });

    it('triggerSend clicks active button.send-button', () => {
        const container = document.createElement('div');
        container.className = 'input-area-container';

        const editor = document.createElement('div');
        editor.className = 'ql-editor';

        const sendBtn = document.createElement('button');
        sendBtn.className = 'send-button';
        let clicked = false;
        sendBtn.addEventListener('click', () => {
            clicked = true;
        });

        container.append(editor, sendBtn);
        document.body.appendChild(container);

        geminiAdapter.triggerSend(editor);
        expect(clicked).toBe(true);
    });
});

describe('perplexityAdapter', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    it('detects child <p> inside [role="textbox"][contenteditable="true"] even without #ask-input', () => {
        const editor = document.createElement('div');
        editor.setAttribute('role', 'textbox');
        editor.setAttribute('contenteditable', 'true');
        const p = document.createElement('p');
        p.textContent = 'question';

        markContentEditable(editor, true);
        markContentEditable(p, true);

        editor.appendChild(p);
        document.body.appendChild(editor);

        expect(perplexityAdapter.isEditable(p)).toBe(true);
    });
});

describe('teamsAdapter', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    it('triggerSend finds Teams v2 sendMessageCommands-send button and dispatches pointer events', () => {
        const wrapper = document.createElement('div');
        const editor = document.createElement('div');
        editor.setAttribute('role', 'textbox');
        editor.setAttribute('data-tid', 'ckeditor');

        const sendBtn = document.createElement('button');
        sendBtn.setAttribute('data-tid', 'sendMessageCommands-send');
        sendBtn.setAttribute('aria-label', '送信');

        const events: string[] = [];
        sendBtn.addEventListener('mousedown', () => events.push('mousedown'));
        sendBtn.addEventListener('mouseup', () => events.push('mouseup'));
        sendBtn.addEventListener('click', () => events.push('click'));

        wrapper.append(editor, sendBtn);
        document.body.appendChild(wrapper);

        teamsAdapter.triggerSend(editor);
        expect(events).toEqual(['mousedown', 'mouseup', 'click']);
    });
});

describe('telegramAdapter', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    it('matches web.telegram.org and detects child <p> inside .input-message-input', () => {
        expect(telegramAdapter.matches('web.telegram.org')).toBe(true);
        expect(telegramAdapter.listenerTarget).toBe('window');

        const editor = document.createElement('div');
        editor.className = 'tiptap input-message-input ProseMirror';
        editor.setAttribute('role', 'textbox');
        const p = document.createElement('p');
        p.textContent = 'hi';

        markContentEditable(editor, true);
        markContentEditable(p, true);
        editor.appendChild(p);
        document.body.appendChild(editor);

        expect(telegramAdapter.isEditable(p)).toBe(true);
    });

    it('triggerSend clicks active button.btn-send:not(.record)', () => {
        const container = document.createElement('div');
        container.className = 'chat-input-container';

        const editor = document.createElement('div');
        editor.className = 'input-message-input';

        const recordBtn = document.createElement('button');
        recordBtn.className = 'btn-icon btn-send record';

        const sendBtn = document.createElement('button');
        sendBtn.className = 'btn-icon btn-send';

        let clicked = false;
        sendBtn.addEventListener('click', () => {
            clicked = true;
        });

        container.append(editor, recordBtn, sendBtn);
        document.body.appendChild(container);

        telegramAdapter.triggerSend(editor);
        expect(clicked).toBe(true);
    });
});

describe('defaultAdapter', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    it('detects child <p> inside contenteditable[role="textbox"] as editable', () => {
        const root = document.createElement('div');
        root.setAttribute('contenteditable', 'true');
        root.setAttribute('role', 'textbox');
        const p = document.createElement('p');
        p.textContent = 'hello';

        markContentEditable(root, true);
        markContentEditable(p, true);

        root.appendChild(p);
        document.body.appendChild(root);

        expect(defaultAdapter.isEditable(p, { enabled: true })).toBe(true);
    });

    it('does not throw when customExcludes or customTargets are empty arrays', () => {
        const textarea = document.createElement('textarea');
        document.body.appendChild(textarea);

        expect(() =>
            defaultAdapter.isEditable(textarea, {
                enabled: true,
                customExcludes: [],
                customTargets: [],
            }),
        ).not.toThrow();

        expect(
            defaultAdapter.isEditable(textarea, {
                enabled: true,
                customExcludes: [],
                customTargets: [],
            }),
        ).toBe(true);
    });
});

describe('storage migrateStorage', () => {
    const originalChrome = (globalThis as unknown as { chrome?: unknown }).chrome;

    afterEach(() => {
        (globalThis as unknown as { chrome?: unknown }).chrome = originalChrome;
    });

    it('preserves activationMode when stripping legacy mode property from domain configs', async () => {
        const syncData: Record<string, unknown> = {
            ctrl_enter_sender_config: {
                activationMode: 'whitelist',
                domains: {
                    'https://chatgpt.com': {
                        enabled: true,
                        mode: 'legacy-mode',
                    },
                },
            },
        };
        const localData: Record<string, unknown> = {};

        (globalThis as unknown as { chrome: unknown }).chrome = {
            runtime: {
                getManifest: () => ({ version: '1.3.4' }),
            },
            storage: {
                sync: {
                    get: async (key: string) => ({ [key]: syncData[key] }),
                    set: async (obj: Record<string, unknown>) => {
                        Object.assign(syncData, obj);
                    },
                },
                local: {
                    get: async (key: string) => ({ [key]: localData[key] }),
                    set: async (obj: Record<string, unknown>) => {
                        Object.assign(localData, obj);
                    },
                },
            },
        };

        await migrateStorage();

        expect(syncData.ctrl_enter_sender_config).toEqual({
            activationMode: 'whitelist',
            domains: {
                'https://chatgpt.com': {
                    enabled: true,
                },
            },
        });
        expect(localData.ctrl_enter_sender_migration_version).toBe('1.3.4');
    });
});

describe('content configLoader consistency with storage', () => {
    const originalChrome = (globalThis as unknown as { chrome?: unknown }).chrome;

    afterEach(() => {
        (globalThis as unknown as { chrome?: unknown }).chrome = originalChrome;
    });

    it('keeps default domain lists identical between configLoader and storage', () => {
        expect(CONTENT_DISABLED_DOMAINS).toEqual(STORAGE_DISABLED_DOMAINS);
        expect(CONTENT_WHITELIST_DOMAINS).toEqual(STORAGE_WHITELIST_DOMAINS);
    });

    it('returns identical domain configs across blacklist, whitelist, and saved overrides', async () => {
        let syncState: Record<string, unknown> = {};
        (globalThis as unknown as { chrome: unknown }).chrome = {
            storage: {
                sync: {
                    get: async (key: string) => ({ [key]: syncState[key] }),
                },
            },
        };

        const origins = [
            'https://chatgpt.com',
            'https://gemini.google.com',
            'https://google.com',
            'https://x.com',
            'https://example.com',
        ];

        // 1. Default blacklist mode
        for (const orig of origins) {
            expect(await getContentDomainConfig(orig)).toEqual(await getStorageDomainConfig(orig));
        }

        // 2. Whitelist mode
        syncState = {
            ctrl_enter_sender_config: {
                activationMode: 'whitelist',
                domains: {
                    'https://example.com': {
                        enabled: true,
                        customTargets: ['.my-input'],
                        customExcludes: ['.skip'],
                    },
                },
            },
        };

        for (const orig of origins) {
            expect(await getContentDomainConfig(orig)).toEqual(await getStorageDomainConfig(orig));
        }
    });
});
