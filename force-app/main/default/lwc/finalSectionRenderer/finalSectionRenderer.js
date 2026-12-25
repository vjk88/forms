import { LightningElement, api } from 'lwc';
import { relayFormTarget, placeValidationTarget } from 'c/finalViewDestination';
import { repeatLimits, isAnswerable } from 'c/finalRepeatGroups';
import { t, questionText } from 'c/finalTranslate';
import { sectionIcon } from 'c/finalSectionIcon';

/**
 * finalSectionRenderer — one spec section: header, style treatment, field grid.
 *
 * Surface resolution (ARCH §3.1 rule 5 carve-out + §4.3 cascade):
 * preset class (CSS fallbacks decide) → --c-section-* tokens if the theme sets them
 * → this section's explicit `surface` values (inline style, wins over everything).
 *
 * Grid (BUILDER_SURFACES §7): columns 1–4; elements span per their `width`
 * (clamped to the column count); divider/spacer ALWAYS span every column.
 * `showHeader:false` hides the whole header; `collapsible` folds the grid
 * (initial state from `defaultCollapsed`).
 */

// The three values the Block style control writes. Theme-level Outline/Subtle
// looks arrive as --c-section-* TOKENS (engine SECTION_LOOKS), never as this
// class — the unreachable outline/subtle/flat class values were deleted
// 2026-07-18 (sweep DELETE ruling).
const KNOWN_STYLES = ['plain', 'card', 'boxed'];

/** `n:sectionId` unfolds already done. Module-level, so a section drawn
 *  again (page left and come back to) never re-opens on an old click. */
const unfoldDone = new Set();

/** Repeating-group focus: this component's own focus numbers (strings, so
 *  they can never collide with the viewer's numeric ones in the element
 *  renderer's once-only set), and the viewer's Add-button requests done. */
let repFocusSeq = 0;

/** A Table needs this much width, or the list draws as Cards: the first
 *  (name) column plus a usable width per question. */
const TABLE_NAME_WIDTH = 140;
const TABLE_COLUMN_WIDTH = 140;
/** An editable Table's # column: the number alone (3.5rem), or the number
 *  with a saved record's name (11rem); matches .rl-numcol in the CSS. */
const TABLE_NUM_WIDTH = 56;
const TABLE_NAMED_NUM_WIDTH = 176;
/** A cell that holds a control (an editable row) needs more room than text:
 *  a dropdown squeezed under 200px wraps its own value. */
const TABLE_EDIT_COLUMN_WIDTH = 200;
/** The × column: a 44px touch target plus its cell padding. */
const TABLE_ACTION_WIDTH = 68;
/** The last column when rows can be deleted: room for Cancel + Delete and
 *  "Will be deleted when you save" + Undo, wrapped (slice 3). */
const TABLE_DELETE_WIDTH = 200;
const repFocusDone = new Set();

/** Elements that always span the full grid regardless of width. */
const FULL_WIDTH_TYPES = new Set(['divider', 'spacer']);

// The Padding choice is written as an INLINE style, which outranks every
// stylesheet rule, so the narrow-form cap (--c-pad-cap: 12px on a phone, unset
// everywhere else) has to sit inside the value. `none` stays 0: a cap only
// ever shrinks a padding.
const PAD_CAP = 'var(--c-pad-cap, 9999px)';
const capped = (size) => `min(${size}, ${PAD_CAP})`;

const PAD_SCALE = {
    none: '0',
    sm: capped('var(--c-space-3)'),
    md: capped('var(--c-section-pad)'),
    lg: capped('var(--c-space-6)')
};

export default class FinalSectionRenderer extends LightningElement {
    _collapsed = false;
    _collapseInitFor = null;

    _section;
    @api
    get section() {
        return this._section;
    }
    set section(value) {
        // A repeating group is seeded from what the FORM has stored (the
        // viewer's `entries`), never from this component's own memory: when
        // it is first drawn (back from another page, its group shown again)
        // and when a different section or a new preview revision arrives.
        // While it stays drawn it keeps the in-progress typing itself, so a
        // new list with the same keys never overwrites a control mid-typing
        // (IMPL_PLAN_RELATED_RECORDS §3).
        const seedKey = `${value?.id}|${value?.previewRevision ?? ''}|${
            value?.listRevision ?? ''
        }`;
        if (
            value?.repeat &&
            (this.entryKeys === null || seedKey !== this._seededFor)
        ) {
            this._seed(value, seedKey);
        }
        this._section = value;
    }

