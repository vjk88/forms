import { createElement } from 'lwc';
import FinalFormViewer from 'c/finalFormViewer';

jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));
jest.mock(
    '@salesforce/apex/FinalSubmitController.submitForm',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

/**
 * IMPL_PLAN_RECORD_PAGE_EDIT Slice 2 — loading the record a form edits.
 *
 * The exclusions matter as much as the feature: this same component runs the
 * Studio preview and the authoring canvas, and must NEVER read (or later save
 * over) a real customer record from there.
 */
const EDIT_SPEC = {
    specVersion: 1,
    form: {
        name: 'Edit Contact',
        targetObject: 'Contact',
        saveMode: 'update'
    },
    layout: { type: 'scroll', options: {} },
    header: { style: 'none' },
    theme: null,
    settings: { completion: { mode: 'screen' } },
    submit: { label: 'Save' },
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
                            render: { inputType: 'text' }
                        },
                        {
                            id: 'el_dept',
                            type: 'field',
                            label: 'Department',
                            binding: { object: 'Contact', field: 'Department' },
                            render: { inputType: 'text' },
                            config: { defaultValue: 'Unassigned' }
                        }
                    ]
                }
            ]
        }
    ]
};

const RECORD = '003000000000001AAA';
const flush = () => new Promise((r) => setTimeout(r, 0));

function mount(spec = EDIT_SPEC, props = {}) {
    const el = createElement('c-final-form-viewer', { is: FinalFormViewer });
    el.existingRecordId = RECORD;
    el.objectApiName = 'Contact';
    Object.assign(el, props);
    el.spec = JSON.parse(JSON.stringify(spec));
    document.body.appendChild(el);
    return el;
}

/** The edit reader is tagged `__edit__` to keep it distinct from the
 *  Autofill rule readers that share the component. */
const editSource = (el) =>
    Array.from(
        el.shadowRoot.querySelectorAll('c-final-autofill-record-source')
    ).find((n) => n.ruleId === '__edit__') || null;

