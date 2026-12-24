import { LightningElement, api } from 'lwc';
import search from '@salesforce/apex/FinalLookupController.search';
import searchPreview from '@salesforce/apex/FinalLookupController.searchPreview';
// A site guest may call FinalGuestController only (GUEST_SITE_SETUP.md):
// it gates the public form and reads the published spec on the guest's behalf.
import guestSearch from '@salesforce/apex/FinalGuestController.lookupSearch';
import IS_GUEST from '@salesforce/user/isGuest';
import { questionText } from 'c/finalTranslate';
import { floatTracker, keepRowInList } from 'c/finalViewDestination';

const DEBOUNCE_MS = 300;
const MIN_TERM = 2;

/**
 * c/finalLookup — a record type-ahead built as an ARIA combobox.
 *
 * It does NOT wrap `lightning-record-picker`. Owning the control is what buys
 * the operators, the relationship traversal, the guest path and — the one that
 * matters most — knowing when our own filter changed. The native control never
 * re-checks the value it is holding, which is the bug the old build existed to
 * paper over.
 *
 * Outward contract is frozen and unchanged: `valuechange` with
 * `{ elementId, value }`, bubbling and composed.
 *
 * The server is the only thing that knows the filter. This component sends a
 * term and the current answers, and gets back rows. It cannot widen its own
 * search even if someone rewrites its properties in a console.
 */
export default class FinalLookup extends LightningElement {
    @api questionLabels;
    @api contentSized = false;

    _t(name, ...args) {
        return questionText(this.questionLabels, name, ...args);
    }

    @api elementId;
    /** Repeat rows search the published question and emit their own row ID. */
    @api searchElementId;
    @api label;
    /** Blank or unset (an unauthored lookup) = the built-in "Search...". */
    @api
    get placeholder() {
        return this._placeholder || this._t('Final_Run_SearchPlaceholder');
    }
    set placeholder(value) {
        this._placeholder = value;
    }
    _placeholder;
    @api required = false;
    @api disabled = false;
    @api readOnly = false;
    /** A site guest who may not search this lookup (no "Allow guests"):
     *  shows a note instead of a search box that can only say "no matches". */
    @api guestBlocked = false;

    /** Identifies the published config the server should compile. */
    @api formId;
    @api versionId;
    /** The Studio preview: the draft's lookupConfig, searched as it stands
     *  (there is no published version to read it from yet). */
    @api previewConfig;

    /** Answers the server resolves `$field.<id>` tokens against. */
    @api answers;

    /** Parent-supplied message when the held record no longer qualifies. */
    @api validationError;
    /** Shows that message without a screen reader reading it out at once. */
    @api quietError = false;
    /** The question's visible instructions, read with the search box. */
    @api instructions;

    /** Filter at pick time, restored when the viewer remounts this question. */
    @api savedFilterKey;

    /**
     * A fingerprint of the answers this lookup filters on. When it changes
     * while a record is still held, that record may no longer qualify.
     *
     * We do NOT clear the selection. The respondent chose it deliberately, and
     * deleting their work to spare them a correction is the rude version. We
     * mark it, say why, and let the submit gate do the rest.
     */
    @api
    get filterKey() {
        return this._filterKey;
    }
    set filterKey(next) {
        const value = next || '';
        const had = this._filterKeySeen;
        const changed = had && value !== this._filterKey;
        this._filterKey = value;
        this._filterKeySeen = true;
        if (!had && this._value) {
            this._selectionFilterKey = value;
        } else if (changed && this._value) {
            this._markStale(value !== this._selectionFilterKey);
        } else if (changed && this.term) {
            this.results = [];
            this._queueSearch();
        }
    }

    _filterKey = '';
    _filterKeySeen = false;
    _selectionFilterKey;
    _stale = false;

    _value = null;
    _displayLabel = '';

    term = '';
    results = [];
    open = false;
    loading = false;
    activeIndex = -1;
    searched = false;

    _debounce;
    _generation = 0;
    _pendingActive = false;
    _restoringFilter = true;

    // ------------------------------------------------------------- value i/o

    @api
    get value() {
        return this._value;
    }
    set value(next) {
        const v = next || null;
        if (v !== this._value) {
            this._value = v;
            this._selectionFilterKey = v ? this._filterKey : undefined;
            this._resetSearch();
            if (!v) {
                this._displayLabel = '';
            }
            this._markStale(false);
        }
    }

    /** Caller-resolved name for a value it restored from a saved record. */
    @api
    get displayLabel() {
        return this._displayLabel;
    }
    set displayLabel(next) {
        this._displayLabel = next || '';
    }

    /** While a record is held there is no search box, only the chosen
     *  record and its clear button — and a lookup marked for a fix always
     *  holds one, so the clear button takes the cursor then. */
    @api
    focus(options) {
        const target =
            this.template.querySelector('.fl-input') ||
            this.template.querySelector('.fl-clear');
        if (target) {
            target.focus(options);
        }
    }