    _seed(value, seedKey) {
        const sameGroup = this._seededFor?.split('|')[0] === value.id;
        this._seededFor = seedKey;
        let entries = value.entries;
        if (!Array.isArray(entries)) {
            // a host that predates the entries contract: `min` blank entries
            const min = repeatLimits(value.repeat).min;
            entries = Array.from({ length: min }, (x, i) => ({
                key: `en_${i}`,
                values: {}
            }));
        }
        this.entryKeys = entries.map((e) => e.key);
        this._entryValues = Object.fromEntries(
            entries.map((e) => [e.key, { ...(e.values || {}) }])
        );
        // The counter travels with the entries, so a removed key is never
        // handed out again; a preview revision of the same group never
        // lowers it.
        const seq = Number(value.nextEntrySeq);
        const given = Number.isInteger(seq) ? seq : entries.length;
        this._entrySeq = sameGroup ? Math.max(given, this._entrySeq) : given;
    }

    get sec() {
        return this.section || {};
    }

    get sectionClass() {
        const style = (this.sec.style || 'card').toLowerCase();
        const base = `section style-${KNOWN_STYLES.includes(style) ? style : 'card'}`;
        // a related section (repeat group / related list) draws without the
        // section box: its rows are the structure (owner 2026-11-13)
        const related = this.isRepeat ? `${base} sec-related` : base;
        // Section style: Plain — stamped by the viewer, nothing painted so
        // nothing inset (an authored Padding is inline and still wins)
        const folded = this.showBody ? '' : ' sec-folded';
        const flat = this.sec.flat ? `${related} sec-flat${folded}` : related;
        // conversational scale — stamped by the viewer's one-per-screen split
        return this.sec.convo ? `${flat} sec-convo` : flat;
    }

    get surfaceStyle() {
        const surface = this.sec.surface || {};
        const parts = [];
        if (surface.bg) {
            parts.push(`background: ${surface.bg}`);
        }
        if (surface.border) {
            parts.push(`border: ${surface.border}`);
        }
        if (surface.shadow) {
            parts.push(`box-shadow: ${surface.shadow}`);
        }
        if (surface.padding && PAD_SCALE[surface.padding]) {
            parts.push(`padding: ${PAD_SCALE[surface.padding]}`);
        }
        // its own focus treatment, computed by the viewer from this
        // background (IMPL_PLAN_FOCUS_CONTRAST v5 §6)
        if (this.sec.focusStyle) {
            parts.push(this.sec.focusStyle);
        }
        // and its own readable text colours (IMPL_PLAN_TEXT_CONTRAST §4.2)
        if (this.sec.textStyle) {
            parts.push(this.sec.textStyle);
        }
        return parts.join('; ');
    }

    get columns() {
        return [1, 2, 3, 4].includes(this.sec.columns) ? this.sec.columns : 1;
    }

    get gridClass() {
        return `grid cols-${this.columns}`;
    }

    _gridFor(elements, idSuffix) {
        const cols = this.columns;
        return (elements || []).map((el) => {
            let span = 1;
            if (FULL_WIDTH_TYPES.has(el.type)) {
                span = cols;
            } else {
                span = Math.min(Math.max(Number(el.width) || 1, 1), cols);
            }
            return {
                el: idSuffix ? { ...el, id: `${el.id}::${idSuffix}` } : el,
                spanStyle: cols > 1 ? `grid-column: span ${span}` : ''
            };
        });
    }

    /** Each element with its grid-column span resolved (width clamped to
     *  the column count; full-width types take the whole row). */
    get gridElements() {
        const grid = this._gridFor(this.sec.elements, null);
        for (const line of this.sec.previewHidden || []) {
            grid.splice(line.index, 0, {
                el: { id: 'why-' + line.id },
                explanation: line.text
            });
        }
        return grid;
    }

    // ---- repeatable sections (schema §4.1 — defined once, instantiated
    // at runtime; entries answer as ONE consolidated value) ----

