import { createElement } from 'lwc';
import FinalRecordFieldEditor, {
    recordFieldNames
} from 'c/finalRecordFieldEditor';
import listLookupObjects from '@salesforce/apex/FinalLookupController.listLookupObjects';
import describeReadableFields from '@salesforce/apex/FinalLookupController.describeReadableFields';

jest.mock(
    '@salesforce/apex/FinalLookupController.listLookupObjects',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalLookupController.describeReadableFields',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const flush = () => new Promise((r) => setTimeout(r, 0));

async function mount(props) {
    const el = createElement('c-final-record-field-editor', {
        is: FinalRecordFieldEditor
    });
    Object.assign(el, props);
    document.body.appendChild(el);
    await flush();
    return el;
}
const $ = (el, selector) => el.shadowRoot.querySelector(selector);
const pickField = (el, value, label) =>
    $(el, 'c-final-field-picker').dispatchEvent(
        new CustomEvent('fieldchange', { detail: { value, label } })
    );

beforeEach(() => {
    listLookupObjects.mockResolvedValue([
        { label: 'Contact', value: 'Contact' },
        { label: 'Case', value: 'Case' }
    ]);
    describeReadableFields.mockResolvedValue({
        fields: [{ path: 'FirstName', label: 'First Name', type: 'string' }],
        relationships: []
    });
});
afterEach(() => {
    document.body.replaceChildren();
    jest.clearAllMocks();
});

it('gives the field, its name, clean backup words and the tick', async () => {
    const el = await mount({
        source: { objectApi: 'Contact', locked: 'rule' },
        guestFields: ['Email']
    });
    expect($(el, 'c-final-object-picker')).toBeNull();
    expect($(el, '.rf-name').textContent).toBe('Contact');
    pickField(el, 'Email', 'Email');
    await flush();
    const [words, guests] = el.shadowRoot.querySelectorAll('lightning-input');
    expect(guests.checked).toBe(true); // ticked for other text already
    words.value = ' {the} re|ader ';
    words.dispatchEvent(new CustomEvent('change'));
    expect(el.choice).toEqual({
        objectApi: 'Contact',
        field: 'Email',
        name: 'Contact Email',
        backup: 'the reader',
        guests: true
    });
    pickField(el, 'FirstName', 'First Name');
    expect(el.choice.guests).toBe(false);
});

it('asks for an object, then a field, before it inserts', async () => {
    const el = await mount({ source: { objectApi: '', locked: '' } });
    expect($(el, 'c-final-field-picker').disabled).toBe(true);
    expect(el.reportValidity()).toBe(false);
    await flush();
    expect($(el, '.rf-error').textContent).toBe('Pick an object first.');
    $(el, 'c-final-object-picker').dispatchEvent(
        new CustomEvent('pick', { detail: { value: 'Case', label: 'Case' } })
    );
    pickField(el, 'CaseNumber', 'Case Number');
    expect(el.choice).toMatchObject({
        objectApi: 'Case',
        name: 'Case Number'
    });
    expect(el.reportValidity()).toBe(true);
});

it('names stored fields, keeping the path of one that is gone', async () => {
    await expect(
        recordFieldNames('Contact', ['FirstName', 'Nope__c'])
    ).resolves.toEqual({
        FirstName: 'Contact First Name',
        Nope__c: 'Contact Nope__c'
    });
});
