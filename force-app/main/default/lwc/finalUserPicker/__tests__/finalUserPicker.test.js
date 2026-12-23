import { createElement } from 'lwc';
import FinalUserPicker from 'c/finalUserPicker';
import searchUsers from '@salesforce/apex/FinalUserPickerController.searchUsers';
import usersById from '@salesforce/apex/FinalUserPickerController.usersById';

jest.mock(
    '@salesforce/apex/FinalUserPickerController.searchUsers',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalUserPickerController.usersById',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const ANN = { id: 'u1', name: 'Ann', email: 'ann@x.co', canReceive: true };
const BOB = {
    id: 'u2',
    name: 'Bob',
    email: 'bob@x.co',
    canReceive: false,
    problem: 'Not an active user, so they won’t get the email.'
};
const flush = () => new Promise((r) => setTimeout(r, 0));

async function make(props = {}) {
    const el = createElement('c-final-user-picker', { is: FinalUserPicker });
    Object.assign(el, props);
    document.body.appendChild(el);
    await flush();
    return el;
}
const search = (el) => el.shadowRoot.querySelector('c-final-typeahead');

beforeEach(() => {
    searchUsers.mockResolvedValue([ANN, BOB]);
    usersById.mockImplementation(({ userIds }) =>
        Promise.resolve([ANN, BOB].filter((u) => userIds.includes(u.id)))
    );
});
afterEach(() => {
    document.body.replaceChildren();
    jest.clearAllMocks();
});

it('adds a person once and hides the chosen ones from the search', async () => {
    const el = await make({ userIds: ['u2'] });
    const heard = jest.fn();
    el.addEventListener('userschange', heard);
    search(el).dispatchEvent(new CustomEvent('focusin'));
    await flush();
    expect(search(el).items.map((i) => i.value)).toEqual(['u1']);
    search(el).dispatchEvent(
        new CustomEvent('pick', { detail: { value: 'u1', label: 'Ann' } })
    );
    expect(heard.mock.calls[0][0].detail.userIds).toEqual(['u2', 'u1']);
    search(el).dispatchEvent(
        new CustomEvent('pick', { detail: { value: 'u1', label: 'Ann' } })
    );
    expect(heard).toHaveBeenCalledTimes(1);
});

it('keeps someone who can no longer get email, says why, and removes them', async () => {
    const el = await make({ userIds: ['u2'] });
    expect(el.shadowRoot.querySelector('.up-problem').textContent).toBe(
        BOB.problem
    );
    const heard = jest.fn();
    el.addEventListener('userschange', heard);
    el.shadowRoot.querySelector('lightning-button-icon').click();
    expect(heard.mock.calls[0][0].detail.userIds).toEqual([]);
});

it('stops at the most people allowed', async () => {
    const el = await make({ userIds: ['u1'], max: 1 });
    expect(search(el).disabled).toBe(true);
});

it('says when the search failed', async () => {
    searchUsers.mockRejectedValue(new Error('no'));
    const el = await make();
    search(el).dispatchEvent(new CustomEvent('focusin'));
    await flush();
    expect(search(el).emptyText).toContain('couldn’t be searched');
});
