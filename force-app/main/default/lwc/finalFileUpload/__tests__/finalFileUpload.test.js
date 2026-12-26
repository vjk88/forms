import { createElement } from 'lwc';
import FinalFileUpload from 'c/finalFileUpload';
import { readFileSync } from 'fs';
import { resolve as path } from 'path';

const flush = () =>
    new Promise((resolve) => {
        setTimeout(resolve, 0);
    });
const TAG = {
    tag: 't1.attempt.version.ZG9jcw.1795700000.0.sig',
    markerField: 'Final_Upload_fileupload__c',
    accept: '.txt',
    maxBytes: 10485760
};
const ready = (key, name, elementId = 'docs') => ({
    key,
    elementId,
    state: 'READY',
    name,
    sizeBytes: 6
});
function mount({ preview = false, config = { multiple: true } } = {}) {
    const el = createElement('c-final-file-upload', { is: FinalFileUpload });
    el.elementId = 'docs';
    el.label = 'Documents';
    el.config = config;
    el.preview = preview;
    return el;
}
/** Answers reserve with the tag and status with `files()`. */
function serve(el, files = () => []) {
    const calls = [];
    el.addEventListener('uploadoperation', (event) => {
        const op = event.detail.operation;
        calls.push(op);
        if (op.action === 'reserve') event.detail.resolve(TAG);
        else if (op.action === 'status')
            event.detail.resolve({ files: files() });
        else event.detail.resolve({ files: [] });
    });
    return calls;
}
const finish = (el, names = []) =>
    el.shadowRoot.querySelector('lightning-file-upload').dispatchEvent(
        new CustomEvent('uploadfinished', {
            detail: { files: names.map((name) => ({ name })) }
        })
    );
afterEach(() => {
    document.body.replaceChildren();
    jest.clearAllMocks();
});