    /** Entry keys are LOCAL state (reactive), seeded from the viewer's
     *  `entries`; values live off-render. The consolidated answer rides the
     *  ordinary valuechange chain as elementId `repeat:{sectionId}` → the §8
     *  entries array, plus `keys`, `nextEntrySeq` and `change`
     *  (IMPL_PLAN_RELATED_RECORDS §3) — no new event plumbing through the
     *  seven navs, which forward `detail` whole. */
    entryKeys = null;
    _entrySeq = 0;
    _entryValues = {};
    _seededFor = null;
    /** Focus to place after this render: { key } (new entry) or 'add'. */
    _pendingFocus = null;

    get isRepeat() {
        return Boolean(this.sec.repeat);
    }

    get repeatCfg() {
        return this.sec.repeat || {};
    }

    /** The limits the viewer checked ({ min, max }, max never above 50). */
    get limits() {
        return this.sec.repeatLimits || repeatLimits(this.repeatCfg);
    }

    get minEntries() {
        return this.limits.min;
    }

    _currentKeys() {
        return this.entryKeys || [];
    }

    _entryTitle(index) {
        return (this.repeatCfg.entryLabel || t('Final_Run_EntryDefault'))
            .split('{index}')
            .join(String(index + 1));
    }

    /** "Remove Case 2". A title without {index} ("Case") would give every
     *  × the same name, so the number is added for screen readers. */
    _removeName(index, title) {
        const numbered = (
            this.repeatCfg.entryLabel || t('Final_Run_EntryDefault')
        ).includes('{index}');
        return `${this.removeTitle} ${title}${numbered ? '' : ` ${index + 1}`}`;
    }

    /** Built-in words the template shows (Custom Labels). */
    _t(name, ...args) {
        return questionText(this.repeatCfg.questionLabels, name, ...args);
    }

    get labels() {
        return {
            expandCollapse: t('Final_Run_ExpandCollapse'),
            tryAgain: this._t('Final_Run_TryAgain'),
            noValue: this._t('Final_Run_NoValue'),
            viewAll: this._t('Final_Run_ViewAll'),
            row: this._t('Final_Run_Row'),
            required: this._t('Final_Run_Required'),
            actions: this._t('Final_Run_Actions'),
            newTag: this._t('Final_Run_New'),
            viewOnly: this._t('Final_Run_ViewOnly'),
            open: this._t('Final_Run_Open')
        };
    }