import getSpecEnvelope from '@salesforce/apex/FinalRuntimeController.getSpecEnvelope';
import submitForm from '@salesforce/apex/FinalSubmitController.submitForm';
import loadRelatedLists from '@salesforce/apex/FinalRelatedListService.load';
jest.mock(
    '@salesforce/apex/FinalRelatedListService.load',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalRuntimeController.getSpecEnvelope',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
const nav = (el) => el.shadowRoot.querySelector('x-test');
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
describe('review: record edit lifecycle regressions', () => {
    afterEach(() => {
        while (document.body.firstChild)
            document.body.removeChild(document.body.firstChild);
        jest.clearAllMocks();
    });
    it('waits for the existing record before allowing a real submit', async () => {
        getSpecEnvelope.mockResolvedValue({
            versionId: 'a0Vserved',
            spec: JSON.stringify(EDIT_SPEC)
        });
        submitForm.mockResolvedValue({ recordId: RECORD });
        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        el.existingRecordId = RECORD;
        el.objectApiName = 'Contact';
        el.versionId = 'a0Vtest';
        document.body.appendChild(el);
        await flush();
        await flush();
        expect(editSource(el)).not.toBeNull();
        nav(el).dispatchEvent(new CustomEvent('submit'));
        await flush();
        expect(submitForm).not.toHaveBeenCalled();
    });
    it('preserves an edit typed while the initial record read is pending', async () => {
        const el = mount();
        await flush();
        await flush();
        nav(el).dispatchEvent(
            new CustomEvent('valuechange', {
                detail: { elementId: 'el_title', value: 'Typed while loading' }
            })
        );
        expect(el.answers.el_title).toBe('Typed while loading');
        loadRecord(el, { Title: 'Old server value' });
        await flush();
        expect(el.answers.el_title).toBe('Typed while loading');
    });
    it('switches the edit reader when the host record changes', async () => {
        getSpecEnvelope.mockResolvedValue({
            versionId: 'a0Vserved',
            spec: JSON.stringify(EDIT_SPEC)
        });
        submitForm.mockResolvedValue({ recordId: RECORD });
        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        el.existingRecordId = RECORD;
        el.objectApiName = 'Contact';
        el.versionId = 'a0Vtest';
        document.body.appendChild(el);
        await flush();
        await flush();
        loadRecord(el, { Title: 'Record A' });
        await flush();
        el.existingRecordId = '003000000000002AAA';
        await flush();
        await flush();
        loadRecord(el, { Title: 'Record B' });
        await flush();
        nav(el).dispatchEvent(new CustomEvent('submit'));
        await flush();
        expect(
            JSON.parse(submitForm.mock.calls[0][0].payloadJson).meta
                .existingRecordId
        ).toBe('003000000000002AAA');
    });
    it('starts Autofill for a lookup hydrated from the existing record', async () => {
        const spec = JSON.parse(JSON.stringify(EDIT_SPEC));
        spec.pages[0].sections[0].elements.push({
            id: 'el_account',
            type: 'field',
            label: 'Account',
            binding: { object: 'Contact', field: 'AccountId' },
            config: { inputType: 'reference', referenceTo: 'Account' }
        });
        spec.settings.prefill = {
            rulesVersion: 1,
            autofillRules: [
                {
                    id: 'af_account',
                    enabled: true,
                    source: {
                        type: 'lookup',
                        elementId: 'el_account',
                        objectApiName: 'Account'
                    },
                    policy: 'preserveEdits',
                    mappings: [{ from: 'Phone', to: 'el_title' }]
                }
            ]
        };
        const el = mount(spec);
        await flush();
        await flush();
        loadRecord(el, { AccountId: '001000000000001AAA', Title: null });
        await flush();
        await flush();
        expect(el.answers.el_account).toBe('001000000000001AAA');
        expect(
            [
                ...el.shadowRoot.querySelectorAll(
                    'c-final-autofill-record-source'
                )
            ].some((s) => s.ruleId === 'af_account')
        ).toBe(true);
    });
    it('shows a load failure instead of an apparently usable empty edit form', async () => {
        const el = mount();
        await flush();
        await flush();
        editSource(el).dispatchEvent(
            new CustomEvent('recorderror', {
                detail: {
                    ruleId: '__edit__',
                    recordId: RECORD,
                    generation: editSource(el).generation,
                    sessionId: editSource(el).sessionId,
                    error: { body: { message: 'Record could not be loaded' } }
                },
                bubbles: true,
                composed: true
            })
        );
        await flush();
        expect(el.shadowRoot.querySelector('[role="alert"]')).not.toBeNull();
    });
});

import { CurrentPageReference } from 'lightning/navigation';
import { notifyRecordUpdateAvailable, getRecord } from 'lightning/uiRecordApi';
const identity = (src) => ({
    ruleId: src.ruleId,
    recordId: src.recordId,
    generation: src.generation,
    sessionId: src.sessionId
});
const emit = (src, type, details = {}) =>
    src.dispatchEvent(
        new CustomEvent(type, { detail: { ...identity(src), ...details } })
    );
const B = '003000000000002AAA';
const change = (el, value) =>
    nav(el).dispatchEvent(
        new CustomEvent('valuechange', {
            detail: { elementId: 'el_title', value }
        })
    );
async function published(props = {}) {
    getSpecEnvelope.mockResolvedValue({
        versionId: 'a0Vserved',
        spec: JSON.stringify(EDIT_SPEC)
    });
    submitForm.mockResolvedValue({ recordId: RECORD });
    const el = createElement('c-final-form-viewer', { is: FinalFormViewer });
    el.existingRecordId = RECORD;
    el.objectApiName = 'Contact';
    el.versionId = 'a0Vtest';
    Object.assign(el, props);
    document.body.appendChild(el);
    await flush();
    await flush();
    return el;
}
function lookupSpec(policy = 'preserveEdits') {
    const spec = JSON.parse(JSON.stringify(EDIT_SPEC));
    spec.pages[0].sections[0].elements.push({
        id: 'el_account',
        type: 'field',
        label: 'Account',
        binding: { object: 'Contact', field: 'AccountId' },
        config: {
            inputType: 'reference',
            referenceTo: 'Account',
            defaultValue: '001000000000009AAA'
        }
    });
    spec.settings.prefill = {
        rulesVersion: 1,
        autofillRules: [
            {
                id: 'af_account',
                enabled: true,
                source: {
                    type: 'lookup',
                    elementId: 'el_account',
                    objectApiName: 'Account'
                },
                policy,
                mappings: [{ from: 'Phone', to: 'el_title' }]
            }
        ]
    };
    return spec;
}
const ruleSource = (el) =>
    [...el.shadowRoot.querySelectorAll('c-final-autofill-record-source')].find(
        (s) => s.ruleId === 'af_account'
    );
describe('record lifecycle boundaries', () => {
    afterEach(() => {
        while (document.body.firstChild)
            document.body.removeChild(document.body.firstChild);
        jest.clearAllMocks();
    });
    it.each(['', null, false, 0])(
        'preserves explicit edit %p during hydration',
        async (value) => {
            const el = mount();
            await flush();
            await flush();
            change(el, value);
            loadRecord(el, { Title: 'Server' });
            await flush();
            expect(el.answers.el_title).toBe(value);
        }
    );
    it('uses the real record-reader payload and distinguishes null from omitted fields', async () => {
        const el = mount();
        await flush();
        await flush();
        getRecord.emit({ id: RECORD, fields: { Title: { value: null } } });
        await flush();
        expect(el.answers.el_title).toBeNull();
        expect(el.answers.el_dept).toBe('Unassigned');
    });
    it('creates with a blank ID, edits with a late ID, and resets on removal', async () => {
        const el = await published({ existingRecordId: null });
        expect(editSource(el)).toBeNull();
        expect(el.shadowRoot.querySelector('[role="alert"]')).toBeNull();
        el.existingRecordId = RECORD;
        await flush();
        loadRecord(el, { Title: 'A' });
        await flush();
        el.existingRecordId = null;
        await flush();
        await flush();
        expect(el.answers.el_title).toBeUndefined();
        nav(el).dispatchEvent(new CustomEvent('submit'));
        await flush();
        expect(submitForm).toHaveBeenCalledTimes(1);
        expect(
            JSON.parse(submitForm.mock.calls[0][0].payloadJson).meta
                .existingRecordId
        ).toBeUndefined();
    });
    it('handles URL-only record changes without fetching the same spec again', async () => {
        const el = await published({ existingRecordId: null });
        CurrentPageReference.emit({ state: { c__existingRecordId: RECORD } });
        await flush();
        loadRecord(el, { Title: 'A' });
        await flush();
        CurrentPageReference.emit({ state: { c__existingRecordId: B } });
        await flush();
        expect(editSource(el).recordId).toBe(B);
        expect(el.answers.el_title).toBeUndefined();
        loadRecord(el, { Title: 'B' });
        await flush();
        nav(el).dispatchEvent(new CustomEvent('submit'));
        await flush();
        expect(
            JSON.parse(submitForm.mock.calls[0][0].payloadJson).meta
                .existingRecordId
        ).toBe(B);
        expect(getSpecEnvelope).toHaveBeenCalledTimes(1);
    });
    it('ignores stale A success/error after A to B to A and preserves same-ID edits', async () => {
        const el = mount();
        await flush();
        await flush();
        const old = identity(editSource(el));
        el.existingRecordId = B;
        await flush();
        el.existingRecordId = RECORD;
        await flush();
        const src = editSource(el);
        src.dispatchEvent(
            new CustomEvent('recordsuccess', {
                detail: { ...old, values: { Title: 'Stale A' } }
            })
        );
        src.dispatchEvent(
            new CustomEvent('recorderror', { detail: { ...old, error: {} } })
        );
        await flush();
        expect(el.answers.el_title).toBeUndefined();
        expect(el.shadowRoot.querySelector('[role="alert"]')).toBeNull();
        loadRecord(el, { Title: 'Current A' });
        await flush();
        change(el, 'My edit');
        el.existingRecordId = RECORD;
        await flush();
        expect(el.answers.el_title).toBe('My edit');
    });
    it('rejects failure and retries LDS without discarding edits', async () => {
        const el = await published();
        change(el, 'Typed');
        const old = identity(editSource(el));
        emit(editSource(el), 'recorderror', { error: {} });
        await flush();
        nav(el).dispatchEvent(new CustomEvent('submit'));
        await flush();
        expect(submitForm).not.toHaveBeenCalled();
        el.shadowRoot.querySelector('lightning-button').click();
        await flush();
        await flush();
        expect(notifyRecordUpdateAvailable).toHaveBeenCalledWith([
            { recordId: RECORD }
        ]);
        const src = editSource(el);
        expect(src.generation).not.toBe(old.generation);
        src.dispatchEvent(
            new CustomEvent('recordsuccess', {
                detail: { ...old, values: { Title: 'Stale' } }
            })
        );
        await flush();
        loadRecord(el, { Title: 'Fresh' });
        await flush();
        expect(el.answers.el_title).toBe('Typed');
        nav(el).dispatchEvent(new CustomEvent('submit'));
        await flush();
        expect(submitForm).toHaveBeenCalledTimes(1);
    });
    it.each(['success', 'error'])(
        'ignores an old submit %s after switching records',
        async (outcome) => {
            const el = await published();
            loadRecord(el, { Title: 'A' });
            await flush();
            let resolve, reject;
            submitForm.mockImplementationOnce(
                () =>
                    new Promise((yes, no) => {
                        resolve = yes;
                        reject = no;
                    })
            );
            nav(el).dispatchEvent(new CustomEvent('submit'));
            await flush();
            el.existingRecordId = B;
            await flush();
            if (outcome === 'success') resolve({ recordId: RECORD });
            else reject({ body: { message: 'Old failure' } });
            await flush();
            expect(
                el.shadowRoot.querySelector('c-final-after-submit')
            ).toBeNull();
            expect(el.submitError).toBeUndefined();
            loadRecord(el, { Title: 'B' });
            await flush();
            nav(el).dispatchEvent(new CustomEvent('submit'));
            await flush();
            expect(
                JSON.parse(submitForm.mock.calls[1][0].payloadJson).meta
                    .existingRecordId
            ).toBe(B);
        }
    );
    it.each(['preserveEdits', 'alwaysReplace'])(
        'hydrates before lookup Autofill using %s',
        async (policy) => {
            const el = mount(lookupSpec(policy));
            await flush();
            await flush();
            expect(ruleSource(el)).toBeUndefined();
            loadRecord(el, {
                AccountId: '001000000000001AAA',
                Title: 'Record value'
            });
            await flush();
            const src = ruleSource(el);
            expect(src.recordId).toBe('001000000000001AAA');
            emit(src, 'recordsuccess', { values: { Phone: 'Autofilled' } });
            await flush();
            // DEFERRED 56, rule 9 (owner 2026-11-30): the stored record wins
            // on open under BOTH policies. This used to expect alwaysReplace
            // to overwrite the stored value the moment the page opened.
            expect(el.answers.el_title).toBe('Record value');
            loadRecord(el, {
                AccountId: '001000000000009AAA',
                Title: 'Refresh'
            });
            await flush();
            expect(ruleSource(el)).toBeUndefined();
        }
    );
    it('preserves manual typing during Autofill and clears only rule-owned values', async () => {
        const el = mount(lookupSpec('alwaysReplace'));
        await flush();
        await flush();
        loadRecord(el, { AccountId: '001000000000001AAA', Title: null });
        await flush();
        change(el, 'Typed');
        emit(ruleSource(el), 'recordsuccess', {
            values: { Phone: 'Autofilled' }
        });
        await flush();
        expect(el.answers.el_title).toBe('Typed');
        nav(el).dispatchEvent(
            new CustomEvent('valuechange', {
                detail: { elementId: 'el_account', value: '001000000000002AAA' }
            })
        );
        await flush();
        emit(ruleSource(el), 'recordsuccess', { values: { Phone: 'Second' } });
        await flush();
        expect(el.answers.el_title).toBe('Second');
        nav(el).dispatchEvent(
            new CustomEvent('valuechange', {
                detail: { elementId: 'el_account', value: null }
            })
        );
        await flush();
        expect(el.answers.el_title).toBeNull();
    });
    it('reads Id and blocks Save even without mapped fields', async () => {
        const spec = JSON.parse(JSON.stringify(EDIT_SPEC));
        for (const field of spec.pages[0].sections[0].elements)
            delete field.binding;
        const el = mount(spec);
        await flush();
        await flush();
        expect(editSource(el).fields).toEqual([]);
        expect(el.shadowRoot.querySelector('c-final-submit-bar').disabled).toBe(
            true
        );
        loadRecord(el, {});
        await flush();
        expect(el.shadowRoot.querySelector('c-final-submit-bar').disabled).toBe(
            false
        );
    });
    it('restarts a pending read after reconnect and retains typing', async () => {
        const el = mount();
        await flush();
        await flush();
        const before = identity(editSource(el));
        change(el, 'Typed');
        el.remove();
        document.body.appendChild(el);
        await flush();
        await flush();
        expect(editSource(el).generation).not.toBe(before.generation);
        loadRecord(el, { Title: 'Record' });
        await flush();
        expect(el.answers.el_title).toBe('Typed');
    });
});

describe('edit request invalidation during retry and Autofill', () => {
    afterEach(() => {
        while (document.body.firstChild)
            document.body.removeChild(document.body.firstChild);
        jest.clearAllMocks();
    });
    it('ignores an old Autofill error before removing the current request', async () => {
        const el = mount(lookupSpec());
        await flush();
        await flush();
        loadRecord(el, { Title: null, AccountId: '001000000000001AAA' });
        await flush();
        const old = identity(ruleSource(el));
        el.existingRecordId = B;
        await flush();
        loadRecord(el, { Title: null, AccountId: '001000000000002AAA' });
        await flush();
        const current = ruleSource(el);
        current.dispatchEvent(
            new CustomEvent('recorderror', { detail: { ...old, error: {} } })
        );
        await flush();
        expect(el.submitError).toBeUndefined();
        expect(ruleSource(el)).toBe(current);
        emit(current, 'recordsuccess', { values: { Phone: 'Current' } });
        await flush();
        expect(el.answers.el_title).toBe('Current');
    });
    it('does not let a pending retry restart the previous record', async () => {
        const el = mount();
        await flush();
        await flush();
        emit(editSource(el), 'recorderror', { error: {} });
        await flush();
        let finish;
        notifyRecordUpdateAvailable.mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    finish = resolve;
                })
        );
        el.shadowRoot.querySelector('lightning-button').click();
        await flush();
        el.existingRecordId = B;
        await flush();
        const next = identity(editSource(el));
        finish();
        await flush();
        expect(identity(editSource(el))).toEqual(next);
        loadRecord(el, { Title: 'B' });
        await flush();
        expect(el.answers.el_title).toBe('B');
    });
});

