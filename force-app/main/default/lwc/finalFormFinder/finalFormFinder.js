import { LightningElement } from 'lwc';
import findForms from '@salesforce/apex/FinalHomeController.findForms';
import { statusOf, typeOf, typeIconOf, typeToneOf } from 'c/finalHomeFormat';

const DEBOUNCE_MS = 250;
const MIN_TERM = 2;

/**
 * finalFormFinder: type a few letters of a form's name, pick it from the
 * list. An ARIA combobox (the box owns focus; the highlighted option is
 * announced through aria-activedescendant), built the way the respondent
 * lookup (c/finalLookup) is, but with Studio looks and without its record-
 * picking jobs. It only finds and announces; the owner decides what a pick does.
 *
 * Keys: Down/Up move (and wrap), Home/End jump, Enter picks, Escape closes
 * the list (and stops there), Tab leaves. The server search is bounded and
 * escaped (FinalHomeController.findForms); typing is debounced so a fast
 * typist makes one call, and a late answer to an old word is ignored.
 *
 * Emits `pick` { id, name } and clears itself.
 */
export default class FinalFormFinder extends LightningElement {
    term = '';
    hits = [];
    open = false;
    loading = false;
    failed = false;
    searched = false;
    activeIndex = -1;

    _debounce;
    _generation = 0;
    _pendingActive = false;

    disconnectedCallback() {
        clearTimeout(this._debounce);
        this._generation += 1;
    }

    // ------------------------------------------------------------ rendering

    get ariaExpanded() {
        return this.open ? 'true' : 'false';
    }

    get hasRows() {
        return this.hits.length > 0;
    }

    get rows() {
        return this.hits.map((hit, index) => {
            const active = index === this.activeIndex;
            return {
                id: hit.id,
                name: hit.name,
                icon: typeIconOf(hit.formType),
                tone: typeToneOf(hit.formType),
                meta: `${typeOf(hit.formType)} · ${statusOf(hit).label}`,
                selected: active ? 'true' : 'false',
                cls: active ? 'ff-opt ff-opt-active' : 'ff-opt'
            };
        });
    }

    /** What the list says when it has no forms to show. */
    get note() {
        if (this.term.trim().length < MIN_TERM) {
            return `Type ${MIN_TERM} or more letters`;
        }
        if (this.loading) return 'Searching…';
        if (this.failed) return 'The search didn’t work. Try again.';
        return `No form name contains “${this.term.trim()}”`;
    }

    get noteClass() {
        return this.failed && !this.loading
            ? 'ff-note ff-note-error'
            : 'ff-note';
    }

    /** What a screen reader hears once a search settles. */
    get statusText() {
        if (!this.open || this.loading || !this.searched) return '';
        if (this.failed) return 'The search didn’t work.';
        const n = this.hits.length;
        if (n === 0) return 'No matching forms';
        return n === 1 ? '1 matching form' : `${n} matching forms`;
    }

    renderedCallback() {
        if (!this._pendingActive) return;
        this._pendingActive = false;
        const input = this.template.querySelector('.ff-input');
        if (!input) return;
        const active = this.template.querySelector('.ff-opt-active');
        if (active) {
            // LWC rewrites ids, so read the rendered one back: a stale
            // idref silently breaks the announcement.
            input.setAttribute('aria-activedescendant', active.id);
            if (active.scrollIntoView)
                active.scrollIntoView({ block: 'nearest' });
        } else {
            input.removeAttribute('aria-activedescendant');
        }
    }

    // ---------------------------------------------------------- interaction

    handleInput(event) {
        this.term = event.target.value || '';
        this.open = this.term.trim().length > 0;
        this.queueSearch();
    }

    handleFocus() {
        if (this.term.trim().length > 0) this.open = true;
    }

    handleBlur() {
        // mousedown on an option fires before blur, so a click has already
        // been handled by the time the list closes.
        this.close();
    }

    handleKeydown(event) {
        switch (event.key) {
            case 'ArrowDown':
                event.preventDefault();
                this.move(1);
                break;
            case 'ArrowUp':
                event.preventDefault();
                this.move(-1);
                break;
            case 'Home':
                if (this.open && this.hasRows) {
                    event.preventDefault();
                    this.setActive(0);
                }
                break;
            case 'End':
                if (this.open && this.hasRows) {
                    event.preventDefault();
                    this.setActive(this.hits.length - 1);
                }
                break;
            case 'Enter':
                if (this.open && this.activeIndex >= 0) {
                    event.preventDefault();
                    this.choose(this.hits[this.activeIndex]);
                }
                break;
            case 'Escape':
                if (this.open) {
                    // closes the list only; a dialog behind must stay open
                    event.stopPropagation();
                    this.close();
                }
                break;
            default:
                break;
        }
    }

    handleOptionMouseDown(event) {
        event.preventDefault();
        const id = event.currentTarget.dataset.id;
        this.choose(this.hits.find((hit) => hit.id === id));
    }

    handleOptionHover(event) {
        const id = event.currentTarget.dataset.id;
        this.setActive(this.hits.findIndex((hit) => hit.id === id));
    }

    // -------------------------------------------------------------- private

    queueSearch() {
        this._generation += 1;
        this.activeIndex = -1;
        this._pendingActive = true;
        this.searched = false;
        this.failed = false;
        clearTimeout(this._debounce);
        if (this.term.trim().length < MIN_TERM) {
            this.hits = [];
            this.loading = false;
            return;
        }
        this.loading = true;
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        this._debounce = setTimeout(() => this.run(), DEBOUNCE_MS);
    }

    async run() {
        const generation = this._generation;
        try {
            const found = await findForms({ term: this.term });
            if (generation !== this._generation) return; // a later key owns the box
            this.hits = found || [];
            // The best match is ready: Enter picks it, arrows move off it.
            this.activeIndex = this.hits.length ? 0 : -1;
            this.failed = false;
        } catch {
            if (generation !== this._generation) return;
            this.hits = [];
            this.failed = true;
        } finally {
            if (generation === this._generation) {
                this.loading = false;
                this.searched = true;
                this._pendingActive = true;
            }
        }
    }

    move(delta) {
        if (!this.open) {
            if (this.term.trim().length > 0) this.open = true;
            return;
        }
        if (!this.hasRows) return;
        const n = this.hits.length;
        const from = this.activeIndex;
        // Wraps: a list that silently stops moving feels broken.
        const next =
            from < 0 ? (delta > 0 ? 0 : n - 1) : (from + delta + n) % n;
        this.setActive(next);
    }

    setActive(index) {
        if (index < 0 || index >= this.hits.length) return;
        this.activeIndex = index;
        this._pendingActive = true;
    }

    choose(hit) {
        if (!hit) return;
        this.reset();
        this.dispatchEvent(
            new CustomEvent('pick', { detail: { id: hit.id, name: hit.name } })
        );
    }

    reset() {
        clearTimeout(this._debounce);
        this._generation += 1;
        this.term = '';
        this.hits = [];
        this.loading = false;
        this.failed = false;
        this.searched = false;
        this.close();
    }

    close() {
        this.open = false;
        this.activeIndex = -1;
        this._pendingActive = true;
    }
}
