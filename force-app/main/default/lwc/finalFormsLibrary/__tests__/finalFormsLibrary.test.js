import { createElement } from 'lwc';
import FinalFormsLibrary, { studioUrl } from 'c/finalFormsLibrary';
import listForms from '@salesforce/apex/FinalStudioController.listForms';
import restoreForm from '@salesforce/apex/FinalFormActionsController.restoreForm';
import listResults from '@salesforce/apex/FinalFormActionsController.listResults';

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
