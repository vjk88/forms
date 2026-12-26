import { createElement } from 'lwc';
import { CurrentPageReference } from 'lightning/navigation';
import FinalGuestHost from 'c/finalGuestHost';
import { getLayout } from 'c/finalLayoutRegistry';
import getGuestRuntimeSpec from '@salesforce/apex/FinalGuestController.getGuestRuntimeSpecForLangs';
import getGuestAutofillContext from '@salesforce/apex/FinalGuestController.getGuestAutofillContext';
import submitGuest from '@salesforce/apex/FinalGuestController.submitGuest';
import resolveLinkName from '@salesforce/apex/FinalGuestController.resolveLinkName';
import guestTicket from '@salesforce/apex/FinalGuestController.guestTicket';
import uploadRequest from '@salesforce/apex/FinalGuestController.uploadRequest';
import { solveTicket } from 'c/finalProofOfWork';
import { t, setLabelOverrides, clearLabelOverrides } from 'c/finalTranslate';

jest.mock(
    '@salesforce/apex/FinalGuestController.resolveLinkName',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));
jest.mock(
    '@salesforce/apex/FinalGuestController.getGuestRuntimeSpecForLangs',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalGuestController.getGuestAutofillContext',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalGuestController.submitGuest',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalGuestController.guestTicket',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalGuestController.uploadRequest',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
// a signed-out visitor: only they carry a page ticket (signed in: linkPlan.test.js)
jest.mock('@salesforce/user/isGuest', () => ({ default: true }), {
    virtual: true
});
// the puzzle itself is covered by finalProofOfWork's own tests; here it is a
// controllable promise so the host's ordering and cancelling can be proven
jest.mock('c/finalProofOfWork', () => ({ solveTicket: jest.fn() }));

const SPEC = {
    specVersion: 1,
    form: { name: 'Guest' },
    layout: { type: 'scroll', options: {} },
    header: { style: 'none' },
    theme: null,
    settings: { completion: { mode: 'screen' } },
    submit: { label: 'Send' },
    pages: [
        {
            id: 'pg_1',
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

function mount(formId, autoHeightEmbed = false) {
    const el = createElement('c-final-guest-host', { is: FinalGuestHost });
    el.formId = formId;
    el.autoHeightEmbed = autoHeightEmbed;
    document.body.appendChild(el);
    return el;
}

describe('c-final-guest-host (guest site host, A2)', () => {
    beforeEach(() => {
        // reset the page-ref wire so a token emitted by one test never bleeds
        // into the next (the adapter retains its last value)
        CurrentPageReference.emit(undefined);
    });
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
        jest.restoreAllMocks();
        delete global.ResizeObserver;
    });

    afterEach(() => window.history.replaceState({}, '', '/'));

    function errorHost(path, linkPagePath = '/help/forms/') {
        window.history.replaceState({}, '', path);
        const host = createElement('c-final-guest-host', {
            is: FinalGuestHost
        });
        host.linkPagePath = linkPagePath;
        document.body.appendChild(host);
        return host;
    }

    it.each([
        'help/forms',
        '/help/forms',
        ' /Help/Forms/ ',
        'https://customer.example/help/forms/'
    ])('accepts the page path typed as "%s"', async (typed) => {
        resolveLinkName.mockResolvedValue('named');
        errorHost('/help/forms/support', typed);
        CurrentPageReference.emit({ state: {} });
        await flush();
        expect(resolveLinkName).toHaveBeenCalledWith({ name: 'support' });
    });

    it('still refuses a page that only starts like the form page', async () => {
        resolveLinkName.mockClear();
        errorHost('/help/formsabc/support', 'help/forms');
        CurrentPageReference.emit({ state: {} });
        await flush();
        expect(resolveLinkName).not.toHaveBeenCalled();
    });

    it('resolves the exact readable path with the original invitation token', async () => {
        resolveLinkName.mockResolvedValue('named');
        getGuestRuntimeSpec.mockResolvedValue({ versionId: 'v1', spec: SPEC });
        getGuestAutofillContext.mockResolvedValue(null);
        const el = errorHost('/help/forms/support?c__rt=invite');
        CurrentPageReference.emit({ state: {} });
        await flush();
        expect(resolveLinkName).toHaveBeenCalledWith({ name: 'support' });
        expect(el.shadowRoot.querySelector('c-final-form-viewer').formId).toBe(
            'named'
        );
        expect(getGuestAutofillContext).toHaveBeenCalledWith(
            expect.objectContaining({ formId: 'named', token: 'invite' })
        );
    });

    it.each(['/other/support', '/help/forms/a/b', '/help/formsExtra/name'])(
        'leaves unrelated errors alone at %s',
        async (path) => {
            const el = errorHost(path);
            await flush();
            expect(el.shadowRoot.textContent).toContain('Invalid Page');
            expect(resolveLinkName).not.toHaveBeenCalled();
            expect(getGuestRuntimeSpec).not.toHaveBeenCalled();
        }
    );

    it('lowercases a hand-typed readable name before looking it up', async () => {
        resolveLinkName.mockResolvedValue('named');
        getGuestRuntimeSpec.mockResolvedValue({ versionId: 'v1', spec: SPEC });
        getGuestAutofillContext.mockResolvedValue(null);
        errorHost('/help/forms/Support-Desk');
        CurrentPageReference.emit({ state: {} });
        await flush();
        expect(resolveLinkName).toHaveBeenCalledWith({ name: 'support-desk' });
    });

    it('does not show a configured default for a refused readable name', async () => {
        window.history.replaceState({}, '', '/forms?f=retired');
        resolveLinkName.mockRejectedValueOnce(new Error('no'));
        const el = mount('default');
        CurrentPageReference.emit({ state: { f: 'retired' } });
        await flush();
        expect(
            el.shadowRoot.querySelector('[role="alert"]').textContent
        ).toContain(t('Final_Run_FormUnavailable'));
        expect(getGuestRuntimeSpec).not.toHaveBeenCalled();
    });

    it('gives a legacy ID priority over the name and drops late resolutions', async () => {
        let finish;
        resolveLinkName.mockImplementationOnce(
            () =>
                new Promise((r) => {
                    finish = r;
                })
        );
        getGuestRuntimeSpec.mockResolvedValue({ versionId: 'v1', spec: SPEC });
        const el = mount();
        CurrentPageReference.emit({ state: { f: 'old' } });
        CurrentPageReference.emit({ state: { c__formId: 'new', f: 'other' } });
        finish('old');
        await flush();
        expect(resolveLinkName).toHaveBeenCalledTimes(1);
        expect(getGuestRuntimeSpec).toHaveBeenCalledTimes(1);
        expect(el.shadowRoot.querySelector('c-final-form-viewer').formId).toBe(
            'new'
        );
    });

    it('resolves an incomplete route without a request and recovers on a valid URL', async () => {
        const el = mount();
        await flush();
        expect(el.shadowRoot.querySelector('.guest-loading')).not.toBeNull();
        CurrentPageReference.emit({ state: {} });
        await flush();
        expect(
            el.shadowRoot.querySelector('[role="alert"]').textContent
        ).toContain('link is incomplete');
        expect(getGuestRuntimeSpec).not.toHaveBeenCalled();
        getGuestRuntimeSpec.mockResolvedValue({ versionId: 'v1', spec: SPEC });
        CurrentPageReference.emit({ state: { formId: 'a0Xguest' } });
        await flush();
        expect(el.shadowRoot.querySelector('c-final-form-viewer').formId).toBe(
            'a0Xguest'
        );
    });

    it('shows placement instructions on the Experience Builder preview origin', async () => {
        const original = window.location;
        Object.defineProperty(window, 'location', {
            configurable: true,
            value: {
                ...original,
                hostname: 'demo.sandbox.preview.salesforce-experience.com'
            }
        });
        try {
            const el = mount();
            CurrentPageReference.emit({ state: {} });
            await flush();
            expect(
                el.shadowRoot.querySelector('[role="alert"]').textContent
            ).toContain('Set Form Id');
            expect(getGuestRuntimeSpec).not.toHaveBeenCalled();
        } finally {
            Object.defineProperty(window, 'location', {
                configurable: true,
                value: original
            });
        }
    });

    it('discards an in-flight load when its ID disappears and accepts a late Builder default', async () => {
        let finish;
        getGuestRuntimeSpec.mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    finish = resolve;
                })
        );
        const el = mount();
        CurrentPageReference.emit({ state: { formId: 'a0Xold' } });
        await flush();
        CurrentPageReference.emit({ state: {} });
        finish({ versionId: 'old', spec: SPEC });
        await flush();
        expect(el.shadowRoot.querySelector('c-final-form-viewer')).toBeNull();
        expect(el.shadowRoot.querySelector('[role="alert"]')).not.toBeNull();
        getGuestRuntimeSpec.mockResolvedValue({ versionId: 'v2', spec: SPEC });
        el.formId = 'a0Xdefault';
        await flush();
        expect(el.shadowRoot.querySelector('c-final-form-viewer').formId).toBe(
            'a0Xdefault'
        );
    });

    it('gate pass: fetches the projected spec and feeds it to the viewer', async () => {
        getGuestRuntimeSpec.mockResolvedValue({ versionId: 'v1', spec: SPEC });
        const el = mount('a0Xguest');
        await flush();
        await flush();

        expect(getGuestRuntimeSpec).toHaveBeenCalledWith({
            formId: 'a0Xguest',
            langs: expect.any(Array)
        });
        const viewer = el.shadowRoot.querySelector('c-final-form-viewer');
        expect(viewer).not.toBeNull();
        expect(viewer.spec.form.name).toBe('Guest');
        expect(viewer.delegateSubmit).toBe(true);
        // lookup search and signed-in Autofill ask which published version
        expect(viewer.formId).toBe('a0Xguest');
        expect(viewer.versionId).toBe('v1');
        expect(el.shadowRoot.querySelector('.guest-unavailable')).toBeNull();
    });

    it('sends the link language first, then the browser languages', async () => {
        jest.spyOn(navigator, 'languages', 'get').mockReturnValue([
            'de-DE',
            'en'
        ]);
        getGuestRuntimeSpec.mockResolvedValue({ versionId: 'v1', spec: SPEC });
        mount('a0Xlang');
        CurrentPageReference.emit({ state: { lang: 'fr' } });
        await flush();
        await flush();

        expect(getGuestRuntimeSpec).toHaveBeenLastCalledWith({
            formId: 'a0Xlang',
            langs: ['fr', 'de-DE', 'en']
        });
    });

    it('shows the translated closed message the server returns', async () => {
        getGuestRuntimeSpec.mockResolvedValue({
            closed: true,
            closedMessage: 'Termine.'
        });
        const el = mount('a0Xclosed');
        await flush();
        await flush();

        expect(el.shadowRoot.querySelector('c-final-form-viewer')).toBeNull();
        expect(
            el.shadowRoot.querySelector('.guest-unavailable').textContent
        ).toContain('Termine.');
    });

    it('gate fail: shows the generic unavailable message, no viewer', async () => {
        getGuestRuntimeSpec.mockRejectedValue({
            body: { message: 'This form is not available.' }
        });
        const el = mount('a0Xblocked');
        await flush();
        await flush();

        expect(el.shadowRoot.querySelector('c-final-form-viewer')).toBeNull();
        expect(
            el.shadowRoot.querySelector('.guest-unavailable').textContent
        ).toContain('not available');
    });

    it('closed form: shows the closed message, no viewer', async () => {
        getGuestRuntimeSpec.mockResolvedValue({
            closed: true,
            closedMessage: 'Closed for now.'
        });
        const el = mount('a0Xclosed');
        await flush();
        await flush();

        expect(el.shadowRoot.querySelector('c-final-form-viewer')).toBeNull();
        expect(
            el.shadowRoot.querySelector('.guest-unavailable').textContent
        ).toContain('Closed for now.');
    });

    describe('website embed sizing', () => {
        let observer, parentWindow, frames, sample;
        function tick() {
            const batch = Array.from(frames.values());
            frames.clear();
            batch.forEach((cb) => cb());
        }
        const messages = () =>
            parentWindow.postMessage.mock.calls.map(([msg]) => msg);
        const heights = () => messages().map((m) => m.height);

        it.each([true, false])(
            'flushes height before each current root-relative request (opt in %s)',
            async (opted) => {
                getGuestRuntimeSpec.mockResolvedValue({
                    versionId: 'v1',
                    spec: SPEC
                });
                const el = mount('a0Xembed', opted);
                await flush();
                tick();
                const viewer = el.shadowRoot.querySelector(
                    'c-final-form-viewer'
                );
                const send = (top, extent) =>
                    viewer.dispatchEvent(
                        new CustomEvent('viewscroll', {
                            detail: { top, extent }
                        })
                    );
                el.shadowRoot.querySelector(
                    '.guest-root'
                ).getBoundingClientRect = () => ({
                    top: -50,
                    width: 390,
                    height: sample
                });
                parentWindow.postMessage.mockClear();
                sample = 480;
                observer.notify();
                send(46.2);
                tick();
                send(46);
                send(-81);
                send(900);
                send(40, 96);
                send(40, 215);
                send(40, '215');
                for (const top of [NaN, Infinity, '10', undefined]) send(top);
                sample = 0;
                send(1);
                expect(messages()).toEqual([
                    { type: 'finalforms:height', height: 480 },
                    ...(opted
                        ? [96, 96, 0, 479]
                              .map((top) => ({
                                  type: 'finalforms:scrollto',
                                  top
                              }))
                              .concat([
                                  {
                                      type: 'finalforms:scrollto',
                                      top: 90,
                                      extent: 96
                                  },
                                  {
                                      type: 'finalforms:scrollto',
                                      top: 90,
                                      extent: 215
                                  },
                                  { type: 'finalforms:scrollto', top: 90 }
                              ])
                        : [])
                ]);
            }
        );
        beforeEach(() => {
            parentWindow = { postMessage: jest.fn() };
            jest.spyOn(window, 'parent', 'get').mockReturnValue(parentWindow);
            frames = new Map();
            let counter = 0;
            jest.spyOn(window, 'requestAnimationFrame').mockImplementation(
                (cb) => {
                    frames.set(++counter, cb);
                    return counter;
                }
            );
            jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(
                (id) => frames.delete(id)
            );
            sample = 1458.2;
            global.ResizeObserver = class {
                constructor(callback) {
                    this.notify = callback;
                }
                observe(root) {
                    if (!root.classList.contains('guest-root')) return;
                    observer = this;
                    root.getBoundingClientRect = () => ({
                        height: sample,
                        width: 390
                    });
                }
                disconnect = jest.fn();
            };
        });
        it.each([false, true])(
            'skips loading then grows, shrinks and resets after hiding (opt in %s)',
            async (opted) => {
                let resolve;
                getGuestRuntimeSpec.mockImplementationOnce(
                    () =>
                        new Promise((r) => {
                            resolve = r;
                        })
                );
                const el = mount('a0Xembed', opted);
                await flush();
                observer.notify();
                tick();
                expect(messages()).toEqual([]);
                resolve({ versionId: 'v1', spec: SPEC });
                await flush();
                tick();
                expect(
                    el.shadowRoot.querySelector('c-final-form-viewer')
                        .contentSized
                ).toBe(opted);
                expect(heights()).toEqual([1459]);
                observer.notify();
                tick();
                sample = 2000;
                observer.notify();
                sample = 2314;
                observer.notify();
                expect(heights()).toEqual([1459]);
                tick();
                sample = 1459;
                observer.notify();
                tick();
                expect(heights()).toEqual([1459, 2314, 1459]);
                for (const height of [NaN, Infinity, -1, 1459]) {
                    sample = height;
                    observer.notify();
                    tick();
                }
                expect(heights()).toEqual([1459, 2314, 1459]);
                sample = 0;
                observer.notify();
                tick();
                sample = 1459;
                observer.notify();
                tick();
                expect(heights()).toEqual([1459, 2314, 1459, 1459]);
            }
        );
        it.each([false, true])(
            'holds the starting height through a slow layout import (opt in %s)',
            async (opted) => {
                const layout = getLayout('scroll');
                const load = layout.load;
                let finish;
                jest.spyOn(layout, 'load').mockImplementationOnce(
                    () =>
                        new Promise((resolve) => {
                            finish = resolve;
                        })
                );
                getGuestRuntimeSpec.mockResolvedValue({
                    versionId: 'v1',
                    spec: SPEC
                });
                sample = 240;
                const el = mount('a0Xembed', opted);
                await flush();
                const viewer = el.shadowRoot.querySelector(
                    'c-final-form-viewer'
                );
                expect(
                    viewer.shadowRoot.querySelector('.viewer-loading')
                ).not.toBeNull();
                observer.notify();
                tick();
                expect(heights()).toEqual([]);
                finish(await load());
                await flush();
                // Same size as the spinner, so ResizeObserver never fires again.
                tick();
                expect(heights()).toEqual([240]);
                el.remove();
                document.body.appendChild(el);
                await flush();
                tick();
                expect(heights()).toEqual([240, 240]);
            }
        );
        it('measures a viewer error even when the form layout never loads', async () => {
            getGuestRuntimeSpec.mockResolvedValue({
                versionId: 'v1',
                spec: { ...SPEC, specVersion: 99 }
            });
            const el = mount('a0Xembed', true);
            await flush();
            const viewer = el.shadowRoot.querySelector('c-final-form-viewer');
            expect(
                viewer.shadowRoot.querySelector('.viewer-error')
            ).not.toBeNull();
            tick();
            expect(heights()).toEqual([1459]);
        });
        it('posts a ready error at the loading size, cancels stale work and remeasures on reconnect', async () => {
            sample = 88;
            getGuestRuntimeSpec.mockResolvedValue({
                closed: true,
                closedMessage: 'Closed.'
            });
            const el = mount('a0Xfirst', true);
            await flush();
            tick();
            expect(messages()).toEqual([
                { type: 'finalforms:height', height: 88 }
            ]);
            sample = 125;
            observer.notify();
            el.formId = 'a0Xsecond';
            tick();
            sample = 88;
            await flush();
            tick();
            expect(heights()).toEqual([88, 88]);
            const previous = observer;
            observer.notify();
            el.remove();
            expect(previous.disconnect).toHaveBeenCalled();
            expect(frames.size).toBe(0);
            previous.notify();
            tick();
            parentWindow.postMessage.mockClear();
            document.body.appendChild(el);
            await flush();
            tick();
            expect(heights()).toEqual([88]);
        });
        it.each(['direct', 'unsupported'])(
            'preserves the normal page when %s',
            async (mode) => {
                if (mode === 'direct')
                    jest.spyOn(window, 'parent', 'get').mockReturnValue(window);
                else delete global.ResizeObserver;
                getGuestRuntimeSpec.mockResolvedValue({
                    versionId: 'v1',
                    spec: SPEC
                });
                const el = mount('a0Xregular', true);
                await flush();
                tick();
                expect(
                    el.shadowRoot.querySelector('c-final-form-viewer')
                        .contentSized
                ).toBe(false);
                expect(messages()).toEqual([]);
            }
        );
    });

    it('embed bridge: posts the form height to the parent window (A4)', async () => {
        const observed = [];
        global.ResizeObserver = class {
            constructor(cb) {
                this.cb = cb;
            }
            observe(el) {
                observed.push(el);
            }
            disconnect() {}
        };
        jest.spyOn(
            HTMLElement.prototype,
            'getBoundingClientRect'
        ).mockReturnValue({
            height: 320,
            width: 600,
            top: 0,
            left: 0,
            bottom: 320,
            right: 600
        });
        const postSpy = jest.fn();
        jest.spyOn(window, 'parent', 'get').mockReturnValue({
            postMessage: postSpy
        });

        getGuestRuntimeSpec.mockResolvedValue({ versionId: 'v1', spec: SPEC });
        mount('a0Xembed');
        await flush();
        await new Promise((resolve) => requestAnimationFrame(resolve));

        expect(observed.length).toBeGreaterThan(0);
        const msg = postSpy.mock.calls.find(
            (c) => c[0] && c[0].type === 'finalforms:height'
        );
        expect(msg).toBeTruthy();
        expect(msg[0].height).toBe(320);
    });

    it('no honeypot field when spamProtection is off', async () => {
        getGuestRuntimeSpec.mockResolvedValue({ versionId: 'v1', spec: SPEC });
        const el = mount('a0Xnohp');
        await flush();
        await flush();
        expect(el.shadowRoot.querySelector('.hp-field')).toBeNull();
    });

    it('SO-4: a ?c__rt= token fetches the record context and injects it into the viewer', async () => {
        getGuestRuntimeSpec.mockResolvedValue({ versionId: 'v1', spec: SPEC });
        getGuestAutofillContext.mockResolvedValue({
            versionId: 'v1',
            status: 'applied',
            prefill: { el_ln: 'Ada' },
            ruleFacts: { 'record:Plan__c|equals|Pro': true }
        });
        const el = createElement('c-final-guest-host', { is: FinalGuestHost });
        document.body.appendChild(el);
        CurrentPageReference.emit({
            state: { c__formId: 'a0Xtok', c__rt: 'TOKEN123' }
        });
        await flush();
        await flush();
        await flush();

        expect(getGuestAutofillContext).toHaveBeenCalledWith({
            formId: 'a0Xtok',
            versionId: 'v1',
            token: 'TOKEN123'
        });
        const viewer = el.shadowRoot.querySelector('c-final-form-viewer');
        expect(viewer.recordContext).toEqual({
            versionId: 'v1',
            status: 'applied',
            prefill: { el_ln: 'Ada' },
            ruleFacts: { 'record:Plan__c|equals|Pro': true }
        });
    });

    it('SO-4: no token → getGuestAutofillContext is never called', async () => {
        getGuestRuntimeSpec.mockResolvedValue({ versionId: 'v1', spec: SPEC });
        mount('a0Xplain');
        await flush();
        await flush();
        expect(getGuestAutofillContext).not.toHaveBeenCalled();
    });
});

