import { createElement } from 'lwc';
import FinalFormViewer from 'c/finalFormViewer';
import getSpecEnvelope from '@salesforce/apex/FinalRuntimeController.getSpecEnvelope';
import search from '@salesforce/apex/FinalLookupController.search';
import submitForm from '@salesforce/apex/FinalSubmitController.submitForm';

jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));
jest.mock(
    '@salesforce/apex/FinalRuntimeController.getSpecEnvelope',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalLookupController.search',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalSubmitController.submitForm',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const SPEC = {
    specVersion: 1,
    form: { name: 'Dependent', targetObject: 'Case' },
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
                            id: 'el_account',
                            type: 'field',
                            label: 'Account',
                            render: { inputType: 'text' }
                        },
                        {
                            id: 'el_contact',
                            type: 'field',
                            label: 'Contact',
                            binding: { object: 'Case', field: 'ContactId' },
                            // Filters mean our control, and the author has to
                            // say so: a reference field renders the standard
                            // Salesforce lookup unless asked otherwise.
                            config: {
                                inputType: 'reference',
                                renderAs: 'Filtered_Search'
                            },
                            lookupConfig: {
                                targetObject: 'Contact',
                                displayFields: ['Name'],
                                searchFields: ['Name'],
                                filter: {
                                    logic: 'all',
                                    rows: [
                                        {
                                            fieldPath: 'AccountId',
                                            operator: 'eq',
                                            value: '$field.el_account'
                                        }
                                    ]
                                }
                            }
                        }
                    ]
                }
            ]
        }
    ]
};

const flush = () =>
    Promise.resolve()
        .then(() => Promise.resolve())
        .then(() => Promise.resolve())
        .then(() => Promise.resolve())
        .then(() => Promise.resolve());

function deepQueryAll(root, selector, acc = []) {
    acc.push(...root.querySelectorAll(selector));
    for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) {
            deepQueryAll(el.shadowRoot, selector, acc);
        }
    }
    return acc;
}
const deepQuery = (root, s) => deepQueryAll(root, s)[0] || null;

const lookupOf = (el) => deepQuery(el.shadowRoot, 'c-final-lookup');

function typeAccount(el, value) {
    const input = deepQueryAll(el.shadowRoot, 'lightning-input').find(
        (i) => i.label === 'Account'
    );
    input.value = value;
    input.type = 'text';
    input.dispatchEvent(new CustomEvent('change'));
}

/** Drive the REAL combobox: type, let the debounce fire, pick the first row. */
async function pickContact(el) {
    const lookup = lookupOf(el);
    const input = lookup.shadowRoot.querySelector('.fl-input');
    input.value = 'ro';
    input.dispatchEvent(new CustomEvent('input'));
    jest.runOnlyPendingTimers();
    await flush();
    await flush();
    const option = lookup.shadowRoot.querySelector('.fl-opt');
    option.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await flush();
    await flush();
}

async function mount(spec = SPEC) {
    getSpecEnvelope.mockResolvedValue({
        versionId: 'a0Vserved',
        spec: JSON.stringify(spec)
    });
    submitForm.mockResolvedValue({ recordId: '500x', childCount: 0 });
    search.mockResolvedValue([
        { id: '003a', title: 'Rose Gonzalez', subtitle: 'Edge' }
    ]);
    const el = createElement('c-final-form-viewer', { is: FinalFormViewer });
    el.versionId = 'a0Vx';
    document.body.appendChild(el);
    await flush();
    await flush();
    return el;
}