describe('loading presentation and previous-record failure handling', () => {
    afterEach(() => {
        while (document.body.firstChild)
            document.body.removeChild(document.body.firstChild);
        jest.clearAllMocks();
    });
    it('hides the editable surface until hydration succeeds, keeping the reader and retry accessible', async () => {
        const el = await published();
        const surface = () =>
            el.shadowRoot.querySelector('[data-edit-surface]');
        expect(surface().hidden).toBe(true);
        expect(editSource(el)).not.toBeNull();
        expect(
            el.shadowRoot.querySelector('lightning-spinner').alternativeText
        ).toBe('Loading record');
        emit(editSource(el), 'recorderror', { error: {} });
        await flush();
        expect(surface().hidden).toBe(true);
        expect(
            el.shadowRoot
                .querySelector('lightning-button')
                .closest('[data-edit-surface]')
        ).toBeNull();
        el.shadowRoot.querySelector('lightning-button').click();
        await flush();
        await flush();
        loadRecord(el, { Title: 'Loaded' });
        await flush();
        expect(surface().hidden).toBe(false);
        el.existingRecordId = B;
        await flush();
        expect(surface().hidden).toBe(true);
    });
    // The sticky lightning/toast this used to assert was removed 2026-09-09:
    // nothing else in the codebase uses that module and its rendering on a
    // Lightning record page was never proven, so the notice may never have
    // appeared. What still matters — and is asserted here — is that A's
    // failure cannot contaminate B: no error on B's form, no completion
    // screen, and B's answers untouched.
    it("drops a previous record's save failure instead of blaming the new one", async () => {
        const el = await published();
        loadRecord(el, { Title: 'A' });
        await flush();
        let fail;
        submitForm.mockImplementationOnce(
            () =>
                new Promise((resolve, reject) => {
                    fail = reject;
                })
        );
        nav(el).dispatchEvent(new CustomEvent('submit'));
        await flush();
        el.existingRecordId = B;
        await flush();
        loadRecord(el, { Title: 'B' });
        await flush();
        fail({ body: { message: 'Validation failed' } });
        await flush();
        expect(el.answers.el_title).toBe('B');
        expect(el.submitError).toBeUndefined();
        expect(el.shadowRoot.querySelector('c-final-after-submit')).toBeNull();
    });
});

