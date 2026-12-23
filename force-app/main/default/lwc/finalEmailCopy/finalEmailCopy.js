import { LightningElement, api } from 'lwc';
import { t } from 'c/finalTranslate';

/**
 * finalEmailCopy: "Email me a copy of my responses", shown above Submit
 * (IMPL_PLAN_FORM_EMAILS). The viewer decides whether it shows, where the
 * copy goes and whether it is ticked; this only draws it and reports ticks.
 * Hosted by finalSubmitBar and, since that layout owns its own action row,
 * by finalNavOneAtATime.
 */
export default class FinalEmailCopy extends LightningElement {
    /** { checked, hint } */
    @api view;
    @api disabled = false;

    get label() {
        return t('Final_Run_EmailCopy');
    }

    get checked() {
        return Boolean(this.view?.checked);
    }

    get hint() {
        return this.view?.hint || '';
    }

    handleChange(event) {
        this.dispatchEvent(
            new CustomEvent('emailcopychange', {
                detail: { checked: event.target.checked }
            })
        );
    }
}
