import { createElement } from 'lwc';
import FinalAddressSearch from 'c/finalAddressSearch';
import status from '@salesforce/apex/FinalAddressController.status';
import suggest from '@salesforce/apex/FinalAddressController.suggest';
import details from '@salesforce/apex/FinalAddressController.details';
import guestStatus from '@salesforce/apex/FinalGuestController.addressStatus';
import guestSuggest from '@salesforce/apex/FinalGuestController.addressSuggest';
import guestDetails from '@salesforce/apex/FinalGuestController.addressDetails';

jest.mock(
    '@salesforce/apex/FinalAddressController.status',
    () => {
        const {
            createApexTestWireAdapter
        } = require('@salesforce/sfdx-lwc-jest');
        return { default: createApexTestWireAdapter(jest.fn()) };
    },
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalAddressController.suggest',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalAddressController.details',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

jest.mock(
    '@salesforce/apex/FinalGuestController.addressStatus',
    () => {
        const {
            createApexTestWireAdapter
        } = require('@salesforce/sfdx-lwc-jest');
        return { default: createApexTestWireAdapter(jest.fn()) };
    },
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalGuestController.addressSuggest',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalGuestController.addressDetails',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const ROWS = [
    {
        id: 'p1',
        title: '1 Market St',
        subtitle: 'San Francisco, CA',
        isGroup: false
    },
    {
        id: 'p2',
        title: '10 Market St',
        subtitle: 'San Francisco, CA',
        isGroup: false
    },
    {
        id: 'g1',
        title: 'Market St (12 addresses)',
        subtitle: 'Reno, NV',
        isGroup: true
    }
];

const RESULT = {
    street: '1 Market St',
    city: 'San Francisco',
    province: 'California',
    provinceCode: 'CA',
    postalCode: '94105',
    country: 'United States',
    countryCode: 'US',
    latitude: 37.79,
    longitude: -122.39
};

const CONFIGURED = {
    configured: true,
    provider: 'Google',
    providerLabel: 'Google',
    attribution: 'Results by Google'
};

/* Fake timers drive the debounce, so drain microtasks instead of timers. */
const flush = () =>
    Promise.resolve()
        .then(() => Promise.resolve())
        .then(() => Promise.resolve())
        .then(() => Promise.resolve())
        .then(() => Promise.resolve());

function mount(props = {}) {
    const el = createElement('c-final-address-search', {
        is: FinalAddressSearch
    });
    el.formId = 'a0F1';
    el.elementId = 'el_addr';
    Object.assign(el, props);
    document.body.appendChild(el);
    return el;
}

const input = (el) => el.shadowRoot.querySelector('.fas-input');
const options = (el) => [...el.shadowRoot.querySelectorAll('.fas-opt')];

async function ready(props) {
    const el = mount(props);
    status.emit(CONFIGURED);
    await flush();
    return el;
}

async function type(el, value) {
    const i = input(el);
    i.value = value;
    i.dispatchEvent(new CustomEvent('input'));
    jest.runOnlyPendingTimers();
    await flush();
    await flush();
}

function key(el, k) {
    input(el).dispatchEvent(
        new KeyboardEvent('keydown', { key: k, bubbles: true })
    );
}

describe('c-final-address-search', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        suggest.mockReset();
        details.mockReset();
        guestSuggest.mockReset();
        guestDetails.mockReset();
        guestSuggest.mockResolvedValue(ROWS);
        guestDetails.mockResolvedValue(RESULT);
        suggest.mockResolvedValue(ROWS);
        details.mockResolvedValue(RESULT);
    });

    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.useRealTimers();
    });

    it.each([false, true])(
        'keeps arrow navigation inside the list when contentSized is %s',
        async (contentSized) => {
            const el = await ready({ contentSized });
            await type(el, 'Mar');
            const list = el.shadowRoot.querySelector('[role="listbox"]');
            expect(
                el.shadowRoot
                    .querySelector('.fas-combobox')
                    .classList.contains('inline-results')
            ).toBe(contentSized);
            list.getBoundingClientRect = () => ({ top: 10, bottom: 110 });
            const last = options(el).at(-1);
            last.getBoundingClientRect = () => ({ top: 100, bottom: 135 });
            last.scrollIntoView = jest.fn();
            key(el, 'End');
            await flush();
            expect(list.scrollTop).toBe(contentSized ? 25 : 0);
            expect(last.scrollIntoView).toHaveBeenCalledTimes(
                contentSized ? 0 : 1
            );
            expect(input(el).getAttribute('aria-activedescendant')).toBe(
                last.id
            );
            const first = options(el)[0];
            first.getBoundingClientRect = () => ({ top: -15, bottom: 20 });
            key(el, 'Home');
            await flush();
            expect(list.scrollTop).toBe(0);
            key(el, 'Escape');
            await flush();
            expect(el.shadowRoot.querySelector('[role="listbox"]')).toBeNull();
        }
    );
    describe('status gating', () => {
        it('renders nothing until the status arrives', async () => {
            const el = mount();
            await flush();
            expect(input(el)).toBeNull();
            expect(el.shadowRoot.querySelector('.fas-note')).toBeNull();
        });

        it('renders nothing when no provider is set up', async () => {
            const el = mount();
            status.emit({ configured: false });
            await flush();
            expect(input(el)).toBeNull();
            expect(el.shadowRoot.querySelector('.fas-note')).toBeNull();
        });

        it('renders the box once configured, with a placeholder and a name', async () => {
            const el = await ready({ label: 'Find your address' });
            expect(input(el)).not.toBeNull();
            expect(input(el).getAttribute('placeholder')).toBe(
                'Search for an address'
            );
            expect(input(el).getAttribute('aria-label')).toBe(
                'Find your address'
            );
            expect(input(el).getAttribute('role')).toBe('combobox');
        });

        it('says to type the address when the status call fails', async () => {
            const el = mount();
            status.error({ message: 'nope' });
            await flush();
            expect(input(el)).toBeNull();
            expect(el.shadowRoot.querySelector('.fas-note').textContent).toBe(
                "Address search isn't available right now. Type the address below."
            );
        });
    });

    describe('hint and status words', () => {
        const statusOf = (el) =>
            el.shadowRoot.querySelector('.fas-status').textContent.trim();

        it('shows a weak hint under the box, tied to the input', async () => {
            const el = await ready();
            const hint = el.shadowRoot.querySelector('.fas-hint');
            expect(hint.textContent.trim()).toBe(
                'Pick an address, or fill it in below.'
            );
            const describedBy = input(el).getAttribute('aria-describedby');
            expect(describedBy.split(' ')).toContain(hint.id);
        });

        it('shows no hint when the box does not render', async () => {
            const el = mount();
            status.emit({ configured: false });
            await flush();
            expect(el.shadowRoot.querySelector('.fas-hint')).toBeNull();
        });

        it('says Searching while a request is in flight', async () => {
            let release;
            suggest.mockImplementationOnce(
                () =>
                    new Promise((resolve) => {
                        release = resolve;
                    })
            );
            const el = await ready();
            await type(el, '1 Market');
            expect(statusOf(el)).toBe('Searching…');
            release(ROWS);
            await flush();
            await flush();
            expect(statusOf(el)).not.toBe('Searching…');
        });

        it('reads "Address filled in" after a pick until the person types again', async () => {
            const el = await ready();
            await type(el, '1 Market');
            options(el)[0].dispatchEvent(new CustomEvent('mousedown'));
            await flush();
            await flush();
            expect(statusOf(el)).toBe(
                'Address filled in. Check the fields below.'
            );
            input(el).value = 'a';
            input(el).dispatchEvent(new CustomEvent('input'));
            await flush();
            expect(statusOf(el)).not.toContain('Address filled in');
        });
    });

    describe('group options', () => {
        it('shows a decorative chevron and hidden "shows more" text on groups only', async () => {
            const el = await ready();
            await type(el, 'market');
            const [plain, , group] = options(el);
            expect(plain.querySelector('.fas-opt-chevron')).toBeNull();
            expect(plain.textContent).not.toContain('shows more addresses');
            const chev = group.querySelector('.fas-opt-chevron');
            expect(chev.iconName).toBe('utility:chevronright');
            expect(chev.size).toBe('x-small');
            expect(chev.getAttribute('aria-hidden')).toBe('true');
            const hidden = [...group.querySelectorAll('.fas-vh')].map(
                (n) => n.textContent
            );
            expect(hidden).toContain(', shows more addresses');
        });

        it('separates title and subtitle with hidden text', async () => {
            const el = await ready();
            await type(el, 'market');
            const first = options(el)[0];
            expect(first.querySelector('.fas-vh').textContent).toBe(', ');
            expect(first.textContent.replace(/\s+/g, ' ').trim()).toBe(
                '1 Market St, San Francisco, CA'
            );
        });
    });

    describe('searching', () => {
        it('waits 300 ms and 3 characters before asking the server', async () => {
            const el = await ready();
            const i = input(el);
            i.value = 'ab';
            i.dispatchEvent(new CustomEvent('input'));
            jest.advanceTimersByTime(1000);
            await flush();
            expect(suggest).not.toHaveBeenCalled();

            i.value = 'abc';
            i.dispatchEvent(new CustomEvent('input'));
            jest.advanceTimersByTime(299);
            await flush();
            expect(suggest).not.toHaveBeenCalled();
            jest.advanceTimersByTime(1);
            await flush();
            expect(suggest).toHaveBeenCalledTimes(1);
        });

        it('sends the form, question, text, a session token and no container', async () => {
            const el = await ready();
            await type(el, '1 Market');
            const args = suggest.mock.calls[0][0];
            expect(args).toMatchObject({
                formId: 'a0F1',
                elementId: 'el_addr',
                text: '1 Market',
                container: null
            });
            expect(args.sessionToken).toMatch(
                /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
            );
        });

        it('keeps one session token across searches and starts a new one after a pick', async () => {
            const el = await ready();
            input(el).dispatchEvent(new CustomEvent('focus'));
            await type(el, 'abc');
            await type(el, 'abcd');
            const first = suggest.mock.calls[0][0].sessionToken;
            expect(suggest.mock.calls[1][0].sessionToken).toBe(first);

            key(el, 'ArrowDown');
            key(el, 'Enter');
            await flush();
            expect(details.mock.calls[0][0].sessionToken).toBe(first);

            await type(el, 'xyz');
            const next =
                suggest.mock.calls[suggest.mock.calls.length - 1][0]
                    .sessionToken;
            expect(next).not.toBe(first);
        });

        it('shows the options and the provider credit', async () => {
            const el = await ready();
            await type(el, '1 Market');
            expect(options(el).map((o) => o.textContent.trim())).toEqual([
                expect.stringContaining('1 Market St'),
                expect.stringContaining('10 Market St'),
                expect.stringContaining('Market St (12 addresses)')
            ]);
            expect(
                el.shadowRoot.querySelector('.fas-opt-sub').textContent
            ).toBe('San Francisco, CA');
            expect(
                el.shadowRoot
                    .querySelector('.fas-attribution')
                    .textContent.trim()
            ).toBe('Results by Google');
            expect(input(el).getAttribute('aria-expanded')).toBe('true');
        });

        it('shows at most five options', async () => {
            suggest.mockResolvedValue(
                Array.from({ length: 8 }, (_, i) => ({
                    id: `p${i}`,
                    title: `Street ${i}`,
                    isGroup: false
                }))
            );
            const el = await ready();
            await type(el, 'street');
            expect(options(el)).toHaveLength(5);
        });

        it('says so when nothing matches', async () => {
            suggest.mockResolvedValue([]);
            const el = await ready();
            await type(el, 'zzzz');
            expect(options(el)).toHaveLength(0);
            expect(el.shadowRoot.querySelector('.fas-empty').textContent).toBe(
                'No matching addresses'
            );
        });

        it('ignores a stale answer when a newer search is under way', async () => {
            let release;
            suggest
                .mockImplementationOnce(
                    () =>
                        new Promise((resolve) => {
                            release = resolve;
                        })
                )
                .mockResolvedValueOnce([
                    { id: 'new', title: 'Newer result', isGroup: false }
                ]);
            const el = await ready();
            await type(el, 'old');
            await type(el, 'older');
            release([{ id: 'old', title: 'Stale result', isGroup: false }]);
            await flush();
            await flush();
            const titles = options(el).map((o) => o.textContent);
            expect(titles).toHaveLength(1);
            expect(titles[0]).toContain('Newer result');
        });
    });

    describe('keyboard', () => {
        it('arrows move a wrapping active option and name it for assistive tech', async () => {
            const el = await ready();
            await type(el, '1 Market');
            key(el, 'ArrowDown');
            await flush();
            expect(options(el)[0].getAttribute('aria-selected')).toBe('true');
            key(el, 'ArrowUp');
            await flush();
            expect(options(el)[2].getAttribute('aria-selected')).toBe('true');
            expect(input(el).getAttribute('aria-activedescendant')).toBe(
                options(el)[2].id
            );
            key(el, 'ArrowDown');
            await flush();
            expect(options(el)[0].getAttribute('aria-selected')).toBe('true');
        });

        it('Escape closes the list', async () => {
            const el = await ready();
            await type(el, '1 Market');
            key(el, 'Escape');
            await flush();
            expect(options(el)).toHaveLength(0);
            expect(input(el).getAttribute('aria-expanded')).toBe('false');
        });

        it('Enter on the active option picks it; with none active it is left alone', async () => {
            const el = await ready();
            await type(el, '1 Market');
            const plain = new KeyboardEvent('keydown', {
                key: 'Enter',
                bubbles: true,
                cancelable: true
            });
            input(el).dispatchEvent(plain);
            expect(plain.defaultPrevented).toBe(false);
            expect(details).not.toHaveBeenCalled();

            key(el, 'ArrowDown');
            await flush();
            key(el, 'Enter');
            await flush();
            expect(details).toHaveBeenCalledTimes(1);
            expect(details.mock.calls[0][0]).toMatchObject({
                formId: 'a0F1',
                elementId: 'el_addr',
                placeId: 'p1'
            });
        });
    });

    describe('picking', () => {
        it('fetches the details and dispatches addresspick with the result', async () => {
            const el = await ready();
            const picked = jest.fn();
            el.addEventListener('addresspick', picked);
            await type(el, '1 Market');
            options(el)[0].dispatchEvent(new CustomEvent('mousedown'));
            await flush();
            expect(picked).toHaveBeenCalledTimes(1);
            expect(picked.mock.calls[0][0].detail).toEqual(RESULT);
        });

        it('clears and closes the box after a pick', async () => {
            const el = await ready();
            await type(el, '1 Market');
            options(el)[0].dispatchEvent(new CustomEvent('mousedown'));
            await flush();
            await flush();
            expect(input(el).value).toBe('');
            expect(options(el)).toHaveLength(0);
            expect(input(el).getAttribute('aria-expanded')).toBe('false');
        });

        it('opens a group instead of filling anything', async () => {
            suggest.mockResolvedValueOnce(ROWS).mockResolvedValueOnce([
                { id: 'c1', title: '12 Market St Apt 1', isGroup: false },
                { id: 'c2', title: '12 Market St Apt 2', isGroup: false }
            ]);
            const el = await ready();
            const picked = jest.fn();
            el.addEventListener('addresspick', picked);
            await type(el, 'market');
            options(el)[2].dispatchEvent(new CustomEvent('mousedown'));
            await flush();
            await flush();
            expect(details).not.toHaveBeenCalled();
            expect(picked).not.toHaveBeenCalled();
            expect(suggest).toHaveBeenCalledTimes(2);
            expect(suggest.mock.calls[1][0]).toMatchObject({
                text: 'market',
                container: 'g1'
            });
            expect(options(el).map((o) => o.textContent)).toEqual([
                expect.stringContaining('Apt 1'),
                expect.stringContaining('Apt 2')
            ]);

            options(el)[1].dispatchEvent(new CustomEvent('mousedown'));
            await flush();
            expect(details.mock.calls[0][0].placeId).toBe('c2');
            expect(picked).toHaveBeenCalledTimes(1);
        });
    });

    describe('failure', () => {
        it('fires searchdown, with what was typed, before the note replaces the box', async () => {
            suggest.mockRejectedValue(new Error('down'));
            const el = await ready();
            const seen = [];
            el.addEventListener('searchdown', (e) =>
                seen.push({
                    term: e.detail.term,
                    bubbles: e.bubbles,
                    composed: e.composed,
                    boxStillThere: input(el) !== null
                })
            );
            await type(el, '1 Market');
            await flush();
            expect(seen).toEqual([
                {
                    term: '1 Market',
                    bubbles: false,
                    composed: false,
                    boxStillThere: true
                }
            ]);
            expect(
                el.shadowRoot.querySelector('.fas-note').getAttribute('role')
            ).toBe('status');
        });
        it('a failed search hides the box and leaves one quiet line', async () => {
            suggest.mockRejectedValue({
                body: { message: 'FINAL_ADDR:DOWN' }
            });
            const el = await ready();
            await type(el, '1 Market');
            await flush();
            expect(input(el)).toBeNull();
            expect(el.shadowRoot.querySelector('.fas-note').textContent).toBe(
                "Address search isn't available right now. Type the address below."
            );
        });

        it('a failed details call does the same, and emits nothing', async () => {
            details.mockRejectedValue(new Error('boom'));
            const el = await ready();
            const picked = jest.fn();
            el.addEventListener('addresspick', picked);
            await type(el, '1 Market');
            options(el)[0].dispatchEvent(new CustomEvent('mousedown'));
            await flush();
            await flush();
            expect(picked).not.toHaveBeenCalled();
            expect(input(el)).toBeNull();
            expect(el.shadowRoot.querySelector('.fas-note')).not.toBeNull();
        });
    });

    describe('guest (public site)', () => {
        const TICKET = 'tk.sig';

        async function guestReady(props = {}) {
            const el = mount({ guest: true, ticket: TICKET, ...props });
            guestStatus.emit(CONFIGURED);
            await flush();
            return el;
        }

        it('takes its status from the guest controller, not the signed-in one', async () => {
            const el = mount({ guest: true, ticket: TICKET });
            // the signed-in status is ignored for a guest
            status.emit(CONFIGURED);
            await flush();
            expect(input(el)).toBeNull();
            guestStatus.emit(CONFIGURED);
            await flush();
            expect(input(el)).not.toBeNull();
        });

        it('a signed-in box ignores the guest status', async () => {
            const el = mount();
            guestStatus.emit(CONFIGURED);
            await flush();
            expect(input(el)).toBeNull();
        });

        it('asks the guest controller for status with the form', async () => {
            mount({ guest: true, ticket: TICKET });
            await flush();
            expect(guestStatus.getLastConfig()).toEqual({ formId: 'a0F1' });
        });

        it('says to type the address when the guest status call fails', async () => {
            const el = mount({ guest: true, ticket: TICKET });
            guestStatus.error({ message: 'nope' });
            await flush();
            expect(input(el)).toBeNull();
            expect(el.shadowRoot.querySelector('.fas-note')).not.toBeNull();
        });

        it('suggest goes to the guest controller with the ticket', async () => {
            const el = await guestReady();
            await type(el, '1 Market');
            expect(suggest).not.toHaveBeenCalled();
            expect(guestSuggest).toHaveBeenCalledTimes(1);
            const args = guestSuggest.mock.calls[0][0];
            expect(args).toEqual({
                formId: 'a0F1',
                elementId: 'el_addr',
                text: '1 Market',
                sessionToken: expect.any(String),
                container: null,
                ticket: TICKET
            });
            expect(options(el)).toHaveLength(3);
        });

        it('details goes to the guest controller with the ticket and fills', async () => {
            const el = await guestReady();
            const picked = jest.fn();
            el.addEventListener('addresspick', picked);
            await type(el, '1 Market');
            options(el)[0].dispatchEvent(new CustomEvent('mousedown'));
            await flush();
            await flush();
            expect(details).not.toHaveBeenCalled();
            expect(guestDetails).toHaveBeenCalledTimes(1);
            expect(guestDetails.mock.calls[0][0]).toEqual({
                formId: 'a0F1',
                elementId: 'el_addr',
                placeId: 'p1',
                sessionToken: expect.any(String),
                ticket: TICKET
            });
            expect(picked).toHaveBeenCalledTimes(1);
            expect(picked.mock.calls[0][0].detail).toEqual(RESULT);
        });

        it('uses the refreshed ticket on the next search', async () => {
            const el = await guestReady();
            await type(el, '1 Market');
            el.ticket = 'fresh.sig';
            await flush();
            await type(el, '1 Market S');
            expect(guestSuggest.mock.calls[1][0].ticket).toBe('fresh.sig');
        });

        it.each(['FINAL_ADDR:LIMIT', 'FINAL_BOT:EXPIRED', 'FINAL_BOT:INVALID'])(
            '%s on suggest shows the note and fires searchdown',
            async (message) => {
                guestSuggest.mockRejectedValue({ body: { message } });
                const el = await guestReady();
                const down = jest.fn();
                el.addEventListener('searchdown', down);
                await type(el, '1 Market');
                await flush();
                expect(down).toHaveBeenCalledTimes(1);
                expect(down.mock.calls[0][0].detail.term).toBe('1 Market');
                expect(input(el)).toBeNull();
                expect(
                    el.shadowRoot.querySelector('.fas-note').textContent
                ).toBe(
                    "Address search isn't available right now. Type the address below."
                );
            }
        );

        it('LIMIT on details shows the note and emits nothing', async () => {
            guestDetails.mockRejectedValue({
                body: { message: 'FINAL_ADDR:LIMIT' }
            });
            const el = await guestReady();
            const picked = jest.fn();
            el.addEventListener('addresspick', picked);
            await type(el, '1 Market');
            options(el)[0].dispatchEvent(new CustomEvent('mousedown'));
            await flush();
            await flush();
            expect(picked).not.toHaveBeenCalled();
            expect(input(el)).toBeNull();
            expect(el.shadowRoot.querySelector('.fas-note')).not.toBeNull();
        });
    });
});
