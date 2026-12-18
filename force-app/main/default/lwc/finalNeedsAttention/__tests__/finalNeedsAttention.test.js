import { createElement } from 'lwc';
import FinalNeedsAttention from 'c/finalNeedsAttention';
import needsAttention from '@salesforce/apex/FinalHomeController.needsAttention';
import { subscribe, unsubscribe, publish } from 'lightning/messageService';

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

jest.mock(
    '@salesforce/apex/FinalHomeController.needsAttention',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const flush = async () => {
    for (let i = 0; i < 6; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        await Promise.resolve();
    }
};

const FIELDS = {
    formId: 'a0F000000000001',
    formName: 'Contact us',
    kind: 'fields',
    severity: 'error',
    reason: 'It uses 2 fields that no longer exist.',
    actionLabel: 'Fix fields',
    go: 'studio',
    count: 2
};
const MAPPING = {
    formId: 'a0F000000000002',
    formName: 'Case intake',
    kind: 'mapping',
    severity: 'warning',
    reason: '3 submissions couldn’t update their Case.',
    actionLabel: 'Review 3',
    go: 'list',
    listObject: 'Form_Submission__c',
    listView: 'Failed_Mapping',
    count: 3
};
const PUBLIC_ITEM = {
    formId: 'a0F000000000003',
    formName: 'Newsletter',
    kind: 'public',
    severity: 'warning',
    reason: 'It’s set to public, but there’s no public form page yet.',
    actionLabel: 'Set up link',
    go: 'settings',
    count: 1
};

function mount(props = {}) {
    const el = createElement('c-final-needs-attention', {
        is: FinalNeedsAttention
    });
    Object.assign(el, props);
    document.body.appendChild(el);
    return el;
}

const rowsOf = (el) => el.shadowRoot.querySelectorAll('.na-row');
const lastAnnounced = () => {
    const calls = publish.mock.calls.filter((c) => c[2].kind === 'attention');
    return calls[calls.length - 1]?.[2];
};

describe('c-final-needs-attention', () => {
    beforeEach(() => {
        global.__NAVIGATED__.length = 0;
        needsAttention.mockReset();
        subscribe.mockClear();
        unsubscribe.mockClear();
        publish.mockClear();
    });

    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.restoreAllMocks();
    });

    it('shows a loading state, and tells the header it does not know yet only after it settles', async () => {
        let answer;
        needsAttention.mockReturnValue(
            new Promise((resolve) => {
                answer = resolve;
            })
        );
        const el = mount();
        expect(el.shadowRoot.querySelector('.na-state-text').textContent).toBe(
            'Checking your live forms…'
        );
        expect(publish).not.toHaveBeenCalled();
        answer({ items: [FIELDS], notes: [] });
        await flush();
        expect(lastAnnounced()).toEqual({ kind: 'attention', count: 1 });
    });

    it('lists each problem with its form, a Live badge, one reason and one button', async () => {
        needsAttention.mockResolvedValue({
            items: [FIELDS, MAPPING],
            notes: []
        });
        const el = mount();
        await flush();
        const rows = rowsOf(el);
        expect(rows).toHaveLength(2);
        expect(rows[0].querySelector('.na-form').textContent).toBe(
            'Contact us'
        );
        expect(rows[0].querySelector('.na-live').textContent).toBe('Live');
        expect(rows[0].querySelector('.na-reason').textContent).toBe(
            'It uses 2 fields that no longer exist.'
        );
        // a screen reader hears the severity as a word, not just an icon
        expect(rows[0].querySelector('.na-sr').textContent).toBe('Problem: ');
        expect(rows[1].querySelector('.na-sr').textContent).toBe('Warning: ');
        const button = rows[0].querySelector('.na-action');
        expect(button.label).toBe('Fix fields');
        // opens a new tab, and says so
        expect(button.getAttribute('aria-label')).toBe(
            'Fix fields: Contact us, opens in a new tab'
        );
        expect(
            rows[1].querySelector('.na-action').getAttribute('aria-label')
        ).toBe('Review 3: Case intake');
        // the count is read with its meaning, not as a bare number
        expect(el.shadowRoot.querySelector('.na-count').textContent).toBe(
            '2 to review'
        );
    });

    it('says "Nothing needs you" when all is well, and tells the header zero', async () => {
        needsAttention.mockResolvedValue({ items: [], notes: [] });
        const el = mount();
        await flush();
        expect(el.shadowRoot.querySelector('.na-empty-title').textContent).toBe(
            'Nothing needs you'
        );
        expect(rowsOf(el)).toHaveLength(0);
        expect(el.shadowRoot.querySelector('.na-count')).toBeNull();
        expect(lastAnnounced()).toEqual({ kind: 'attention', count: 0 });
    });

    it('says it could not load, offers Retry, and lets the header show only the date', async () => {
        needsAttention.mockRejectedValueOnce(new Error('boom'));
        const el = mount();
        await flush();
        expect(
            el.shadowRoot.querySelector('[role="alert"]').textContent
        ).toContain('couldn’t load');
        expect(lastAnnounced()).toEqual({ kind: 'attention', count: null });

        needsAttention.mockResolvedValueOnce({ items: [FIELDS], notes: [] });
        el.shadowRoot.querySelector('.na-retry').click();
        await flush();
        expect(rowsOf(el)).toHaveLength(1);
        expect(lastAnnounced()).toEqual({ kind: 'attention', count: 1 });
    });

    it('shows at most maxRows, says how many are hidden, and still announces the true count', async () => {
        needsAttention.mockResolvedValue({
            items: [FIELDS, MAPPING, PUBLIC_ITEM],
            notes: []
        });
        const el = mount({ maxRows: 2 });
        await flush();
        expect(rowsOf(el)).toHaveLength(2);
        expect(el.shadowRoot.querySelector('.na-more').textContent).toContain(
            'Showing 2 of 3.'
        );
        expect(lastAnnounced()).toEqual({ kind: 'attention', count: 3 });
    });

    it('"Show all" reveals every row, and "Show fewer" puts the limit back', async () => {
        needsAttention.mockResolvedValue({
            items: [FIELDS, MAPPING, PUBLIC_ITEM],
            notes: []
        });
        const el = mount({ maxRows: 1 });
        await flush();
        const toggle = () => el.shadowRoot.querySelector('.na-toggle');
        expect(rowsOf(el)).toHaveLength(1);
        expect(toggle().label).toBe('Show all 3');
        toggle().click();
        await flush();
        expect(rowsOf(el)).toHaveLength(3);
        expect(toggle().label).toBe('Show fewer');
        expect(
            el.shadowRoot.querySelector('.na-more').textContent
        ).not.toContain('Showing');
        toggle().click();
        await flush();
        expect(rowsOf(el)).toHaveLength(1);
    });

    it('offers no toggle when everything already fits', async () => {
        needsAttention.mockResolvedValue({ items: [FIELDS], notes: [] });
        const el = mount();
        await flush();
        expect(el.shadowRoot.querySelector('.na-toggle')).toBeNull();
    });

    it('keeps maxRows sensible: junk falls back to 5, and it stays between 1 and 20', () => {
        needsAttention.mockResolvedValue({ items: [], notes: [] });
        const el = mount();
        expect(el.maxRows).toBe(5);
        el.maxRows = 0;
        expect(el.maxRows).toBe(1);
        el.maxRows = 99;
        expect(el.maxRows).toBe(20);
        el.maxRows = 'seven';
        expect(el.maxRows).toBe(5);
        el.maxRows = '7';
        expect(el.maxRows).toBe(7);
    });

    it('repeats the server’s notes, such as a check that stopped early', async () => {
        needsAttention.mockResolvedValue({
            items: [],
            notes: ['Couldn’t check for deleted fields.']
        });
        const el = mount();
        await flush();
        const lines = [...el.shadowRoot.querySelectorAll('.na-foot-line')].map(
            (p) => p.textContent.replace(/\s+/g, ' ').trim()
        );
        expect(lines[0]).toBe('Couldn’t check for deleted fields.');
        expect(lines[1]).toContain('Only live forms land here');
    });

    describe('row buttons', () => {
        async function loaded() {
            needsAttention.mockResolvedValue({
                items: [FIELDS, MAPPING, PUBLIC_ITEM],
                notes: []
            });
            const el = mount();
            await flush();
            return [...el.shadowRoot.querySelectorAll('.na-action')];
        }

        it('Fix fields opens that form in Studio, in a new tab', async () => {
            const open = jest.spyOn(window, 'open').mockReturnValue(null);
            const buttons = await loaded();
            buttons[0].click();
            expect(open).toHaveBeenCalledWith(
                '/apex/FinalStudio?c__formId=a0F000000000001',
                '_blank'
            );
        });

        it('Review N opens the Failed mapping list view on the right object', async () => {
            const buttons = await loaded();
            buttons[1].click();
            expect(lastNavigation()).toEqual({
                type: 'standard__objectPage',
                attributes: {
                    objectApiName: 'Form_Submission__c',
                    actionName: 'list'
                },
                state: { filterName: 'Failed_Mapping' }
            });
        });

        it('Set up link goes to the Settings tab', async () => {
            const buttons = await loaded();
            buttons[2].click();
            expect(lastNavigation()).toEqual({
                type: 'standard__navItemPage',
                attributes: { apiName: 'Final_Settings' }
            });
        });
    });

    describe('talking to the rest of the page', () => {
        const hear = (message) => subscribe.mock.calls[0][2](message);

        it('answers a "hello" from a header that loaded later, with its count', async () => {
            needsAttention.mockResolvedValue({ items: [FIELDS], notes: [] });
            mount();
            await flush();
            publish.mockClear();
            hear({ kind: 'hello' });
            expect(lastAnnounced()).toEqual({ kind: 'attention', count: 1 });
        });

        it('stays quiet about "hello" until it has an answer of its own', async () => {
            needsAttention.mockReturnValue(new Promise(() => {}));
            mount();
            await flush();
            hear({ kind: 'hello' });
            expect(publish).not.toHaveBeenCalled();
        });

        it('checks again, without blanking the card, when a form was just created', async () => {
            needsAttention.mockResolvedValueOnce({
                items: [FIELDS],
                notes: []
            });
            const el = mount();
            await flush();
            needsAttention.mockResolvedValueOnce({
                items: [FIELDS, MAPPING],
                notes: []
            });
            hear({ kind: 'formsChanged' });
            // the old rows stay on screen while the refresh runs
            expect(el.shadowRoot.querySelector('.na-state')).toBeNull();
            await flush();
            expect(rowsOf(el)).toHaveLength(2);
            expect(lastAnnounced()).toEqual({ kind: 'attention', count: 2 });
        });

        it('keeps the last answer when a quiet refresh fails', async () => {
            needsAttention.mockResolvedValueOnce({
                items: [FIELDS],
                notes: []
            });
            const el = mount();
            await flush();
            needsAttention.mockRejectedValueOnce(new Error('offline'));
            hear({ kind: 'formsChanged' });
            await flush();
            expect(rowsOf(el)).toHaveLength(1);
            expect(el.shadowRoot.querySelector('[role="alert"]')).toBeNull();
        });

        it('refreshes on return to the tab only if the answer is older than 30 seconds', async () => {
            const now = jest.spyOn(Date, 'now');
            now.mockReturnValue(1_000_000);
            needsAttention.mockResolvedValue({ items: [FIELDS], notes: [] });
            mount();
            await flush();
            needsAttention.mockClear();

            now.mockReturnValue(1_000_000 + 10_000);
            document.dispatchEvent(new Event('visibilitychange'));
            await flush();
            expect(needsAttention).not.toHaveBeenCalled();

            now.mockReturnValue(1_000_000 + 31_000);
            document.dispatchEvent(new Event('visibilitychange'));
            await flush();
            expect(needsAttention).toHaveBeenCalledTimes(1);
        });

        it('stops listening when it is removed', async () => {
            needsAttention.mockResolvedValue({ items: [], notes: [] });
            const el = mount();
            await flush();
            document.body.removeChild(el);
            expect(unsubscribe).toHaveBeenCalledWith({ id: 'sub-1' });
        });

        it('ignores an answer that arrives after it was removed', async () => {
            let answer;
            needsAttention.mockReturnValue(
                new Promise((resolve) => {
                    answer = resolve;
                })
            );
            const el = mount();
            document.body.removeChild(el);
            answer({ items: [FIELDS], notes: [] });
            await flush();
            expect(publish).not.toHaveBeenCalled();
        });
    });
});
