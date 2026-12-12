import { createElement } from 'lwc';
import FinalFormFinder from 'c/finalFormFinder';
import findForms from '@salesforce/apex/FinalHomeController.findForms';

jest.mock(
    '@salesforce/apex/FinalHomeController.findForms',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const flush = async () => {
    for (let i = 0; i < 5; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        await Promise.resolve();
    }
};

const FORMS = [
    {
        id: 'a0F000000000001',
        name: 'Contact us',
        formType: 'Form',
        status: 'Active',
        activeVersion: 2,
        hasDraft: true
    },
    {
        id: 'a0F000000000002',
        name: 'Customer survey',
        formType: 'Survey',
        status: 'Active',
        activeVersion: 1,
        hasDraft: false
    },
    {
        id: 'a0F000000000003',
        name: 'Contact sync',
        formType: 'Freeform',
        status: 'Draft',
        activeVersion: null,
        hasDraft: true
    }
];

function mount() {
    const el = createElement('c-final-form-finder', { is: FinalFormFinder });
    document.body.appendChild(el);
    return el;
}

function type(el, text) {
    const input = el.shadowRoot.querySelector('.ff-input');
    input.value = text;
    input.dispatchEvent(new Event('input'));
    return input;
}

function press(input, key) {
    const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        composed: true,
        cancelable: true
    });
    input.dispatchEvent(event);
    return event;
}

/** Types, waits out the debounce and the server answer. */
async function search(el, text, answer = FORMS) {
    findForms.mockResolvedValueOnce(answer);
    const input = type(el, text);
    jest.advanceTimersByTime(250);
    await flush();
    return input;
}

