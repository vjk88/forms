import { createElement } from 'lwc';
import FinalStandardLookup from 'c/finalStandardLookup';

function mount(props = {}) {
    const cmp = createElement('c-final-standard-lookup', {
        is: FinalStandardLookup
    });
    Object.assign(cmp, {
        objectApiName: 'Case',
        fieldName: 'AccountId',
        ...props
    });
    document.body.appendChild(cmp);
    return cmp;
}

afterEach(() => {
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
});

describe('c-final-standard-lookup', () => {
    it('hands Salesforce the object, record, field and state', () => {
        const cmp = mount({
            recordId: '500000000000001AAA',
            value: '001000000000001AAA',
            required: true,
            disabled: true
        });
        const form = cmp.shadowRoot.querySelector('lightning-record-edit-form');
        const field = cmp.shadowRoot.querySelector('lightning-input-field');
        expect(form.objectApiName).toBe('Case');
        expect(form.recordId).toBe('500000000000001AAA');
        expect(field.fieldName).toBe('AccountId');
        expect(field.value).toBe('001000000000001AAA');
        expect(field.required).toBe(true);
        expect(field.disabled).toBe(true);
        expect(field.variant).toBe('label-hidden');
    });

    it('passes a pick on exactly as Salesforce sent it', () => {
        const cmp = mount();
        const heard = jest.fn();
        cmp.addEventListener('lookupchange', (e) => heard(e.detail.value));
        cmp.shadowRoot.querySelector('lightning-input-field').dispatchEvent(
            new CustomEvent('change', {
                detail: { value: ['001000000000001AAA'] }
            })
        );
        expect(heard).toHaveBeenCalledWith(['001000000000001AAA']);
    });

    it('focus() puts the cursor in Salesforce’s field', () => {
        const cmp = mount();
        const field = cmp.shadowRoot.querySelector('lightning-input-field');
        field.focus = jest.fn();
        cmp.focus();
        expect(field.focus).toHaveBeenCalledTimes(1);
    });
});