    @api
    clearSelection() {
        // Imperative clears do NOT emit. Events mean the user did something;
        // a synthetic one here would loop straight back through the parent.
        this._value = null;
        this._displayLabel = '';
        this._selectionFilterKey = undefined;
        this._stale = false;
        this._resetSearch();
    }

    disconnectedCallback() {
        this._float?.release();
        clearTimeout(this._debounce);
        this._generation += 1;
    }

    // ------------------------------------------------------------- rendering

    get hasSelection() {
        return Boolean(this._value);
    }

    get guestNoteText() {
        return this._t('Final_Run_LookupSignIn');
    }

    get showPill() {
        return (this.readOnly || this.disabled) && this.hasSelection;
    }

    get pillText() {
        return this._displayLabel || this._value || '';
    }

    get clearTitle() {
        return this.label
            ? this._t('Final_Run_ClearNamed', this.label)
            : this._t('Final_Run_ClearSelection');
    }

    get hasResults() {
        return this.results.length > 0;
    }

    get ariaExpanded() {
        return this.open ? 'true' : 'false';
    }

    get ariaInvalid() {
        return this.errorMessage ? 'true' : 'false';
    }

    get invalidAttr() {
        return this.errorMessage ? 'true' : 'false';
    }

    get listboxLabel() {
        return this.label
            ? this._t('Final_Run_ResultsNamed', this.label)
            : this._t('Final_Run_SearchResults');
    }

    get inputDescription() {
        return [
            this.instructions && 'instructions',
            'status',
            this.errorMessage && 'lookup-error'
        ]
            .filter(Boolean)
            .join(' ');
    }

    get clearDescription() {
        return this.errorMessage ? 'lookup-error' : null;
    }

    get errorRole() {
        return this.quietError && this.validationError ? null : 'alert';
    }

    get errorMessage() {
        if (this.validationError) {
            return this.validationError;
        }
        return this._stale ? this.staleMessage : '';
    }

    get staleMessage() {
        const what = this._displayLabel || this._t('Final_Run_ThisSelection');
        return this._t('Final_Run_SelectionStale', what);
    }

    _markStale(stale) {
        // A lookup can remount on another screen while the viewer still
        // holds its error. Clearing or choosing must clear that error too.
        if (this._stale === stale && (stale || !this.validationError)) {
            return;
        }
        this._stale = stale;
        this.dispatchEvent(
            new CustomEvent('lookupinvalid', {
                detail: {
                    elementId: this.elementId,
                    invalid: stale,
                    message: stale ? this.staleMessage : ''
                },
                bubbles: true,
                composed: true
            })
        );
    }

    get emptyMessage() {
        if (this.loading) {
            return this._t('Final_Run_Searching');
        }
        return this.term.length < MIN_TERM
            ? this._t('Final_Run_TypeMore', MIN_TERM)
            : this._t('Final_Run_NoMatches');
    }

    /** What a screen reader is told after each search settles. */
    get statusText() {
        if (!this.open || this.loading) {
            return '';
        }
        if (!this.searched) {
            return '';
        }
        const n = this.results.length;
        if (n === 0) {
            return this._t('Final_Run_NoMatches');
        }
        return n === 1
            ? this._t('Final_Run_ResultOne')
            : this._t('Final_Run_ResultsMany', n);
    }

    renderedCallback() {
        if (this.contentSized) {
            this._float = this._float || floatTracker(this);
            this._float.update(this.template.querySelector('.fl-listbox'));
        }
        if (this._restoringFilter) {
            this._restoringFilter = false;
            if (this._value && this.savedFilterKey != null) {
                this._selectionFilterKey = this.savedFilterKey;
                this._markStale(this._filterKey !== this._selectionFilterKey);
            }
        }
        if (!this._pendingActive) {
            return;
        }
        this._pendingActive = false;
        const input = this.template.querySelector('.fl-input');
        if (!input) {
            return;
        }
        const active = this.template.querySelector('.fl-opt-active');
        if (active) {
            // LWC rewrites ids, so read the rendered one back rather than
            // guessing it — a stale idref silently breaks the announcement.
            input.setAttribute('aria-activedescendant', active.id);
            if (this.contentSized) {
                keepRowInList(
                    this.template.querySelector('.fl-listbox'),
                    active
                );
            } else if (active.scrollIntoView) {
                active.scrollIntoView({ block: 'nearest' });
            }
        } else {
            input.removeAttribute('aria-activedescendant');
        }
    }

    // ----------------------------------------------------------- interaction

    handleInput(event) {
        this.term = event.target.value || '';
        this.open = true;
        this._queueSearch();
    }

    _queueSearch() {
        this._generation += 1;
        this.activeIndex = -1;
        this._pendingActive = true;
        this.searched = false;
        clearTimeout(this._debounce);
        if (this.term.length < MIN_TERM) {
            this.results = [];
            this.loading = false;
            return;
        }
        this.loading = true;
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        this._debounce = setTimeout(() => this._run(), DEBOUNCE_MS);
    }