    get repeatEntries() {
        const keys = this._currentKeys();
        const byKey = new Map((this.sec.entries || []).map((e) => [e.key, e]));
        const canRemove = keys.length > this.minEntries;
        const pending = this._pendingFocus;
        let newIndex = 0;
        return keys.map((key, i) => {
            const info = byKey.get(key) || {};
            const hidden = new Set(info.hidden || []);
            const errors = info.errors || {};
            const values = this._entryValues[key] || {};
            // a row loaded on a record page (Part 2 slice 2) is named by its
            // record; new rows keep the builder's "Case {index}"
            const ex = info.existing || null;
            const locked = new Set(ex ? ex.locked || [] : []);
            const editable = !ex || ex.canEdit;
            // next to loaded records, a new row says it is new
            const thisNew = ex ? -1 : newIndex++;
            const label = ex
                ? ex.name
                : this._hasLoadedRows
                  ? this._t('Final_Run_NewEntry', this._entryTitle(thisNew))
                  : this._entryTitle(thisNew);
            const rowErrors = (errors.__row || []).slice();
            // The new entry's first question takes the cursor after Add.
            const addFocus =
                pending && pending.key === key
                    ? (this.sec.elements || []).find(
                          (el) => !hidden.has(el.id) && isAnswerable(el)
                      )
                    : null;
            const elements = (this.sec.elements || [])
                .filter((el) => !hidden.has(el.id))
                .map((el) => {
                    // every question is handed the answer the form holds,
                    // so what shows is what will be sent
                    let e = { ...el, value: values[el.id] };
                    // what this person may not change shows, but can't be
                    // typed into (sharing, field access, the link)
                    if (ex && (!editable || locked.has(el.id) || ex.deleted)) {
                        e = { ...e, readOnly: true };
                    }
                    if (e.lookup) {
                        e.lookup = {
                            ...e.lookup,
                            ...(info.lookups || {})[el.id],
                            searchElementId: el.id,
                            displayLabel: ex ? (ex.labels || {})[el.id] : ''
                        };
                    }
                    if (errors[el.id] && errors[el.id].length) {
                        e = {
                            ...e,
                            errors: errors[el.id],
                            blockedClick: this.sec.blockedClick
                        };
                    }
                    if (
                        info.focus &&
                        info.focus.elementId === el.id &&
                        this._layoutReady
                    ) {
                        e = {
                            ...e,
                            focusRequest: info.focus.n,
                            contentSized: this.sec.contentSized,
                            inlineIfVisible: this.sec.inlineIfVisible
                        };
                    } else if (addFocus && addFocus.id === el.id) {
                        e = { ...e, focusRequest: pending.n };
                    }
                    return e;
                });
            const cellsByEl = new Map(elements.map((e) => [e.id, e]));
            // a Table numbers its rows (owner 2026-11-14): a saved record keeps
            // its name beside the number, a new row is "Contact 3" to a
            // screen reader
            const rowName = ex ? ex.name : this._newRowName(i);
            const asTable = this.showEntryTable;
            return {
                key,
                label,
                num: i + 1,
                tableName: ex ? ex.name : '',
                newTag: !ex && this._hasLoadedRows,
                // a loaded record isn't removed with × (delete is slice 3)
                canRemove: ex ? false : canRemove,
                removeLabel: asTable
                    ? `${this.removeTitle} ${rowName}`
                    : this._removeName(ex ? i : thisNew, label),
                viewOnly: Boolean(ex && !editable),
                viewOnlySr: ex
                    ? `. ${this._t('Final_Run_ViewOnlySr', this.entriesNameLabel)}`
                    : '',
                rowErrors,
                hasRowErrors: rowErrors.length > 0,
                nameClass: ex
                    ? `rep-entry-label rl-card-name${ex.deleted ? ' rl-gone' : ''}`
                    : 'rep-entry-label',
                // delete (slice 3): offered where the list allows it and
                // Salesforce lets this person delete the record
                canDelete: Boolean(ex && ex.canDelete),
                deleted: Boolean(ex && ex.deleted),
                noun: ex ? ex.noun : '',
                recordName: ex ? ex.name : '',
                rowClass: `rep-entry${ex && ex.deleted ? ' rl-row-gone' : ''}${
                    rowErrors.length ? ' rl-has-err' : ''
                }`,
                errKey: `${key}::err`,
                // the error line is tied to its row for screen readers
                errPrefix: `${rowName}: `,
                href: ex ? ex.href : null,
                openSr: ex ? ex.openSr : '',
                isNew: !ex,
                elements: this._gridFor(elements, key),
                // the Table's cells: one per question, empty when hidden
                tableCells: this.tableQuestions.map((q) => {
                    const el = cellsByEl.get(q.id);
                    return {
                        key: q.id,
                        // hidden label, but the input's own name says which
                        // row: "Priority, 00001026"
                        el: el
                            ? {
                                  ...el,
                                  id: `${el.id}::${key}`,
                                  label: `${el.label || ''}, ${rowName}`,
                                  labelPosition: 'hidden'
                              }
                            : null
                    };
                })
            };
        });
    }

    /** The Table's columns: the group's questions, in the builder's order;
     *  a required one marks its header, since the cells hide their labels. */
    get tableQuestions() {
        return (this.sec.elements || [])
            .filter((el) => isAnswerable(el))
            .map((el) => ({
                ...el,
                isRequired:
                    Boolean(el.required) ||
                    (el.validation || []).some((v) => v.type === 'required')
            }));
    }

    /** Read after a required column's name (a template drops a leading
     *  space, so it is built here). */
    get requiredSr() {
        return ` ${this._t('Final_Run_Required')}`;
    }

    get _hasLoadedRows() {
        return (this.sec.entries || []).some((e) => e.existing);
    }

    /** Entries drawn as a Table: chosen, and measured to fit. */
    get showEntryTable() {
        return this.repeatCfg.style === 'table' && this.tableFits;
    }

    get entriesNameLabel() {
        return this.sec.listNoun || this.repeatCfg.childObject || '';
    }

    /** A new Table row's name for screen readers ("Contact 3"): the object's
     *  label on a record page; else the Studio's "Contact {index}" title;
     *  never an API name like Job_Application__c. */
    _newRowName(i) {
        if (this.sec.listNoun) {
            return this._t('Final_Run_NameN', this.sec.listNoun, i + 1);
        }
        if ((this.repeatCfg.entryLabel || '').includes('{index}')) {
            return this._entryTitle(i);
        }
        return this._t('Final_Run_RowN', i + 1);
    }