describe('c-final-form-viewer — dependent lookups', () => {
    beforeEach(() => jest.useFakeTimers());

    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.useRealTimers();
        jest.clearAllMocks();
    });

    it('sends the current answers with the search so the server can filter', async () => {
        const el = await mount();
        typeAccount(el, '001AAA');
        await flush();
        await pickContact(el);
        expect(search).toHaveBeenCalled();
        const sent = JSON.parse(search.mock.calls[0][0].answersJson);
        expect(sent.el_account).toBe('001AAA');
    });

    it('KEEPS a selection when its filter changes, and marks it instead of deleting it', async () => {
        const el = await mount();
        typeAccount(el, '001AAA');
        await flush();
        await pickContact(el);

        const lookup = lookupOf(el);
        expect(lookup.value).toBe('003a');
        expect(lookup.shadowRoot.querySelector('.fl-error')).toBeNull();

        // the ground moves under the selection
        typeAccount(el, '001BBB');
        await flush();
        await flush();

        expect(lookup.value).toBe('003a'); // the respondent's work survives
        const error = lookup.shadowRoot.querySelector('.fl-error');
        expect(error).not.toBeNull();
        expect(error.textContent).toContain('Rose Gonzalez');
    });

    it('blocks submit while a selection is marked', async () => {
        const el = await mount();
        typeAccount(el, '001AAA');
        await flush();
        await pickContact(el);
        typeAccount(el, '001BBB');
        await flush();
        await flush();

        deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('submit')
        );
        await flush();
        await flush();
        expect(submitForm).not.toHaveBeenCalled();
    });

    it('returning to the original filter preserves the selection and permits submit', async () => {
        const el = await mount();
        typeAccount(el, '001AAA');
        await flush();
        await pickContact(el);

        typeAccount(el, '001BBB');
        await flush();
        expect(
            lookupOf(el).shadowRoot.querySelector('.fl-error')
        ).not.toBeNull();

        typeAccount(el, '001AAA');
        await flush();
        expect(lookupOf(el).value).toBe('003a');
        expect(lookupOf(el).shadowRoot.querySelector('.fl-error')).toBeNull();

        deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('submit')
        );
        await flush();
        expect(submitForm).toHaveBeenCalledTimes(1);
    });

    it('remembers the selection filter when navigating away and back', async () => {
        const [page] = SPEC.pages;
        const [section] = page.sections;
        const [account, contact] = section.elements;
        const el = await mount({
            ...SPEC,
            layout: { type: 'stepper', options: {} },
            pages: [
                { ...page, sections: [{ ...section, elements: [account] }] },
                {
                    id: 'pg_2',
                    name: 'Two',
                    sections: [{ ...section, id: 'sec_2', elements: [contact] }]
                }
            ]
        });
        const navigate = async (direction) => {
            deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
                new CustomEvent(direction)
            );
            await flush();
            await flush();
        };

        typeAccount(el, '001AAA');
        await navigate('next');
        await pickContact(el);
        await navigate('back');
        expect(lookupOf(el)).toBeNull();
        typeAccount(el, '001BBB');
        await navigate('next');
        expect(
            lookupOf(el).shadowRoot.querySelector('.fl-error')
        ).not.toBeNull();

        await navigate('back');
        typeAccount(el, '001AAA');
        await navigate('next');
        expect(lookupOf(el).value).toBe('003a');
        expect(lookupOf(el).shadowRoot.querySelector('.fl-error')).toBeNull();
    });

    it('choosing again clears the mark and lets the submit through', async () => {
        const el = await mount();
        typeAccount(el, '001AAA');
        await flush();
        await pickContact(el);
        typeAccount(el, '001BBB');
        await flush();
        await flush();
        expect(
            lookupOf(el).shadowRoot.querySelector('.fl-error')
        ).not.toBeNull();

        // clear, then pick from the new filter
        lookupOf(el).shadowRoot.querySelector('.fl-clear').click();
        await flush();
        await pickContact(el);
        expect(lookupOf(el).shadowRoot.querySelector('.fl-error')).toBeNull();

        deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('submit')
        );
        await flush();
        await flush();
        expect(submitForm).toHaveBeenCalledTimes(1);
    });

    it('an untouched lookup is never marked just because a parent changed', async () => {
        const el = await mount();
        typeAccount(el, '001AAA');
        await flush();
        typeAccount(el, '001BBB');
        await flush();
        await flush();
        // nothing was ever chosen, so there is nothing to invalidate
        expect(lookupOf(el).shadowRoot.querySelector('.fl-error')).toBeNull();

        deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('submit')
        );
        await flush();
        await flush();
        expect(submitForm).toHaveBeenCalledTimes(1);
    });

    it('re-answering a parent with the SAME value marks nothing', async () => {
        const el = await mount();
        typeAccount(el, '001AAA');
        await flush();
        await pickContact(el);
        typeAccount(el, '001AAA'); // no-op write
        await flush();
        await flush();
        expect(lookupOf(el).shadowRoot.querySelector('.fl-error')).toBeNull();
    });
});

