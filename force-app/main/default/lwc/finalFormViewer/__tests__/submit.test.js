import { createElement } from 'lwc';
import FinalFormViewer from 'c/finalFormViewer';
import submitForm from '@salesforce/apex/FinalSubmitController.submitForm';
import getSpecEnvelope from '@salesforce/apex/FinalRuntimeController.getSpecEnvelope';

jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));
jest.mock(
    '@salesforce/apex/FinalSubmitController.submitForm',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalRuntimeController.getSpecEnvelope',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const SPEC = {
    specVersion: 1,
    form: { name: 'Submit', targetObject: 'Contact' },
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
                    title: 'S',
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
                },
                {
                    id: 'sec_rep',
                    title: 'Team',
                    style: 'plain',
                    columns: 1,
                    repeat: {
                        childObject: 'Case',
                        relationshipField: 'ContactId',
                        // Min 0: forms that never touch the group still
                        // submit (a Min of 1 is a check of its own now)
                        min: 0
                    },
                    elements: [
                        {
                            id: 'el_subj',
                            type: 'field',
                            label: 'Subject',
                            required: true,
                            validation: [
                                { type: 'required', message: 'Need it.' }
                            ],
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

describe('c-final-form-viewer submit engine (P3 gate)', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
    });

    it('published path: answers + consolidated repeats reach the Apex payload; success renders After Submit', async () => {
        const spec = JSON.parse(JSON.stringify(SPEC));
        spec.settings.completion = {
            mode: 'screen',
            actionButton: true,
            autoRedirect: true,
            redirectDelay: 60
        };
        getSpecEnvelope.mockResolvedValue({
            versionId: 'a0Vserved',
            spec: JSON.stringify(spec)
        });
        submitForm.mockResolvedValue({ recordId: '003X', childCount: 1 });
        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        el.versionId = 'a0Vx';
        document.body.appendChild(el);
        await flush();
        await flush();

        // answer the parent field + one repeat entry
        const input = deepQuery(el.shadowRoot, 'lightning-input');
        input.value = 'Riley';
        input.type = 'text';
        input.dispatchEvent(new CustomEvent('change'));
        // Min 0 starts empty: add the entry first
        deepQuery(el.shadowRoot, '.rep-add').click();
        await flush();
        const entryInput = deepQuery(el.shadowRoot, '.rep-entry')
            .querySelector('c-final-element-renderer')
            .shadowRoot.querySelector('lightning-input');
        entryInput.value = 'Hello';
        entryInput.type = 'text';
        entryInput.dispatchEvent(new CustomEvent('change'));

        const bar = deepQuery(el.shadowRoot, 'c-final-submit-bar');
        bar.dispatchEvent(new CustomEvent('submit'));
        await flush();
        await flush();

        expect(submitForm).toHaveBeenCalledTimes(1);
        const args = submitForm.mock.calls[0][0];
        expect(args.versionId).toBe('a0Vx');
        const payload = JSON.parse(args.payloadJson);
        expect(payload.answers).toEqual({ el_ln: 'Riley' });
        expect(payload.repeats.sec_rep[0].el_subj).toBe('Hello');
        expect(payload.meta.submittedAt).toBeTruthy();
        const after = deepQuery(el.shadowRoot, 'c-final-after-submit');
        expect(after.shadowRoot.querySelector('.continue')).not.toBeNull();
        expect(after.shadowRoot.querySelector('.pill')).not.toBeNull();
    });

    it('file answers lift OUT of answers into the top-level files array (schema §8)', async () => {
        const spec = JSON.parse(JSON.stringify(SPEC));
        spec.pages[0].sections[0].elements.push({
            id: 'el_cv',
            type: 'file',
            label: 'CV'
        });
        getSpecEnvelope.mockResolvedValue({
            versionId: 'a0Vserved',
            spec: JSON.stringify(spec)
        });
        submitForm.mockResolvedValue({ recordId: '003X', childCount: 0 });
        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        el.versionId = 'a0Vx';
        document.body.appendChild(el);
        await flush();
        await flush();

        // drive the REAL control, so the whole relay chain is exercised:
        // element renderer → section → layout zones → nav → viewer
        const fileInput = deepQuery(el.shadowRoot, 'input[type="file"]');
        Object.defineProperty(fileInput, 'files', {
            value: [new File(['hello'], 'cv.pdf', { type: 'application/pdf' })],
            configurable: true
        });
        fileInput.dispatchEvent(new CustomEvent('change'));
        await flush();
        await flush(); // FileReader resolves on a macrotask

        deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('submit')
        );
        await flush();
        await flush();

        const payload = JSON.parse(submitForm.mock.calls[0][0].payloadJson);
        expect(payload.files).toEqual([
            { elementId: 'el_cv', name: 'cv.pdf', base64: 'aGVsbG8=' }
        ]);
        // and it must NOT also ride answers — it is not a field on the object
        expect(payload.answers.el_cv).toBeUndefined();
    });

    it('omits `files` entirely when nothing was attached', async () => {
        getSpecEnvelope.mockResolvedValue({
            versionId: 'a0Vserved',
            spec: JSON.stringify(SPEC)
        });
        submitForm.mockResolvedValue({ recordId: '003X', childCount: 1 });
        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        el.versionId = 'a0Vx';
        document.body.appendChild(el);
        await flush();
        await flush();

        deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('submit')
        );
        await flush();
        await flush();

        const payload = JSON.parse(submitForm.mock.calls[0][0].payloadJson);
        expect('files' in payload).toBe(false);
    });

    it.each([false, true])(
        'keeps the sent answers and screen fixed until a recoverable failure (delegated %s)',
        async (delegated) => {
            const spec = JSON.parse(JSON.stringify(SPEC));
            spec.layout.type = 'oneAtATime';
            const first = spec.pages[0].sections[0];
            spec.pages[0].sections = [
                first,
                {
                    ...first,
                    id: 'sec_last',
                    elements: [{ ...first.elements[0], id: 'el_last' }]
                }
            ];
            const el = createElement('c-final-form-viewer', {
                is: FinalFormViewer
            });
            const attempts = [];
            let rejectAttempt;
            if (delegated) {
                el.spec = spec;
                el.delegateSubmit = true;
                el.addEventListener('submitrequest', (e) =>
                    attempts.push(e.detail.payload)
                );
                rejectAttempt = () => el.failSubmit('Please retry.');
            } else {
                getSpecEnvelope.mockResolvedValue({
                    versionId: 'a0Vserved',
                    spec: JSON.stringify(spec)
                });
                el.versionId = 'a0Vx';
                submitForm.mockImplementation(({ payloadJson }) => {
                    attempts.push(JSON.parse(payloadJson));
                    return new Promise((resolve, reject) => {
                        rejectAttempt = () =>
                            reject({ body: { message: 'Please retry.' } });
                    });
                });
            }
            document.body.appendChild(el);
            await flush();
            await flush();
            const get = (selector) => deepQuery(el.shadowRoot, selector);
            const primary = () => get('.primary-btn');
            primary().click();
            await flush();
            const input = get('lightning-input');
            input.value = 'Sent answer';
            input.dispatchEvent(new CustomEvent('change'));
            primary().click();
            const nav = el.shadowRoot.querySelector('x-test');
            const change = (value) =>
                nav.dispatchEvent(
                    new CustomEvent('valuechange', {
                        detail: { elementId: 'el_last', value }
                    })
                );
            // An event already queued by a control cannot alter the accepted snapshot.
            change('Late change');
            await flush();
            const surface = get('.viewer-surface');
            expect(surface.hasAttribute('inert')).toBe(true);
            expect(surface.getAttribute('aria-busy')).toBe('true');
            expect(
                get('.viewer-busy[role="status"]').textContent.trim()
            ).toBeTruthy();
            expect(primary().disabled).toBe(true);
            get('.back-link').click();
            nav.dispatchEvent(new CustomEvent('submit'));
            await flush();
            expect(get('c-final-element-renderer').element.id).toBe('el_last');
            expect(el.answers.el_last).toBe('Sent answer');
            expect(attempts).toHaveLength(1);
            expect(attempts[0].answers.el_last).toBe('Sent answer');

            rejectAttempt();
            await flush();
            expect(surface.hasAttribute('inert')).toBe(false);
            expect(surface.getAttribute('aria-busy')).toBe('false');
            expect(get('.viewer-busy')).toBeNull();
            expect(get('.viewer-submit-error').textContent).toContain(
                'Please retry.'
            );
            input.value = 'Corrected answer';
            input.dispatchEvent(new CustomEvent('change'));
            primary().click();
            await flush();
            expect(attempts.map((attempt) => attempt.answers.el_last)).toEqual([
                'Sent answer',
                'Corrected answer'
            ]);
        }
    );

    it.each([undefined, null, {}, { recordId: ' ' }])(
        'keeps the same attempt available when a signed-in save returns %p',
        async (result) => {
            getSpecEnvelope.mockResolvedValue({
                versionId: 'a0Vserved',
                spec: JSON.stringify(SPEC)
            });
            submitForm.mockResolvedValueOnce(result).mockResolvedValue({
                recordId: '003X'
            });
            const el = createElement('c-final-form-viewer', {
                is: FinalFormViewer
            });
            el.versionId = 'a0Vx';
            document.body.appendChild(el);
            await flush();
            await flush();
            const get = (selector) => deepQuery(el.shadowRoot, selector);
            const send = async () => {
                get('c-final-submit-bar').dispatchEvent(
                    new CustomEvent('submit')
                );
                await flush();
                await flush();
            };
            await send();
            expect(get('c-final-after-submit')).toBeNull();
            expect(get('c-final-submit-bar').blockedMessage).toContain(
                'confirm'
            );
            await send();
            expect(get('c-final-after-submit')).not.toBeNull();
            const keys = submitForm.mock.calls.map(
                ([args]) => JSON.parse(args.payloadJson).meta.submissionKey
            );
            expect(keys[0]).toBeTruthy();
            expect(keys[1]).toBe(keys[0]);
        }
    );

    it('a failed submit shows the banner, keeps the form, and allows retry', async () => {
        getSpecEnvelope.mockResolvedValue({
            versionId: 'a0Vserved',
            spec: JSON.stringify(SPEC)
        });
        submitForm.mockRejectedValue({
            body: { message: 'Nope from the server.' }
        });
        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        el.versionId = 'a0Vx';
        document.body.appendChild(el);
        await flush();
        await flush();

        const bar = deepQuery(el.shadowRoot, 'c-final-submit-bar');
        bar.dispatchEvent(new CustomEvent('submit'));
        await flush();
        await flush();
        expect(deepQuery(el.shadowRoot, 'c-final-after-submit')).toBeNull();
        // on the line by the button, not at the top (IMPL_PLAN_BLOCKED_MESSAGE §5)
        expect(bar.blockedMessage).toContain('Nope from the server.');
        expect(deepQuery(el.shadowRoot, '.viewer-submit-error')).toBeNull();

        submitForm.mockResolvedValue({ recordId: '003X' });
        deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('submit')
        );
        await flush();
        await flush();
        expect(deepQuery(el.shadowRoot, 'c-final-after-submit')).not.toBeNull();
    });

    it('authoring/inline previews SIMULATE — no record is ever created', async () => {
        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        el.spec = JSON.parse(JSON.stringify(SPEC));
        el.authoring = true;
        document.body.appendChild(el);
        await flush();

        const bar = deepQuery(el.shadowRoot, 'c-final-submit-bar');
        bar.dispatchEvent(new CustomEvent('submit'));
        await flush();
        expect(submitForm).not.toHaveBeenCalled();
        expect(deepQuery(el.shadowRoot, 'c-final-after-submit')).not.toBeNull();
    });

    it('the After-Submit continue intent navigates to a custom URL', async () => {
        getSpecEnvelope.mockResolvedValue({
            versionId: 'a0Vserved',
            spec: JSON.stringify(SPEC)
        });
        submitForm.mockResolvedValue({ recordId: '003X' });
        const assign = jest.fn();
        delete window.location;
        window.location = { assign };

        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        el.versionId = 'a0Vx';
        document.body.appendChild(el);
        await flush();
        await flush();
        deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('submit')
        );
        await flush();
        await flush();

        const after = deepQuery(el.shadowRoot, 'c-final-after-submit');
        after.dispatchEvent(
            new CustomEvent('continue', {
                detail: { goesTo: 'url', url: 'https://example.com/thanks' }
            })
        );
        expect(assign).toHaveBeenCalledWith('https://example.com/thanks');
    });
});
