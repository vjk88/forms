import { createElement } from 'lwc';
import FinalLookup from 'c/finalLookup';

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

/**
 * The jump to the first red question calls the lookup's focus()
 * (IMPL_PLAN_BLOCKED_MESSAGE §3). A lookup marked for a fix always HOLDS a
 * record, and then there is no search box — only the chosen record and its
 * clear button. focus() used to look for the box alone and did nothing, so a
 * Submit blocked by a marked lookup scrolled to it and left the cursor where
 * it was (UX review of the change).
 */
const flush = () => Promise.resolve().then(() => Promise.resolve());

function mount(props = {}) {
    const el = createElement('c-final-lookup', { is: FinalLookup });
    el.elementId = 'el_contact';
    el.label = 'Contact';
    el.formId = 'a00';
    el.versionId = 'a04';
    Object.assign(el, props);
    document.body.appendChild(el);
    return el;
}

const focusedInside = (el) => el.shadowRoot.activeElement;

describe('c-final-lookup focus()', () => {
    it.each([false, true])(
        'associates the active control with its own error (selected %s)',
        async (selected) => {
            const el = mount({
                value: selected ? '003a' : null,
                validationError: 'Choose another contact.'
            });
            await flush();
            const root = el.shadowRoot;
            const control = root.querySelector(
                selected ? '.fl-clear' : '.fl-input'
            );
            const alert = root.querySelector('[role=alert]');
            expect(alert.id).toBeTruthy();
            const ids = control.getAttribute('aria-describedby').split(' ');
            const status = root.querySelector('[role=status]').id;
            expect(ids).toEqual(selected ? [alert.id] : [status, alert.id]);
            el.validationError = '';
            await flush();
            expect(
                control.getAttribute('aria-describedby') || ''
            ).not.toContain(alert.id);
        }
    );

    it('keeps its message but stays quiet when told to', async () => {
        const el = mount({
            validationError: 'Contact is required.',
            quietError: true
        });
        await flush();
        const error = el.shadowRoot.querySelector('.fl-error');
        expect(error.textContent.trim()).toBe('Contact is required.');
        expect(error.getAttribute('role')).toBeNull();
        el.quietError = false;
        await flush();
        expect(error.getAttribute('role')).toBe('alert');
    });

    it.each([false, true])(
        'forwards preventScroll to the current control (selected %s)',
        async (selected) => {
            const el = mount(
                selected ? { value: '003a', displayLabel: 'Rose' } : {}
            );
            await flush();
            const input = el.shadowRoot.querySelector(
                selected ? '.fl-clear' : '.fl-input'
            );
            const focus = jest.spyOn(input, 'focus');
            el.focus({ preventScroll: true });
            expect(focus).toHaveBeenCalledWith({ preventScroll: true });
        }
    );
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('puts the cursor in the search box when nothing is chosen', async () => {
        const el = mount();
        await flush();
        el.focus();
        expect(focusedInside(el)).toBe(
            el.shadowRoot.querySelector('.fl-input')
        );
    });

    it('while a record is held, the clear button takes the cursor', async () => {
        const el = mount({ value: '003a', displayLabel: 'Rose Gonzalez' });
        await flush();
        expect(el.shadowRoot.querySelector('.fl-input')).toBeNull();
        el.focus();
        expect(focusedInside(el)).toBe(
            el.shadowRoot.querySelector('.fl-clear')
        );
    });
});