// ---------------------------------------------------------------------------
// Invisible bot checks (IMPL_PLAN_GUEST_BOT_CHECKS): ticket, puzzle, 2 s wait
// ---------------------------------------------------------------------------

function ticketText(tag) {
    return `ticket-${tag}`;
}

function deferred() {
    const d = {};
    d.promise = new Promise((resolve, reject) => {
        d.resolve = resolve;
        d.reject = reject;
    });
    return d;
}

describe('c-final-guest-host bot checks and submit', () => {
    // fake timers drive the 2 s ticket age and the puzzle's yields; the
    // monotonic clock (performance.now) is faked along with them
    const advance = (ms = 0) => jest.advanceTimersByTimeAsync(ms);

    async function mountReady(runtime = {}, formId = 'a0Xguest') {
        getGuestRuntimeSpec.mockResolvedValue({
            versionId: 'v1',
            spec: SPEC,
            ticket: ticketText('one'),
            ...runtime
        });
        const el = mount(formId);
        await advance();
        await advance();
        const viewer = el.shadowRoot.querySelector('c-final-form-viewer');
        return {
            el,
            viewer,
            failSpy: jest.spyOn(viewer, 'failSubmit'),
            doneSpy: jest.spyOn(viewer, 'completeSubmit')
        };
    }

    function request(viewer, payload) {
        viewer.dispatchEvent(
            new CustomEvent('submitrequest', {
                detail: {
                    payload: payload || {
                        answers: { el_ln: 'Riley' },
                        meta: { submissionKey: 'key-1' }
                    }
                }
            })
        );
    }

    const sentMeta = (call = 0) =>
        JSON.parse(submitGuest.mock.calls[call][0].payloadJson).meta;
    const botError = (code) => ({ body: { message: `FINAL_BOT:${code}` } });

    beforeEach(() => {
        jest.useFakeTimers();
        CurrentPageReference.emit(undefined);
        clearLabelOverrides();
        solveTicket.mockReset();
        solveTicket.mockImplementation(() => Promise.resolve('7'));
        submitGuest.mockReset();
        submitGuest.mockResolvedValue({ success: true, childCount: 0 });
        guestTicket.mockReset();
        guestTicket.mockResolvedValue(ticketText('two'));
    });
    afterEach(() => {
        jest.useRealTimers();
        clearLabelOverrides();
    });

    it('starts the puzzle as soon as the ticket arrives, before any submit', async () => {
        await mountReady();
        expect(solveTicket).toHaveBeenCalledTimes(1);
        expect(solveTicket.mock.calls[0][0]).toBe(ticketText('one'));
        expect(solveTicket.mock.calls[0][1].signal.aborted).toBe(false);
        expect(submitGuest).not.toHaveBeenCalled();
    });

    it('hands the current ticket to the viewer for address search', async () => {
        const { viewer } = await mountReady();
        expect(viewer.guestTicket).toBe(ticketText('one'));
    });

    it('hands the viewer no ticket when the server sent none', async () => {
        const { viewer } = await mountReady({ ticket: undefined });
        expect(viewer.guestTicket).toBeNull();
    });

    it('the viewer sees the refreshed ticket after an expiry', async () => {
        submitGuest
            .mockRejectedValueOnce(botError('EXPIRED'))
            .mockResolvedValueOnce({ success: true });
        const { viewer } = await mountReady();
        request(viewer);
        await advance(2000);
        expect(viewer.guestTicket).toBe(ticketText('two'));
    });

    it('delegated submit: sends meta.tk, meta.pow, the other meta and the answers, then completes the viewer', async () => {
        const { viewer, doneSpy } = await mountReady();
        request(viewer);
        await advance(2000);

        expect(submitGuest).toHaveBeenCalledTimes(1);
        const args = submitGuest.mock.calls[0][0];
        expect(args.formId).toBe('a0Xguest');
        const body = JSON.parse(args.payloadJson);
        expect(body.answers).toEqual({ el_ln: 'Riley' });
        expect(body.meta).toEqual({
            submissionKey: 'key-1',
            hp: '',
            specVersionId: 'v1',
            tk: ticketText('one'),
            pow: '7'
        });
        expect(doneSpy).toHaveBeenCalledTimes(1);
    });

    it('waits until two seconds have passed since the ticket arrived', async () => {
        const { viewer } = await mountReady();
        request(viewer);
        await advance(1900);
        expect(submitGuest).not.toHaveBeenCalled();
        await advance(100);
        expect(submitGuest).toHaveBeenCalledTimes(1);
    });

    it('counts the wait from receipt, so a late submit goes straight out', async () => {
        const { viewer } = await mountReady();
        await advance(30000); // the person took a while to fill it in
        request(viewer);
        await advance(0);
        expect(submitGuest).toHaveBeenCalledTimes(1);
    });

    it('holds the send until the puzzle is solved', async () => {
        const puzzle = deferred();
        solveTicket.mockReturnValue(puzzle.promise);
        const { viewer } = await mountReady();
        request(viewer);
        await advance(10000);
        expect(submitGuest).not.toHaveBeenCalled();

        puzzle.resolve('4242');
        await advance(0);
        expect(submitGuest).toHaveBeenCalledTimes(1);
        expect(sentMeta().pow).toBe('4242');
    });

    it('honeypot: renders the bait field and merges its value into meta.hp', async () => {
        const { el, viewer } = await mountReady({
            spec: {
                ...SPEC,
                settings: { ...SPEC.settings, spamProtection: 'honeypot' }
            }
        });
        const hp = el.shadowRoot.querySelector('.hp-field');
        expect(hp).not.toBeNull();
        hp.value = 'http://bot.example';
        request(viewer, { answers: { el_ln: 'X' }, meta: {} });
        await advance(2000);

        expect(sentMeta().hp).toBe('http://bot.example');
        expect(sentMeta().tk).toBe(ticketText('one'));
    });

    it('SO-4: a token-carrying submit sends it as meta.rt (server re-validates)', async () => {
        getGuestRuntimeSpec.mockResolvedValue({
            versionId: 'v1',
            spec: SPEC,
            ticket: ticketText('one')
        });
        getGuestAutofillContext.mockResolvedValue({
            versionId: 'v1',
            status: 'applied',
            prefill: {},
            ruleFacts: {}
        });
        const el = createElement('c-final-guest-host', { is: FinalGuestHost });
        document.body.appendChild(el);
        CurrentPageReference.emit({
            state: { c__formId: 'a0Xtok', c__rt: 'TOKEN123' }
        });
        await advance();
        await advance();
        await advance();

        const viewer = el.shadowRoot.querySelector('c-final-form-viewer');
        request(viewer, { answers: { el_ln: 'X' }, meta: {} });
        await advance(2000);

        expect(sentMeta().rt).toBe('TOKEN123');
        expect(sentMeta().specVersionId).toBe('v1');
        expect(sentMeta().tk).toBe(ticketText('one'));
    });

    it('delegated submit failure: passes a respondent message to the viewer', async () => {
        submitGuest.mockRejectedValue({ body: { message: 'Closed.' } });
        const { viewer, failSpy } = await mountReady();
        request(viewer);
        await advance(2000);

        expect(failSpy).toHaveBeenCalledWith('Closed.');
    });

    it.each([
        undefined,
        null,
        {},
        { message: 'Unavailable' },
        { success: 'true' }
    ])(
        'keeps the form open for a manual retry after an unconfirmed result %j',
        async (result) => {
            submitGuest.mockResolvedValueOnce(result);
            const { viewer, doneSpy, failSpy } = await mountReady();
            request(viewer);
            await advance(2000);
            expect(doneSpy).not.toHaveBeenCalled();
            expect(failSpy).toHaveBeenCalledWith(t('Final_Run_SaveFailed'));
            expect(submitGuest).toHaveBeenCalledTimes(1);

            request(viewer);
            await advance();
            expect(sentMeta(1).submissionKey).toBe(sentMeta(0).submissionKey);
            expect(doneSpy).toHaveBeenCalledTimes(1);
        }
    );

    it('a refused submit (success:false + errors) never completes the viewer: the errors go to it', async () => {
        const errors = [{ message: 'Last name is required.', fields: [] }];
        submitGuest.mockResolvedValue({ success: false, errors });
        const { viewer, doneSpy, failSpy } = await mountReady();
        request(viewer);
        await advance(2000);

        expect(doneSpy).not.toHaveBeenCalled();
        expect(failSpy).toHaveBeenCalledWith(null, { errors });
    });

    it('EXPIRED: fetches a fresh ticket, waits its two seconds and resends ONCE with the same payload', async () => {
        submitGuest
            .mockRejectedValueOnce(botError('EXPIRED'))
            .mockResolvedValueOnce({ success: true });
        const { viewer, doneSpy, failSpy } = await mountReady();
        request(viewer);
        await advance(2000);

        expect(guestTicket).toHaveBeenCalledTimes(1);
        expect(guestTicket).toHaveBeenCalledWith({ formId: 'a0Xguest' });
        expect(solveTicket).toHaveBeenCalledTimes(2);
        expect(solveTicket.mock.calls[1][0]).toBe(ticketText('two'));
        // the fresh ticket is too young to send yet
        expect(submitGuest).toHaveBeenCalledTimes(1);
        await advance(1900);
        expect(submitGuest).toHaveBeenCalledTimes(1);
        await advance(100);

        expect(submitGuest).toHaveBeenCalledTimes(2);
        const first = JSON.parse(submitGuest.mock.calls[0][0].payloadJson);
        const second = JSON.parse(submitGuest.mock.calls[1][0].payloadJson);
        expect(second.answers).toEqual(first.answers);
        expect(second.meta.submissionKey).toBe(first.meta.submissionKey);
        expect(second.meta.specVersionId).toBe(first.meta.specVersionId);
        expect(second.meta.tk).toBe(ticketText('two'));
        expect(doneSpy).toHaveBeenCalledTimes(1);
        expect(failSpy).not.toHaveBeenCalled();
    });

    describe('starting an upload', () => {
        const PLAIN =
            'Files could not be verified. Try again or reload the form.';
        /** The viewer asks the page to run an upload step. */
        const upload = (viewer, operation = { action: 'create' }) => {
            const reply = { resolve: jest.fn(), reject: jest.fn() };
            viewer.dispatchEvent(
                new CustomEvent('uploadrequest', {
                    detail: { operation, ...reply }
                })
            );
            return reply;
        };
        const sentTickets = () =>
            uploadRequest.mock.calls.map(
                ([args]) => JSON.parse(args.requestJson).ticket
            );
        /** What the respondent would read. */
        const words = ({ reject }) => {
            const error = reject.mock.calls[0][0];
            return error.body?.message || error.message;
        };
        beforeEach(() => uploadRequest.mockReset());

        it('an expired page ticket is renewed and the upload starts, with nothing for the person to do', async () => {
            uploadRequest
                .mockRejectedValueOnce(botError('EXPIRED'))
                .mockResolvedValueOnce({ sessionToken: 's' });
            const { viewer } = await mountReady();
            await advance(2 * 60 * 60 * 1000 + 1000);
            const reply = upload(viewer);
            await advance(0);
            // the fresh ticket waits out its own two seconds
            expect(uploadRequest).toHaveBeenCalledTimes(1);
            await advance(2000);
            expect(sentTickets()).toEqual([
                ticketText('one'),
                ticketText('two')
            ]);
            expect(reply.resolve).toHaveBeenCalledWith({ sessionToken: 's' });
            expect(reply.reject).not.toHaveBeenCalled();
        });

        it('expired twice: one renewal only, then plain words', async () => {
            uploadRequest.mockRejectedValue(botError('EXPIRED'));
            const { viewer } = await mountReady();
            const reply = upload(viewer);
            await advance(10000);
            expect(uploadRequest).toHaveBeenCalledTimes(2);
            expect(guestTicket).toHaveBeenCalledTimes(1);
            expect(words(reply)).toBe(PLAIN);
        });

        it.each(['INVALID', 'PROOF', 'USED', 'TOO_FAST', 'SOMETHING_NEW'])(
            'never shows the internal code %s, and does not renew for it',
            async (code) => {
                uploadRequest.mockRejectedValue(botError(code));
                const { viewer } = await mountReady();
                const reply = upload(viewer);
                await advance(10000);
                expect(uploadRequest).toHaveBeenCalledTimes(1);
                expect(guestTicket).not.toHaveBeenCalled();
                expect(words(reply)).toBe(PLAIN);
            }
        );

        it('the form closed meanwhile: the person reads that', async () => {
            const closed = { body: { message: 'This form is closed.' } };
            uploadRequest.mockRejectedValue(botError('EXPIRED'));
            const { viewer } = await mountReady();
            guestTicket.mockRejectedValue(closed);
            const reply = upload(viewer);
            await advance(10000);
            expect(reply.reject).toHaveBeenCalledWith(closed);
        });

        it('two starts at once share one renewal', async () => {
            uploadRequest.mockImplementation(async ({ requestJson }) => {
                if (JSON.parse(requestJson).ticket === ticketText('one'))
                    throw botError('EXPIRED');
                return { sessionToken: 's' };
            });
            const { viewer } = await mountReady();
            const first = upload(viewer);
            const second = upload(viewer);
            await advance(10000);
            expect(guestTicket).toHaveBeenCalledTimes(1);
            expect(first.resolve).toHaveBeenCalledTimes(1);
            expect(second.resolve).toHaveBeenCalledTimes(1);
        });

        it('a renewal that failed is asked again on Retry', async () => {
            uploadRequest
                .mockRejectedValueOnce(botError('EXPIRED'))
                .mockRejectedValueOnce(botError('EXPIRED'))
                .mockResolvedValue({ sessionToken: 's' });
            const { viewer } = await mountReady();
            guestTicket.mockRejectedValueOnce(new Error('network'));
            const lost = upload(viewer);
            await advance(10000);
            expect(lost.reject).toHaveBeenCalledTimes(1);
            const retry = upload(viewer);
            await advance(10000);
            expect(guestTicket).toHaveBeenCalledTimes(2);
            expect(retry.resolve).toHaveBeenCalledWith({ sessionToken: 's' });
        });

        it('later upload steps carry no ticket and are sent once', async () => {
            const refused = { body: { message: 'No more files.' } };
            uploadRequest.mockRejectedValue(refused);
            const { viewer } = await mountReady();
            const reply = upload(viewer, {
                action: 'reserve',
                sessionToken: 's'
            });
            await advance(10000);
            expect(sentTickets()).toEqual([undefined]);
            expect(reply.reject).toHaveBeenCalledWith(refused);
        });
    });

    it('EXPIRED twice: one refresh only, then the ordinary "could not save"', async () => {
        submitGuest.mockRejectedValue(botError('EXPIRED'));
        const { viewer, failSpy, doneSpy } = await mountReady();
        request(viewer);
        await advance(2000);
        await advance(2000);
        await advance(2000);

        expect(guestTicket).toHaveBeenCalledTimes(1);
        expect(submitGuest).toHaveBeenCalledTimes(2);
        expect(failSpy).toHaveBeenCalledTimes(1);
        expect(failSpy).toHaveBeenCalledWith(t('Final_Run_SaveFailed'));
        expect(doneSpy).not.toHaveBeenCalled();
    });

    it('EXPIRED but the form closed meanwhile: the server says so, not "try again"', async () => {
        submitGuest.mockRejectedValue(botError('EXPIRED'));
        guestTicket.mockRejectedValue({
            body: { message: 'This form is closed.' }
        });
        const { viewer, failSpy } = await mountReady();
        request(viewer);
        await advance(2000);

        expect(submitGuest).toHaveBeenCalledTimes(1);
        expect(failSpy).toHaveBeenCalledWith('This form is closed.');
    });

    it('EXPIRED and the refresh fails with no message: "could not save"', async () => {
        submitGuest.mockRejectedValue(botError('EXPIRED'));
        guestTicket.mockRejectedValue(new Error('network'));
        const { viewer, failSpy } = await mountReady();
        request(viewer);
        await advance(2000);

        expect(failSpy).toHaveBeenCalledWith(t('Final_Run_SaveFailed'));
    });

    it('no ticket and the fetch returns none: Submit is released, never left spinning', async () => {
        guestTicket.mockResolvedValue('');
        const { viewer, failSpy } = await mountReady({ ticket: undefined });
        request(viewer);
        await advance(2000);

        expect(submitGuest).not.toHaveBeenCalled();
        expect(failSpy).toHaveBeenCalledWith(t('Final_Run_SaveFailed'));
    });

    it('USED: tells the respondent, keeps their answers and locks Submit for the visit', async () => {
        submitGuest.mockRejectedValue(botError('USED'));
        const { viewer, failSpy } = await mountReady();
        request(viewer);
        await advance(2000);

        expect(failSpy).toHaveBeenCalledTimes(1);
        expect(failSpy).toHaveBeenCalledWith(t('Final_Run_AlreadySent'), {
            locked: true
        });
        expect(t('Final_Run_AlreadySent')).toContain('already received');
        expect(guestTicket).not.toHaveBeenCalled();
    });

    it('TOO_FAST: shows the retry message; the next Submit reuses the same ticket', async () => {
        submitGuest
            .mockRejectedValueOnce(botError('TOO_FAST'))
            .mockResolvedValueOnce({ success: true });
        const { viewer, failSpy, doneSpy } = await mountReady();
        request(viewer);
        await advance(2000);

        expect(failSpy).toHaveBeenCalledWith(t('Final_Run_TooFast'));
        expect(failSpy.mock.calls[0][1]).toBeUndefined(); // not locked
        expect(t('Final_Run_TooFast')).toContain('submit again');

        request(viewer);
        await advance(0);
        expect(submitGuest).toHaveBeenCalledTimes(2);
        expect(sentMeta(1).tk).toBe(ticketText('one'));
        expect(guestTicket).not.toHaveBeenCalled();
        expect(doneSpy).toHaveBeenCalledTimes(1);
    });

    it.each(['INVALID', 'PROOF', 'SOMETHING_NEW'])(
        '%s: "could not save", no refresh, never the raw code',
        async (code) => {
            submitGuest.mockRejectedValue(botError(code));
            const { viewer, failSpy } = await mountReady();
            request(viewer);
            await advance(2000);

            expect(guestTicket).not.toHaveBeenCalled();
            expect(submitGuest).toHaveBeenCalledTimes(1);
            expect(failSpy).toHaveBeenCalledWith(t('Final_Run_SaveFailed'));
            expect(JSON.stringify(failSpy.mock.calls)).not.toContain(
                'FINAL_BOT'
            );
        }
    );

    it.each([
        'Failed to get error from response',
        'Disconnected or Canceled',
        'Failed to fetch',
        'NetworkError when attempting to fetch resource.'
    ])(
        'replaces the transport diagnostic %s with translated retry wording',
        async (message) => {
            setLabelOverrides({ Final_Run_SaveFailed: 'Veuillez réessayer.' });
            submitGuest.mockRejectedValue({ body: { message } });
            const { viewer, failSpy } = await mountReady();
            request(viewer);
            await advance(2000);
            expect(failSpy).toHaveBeenCalledWith('Veuillez réessayer.');
            expect(submitGuest).toHaveBeenCalledTimes(1);
        }
    );

    it('a lost connection is never resent automatically', async () => {
        submitGuest.mockRejectedValue(new Error('Failed to fetch'));
        const { viewer, failSpy } = await mountReady();
        request(viewer);
        await advance(2000);
        await advance(30000);

        expect(submitGuest).toHaveBeenCalledTimes(1);
        expect(guestTicket).not.toHaveBeenCalled();
        expect(failSpy).toHaveBeenCalledTimes(1);
        expect(failSpy).toHaveBeenCalledWith(t('Final_Run_SaveFailed'));
    });

    it("new messages follow the respondent's active language", async () => {
        setLabelOverrides({
            Final_Run_TooFast: 'Trop rapide !',
            Final_Run_AlreadySent: 'Deja envoye.'
        });
        submitGuest
            .mockRejectedValueOnce(botError('TOO_FAST'))
            .mockRejectedValueOnce(botError('USED'));
        const { viewer, failSpy } = await mountReady();
        request(viewer);
        await advance(2000);
        request(viewer);
        await advance(0);

        expect(failSpy.mock.calls[0][0]).toBe('Trop rapide !');
        expect(failSpy.mock.calls[1][0]).toBe('Deja envoye.');
    });

    it('a puzzle that errors out stops the busy state and keeps the answers', async () => {
        solveTicket.mockReturnValue(Promise.reject(new Error('boom')));
        const { viewer, failSpy } = await mountReady();
        request(viewer);
        await advance(2000);

        expect(submitGuest).not.toHaveBeenCalled();
        expect(failSpy).toHaveBeenCalledWith(t('Final_Run_SaveFailed'));
    });

    it('two quick requests make one send (one sequence in flight)', async () => {
        const { viewer } = await mountReady();
        request(viewer);
        request(viewer);
        request(viewer);
        await advance(2000);

        expect(submitGuest).toHaveBeenCalledTimes(1);
    });

    it('a server that sent no ticket: one is fetched when Submit is pressed', async () => {
        const { viewer, doneSpy } = await mountReady({ ticket: undefined });
        expect(solveTicket).not.toHaveBeenCalled();
        request(viewer);
        await advance(0);
        expect(guestTicket).toHaveBeenCalledTimes(1);
        await advance(2000);

        expect(sentMeta().tk).toBe(ticketText('two'));
        expect(doneSpy).toHaveBeenCalled();
    });

    it('a reload cancels the old puzzle and an unfinished send never fires', async () => {
        const { viewer, failSpy, doneSpy } = await mountReady();
        const oldSignal = solveTicket.mock.calls[0][1].signal;
        request(viewer);
        await advance(500); // still inside the two second wait

        getGuestRuntimeSpec.mockResolvedValue({
            versionId: 'v2',
            spec: SPEC,
            ticket: ticketText('other')
        });
        CurrentPageReference.emit({ state: { formId: 'a0Xother' } });
        await advance(0);
        await advance(0);
        await advance(5000);

        expect(oldSignal.aborted).toBe(true);
        expect(solveTicket.mock.calls[1][0]).toBe(ticketText('other'));
        expect(submitGuest).not.toHaveBeenCalled();
        expect(failSpy).not.toHaveBeenCalled();
        expect(doneSpy).not.toHaveBeenCalled();
    });

    it('a late reply for the old respondent cannot touch the new viewer', async () => {
        const reply = deferred();
        submitGuest.mockReturnValue(reply.promise);
        const { viewer, doneSpy: oldDone } = await mountReady();
        request(viewer);
        await advance(2000);
        expect(submitGuest).toHaveBeenCalledTimes(1);

        getGuestRuntimeSpec.mockResolvedValue({
            versionId: 'v2',
            spec: SPEC,
            ticket: ticketText('other')
        });
        CurrentPageReference.emit({ state: { formId: 'a0Xother' } });
        await advance(0);
        await advance(0);
        const el = document.body.querySelector('c-final-guest-host');
        const newViewer = el.shadowRoot.querySelector('c-final-form-viewer');
        const newDone = jest.spyOn(newViewer, 'completeSubmit');
        const newFail = jest.spyOn(newViewer, 'failSubmit');

        reply.resolve({ success: true });
        await advance(0);

        expect(oldDone).not.toHaveBeenCalled();
        expect(newDone).not.toHaveBeenCalled();
        expect(newFail).not.toHaveBeenCalled();
    });

    it('leaving the page cancels the puzzle', async () => {
        const { el } = await mountReady();
        const signal = solveTicket.mock.calls[0][1].signal;
        document.body.removeChild(el);
        expect(signal.aborted).toBe(true);
    });
});
