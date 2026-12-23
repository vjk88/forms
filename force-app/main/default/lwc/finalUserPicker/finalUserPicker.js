import { LightningElement, api } from 'lwc';
import searchUsers from '@salesforce/apex/FinalUserPickerController.searchUsers';
import usersById from '@salesforce/apex/FinalUserPickerController.usersById';

const PAUSE_MS = 250;

/**
 * finalUserPicker: choose several Salesforce users (DESIGN_SYSTEM 5.37).
 * A search box, then the chosen people as rows with a remove button. The
 * owner keeps the list of Ids and gets `userschange` { userIds }. People who
 * can no longer get email stay listed, with the reason, until removed.
 */
export default class FinalUserPicker extends LightningElement {
    @api label = 'People';
    @api disabled = false;
    @api max = 25;
    /** Shown when nobody is chosen. */
    @api emptyText = 'Nobody yet.';

    _userIds = [];
    _known = new Map();
    results = [];
    searchFailed = false;
    searching = false;
    loadFailed = false;
    said = '';
    _timer;
    _request = 0;

    @api
    get userIds() {
        return this._userIds;
    }
    set userIds(value) {
        this._userIds = Array.isArray(value) ? [...value] : [];
        this._loadNames();
    }

    disconnectedCallback() {
        clearTimeout(this._timer);
        this._request += 1;
    }

    get people() {
        return this._userIds.map((id) => {
            const user = this._known.get(id);
            const name = user?.name || (this.loadFailed ? id : 'Loading…');
            return {
                id,
                name,
                email: user?.email || '',
                problem: user && !user.canReceive ? user.problem : '',
                removeLabel: `Remove ${name}`
            };
        });
    }

    get hasPeople() {
        return this._userIds.length > 0;
    }

    get isFull() {
        return this._userIds.length >= this.max;
    }

    get searchDisabled() {
        return this.disabled || this.isFull;
    }

    get fullText() {
        return this.isFull ? `That’s the most you can add (${this.max}).` : '';
    }

    get items() {
        return this.results
            .filter((u) => !this._userIds.includes(u.id))
            .map((u) => ({ value: u.id, label: u.name, meta: u.email }));
    }

    get emptySearchText() {
        if (this.searchFailed) {
            return 'People couldn’t be searched. Try again.';
        }
        return this.searching ? 'Searching…' : 'No people match';
    }

    async _loadNames() {
        const missing = this._userIds.filter((id) => !this._known.has(id));
        if (!missing.length) return;
        try {
            const found = await usersById({ userIds: missing });
            this._learn(found);
            // Deleted users can't exist, but a hand-edited Id can.
            missing
                .filter((id) => !this._known.has(id))
                .forEach((id) =>
                    this._known.set(id, {
                        id,
                        name: 'Unknown person',
                        canReceive: false,
                        problem: 'This user couldn’t be found.'
                    })
                );
            this._known = new Map(this._known);
            this.loadFailed = false;
        } catch {
            this.loadFailed = true;
        }
    }

    _learn(users) {
        (users || []).forEach((u) => this._known.set(u.id, u));
        this._known = new Map(this._known);
    }

    handleFocus() {
        if (!this.results.length && !this.searchDisabled) {
            this._search('');
        }
    }

    handleSearch(event) {
        event.stopPropagation();
        const query = event.detail.query;
        clearTimeout(this._timer);
        this.searching = true;
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        this._timer = setTimeout(() => this._search(query), PAUSE_MS);
    }

    async _search(query) {
        const request = ++this._request;
        this.searching = true;
        try {
            const found = await searchUsers({ query });
            if (request !== this._request) return;
            this._learn(found);
            this.results = found || [];
            this.searchFailed = false;
        } catch {
            if (request !== this._request) return;
            this.results = [];
            this.searchFailed = true;
        } finally {
            if (request === this._request) this.searching = false;
        }
    }

    handlePick(event) {
        event.stopPropagation();
        const id = event.detail.value;
        if (this._userIds.includes(id) || this.isFull) return;
        this.said = `${event.detail.label} added`;
        this._emit([...this._userIds, id]);
        this._search('');
    }

    handleRemove(event) {
        const id = event.currentTarget.dataset.id;
        this.said = `${this._known.get(id)?.name || 'Person'} removed`;
        this._emit(this._userIds.filter((x) => x !== id));
        // The button that had focus is gone.
        this.template.querySelector('c-final-typeahead')?.focus();
    }

    _emit(userIds) {
        this._userIds = userIds;
        this.dispatchEvent(
            new CustomEvent('userschange', { detail: { userIds } })
        );
    }
}
