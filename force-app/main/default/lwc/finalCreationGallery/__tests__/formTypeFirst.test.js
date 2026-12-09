import { createElement } from 'lwc';
import FinalCreationGallery from 'c/finalCreationGallery';
import getUpdatableObjects from '@salesforce/apex/FinalFormCreateController.getUpdatableObjects';
import createForm from '@salesforce/apex/FinalFormCreateController.createForm';
import createSurveyFromTemplate from '@salesforce/apex/FinalFormCreateController.createSurveyFromTemplate';

// type-first creation flow (owner 2026-07-31): ask form type FIRST;
// surveys are templates + themes only (no layout step) with an OPTIONAL
// object picked on the details screen.
jest.mock(
    '@salesforce/apex/FinalFormCreateController.getUpdatableObjects',
    () => {
        const {
            createApexTestWireAdapter
        } = require('@salesforce/sfdx-lwc-jest');
        return { default: createApexTestWireAdapter(jest.fn()) };
    },
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalFormCreateController.createForm',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalFormCreateController.createSurveyFromTemplate',
    () => ({
        default: jest.fn(() =>
            Promise.resolve({ formId: 'a01x', versionId: 'a02x' })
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

function byText(root, selector, text) {
    return [...root.querySelectorAll(selector)].find((n) =>
        n.textContent.includes(text)
    );
}

function press(target, key, shiftKey = false) {
    return target.dispatchEvent(
        new KeyboardEvent('keydown', {
            key,
            shiftKey,
            bubbles: true,
            composed: true,
            cancelable: true
        })
    );
}

function pickerInput(root) {
    return root
        .querySelector('c-final-object-picker')
        .shadowRoot.querySelector('c-final-typeahead')
        .shadowRoot.querySelector('input');
}

describe('type-first creation flow', () => {
    afterEach(() => {
        jest.clearAllMocks();
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('opens on the type chooser, now three types', async () => {
        const el = await mount();
        const cards = el.shadowRoot.querySelectorAll('.type-card');
        // Freeform joined Form and Survey (FREEFORM_SPEC D5).
        expect(cards.length).toBe(3);
        expect(
            [...cards].map((c) => c.querySelector('.type-name').textContent)
        ).toEqual(['Form', 'Survey', 'Freeform']);
        expect(el.shadowRoot.querySelector('.card-grid')).toBeNull();
    });

    it('lets the standalone page own Tab, Escape and focus outside the gallery', async () => {
        const adjacent = document.createElement('button');
        document.body.appendChild(adjacent);
        adjacent.focus();
        const el = await mount();
        const root = el.shadowRoot;
        const first = root.querySelector('.type-card');
        const closed = jest.fn();
        el.addEventListener('close', closed);
        expect(press(first, 'Tab', true)).toBe(true);
        expect(press(root.querySelector('.g-close'), 'Tab')).toBe(true);
        expect(press(first, 'Escape')).toBe(true);
        expect(closed).not.toHaveBeenCalled();
        first.click();
        await flush();
        root.querySelector('.d-back').click();
        await flush();
        expect(document.activeElement).toBe(adjacent);
    });

    it('Form opens the layout + theme page on Scroll, with no templates; Survey goes to templates', async () => {
        const el = await mount();
        [...el.shadowRoot.querySelectorAll('.type-card')]
            .find((c) => c.querySelector('.type-name').textContent === 'Form')
            .click();
        await flush();
        const tiles = el.shadowRoot.querySelector('c-final-picture-choice');
        expect(tiles.value).toBe('scroll');
        expect(tiles.options.map((o) => o.value)).toEqual([
            'scroll',
            'stepper',
            'splitHero',
            'splitHero:oneAtATime',
            'rail',
            'oneAtATime',
            'tabs',
            'accordion'
        ]);
        tiles.options.forEach((o) => expect(o.drawing).toBeTruthy());
        const gallery = el.shadowRoot.querySelector('c-final-theme-gallery');
        expect(gallery.layout).toBe('scroll');
        expect(gallery.hideLayoutSwitch).toBe(true);
        // Forms have no templates (owner 2026-11-14), and say no survey note
        expect(el.shadowRoot.textContent).not.toMatch(/Form templates/);
        expect(el.shadowRoot.querySelector('.look-note')).toBeNull();

        const el2 = await mount();
        byText(el2.shadowRoot, '.type-card', 'Survey').click();
        await flush();
        const tpls = el2.shadowRoot.querySelectorAll('.tpl-grid .tpl-card');
        expect(tpls.length).toBe(4);
    });

    it('creates a form using only the keyboard to select its object', async () => {
        createForm.mockResolvedValue({ formId: 'form', versionId: 'version' });
        const el = await mount();
        const root = el.shadowRoot;
        getUpdatableObjects.emit([{ label: 'Account', value: 'Account' }]);
        byText(root, '.type-card', 'Form').click();
        await flush();
        root.querySelector('c-final-theme-gallery').dispatchEvent(
            new CustomEvent('themeselect', { detail: { themeKey: 'nordic' } })
        );
        await flush();
        const name = root.querySelector('.d-config .d-input');
        name.value = 'Keyboard form';
        name.dispatchEvent(new CustomEvent('change'));
        const picker = root.querySelector('c-final-object-picker');
        const input = picker.shadowRoot
            .querySelector('c-final-typeahead')
            .shadowRoot.querySelector('input');
        input.value = 'Acc';
        input.dispatchEvent(new Event('input'));
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        await flush();
        const create = root.querySelector('.cg-create');
        expect(create.disabled).toBe(false);
        create.click();
        await flush();
        expect(createForm).toHaveBeenCalledWith(
            expect.objectContaining({
                formName: 'Keyboard form',
                objectApiName: 'Account'
            })
        );
    });

    it('retries a failed object load without losing the form details', async () => {
        const el = await mount();
        const root = el.shadowRoot;
        byText(root, '.type-card', 'Form').click();
        await flush();
        root.querySelector('c-final-picture-choice').dispatchEvent(
            new CustomEvent('change', { detail: { value: 'rail' } })
        );
        root.querySelector('c-final-theme-gallery').dispatchEvent(
            new CustomEvent('themeselect', { detail: { themeKey: 'nordic' } })
        );
        await flush();
        const name = root.querySelector('.d-input');
        name.value = 'Account intake';
        name.dispatchEvent(new CustomEvent('change'));
        expect(root.querySelector('[role="status"]').textContent).toMatch(
            /Loading Salesforce objects/
        );
        getUpdatableObjects.error();
        await flush();

        const picker = root.querySelector('c-final-object-picker');
        expect(picker.disabled).toBe(true);
        expect(root.querySelector('[role="alert"]').textContent).toMatch(
            /objects could not be loaded/
        );
        expect(root.querySelector('.cg-create').disabled).toBe(true);
        const retry = root.querySelector('.object-retry');
        retry.focus();
        let rejectRefresh;
        getUpdatableObjects.mockImplementationOnce(
            () =>
                new Promise((resolve, reject) => {
                    rejectRefresh = reject;
                })
        );
        retry.click();
        retry.click();
        await flush();
        expect(retry.getAttribute('aria-disabled')).toBe('true');
        expect(root.activeElement).toBe(retry);
        expect(getUpdatableObjects).toHaveBeenCalledTimes(1);
        rejectRefresh(new Error('Still unavailable'));
        await flush();
        expect(retry.getAttribute('aria-disabled')).toBe('false');
        expect(root.activeElement).toBe(retry);
        getUpdatableObjects.mockResolvedValueOnce([
            { label: 'Account', value: 'Account' }
        ]);
        retry.click();
        await flush();
        expect(getUpdatableObjects).toHaveBeenCalledTimes(2);
        expect(root.querySelector('.object-retry')).toBeNull();
        expect(picker.disabled).toBe(false);
        const input = pickerInput(root);
        expect(input.getRootNode().activeElement).toBe(input);
        expect(picker.objects).toEqual([
            { label: 'Account', value: 'Account' }
        ]);
        picker.dispatchEvent(
            new CustomEvent('pick', { detail: { value: 'Account' } })
        );
        await flush();
        expect(root.querySelector('.cg-create').disabled).toBe(false);
        createForm.mockResolvedValue({ formId: 'f', versionId: 'v' });
        root.querySelector('.cg-create').click();
        await flush();
        expect(createForm).toHaveBeenCalledWith(
            expect.objectContaining({
                formName: 'Account intake',
                objectApiName: 'Account',
                layoutType: 'rail',
                themeName: 'nordic'
            })
        );
    });

    it.each(['another control', 'a new details screen'])(
        'preserves focus after moving to %s during Retry',
        async (destination) => {
            const root = (await mount()).shadowRoot;
            getUpdatableObjects.error();
            byText(root, '.type-card', 'Form').click();
            await flush();
            root.querySelector('c-final-theme-gallery').dispatchEvent(
                new CustomEvent('themeselect', {
                    detail: { themeKey: 'nordic' }
                })
            );
            await flush();
            let resolveRetry;
            getUpdatableObjects.mockImplementationOnce(
                () =>
                    new Promise((resolve) => {
                        resolveRetry = resolve;
                    })
            );
            const retry = root.querySelector('.object-retry');
            retry.focus();
            retry.click();
            await flush();
            if (destination === 'a new details screen') {
                root.querySelector('.d-layout-chip').click();
                await flush();
                root.querySelector('.d-back').click();
                await flush();
            }
            const next = root.querySelector('.d-layout-chip');
            next.focus();
            resolveRetry([{ label: 'Account', value: 'Account' }]);
            await flush();
            expect(root.activeElement).toBe(next);
            expect(root.querySelector('.object-retry')).toBeNull();
        }
    );

    it('allows creating a survey without an object while its roster is unavailable', async () => {
        const root = (await mount()).shadowRoot;
        getUpdatableObjects.error();
        byText(root, '.type-card', 'Survey').click();
        await flush();
        root.querySelector('.tpl-card[data-key="nps"]').click();
        await flush();
        root.querySelector('c-final-theme-gallery').dispatchEvent(
            new CustomEvent('themeselect', { detail: { themeKey: 'nordic' } })
        );
        await flush();
        expect(root.querySelector('.object-retry').textContent.trim()).toBe(
            'Retry'
        );
        expect(root.querySelector('.cg-create').disabled).toBe(false);
        root.querySelector('.cg-create').click();
        await flush();
        expect(createSurveyFromTemplate).toHaveBeenCalledWith(
            expect.objectContaining({
                templateKey: 'nps',
                objectApiName: null
            })
        );
    });

    it('clears a previously selected survey object using the keyboard after a roster error', async () => {
        const root = (await mount()).shadowRoot;
        getUpdatableObjects.emit([{ label: 'Account', value: 'Account' }]);
        byText(root, '.type-card', 'Survey').click();
        await flush();
        root.querySelector('.tpl-card[data-key="nps"]').click();
        await flush();
        root.querySelector('c-final-theme-gallery').dispatchEvent(
            new CustomEvent('themeselect', { detail: { themeKey: 'nordic' } })
        );
        await flush();
        const input = pickerInput(root);
        input.value = 'Acc';
        input.dispatchEvent(new Event('input'));
        press(input, 'Enter');
        await flush();
        getUpdatableObjects.error();
        await flush();
        expect(input.value).toBe('Account');
        expect(input.disabled).toBe(false);
        input.value = 'No connected object';
        input.dispatchEvent(new Event('input'));
        press(input, 'Enter');
        await flush();
        expect(root.querySelector('.cg-create').disabled).toBe(false);
        root.querySelector('.cg-create').click();
        await flush();
        expect(createSurveyFromTemplate).toHaveBeenCalledWith(
            expect.objectContaining({ objectApiName: null })
        );
    });

    it('a layout tile re-previews every theme in that layout', async () => {
        const el = await mount();
        byText(el.shadowRoot, '.type-card', 'Form').click();
        await flush();
        el.shadowRoot.querySelector('c-final-picture-choice').dispatchEvent(
            new CustomEvent('change', {
                detail: { value: 'splitHero:oneAtATime' }
            })
        );
        await flush();
        const gallery = el.shadowRoot.querySelector('c-final-theme-gallery');
        expect(gallery.layout).toBe('splitHero');
        expect(gallery.paneFlow).toBe('oneAtATime');
        expect(
            el.shadowRoot.querySelector('c-final-picture-choice').value
        ).toBe('splitHero:oneAtATime');
    });

    it('survey: picks another layout, Details names it, Change comes back', async () => {
        const el = await mount();
        byText(el.shadowRoot, '.type-card', 'Survey').click();
        await flush();
        el.shadowRoot.querySelector('.tpl-card[data-key="nps"]').click();
        await flush();
        el.shadowRoot
            .querySelector('c-final-picture-choice')
            .dispatchEvent(
                new CustomEvent('change', { detail: { value: 'stepper' } })
            );
        await flush();
        const gallery = el.shadowRoot.querySelector('c-final-theme-gallery');
        expect(gallery.layout).toBe('stepper');
        // off the default, the previews draw a new form's start
        expect(gallery.formLayout).toBeNull();
        gallery.dispatchEvent(
            new CustomEvent('themeselect', { detail: { themeKey: 'nordic' } })
        );
        await flush();
        const chip = el.shadowRoot.querySelector('.d-layout-chip');
        expect(chip.textContent).toContain('Stepper');
        el.shadowRoot.querySelector('.cg-create').click();
        await flush();
        expect(createSurveyFromTemplate).toHaveBeenCalledWith(
            expect.objectContaining({
                templateKey: 'nps',
                layoutType: 'stepper',
                paneFlow: null
            })
        );
    });

    it('Change on the Layout chip returns to the look page, keeping the pick', async () => {
        const el = await mount();
        byText(el.shadowRoot, '.type-card', 'Form').click();
        await flush();
        el.shadowRoot
            .querySelector('c-final-picture-choice')
            .dispatchEvent(
                new CustomEvent('change', { detail: { value: 'tabs' } })
            );
        await flush();
        el.shadowRoot.querySelector('c-final-theme-gallery').dispatchEvent(
            new CustomEvent('themeselect', {
                detail: { themeKey: 'nordic' }
            })
        );
        await flush();
        expect(
            el.shadowRoot.querySelector('.d-layout-chip').textContent
        ).toContain('Tabbed');
        // the old Layout dropdown is gone
        expect(el.shadowRoot.querySelector('lightning-combobox')).toBeNull();
        el.shadowRoot.querySelector('.d-layout-chip').click();
        await flush();
        expect(
            el.shadowRoot.querySelector('c-final-picture-choice').value
        ).toBe('tabs');
    });

    it('after Change, Back returns to Details with both picks kept', async () => {
        const el = await mount();
        byText(el.shadowRoot, '.type-card', 'Form').click();
        await flush();
        el.shadowRoot.querySelector('c-final-theme-gallery').dispatchEvent(
            new CustomEvent('themeselect', {
                detail: { themeKey: 'nordic' }
            })
        );
        await flush();
        const layoutChip = el.shadowRoot.querySelector('.d-layout-chip');
        // the chip names what it changes for screen readers
        expect(layoutChip.getAttribute('aria-label')).toBe(
            'Layout: Scroll. Change'
        );
        layoutChip.click();
        await flush();
        const back = el.shadowRoot.querySelector('.d-back');
        expect(back.label).toBe('Back to details');
        el.shadowRoot
            .querySelector('c-final-picture-choice')
            .dispatchEvent(
                new CustomEvent('change', { detail: { value: 'rail' } })
            );
        await flush();
        back.click();
        await flush();
        expect(
            el.shadowRoot.querySelector('.d-layout-chip').textContent
        ).toContain('Side Nav');
        expect(
            [...el.shadowRoot.querySelectorAll('.d-theme-chip')].map((c) =>
                c.getAttribute('aria-label')
            )
        ).toContain('Theme: Nordic Minimalist. Change');
    });

    it('choosing a type again resets the layout to that type default', async () => {
        const el = await mount();
        byText(el.shadowRoot, '.type-card', 'Survey').click();
        await flush();
        el.shadowRoot.querySelector('.tpl-card[data-key="csat"]').click();
        await flush();
        expect(
            el.shadowRoot.querySelector('c-final-picture-choice').value
        ).toBe('oneAtATime');
        // back to templates, back to types, then Form
        el.shadowRoot.querySelector('.d-back').click();
        await flush();
        el.shadowRoot.querySelector('.d-back').click();
        await flush();
        byText(el.shadowRoot, '.type-card', 'Form').click();
        await flush();
        expect(
            el.shadowRoot.querySelector('c-final-picture-choice').value
        ).toBe('scroll');
    });

    it('survey: template → look (One at a time, said so) → details → create carries layout, theme + optional object', async () => {
        const el = await mount();
        byText(el.shadowRoot, '.type-card', 'Survey').click();
        await flush();
        el.shadowRoot.querySelector('.tpl-card[data-key="csat"]').click();
        await flush();
        // the look page opens on One at a time and says why
        const themeGallery = el.shadowRoot.querySelector(
            'c-final-theme-gallery'
        );
        expect(themeGallery).not.toBeNull();
        expect(themeGallery.layout).toBe('oneAtATime');
        expect(themeGallery.formLayout).toEqual({
            type: 'oneAtATime',
            options: {}
        });
        expect(el.shadowRoot.querySelector('.look-note').textContent).toContain(
            'Surveys start as One at a time'
        );
        themeGallery.dispatchEvent(
            new CustomEvent('themeselect', {
                detail: { themeKey: 'editorialIvory' }
            })
        );
        await flush();
        // survey details: create enabled WITHOUT an object (it's optional)
        const create = el.shadowRoot.querySelector('.cg-create');
        expect(create.label).toBe('Create survey');
        expect(create.disabled).toBe(false);
        create.click();
        await flush();
        expect(createSurveyFromTemplate).toHaveBeenCalledWith({
            templateKey: 'csat',
            surveyName: null,
            themeName: 'editorialIvory',
            objectApiName: null,
            layoutType: 'oneAtATime',
            paneFlow: null
        });
        // done screen speaks survey
        expect(
            byText(el.shadowRoot, '.done-title', 'Your survey is ready')
        ).toBeTruthy();
    });
});
