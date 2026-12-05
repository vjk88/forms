import { createElement } from 'lwc';
import { CurrentPageReference } from 'lightning/navigation';
import FinalFormViewer from 'c/finalFormViewer';
import getUserValues from '@salesforce/apex/FinalAutofillController.getUserValues';
import getSpecEnvelope from '@salesforce/apex/FinalRuntimeController.getSpecEnvelope';
import submitForm from '@salesforce/apex/FinalSubmitController.submitForm';

jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));
jest.mock(
    '@salesforce/apex/FinalAutofillController.getUserValues',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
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

/**
 * DEFERRED 56, rule 9 + review 1/3: on a record page the stored record wins
 * on open for EVERY Autofill source, whichever reply arrives first.
 */
const RECORD = '003000000000001AAA';

function editSpec(policy) {
    return {
        specVersion: 1,
        form: {
            name: 'Edit Contact',
            targetObject: 'Contact',
            saveMode: 'update'
        },
        layout: { type: 'scroll', options: {} },
        header: { style: 'none' },
        theme: null,
        submit: { label: 'Save' },
        settings: {
            completion: { mode: 'screen' },
            prefill: {
                rulesVersion: 1,
                autofillRules: [
                    {
                        id: 'af_me',
                        enabled: true,
                        policy,
                        source: { type: 'user' },
                        mappings: [{ from: 'Title', to: 'el_title' }]
                    }
                ]
            }
        },
        pages: [
            {
                id: 'pg_1',
                sections: [
                    {
                        id: 'sec_1',
                        columns: 1,
                        elements: [
                            {
                                id: 'el_title',
                                type: 'field',
                                label: 'Title',
                                binding: { object: 'Contact', field: 'Title' },
                                render: { inputType: 'text' },
                                defaultValue: 'Default title'
                            }
                        ]
                    }
                ]
            }
        ]
    };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

function mount(spec) {
    const el = createElement('c-final-form-viewer', { is: FinalFormViewer });
    el.existingRecordId = RECORD;
    el.objectApiName = 'Contact';
    el.formId = 'a0Fform';
    el.versionId = 'a0Vtest';
    el.spec = JSON.parse(JSON.stringify(spec));
    document.body.appendChild(el);
    return el;
}

const editSource = (el) =>
    Array.from(
        el.shadowRoot.querySelectorAll('c-final-autofill-record-source')
    ).find((n) => n.ruleId === '__edit__') || null;

const loadRecord = (el, values) =>
    editSource(el).dispatchEvent(
        new CustomEvent('recordsuccess', {
            detail: {
                ruleId: '__edit__',
                recordId: editSource(el).recordId,
                generation: editSource(el).generation,
                sessionId: editSource(el).sessionId,
                values
            }
        })
    );

function deferred() {
    let resolve;
    const promise = new Promise((r) => {
        resolve = r;
    });
    return { promise, resolve };
}

describe('record page: the stored record wins on open', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
    });

    describe.each(['preserveEdits', 'alwaysReplace'])('%s', (policy) => {
        it.each([
            ['reply BEFORE the record', true],
            ['reply AFTER the record', false]
        ])('%s: a stored value stays', async (label, early) => {
            const reply = deferred();
            getUserValues.mockReturnValue(reply.promise);
            const el = mount(editSpec(policy));
            await flush();
            await flush();
            const fill = { af_me: { el_title: 'Autofilled' } };
            if (early) {
                reply.resolve(fill);
                await flush();
                loadRecord(el, { Title: 'Stored title' });
            } else {
                loadRecord(el, { Title: 'Stored title' });
                await flush();
                reply.resolve(fill);
            }
            await flush();
            expect(el.answers.el_title).toBe('Stored title');
        });

        it.each([
            ['reply BEFORE the record', true],
            ['reply AFTER the record', false]
        ])('%s: a stored null is filled', async (label, early) => {
            const reply = deferred();
            getUserValues.mockReturnValue(reply.promise);
            const el = mount(editSpec(policy));
            await flush();
            await flush();
            const fill = { af_me: { el_title: 'Autofilled' } };
            if (early) {
                reply.resolve(fill);
                await flush();
                loadRecord(el, { Title: null });
            } else {
                loadRecord(el, { Title: null });
                await flush();
                reply.resolve(fill);
            }
            await flush();
            expect(el.answers.el_title).toBe('Autofilled');
        });

        it.each([[false], [0]])(
            'a stored %p survives (it is a value)',
            async (stored) => {
                const reply = deferred();
                getUserValues.mockReturnValue(reply.promise);
                const el = mount(editSpec(policy));
                await flush();
                await flush();
                reply.resolve({ af_me: { el_title: 'Autofilled' } });
                await flush();
                loadRecord(el, { Title: stored });
                await flush();
                expect(el.answers.el_title).toBe(stored);
            }
        );
    });

    it('Retry after a failed record load asks for the signed-in person again', async () => {
        // independent review, finding 8
        getUserValues.mockResolvedValue({ af_me: { el_title: 'Autofilled' } });
        const el = mount(editSpec('preserveEdits'));
        await flush();
        await flush(); // the reply is held: the record hasn't loaded
        expect(getUserValues).toHaveBeenCalledTimes(1);
        const src = editSource(el);
        src.dispatchEvent(
            new CustomEvent('recorderror', {
                detail: {
                    ruleId: '__edit__',
                    recordId: src.recordId,
                    generation: src.generation,
                    sessionId: src.sessionId,
                    error: {}
                }
            })
        );
        await flush();
        el.shadowRoot.querySelector('lightning-button').click(); // Retry
        await flush();
        await flush();
        expect(getUserValues).toHaveBeenCalledTimes(2);
        loadRecord(el, { Title: null });
        await flush();
        expect(el.answers.el_title).toBe('Autofilled');
    });

    it('a record page ignores link values', async () => {
        getUserValues.mockResolvedValue({});
        const el = mount(editSpec('preserveEdits'));
        CurrentPageReference.emit({ state: { c__Title: 'From link' } });
        await flush();
        await flush();
        loadRecord(el, { Title: null });
        await flush();
        expect(el.answers.el_title).toBeNull();
    });
});

