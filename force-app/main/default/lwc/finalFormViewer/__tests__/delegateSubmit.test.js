import { createElement } from 'lwc';
import FinalFormViewer from 'c/finalFormViewer';
import submitForm from '@salesforce/apex/FinalSubmitController.submitForm';

// Phase A2: with delegateSubmit, a validated submit emits `submitrequest` and
// NEVER calls internal Apex or simulates — even though the guest host feeds an
// inline spec (which would otherwise trip the preview-simulate branch).
jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));
jest.mock(
    '@salesforce/apex/FinalSubmitController.submitForm',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const SPEC = {
    specVersion: 1,
    form: { name: 'Guest', targetObject: 'Contact' },
    layout: { type: 'scroll', options: {} },
    header: { style: 'none' },
    theme: null,
    settings: { completion: { mode: 'screen' } },
    submit: { label: 'Send' },
    pages: [
        {
            id: 'pg_1',
            name: 'One',
            sections: [
                {
                    id: 'sec_1',
                    style: 'plain',
                    columns: 1,
                    elements: [
                        {
                            id: 'el_ln',
                            type: 'field',
                            label: 'Last name',
                            render: { inputType: 'text' }
                        }
                    ]
                }
            ]
        }
    ]
};

const flush = () => new Promise((r) => setTimeout(r, 0));

function deepQuery(root, selector) {
    const direct = root.querySelector(selector);
    if (direct) {
        return direct;
    }
    for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) {
            const found = deepQuery(el.shadowRoot, selector);
            if (found) {
                return found;
            }
        }
    }
    return null;
}

function mount({
    completion,
    email = false,
    delegate = true,
    required = false
} = {}) {
    const el = createElement('c-final-form-viewer', { is: FinalFormViewer });
    const spec = JSON.parse(JSON.stringify(SPEC));
    if (completion) {
        spec.settings.completion = { mode: 'screen', ...completion };
    }
    if (required) {
        const [field] = spec.pages[0].sections[0].elements;
        field.required = true;
        field.validation = [{ type: 'required' }];
    }
    if (email) {
        const [field] = spec.pages[0].sections[0].elements;
        delete field.render;
        field.config = { inputType: 'email' };
    }
    el.spec = spec;
    el.delegateSubmit = delegate;
    document.body.appendChild(el);
    return el;
}