describe('c-final-form-finder', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        findForms.mockReset();
    });

    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.useRealTimers();
    });

    it('is a combobox that starts closed', () => {
        const el = mount();
        const input = el.shadowRoot.querySelector('.ff-input');
        expect(input.getAttribute('role')).toBe('combobox');
        expect(input.getAttribute('aria-expanded')).toBe('false');
        expect(input.getAttribute('aria-label')).toBe('Find a form');
        expect(el.shadowRoot.querySelector('.ff-pop')).toBeNull();
    });

    it('asks for two letters before it calls the server', async () => {
        const el = mount();
        type(el, 'c');
        await flush();
        jest.advanceTimersByTime(1000);
        expect(findForms).not.toHaveBeenCalled();
        expect(el.shadowRoot.querySelector('.ff-note').textContent).toBe(
            'Type 2 or more letters'
        );
        expect(
            el.shadowRoot
                .querySelector('.ff-input')
                .getAttribute('aria-expanded')
        ).toBe('true');
    });

    it('waits for the typist to pause, then makes one call with the latest word', async () => {
        const el = mount();
        findForms.mockResolvedValue(FORMS);
        type(el, 'co');
        jest.advanceTimersByTime(100);
        type(el, 'con');
        jest.advanceTimersByTime(100);
        type(el, 'cont');
        jest.advanceTimersByTime(249);
        expect(findForms).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1);
        await flush();
        expect(findForms).toHaveBeenCalledTimes(1);
        expect(findForms).toHaveBeenCalledWith({ term: 'cont' });
    });

    it('lists what it found with the type and status of each form', async () => {
        const el = mount();
        await search(el, 'con');
        const options = el.shadowRoot.querySelectorAll('[role="option"]');
        expect(options).toHaveLength(3);
        expect(options[0].querySelector('.ff-opt-name').textContent).toBe(
            'Contact us'
        );
        expect(options[0].querySelector('.ff-opt-meta').textContent).toBe(
            'Form · Live + draft'
        );
        expect(options[1].querySelector('.ff-opt-meta').textContent).toBe(
            'Survey · Live'
        );
        expect(options[2].querySelector('.ff-opt-meta').textContent).toBe(
            'Freeform · Draft'
        );
        expect(el.shadowRoot.querySelector('[role="listbox"]')).not.toBeNull();
        expect(el.shadowRoot.querySelector('[role="status"]').textContent).toBe(
            '3 matching forms'
        );
    });

    it('says so when nothing matches', async () => {
        const el = mount();
        await search(el, 'zzz', []);
        expect(el.shadowRoot.querySelector('.ff-note').textContent).toBe(
            'No form name contains “zzz”'
        );
        expect(el.shadowRoot.querySelector('[role="status"]').textContent).toBe(
            'No matching forms'
        );
    });

    it('says so, in the error colour, when the search fails', async () => {
        const el = mount();
        findForms.mockRejectedValueOnce(new Error('boom'));
        type(el, 'con');
        jest.advanceTimersByTime(250);
        await flush();
        const note = el.shadowRoot.querySelector('.ff-note');
        expect(note.textContent).toBe('The search didn’t work. Try again.');
        expect(note.classList.contains('ff-note-error')).toBe(true);
    });

    it('moves with Down and Up, wraps at both ends, and announces the active option', async () => {
        const el = mount();
        const input = await search(el, 'con');
        const optionIds = () =>
            [...el.shadowRoot.querySelectorAll('[role="option"]')].map(
                (o) => o.id
            );

        // the best match is already highlighted when the results arrive
        expect(input.getAttribute('aria-activedescendant')).toBe(
            optionIds()[0]
        );
        expect(
            el.shadowRoot
                .querySelectorAll('[role="option"]')[0]
                .getAttribute('aria-selected')
        ).toBe('true');

        press(input, 'ArrowDown');
        await flush();
        expect(input.getAttribute('aria-activedescendant')).toBe(
            optionIds()[1]
        );

        press(input, 'ArrowUp');
        press(input, 'ArrowUp'); // wraps to the last
        await flush();
        expect(input.getAttribute('aria-activedescendant')).toBe(
            optionIds()[2]
        );

        press(input, 'ArrowDown'); // wraps to the first
        await flush();
        expect(input.getAttribute('aria-activedescendant')).toBe(
            optionIds()[0]
        );

        press(input, 'End');
        await flush();
        expect(input.getAttribute('aria-activedescendant')).toBe(
            optionIds()[2]
        );
        press(input, 'Home');
        await flush();
        expect(input.getAttribute('aria-activedescendant')).toBe(
            optionIds()[0]
        );
    });

    it('Enter picks the active form, clears the box and closes the list', async () => {
        const el = mount();
        const picked = jest.fn();
        el.addEventListener('pick', picked);
        const input = await search(el, 'con');
        press(input, 'ArrowDown');
        await flush();
        const event = press(input, 'Enter');
        await flush();
        expect(event.defaultPrevented).toBe(true);
        expect(picked).toHaveBeenCalledTimes(1);
        expect(picked.mock.calls[0][0].detail).toEqual({
            id: 'a0F000000000002',
            name: 'Customer survey'
        });
        expect(input.value).toBe('');
        expect(input.getAttribute('aria-expanded')).toBe('false');
        expect(input.hasAttribute('aria-activedescendant')).toBe(false);
    });

    it('Enter straight after the results arrive picks the best match', async () => {
        const el = mount();
        const picked = jest.fn();
        el.addEventListener('pick', picked);
        const input = await search(el, 'con');
        press(input, 'Enter');
        expect(picked.mock.calls[0][0].detail.id).toBe('a0F000000000001');
    });

    it('Enter before the answer is back does nothing (there is nothing to pick yet)', async () => {
        const el = mount();
        const picked = jest.fn();
        el.addEventListener('pick', picked);
        findForms.mockResolvedValue(FORMS);
        const input = type(el, 'con');
        const event = press(input, 'Enter');
        expect(event.defaultPrevented).toBe(false);
        expect(picked).not.toHaveBeenCalled();
    });

    it('no highlighted option when nothing matched, so Enter does nothing', async () => {
        const el = mount();
        const picked = jest.fn();
        el.addEventListener('pick', picked);
        const input = await search(el, 'zzz', []);
        press(input, 'Enter');
        expect(picked).not.toHaveBeenCalled();
        expect(input.hasAttribute('aria-activedescendant')).toBe(false);
    });

    it('a mouse press on an option picks it (before the box loses focus)', async () => {
        const el = mount();
        const picked = jest.fn();
        el.addEventListener('pick', picked);
        await search(el, 'con');
        const option = el.shadowRoot.querySelectorAll('[role="option"]')[2];
        const down = new MouseEvent('mousedown', {
            bubbles: true,
            cancelable: true
        });
        option.dispatchEvent(down);
        expect(down.defaultPrevented).toBe(true);
        expect(picked.mock.calls[0][0].detail.id).toBe('a0F000000000003');
    });

    it('hovering an option makes it the active one', async () => {
        const el = mount();
        const input = await search(el, 'con');
        const option = el.shadowRoot.querySelectorAll('[role="option"]')[1];
        option.dispatchEvent(new MouseEvent('mouseenter'));
        await flush();
        expect(input.getAttribute('aria-activedescendant')).toBe(option.id);
    });

    it('Escape closes only the list: the key does not reach a dialog around it', async () => {
        const el = mount();
        const outer = jest.fn();
        document.body.addEventListener('keydown', outer);
        const input = await search(el, 'con');
        press(input, 'Escape');
        await flush();
        expect(outer).not.toHaveBeenCalled();
        expect(input.getAttribute('aria-expanded')).toBe('false');

        // closed already: Escape is left alone for whatever wraps the box
        press(input, 'Escape');
        expect(outer).toHaveBeenCalledTimes(1);
        document.body.removeEventListener('keydown', outer);
    });

    it('closes when the box loses focus and reopens on focus if there is text', async () => {
        const el = mount();
        const input = await search(el, 'con');
        input.dispatchEvent(new Event('blur'));
        await flush();
        expect(input.getAttribute('aria-expanded')).toBe('false');
        input.dispatchEvent(new Event('focus'));
        await flush();
        expect(input.getAttribute('aria-expanded')).toBe('true');
    });

    it('ignores a late answer to an older word', async () => {
        const el = mount();
        let answerOld;
        findForms.mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    answerOld = resolve;
                })
        );
        type(el, 'con');
        jest.advanceTimersByTime(250);
        await flush();

        findForms.mockResolvedValueOnce([FORMS[1]]);
        type(el, 'cust');
        jest.advanceTimersByTime(250);
        await flush();

        answerOld(FORMS); // the old, slower answer lands last
        await flush();
        const names = [...el.shadowRoot.querySelectorAll('.ff-opt-name')].map(
            (n) => n.textContent
        );
        expect(names).toEqual(['Customer survey']);
    });

    it('drops pending work when it is removed from the page', async () => {
        const el = mount();
        findForms.mockResolvedValue(FORMS);
        type(el, 'con');
        document.body.removeChild(el);
        jest.advanceTimersByTime(1000);
        await flush();
        expect(findForms).not.toHaveBeenCalled();
    });
});
