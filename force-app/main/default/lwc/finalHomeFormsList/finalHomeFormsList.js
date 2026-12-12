import { LightningElement, api, wire } from 'lwc';
import { refreshApex } from '@salesforce/apex';
import { NavigationMixin } from 'lightning/navigation';
import {
    MessageContext,
    subscribe,
    unsubscribe
} from 'lightning/messageService';
import FORMS_HOME from '@salesforce/messageChannel/FormsHome__c';
import USER_ID from '@salesforce/user/Id';
import LOCALE from '@salesforce/i18n/locale';
import listForms from '@salesforce/apex/FinalStudioController.listForms';
import { studioUrl } from 'c/finalStudioLink';
import {
    statusOf,
    typeOf,
    typeIconOf,
    editedLabel,
    initialsOf
} from 'c/finalHomeFormat';

const TAB_DRAFTS = 'drafts';
const TAB_RECENT = 'recent';
const DEFAULT_ROWS = 8;
const MIN_ROWS = 1;
const MAX_ROWS = 25;
const STALE_MS = 30 * 1000;

/**
 * finalHomeFormsList: "Your forms" on the Forms Home page. Two tabs: My
 * drafts (forms you own that have unpublished changes) and Recently edited
 * (every form you can see, newest edit first). It reads the same server list
 * as the Forms tab (FinalStudioController.listForms), so a form's "last edited"
 * is the later of the form's and its versions' dates: saving a draft counts.
 */