    /** The Table's first column: just the row number, or wider when saved
     *  records show their names beside it. */
    get numColClass() {
        return this._hasLoadedRows ? 'rl-numcol rl-numcol-named' : 'rl-numcol';
    }

    /** Spoken between the row number and what follows ("1, 00001026"), so
     *  a screen reader never reads "100001026"; a template drops the space. */
    get rowSep() {
        return ', ';
    }

    /** Every column, for a row-wide error line under its row. */
    get tableColCount() {
        return this.tableQuestions.length + 2;
    }

    get listMore() {
        return this.sec.listMore || '';
    }

    get listMoreHref() {
        return this.sec.listMoreHref || null;
    }

    get showAdd() {
        return this._currentKeys().length < this.limits.max;
    }

    get addLabel() {
        return this.repeatCfg.addLabel || t('Final_Run_AddAnother');
    }

    get removeTitle() {
        return this.repeatCfg.removeLabel || t('Final_Run_RemoveEntry');
    }

    get headingTabIndex() {
        return this.isRepeat ? '-1' : null;
    }

    get minimumDescription() {
        return this.minMessage ? 'repeat-minimum' : null;
    }

    get minMessage() {
        return this.sec.minMessage || '';
    }

    // ---- related list on a record page (Part 2, slice 1: read-only) ----

    get list() {
        return this.sec.list || null;
    }

    /** Read after a link's own words; built here because a template
     *  drops the space at the start of an element's text. */
    get newTabText() {
        return ` ${this._t('Final_Run_OpensNewTab')}`;
    }

    /** The Studio preview's line for a read-only list. */
    get listNote() {
        return this.sec.listNote || '';
    }

    /** Measured, never guessed: does a column per question fit here? */
    tableFits = false;
    _tableMeasured = false;

    // A newly opened accordion first mounts cards. Do not consume a
    // correction on a card that the width measurement will replace.
    get _layoutReady() {
        return this.repeatCfg.style !== 'table' || this._tableMeasured;
    }

    /** Table when the builder chose it AND it fits this component's own
     *  width; Cards otherwise (a phone, a narrow column, many questions). */
    get showTable() {
        return this.repeatCfg.style === 'table' && this.tableFits;
    }

    _measureTable() {
        if (!this.isRepeat || this.repeatCfg.style !== 'table') {
            return;
        }
        // watched only here, for a list drawn as a Table: no other section
        // pays for an observer
        if (!this._resize && typeof ResizeObserver === 'function') {
            this._resize = new ResizeObserver(() => this._measureTable());
            this._resize.observe(this.template.host);
        }
        const width = this.template.host.getBoundingClientRect().width;
        const needed = this.list
            ? TABLE_NAME_WIDTH + TABLE_COLUMN_WIDTH * this.list.columns.length
            : (this._hasLoadedRows ? TABLE_NAMED_NUM_WIDTH : TABLE_NUM_WIDTH) +
              TABLE_EDIT_COLUMN_WIDTH * this.tableQuestions.length +
              (this._anyDeletable ? TABLE_DELETE_WIDTH : TABLE_ACTION_WIDTH);
        this._tableMeasured = true;
        const fits = width >= needed;
        if (fits !== this.tableFits) {
            this.tableFits = fits;
        }
    }

    disconnectedCallback() {
        this._cancelFocus?.();
        if (this._resize) {
            this._resize.disconnect();
            this._resize = null;
        }
    }

    /** Rows here may offer delete: the table's last column needs room for
     *  the warning and Undo (slice 3). */
    get _anyDeletable() {
        return (this.sec.entries || []).some(
            (e) => e.existing && e.existing.canDelete
        );
    }

    get actCellClass() {
        return this._anyDeletable ? 'rl-act rl-act-wide' : 'rl-act';
    }

    /** A row's delete was confirmed or undone (c-final-row-delete). */
    handleRowDelete(event) {
        event.stopPropagation();
        this.dispatchEvent(
            new CustomEvent('relatedrowdelete', {
                bubbles: true,
                composed: true,
                detail: {
                    sectionId: this.sec.id,
                    key: event.detail.key,
                    deleted: event.detail.deleted
                }
            })
        );
    }

    handleListRetry() {
        // the button goes away on click: keep the cursor on the list
        const box = this.template.querySelector('.rl');
        if (box) {
            box.focus();
        }
        this.dispatchEvent(
            new CustomEvent('relatedlistretry', {
                bubbles: true,
                composed: true,
                detail: { sectionId: this.sec.id }
            })
        );
    }

