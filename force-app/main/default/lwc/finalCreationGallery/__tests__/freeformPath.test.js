import { createElement } from 'lwc';
import FinalCreationGallery from 'c/finalCreationGallery';
import createFreeformFromTemplate from '@salesforce/apex/FinalFormCreateController.createFreeformFromTemplate';

// The Freeform creation path (FREEFORM_SPEC D5): template -> layout + theme
// (one page, owner 2026-11-14) -> name, and NO object step anywhere. The object step is the thing that
// must never appear: a Freeform has no target object, and asking for one
// would be the first lie the product tells.
jest.mock(
    '@salesforce/apex/FinalFormCreateController.getUpdatableObjects',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalFormCreateController.createForm',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalFormCreateController.createSurveyFromTemplate',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalFormCreateController.createFreeformFromTemplate',
    () => ({
        default: jest.fn(() =>
            Promise.resolve({ formId: 'a05ff', versionId: 'a04ff' })
        )
    }),
    { virtual: true }
);

const flush = () => new Promise((r) => setTimeout(r, 0));

async function mount() {
    const el = createElement('c-final-creation-gallery', {
        is: FinalCreationGallery
    });
    document.body.appendChild(el);
    await flush();
    return el;
}

/** Every starter on the shelf but Blank, by key. */
const STARTERS = {
    contact: 'Contact Request',
    support: 'Support Request',
    demo: 'Demo Request',
    eventRegistration: 'Event Registration',
    partner: 'Partner Application',
    employee: 'Employee Request',
    incident: 'Incident Report',
    volunteer: 'Volunteer Application',
    job: 'Job Application'
};

function typeCard(el, name) {
    return [...el.shadowRoot.querySelectorAll('.type-card')].find(
        (c) => c.querySelector('.type-name').textContent === name
    );
}

/** template -> layout tile + theme, leaving the details screen on screen. */
async function walkToDetails(el, templateKey = 'blank') {
    typeCard(el, 'Freeform').click();
    await flush();
    const template = [
        ...el.shadowRoot.querySelectorAll('.tpl-grid .tpl-card')
    ].find(
        (card) =>
            card.getAttribute('key') === templateKey ||
            card.textContent.includes(STARTERS[templateKey] || 'Blank freeform')
    );
    template.click();
    await flush();
    el.shadowRoot
        .querySelector('c-final-picture-choice')
        .dispatchEvent(
            new CustomEvent('change', { detail: { value: 'stepper' } })
        );
    await flush();
    el.shadowRoot
        .querySelector('c-final-theme-gallery')
        .dispatchEvent(
            new CustomEvent('themeselect', { detail: { themeKey: 'nordic' } })
        );
    await flush();
}

describe('freeform creation path', () => {
    afterEach(() => {
        jest.clearAllMocks();
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('offers a Freeform card that opens its own template shelf', async () => {
        const el = await mount();
        typeCard(el, 'Freeform').click();
        await flush();
        const cards = el.shadowRoot.querySelectorAll('.tpl-grid .tpl-card');
        expect(cards.length).toBe(10);
        expect(cards[0].textContent).toContain('Blank freeform');
        expect([...cards].map((card) => card.textContent)).toEqual(
            expect.arrayContaining(
                Object.values(STARTERS).map((name) =>
                    expect.stringContaining(name)
                )
            )
        );
        expect(
            [...cards].map((card) => card.textContent).join(' ')
        ).not.toContain('CSAT Pulse');
    });

    it('goes template -> layout + theme page, opening on Scroll', async () => {
        const el = await mount();
        typeCard(el, 'Freeform').click();
        await flush();
        el.shadowRoot.querySelector('.tpl-grid .tpl-card').click();
        await flush();
        expect(
            el.shadowRoot.querySelector('c-final-picture-choice').value
        ).toBe('scroll');
        expect(
            el.shadowRoot.querySelector('c-final-theme-gallery').layout
        ).toBe('scroll');
        // the survey-only note stays off a freeform
        expect(el.shadowRoot.querySelector('.look-note')).toBeNull();
    });

    it('never asks for a Salesforce object', async () => {
        const el = await mount();
        await walkToDetails(el);
        // LWC rewrites id attributes at runtime, so select by class.
        expect(el.shadowRoot.querySelector('c-final-object-picker')).toBeNull();
        const inputs = el.shadowRoot.querySelectorAll('.d-config .d-input');
        expect(inputs.length).toBe(1); // the name, and nothing else
    });

    it('creates with the chosen template, layout, theme and name', async () => {
        const el = await mount();
        await walkToDetails(el);
        const name = el.shadowRoot.querySelector('.d-config .d-input');
        name.value = 'Partner application';
        name.dispatchEvent(new CustomEvent('change'));
        await flush();

        const created = jest.fn();
        el.addEventListener('formcreated', created);
        [...el.shadowRoot.querySelectorAll('.cg-create')]
            .find((b) => b.label === 'Create freeform')
            .click();
        await flush();

        expect(createFreeformFromTemplate).toHaveBeenCalledWith({
            templateKey: 'blank',
            formName: 'Partner application',
            themeName: 'nordic',
            layoutType: 'stepper',
            paneFlow: null
        });
        expect(created).toHaveBeenCalled();
        expect(created.mock.calls[0][0].detail).toEqual({
            formId: 'a05ff',
            versionId: 'a04ff'
        });
    });

    it.each(Object.entries(STARTERS))(
        'creates the %s template with its suggested name',
        async (key, name) => {
            const el = await mount();
            await walkToDetails(el, key);
            expect(
                el.shadowRoot.querySelector('.d-config .d-input').placeholder
            ).toBe(name);
            expect(
                el.shadowRoot.querySelector('c-final-form-viewer').spec.header
                    .title
            ).toBe(name);
            el.shadowRoot.querySelector('.cg-create').click();
            await flush();

            expect(createFreeformFromTemplate).toHaveBeenCalledWith({
                templateKey: key,
                formName: null,
                themeName: 'nordic',
                layoutType: 'stepper',
                paneFlow: null
            });
        }
    );

    it.each([
        ['blank', 'Nothing is written to Salesforce records until'],
        ['job', 'Nothing is written to Salesforce records until'],
        ['support', 'set up to save them to Salesforce too']
    ])('says where the answers of %s go', async (key, words) => {
        const el = await mount();
        await walkToDetails(el, key);
        expect(el.shadowRoot.querySelector('.d-config').textContent).toContain(
            words
        );
    });

    it('creates without a name, letting the server default it', async () => {
        const el = await mount();
        await walkToDetails(el);
        [...el.shadowRoot.querySelectorAll('.cg-create')]
            .find((b) => b.label === 'Create freeform')
            .click();
        await flush();
        expect(createFreeformFromTemplate).toHaveBeenCalledWith(
            expect.objectContaining({ formName: null })
        );
    });
});