/** A site member: the projected spec, plus a members-only plan that can
 *  arrive late (review 2, comment 2). */
function projectedForm() {
    return {
        specVersion: 1,
        form: { name: 'Contact us', type: 'form' },
        layout: { type: 'scroll', options: {} },
        header: { style: 'none' },
        theme: null,
        submit: { label: 'Send' },
        settings: { completion: { mode: 'screen' } },
        pages: [
            {
                id: 'pg_1',
                sections: [
                    {
                        id: 'sec_1',
                        columns: 1,
                        elements: [
                            {
                                id: 'el_email',
                                type: 'field',
                                label: 'Email',
                                render: { inputType: 'email' },
                                defaultValue: 'nobody@example.com'
                            },
                            {
                                id: 'el_city',
                                type: 'field',
                                label: 'City',
                                render: { inputType: 'text' }
                            }
                        ]
                    }
                ]
            }
        ]
    };
}

describe('site member: a late link plan', () => {
    const plan = {
        versionId: 'a0Vserved',
        fields: { suppliedemail: 'el_email', city: 'el_city' },
        lookupTags: {}
    };

    async function openMember() {
        getSpecEnvelope.mockResolvedValue({
            versionId: 'a0Vserved',
            formId: 'a0Fform',
            spec: JSON.stringify(projectedForm())
        });
        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        document.body.appendChild(el);
        CurrentPageReference.emit({
            state: {
                c__formId: 'a0Fform',
                SuppliedEmail: 'jane@acme.com',
                City: 'Paris'
            }
        });
        await flush();
        await flush();
        return el;
    }

    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
    });

    it('replaces an untouched default and fills an empty question', async () => {
        const el = await openMember();
        expect(el.answers.el_email).toBe('nobody@example.com');
        el.linkPlan = plan;
        await flush();
        expect(el.answers.el_email).toBe('jane@acme.com');
        expect(el.answers.el_city).toBe('Paris');
    });

    it('never replaces what the person typed (or cleared) while waiting', async () => {
        const el = await openMember();
        const nav = el.shadowRoot.querySelector('x-test');
        nav.dispatchEvent(
            new CustomEvent('valuechange', {
                detail: { elementId: 'el_email', value: 'typed@me.com' }
            })
        );
        nav.dispatchEvent(
            new CustomEvent('valuechange', {
                detail: { elementId: 'el_city', value: null }
            })
        );
        el.linkPlan = plan;
        await flush();
        expect(el.answers.el_email).toBe('typed@me.com');
        expect(el.answers.el_city).toBeNull();
    });

    it('holds Submit while the plan is fetched', async () => {
        const el = await openMember();
        el.linkPlanPending = true;
        submitForm.mockResolvedValue({ recordId: 'a0Sx' });
        el.shadowRoot
            .querySelector('x-test')
            .dispatchEvent(new CustomEvent('submit'));
        await flush();
        expect(submitForm).not.toHaveBeenCalled();
        el.linkPlanPending = false;
        el.linkPlan = plan;
        await flush();
        el.shadowRoot
            .querySelector('x-test')
            .dispatchEvent(new CustomEvent('submit'));
        await flush();
        const payload = JSON.parse(submitForm.mock.calls[0][0].payloadJson);
        expect(payload.answers.el_email).toBe('jane@acme.com');
    });

    it('ignores a plan for another version', async () => {
        const el = await openMember();
        el.linkPlan = { ...plan, versionId: 'a0Vother' };
        await flush();
        expect(el.answers.el_email).toBe('nobody@example.com');
    });
});