    handleAddEntry() {
        if (!this.showAdd) {
            return;
        }
        const key = `en_${this._entrySeq}`;
        this._entrySeq += 1;
        this.entryKeys = [...this._currentKeys(), key];
        repFocusSeq += 1;
        this._pendingFocus = { key, n: `rep:${repFocusSeq}` };
        this._dispatchRepeat({ kind: 'add', key });
    }

    handleRemoveEntry(event) {
        const key = event.currentTarget.dataset.key;
        this.entryKeys = this._currentKeys().filter((k) => k !== key);
        delete this._entryValues[key];
        this._pendingFocus = 'add';
        this._dispatchRepeat({ kind: 'remove', key });
    }

    _dispatchRepeat(change) {
        const keys = [...this._currentKeys()];
        const entries = keys.map((key) => ({ ...this._entryValues[key] }));
        this.dispatchEvent(
            new CustomEvent('valuechange', {
                detail: {
                    elementId: `repeat:${this.sec.id}`,
                    value: entries,
                    keys,
                    nextEntrySeq: this._entrySeq,
                    change
                }
            })
        );
    }

    /** Puts the cursor where the last Add / × / blocked click asked. */
    _placeRepeatFocus() {
        const pending = this._pendingFocus;
        if (pending === 'add') {
            this._pendingFocus = null;
            this._focusAdd();
        } else if (pending && pending.key) {
            // the element renderer takes `focusRequest` itself; with no
            // question to take it, the Add button does
            const entry = this.repeatEntries.find((e) => e.key === pending.key);
            this._pendingFocus = null;
            if (!entry || !entry.elements.some((g) => g.el.focusRequest)) {
                this._focusAdd();
            }
        }
        // The viewer's fallback for a minimum it can't point inside an
        // entry: Add, then the heading or the message for a hidden title.
        const n = this.sec.focusAdd;
        const key = `${n}:${this.sec.id}`;
        if (n && !repFocusDone.has(key)) {
            repFocusDone.add(key);
            const heading =
                !this.headersHidden &&
                !this.sec.titleRepeatsPage &&
                this.template.querySelector('.sec-title');
            const target =
                this.template.querySelector('.rep-add') ||
                heading ||
                this.template.querySelector('.rep-entries > .rep-min');
            this._cancelFocus?.();
            if (target)
                this._cancelFocus = placeValidationTarget(
                    this,
                    target,
                    target,
                    n,
                    this.sec,
                    () => this.sec.focusAdd === n
                );
        }
    }

    _focusAdd() {
        const add = this.template.querySelector('.rep-add');
        if (add) {
            add.focus();
            return;
        }
        const head = this.template.querySelector('.sec-head, .rep-entries');
        if (head && typeof head.scrollIntoView === 'function') {
            head.scrollIntoView({ block: 'center', inline: 'nearest' });
        }
    }

    get hasHeader() {
        return (
            this.sec.showHeader !== false &&
            Boolean(this.sec.title || this.sec.description || this.headerIcon)
        );
    }

    /** The viewer marks a lone section whose title would repeat the page name the
     *  layout already shows (finalFormViewer/sectionTitleRepeat.js): 'always' when
     *  the name is on screen at every width, 'wide' while the navigation has room
     *  (the rail and the wizard strip drop their labels on a phone). The heading
     *  stays in the page for screen readers and is taken out of sight by CSS. */
    get headClass() {
        const mode = this.sec.titleRepeatsPage;
        return mode === 'always' || mode === 'wide'
            ? `sec-head sec-head-repeat-${mode}`
            : 'sec-head';
    }

    /** Only an icon the drawn set knows; an old pick ('utility:user') shows
     *  nothing and no longer keeps an empty header open. */
    get headerIcon() {
        return sectionIcon(this.sec.icon) ? this.sec.icon : null;
    }

    // ---- collapsible (legacy parity — initial state from the spec) ----

    /** Design-level "Section headers: Hide" (--c-sec-head-display: none).
     *  Read from computed style — the token rides the theme bag, so no prop
     *  carries it here. Reactive field + equality guard = one extra render
     *  at most, never a loop. */
    headersHidden = false;

