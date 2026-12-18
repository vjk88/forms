import { createElement } from 'lwc';
import FinalFormsLibrary, { studioUrl } from 'c/finalFormsLibrary';
import getUpdatableObjects from '@salesforce/apex/FinalFormCreateController.getUpdatableObjects';
import listForms from '@salesforce/apex/FinalStudioController.listForms';
import restoreForm from '@salesforce/apex/FinalFormActionsController.restoreForm';
import listResults from '@salesforce/apex/FinalFormActionsController.listResults';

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
    '@salesforce/apex/FinalStudioController.listForms',
    () => {
        const {
            createApexTestWireAdapter
        } = require('@salesforce/sfdx-lwc-jest');
        return { default: createApexTestWireAdapter(jest.fn()) };
    },
    { virtual: true }
);

jest.mock(
    '@salesforce/apex/FinalFormActionsController.restoreForm',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

jest.mock(
    '@salesforce/apex/FinalFormActionsController.listResults',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('c-final-forms-library', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.restoreAllMocks();
    });

    it('combines type, name and object filters and clears an empty search', async () => {
        const el = createElement('c-final-forms-library', {
            is: FinalFormsLibrary
        });
        document.body.appendChild(el);
        listForms.emit([
            { id: 'a', name: 'Support intake', objectApi: 'Case' },
            { id: 'b', name: 'Support survey', formType: 'Survey' },
            {
                id: 'c',
                name: 'Application',
                formType: 'Freeform',
                objectApi: 'Contact',
                objectDisplayLabel: 'Applicant'
            }
        ]);
        await flush();
        const root = el.shadowRoot;
        const names = () =>
            Array.from(root.querySelectorAll('.lib-name'), (c) =>
                c.textContent.trim()
            );
        const filter = (kind) => root.querySelector(`[data-kind="${kind}"]`);
        const input = root.querySelector('.lib-search');
        const search = async (value) => {
            input.value = value;
            input.dispatchEvent(new CustomEvent('change'));
            await flush();
        };
        expect(names()).toEqual([
            'Support intake',
            'Support survey',
            'Application'
        ]);
        // a row with no object marks its Object cell so a narrow card can
        // drop the "Object · —" line; the wide table still shows the dash
        const objectCells = Array.from(root.querySelectorAll('.lib-object'));
        expect(objectCells.map((c) => c.hasAttribute('data-empty'))).toEqual([
            false,
            true,
            false
        ]);
        expect(objectCells[1].textContent.trim()).toBe('—');
        await search(' SuPPoRt ');
        expect(names()).toEqual(['Support intake', 'Support survey']);
        expect(filter('Freeform').querySelector('span').textContent).toBe('0');
        filter('Survey').click();
        await flush();
        expect(names()).toEqual(['Support survey']);
        expect(filter('Survey').getAttribute('aria-pressed')).toBe('true');
        await search('Case');
        expect(root.querySelector('.lib-empty h3').textContent).toBe(
            'No matches'
        );
        const focus = jest.spyOn(input, 'focus');
        root.querySelector('.lib-clear').click();
        await flush();
        expect(input.value).toBe('');
        expect(focus).toHaveBeenCalled();
        expect(names()).toHaveLength(3);
        await search('applicant');
        expect(names()).toEqual(['Application']);
        await search('case');
        expect(names()).toEqual(['Support intake']);
        filter('Form').click();
        await flush();
        root.querySelector('.lib-filter').dispatchEvent(
            new CustomEvent('change', { detail: { value: 'archived' } })
        );
        await flush();
        listForms.emit([
            {
                id: 'd',
                name: 'Old poll',
                formType: 'Survey',
                status: 'Archived'
            }
        ]);
        await flush();
        expect(input.value).toBe('');
        expect(names()).toEqual(['Old poll']);
        expect(root.querySelector('.lib-restore')).toBeTruthy();
    });

    it('states the server limit when searching a full library view', async () => {
        const el = createElement('c-final-forms-library', {
            is: FinalFormsLibrary
        });
        document.body.appendChild(el);
        const input = el.shadowRoot.querySelector('.lib-search');
        input.value = 'Form 199';
        input.dispatchEvent(new CustomEvent('change'));
        listForms.emit(
            Array.from({ length: 200 }, (_, index) => ({
                id: String(index),
                name: `Form ${index}`
            }))
        );
        await flush();
        expect(el.shadowRoot.querySelector('.lib-count').textContent).toBe(
            'Showing 1 of the 200 most recently modified items'
        );
    });

    it('lists forms; Open = window.open (the LEX router aloha-wraps ALL nav-service URLs)', async () => {
        const open = jest.spyOn(window, 'open').mockReturnValue(null);
        const el = createElement('c-final-forms-library', {
            is: FinalFormsLibrary
        });
        document.body.appendChild(el);
        listForms.emit([
            {
                id: 'a0F1',
                name: 'Contact us',
                objectApi: 'Case',
                modified: '2026-07-08T00:00:00.000Z',
                activeVersion: 3,
                hasDraft: true
            }
        ]);
        await flush();
        const cells = el.shadowRoot.querySelectorAll('td');
        expect(cells[0].textContent).toBe('Contact us');
        expect(cells[3].textContent).toBe('v3 + draft');

        el.shadowRoot.querySelector('.lib-open').click();
        expect(open).toHaveBeenCalledWith(
            '/apex/FinalStudio?c__formId=a0F1',
            '_blank'
        );
    });

    it('focuses the New form dialog, wraps both Tab edges and returns to New form on close', async () => {
        // jsdom has no native modal implementation. Exercise the real
        // gallery and key events, stubbing only the platform dialog methods.
        const proto = HTMLDialogElement.prototype;
        Object.defineProperties(proto, {
            showModal: {
                configurable: true,
                value() {
                    this.open = true;
                }
            },
            close: {
                configurable: true,
                value() {
                    this.open = false;
                }
            }
        });
        try {
            const el = createElement('c-final-forms-library', {
                is: FinalFormsLibrary
            });
            document.body.appendChild(el);
            const trigger = el.shadowRoot.querySelector('.lib-new');
            const returned = jest.spyOn(trigger, 'focus');
            trigger.click();
            await flush();
            const dialog = el.shadowRoot.querySelector('dialog');
            expect(dialog.open).toBe(true);
            const gallery = dialog.querySelector(
                'c-final-creation-gallery'
            ).shadowRoot;
            const first = gallery.querySelector('.type-card');
            const last = gallery.querySelector('.g-close');
            expect(gallery.activeElement).toBe(first);
            const wrappedBack = jest.spyOn(last, 'focus');
            const press = (target, key, shiftKey = false) =>
                target.dispatchEvent(
                    new KeyboardEvent('keydown', {
                        key,
                        shiftKey,
                        bubbles: true,
                        composed: true,
                        cancelable: true
                    })
                );
            expect(press(first, 'Tab', true)).toBe(false);
            expect(wrappedBack).toHaveBeenCalledTimes(1);
            expect(press(last, 'Tab')).toBe(false);
            expect(gallery.activeElement).toBe(first);
            expect(press(first, 'Tab')).toBe(true);

            getUpdatableObjects.emit([{ label: 'Account', value: 'Account' }]);
            first.click();
            await flush();
            gallery.querySelector('c-final-theme-gallery').dispatchEvent(
                new CustomEvent('themeselect', {
                    detail: { themeKey: 'nordic' }
                })
            );
            await flush();
            const input = gallery
                .querySelector('c-final-object-picker')
                .shadowRoot.querySelector('c-final-typeahead')
                .shadowRoot.querySelector('input');
            expect(input.disabled).toBe(false);
            // Opening the list consumes the first Escape inside the picker.
            input.dispatchEvent(new Event('input'));
            await flush();
            expect(input.getAttribute('aria-expanded')).toBe('true');
            press(input, 'Escape');
            await flush();
            expect(input.getAttribute('aria-expanded')).toBe('false');
            expect(dialog.open).toBe(true);
            press(input, 'Escape');
            await flush();
            expect(el.shadowRoot.querySelector('dialog')).toBeNull();
            expect(returned).toHaveBeenCalled();

            trigger.click();
            await flush();
            el.shadowRoot
                .querySelector('dialog')
                .dispatchEvent(new Event('cancel', { cancelable: true }));
            await flush();
            expect(el.shadowRoot.querySelector('dialog')).toBeNull();
            expect(returned).toHaveBeenCalledTimes(2);
            trigger.click();
            await flush();
            const cachedDialog = el.shadowRoot.querySelector('dialog');
            window.dispatchEvent(new PopStateEvent('popstate'));
            await flush();
            expect(cachedDialog.open).toBe(false);
            expect(el.shadowRoot.querySelector('dialog')).toBeNull();
            expect(returned).toHaveBeenCalledTimes(2);
        } finally {
            delete proto.showModal;
            delete proto.close;
        }
    });

    it('studioUrl targets the RAW VF host — lightning.force.com wraps /apex in LEX chrome', () => {
        const orig = window.location;
        const at = (hostname) => {
            delete window.location;
            window.location = { hostname };
        };
        try {
            at('acme.lightning.force.com');
            expect(studioUrl('a1')).toBe(
                'https://acme--c.vf.force.com/apex/FinalStudio?c__formId=a1'
            );
            at('rev-5e-dev-ed.develop.lightning.force.com');
            expect(studioUrl('a2')).toBe(
                'https://rev-5e-dev-ed--c.develop.vf.force.com/apex/FinalStudio?c__formId=a2'
            );
            at('acme--uat.sandbox.lightning.force.com');
            expect(studioUrl('a3')).toBe(
                'https://acme--uat--c.sandbox.vf.force.com/apex/FinalStudio?c__formId=a3'
            );
            // non-lightning hosts already serve /apex raw — stay relative
            at('acme.my.salesforce.com');
            expect(studioUrl('a4')).toBe('/apex/FinalStudio?c__formId=a4');
        } finally {
            window.location = orig;
        }
    });

    it('empty list → gallery-first empty state, not a blank void', async () => {
        const el = createElement('c-final-forms-library', {
            is: FinalFormsLibrary
        });
        document.body.appendChild(el);
        listForms.emit([]);
        await flush();
        expect(el.shadowRoot.querySelector('.lib-empty h3').textContent).toBe(
            'No forms yet'
        );
    });

    it('filters to Archived and restores instead of opening Studio', async () => {
        restoreForm.mockResolvedValue();
        const el = createElement('c-final-forms-library', {
            is: FinalFormsLibrary
        });
        document.body.appendChild(el);
        const filter = el.shadowRoot.querySelector('.lib-filter');
        filter.value = 'archived';
        filter.dispatchEvent(new Event('change'));
        listForms.emit([
            {
                id: 'a0FARCHIVE',
                name: 'Archived survey',
                formType: 'Survey',
                status: 'Archived',
                modified: '2026-08-08T00:00:00.000Z',
                activeVersion: 2,
                hasDraft: false
            }
        ]);
        await flush();

        expect(el.shadowRoot.querySelector('.lib-open')).toBeNull();
        el.shadowRoot.querySelector('.lib-restore').click();
        await flush();

        expect(restoreForm).toHaveBeenCalledWith({ formId: 'a0FARCHIVE' });
    });

    it('opens and pages through an archived survey’s response records', async () => {
        const el = createElement('c-final-forms-library', {
            is: FinalFormsLibrary
        });
        document.body.appendChild(el);
        const date = '2026-08-08T00:00:00.000Z';
        listForms.emit([
            {
                id: 'archived',
                name: 'Renewal',
                formType: 'Survey',
                status: 'Archived'
            }
        ]);
        listResults
            .mockResolvedValueOnce({
                objectApiName: 'Form_Response__c',
                records: [{ Id: 'r1', Name: 'Response 1', CreatedDate: date }],
                hasMore: true
            })
            .mockResolvedValueOnce({
                objectApiName: 'Form_Response__c',
                records: [{ Id: 'r2', Name: 'Response 2', CreatedDate: date }],
                hasMore: false
            });
        await flush();

        el.shadowRoot.querySelector('.lib-results').click();
        await flush();
        expect(listResults).toHaveBeenCalledWith({
            formId: 'archived',
            beforeCreated: null,
            beforeId: null
        });
        expect(
            el.shadowRoot
                .querySelector('.lib-result-list a')
                .getAttribute('href')
        ).toBe('/lightning/r/Form_Response__c/r1/view');

        el.shadowRoot.querySelector('.lib-more-results').click();
        await flush();
        expect(listResults).toHaveBeenLastCalledWith({
            formId: 'archived',
            beforeCreated: date,
            beforeId: 'r1'
        });
        expect(
            el.shadowRoot.querySelectorAll('.lib-result-list a')
        ).toHaveLength(2);
    });

    it('shows the Freeform empty state and offers Classic object navigation separately', async () => {
        const el = createElement('c-final-forms-library', {
            is: FinalFormsLibrary
        });
        document.body.appendChild(el);
        listForms.emit([
            { id: 'free', name: 'Event RSVP', formType: 'Freeform' },
            {
                id: 'classic',
                name: 'Help desk',
                formType: 'Form',
                objectApi: 'Case',
                objectDisplayLabel: 'Cases'
            }
        ]);
        listResults.mockResolvedValue({ records: [], hasMore: false });
        await flush();

        expect(el.shadowRoot.querySelector('.lib-target-records').label).toBe(
            'Open Cases'
        );
        expect(el.shadowRoot.querySelectorAll('.lib-results')).toHaveLength(1);
        el.shadowRoot.querySelector('.lib-results').click();
        await flush();
        expect(
            el.shadowRoot.querySelector('.lib-result-cell').textContent
        ).toContain('No submissions are visible for this form yet.');
    });
});
