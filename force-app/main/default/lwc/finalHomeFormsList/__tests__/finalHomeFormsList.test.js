import { createElement } from 'lwc';
import FinalHomeFormsList from 'c/finalHomeFormsList';
import listForms from '@salesforce/apex/FinalStudioController.listForms';
import { refreshApex } from '@salesforce/apex';
import { subscribe, unsubscribe } from 'lightning/messageService';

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
    '@salesforce/apex',
    () => ({ refreshApex: jest.fn(() => Promise.resolve()) }),
    {
        virtual: true
    }
);

jest.mock(
    'lightning/navigation',
    () => {
        const Navigate = Symbol('Navigate');
        const NavigationMixin = (Base) =>
            class extends Base {
                [Navigate](pageRef) {
                    global.__NAVIGATED__.push(pageRef);
                }
            };
        NavigationMixin.Navigate = Navigate;
        return { NavigationMixin };
    },
    { virtual: true }
);

global.__NAVIGATED__ = [];
const lastNavigation = () =>
    global.__NAVIGATED__[global.__NAVIGATED__.length - 1];

jest.mock(
    'lightning/messageService',
    () => {
        const {
            createTestWireAdapter
        } = require('@salesforce/wire-service-jest-util');
        return {
            MessageContext: createTestWireAdapter(jest.fn()),
            subscribe: jest.fn(() => ({ id: 'sub-1' })),
            unsubscribe: jest.fn(),
            publish: jest.fn()
        };
    },
    { virtual: true }
);

jest.mock(
    '@salesforce/messageChannel/FormsHome__c',
    () => ({ default: 'FormsHome__c' }),
    { virtual: true }
);

jest.mock('@salesforce/user/Id', () => ({ default: '005ME' }), {
    virtual: true
});

const flush = async () => {
    for (let i = 0; i < 6; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        await Promise.resolve();
    }
};

const HOUR = 60 * 60 * 1000;
const ago = (ms) => new Date(Date.now() - ms).toISOString();

const FORMS = [
    {
        id: 'a0F000000000001',
        name: 'Contact us',
        formType: 'Form',
        status: 'Active',
        objectApi: 'Case',
        objectDisplayLabel: 'Case',
        activeVersion: 2,
        hasDraft: true,
        ownerId: '005ME',
        ownerName: 'Me Myself',
        modified: ago(2 * HOUR)
    },
    {
        id: 'a0F000000000002',
        name: 'Customer survey',
        formType: 'Survey',
        status: 'Active',
        activeVersion: 1,
        hasDraft: false,
        ownerId: '005OTHER',
        ownerName: 'Priya Natarajan',
        modified: ago(30 * HOUR)
    },
    {
        id: 'a0F000000000003',
        name: 'Onboarding',
        formType: 'Form',
        status: 'Draft',
        objectApi: 'Account',
        objectDisplayLabel: 'Account',
        activeVersion: null,
        hasDraft: true,
        ownerId: '005ME',
        ownerName: 'Me Myself',
        modified: ago(5 * HOUR)
    },
    {
        id: 'a0F000000000004',
        name: 'Their draft',
        formType: 'Freeform',
        status: 'Draft',
        activeVersion: null,
        hasDraft: true,
        ownerId: '005OTHER',
        ownerName: 'Priya Natarajan',
        modified: ago(1 * HOUR)
    }
];

function mount(props = {}) {
    const el = createElement('c-final-home-forms-list', {
        is: FinalHomeFormsList
    });
    Object.assign(el, props);
    document.body.appendChild(el);
    return el;
}

const names = (el) =>
    [...el.shadowRoot.querySelectorAll('.hf-link')].map((a) => a.textContent);
const tabs = (el) => [...el.shadowRoot.querySelectorAll('[role="tab"]')];

