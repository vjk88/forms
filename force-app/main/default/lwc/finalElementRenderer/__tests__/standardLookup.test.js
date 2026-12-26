import { createElement } from 'lwc';
import FinalElementRenderer from 'c/finalElementRenderer';

/**
 * Salesforce's own lookup loads on demand (c/finalStandardLookup). These pin
 * what must not change because of it: the question's name, the value going in,
 * the jump to a red question, and coming back after a page is kept.
 */
const LOOKUP = (extra = {}) => ({
    id: 'el_acc',
    type: 'field',
    label: 'Account',
    binding: { object: 'Case', field: 'AccountId' },
    config: { inputType: 'reference' },
    ...extra
});

const arrive = () => new Promise((resolve) => setTimeout(resolve, 0));

function mount(element) {
    const cmp = createElement('c-final-element-renderer', {
        is: FinalElementRenderer
    });
    cmp.element = element;
    document.body.appendChild(cmp);
    return cmp;
}

const group = (cmp) => cmp.shadowRoot.querySelector('.std-lookup');
/** sfdx-lwc-jest mounts dynamic (lwc:is) components as <x-test>. */
const holder = (cmp) => cmp.shadowRoot.querySelector('.std-lookup > *');
const field = (cmp) =>
    holder(cmp)?.shadowRoot?.querySelector('lightning-input-field') || null;

beforeEach(() => {
    Element.prototype.scrollIntoView = jest.fn();
});

afterEach(() => {
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
    jest.restoreAllMocks();
});

describe('a standard lookup that loads on demand', () => {
    it('holds its row, named, before the lookup arrives', async () => {
        const cmp = mount(LOOKUP());
        expect(group(cmp).getAttribute('role')).toBe('group');
        expect(group(cmp).getAttribute('aria-label')).toBe('Account');
        expect(field(cmp)).toBeNull();
        await arrive();
        expect(field(cmp)).not.toBeNull();
    });

    it('gives Salesforce the value, record and state it had before', async () => {
        const cmp = mount(
            LOOKUP({
                value: '001000000000001AAA',
                recordId: '500000000000001AAA',
                required: true,
                readOnly: true
            })
        );
        await arrive();
        expect(holder(cmp).objectApiName).toBe('Case');
        expect(holder(cmp).recordId).toBe('500000000000001AAA');
        expect(field(cmp).fieldName).toBe('AccountId');
        expect(field(cmp).value).toBe('001000000000001AAA');
        expect(field(cmp).required).toBe(true);
        expect(field(cmp).disabled).toBe(true);
    });

    it('an answer filled in later (Autofill) reaches it', async () => {
        const cmp = mount(LOOKUP());
        await arrive();
        cmp.element = LOOKUP({ value: '001000000000002AAA' });
        await arrive();
        expect(field(cmp).value).toBe('001000000000002AAA');
    });

    it('a question that turns into a lookup gets one', async () => {
        const cmp = mount(LOOKUP({ config: { inputType: 'text' } }));
        await arrive();
        expect(group(cmp)).toBeNull();
        cmp.element = LOOKUP();
        await arrive();
        expect(field(cmp)).not.toBeNull();
    });

    it('a jump to the red question waits for the lookup, then happens once', async () => {
        const focus = jest.spyOn(HTMLElement.prototype, 'focus');
        const cmp = mount(LOOKUP({ focusRequest: 77001 }));
        await Promise.resolve();
        expect(focus).not.toHaveBeenCalled();
        await arrive();
        expect(focus.mock.contexts).toContain(field(cmp));
        const times = focus.mock.calls.length;
        cmp.element = LOOKUP({ focusRequest: 77001, value: '001A' });
        await arrive();
        expect(focus).toHaveBeenCalledTimes(times);
    });

    it('comes back when the site puts a kept page back', async () => {
        const cmp = mount(LOOKUP());
        await arrive();
        document.body.removeChild(cmp);
        document.body.appendChild(cmp);
        await arrive();
        expect(field(cmp)).not.toBeNull();
    });

    it('our own search box never waits for it', async () => {
        const cmp = mount(
            LOOKUP({
                config: { inputType: 'reference', renderAs: 'Filtered_Search' }
            })
        );
        expect(cmp.shadowRoot.querySelector('c-final-lookup')).not.toBeNull();
        await arrive();
        expect(group(cmp)).toBeNull();
    });
});