    handleFocus() {
        if (this.term.length >= MIN_TERM || this.results.length) {
            this.open = true;
        }
    }

    handleBlur() {
        // mousedown on an option fires before blur, so a click has already
        // been handled by the time we get here.
        this._close();
    }

    handleKeydown(event) {
        switch (event.key) {
            case 'ArrowDown':
                event.preventDefault();
                this._move(1);
                break;
            case 'ArrowUp':
                event.preventDefault();
                this._move(-1);
                break;
            case 'Home':
                if (this.open && this.hasResults) {
                    event.preventDefault();
                    this._setActive(0);
                }
                break;
            case 'End':
                if (this.open && this.hasResults) {
                    event.preventDefault();
                    this._setActive(this.results.length - 1);
                }
                break;
            case 'Enter':
                if (this.open && this.activeIndex >= 0) {
                    // Only swallow Enter when it is actually choosing an
                    // option, so it still submits the form otherwise.
                    event.preventDefault();
                    event.stopPropagation();
                    this._choose(this.results[this.activeIndex]);
                }
                break;
            case 'Escape':
                if (this.open) {
                    event.stopPropagation();
                    this._close();
                }
                break;
            default:
                break;
        }
    }

    handleOptionMouseDown(event) {
        // mousedown, not click: blur would close the list first and the click
        // would land on nothing.
        event.preventDefault();
        const id = event.currentTarget.dataset.id;
        this._choose(this.results.find((r) => r.id === id));
    }

    handleOptionHover(event) {
        const id = event.currentTarget.dataset.id;
        this._setActive(this.results.findIndex((r) => r.id === id));
    }

    handleClear() {
        this._markStale(false);
        this.clearSelection();
        this._emit(null, '');
        // Put the caret back where the user expects to keep typing.
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        setTimeout(() => this.focus(), 0);
    }

    // --------------------------------------------------------------- private

    async _run() {
        const generation = this._generation;
        const term = this.term;
        try {
            const answersJson = JSON.stringify(this.answers || {});
            const rows = this.previewConfig
                ? await searchPreview({
                      configJson: JSON.stringify(this.previewConfig),
                      term,
                      answersJson
                  })
                : await (IS_GUEST ? guestSearch : search)({
                      formId: this.formId || null,
                      versionId: this.versionId || null,
                      elementId: this.searchElementId || this.elementId,
                      term,
                      answersJson
                  });
            if (generation !== this._generation) {
                return; // a later keystroke already owns the field
            }
            this.results = (rows || []).map((r, i) => this._decorate(r, i, -1));
            this.activeIndex = -1;
        } catch {
            if (generation !== this._generation) {
                return;
            }
            // A failed search shows nothing rather than stale rows. Offering
            // results we can no longer stand behind is worse than none.
            this.results = [];
        } finally {
            if (generation === this._generation) {
                this.loading = false;
                this.searched = true;
                this._pendingActive = true;
            }
        }
    }

    _decorate(row, index, activeIndex) {
        const active = index === activeIndex;
        return {
            id: row.id,
            title: row.title,
            subtitle: row.subtitle,
            selected: active ? 'true' : 'false',
            optionClass: active ? 'fl-opt fl-opt-active' : 'fl-opt'
        };
    }

    _move(delta) {
        if (!this.open) {
            this.open = true;
            return;
        }
        if (!this.hasResults) {
            return;
        }
        const n = this.results.length;
        const from = this.activeIndex;
        // Wraps, because a list that silently stops moving feels broken.
        const next =
            from < 0 ? (delta > 0 ? 0 : n - 1) : (from + delta + n) % n;
        this._setActive(next);
    }

    _setActive(index) {
        if (index < 0 || index >= this.results.length) {
            return;
        }
        this.activeIndex = index;
        this.results = this.results.map((r, i) => this._decorate(r, i, index));
        this._pendingActive = true;
    }

    _choose(row) {
        if (!row) {
            return;
        }
        this._value = row.id;
        this._displayLabel = row.title;
        this._selectionFilterKey = this._filterKey;
        this._resetSearch();
        this._markStale(false);
        this._emit(row.id, row.title);
    }

    _resetSearch() {
        clearTimeout(this._debounce);
        this._generation += 1;
        this.term = '';
        this.results = [];
        this.loading = false;
        this.searched = false;
        this._close();
    }

    _close() {
        this.open = false;
        this.activeIndex = -1;
        this._pendingActive = true;
    }

    _emit(value, label) {
        this.dispatchEvent(
            new CustomEvent('lookupselection', {
                detail: {
                    elementId: this.elementId,
                    value,
                    filterKey: this._selectionFilterKey
                },
                bubbles: true,
                composed: true
            })
        );
        this.dispatchEvent(
            new CustomEvent('valuechange', {
                detail: { elementId: this.elementId, value, label },
                bubbles: true,
                composed: true
            })
        );
    }
}