describe('c-final-home-forms-list', () => {
    beforeEach(() => {
        global.__NAVIGATED__.length = 0;
        refreshApex.mockClear();
        subscribe.mockClear();
        unsubscribe.mockClear();
    });

    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.restoreAllMocks();
    });

    it('shows a loading state until the forms arrive', () => {
        const el = mount();
        expect(el.shadowRoot.querySelector('.hf-state-text').textContent).toBe(
            'Loading your forms…'
        );
    });

    it('says it could not load, and Retry asks again', async () => {
        const el = mount();
        listForms.error();
        await flush();
        expect(
            el.shadowRoot.querySelector('[role="alert"]').textContent
        ).toContain('couldn’t load');
        el.shadowRoot.querySelector('[role="alert"] lightning-button').click();
        await flush();
        expect(refreshApex).toHaveBeenCalledTimes(1);
    });

    describe('My drafts (the default tab)', () => {
        it('lists only the forms I own that have a draft, with a count on the tab', async () => {
            const el = mount();
            listForms.emit(FORMS);
            await flush();
            expect(names(el)).toEqual(['Contact us', 'Onboarding']);
            expect(tabs(el)[0].textContent.replace(/\s+/g, ' ').trim()).toBe(
                'My drafts2'
            );
            expect(tabs(el)[0].getAttribute('aria-selected')).toBe('true');
            expect(tabs(el)[1].getAttribute('aria-selected')).toBe('false');
        });

        it('leaves out an archived form even if it still has a draft', async () => {
            const el = mount();
            listForms.emit([{ ...FORMS[0], status: 'Archived' }, FORMS[2]]);
            await flush();
            expect(names(el)).toEqual(['Onboarding']);
        });

        it('has its own calm empty state', async () => {
            const el = mount();
            listForms.emit([FORMS[1], FORMS[3]]);
            await flush();
            expect(
                el.shadowRoot.querySelector('.hf-empty-title').textContent
            ).toBe('No drafts of yours');
        });
    });

    describe('rows', () => {
        it('shows type, status, object, owner and when it was last edited', async () => {
            const el = mount({ firstTab: 'Recently edited' });
            listForms.emit(FORMS);
            await flush();
            const rows = el.shadowRoot.querySelectorAll('.hf-row');
            const cells = (i) =>
                [...rows[i].querySelectorAll('td')].map((c) =>
                    c.textContent.replace(/\s+/g, ' ').trim()
                );

            // Contact us: mine, Live + draft, on Case, edited 2 hours ago
            expect(cells(0)).toEqual([
                'Contact us',
                'Form',
                'Live + draft',
                'Case',
                'You',
                '2h ago'
            ]);
            // Customer survey: someone else's, Live, no object
            expect(cells(1)).toEqual([
                'Customer survey',
                'Survey',
                'Live',
                'None',
                'PNPriya Natarajan',
                'Yesterday'
            ]);
            // the Forms tab's colours: pending changes sand, live green
            expect(rows[0].querySelector('.hf-badge').dataset.state).toBe(
                'draft'
            );
            expect(rows[1].querySelector('.hf-badge').dataset.state).toBe(
                'published'
            );
            expect(rows[2].querySelector('.hf-badge').dataset.state).not.toBe(
                'published'
            );
            expect(rows[0].querySelector('c-final-object-icon').objectApi).toBe(
                'Case'
            );
        });
    });

    describe('Recently edited', () => {
        it('lists everyone’s forms in the order the server sent them (newest edit first)', async () => {
            const el = mount();
            listForms.emit(FORMS);
            await flush();
            tabs(el)[1].click();
            await flush();
            expect(names(el)).toEqual([
                'Contact us',
                'Customer survey',
                'Onboarding',
                'Their draft'
            ]);
            expect(tabs(el)[1].getAttribute('aria-selected')).toBe('true');
        });

        it('opens first when App Builder says so', async () => {
            const el = mount({ firstTab: 'Recently edited' });
            listForms.emit(FORMS);
            await flush();
            expect(el.firstTab).toBe('Recently edited');
            expect(names(el)).toHaveLength(4);
        });

        it('does not yank the user back to the first tab once they have chosen one', async () => {
            const el = mount();
            listForms.emit(FORMS);
            await flush();
            tabs(el)[1].click();
            el.firstTab = 'My drafts';
            await flush();
            expect(tabs(el)[1].getAttribute('aria-selected')).toBe('true');
        });

        it('says "No forms yet" when there are none', async () => {
            const el = mount({ firstTab: 'Recently edited' });
            listForms.emit([]);
            await flush();
            expect(
                el.shadowRoot.querySelector('.hf-empty-title').textContent
            ).toBe('No forms yet');
        });
    });

    it('says how many rows it left out, so a tab count of 78 is not a surprise', async () => {
        const el = mount({ maxRows: 1 });
        listForms.emit(FORMS);
        await flush();
        // two drafts of mine, one row shown
        expect(el.shadowRoot.querySelector('.hf-more').textContent).toBe(
            'Showing 1 of 2. View all forms for the rest.'
        );
        el.maxRows = 8;
        await flush();
        expect(el.shadowRoot.querySelector('.hf-more')).toBeNull();
    });

    it('reads the tab count with its meaning', async () => {
        const el = mount();
        listForms.emit(FORMS);
        await flush();
        expect(tabs(el)[0].getAttribute('aria-label')).toBe('My drafts, 2');
        expect(tabs(el)[1].getAttribute('aria-label')).toBe('Recently edited');
    });

    it('keeps the list on screen when a quiet re-check fails', async () => {
        const el = mount();
        listForms.emit(FORMS);
        await flush();
        listForms.error();
        await flush();
        expect(names(el)).toEqual(['Contact us', 'Onboarding']);
        expect(el.shadowRoot.querySelector('[role="alert"]')).toBeNull();
    });

    it('shows at most maxRows, and keeps maxRows between 1 and 25', async () => {
        const el = mount({ firstTab: 'Recently edited', maxRows: 2 });
        listForms.emit(FORMS);
        await flush();
        expect(names(el)).toHaveLength(2);
        expect(el.maxRows).toBe(2);
        el.maxRows = 0;
        expect(el.maxRows).toBe(1);
        el.maxRows = 500;
        expect(el.maxRows).toBe(25);
        el.maxRows = 'many';
        expect(el.maxRows).toBe(8);
    });

    describe('tabs by keyboard', () => {
        const press = (tab, key) => {
            const event = new KeyboardEvent('keydown', {
                key,
                bubbles: true,
                cancelable: true
            });
            tab.dispatchEvent(event);
            return event;
        };

        it('Right/Left/Home/End move and select, wrapping, with one tab in the tab order', async () => {
            const el = mount();
            listForms.emit(FORMS);
            await flush();
            expect(tabs(el).map((t) => t.getAttribute('tabindex'))).toEqual([
                '0',
                '-1'
            ]);

            const event = press(tabs(el)[0], 'ArrowRight');
            expect(event.defaultPrevented).toBe(true);
            await flush();
            expect(tabs(el)[1].getAttribute('aria-selected')).toBe('true');
            expect(tabs(el).map((t) => t.getAttribute('tabindex'))).toEqual([
                '-1',
                '0'
            ]);

            press(tabs(el)[1], 'ArrowRight'); // wraps
            await flush();
            expect(tabs(el)[0].getAttribute('aria-selected')).toBe('true');
            press(tabs(el)[0], 'ArrowLeft'); // wraps back
            await flush();
            expect(tabs(el)[1].getAttribute('aria-selected')).toBe('true');
            press(tabs(el)[1], 'Home');
            await flush();
            expect(tabs(el)[0].getAttribute('aria-selected')).toBe('true');
            press(tabs(el)[0], 'End');
            await flush();
            expect(tabs(el)[1].getAttribute('aria-selected')).toBe('true');
        });

        it('leaves other keys alone', async () => {
            const el = mount();
            listForms.emit(FORMS);
            await flush();
            const event = press(tabs(el)[0], 'a');
            expect(event.defaultPrevented).toBe(false);
        });

        it('names the panel after the selected tab', async () => {
            const el = mount();
            listForms.emit(FORMS);
            await flush();
            const panel = () =>
                el.shadowRoot.querySelector('[role="tabpanel"]');
            expect(panel().getAttribute('aria-label')).toBe('My drafts');
            tabs(el)[1].click();
            await flush();
            expect(panel().getAttribute('aria-label')).toBe('Recently edited');
        });
    });

    describe('opening and leaving', () => {
        it('a click on the name opens Studio once, not twice', async () => {
            const open = jest.spyOn(window, 'open').mockReturnValue(null);
            const el = mount();
            listForms.emit(FORMS);
            await flush();
            const link = el.shadowRoot.querySelector('.hf-link');
            expect(link.getAttribute('aria-label')).toBe(
                'Open Contact us in Studio, opens in a new tab'
            );
            link.click();
            expect(open).toHaveBeenCalledTimes(1);
            expect(open.mock.calls[0][0]).toContain(
                '/apex/FinalStudio?c__formId=a0F000000000001'
            );
            expect(open.mock.calls[0][1]).toBe('_blank');
        });

        it('a click anywhere else on the row opens Studio too', async () => {
            const open = jest.spyOn(window, 'open').mockReturnValue(null);
            const el = mount();
            listForms.emit(FORMS);
            await flush();
            el.shadowRoot.querySelectorAll('.hf-row')[1].click();
            expect(open).toHaveBeenCalledWith(
                '/apex/FinalStudio?c__formId=a0F000000000003',
                '_blank'
            );
        });

        it('View all forms goes to the Forms tab', async () => {
            const el = mount();
            listForms.emit(FORMS);
            await flush();
            el.shadowRoot.querySelector('.hf-all').click();
            expect(lastNavigation()).toEqual({
                type: 'standard__navItemPage',
                attributes: { apiName: 'Final_Forms' }
            });
        });
    });

    describe('staying fresh', () => {
        it('refreshes when a form was just created from the header', async () => {
            mount();
            listForms.emit(FORMS);
            await flush();
            subscribe.mock.calls[0][2]({ kind: 'formsChanged' });
            expect(refreshApex).toHaveBeenCalledTimes(1);
        });

        it('ignores other messages', async () => {
            mount();
            listForms.emit(FORMS);
            await flush();
            subscribe.mock.calls[0][2]({ kind: 'attention', count: 2 });
            subscribe.mock.calls[0][2]({ kind: 'hello' });
            expect(refreshApex).not.toHaveBeenCalled();
        });

        it('refreshes on return to the tab only if the list is older than 30 seconds', async () => {
            const now = jest.spyOn(Date, 'now');
            now.mockReturnValue(2_000_000);
            mount();
            listForms.emit(FORMS);
            await flush();

            now.mockReturnValue(2_000_000 + 10_000);
            document.dispatchEvent(new Event('visibilitychange'));
            expect(refreshApex).not.toHaveBeenCalled();

            now.mockReturnValue(2_000_000 + 31_000);
            document.dispatchEvent(new Event('visibilitychange'));
            expect(refreshApex).toHaveBeenCalledTimes(1);
        });

        it('stops listening when it is removed', async () => {
            const el = mount();
            listForms.emit(FORMS);
            await flush();
            document.body.removeChild(el);
            expect(unsubscribe).toHaveBeenCalledWith({ id: 'sub-1' });
        });
    });
});