    renderedCallback() {
        const spot = this.sec.previewSpot;
        if (spot && this._lastSpot !== spot.n) {
            this._lastSpot = spot.n;
            const nodes = [...this.template.querySelectorAll('[data-el-id]')];
            const field = nodes.find((node) => node.dataset.elId === spot.id);
            const target =
                field ||
                nodes.find((node) => node.dataset.elId === 'why-' + spot.id);
            target?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
            if (field) {
                const reduced = window.matchMedia?.(
                    '(prefers-reduced-motion: reduce)'
                ).matches;
                field.animate?.(
                    [
                        {
                            outline: '2px solid currentColor',
                            outlineOffset: '2px'
                        },
                        {
                            outline: reduced
                                ? '2px solid currentColor'
                                : '2px solid transparent',
                            outlineOffset: '2px'
                        }
                    ],
                    { duration: 1500 }
                );
            }
        }
        const hidden =
            getComputedStyle(this.template.host)
                .getPropertyValue('--c-sec-head-display')
                .trim() === 'none';
        if (hidden !== this.headersHidden) {
            this.headersHidden = hidden;
        }
        if (this.isRepeat) {
            const wasTable = this.tableFits;
            this._measureTable();
            if (wasTable === this.tableFits) this._placeRepeatFocus();
        }
    }

    get isCollapsible() {
        // headersHidden kills collapsibility outright (reviewer blocker B1,
        // 2026-07-31): the ONLY expander lives inside the display:none
        // header, so a defaultCollapsed section became a permanently
        // unreachable grey bar — required questions and all. Hidden headers
        // render their body expanded, exactly what the IMPL_PLAN promised.
        return (
            Boolean(this.sec.collapsible) &&
            this.hasHeader &&
            !this.headersHidden
        );
    }

    /** Re-init when a DIFFERENT section arrives (id change), never on
     *  re-renders of the same one — the visitor's fold state survives.
     *  One exception: a blocked click that found a red question in here
     *  (`unfoldRequest`) opens it, once per click, so every question the
     *  count by the button names can be seen. */
    get collapsed() {
        if (this._collapseInitFor !== this.sec.id) {
            this._collapseInitFor = this.sec.id;
            this._collapsed = Boolean(
                this.sec.collapsible && this.sec.defaultCollapsed
            );
        }
        const n = this.sec.unfoldRequest;
        const key = `${n}:${this.sec.id}`;
        if (n && !unfoldDone.has(key)) {
            unfoldDone.add(key);
            this._collapsed = false;
        }
        return this._collapsed;
    }

    get showBody() {
        return !this.isCollapsible || !this.collapsed;
    }

    get chevronIcon() {
        return this.collapsed ? 'utility:chevronright' : 'utility:chevrondown';
    }

    get toggleExpanded() {
        return String(!this.collapsed);
    }

    handleToggleCollapse() {
        // touch the getter first so init has run for this section
        const now = this.collapsed;
        this._collapsed = !now;
    }

    /** Re-emit the answer intent across this shadow boundary (catalog rule:
     *  plain non-composed events — every hop re-dispatches deliberately).
     *  Repeat entries fold their instanced answers into the section's ONE
     *  consolidated value instead. */
    handleTargetReady(event) {
        relayFormTarget(this, event.detail);
    }

    handleValueChange(event) {
        if (this.isRepeat) {
            const { elementId, value } = event.detail;
            const at = elementId.lastIndexOf('::');
            if (at > 0) {
                const elId = elementId.slice(0, at);
                const key = elementId.slice(at + 2);
                const values = this._entryValues[key] || {};
                values[elId] = value;
                this._entryValues[key] = values;
                this._dispatchRepeat({ kind: 'answer', key, elementId: elId });
                return;
            }
        }
        this.dispatchEvent(
            new CustomEvent('valuechange', { detail: event.detail })
        );
    }

    /**
     * Preview-click sync (P3): announce which element was clicked. COMPOSED
     * deliberately — this is the one hop-free event, because synthetic
     * shadow RETARGETS composedPath, so the viewer can never resolve the
     * clicked element from its own listener; only this component sees it.
     * Inert unless an authoring viewer upstream chooses to listen.
     */
    handleElementClick(event) {
        this.dispatchEvent(
            new CustomEvent('elementclick', {
                bubbles: true,
                composed: true,
                detail: { elementId: event.currentTarget.dataset.elId }
            })
        );
    }
}