describe('file upload: one tag per question, rows from the server', () => {
    it('asks for the tag on mount without touching the answer', async () => {
        const el = mount();
        const changed = jest.fn();
        el.addEventListener('valuechange', changed);
        const calls = serve(el);
        document.body.appendChild(el);
        const uploader = el.shadowRoot.querySelector('lightning-file-upload');
        expect(uploader.disabled).toBe(true); // unusable until signed
        const group = uploader.closest('[role="group"]');
        expect(
            el.shadowRoot.querySelector('.fu-help[role="status"]').textContent
        ).toBe('Preparing upload…');
        expect(group.getAttribute('aria-busy')).toBe('true');
        const early = new CustomEvent('drop', { cancelable: true });
        group.dispatchEvent(early);
        expect(early.defaultPrevented).toBe(true); // greyed: drop swallowed
        await flush();
        expect(calls.map((c) => c.action)).toEqual(['reserve']);
        expect(changed).not.toHaveBeenCalled();
        expect(uploader.disabled).toBe(false);
        expect(uploader.fileFieldValue).toBe(TAG.tag);
        expect(uploader.multiple).toBe(true);
        expect(uploader.recordId).toBeUndefined();
        expect(uploader.label).toBeUndefined();
        // the question names the group around this one; here, what it accepts
        const guidance = group.getAttribute('aria-labelledby');
        expect(
            [...el.shadowRoot.querySelectorAll('.fu-help')].some(
                (n) => n.id === guidance
            )
        ).toBe(true);
        expect(group.hasAttribute('aria-label')).toBe(false);
        expect(group.getAttribute('aria-busy')).toBe('false');
        const later = new CustomEvent('drop', { cancelable: true });
        group.dispatchEvent(later);
        expect(later.defaultPrevented).toBe(false); // native input takes it
        expect(
            el.shadowRoot.querySelector('.fu-help[role="status"]')
        ).toBeNull();
        expect(el.shadowRoot.querySelectorAll('.fu-row')).toHaveLength(0);
        const labels = [
            ...el.shadowRoot.querySelectorAll('lightning-button')
        ].map((b) => b.label);
        expect(labels).not.toContain('Retry');
        expect(labels).not.toContain('Add a file');
    });

    it('shows every arrived file for this question and keeps the same tag', async () => {
        const el = mount();
        const changed = jest.fn();
        el.addEventListener('valuechange', changed);
        let arrived = [];
        const calls = serve(el, () => arrived);
        document.body.appendChild(el);
        await flush();
        arrived = [
            ready('k1', 'one.txt'),
            ready('k2', 'two.txt'),
            ready('x', 'other.txt', 'other') // another question's file
        ];
        finish(el, ['one.txt', 'two.txt']);
        await flush();
        const value = changed.mock.calls.at(-1)[0].detail.value;
        expect(value.map((row) => row.key)).toEqual(['k1', 'k2']);
        expect(value[0]).toMatchObject({
            kind: 'stagedV1',
            name: 'one.txt',
            sizeBytes: 6,
            state: 'ready'
        });
        expect(value[0].documentId).toBeUndefined();
        expect(calls.map((c) => c.action)).toEqual(['reserve', 'status']);
        expect(
            el.shadowRoot.querySelector('lightning-file-upload').fileFieldValue
        ).toBe(TAG.tag);
    });

    it('holds Submit with pending rows until the status reply', async () => {
        const el = mount();
        const changed = jest.fn();
        el.addEventListener('valuechange', changed);
        let release;
        el.addEventListener('uploadoperation', (event) => {
            if (event.detail.operation.action === 'reserve')
                event.detail.resolve(TAG);
            else release = event.detail.resolve;
        });
        document.body.appendChild(el);
        await flush();
        finish(el, ['a.txt', 'b.txt']);
        await flush();
        const pending = changed.mock.calls.at(-1)[0].detail.value;
        expect(pending.map((row) => [row.name, row.state])).toEqual([
            ['a.txt', 'pending'],
            ['b.txt', 'pending']
        ]);
        expect(
            el.shadowRoot.querySelector('lightning-file-upload').disabled
        ).toBe(true);
        release({ files: [ready('k1', 'a.txt')] });
        await flush();
        const settled = changed.mock.calls.at(-1)[0].detail.value;
        expect(settled.map((row) => [row.key, row.state])).toEqual([
            ['k1', 'ready']
        ]);
    });

    it('a confirmed empty reply (cancel or refusal) leaves no row and no error', async () => {
        const el = mount();
        const changed = jest.fn();
        el.addEventListener('valuechange', changed);
        serve(el, () => []);
        document.body.appendChild(el);
        await flush();
        finish(el);
        await flush();
        expect(changed.mock.calls.at(-1)[0].detail.value).toEqual([]);
        expect(el.shadowRoot.querySelector('[role="alert"]')).toBeNull();
        expect(
            el.shadowRoot.querySelector('lightning-file-upload').disabled
        ).toBe(false);
    });

    it('keeps pending rows with Retry when the arrival check fails', async () => {
        const el = mount();
        const changed = jest.fn();
        el.addEventListener('valuechange', changed);
        el.addEventListener('uploadoperation', (event) => {
            if (event.detail.operation.action === 'reserve')
                event.detail.resolve(TAG);
            else event.detail.reject(new Error('network'));
        });
        document.body.appendChild(el);
        await flush();
        finish(el, ['sample.txt']);
        await flush();
        const value = changed.mock.calls.at(-1)[0].detail.value;
        expect(value).toHaveLength(1);
        expect(value[0]).toMatchObject({
            state: 'pending',
            name: 'sample.txt'
        });
        const labels = [
            ...el.shadowRoot.querySelectorAll('lightning-button')
        ].map((b) => b.label);
        expect(labels).toContain('Retry');
        expect(el.shadowRoot.querySelector('[role="alert"]')).not.toBeNull();
        // No server key yet, so its × cannot be used; Retry is the way out.
        expect(
            el.shadowRoot.querySelector('lightning-button-icon').disabled
        ).toBe(true);
    });

    it('removes a file by its server key', async () => {
        const el = mount();
        el.value = [
            { kind: 'stagedV1', key: 'k1', name: 'a.txt', state: 'ready' }
        ];
        const calls = serve(el);
        document.body.appendChild(el);
        await flush();
        el.shadowRoot.querySelector('lightning-button-icon').click();
        await flush();
        expect(calls.at(-1)).toMatchObject({ action: 'remove', fileKey: 'k1' });
        expect(el.value).toEqual([]);
    });

    it('a single-file question stops offering the uploader once it has a file', async () => {
        const el = mount({ config: { multiple: false } });
        let arrived = [];
        const calls = serve(el, () => arrived);
        document.body.appendChild(el);
        await flush();
        expect(
            el.shadowRoot.querySelector('lightning-file-upload').multiple
        ).toBe(false);
        arrived = [ready('k1', 'one.txt')];
        finish(el, ['one.txt']);
        await flush();
        expect(el.shadowRoot.querySelector('lightning-file-upload')).toBeNull();
        expect(calls.filter((c) => c.action === 'reserve')).toHaveLength(1);
    });

    it('simulates metadata only in preview without creating upload requests', async () => {
        const el = mount({ preview: true });
        const request = jest.fn();
        const changed = jest.fn();
        el.addEventListener('uploadoperation', request);
        el.addEventListener('valuechange', changed);
        document.body.appendChild(el);
        const input = el.shadowRoot.querySelector('input[type="file"]');
        Object.defineProperty(input, 'files', {
            value: [new File(['sample'], 'sample.txt')]
        });
        input.dispatchEvent(new CustomEvent('change'));
        await flush();
        expect(request).not.toHaveBeenCalled();
        expect(el.shadowRoot.querySelector('lightning-file-upload')).toBeNull();
        expect(changed.mock.calls[0][0].detail.value[0]).toMatchObject({
            kind: 'preview',
            name: 'sample.txt',
            sizeBytes: 6
        });
        expect(changed.mock.calls[0][0].detail.value[0].base64).toBeUndefined();
    });

    it.each([true, false])(
        'rechecks an unconfirmed removal when the file still exists: %s',
        async (stillExists) => {
            const el = mount();
            el.value = [
                { kind: 'stagedV1', key: 'k1', name: 'a.txt', state: 'ready' }
            ];
            el.addEventListener('uploadoperation', (event) => {
                if (event.detail.operation.action === 'remove')
                    event.detail.reject({
                        body: { message: 'Try removing again.' }
                    });
                else if (event.detail.operation.action === 'status')
                    event.detail.resolve({
                        files: stillExists ? [ready('k1', 'a.txt')] : []
                    });
                else event.detail.resolve(TAG);
            });
            document.body.appendChild(el);
            await flush();
            el.shadowRoot.querySelector('lightning-button-icon').click();
            await flush();
            expect(el.value[0]).toMatchObject({ key: 'k1', state: 'pending' });
            expect(
                el.shadowRoot.querySelector('[role="alert"]').textContent
            ).toContain('Try removing again');
            el.shadowRoot.querySelector('lightning-button').click();
            await flush();
            expect(el.value).toMatchObject(
                stillExists ? [{ key: 'k1', state: 'ready' }] : []
            );
            expect(el.shadowRoot.querySelector('[role="alert"]')).toBeNull();
        }
    );

    it('offers Retry when the tag could not be prepared', async () => {
        const el = mount();
        let fail = true;
        el.addEventListener('uploadoperation', (event) => {
            if (fail) event.detail.reject(new Error('Upload is unavailable.'));
            else event.detail.resolve(TAG);
        });
        document.body.appendChild(el);
        await flush();
        const retry = [
            ...el.shadowRoot.querySelectorAll('lightning-button')
        ].find((b) => b.label === 'Retry');
        expect(retry).toBeTruthy();
        fail = false;
        retry.click();
        await flush();
        expect(
            el.shadowRoot.querySelector('lightning-file-upload').disabled
        ).toBe(false);
        expect(el.shadowRoot.querySelector('[role="alert"]')).toBeNull();
    });

    describe('what it says when something fails', () => {
        const PLAIN =
            'Files could not be verified. Try again or reload the form.';
        const alertText = (el) =>
            el.shadowRoot.querySelector('[role="alert"]')?.textContent;
        /** The first request (the question's tag) fails with `error`. */
        const failWith = async (error, config) => {
            const el = mount({ config });
            el.addEventListener('uploadoperation', (event) =>
                event.detail.reject(error)
            );
            document.body.appendChild(el);
            await flush();
            return el;
        };

        it.each([
            [
                'a public page',
                {
                    status: 500,
                    body: { message: 'Failed to get error from response' }
                }
            ],
            [
                'a Lightning page',
                { status: 500, body: { message: 'Disconnected or Canceled' } }
            ],
            ['no reply at all', { status: 0, body: { message: 'x' } }],
            ['the browser', new TypeError('Failed to fetch')]
        ])(
            'a lost connection gets plain words, not the raw text from %s',
            async (_from, error) => {
                expect(alertText(await failWith(error))).toBe(PLAIN);
            }
        );

        it('a reason the server gives stays as it is', async () => {
            const reason = 'This form reached its response limit.';
            const el = await failWith({
                status: 500,
                body: { message: reason }
            });
            expect(alertText(el)).toBe(reason);
        });

        it("the plain words follow the question's own translation", async () => {
            const words = 'Fichiers non vérifiés. Réessayez.';
            const el = await failWith(
                { status: 500, body: { message: 'Disconnected or Canceled' } },
                {
                    multiple: true,
                    questionLabels: { Final_Run_UploadUnavailable: words }
                }
            );
            expect(alertText(el)).toBe(words);
        });

        it('losing the connection while checking or removing a file is plain too', async () => {
            const el = mount();
            let failing;
            el.addEventListener('uploadoperation', (event) => {
                const { operation, resolve, reject } = event.detail;
                if (operation.action === failing)
                    reject({
                        status: 500,
                        body: { message: 'Disconnected or Canceled' }
                    });
                else if (operation.action === 'reserve') resolve(TAG);
                else resolve({ files: [ready('k1', 'a.txt')] });
            });
            document.body.appendChild(el);
            await flush();
            failing = 'status';
            finish(el, ['a.txt']);
            await flush();
            expect(alertText(el)).toBe(
                'Upload status is unknown. Retry checking or cancel this upload.'
            );
            failing = 'remove';
            [...el.shadowRoot.querySelectorAll('lightning-button')]
                .find((b) => b.label === 'Retry')
                .click();
            await flush();
            el.shadowRoot.querySelector('lightning-button-icon').click();
            await flush();
            expect(alertText(el)).toBe(PLAIN);
        });
    });

    it('paints its error like every other error on the form, in the color the theme keeps readable', () => {
        // It once asked for --c-error, a name nothing sets, so the message
        // fell back to the normal text color.
        const css = readFileSync(
            path(__dirname, '../finalFileUpload.css'),
            'utf8'
        );
        const rule = css.match(/\.fu-error\s*\{([^}]*)\}/)[1];
        expect(rule).toMatch(
            /color:\s*var\(--c-error-text,\s*var\(--c-field-error,\s*#b42318\)\)/
        );
        expect(css).not.toMatch(/var\(--c-error[,)]/);
    });

    describe('a form left open past the two hours a tag lasts', () => {
        const TWO_HOURS = 2 * 60 * 60 * 1000;
        let visibility;
        let renewals;
        beforeEach(() => {
            jest.useFakeTimers();
            renewals = 'work';
            visibility = jest
                .spyOn(document, 'visibilityState', 'get')
                .mockReturnValue('visible');
        });
        afterEach(() => {
            document.body.replaceChildren();
            visibility.mockRestore();
            jest.useRealTimers();
        });
        const advance = (ms) => jest.advanceTimersByTimeAsync(ms);
        const uploader = (el) =>
            el.shadowRoot.querySelector('lightning-file-upload');
        async function open() {
            const el = mount();
            const calls = [];
            el.addEventListener('uploadoperation', (event) => {
                const { operation, resolve, reject } = event.detail;
                calls.push(operation.action);
                if (operation.action !== 'reserve')
                    return resolve({ files: [] });
                if (calls.length > 1 && renewals === 'fail')
                    return reject(new Error('offline'));
                return resolve({
                    ...TAG,
                    tag: `tag-${calls.length}`,
                    endsAt: Date.now() + TWO_HOURS
                });
            });
            document.body.appendChild(el);
            await advance(0);
            return { el, calls };
        }

        it('swaps in a fresh tag, and the button stays usable meanwhile', async () => {
            const { el, calls } = await open();
            await advance(TWO_HOURS - 1);
            expect(calls).toEqual(['reserve']);
            await advance(1);
            expect(calls).toEqual(['reserve', 'reserve']);
            expect(uploader(el).fileFieldValue).toBe('tag-2');
            expect(uploader(el).disabled).toBe(false);
        });

        it('waits while the tab is in the background, and renews when the person returns', async () => {
            const { el, calls } = await open();
            visibility.mockReturnValue('hidden');
            await advance(3 * TWO_HOURS);
            expect(calls).toEqual(['reserve']);
            visibility.mockReturnValue('visible');
            document.dispatchEvent(new CustomEvent('visibilitychange'));
            await advance(0);
            expect(uploader(el).fileFieldValue).toBe('tag-2');
        });

        it('a renewal that fails says nothing; the next upload check gets the tag', async () => {
            const { el, calls } = await open();
            renewals = 'fail';
            await advance(TWO_HOURS);
            expect(calls).toEqual(['reserve', 'reserve']);
            expect(el.shadowRoot.querySelector('.fu-error')).toBeNull();
            renewals = 'work';
            finish(el, ['cv.pdf']); // refused by the server: its tag was over
            await advance(0);
            // no row is left behind to hold Submit, and the tag is fresh
            expect(el.value).toEqual([]);
            expect(uploader(el).fileFieldValue).toBe('tag-4');
            expect(uploader(el).disabled).toBe(false);
        });

        it('stops asking once the question is gone', async () => {
            const { el, calls } = await open();
            el.remove();
            await advance(2 * TWO_HOURS);
            document.dispatchEvent(new CustomEvent('visibilitychange'));
            await advance(0);
            expect(calls).toEqual(['reserve']);
        });
    });

    it('ignores a tag response after the control unmounts', async () => {
        const el = mount();
        const changed = jest.fn();
        let release;
        el.addEventListener('valuechange', changed);
        el.addEventListener('uploadoperation', (event) => {
            release = event.detail.resolve;
        });
        document.body.appendChild(el);
        el.remove();
        release(TAG);
        await flush();
        expect(changed).not.toHaveBeenCalled();
    });
});