describe('explicit record configuration', () => {
    afterEach(() => {
        document.body.replaceChildren();
        jest.clearAllMocks();
    });

    it.each(['recordId', '{!recordId}'])(
        'resolves %s without a public recordId property',
        async (expression) => {
            const el = await published({ existingRecordId: expression });
            expect(editSource(el)).toBeNull();
            nav(el).dispatchEvent(new CustomEvent('submit'));
            await flush();
            expect(submitForm).not.toHaveBeenCalled();
            CurrentPageReference.emit({
                type: 'standard__recordPage',
                attributes: { recordId: RECORD, objectApiName: 'Contact' }
            });
            await flush();
            expect(editSource(el).recordId).toBe(RECORD);
            loadRecord(el, { Title: 'A' });
            await flush();
            change(el, 'Manual');
            CurrentPageReference.emit({
                type: 'standard__recordPage',
                attributes: { recordId: RECORD, objectApiName: 'Contact' }
            });
            await flush();
            expect(el.answers.el_title).toBe('Manual');
            CurrentPageReference.emit({
                type: 'standard__recordPage',
                attributes: { recordId: B, objectApiName: 'Contact' }
            });
            await flush();
            expect(el.answers.el_title).toBeUndefined();
            expect(editSource(el).recordId).toBe(B);
            CurrentPageReference.emit({
                type: 'standard__app',
                attributes: {}
            });
            await flush();
            expect(editSource(el)).toBeNull();
            expect(
                el.shadowRoot.querySelector('[role="alert"]').textContent
            ).toContain('existing record');
        }
    );

    it('ignores implicit page context, legacy URLs, and survey IDs for ordinary forms', async () => {
        const el = await published({
            existingRecordId: null,
            surveyContextRecordId: RECORD
        });
        CurrentPageReference.emit({
            type: 'standard__recordPage',
            attributes: { recordId: RECORD },
            state: { c__recordId: RECORD }
        });
        await flush();
        expect(editSource(el)).toBeNull();
        nav(el).dispatchEvent(new CustomEvent('submit'));
        await flush();
        expect(
            JSON.parse(submitForm.mock.calls[0][0].payloadJson).meta
                .existingRecordId
        ).toBeUndefined();
    });

    it('gives the explicit attribute precedence over the URL fallback', async () => {
        const el = await published();
        CurrentPageReference.emit({ state: { c__existingRecordId: B } });
        await flush();
        expect(editSource(el).recordId).toBe(RECORD);
        el.existingRecordId = '';
        await flush();
        expect(editSource(el).recordId).toBe(B);
    });

    it('blocks malformed IDs instead of creating', async () => {
        const el = await published({ existingRecordId: 'not-an-id' });
        expect(editSource(el)).toBeNull();
        nav(el).dispatchEvent(new CustomEvent('submit'));
        await flush();
        expect(submitForm).not.toHaveBeenCalled();
    });

    // Part 2, slice 1 (IMPL_PLAN_RELATED_RECORDS): on a record page each
    // repeating group is a related list of the record's existing children,
    // read-only. The September refusal (owner D2) is lifted.
    function listSpec(extra = {}) {
        const spec = JSON.parse(JSON.stringify(EDIT_SPEC));
        spec.pages[0].sections.push({
            id: 'sec_cases',
            title: 'Open cases',
            columns: 1,
            repeat: {
                childObject: 'Case',
                relationshipField: 'ContactId',
                relationshipName: 'Cases',
                min: 2,
                ...extra
            },
            elements: [
                {
                    id: 'el_subj',
                    type: 'field',
                    label: 'Subject',
                    binding: { object: 'Case', field: 'Subject' },
                    render: { inputType: 'text' }
                },
                {
                    id: 'el_prio',
                    type: 'field',
                    label: 'Priority',
                    binding: { object: 'Case', field: 'Priority' },
                    render: { inputType: 'text' },
                    visibility: {
                        action: 'show',
                        logic: 'all',
                        rules: [
                            {
                                source: 'el_subj',
                                operator: 'equals',
                                value: 'Printer'
                            }
                        ]
                    }
                }
            ]
        });
        return spec;
    }

    const casesOf = (el) =>
        nav(el)
            .pages.flatMap((p) => p.sections)
            .find((sec) => sec.id === 'sec_cases');

    it('loads a group as a read-only related list of the record', async () => {
        loadRelatedLists.mockResolvedValue([
            {
                sectionId: 'sec_cases',
                childObject: 'Case',
                childLabel: 'Case',
                childLabelPlural: 'Cases',
                total: 312,
                rows: [
                    {
                        id: '500000000000001AAA',
                        name: '00001026',
                        cells: { el_subj: 'Printer', el_prio: 'High' },
                        values: { el_subj: 'Printer', el_prio: 'High' }
                    },
                    {
                        id: '500000000000002AAA',
                        name: '00001027',
                        cells: { el_subj: 'Login', el_prio: 'Low' },
                        values: { el_subj: 'Login', el_prio: 'Low' }
                    }
                ]
            }
        ]);
        const el = mount(listSpec({ readOnly: true }));
        await flush();
        await flush();
        expect(el.shadowRoot.querySelector('[role="alert"]')).toBeNull(); // no more "not supported"
        expect(loadRelatedLists).toHaveBeenCalledTimes(1);
        expect(loadRelatedLists.mock.calls[0][0].parentRecordId).toBe(RECORD);
        const list = casesOf(el).list;
        expect(list.ready).toBe(true);
        expect(list.rows.map((r) => r.name)).toEqual(['00001026', '00001027']);
        expect(list.rows[0].href).toBe(
            '/lightning/r/Case/500000000000001AAA/view'
        );
        // a rule hides Priority on the row whose Subject isn't Printer
        expect(list.rows[0].cells[1]).toMatchObject({ value: 'High' });
        expect(list.rows[1].cells[1]).toMatchObject({
            value: '',
            hidden: true,
            empty: false
        });
        expect(list.rows[1].cardCells.map((c) => c.key)).toEqual(['el_subj']);
        expect(list.moreText).toBe('Showing 2 of 312.');
        expect(list.viewAllHref).toBe(
            `/lightning/r/Contact/${RECORD}/related/Cases/view`
        );
        // read-only: no entries, no Add, and Min 2 never blocks
        expect(casesOf(el).entries).toEqual([]);
        expect(casesOf(el).repeatLimits.max).toBe(0);
    });

    it('a list says when it is loading, empty or failed, and can try again', async () => {
        const ready = (id, total) => ({
            sectionId: id,
            childObject: 'Case',
            childLabel: 'Case',
            childLabelPlural: 'Cases',
            total,
            rows: []
        });
        let resolve;
        loadRelatedLists.mockReturnValueOnce(
            new Promise((r) => {
                resolve = r;
            })
        );
        const el = mount(listSpec({ readOnly: true }));
        await flush();
        expect(casesOf(el).list.loadingText).toBe('Loading Cases…');
        expect(casesOf(el).list.loading).toBe(true);
        // the call fails as a whole: the list says so
        resolve(null);
        await flush();
        expect(casesOf(el).list.failed).toBe(true);
        expect(casesOf(el).list.errorText).toBe(
            'These Cases couldn’t be loaded.'
        );

        // Try again: this time it loads, and is empty
        loadRelatedLists.mockResolvedValueOnce([ready('sec_cases', 0)]);
        el.shadowRoot
            .querySelector('c-final-page-frame')
            .dispatchEvent(
                new CustomEvent('relatedlistretry', { bubbles: true })
            );
        await flush();
        await flush();
        expect(casesOf(el).list.empty).toBe(true);
        expect(casesOf(el).list.emptyText).toBe('No Cases yet.');

        // a list already on screen is kept as it is by a later retry
        loadRelatedLists.mockRejectedValueOnce(new Error('boom'));
        el.shadowRoot
            .querySelector('c-final-page-frame')
            .dispatchEvent(
                new CustomEvent('relatedlistretry', { bubbles: true })
            );
        await flush();
        await flush();
        expect(casesOf(el).list.empty).toBe(true);
        expect(loadRelatedLists).toHaveBeenCalledTimes(3);
    });

    it('Link to record off leaves rows without a link', async () => {
        loadRelatedLists.mockResolvedValue([
            {
                sectionId: 'sec_cases',
                childObject: 'Case',
                childLabel: 'Case',
                childLabelPlural: 'Cases',
                total: 1,
                rows: [{ id: '500000000000001AAA', name: '1', cells: {} }]
            }
        ]);
        const el = mount(listSpec({ link: false, readOnly: true }));
        await flush();
        await flush();
        expect(casesOf(el).list.rows[0].href).toBeNull();
    });

    it('an editable list: rows become entries keyed by record id; only changes are sent', async () => {
        loadRelatedLists.mockResolvedValue([
            {
                sectionId: 'sec_cases',
                childObject: 'Case',
                childLabel: 'Case',
                childLabelPlural: 'Cases',
                total: 2,
                lockedQuestions: ['el_prio'],
                rows: [
                    {
                        id: '500000000000001AAA',
                        name: '00001026',
                        canEdit: true,
                        cells: { el_subj: 'Printer', el_prio: 'High' },
                        values: { el_subj: 'Printer', el_prio: 'High' }
                    },
                    {
                        id: '500000000000002AAA',
                        name: '00001027',
                        canEdit: false,
                        cells: { el_subj: 'Login', el_prio: 'Low' },
                        values: { el_subj: 'Login', el_prio: 'Low' }
                    }
                ]
            }
        ]);
        getSpecEnvelope.mockResolvedValue({
            versionId: 'a0Vserved',
            spec: JSON.stringify(listSpec({ max: 5 }))
        });
        submitForm.mockResolvedValue({ recordId: RECORD });
        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        el.existingRecordId = RECORD;
        el.objectApiName = 'Contact';
        el.versionId = 'a0Vtest';
        document.body.appendChild(el);
        await flush();
        await flush();
        loadRecord(el, { Title: 'CEO', Department: 'Sales' });
        await flush();

        const sec = casesOf(el);
        expect(sec.list).toBeUndefined(); // drawn as entries, not a list
        expect(sec.entries.map((e) => e.key)).toEqual([
            '500000000000001AAA',
            '500000000000002AAA'
        ]);
        expect(sec.entries[0].existing).toMatchObject({
            name: '00001026',
            canEdit: true,
            locked: ['el_prio'],
            href: '/lightning/r/Case/500000000000001AAA/view'
        });
        expect(sec.entries[1].existing.canEdit).toBe(false);
        // Max 5, 2 already there: room for 3 new rows
        expect(sec.repeatLimits).toEqual({ min: 0, max: 5 });
        expect(sec.minMessage).toBe('');

        // change one row's Subject, add one new row
        nav(el).dispatchEvent(
            new CustomEvent('valuechange', {
                detail: {
                    elementId: 'repeat:sec_cases',
                    value: [
                        { el_subj: 'Printer, again', el_prio: 'High' },
                        { el_subj: 'Login', el_prio: 'Low' },
                        { el_subj: 'Brand new' }
                    ],
                    keys: ['500000000000001AAA', '500000000000002AAA', 'en_0'],
                    nextEntrySeq: 1,
                    change: { kind: 'add', key: 'en_0' }
                }
            })
        );
        await flush();
        nav(el).dispatchEvent(new CustomEvent('submit'));
        await flush();
        await flush();
        const payload = JSON.parse(submitForm.mock.calls[0][0].payloadJson);
        expect(payload.repeats.sec_cases).toEqual([
            { $id: '500000000000001AAA', el_subj: 'Printer, again' },
            { el_subj: 'Brand new' }
        ]);
    });

    const CASE_A = '500000000000001AAA';
    const CASE_B = '500000000000002AAA';
    const caseRows = () => [
        {
            id: CASE_A,
            name: '00001026',
            canEdit: true,
            canDelete: true,
            cells: { el_subj: 'Printer', el_prio: 'High' },
            values: { el_subj: 'Printer', el_prio: 'High' }
        },
        {
            id: CASE_B,
            name: '00001027',
            canEdit: true,
            canDelete: false,
            cells: { el_subj: 'Login', el_prio: 'Low' },
            values: { el_subj: 'Login', el_prio: 'Low' }
        }
    ];
    const listResult = (sectionId) => ({
        sectionId,
        childObject: 'Case',
        childLabel: 'Case',
        childLabelPlural: 'Cases',
        total: 2,
        lockedQuestions: [],
        rows: caseRows()
    });
    async function mountEditable(spec) {
        getSpecEnvelope.mockResolvedValue({
            versionId: 'a0Vserved',
            spec: JSON.stringify(spec)
        });
        submitForm.mockResolvedValue({ recordId: RECORD });
        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        el.existingRecordId = RECORD;
        el.objectApiName = 'Contact';
        el.versionId = 'a0Vtest';
        document.body.appendChild(el);
        await flush();
        await flush();
        loadRecord(el, { Title: 'CEO', Department: 'Sales' });
        await flush();
        return el;
    }
    const markDelete = (el, sectionId, key, deleted = true) =>
        nav(el).dispatchEvent(
            new CustomEvent('relatedrowdelete', {
                bubbles: true,
                detail: { sectionId, key, deleted }
            })
        );

    it('delete: offered where allowed, marks a row, and sends it to delete at Save, not as a change', async () => {
        loadRelatedLists.mockResolvedValue([listResult('sec_cases')]);
        const el = await mountEditable(
            listSpec({ min: 0, max: 2, allowDelete: true })
        );
        let sec = casesOf(el);
        expect(sec.entries[0].existing).toMatchObject({
            canDelete: true,
            deleted: false,
            noun: 'Case'
        });
        // Salesforce says no for the second one
        expect(sec.entries[1].existing.canDelete).toBe(false);
        // Max 2 and 2 there: no room until one is marked
        expect(sec.repeatLimits.max).toBe(2);

        // change the first, then mark it: the change is not sent
        nav(el).dispatchEvent(
            new CustomEvent('valuechange', {
                detail: {
                    elementId: 'repeat:sec_cases',
                    value: [
                        { el_subj: 'Printer, again', el_prio: 'High' },
                        { el_subj: 'Login', el_prio: 'Low' }
                    ],
                    keys: [CASE_A, CASE_B],
                    nextEntrySeq: 0
                }
            })
        );
        markDelete(el, 'sec_cases', CASE_A);
        await flush();
        sec = casesOf(el);
        expect(sec.entries[0].existing.deleted).toBe(true);
        expect(sec.repeatLimits.max).toBe(3); // the marked row makes room

        nav(el).dispatchEvent(new CustomEvent('submit'));
        await flush();
        await flush();
        const payload = JSON.parse(submitForm.mock.calls[0][0].payloadJson);
        expect(payload.repeatDeletes).toEqual({ sec_cases: [CASE_A] });
        expect(payload.repeats.sec_cases).toBeUndefined();
    });

    it('Undo takes a mark back: nothing is deleted', async () => {
        loadRelatedLists.mockResolvedValue([listResult('sec_cases')]);
        const el = await mountEditable(listSpec({ min: 0, allowDelete: true }));
        markDelete(el, 'sec_cases', CASE_A);
        await flush();
        markDelete(el, 'sec_cases', CASE_A, false);
        await flush();
        expect(casesOf(el).entries[0].existing.deleted).toBe(false);
        nav(el).dispatchEvent(new CustomEvent('submit'));
        await flush();
        await flush();
        const payload = JSON.parse(submitForm.mock.calls[0][0].payloadJson);
        expect(payload.repeatDeletes).toBeUndefined();
    });

    // Review 6-1: the same viewer reused for another record must not carry
    // record A's "Will be deleted" marks into record B's Save.
    it('moving to another record drops the previous record delete marks', async () => {
        loadRelatedLists.mockResolvedValue([listResult('sec_cases')]);
        const el = await mountEditable(listSpec({ min: 0, allowDelete: true }));
        markDelete(el, 'sec_cases', CASE_A);
        await flush();
        expect(casesOf(el).entries[0].existing.deleted).toBe(true);

        el.existingRecordId = B;
        await flush();
        await flush();
        loadRecord(el, { Title: 'Other', Department: 'Ops' });
        await flush();
        expect(casesOf(el).entries[0].existing.deleted).toBe(false);

        nav(el).dispatchEvent(new CustomEvent('submit'));
        await flush();
        await flush();
        const payload = JSON.parse(submitForm.mock.calls[0][0].payloadJson);
        expect(payload.meta.existingRecordId).toBe(B);
        expect(payload.repeatDeletes).toBeUndefined();
    });

    it('a re-render on the same record keeps the delete marks', async () => {
        loadRelatedLists.mockResolvedValue([listResult('sec_cases')]);
        const el = await mountEditable(listSpec({ min: 0, allowDelete: true }));
        markDelete(el, 'sec_cases', CASE_A);
        await flush();
        el.existingRecordId = RECORD; // same record set again
        await flush();
        nav(el).dispatchEvent(new CustomEvent('submit'));
        await flush();
        await flush();
        const payload = JSON.parse(submitForm.mock.calls[0][0].payloadJson);
        expect(payload.repeatDeletes).toEqual({ sec_cases: [CASE_A] });
    });

    it('a list without Allow delete offers no delete', async () => {
        loadRelatedLists.mockResolvedValue([listResult('sec_cases')]);
        const el = await mountEditable(listSpec({ min: 0 }));
        expect(casesOf(el).entries[0].existing.canDelete).toBe(false);
    });

    it('changed in one list and deleted in another: both rows say so and Save waits', async () => {
        const spec = listSpec({ min: 0, allowDelete: true });
        const second = JSON.parse(
            JSON.stringify(
                spec.pages[0].sections.find((x) => x.id === 'sec_cases')
            )
        );
        second.id = 'sec_closed';
        second.title = 'Closed cases';
        second.elements = second.elements.map((e) => ({
            ...e,
            id: `${e.id}_2`,
            visibility: undefined
        }));
        spec.pages[0].sections.push(second);
        const closed = listResult('sec_closed');
        closed.rows = closed.rows.map((r) => ({
            ...r,
            cells: { el_subj_2: r.cells.el_subj },
            values: { el_subj_2: r.values.el_subj, el_prio_2: r.values.el_prio }
        }));
        loadRelatedLists.mockResolvedValue([listResult('sec_cases'), closed]);
        const el = await mountEditable(spec);

        nav(el).dispatchEvent(
            new CustomEvent('valuechange', {
                detail: {
                    elementId: 'repeat:sec_cases',
                    value: [
                        { el_subj: 'Printer, again', el_prio: 'High' },
                        { el_subj: 'Login', el_prio: 'Low' }
                    ],
                    keys: [CASE_A, CASE_B],
                    nextEntrySeq: 0
                }
            })
        );
        markDelete(el, 'sec_closed', CASE_A);
        await flush();
        const msg =
            'This Case is changed in Open cases and deleted in Closed cases. Undo the delete, or change it back in Open cases.';
        const sections = nav(el).pages.flatMap((p) => p.sections);
        const open = sections.find((x) => x.id === 'sec_cases');
        const gone = sections.find((x) => x.id === 'sec_closed');
        expect(open.entries[0].errors.__row).toEqual([msg]);
        expect(gone.entries[0].errors.__row).toEqual([msg]);

        nav(el).dispatchEvent(new CustomEvent('submit'));
        await flush();
        await flush();
        expect(submitForm).not.toHaveBeenCalled();
    });

    it('a record page sends nothing for its lists and is never blocked by their minimum', async () => {
        loadRelatedLists.mockResolvedValue([]);
        getSpecEnvelope.mockResolvedValue({
            versionId: 'a0Vserved',
            spec: JSON.stringify(listSpec())
        });
        submitForm.mockResolvedValue({ recordId: RECORD });
        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        el.existingRecordId = RECORD;
        el.objectApiName = 'Contact';
        el.versionId = 'a0Vtest';
        document.body.appendChild(el);
        await flush();
        await flush();
        loadRecord(el, { Title: 'CEO', Department: 'Sales' });
        await flush();
        nav(el).dispatchEvent(new CustomEvent('submit'));
        await flush();
        await flush();
        expect(submitForm).toHaveBeenCalledTimes(1);
        const payload = JSON.parse(submitForm.mock.calls[0][0].payloadJson);
        expect(payload.repeats).toEqual({});
        expect(payload.meta.existingRecordId).toBe(RECORD);
    });

    it('a read-only list is not shown on a form that creates a record', async () => {
        const spec = listSpec({ readOnly: true });
        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        el.spec = spec;
        document.body.appendChild(el);
        await flush();
        await flush();
        expect(casesOf(el)).toBeUndefined();
        expect(loadRelatedLists).not.toHaveBeenCalled();
    });
});