describe('c-final-form-viewer delegated submit (guest host, A2)', () => {
    it('keeps a fixed-frame confirmation below the clipped edge when only the inner page scrolled', async () => {
        const parent = Object.getOwnPropertyDescriptor(window, 'parent');
        const observer = window.IntersectionObserver;
        const callbacks = [];
        const raf = jest
            .spyOn(window, 'requestAnimationFrame')
            .mockImplementation((cb) => callbacks.push(cb));
        let deliver;
        const disconnect = jest.fn();
        try {
            Object.defineProperty(window, 'parent', {
                configurable: true,
                value: {}
            });
            window.IntersectionObserver = jest.fn((callback) => {
                deliver = callback;
                return { observe: jest.fn(), disconnect };
            });
            const viewer = mount();
            await flush();
            viewer.completeSubmit();
            await flush();
            const after = deepQuery(viewer.shadowRoot, 'c-final-after-submit');
            after.getBoundingClientRect = () => ({
                top: 10,
                height: 160,
                width: 300
            });
            after.scrollIntoView = jest.fn();
            callbacks.forEach((cb) => cb());
            expect(after.scrollIntoView).toHaveBeenCalledTimes(1);
            deliver([
                {
                    isIntersecting: true,
                    intersectionRect: { top: 200, height: 500 }
                }
            ]);
            expect(after.style.marginBlockStart).toBe('360px');
            expect(disconnect).toHaveBeenCalledTimes(1);
        } finally {
            raf.mockRestore();
            window.IntersectionObserver = observer;
            Object.defineProperty(window, 'parent', parent);
        }
    });

    it.each(['screen', 'toast'])(
        'focuses a confirmed %s once without scrolling the frame',
        async (mode) => {
            const callbacks = [];
            const raf = jest
                .spyOn(window, 'requestAnimationFrame')
                .mockImplementation((cb) => callbacks.push(cb));
            try {
                const viewer = mount({ completion: { mode } });
                viewer.contentSized = true;
                const requests = [];
                viewer.addEventListener('viewscroll', (e) =>
                    requests.push(e.detail)
                );
                await flush();
                viewer.completeSubmit();
                await flush();
                const after = deepQuery(
                    viewer.shadowRoot,
                    'c-final-after-submit'
                );
                const status =
                    after.shadowRoot.querySelector('[role="status"]');
                for (const target of [after, status])
                    target.getBoundingClientRect = () => ({
                        top: 97,
                        width: 150,
                        height: 70
                    });
                callbacks.forEach((cb) => cb());
                expect(after.shadowRoot.activeElement).toBe(status);
                expect(requests).toEqual([{ top: 97 }]);
            } finally {
                raf.mockRestore();
            }
        }
    );
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
    });

    it('renders a required guest question and keeps the answered attempt on retry', async () => {
        const el = mount({ required: true });
        const attempts = [];
        el.addEventListener('submitrequest', (event) => {
            attempts.push(event.detail.payload);
        });
        const find = (selector) => deepQuery(el.shadowRoot, selector);
        const send = async () => {
            find('c-final-submit-bar').dispatchEvent(new CustomEvent('submit'));
            await flush();
        };
        await flush();
        // The required marker and validation both use the real translation module.
        expect(find('abbr.field-req').title).toBe('required');
        await send();
        expect(attempts).toHaveLength(0);
        const field = find('lightning-input');
        field.value = 'Riley';
        field.type = 'text';
        field.dispatchEvent(new CustomEvent('change'));
        await flush();
        await send();
        expect(attempts).toHaveLength(1);
        el.failSubmit('Please retry.');
        await flush();
        expect(find('c-final-after-submit')).toBeNull();
        expect(find('lightning-input').value).toBe('Riley');
        await send();
        expect(attempts).toHaveLength(2);
        expect(attempts[0].meta.submissionKey).toMatch(/^[a-f0-9]{32}$/);
        expect(attempts[1].meta.submissionKey).toBe(
            attempts[0].meta.submissionKey
        );
        expect(attempts[1].answers).toEqual({ el_ln: 'Riley' });
        el.completeSubmit();
        await flush();
        expect(find('c-final-after-submit')).not.toBeNull();
    });

    it('emits submitrequest with the payload and never calls internal Apex', async () => {
        const el = mount();
        const handler = jest.fn();
        el.addEventListener('submitrequest', handler);
        await flush();
        await flush();

        const input = deepQuery(el.shadowRoot, 'lightning-input');
        input.value = 'Riley';
        input.type = 'text';
        input.dispatchEvent(new CustomEvent('change'));

        deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('submit')
        );
        await flush();

        expect(handler).toHaveBeenCalledTimes(1);
        expect(handler.mock.calls[0][0].detail.payload.answers).toEqual({
            el_ln: 'Riley'
        });
        expect(submitForm).not.toHaveBeenCalled();
        // nothing completes until the host resolves it
        expect(deepQuery(el.shadowRoot, 'c-final-after-submit')).toBeNull();
    });

    it('failSubmit() shows the error + allows retry; completeSubmit() shows After Submit', async () => {
        const el = mount();
        await flush();
        await flush();

        deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('submit')
        );
        await flush();

        el.failSubmit('Server said no.');
        await flush();
        // the failure sits on the line by the button, not at the top
        // (IMPL_PLAN_BLOCKED_MESSAGE §5)
        expect(
            deepQuery(el.shadowRoot, 'c-final-submit-bar').blockedMessage
        ).toBe('Server said no.');
        expect(deepQuery(el.shadowRoot, '.viewer-submit-error')).toBeNull();
        expect(deepQuery(el.shadowRoot, 'c-final-after-submit')).toBeNull();

        // retry — the submit guard was released by failSubmit
        deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('submit')
        );
        await flush();
        el.completeSubmit();
        await flush();
        expect(deepQuery(el.shadowRoot, 'c-final-after-submit')).not.toBeNull();
    });

    it('blocks malformed unbound email even without authored validation', async () => {
        const el = mount({ email: true });
        const handler = jest.fn();
        el.addEventListener('submitrequest', handler);
        await flush();
        await flush();
        const input = deepQuery(el.shadowRoot, 'lightning-input');
        input.value = 'abc';
        input.dispatchEvent(new CustomEvent('change'));
        deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('submit')
        );
        await flush();
        expect(handler).not.toHaveBeenCalled();
        expect(
            deepQuery(el.shadowRoot, 'c-final-element-renderer').element.errors
        ).toEqual(['Enter a valid email address.']);

        input.value = 'riley@example.org';
        input.dispatchEvent(new CustomEvent('change'));
        deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('submit')
        );
        await flush();
        expect(handler.mock.calls[0][0].detail.payload.answers.el_ln).toBe(
            'riley@example.org'
        );
    });

    it.each([
        ['url', 'record', true, false],
        ['record', 'url', false, true]
    ])(
        'guest Continue to %s and auto-redirect to %s resolve independently',
        async (
            buttonGoesTo,
            redirectTo,
            buttonAvailable,
            redirectAvailable
        ) => {
            const el = mount({
                completion: {
                    buttonGoesTo,
                    buttonUrl: '#manual-complete',
                    autoRedirect: true,
                    redirectTo,
                    redirectUrl: '#auto-complete',
                    redirectDelay: 17
                }
            });
            await flush();
            await flush();
            jest.useFakeTimers();
            const timer = jest.spyOn(global, 'setTimeout');
            try {
                el.completeSubmit();
                await Promise.resolve();
                await Promise.resolve();
                const after = deepQuery(el.shadowRoot, 'c-final-after-submit');
                expect(
                    Boolean(after.shadowRoot.querySelector('.continue'))
                ).toBe(buttonAvailable);
                expect(Boolean(after.shadowRoot.querySelector('.pill'))).toBe(
                    redirectAvailable
                );
                expect(
                    timer.mock.calls.some(([, delay]) => delay === 17000)
                ).toBe(redirectAvailable);
                if (buttonAvailable) {
                    after.shadowRoot.querySelector('.continue').click();
                } else {
                    jest.advanceTimersByTime(17000);
                }
                expect(window.location.hash).toBe(
                    buttonAvailable ? '#manual-complete' : '#auto-complete'
                );
            } finally {
                window.history.replaceState(null, '', window.location.pathname);
                timer.mockRestore();
                jest.useRealTimers();
            }
        }
    );

    it('shows configured destinations in preview without scheduling navigation', async () => {
        const el = mount({
            delegate: false,
            completion: {
                actionButton: true,
                buttonGoesTo: 'url',
                buttonUrl: '#preview-manual',
                autoRedirect: true,
                redirectTo: 'url',
                redirectUrl: '#preview-auto',
                redirectDelay: 17
            }
        });
        await flush();
        await flush();
        jest.useFakeTimers();
        const timer = jest.spyOn(global, 'setTimeout');
        try {
            deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
                new CustomEvent('submit')
            );
            await Promise.resolve();
            await Promise.resolve();
            const after = deepQuery(el.shadowRoot, 'c-final-after-submit');
            after.shadowRoot.querySelector('.continue').click();
            expect(window.location.hash).toBe('');
            expect(after.shadowRoot.querySelector('.pill')).not.toBeNull();
            expect(timer.mock.calls.some(([, delay]) => delay === 17000)).toBe(
                false
            );
        } finally {
            timer.mockRestore();
            jest.useRealTimers();
        }
    });

    describe('slow sends and a locked Submit', () => {
        afterEach(() => {
            jest.useRealTimers();
        });

        const bar = (el) => deepQuery(el.shadowRoot, 'c-final-submit-bar');
        const settle = async () => {
            for (let i = 0; i < 10; i++) {
                // eslint-disable-next-line no-await-in-loop
                await Promise.resolve();
            }
        };

        it('says "Still sending" once a send has taken five seconds, and stops when it fails', async () => {
            const el = mount();
            await flush();
            await flush();
            jest.useFakeTimers();

            bar(el).dispatchEvent(new CustomEvent('submit'));
            await settle();
            expect(bar(el).submitting).toBe(true);
            expect(bar(el).slow).toBe(false);

            jest.advanceTimersByTime(4900);
            await settle();
            expect(bar(el).slow).toBe(false);

            jest.advanceTimersByTime(100);
            await settle();
            expect(bar(el).slow).toBe(true);
            const status = el.shadowRoot.querySelector(
                '.viewer-busy[role="status"]'
            );
            expect(status.textContent.trim()).toBe('Still sending…');
            expect(
                el.shadowRoot
                    .querySelector('.viewer-surface')
                    .hasAttribute('inert')
            ).toBe(true);

            el.failSubmit('Server said no.');
            await settle();
            expect(bar(el).submitting).toBe(false);
            expect(bar(el).slow).toBe(false);

            // a later send starts its own five seconds
            bar(el).dispatchEvent(new CustomEvent('submit'));
            await settle();
            jest.advanceTimersByTime(1000);
            await settle();
            expect(bar(el).slow).toBe(false);
        });

        it('a send that completes in time never shows "Still sending"', async () => {
            const el = mount();
            await flush();
            await flush();
            jest.useFakeTimers();

            bar(el).dispatchEvent(new CustomEvent('submit'));
            await settle();
            jest.advanceTimersByTime(3000);
            el.completeSubmit();
            await settle();
            jest.advanceTimersByTime(10000);
            await settle();

            expect(
                deepQuery(el.shadowRoot, 'c-final-after-submit')
            ).not.toBeNull();
        });

        it('failSubmit(message, { locked: true }) keeps Submit off for the rest of the visit', async () => {
            const el = mount();
            const handler = jest.fn();
            el.addEventListener('submitrequest', handler);
            await flush();
            await flush();

            bar(el).dispatchEvent(new CustomEvent('submit'));
            await flush();
            expect(handler).toHaveBeenCalledTimes(1);

            el.failSubmit('Already sent.', { locked: true });
            await flush();
            expect(bar(el).blockedMessage).toBe('Already sent.');
            expect(bar(el).disabled).toBe(true);

            bar(el).dispatchEvent(new CustomEvent('submit'));
            await flush();
            expect(handler).toHaveBeenCalledTimes(1); // nothing new goes out
        });

        it('a locked Submit keeps its explanation when the form re-applies (e.g. a language switch)', async () => {
            const el = mount();
            await flush();
            await flush();
            bar(el).dispatchEvent(new CustomEvent('submit'));
            await flush();
            el.failSubmit('Already sent.', { locked: true });
            await flush();

            // a re-apply clears ordinary errors; the lock's message comes back
            // from the label (in whatever language is active now)
            el.spec = JSON.parse(JSON.stringify(SPEC));
            await flush();
            await flush();
            expect(bar(el).disabled).toBe(true);
            expect(bar(el).blockedMessage).toBe(
                "Your response was already received. Changes made after that weren't saved."
            );
        });

        it('a plain failSubmit still allows another try', async () => {
            const el = mount();
            const handler = jest.fn();
            el.addEventListener('submitrequest', handler);
            await flush();
            await flush();

            bar(el).dispatchEvent(new CustomEvent('submit'));
            await flush();
            el.failSubmit('Try again.');
            await flush();
            expect(bar(el).disabled).toBe(false);

            bar(el).dispatchEvent(new CustomEvent('submit'));
            await flush();
            expect(handler).toHaveBeenCalledTimes(2);
        });
    });
});
