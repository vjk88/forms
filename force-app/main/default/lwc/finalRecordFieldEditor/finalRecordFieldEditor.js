import { LightningElement, api } from 'lwc';
import listLookupObjects from '@salesforce/apex/FinalLookupController.listLookupObjects';
import { labelForPath } from 'c/finalFieldPicker';
import { recordFieldName } from 'c/finalTextAnswers';

/**
 * finalRecordFieldEditor: pick a field of the record in the link to show
 * inside text (DEFERRED 80). The body of a small Studio dialog; its Insert
 * button asks `reportValidity()` and reads `choice`. rf- classes (LEX leak
 * rule).
 */

/** What reads as words. The twin of KINDS in Apex FinalRecordText. */
const FIELD_TYPES = [
    'string',
    'textarea',
    'email',
    'phone',
    'url',
    'combobox',
    'picklist',
    'multipicklist',
    'boolean',
    'integer',
    'long',
    'double',
    'currency',
    'percent',
    'date',
    'datetime',
    'time'
];

/** Why the object can't be chosen here (c/finalTextAnswers recordSource). */
const LOCKED_WHY = {
    survey: 'The object this survey is connected to.',
    rule: 'Set by this form’s Autofill rule for personal links.',
    text: 'Other text on this form already shows its fields.'
};

const labelIn = (objects, objectApi) =>
    objects.find((o) => o.value === objectApi)?.label || objectApi;

/** What each field reads as in text: { FirstName: 'Contact First Name' }. */
export async function recordFieldNames(objectApi, fields) {
    const [objects, ...labels] = await Promise.all([
        listLookupObjects().catch(() => []),
        ...fields.map((field) => labelForPath(objectApi, field, 'read'))
    ]);
    const object = labelIn(objects || [], objectApi);
    return Object.fromEntries(
        fields.map((field, i) => [field, recordFieldName(object, labels[i])])
    );
}

export default class FinalRecordFieldEditor extends LightningElement {
    /** { objectApi, locked } (c/finalTextAnswers recordSource). */
    @api
    get source() {
        return this._source;
    }
    set source(value) {
        this._source = value || {};
        this.objectApi = this._source.objectApi || '';
    }
    /** Fields already ticked for people who aren't signed in. */
    @api guestFields = [];

    _source = {};
    objectApi = '';
    objects = [];
    field = '';
    backup = '';
    guests = false;
    objectError = '';
    _fieldLabel = '';

    fieldTypes = FIELD_TYPES;

    connectedCallback() {
        listLookupObjects()
            .then((rows) => {
                this.objects = rows || [];
            })
            .catch(() => {
                if (this.isLocked) return;
                this.objectError =
                    'The objects couldn’t be loaded. Close this and try again.';
            });
    }

    get isLocked() {
        return Boolean(this._source.locked);
    }

    get lockedWhy() {
        return LOCKED_WHY[this._source.locked];
    }

    get objectLabel() {
        return labelIn(this.objects, this.objectApi);
    }

    get noObject() {
        return !this.objectApi;
    }

    handleObject(event) {
        this.objectApi = event.detail.value;
        this.objectError = '';
        this.field = '';
        this._fieldLabel = '';
        this.guests = false;
    }

    handleField(event) {
        event.stopPropagation();
        this.field = event.detail.value;
        this._fieldLabel = event.detail.label;
        // one tick per field: the one already made for other text shows here
        this.guests = (this.guestFields || []).includes(this.field);
        this._picker.setCustomValidity('');
        this._picker.reportValidity();
    }

    handleBackup(event) {
        this.backup = event.target.value;
    }

    handleGuests(event) {
        this.guests = event.target.checked;
    }

    get _picker() {
        return this.template.querySelector('c-final-field-picker');
    }

    /** { objectApi, field, name, backup, guests }. */
    @api
    get choice() {
        return {
            objectApi: this.objectApi,
            field: this.field,
            name: recordFieldName(this.objectLabel, this._fieldLabel),
            // braces and the bar would end the placeholder early
            backup: this.backup.replace(/[{}|]/g, '').trim(),
            guests: this.guests
        };
    }

    @api
    reportValidity() {
        if (!this.objectApi) {
            this.objectError = this.objectError || 'Pick an object first.';
            this.template.querySelector('c-final-object-picker').focus();
            return false;
        }
        this._picker.setCustomValidity(this.field ? '' : 'Pick a field.');
        const ok = this._picker.reportValidity() && Boolean(this.field);
        if (!ok) this._picker.focus();
        return ok;
    }
}
