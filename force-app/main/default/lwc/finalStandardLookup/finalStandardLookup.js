import { LightningElement, api } from 'lwc';

/**
 * Salesforce's own lookup field, on its own so it can load on demand.
 *
 * `lightning-input-field` brings a rich text editor and a data table with it.
 * Written straight into finalElementRenderer, that came down with every form,
 * public ones included, where this field never shows. So the renderer loads
 * this component only when a question needs it: `import('c/finalStandardLookup')`.
 * A static `<c-final-standard-lookup>` anywhere on the public path undoes that.
 */
export default class FinalStandardLookup extends LightningElement {
    @api objectApiName;
    @api recordId;
    @api fieldName;
    @api value;
    @api required = false;
    @api disabled = false;

    @api
    focus() {
        this.refs.field.focus();
    }

    /** Passed on as the platform sent it. finalElementRenderer owns turning
     *  the array into a plain Id. */
    handleChange(event) {
        this.dispatchEvent(
            new CustomEvent('lookupchange', {
                detail: { value: event.detail ? event.detail.value : null }
            })
        );
    }
}
