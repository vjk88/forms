import { LightningElement, api, wire } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import {
    MessageContext,
    subscribe,
    unsubscribe,
    publish
} from 'lightning/messageService';
import FORMS_HOME from '@salesforce/messageChannel/FormsHome__c';
import needsAttention from '@salesforce/apex/FinalHomeController.needsAttention';
import { studioUrl } from 'c/finalStudioLink';

const DEFAULT_ROWS = 5;
const MIN_ROWS = 1;
const MAX_ROWS = 20;
/** Coming back to the tab after this long re-checks, quietly. */
const STALE_MS = 30 * 1000;

const SEVERITY = {
    error: { icon: 'utility:error', word: 'Problem' },
    warning: { icon: 'utility:warning', word: 'Warning' }
};

/**
 * finalNeedsAttention: live forms with a real problem, in plain words, each
 * with the one button that goes to the fix. Nothing about drafts (their
 * problems show when you publish). It tells the page how many things there
 * are over the Forms Home message channel, for the header's "N things need
 * you".
 */
export default class FinalNeedsAttention extends NavigationMixin(
    LightningElement
) {
    /** App Builder: the most rows to show (1 to 20). */
    @api
    get maxRows() {
        return this._maxRows;
    }
    set maxRows(value) {
        const n = parseInt(value, 10);
        this._maxRows = Number.isFinite(n)
            ? Math.min(MAX_ROWS, Math.max(MIN_ROWS, n))
            : DEFAULT_ROWS;
    }
    _maxRows = DEFAULT_ROWS;

    items = [];
    notes = [];
    loading = true;
    failed = false;
    loaded = false;
    showAll = false;

    _subscription;
    _loadedAt = 0;
    _request = 0;

    @wire(MessageContext) messageContext;

    connectedCallback() {
        this._subscription = subscribe(
            this.messageContext,
            FORMS_HOME,
            (message) => this.handleMessage(message)
        );
        document.addEventListener('visibilitychange', this.handleVisibility);
        this.load();
    }

    disconnectedCallback() {
        document.removeEventListener('visibilitychange', this.handleVisibility);
        if (this._subscription) {
            unsubscribe(this._subscription);
            this._subscription = undefined;
        }
        this._request += 1;
    }

    handleVisibility = () => {
        if (
            document.visibilityState === 'visible' &&
            this.loaded &&
            Date.now() - this._loadedAt > STALE_MS
        ) {
            this.load(true);
        }
    };

    handleMessage(message) {
        if (message?.kind === 'hello' && this.loaded) {
            this.announce();
        } else if (message?.kind === 'formsChanged') {
            this.load(true);
        }
    }

    /** `quiet` refreshes without blanking what's on screen. */
    async load(quiet = false) {
        const request = ++this._request;
        if (!quiet) {
            this.loading = true;
            this.failed = false;
        }
        try {
            const result = await needsAttention();
            if (request !== this._request) return;
            this.items = result?.items || [];
            this.notes = result?.notes || [];
            this.failed = false;
            this.loaded = true;
            this._loadedAt = Date.now();
        } catch {
            if (request !== this._request) return;
            // A quiet refresh that fails keeps the last answer; a first
            // load that fails says so, with Retry.
            if (!this.loaded) this.failed = true;
        } finally {
            if (request === this._request) {
                this.loading = false;
                this.announce();
            }
        }
    }

    /** Tells the header how many things need attention (empty = unknown). */
    announce() {
        publish(this.messageContext, FORMS_HOME, {
            kind: 'attention',
            count: this.loaded ? this.items.length : null
        });
    }

    handleRetry() {
        this.load();
    }

    // ------------------------------------------------------------ rendering

    get total() {
        return this.items.length;
    }

    get isEmpty() {
        return this.loaded && this.items.length === 0;
    }

    get hasRows() {
        return this.loaded && this.items.length > 0;
    }

    get showLoading() {
        return this.loading && !this.loaded;
    }

    get showFailed() {
        return this.failed && !this.loaded;
    }

    get rows() {
        const limit = this.showAll ? this.items.length : this._maxRows;
        return this.items.slice(0, limit).map((item) => {
            const sev = SEVERITY[item.severity] || SEVERITY.warning;
            return {
                key: `${item.kind}:${item.formId}:${item.listObject || ''}`,
                formName: item.formName,
                reason: item.reason,
                actionLabel: item.actionLabel,
                actionAria:
                    item.go === 'studio'
                        ? `${item.actionLabel}: ${item.formName}, opens in a new tab`
                        : `${item.actionLabel}: ${item.formName}`,
                icon: sev.icon,
                sevWord: sev.word,
                sevClass:
                    item.severity === 'error'
                        ? 'na-sev na-sev-error'
                        : 'na-sev na-sev-warning'
            };
        });
    }

    get hasMore() {
        return this.items.length > this._maxRows;
    }

    get moreText() {
        return this.showAll
            ? ''
            : `Showing ${this._maxRows} of ${this.items.length}.`;
    }

    get toggleLabel() {
        return this.showAll ? 'Show fewer' : `Show all ${this.items.length}`;
    }

    handleToggleAll() {
        this.showAll = !this.showAll;
    }

    get footNote() {
        return this.notes.join(' ');
    }

    // -------------------------------------------------------------- actions

    handleAction(event) {
        const key = event.currentTarget.dataset.key;
        const item = this.items.find(
            (i) => `${i.kind}:${i.formId}:${i.listObject || ''}` === key
        );
        if (!item) return;
        if (item.go === 'studio') {
            // Same as the Forms tab: a user-gesture window.open to the raw
            // VF domain, so the builder isn't wrapped in app chrome.
            window.open(studioUrl(item.formId), '_blank');
        } else if (item.go === 'list') {
            this[NavigationMixin.Navigate]({
                type: 'standard__objectPage',
                attributes: {
                    objectApiName: item.listObject,
                    actionName: 'list'
                },
                state: { filterName: item.listView }
            });
        } else if (item.go === 'settings') {
            this[NavigationMixin.Navigate]({
                type: 'standard__navItemPage',
                attributes: { apiName: 'Final_Settings' }
            });
        }
    }
}