export default class FinalHomeFormsList extends NavigationMixin(
    LightningElement
) {
    /** App Builder: the tab that opens first ('My drafts' or 'Recently edited'). */
    @api
    get firstTab() {
        return this._firstTab === TAB_RECENT ? 'Recently edited' : 'My drafts';
    }
    set firstTab(value) {
        this._firstTab = value === 'Recently edited' ? TAB_RECENT : TAB_DRAFTS;
        if (!this._touched) this.tab = this._firstTab;
    }
    _firstTab = TAB_DRAFTS;

    /** App Builder: the most rows to list (1 to 25). */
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

    tab = TAB_DRAFTS;
    forms;
    failed = false;

    _wired;
    _touched = false;
    _loadedAt = 0;
    _subscription;

    @wire(MessageContext) messageContext;

    @wire(listForms, { includeArchived: false })
    wiredForms(result) {
        this._wired = result;
        if (result.data) {
            this.forms = result.data;
            this.failed = false;
            this._loadedAt = Date.now();
        } else if (result.error && !this.forms) {
            // A quiet re-check that fails keeps the list already on screen.
            this.failed = true;
        }
    }

    connectedCallback() {
        this._subscription = subscribe(
            this.messageContext,
            FORMS_HOME,
            (message) => {
                if (message?.kind === 'formsChanged') this.refresh();
            }
        );
        document.addEventListener('visibilitychange', this.handleVisibility);
    }

    disconnectedCallback() {
        document.removeEventListener('visibilitychange', this.handleVisibility);
        if (this._subscription) {
            unsubscribe(this._subscription);
            this._subscription = undefined;
        }
    }

    handleVisibility = () => {
        if (
            document.visibilityState === 'visible' &&
            this.forms &&
            Date.now() - this._loadedAt > STALE_MS
        ) {
            this.refresh();
        }
    };

    refresh() {
        if (this._wired) return refreshApex(this._wired);
        return undefined;
    }

    handleRetry() {
        this.failed = false;
        this.forms = undefined;
        this.refresh();
    }

    // ------------------------------------------------------------ rendering

    get mine() {
        return (this.forms || []).filter(
            (f) =>
                f.ownerId === USER_ID && f.hasDraft && f.status !== 'Archived'
        );
    }

    get listed() {
        return this.tab === TAB_DRAFTS ? this.mine : this.forms || [];
    }

    get shown() {
        return this.listed.slice(0, this._maxRows);
    }

    /** Says so when rows are left out, so "My drafts 78" isn't a surprise. */
    get moreText() {
        const total = this.listed.length;
        return total > this._maxRows
            ? `Showing ${this._maxRows} of ${total}. View all forms for the rest.`
            : '';
    }

    get rows() {
        return this.shown.map((f) => {
            const status = statusOf(f);
            const type = typeOf(f.formType);
            const own = f.ownerId === USER_ID;
            const ownerName = own ? 'You' : f.ownerName || '';
            return {
                id: f.id,
                name: f.name,
                href: studioUrl(f.id),
                nameLabel: `Open ${f.name} in Studio, opens in a new tab`,
                type,
                typeIcon: typeIconOf(f.formType),
                statusLabel: status.label,
                statusClass: status.live
                    ? 'hf-badge hf-badge-live'
                    : 'hf-badge',
                objectApi: f.objectApi,
                objectLabel: f.objectDisplayLabel || f.objectApi || '',
                hasObject: Boolean(f.objectApi),
                ownerName,
                ownerInitials: own ? '' : initialsOf(f.ownerName),
                ownerIsYou: own,
                edited: editedLabel(f.modified, new Date(), LOCALE),
                editedFull: f.modified
                    ? new Date(f.modified).toLocaleString()
                    : ''
            };
        });
    }

    get loading() {
        return !this.forms && !this.failed;
    }

    get hasRows() {
        return Boolean(this.forms) && this.shown.length > 0;
    }

    get isEmpty() {
        return Boolean(this.forms) && this.shown.length === 0;
    }

    get emptyTitle() {
        return this.tab === TAB_DRAFTS ? 'No drafts of yours' : 'No forms yet';
    }

    get emptyText() {
        return this.tab === TAB_DRAFTS
            ? 'Forms you own with changes you haven’t published show up here.'
            : 'Use New form above to start one.';
    }

    get draftCount() {
        return this.forms ? this.mine.length : null;
    }

    get tabs() {
        return [
            {
                id: TAB_DRAFTS,
                label: 'My drafts',
                count: this.draftCount
            },
            { id: TAB_RECENT, label: 'Recently edited', count: null }
        ].map((t) => {
            const selected = t.id === this.tab;
            return {
                ...t,
                hasCount: t.count !== null,
                // read as "My drafts, 78", not "My drafts78"
                ariaLabel:
                    t.count !== null ? `${t.label}, ${t.count}` : t.label,
                selected: selected ? 'true' : 'false',
                tabindex: selected ? '0' : '-1',
                cls: selected ? 'hf-tab hf-tab-on' : 'hf-tab'
            };
        });
    }

    /** An empty or failed panel has nothing to Tab to, so the panel itself is the stop. */
    get panelTabindex() {
        return this.failed || this.isEmpty ? '0' : null;
    }

    get panelLabel() {
        return this.tab === TAB_DRAFTS ? 'My drafts' : 'Recently edited';
    }

    // ----------------------------------------------------------------- tabs

    handleTabClick(event) {
        this.select(event.currentTarget.dataset.tab);
    }

    handleTabKeydown(event) {
        const order = [TAB_DRAFTS, TAB_RECENT];
        const at = order.indexOf(this.tab);
        let next;
        if (event.key === 'ArrowRight') next = order[(at + 1) % order.length];
        else if (event.key === 'ArrowLeft')
            next = order[(at - 1 + order.length) % order.length];
        else if (event.key === 'Home') next = order[0];
        else if (event.key === 'End') next = order[order.length - 1];
        if (!next) return;
        event.preventDefault();
        this.select(next);
        Promise.resolve().then(() => {
            this.template.querySelector(`[data-tab="${next}"]`)?.focus();
        });
    }

    select(id) {
        this._touched = true;
        this.tab = id;
    }

    // -------------------------------------------------------------- actions

    handleOpen(event) {
        // A link to the builder (so it can open in a new tab by right-click),
        // but a plain click uses a user-gesture window.open to the raw VF
        // domain, which keeps the builder out of app chrome (as the Forms tab).
        event.preventDefault();
        event.stopPropagation();
        window.open(event.currentTarget.href, '_blank');
    }

    handleRowClick(event) {
        const id = event.currentTarget.dataset.id;
        if (id) window.open(studioUrl(id), '_blank');
    }

    handleViewAll() {
        this[NavigationMixin.Navigate]({
            type: 'standard__navItemPage',
            attributes: { apiName: 'Final_Forms' }
        });
    }
}
