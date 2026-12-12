import { LightningElement, wire } from 'lwc';
import { getRecord } from 'lightning/uiRecordApi';
import { CurrentPageReference } from 'lightning/navigation';
import { loadStyle } from 'lightning/platformResourceLoader';
import {
    MessageContext,
    subscribe,
    unsubscribe,
    publish
} from 'lightning/messageService';
import FORMS_HOME from '@salesforce/messageChannel/FormsHome__c';
import FORMS_HOME_STYLES from '@salesforce/resourceUrl/FormsHomeStyles';
import USER_ID from '@salesforce/user/Id';
import LOCALE from '@salesforce/i18n/locale';
import FIRST_NAME from '@salesforce/schema/User.FirstName';
import { studioUrl } from 'c/finalStudioLink';
import { greetingFor } from 'c/finalHomeFormat';

/**
 * finalHomeHeader: the top of the Forms Home page. A greeting, the date and
 * how many things need attention, a "Find a form" box, and "New form".
 *
 * "N things need you" comes from the Needs attention card over the Forms
 * Home message channel. If that card isn't on the page, nothing arrives and
 * the line shows just the date. Dashboards on the page can't hear this
 * channel; they don't need to.
 *
 * "New form" opens the same creation overlay the Forms tab opens
 * (c-final-creation-gallery in a modal dialog, same focus and history rules).
 */
export default class FinalHomeHeader extends LightningElement {
    firstName = '';
    /** How many things need attention; null until (or unless) the card says. */
    needs = null;
    showGallery = false;

    _subscription;
    _galleryUrl;
    _now = new Date();

    @wire(MessageContext) messageContext;

    @wire(getRecord, { recordId: USER_ID, fields: [FIRST_NAME] })
    wiredUser({ data }) {
        this.firstName = data?.fields?.FirstName?.value || '';
    }

    @wire(CurrentPageReference)
    handlePageReference(ref) {
        // Lightning can cache the page and its native top-layer dialog:
        // leaving the page must close the overlay.
        if (
            ref &&
            this.showGallery &&
            window.location.href !== this._galleryUrl
        ) {
            this.dismissGallery();
        }
    }

    handleHistoryChange = () => this.dismissGallery();

    // Lightning keeps a visited page alive: without this, tomorrow morning
    // still says "Good evening" with yesterday's date.
    handleVisibility = () => {
        if (document.visibilityState === 'visible') this._now = new Date();
    };

    connectedCallback() {
        // Hides the duplicate title bar Lightning puts above this page (see
        // the stylesheet). If it can't load, the bar simply stays.
        loadStyle(this, FORMS_HOME_STYLES).catch(() => {});
        window.addEventListener('popstate', this.handleHistoryChange);
        document.addEventListener('visibilitychange', this.handleVisibility);
        this._subscription = subscribe(
            this.messageContext,
            FORMS_HOME,
            (message) => this.handleMessage(message)
        );
        // Load order isn't promised: ask any Needs attention card already
        // on the page to say its count again.
        publish(this.messageContext, FORMS_HOME, { kind: 'hello' });
    }

    disconnectedCallback() {
        window.removeEventListener('popstate', this.handleHistoryChange);
        document.removeEventListener('visibilitychange', this.handleVisibility);
        if (this._subscription) {
            unsubscribe(this._subscription);
            this._subscription = undefined;
        }
        this.dismissGallery();
    }

    handleMessage(message) {
        if (message?.kind !== 'attention') return;
        const n = message.count;
        this.needs = Number.isInteger(n) && n >= 0 ? n : null;
    }

    // ------------------------------------------------------------ rendering

    get greeting() {
        const hello = greetingFor(this._now);
        return this.firstName ? `${hello}, ${this.firstName}` : hello;
    }

    get dateText() {
        return new Intl.DateTimeFormat(LOCALE || 'en-US', {
            weekday: 'long',
            month: 'long',
            day: 'numeric'
        }).format(this._now);
    }

    get needsText() {
        if (this.needs === null) return '';
        if (this.needs === 0) return 'Nothing needs you';
        return this.needs === 1
            ? '1 thing needs you'
            : `${this.needs} things need you`;
    }

    // ----------------------------------------------------------- Find a form

    handlePick(event) {
        // A user-gesture window.open to the raw VF domain avoids LEX
        // wrapping the builder in app chrome (same as the Forms tab).
        window.open(studioUrl(event.detail.id), '_blank');
    }

    // ------------------------------------------------------------- New form

    handleNew() {
        this._galleryUrl = window.location.href;
        this.showGallery = true;
    }

    renderedCallback() {
        const dialog = this.template.querySelector('dialog');
        if (dialog && !dialog.open) {
            dialog.showModal();
            this.template
                .querySelector('c-final-creation-gallery')
                .focusStart();
        }
    }

    dismissGallery() {
        if (!this.showGallery) return;
        const dialog = this.template.querySelector('dialog');
        if (dialog?.open) dialog.close();
        this.showGallery = false;
    }

    handleGalleryCancel(event) {
        event.preventDefault();
        this.handleGalleryClose();
    }

    handleGalleryClose() {
        this.dismissGallery();
        this.template.querySelector('.hh-new')?.focus();
    }

    handleFormCreated() {
        // Your forms (and anything else listening) should show the new form.
        publish(this.messageContext, FORMS_HOME, { kind: 'formsChanged' });
    }
}
