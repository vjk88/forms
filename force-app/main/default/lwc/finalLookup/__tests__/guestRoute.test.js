import { createElement } from 'lwc';
import FinalLookup from 'c/finalLookup';
import search from '@salesforce/apex/FinalLookupController.search';
import guestSearch from '@salesforce/apex/FinalGuestController.lookupSearch';

// A site guest may call FinalGuestController only, so its searches go there.
jest.mock('@salesforce/user/isGuest', () => ({ default: true }), {
    virtual: true
});
jest.mock(
    '@salesforce/apex/FinalLookupController.search',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalLookupController.searchPreview',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalGuestController.lookupSearch',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const flush = () =>
    Promise.resolve()
        .then(() => Promise.resolve())
        .then(() => Promise.resolve())
        .then(() => Promise.resolve())
        .then(() => Promise.resolve());

describe('c-final-lookup — a site guest', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.useRealTimers();
        jest.clearAllMocks();
    });

    it('searches through FinalGuestController, with the same ids', async () => {
        guestSearch.mockResolvedValue([
            { id: '003a', title: 'Rose Gonzalez', subtitle: '' }
        ]);
        const el = createElement('c-final-lookup', { is: FinalLookup });
        el.elementId = 'el_contact';
        el.label = 'Contact';
        el.formId = 'a00';
        el.versionId = 'a04';
        document.body.appendChild(el);
        const input = el.shadowRoot.querySelector('.fl-input');
        input.value = 'ro';
        input.dispatchEvent(new CustomEvent('input'));
        jest.runOnlyPendingTimers();
        await flush();
        await flush();
        expect(search).not.toHaveBeenCalled();
        expect(guestSearch).toHaveBeenCalledWith({
            formId: 'a00',
            versionId: 'a04',
            elementId: 'el_contact',
            term: 'ro',
            answersJson: '{}'
        });
        expect(el.shadowRoot.querySelectorAll('.fl-opt').length).toBe(1);
    });
});