describe('c-final-form-viewer — reference default and the form-level override', () => {
    beforeEach(() => jest.useFakeTimers());

    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.useRealTimers();
        jest.clearAllMocks();
    });

    async function mountWith(spec) {
        getSpecEnvelope.mockResolvedValue({
            versionId: 'a0Vserved',
            spec: JSON.stringify(spec)
        });
        search.mockResolvedValue([]);
        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        el.versionId = 'a0Vx';
        document.body.appendChild(el);
        await flush();
        await flush();
        return el;
    }

    /** The shared SPEC, with the reference element's renderAs replaced. */
    function specWithRenderAs(renderAs) {
        const spec = JSON.parse(JSON.stringify(SPEC));
        const el = spec.pages[0].sections[0].elements[1];
        if (renderAs) {
            el.config.renderAs = renderAs;
        } else {
            delete el.config.renderAs;
        }
        return spec;
    }

    it('a plain reference field renders the standard Salesforce lookup', async () => {
        // "Default" for a reference field can only mean the standard lookup:
        // that IS what the schema says the field is.
        const el = await mountWith(specWithRenderAs(null));
        expect(
            deepQuery(el.shadowRoot, 'lightning-input-field')
        ).not.toBeNull();
        expect(lookupOf(el)).toBeNull();
    });

    it('Default is explicit about the same thing', async () => {
        const el = await mountWith(specWithRenderAs('Default'));
        expect(
            deepQuery(el.shadowRoot, 'lightning-input-field')
        ).not.toBeNull();
        expect(lookupOf(el)).toBeNull();
    });

    it('Filtered_Search asks for our own control', async () => {
        const el = await mountWith(specWithRenderAs('Filtered_Search'));
        expect(lookupOf(el)).not.toBeNull();
        expect(deepQuery(el.shadowRoot, 'lightning-input-field')).toBeNull();
    });

    it('a form-level default reaches a field that states no choice', async () => {
        const spec = specWithRenderAs(null);
        spec.settings.fieldDefaults = { reference: 'Filtered_Search' };
        const el = await mountWith(spec);
        expect(lookupOf(el)).not.toBeNull();
    });

    it("the element's own choice still beats the form default", async () => {
        const spec = specWithRenderAs('Default');
        spec.settings.fieldDefaults = { reference: 'Filtered_Search' };
        const el = await mountWith(spec);
        expect(
            deepQuery(el.shadowRoot, 'lightning-input-field')
        ).not.toBeNull();
        expect(lookupOf(el)).toBeNull();
    });

    it('falls back to our control when there is no field to hand over', async () => {
        // Survey questions bind nothing, and the guest projection strips
        // bindings, so the platform field would have no field-name. Rather
        // than render an empty box, our own control takes over.
        const spec = specWithRenderAs(null);
        delete spec.pages[0].sections[0].elements[1].binding;
        const el = await mountWith(spec);
        expect(lookupOf(el)).not.toBeNull();
        expect(deepQuery(el.shadowRoot, 'lightning-input-field')).toBeNull();
    });

    it('loaded by form id alone, searches with the version the server served', async () => {
        getSpecEnvelope.mockResolvedValue({
            versionId: 'a0Vserved',
            spec: JSON.stringify(SPEC)
        });
        jest.useFakeTimers();
        search.mockResolvedValue([
            { id: '003a', title: 'Rose Gonzalez', subtitle: 'Edge' }
        ]);
        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        el.formId = 'a0Fx';
        document.body.appendChild(el);
        await flush();
        await flush();
        expect(getSpecEnvelope).toHaveBeenCalledWith({
            formId: 'a0Fx',
            versionId: null
        });
        await pickContact(el);
        expect(search).toHaveBeenCalled();
        expect(search.mock.calls[0][0].versionId).toBe('a0Vserved');
        expect(search.mock.calls[0][0].formId).toBe('a0Fx');
        jest.useRealTimers();
    });

    it('never reloads itself once it knows the served version', async () => {
        getSpecEnvelope.mockResolvedValue({
            versionId: 'a0Vserved',
            formId: 'a0Fx',
            spec: JSON.stringify(SPEC)
        });
        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        el.formId = 'a0Fx';
        document.body.appendChild(el);
        await flush();
        await flush();
        // leaving and coming back (a console tab switch) re-runs the load
        document.body.removeChild(el);
        document.body.appendChild(el);
        await flush();
        await flush();
        expect(getSpecEnvelope).toHaveBeenCalledTimes(1);
    });

    it('a plain lookup with no filter set up still searches by form, version and question', async () => {
        // What a site visitor gets: the binding is stripped and there is no
        // lookupConfig, only the input type. It used to search with no form
        // or version, which the server rejected, so the box never answered.
        jest.useFakeTimers();
        const spec = JSON.parse(JSON.stringify(SPEC));
        const lookupEl = spec.pages[0].sections[0].elements[1];
        delete lookupEl.binding;
        delete lookupEl.lookupConfig;
        lookupEl.config = { inputType: 'reference' };
        getSpecEnvelope.mockResolvedValue({
            versionId: 'a0Vserved',
            spec: JSON.stringify(spec)
        });
        search.mockResolvedValue([
            { id: '001a', title: 'Edge Communications', subtitle: '' }
        ]);
        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        el.formId = 'a0Fx';
        document.body.appendChild(el);
        await flush();
        await flush();
        await pickContact(el);
        expect(search).toHaveBeenCalled();
        const args = search.mock.calls[0][0];
        expect(args.formId).toBe('a0Fx');
        expect(args.versionId).toBe('a0Vserved');
        expect(args.elementId).toBe('el_contact');
        jest.useRealTimers();
    });

    it('opened by version alone, searches with the form the server named', async () => {
        jest.useFakeTimers();
        getSpecEnvelope.mockResolvedValue({
            versionId: 'a0Vonly',
            formId: 'a0Fserved',
            spec: JSON.stringify(SPEC)
        });
        search.mockResolvedValue([
            { id: '003a', title: 'Rose Gonzalez', subtitle: 'Edge' }
        ]);
        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        el.versionId = 'a0Vonly';
        document.body.appendChild(el);
        await flush();
        await flush();
        await pickContact(el);
        expect(search.mock.calls[0][0].formId).toBe('a0Fserved');
        expect(search.mock.calls[0][0].versionId).toBe('a0Vonly');
        jest.useRealTimers();
    });
});

