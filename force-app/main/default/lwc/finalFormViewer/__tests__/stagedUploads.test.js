import { createElement } from 'lwc';
import FinalFormViewer from 'c/finalFormViewer';
import getSpecEnvelope from '@salesforce/apex/FinalRuntimeController.getSpecEnvelope';
import submitForm from '@salesforce/apex/FinalSubmitController.submitForm';
import uploadRequest from '@salesforce/apex/FinalUploadController.uploadRequest';
jest.mock(
    '@salesforce/apex/FinalRuntimeController.getSpecEnvelope',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalSubmitController.submitForm',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalUploadController.uploadRequest',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
function find(root, selector) {
    const own = root.querySelector(selector);
    if (own) return own;
    for (const child of root.querySelectorAll('*')) {
        if (child.shadowRoot) {
            const found = find(child.shadowRoot, selector);
            if (found) return found;
        }
    }
    return null;
}
const spec = {
    specVersion: 1,
    form: { type: 'form', name: 'Uploads', targetObject: 'Contact' },
    layout: { type: 'scroll', options: {} },
    header: { style: 'none' },
    theme: null,
    settings: { uploads: { transport: 'stagedV1' } },
    pages: [
        {
            id: 'pg',
            sections: [
                {
                    id: 'sec',
                    elements: [
                        {
                            id: 'docs',
                            type: 'file',
                            label: 'Documents',
                            config: { multiple: true }
                        }
                    ]
                }
            ]
        }
    ]
};
/** `setup(viewer)` runs before the viewer connects, so listeners catch the
 *  slot the file control reserves as soon as it appears. */
async function mount(setup) {
    const viewer = createElement('c-final-form-viewer', {
        is: FinalFormViewer
    });
    viewer.formId = 'form-a';
    viewer.versionId = 'version-a';
    viewer.delegateSubmit = true;
    viewer.spec = JSON.parse(JSON.stringify(spec));
    if (setup) setup(viewer);
    document.body.appendChild(viewer);
    await flush();
    await flush();
    return viewer;
}
afterEach(() => {
    document.body.replaceChildren();
    jest.clearAllMocks();
});
const slot = {
    tag: 't1.attempt.version.ZG9jcw.1795700000.0.sig',
    markerField: 'Final_Upload_fileupload__c'
};
/** Session, tag and status answers; `arrived()` is what status reports. */
function server(viewer, arrived = () => []) {
    const actions = [];
    viewer.addEventListener('uploadrequest', (event) => {
        const action = event.detail.operation.action;
        actions.push(action);
        event.detail.resolve(
            action === 'create'
                ? { sessionToken: 's1.attempt.sig' }
                : action === 'reserve'
                  ? slot
                  : { files: arrived() }
        );
    });
    return actions;
}
/** A file the respondent already attached. */
function attach(viewer) {
    find(viewer.shadowRoot, 'c-final-file-upload').dispatchEvent(
        new CustomEvent('valuechange', {
            detail: {
                value: [
                    {
                        kind: 'stagedV1',
                        key: 'file-a',
                        state: 'ready',
                        name: 'one.pdf'
                    }
                ]
            }
        })
    );
    return flush();
}
it('passes an arrived file through the renderer into fileRefs without Base64', async () => {
    let arrived = [];
    let actions;
    const sent = jest.fn();
    const viewer = await mount((v) => {
        actions = server(v, () => arrived);
        v.addEventListener('submitrequest', sent);
    });
    const control = find(viewer.shadowRoot, 'c-final-file-upload');
    expect(control).not.toBeNull();
    expect(actions).toEqual(['create', 'reserve']);
    arrived = [
        {
            key: 'file-a',
            elementId: 'docs',
            state: 'READY',
            name: 'sample.txt',
            sizeBytes: 6
        }
    ];
    control.shadowRoot
        .querySelector('lightning-file-upload')
        .dispatchEvent(new CustomEvent('uploadfinished'));
    await flush();
    find(viewer.shadowRoot, 'c-final-submit-bar').dispatchEvent(
        new CustomEvent('submit')
    );
    await flush();
    expect(sent).toHaveBeenCalledTimes(1);
    const payload = sent.mock.calls[0][0].detail.payload;
    expect(payload.fileRefs).toEqual([
        { elementId: 'docs', fileKey: 'file-a' }
    ]);
    expect(payload.meta.uploadSessionToken).toBe('s1.attempt.sig');
    expect(payload.files).toBeUndefined();
    expect(payload.answers.docs).toBeUndefined();
});
it('holds Submit while the arrival check is still running', async () => {
    let releaseStatus;
    const sent = jest.fn();
    const viewer = await mount((v) => {
        v.addEventListener('uploadrequest', (event) => {
            const action = event.detail.operation.action;
            if (action === 'create')
                event.detail.resolve({ sessionToken: 's1.attempt.sig' });
            else if (action === 'reserve') event.detail.resolve(slot);
            else releaseStatus = event.detail.resolve; // delayed reply
        });
        v.addEventListener('submitrequest', sent);
    });
    const control = find(viewer.shadowRoot, 'c-final-file-upload');
    control.shadowRoot
        .querySelector('lightning-file-upload')
        .dispatchEvent(new CustomEvent('uploadfinished'));
    await flush();
    const bar = find(viewer.shadowRoot, 'c-final-submit-bar');
    bar.dispatchEvent(new CustomEvent('submit'));
    await flush();
    expect(sent).not.toHaveBeenCalled(); // still checking: held
    releaseStatus({
        files: [
            {
                key: 'file-a',
                elementId: 'docs',
                state: 'READY',
                name: 'sample.txt',
                sizeBytes: 6
            }
        ]
    });
    await flush();
    bar.dispatchEvent(new CustomEvent('submit'));
    await flush();
    expect(sent).toHaveBeenCalledTimes(1);
    expect(sent.mock.calls[0][0].detail.payload.fileRefs).toEqual([
        { elementId: 'docs', fileKey: 'file-a' }
    ]);
});
it('a confirmed empty reply after Cancel releases Submit at once', async () => {
    const sent = jest.fn();
    const viewer = await mount((v) => {
        server(v, () => []);
        v.addEventListener('submitrequest', sent);
    });
    const control = find(viewer.shadowRoot, 'c-final-file-upload');
    control.shadowRoot
        .querySelector('lightning-file-upload')
        .dispatchEvent(new CustomEvent('uploadfinished'));
    await flush();
    find(viewer.shadowRoot, 'c-final-submit-bar').dispatchEvent(
        new CustomEvent('submit')
    );
    await flush();
    expect(sent).toHaveBeenCalledTimes(1);
    expect(sent.mock.calls[0][0].detail.payload.fileRefs).toEqual([]);
});
it('an untouched optional file question does not block Submit', async () => {
    const sent = jest.fn();
    let actions;
    const viewer = await mount((v) => {
        actions = server(v);
        v.addEventListener('submitrequest', sent);
    });
    // The tag is ready, but nobody picked a file.
    find(viewer.shadowRoot, 'c-final-submit-bar').dispatchEvent(
        new CustomEvent('submit')
    );
    await flush();
    expect(actions).toEqual(['create', 'reserve']);
    expect(sent).toHaveBeenCalledTimes(1);
    expect(sent.mock.calls[0][0].detail.payload.fileRefs).toEqual([]);
    expect(sent.mock.calls[0][0].detail.payload.meta.uploadSessionToken).toBe(
        's1.attempt.sig'
    );
});
it('drops a submit awaiting an attempt after the respondent context changes', async () => {
    const viewer = await mount();
    const sent = jest.fn();
    let release;
    viewer.addEventListener('submitrequest', sent);
    viewer.addEventListener('uploadrequest', (event) => {
        if (event.detail.operation.action === 'create')
            release = event.detail.resolve;
        else event.detail.resolve({});
    });
    await attach(viewer);
    find(viewer.shadowRoot, 'c-final-submit-bar').dispatchEvent(
        new CustomEvent('submit')
    );
    await flush();
    viewer.formId = 'form-b';
    viewer.spec = JSON.parse(JSON.stringify(spec));
    await flush();
    release({ sessionToken: 'retired.secret' });
    await flush();
    expect(sent).not.toHaveBeenCalled();
});

// Drive both published hosts through the same actual picker and Submit bar.
async function mountRuntime(
    host,
    staged,
    request,
    { paginated = false, form = spec, firstErrors } = {}
) {
    const viewer = createElement('c-final-form-viewer', {
        is: FinalFormViewer
    });
    const published = JSON.parse(JSON.stringify(form));
    if (!staged) delete published.settings.uploads;
    if (paginated) {
        published.layout.type = 'stepper';
        published.pages.push({
            id: 'last',
            sections: [
                {
                    id: 'lastSection',
                    elements: [
                        {
                            id: 'note',
                            type: 'field',
                            label: 'Note',
                            render: { inputType: 'text' }
                        }
                    ]
                }
            ]
        });
    }
    viewer.versionId = 'version-a';
    const payloads = [];
    if (host === 'guest') {
        viewer.delegateSubmit = true;
        viewer.spec = published;
        viewer.addEventListener('uploadrequest', ({ detail }) => {
            Promise.resolve(request(detail.operation)).then(
                detail.resolve,
                detail.reject
            );
        });
        viewer.addEventListener('submitrequest', ({ detail }) => {
            payloads.push(detail.payload);
            if (payloads.length === 1 && firstErrors)
                viewer.failSubmit(null, { errors: firstErrors });
            else if (payloads.length === 1) viewer.failSubmit('Please retry.');
            else viewer.completeSubmit();
        });
    } else {
        getSpecEnvelope.mockResolvedValue({ spec: JSON.stringify(published) });
        uploadRequest.mockImplementation(({ requestJson }) =>
            Promise.resolve(request(JSON.parse(requestJson)))
        );
        submitForm.mockImplementation(({ payloadJson }) => {
            payloads.push(JSON.parse(payloadJson));
            if (payloads.length === 1 && firstErrors)
                return Promise.resolve({ errors: firstErrors });
            return payloads.length === 1
                ? Promise.reject({ body: { message: 'Please retry.' } })
                : Promise.resolve({ recordId: '003A' });
        });
    }
    document.body.appendChild(viewer);
    await flush();
    await flush();
    const bar = find(viewer.shadowRoot, 'c-final-submit-bar');
    const submit = () => bar.dispatchEvent(new CustomEvent('submit'));
    return { viewer, payloads, submit, bar };
}

describe.each(['guest', 'signed-in'])('%s attachment submission', (host) => {
    it.each(['scroll', 'oneAtATime'])(
        '%s shows the pending upload after the rejected email is corrected',
        async (layout) => {
            const form = JSON.parse(JSON.stringify(spec));
            form.layout.type = layout;
            form.pages[0].sections[0].elements.unshift({
                id: 'email',
                type: 'field',
                label: 'Email',
                binding: { object: 'Contact', field: 'Email' },
                render: { inputType: 'email' }
            });
            let finishStatus;
            const { viewer, payloads } = await mountRuntime(
                host,
                true,
                ({ action }) => {
                    if (action === 'create') return { sessionToken: 'attempt' };
                    if (action === 'reserve') return slot;
                    if (action === 'status')
                        return new Promise((resolve) => {
                            finishStatus = resolve;
                        });
                    return {};
                },
                {
                    form,
                    firstErrors: [
                        { elementId: 'email', message: 'Check email.' }
                    ]
                }
            );
            const get = (selector) => find(viewer.shadowRoot, selector);
            const answer = async (value) => {
                const input = get('lightning-input');
                input.value = value;
                input.dispatchEvent(new CustomEvent('change'));
                await flush();
            };
            const submit = async () => {
                get(
                    layout === 'scroll'
                        ? 'button.primary'
                        : 'button.primary-btn'
                ).click();
                await flush();
            };
            const link =
                layout === 'scroll' ? '.blocked-link' : '.viewer-blocked-link';

            await answer('first@example.org');
            await submit();
            expect(get(link).textContent).toContain('Check email.');
            await answer('corrected@example.org');
            get('lightning-file-upload').dispatchEvent(
                new CustomEvent('uploadfinished')
            );
            await flush();
            await submit();

            // submitError can be correct while the actual line or banner is blank.
            expect(payloads).toHaveLength(1);
            expect(get('c-final-after-submit')).toBeNull();
            expect(get(link)).toBeNull();
            const bar = get('c-final-submit-bar');
            const messages = [
                ...viewer.shadowRoot.querySelectorAll('.viewer-banner-text'),
                ...(bar?.shadowRoot.querySelectorAll('.blocked') || [])
            ].filter((node) => node.textContent.trim());
            expect(messages).toHaveLength(1);
            expect(
                messages[0].matches(
                    layout === 'scroll' ? '.blocked' : '.viewer-banner-text'
                )
            ).toBe(true);
            expect(messages[0].textContent).toBe(
                'Finish or cancel the pending upload before submitting.'
            );
            finishStatus({
                files: [
                    {
                        elementId: 'docs',
                        key: 'file-a',
                        state: 'READY',
                        name: 'one.pdf'
                    }
                ]
            });
            await flush();
            await submit();
            expect(payloads).toHaveLength(2);
            expect(payloads[1]).toMatchObject({
                answers: { email: 'corrected@example.org' },
                fileRefs: [{ elementId: 'docs', fileKey: 'file-a' }],
                meta: { submissionKey: payloads[0].meta.submissionKey }
            });
            expect(get('c-final-after-submit')).not.toBeNull();
        }
    );

    it.each(['scroll', 'oneAtATime'])(
        '%s shows the pending upload when only one of two refusals is corrected',
        async (layout) => {
            const form = JSON.parse(JSON.stringify(spec));
            form.layout.type = layout;
            form.pages[0].sections[0].elements.unshift(
                {
                    id: 'email',
                    type: 'field',
                    label: 'Email',
                    binding: { object: 'Contact', field: 'Email' },
                    render: { inputType: 'email' }
                },
                {
                    id: 'phone',
                    type: 'field',
                    label: 'Phone',
                    binding: { object: 'Contact', field: 'Phone' },
                    render: { inputType: 'tel' }
                }
            );
            let finishStatus;
            const { viewer, payloads } = await mountRuntime(
                host,
                true,
                ({ action }) => {
                    if (action === 'create') return { sessionToken: 'attempt' };
                    if (action === 'reserve') return slot;
                    if (action === 'status')
                        return new Promise((resolve) => {
                            finishStatus = resolve;
                        });
                    return {};
                },
                {
                    form,
                    firstErrors: [
                        { elementId: 'email', message: 'Check email.' },
                        { elementId: 'phone', message: 'Check phone.' }
                    ]
                }
            );
            const get = (selector) => find(viewer.shadowRoot, selector);
            const findAll = (root, selector, out = []) => {
                out.push(...root.querySelectorAll(selector));
                root.querySelectorAll('*').forEach((child) => {
                    if (child.shadowRoot)
                        findAll(child.shadowRoot, selector, out);
                });
                return out;
            };
            const answer = async (index, value) => {
                const input = findAll(viewer.shadowRoot, 'lightning-input')[
                    index
                ];
                input.value = value;
                input.dispatchEvent(new CustomEvent('change'));
                await flush();
            };
            const submit = async () => {
                get(
                    layout === 'scroll'
                        ? 'button.primary'
                        : 'button.primary-btn'
                ).click();
                await flush();
            };
            const link =
                layout === 'scroll' ? '.blocked-link' : '.viewer-blocked-link';
            const inlineErrors = () =>
                findAll(viewer.shadowRoot, '.field-error').map((node) =>
                    node.textContent.trim()
                );

            await answer(0, 'first@example.org');
            await answer(1, '555');
            await submit();
            const refused = findAll(viewer.shadowRoot, link).map(
                (node) => node.textContent
            );
            expect(refused).toHaveLength(2);

            // Correct the email only; the phone is still refused.
            await answer(0, 'corrected@example.org');
            get('lightning-file-upload').dispatchEvent(
                new CustomEvent('uploadfinished')
            );
            await flush();
            await submit();

            // The upload is why nothing was sent, so its message is the one
            // status shown. The phone keeps its own red line on the form, but
            // leaves the named list until the next attempt.
            expect(payloads).toHaveLength(1);
            expect(get(link)).toBeNull();
            const bar = get('c-final-submit-bar');
            const messages = [
                ...viewer.shadowRoot.querySelectorAll('.viewer-banner-text'),
                ...(bar?.shadowRoot.querySelectorAll('.blocked') || [])
            ].filter((node) => node.textContent.trim());
            expect(messages).toHaveLength(1);
            expect(messages[0].textContent).toBe(
                'Finish or cancel the pending upload before submitting.'
            );
            expect(inlineErrors()).toContain('Check phone.');
            expect(inlineErrors()).not.toContain('Check email.');

            finishStatus({
                files: [
                    {
                        elementId: 'docs',
                        key: 'file-a',
                        state: 'READY',
                        name: 'one.pdf'
                    }
                ]
            });
            await flush();
            await submit();
            // The server, not the browser, decides on the phone again.
            expect(payloads).toHaveLength(2);
            expect(payloads[1].meta.submissionKey).toBe(
                payloads[0].meta.submissionKey
            );
        }
    );

    it('never sends an initial submit when opening an upload session fails', async () => {
        const { viewer, payloads, submit } = await mountRuntime(
            host,
            true,
            () => Promise.reject({ body: { message: 'Upload unavailable' } })
        );
        await attach(viewer);
        submit();
        await flush();
        expect(payloads).toHaveLength(0);
        expect(viewer.submitError).toBe('Upload unavailable');
        expect(find(viewer.shadowRoot, '.blocked').textContent).toBe(
            'Upload unavailable'
        );
        expect(find(viewer.shadowRoot, 'c-final-after-submit')).toBeNull();
    });

    it('still submits with nothing attached where uploads are not available', async () => {
        const { viewer, payloads, submit } = await mountRuntime(
            host,
            true,
            () => Promise.reject({ body: { message: 'Upload unavailable' } })
        );
        submit();
        await flush();
        await flush();
        expect(payloads).toHaveLength(1);
        expect(payloads[0].fileRefs).toEqual([]);
        expect(payloads[0].meta.uploadSessionToken).toBeUndefined();
        expect(payloads[0].meta.confirmOnly).toBeUndefined();
        expect(viewer.submitError).not.toBe('Upload unavailable');
    });

    it('submits without the finished upload session after two hours with nothing attached', async () => {
        const asked = [];
        const { payloads, submit } = await mountRuntime(
            host,
            true,
            ({ action }) => {
                asked.push(action);
                return action === 'create'
                    ? { sessionToken: 'original' }
                    : slot;
            }
        );
        const later = Date.now() + 2 * 60 * 60 * 1000 + 1000;
        const clock = jest.spyOn(Date, 'now').mockReturnValue(later);
        submit();
        await flush();
        clock.mockRestore();
        expect(asked).toEqual(['create', 'reserve']);
        expect(payloads).toHaveLength(1);
        expect(payloads[0].meta.uploadSessionToken).toBeUndefined();
    });

    it('requests only confirmation if a saved attempt cannot open another upload session', async () => {
        let reconnecting = false;
        const { viewer, payloads, submit } = await mountRuntime(
            host,
            true,
            ({ action }) => {
                if (action === 'create') {
                    if (reconnecting)
                        return Promise.reject({
                            body: { message: 'Upload unavailable' }
                        });
                    return { sessionToken: 'original' };
                }
                return action === 'reserve' ? slot : {};
            }
        );
        await attach(viewer);
        submit();
        await flush();
        expect(viewer.submitError).toBe('Please retry.');
        expect(find(viewer.shadowRoot, 'c-final-after-submit')).toBeNull();
        reconnecting = true;
        document.body.removeChild(viewer);
        document.body.appendChild(viewer);
        await flush();
        await flush();
        find(viewer.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('submit')
        );
        await flush();
        expect(payloads).toHaveLength(2);
        expect(payloads[0].meta.confirmOnly).toBeUndefined();
        expect(payloads[1].meta).toMatchObject({
            submissionKey: payloads[0].meta.submissionKey,
            confirmOnly: true
        });
        expect(payloads[1].meta.uploadSessionToken).toBeUndefined();
        expect(find(viewer.shadowRoot, 'c-final-after-submit')).not.toBeNull();
    });

    it('retains the submission key across a reconnect with a new upload session', async () => {
        let session = 0;
        const { viewer, payloads, submit } = await mountRuntime(
            host,
            true,
            ({ action }) => {
                if (action === 'create')
                    return { sessionToken: `session-${++session}` };
                if (action === 'reserve') return slot;
                if (action === 'status')
                    return {
                        files: [
                            {
                                key: 'file-a',
                                elementId: 'docs',
                                state: 'READY',
                                name: 'one.pdf'
                            }
                        ]
                    };
                return {};
            }
        );
        find(viewer.shadowRoot, 'lightning-file-upload').dispatchEvent(
            new CustomEvent('uploadfinished')
        );
        await flush();
        find(
            viewer.shadowRoot,
            'lightning-button-icon[data-key="file-a"]'
        ).click();
        await flush();
        submit();
        await flush();
        expect(viewer.submitError).toBe('Please retry.');
        document.body.removeChild(viewer);
        document.body.appendChild(viewer);
        await flush();
        await flush();
        find(viewer.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('submit')
        );
        await flush();
        expect(payloads).toHaveLength(2);
        expect(payloads.map((p) => p.fileRefs)).toEqual([[], []]);
        expect(payloads[0].meta.submissionKey).toMatch(/^[a-f0-9]{32}$/);
        expect(payloads[1].meta.submissionKey).toBe(
            payloads[0].meta.submissionKey
        );
        expect(payloads[1].meta.uploadSessionToken).toBeTruthy();
        expect(payloads[1].meta.uploadSessionToken).not.toBe(
            payloads[0].meta.uploadSessionToken
        );
        expect(find(viewer.shadowRoot, 'c-final-after-submit')).not.toBeNull();
    });

    it.each([false, true])(
        'holds the save through a removal, including after navigating away: %s',
        async (nextPage) => {
            let finishRemove;
            const { viewer, payloads, submit } = await mountRuntime(
                host,
                true,
                ({ action }) => {
                    if (action === 'create') return { sessionToken: 'attempt' };
                    if (action === 'reserve') return slot;
                    if (action === 'status')
                        return {
                            files: [
                                {
                                    key: 'file-a',
                                    elementId: 'docs',
                                    state: 'READY',
                                    name: 'one.pdf'
                                }
                            ]
                        };
                    if (action === 'remove')
                        return new Promise((resolve) => {
                            finishRemove = resolve;
                        });
                    return {};
                },
                { paginated: nextPage }
            );
            find(viewer.shadowRoot, 'lightning-file-upload').dispatchEvent(
                new CustomEvent('uploadfinished')
            );
            await flush();
            find(
                viewer.shadowRoot,
                'lightning-button-icon[data-key="file-a"]'
            ).click();
            if (nextPage) {
                find(viewer.shadowRoot, 'button.next').click();
                await flush();
                find(viewer.shadowRoot, 'button.back-link').click();
                await flush();
            }
            const pendingControl = find(
                viewer.shadowRoot,
                'c-final-file-upload'
            );
            expect(
                pendingControl.shadowRoot.querySelector('lightning-button')
            ).toBeNull();
            if (nextPage) {
                find(viewer.shadowRoot, 'button.next').click();
                await flush();
            }
            expect(!!find(viewer.shadowRoot, 'c-final-file-upload')).toBe(
                !nextPage
            );
            submit();
            await flush();
            expect(payloads).toHaveLength(0);
            finishRemove({});
            await flush();
            expect(viewer.answers.docs).toEqual([]);
            submit();
            await flush();
            expect(viewer.submitError).toBe('Please retry.');
            submit();
            await flush();
            expect(payloads.map((payload) => payload.fileRefs)).toEqual([
                [],
                []
            ]);
            expect(
                find(viewer.shadowRoot, 'c-final-after-submit')
            ).not.toBeNull();
        }
    );

    it.each([false, true])(
        'holds overlapping reads through retry, including after navigating away: %s',
        async (nextPage) => {
            const { viewer, payloads, submit, bar } = await mountRuntime(
                host,
                false,
                undefined,
                { paginated: nextPage }
            );
            const input = find(viewer.shadowRoot, '.block-file-input');
            const readers = [];
            const spy = jest
                .spyOn(FileReader.prototype, 'readAsDataURL')
                .mockImplementation(function () {
                    readers.push(this);
                });
            const files = ['one.txt', 'two.txt'];
            try {
                for (const name of files) {
                    Object.defineProperty(input, 'files', {
                        configurable: true,
                        value: [new File(['f'], name)]
                    });
                    input.dispatchEvent(new CustomEvent('change'));
                }
                if (nextPage) {
                    find(viewer.shadowRoot, 'button.next').click();
                    await flush();
                }
                expect(input.isConnected).toBe(!nextPage);
                submit();
                await flush();
                expect(bar.disabled).toBe(true);
                expect(payloads).toHaveLength(0);
                const completeRead = (reader) => {
                    Object.defineProperty(reader, 'result', {
                        value: 'data:text/plain;base64,Zg=='
                    });
                    reader.onload();
                };
                completeRead(readers[0]);
                await flush();
                submit();
                expect(payloads).toHaveLength(0);
                completeRead(readers[1]);
                await flush();
                expect(bar.disabled).toBe(false);
                expect(viewer.answers.docs.map((f) => f.name)).toEqual(files);
                submit();
                await flush();
                expect(viewer.submitError).toBe('Please retry.');
                submit();
                await flush();
                const attached = files.map((name) => ({
                    elementId: 'docs',
                    name,
                    base64: 'Zg=='
                }));
                expect(payloads.map((payload) => payload.files)).toEqual([
                    attached,
                    attached
                ]);
                expect(
                    find(viewer.shadowRoot, 'c-final-after-submit')
                ).not.toBeNull();
            } finally {
                spy.mockRestore();
            }
        }
    );
});

it('releases Submit after a failed optional file read and shows the picker error', async () => {
    const { viewer, payloads, submit, bar } = await mountRuntime(
        'guest',
        false
    );
    const input = find(viewer.shadowRoot, '.block-file-input');
    let abort;
    const spy = jest
        .spyOn(FileReader.prototype, 'readAsDataURL')
        .mockImplementation(function () {
            abort = this.onabort;
        });
    try {
        Object.defineProperty(input, 'files', {
            value: [new File(['f'], 'one.txt')]
        });
        input.dispatchEvent(new CustomEvent('change'));
        submit();
        expect(payloads).toHaveLength(0);
        abort();
        await flush();
        expect(bar.disabled).toBe(false);
        expect(
            find(viewer.shadowRoot, '.block-file.has-errors')
        ).not.toBeNull();
        submit();
        expect(payloads).toHaveLength(1);
        expect(payloads[0].files).toBeUndefined();
    } finally {
        spy.mockRestore();
    }
});

it('retires an off-page legacy read when the viewer starts another form', async () => {
    const { viewer } = await mountRuntime('guest', false, undefined, {
        paginated: true
    });
    const picker = find(viewer.shadowRoot, '.block-file-input');
    const spy = jest
        .spyOn(FileReader.prototype, 'readAsDataURL')
        .mockImplementation(function () {});
    try {
        Object.defineProperty(picker, 'files', {
            value: [new File(['f'], 'old.txt')]
        });
        picker.dispatchEvent(new CustomEvent('change'));
        find(viewer.shadowRoot, 'button.next').click();
        await flush();
        expect(picker.isConnected).toBe(false);
        const fresh = JSON.parse(JSON.stringify(spec));
        delete fresh.settings.uploads;
        viewer.versionId = 'version-b';
        viewer.spec = fresh;
        await flush();
        const reader = spy.mock.instances[0];
        Object.defineProperty(reader, 'result', {
            value: 'data:text/plain;base64,Zg=='
        });
        reader.onload();
        await flush();
        expect(viewer.answers.docs).toBeUndefined();
        expect(find(viewer.shadowRoot, 'c-final-submit-bar').disabled).toBe(
            false
        );
    } finally {
        spy.mockRestore();
    }
});