describe('previewLookupConfig', () => {
    const { previewLookupConfig } = require('c/finalFormViewer');

    it("keeps a lookup's own config", () => {
        const cfg = { targetObject: 'Contact', filter: { rows: [] } };
        expect(previewLookupConfig({ lookupConfig: cfg })).toBe(cfg);
    });

    it('a plain lookup searches the object it points at', () => {
        expect(
            previewLookupConfig({
                config: { inputType: 'reference', referenceTo: 'Account' }
            })
        ).toEqual({ targetObject: 'Account' });
    });

    it('knows nothing when neither is set', () => {
        expect(
            previewLookupConfig({ config: { inputType: 'reference' } })
        ).toBeNull();
    });
});

describe('guestCannotSearch', () => {
    const { guestCannotSearch } = require('c/finalFormViewer');
    const plain = { config: { inputType: 'reference' } };
    const allowed = {
        config: { inputType: 'reference', renderAs: 'Filtered_Search' },
        lookupConfig: { allowGuest: true }
    };
    const notAllowed = {
        config: { inputType: 'reference', renderAs: 'Filtered_Search' },
        lookupConfig: {}
    };

    it('a guest is blocked unless "Allow guests" is on', () => {
        expect(guestCannotSearch(plain, true)).toBe(true);
        expect(guestCannotSearch(notAllowed, true)).toBe(true);
        expect(guestCannotSearch(allowed, true)).toBe(false);
    });

    it('signed-in people and non-lookups are never blocked', () => {
        expect(guestCannotSearch(plain, false)).toBe(false);
        expect(guestCannotSearch({ config: { inputType: 'text' } }, true)).toBe(
            false
        );
        expect(guestCannotSearch(null, true)).toBe(false);
    });
});
