import { LightningElement, api } from 'lwc';
import {
    addLanguage,
    normalizeLanguage,
    removeLanguage,
    setTranslation,
    listTexts,
    translationProgress,
    translationStatus
} from 'c/finalTranslate';
import { answerQuestions, toDisplay, toStored } from 'c/finalTextAnswers';

/**
 * Translate shares the Studio shell and previews the current draft using
 * the same viewer as Build. Only translation edits change the draft.
 *
 * Every rule about texts, keys, fingerprints and status lives in
 * c/finalTranslate; this component only draws it and turns edits into a NEW
 * spec (`specchange` {spec}), which the Studio applies through its normal edit
 * path (undo, redo, autosave). A translation is committed on blur or after
 * the author stops typing for COMMIT_MS, never per keystroke.
 */

const COMMIT_MS = 500;
const LONG_SOURCE = 80;
const MAX_QUERY_ROWS = 2000;

// Offered only when the org's list could not be loaded.
const FALLBACK_CODES = [
    'fr',
    'de',
    'es',
    'it',
    'pt_BR',
    'nl_NL',
    'ja',
    'zh_CN',
    'ko',
    'sv'
];

const PILL = {
    done: { label: 'Done', cls: 'tr-pill tr-pill--done' },
    missing: { label: 'Missing', cls: 'tr-pill tr-pill--missing' },
    changed: { label: 'Check', cls: 'tr-pill tr-pill--check' }
};
const SYSTEM_PILL = {
    done: { label: 'Custom', cls: 'tr-pill tr-pill--done' },
    missing: { label: 'Default', cls: 'tr-pill tr-pill--missing' },
    changed: PILL.changed
};

/** The words of an HTML string, tags and common entities removed. */
function plainText(html) {
    return String(html === undefined || html === null ? '' : html)
        .replace(/<\/(p|div|li|h[1-6]|tr)>|<br\s*\/?>/gi, ' ')
        .replace(/<[^>]*>/g, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/&amp;/gi, '&')
        .replace(/\s+/g, ' ')
        .trim();
}

/** Which placeholders a translation must keep, and what may change in them. */
function namesOf(ids, answerNames) {
    return ids
        .map((id) => answerNames.get(id))
        .filter(Boolean)
        .map((name) => `{${name}}`)
        .join(', ');
}

/** Which answers a translation lost, or '' when it has them all. */
function lostLine(ids, answerNames) {
    if (!ids.length) return '';
    const names = namesOf(ids, answerNames) || 'An answer';
    return ids.length === 1
        ? `${names} is missing from this translation. Add it, or people won’t see it.`
        : `${names} are missing from this translation. Add them, or people won’t see them.`;
}

function keepHint(row, answerNames) {
    if (row.tokens) {
        return 'Keep ' + row.tokens.join(', ') + ' in the translation.';
    }
    const names = namesOf(row.answers, answerNames);
    if (!names) return '';
    return `Keep ${names} in the translation. Words after a bar can be translated.`;
}

function displayName(code) {
    try {
        const names = new Intl.DisplayNames(['en'], { type: 'language' });
        return names.of(String(code).replace('_', '-')) || code;
    } catch {
        return code;
    }
}

// Inline line icons use currentColor so Studio and forced-colors own contrast.
const GLYPHS = {
    header: 'M4 5h16v14H4z M4 10h16 M8 14h6',
    page: 'M6 3h8l5 5v13H6z M14 3v6h5 M9 13h7 M9 17h4',
    section: 'M4 4h16v6H4z M4 14h16v6H4z',
    question: 'M4 5h16v12H10l-5 4v-4H4z M8 9h8 M8 13h4',
    matrix: 'M3 4h18v16H3z M3 9h18 M3 14h18 M9 4v16 M15 4v16',
    choice: 'M3 7l2 2 4-5 M12 7h9 M3 16l2 2 4-5 M12 16h9',
    buttons: 'M4 5h16v11h-4 M8 16H4V5 M10 10l3 11 2-5 5-2z',
    done: 'M21 12a9 9 0 1 1-9-9 M8 11l4 4 9-10',
    settings:
        'M3 7h4m4 0h10 M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M3 17h10m4 0h4 M13 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0'
};

function describeGroup(row, spec) {
    const key = row.key;
    const title = row.group.title;
    let icon = 'header';
    let name = title;
    let type = '';
    if (row.advanced) {
        icon = 'settings';
        name = title.replace(/^Shared labels · /, '');
    } else if (key.startsWith('el:')) {
        const [, page, , section, , index] = row.path;
        const el = spec.pages[page].sections[section].elements[index];
        name = el.label || 'Untitled question';
        const matrix = el.type === 'matrix' || el.type === 'likert';
        const choice =
            el.type === 'yesNo' ||
            el.type === 'imageChoice' ||
            el.config?.options?.length;
        icon = matrix ? 'matrix' : choice ? 'choice' : 'question';
        type = matrix
            ? el.type === 'matrix'
                ? 'Matrix'
                : 'Likert'
            : choice
              ? 'Choice'
              : 'Question';
    } else if (key.startsWith('sec:')) {
        const [, page, , section] = row.path;
        icon = 'section';
        name = spec.pages[page].sections[section].title || 'Untitled section';
        type = 'Section';
    } else if (key.startsWith('page:')) icon = 'page';
    else if (/^(done\.|outcome:)/.test(key)) icon = 'done';
    else if (row.buttonLabel) icon = 'buttons';
    return { title, name, type, glyph: GLYPHS[icon], icon };
}

export default class FinalTranslatePane extends LightningElement {
    /** The form spec being edited (read only; edits go out as `specchange`). */
    @api
    get spec() {
        return this._spec;
    }
    set spec(value) {
        this._spec = value || null;
    }

    /** What the record fields inside text read as (DEFERRED 80). */
    @api recordFieldNames;

    /** The org's active languages: [{ code, label }]. */
    @api
    get languages() {
        return this._languages;
    }
    set languages(value) {
        this._languages = Array.isArray(value) ? value : [];
    }

    /** The language to show, kept by the Studio across the preview. */
    @api
    get selectedLanguage() {
        return this._selected;
    }
    set selectedLanguage(value) {
        this._selected = normalizeLanguage(value);
    }

    _spec = null;
    _languages = [];
    _selected = null;
    _announced = undefined;

    _filter = 'all';
    _advancedOpen = null;
    _folded = new Set();
    _lastKey;
    _focusKey;
    _preview = {};
    pickerOpen = false;
    searchOpen = false;
    phone = false;
    restart = 0;
    _limit = MAX_QUERY_ROWS;
    query = '';
    adding = false;
    confirmingRemove = false;

    _pending = new Map();
    /** Edits as typed, { shown, stored }, by language and text key. */
    _typed = new Map();
    _timer = null;
    _pinned = new Set();
    _pinRev = 0;
    _focusNext = null;
    // plain object: its properties change during render without re-rendering
    _cache = { key: null, vm: null };

    disconnectedCallback() {
        this._flush();
    }

    @api focusLanguage() {
        const picker = this.template.querySelector(
            '.tr-picker-button,.tr-add,.tr-add-combo'
        );
        picker?.scrollIntoView?.({ block: 'nearest' });
        picker?.focus();
    }
    renderedCallback() {
        const current = this.activeCode;
        if (current !== this._announced) {
            this._announced = current;
            this.dispatchEvent(
                new CustomEvent('languagechange', {
                    detail: {
                        code: current,
                        label: current ? this._nameOf(current) : ''
                    }
                })
            );
        }
        if (this._focusKey) {
            const key = this._focusKey;
            this._focusKey = null;
            const field = [
                ...this.template.querySelectorAll('[data-field]')
            ].find((node) => node.dataset.key === key);
            if (field) {
                field.focus();
                field.scrollIntoView?.({ block: 'center', inline: 'nearest' });
            }
        }
        if (this._focusNext) {
            const el = this.template.querySelector(this._focusNext);
            this._focusNext = null;
            if (el) {
                el.focus();
            }
        }
    }

    // ----- languages -----

    get defaultCode() {
        return normalizeLanguage(this._spec?.languages?.default) || 'en_US';
    }

    get otherCodes() {
        const def = this.defaultCode;
        const seen = new Set();
        const out = [];
        const available = this._spec?.languages?.available;
        (Array.isArray(available) ? available : []).forEach((raw) => {
            const code = normalizeLanguage(raw);
            if (code && code !== def && !seen.has(code)) {
                seen.add(code);
                out.push(code);
            }
        });
        return out;
    }

    /** The shown language: the picked one while it is still offered, else the
     *  first one, else none. */
    get activeCode() {
        const others = this.otherCodes;
        return others.includes(this._selected)
            ? this._selected
            : others[0] || null;
    }

    _nameOf(code) {
        const hit = this._languages.find(
            (l) => normalizeLanguage(l.code) === code || l.code === code
        );
        return (hit && hit.label) || displayName(code);
    }

    get addOptions() {
        const taken = new Set([this.defaultCode, ...this.otherCodes]);
        const source = this._languages.length
            ? this._languages.map((l) => ({
                  code: normalizeLanguage(l.code),
                  label: l.label
              }))
            : FALLBACK_CODES.map((code) => ({
                  code,
                  label: displayName(code)
              }));
        return source
            .filter((l) => l.code && !taken.has(l.code))
            .map((l) => ({ label: l.label, value: l.code }))
            .sort((a, b) => a.label.localeCompare(b.label));
    }

    // ----- the view model, rebuilt only when its inputs change -----

    get _vm() {
        const key = [
            this._spec,
            this.activeCode,
            this._filter,
            this.query,
            this._pinRev,
            this._limit,
            this._languages
        ];
        const cache = this._cache;
        if (cache.key && cache.key.every((k, i) => k === key[i])) {
            return cache.vm;
        }
        const vm = this._build();
        cache.key = key;
        cache.vm = vm;
        return vm;
    }

    _build() {
        const spec = this._spec;
        const code = this.activeCode;
        const cards = this.otherCodes.map((c) => {
            const p = translationProgress(spec, c);
            const pct = p.total ? Math.floor((p.done / p.total) * 100) : 0;
            return {
                code: c,
                name: this._nameOf(c),
                count: `${p.done} / ${p.total}`,
                pct,
                barStyle: `width: ${pct}%`,
                hasBar: p.total > 0,
                missingText: p.missing ? `${p.missing} missing` : '',
                changedText: [
                    p.changed > p.lost &&
                        `${p.changed - p.lost} changed in ${this.defaultName}`,
                    p.lost && `${p.lost} missing an answer`
                ]
                    .filter(Boolean)
                    .join(' · '),
                hasMissing: p.missing > 0,
                hasChanged: p.changed > 0,
                separator: p.missing > 0 && p.changed > 0,
                allDone: p.total > 0 && p.missing === 0 && p.changed === 0,
                cls: c === code ? 'tr-lang tr-lang--on' : 'tr-lang',
                current: c === code ? 'true' : 'false'
            };
        });
        const vm = {
            defaultCount: `${listTexts(spec || {}).filter((r) => !r.advanced).length} texts`,
            cards,
            active: cards.find((card) => card.code === code),
            counts: { all: 0, needs: 0, done: 0 },
            main: [],
            groups: [],
            advancedGroups: [],
            advancedCount: 0,
            emptyText: ''
        };
        if (!code || !spec) {
            return vm;
        }
        const all = translationStatus(spec, code);
        // answers inside text (#80) read as {First name} here too
        const questions = answerQuestions(spec, this.recordFieldNames);
        const answerNames = new Map(questions.map((x) => [x.id, x.name]));
        const counts = vm.counts;
        const filter = this._filter;
        const q = this.query.trim().toLowerCase();
        const name = this._nameOf(code);
        const byGroup = new Map();
        let shown = 0;
        all.forEach((row) => {
            // The status filters describe form content only. System labels
            // have their own disclosure and still participate in text search.
            if (!row.advanced) {
                const bucket = row.status === 'done' ? 'done' : 'needs';
                vm.main.push(row);
                counts.all++;
                counts[bucket]++;
                if (
                    filter !== 'all' &&
                    filter !== bucket &&
                    !this._pinned.has(row.key)
                )
                    return;
            }
            const rich = { rich: row.rich };
            const source = toDisplay(row.source, questions, rich);
            const typed = this._typed.get(`${code}|${row.key}`);
            // the editor's own words while they still say the same thing: a
            // rewritten value would move the cursor mid-typing
            const value =
                typed && typed.stored === row.translation
                    ? typed.shown
                    : toDisplay(row.translation, questions, rich);
            const sourcePlain = row.rich ? plainText(source) : source;
            const valuePlain = row.rich ? plainText(value) : value;
            if (
                q &&
                !sourcePlain.toLowerCase().includes(q) &&
                !valuePlain.toLowerCase().includes(q) &&
                !row.group.title.toLowerCase().includes(q) &&
                !row.kind.toLowerCase().includes(q) &&
                !(q === 'buttons' && row.buttonLabel)
            ) {
                return;
            }
            if (row.advanced) {
                vm.advancedCount++;
            } else {
                if (
                    shown >= this._limit &&
                    !row.buttonLabel &&
                    !this._pinned.has(row.key)
                ) {
                    vm.hasMore = true;
                    return;
                }
                shown += 1;
            }
            // A file question, for example, has both buttons and statuses.
            const id = (row.advanced ? 'a' : 'g') + row.group.order;
            let group = byGroup.get(id);
            if (!group) {
                group = {
                    id,
                    ...describeGroup(row, spec),
                    rows: [],
                    done: 0,
                    optional: row.advanced
                };
                byGroup.set(id, group);
                const groups = row.advanced ? vm.advancedGroups : vm.groups;
                groups.push(group);
            }
            if (row.status === 'done') group.done++;
            const pill = (row.advanced ? SYSTEM_PILL : PILL)[row.status];
            const long = !row.rich && row.source.length > LONG_SOURCE;
            group.rows.push({
                key: row.key,
                kind: row.kind,
                source: sourcePlain,
                isRich: row.rich,
                isLong: long,
                isPlain: !row.rich && !long,
                value,
                inputLabel: [name, row.kind, sourcePlain, pill.label].join(
                    ' · '
                ),
                state:
                    row.advanced && row.status === 'missing'
                        ? 'default'
                        : row.status,
                complete: row.status === 'done',
                check: row.status === 'changed',
                placeholder: row.advanced
                    ? 'Use default'
                    : 'Translate to ' + name,
                pillLabel: pill.label,
                pillClass: pill.cls,
                invalidTokens: row.invalidTokens,
                tokenHint: keepHint(row, answerNames),
                lostAnswer: lostLine(row.lostAnswers, answerNames),
                isChanged:
                    row.status === 'changed' &&
                    !row.invalidTokens &&
                    !row.lostAnswers.length
            });
        });
        vm.name = name;
        vm.onlySystemMatches = Boolean(
            q && !vm.groups.length && vm.advancedCount
        );
        vm.hasRows = vm.groups.length > 0 || vm.onlySystemMatches;
        vm.emptyText = q
            ? `No texts match “${this.query.trim()}”.`
            : this._emptyFor(filter, name, counts);
        vm.options = [
            { label: 'All', value: 'all' },
            { label: 'Needs work', value: 'needs' },
            { label: 'Done', value: 'done' }
        ].map((option) => ({
            ...option,
            count: counts[option.value],
            pressed: option.value === filter
        }));
        return vm;
    }

    _emptyFor(filter, name, counts) {
        if (counts.all === 0) {
            return 'This form has no text to translate yet. Add questions in Build.';
        }
        if (filter === 'needs') {
            return `Nothing needs work in ${name}.`;
        }
        return `Nothing is done in ${name} yet.`;
    }

    // ----- template getters -----

    get cards() {
        return this._vm.cards;
    }
    get defaultName() {
        return this._nameOf(this.defaultCode);
    }
    get defaultCount() {
        return this._vm.defaultCount;
    }
    get hasLanguage() {
        return Boolean(this.activeCode);
    }
    get noLanguage() {
        return !this.activeCode;
    }
    get heading() {
        return this._vm.name;
    }
    get removeLabel() {
        return `Remove ${this._vm.name}`;
    }
    get removeQuestion() {
        // Removing a language also removes its optional overrides.
        const n = translationStatus(this._spec, this.activeCode).filter(
            (r) => r.translation
        ).length;
        return `Remove ${this._vm.name} and its ${n} ${n === 1 ? 'translation' : 'translations'}?`;
    }
    get filterOptions() {
        return this._vm.options;
    }
    get progress() {
        return this._vm.active;
    }
    get hasMore() {
        return this._vm.hasMore;
    }
    get nextLabel() {
        if (this._vm.main.some((row) => row.status === 'missing'))
            return 'Next missing';
        return this._vm.counts.needs ? 'Next to check' : 'All done';
    }
    get editorLanguage() {
        return this.activeCode?.replace(/_/g, '-');
    }
    get previewFrames() {
        // Lock just the inline preview to the editor language. The expanded
        // Studio preview still includes the respondent language menu.
        if (this._preview.source !== this._spec) {
            this._preview.source = this._spec;
            this._preview.spec = this._spec && {
                ...this._spec,
                languages: { ...this._spec.languages, showSwitcher: false }
            };
        }
        return [{ key: this.restart, spec: this._preview.spec }];
    }
    get wide() {
        return !this.phone;
    }
    get pickerClosed() {
        return !this.pickerOpen && this.hasLanguage;
    }
    get searchClosed() {
        return !this.searchOpen && !this.query;
    }
    get advancedExpanded() {
        return this._advancedOpen ?? this._vm.onlySystemMatches;
    }
    get groups() {
        const { groups, advancedGroups, advancedCount } = this._vm;
        const render = (group) => {
            const expanded = !this._folded.has(group.id);
            const total = group.rows.length;
            return {
                ...group,
                expanded,
                total,
                complete: group.done === total,
                rows: expanded ? group.rows : []
            };
        };
        const main = groups.map(render);
        if (!advancedCount) return main;
        const disclosure = {
            id: 'advanced',
            hintId: 'tr-advanced-hint',
            disclosure: true,
            title: `Advanced · System labels (${advancedCount})`,
            rows: []
        };
        return [
            ...main,
            disclosure,
            ...(this.advancedExpanded ? advancedGroups.map(render) : [])
        ];
    }
    get noRows() {
        return !this._vm.hasRows;
    }
    get emptyText() {
        return this._vm.emptyText;
    }
    get canAdd() {
        return this.addOptions.length > 0;
    }
    get addPlaceholder() {
        return 'Pick a language';
    }

    // ----- the form's language menu -----

    /** On unless the author turned it off (absent = on). */
    get showSwitcher() {
        return this._spec?.languages?.showSwitcher !== false;
    }
    get switcherHint() {
        const names = [this.defaultCode, ...this.otherCodes].map((c) =>
            this._nameOf(c)
        );
        return `Respondents can switch between ${names.join(', ')}.`;
    }
    handleSwitcher(event) {
        if (!this._spec) {
            return;
        }
        this._flush();
        const checked = Boolean(event.detail && event.detail.checked);
        this._emit({
            ...this._spec,
            languages: { ...this._spec.languages, showSwitcher: checked }
        });
    }

    // ----- picking, adding, removing -----

    handleSelect(event) {
        this.closePicker();
        const code = event.currentTarget.dataset.code;
        if (code === this.activeCode) {
            return;
        }
        this._flush();
        this._selected = code;
        this._resetView();
    }

    _resetView() {
        this._filter = 'all';
        this._lastKey = null;
        this._limit = MAX_QUERY_ROWS;
        this._folded = new Set();
        this.searchOpen = false;
        this.adding = false;
        this._advancedOpen = null;
        this.query = '';
        this._pinned = new Set();
        this._pinRev += 1;
        this.confirmingRemove = false;
    }

    handleAddStart() {
        this._flush();
        this.adding = true;
        this._focusNext = '.tr-add-combo';
    }

    handleAddCancel() {
        this.adding = false;
        this._focusNext = '.tr-add';
    }

    handleAddPick(event) {
        const code = normalizeLanguage(event.detail.value);
        if (!code || !this._spec) {
            return;
        }
        this.adding = false;
        this._selected = code;
        this._resetView();
        this.closePicker();
        this._emit(addLanguage(this._spec, code));
    }

    handleRemoveStart() {
        this._flush();
        this.pickerOpen = false;
        this.confirmingRemove = true;
        this._focusNext = '.tr-ask-cancel';
    }

    handleRemoveCancel() {
        this.confirmingRemove = false;
        this._focusNext = '.tr-picker-button';
    }

    handleRemoveKeydown(event) {
        if (event.key === 'Escape') {
            event.stopPropagation();
            this.handleRemoveCancel();
        }
    }

    handleRemoveConfirm() {
        const code = this.activeCode;
        this.confirmingRemove = false;
        if (!code) {
            return;
        }
        this._selected = null;
        this._resetView();
        this._emit(removeLanguage(this._spec, code));
        this._focusNext =
            this.otherCodes.length > 1 ? '.tr-picker-button' : '.tr-add';
    }

    // ----- tools -----

    handlePicker() {
        this._flush();
        this.confirmingRemove = false;
        this.pickerOpen = !this.pickerOpen;
        this.adding = false;
        if (this.pickerOpen) this._focusNext = '.tr-lang--on';
    }
    closePicker() {
        this.pickerOpen = false;
        this.adding = false;
        this._focusNext = '.tr-picker-button';
    }
    handlePickerKey(event) {
        if (event.key === 'Escape' && this.pickerOpen) {
            event.stopPropagation();
            this.closePicker();
        }
    }
    handlePickerLeave(event) {
        if (
            this.pickerOpen &&
            event.relatedTarget &&
            !event.currentTarget.contains(event.relatedTarget)
        ) {
            this.pickerOpen = false;
            this.adding = false;
        }
    }
    handleDevice(event) {
        this.phone = event.currentTarget.dataset.device === 'phone';
    }
    handleRestart() {
        this.restart += 1;
    }
    handleMore() {
        this._limit += MAX_QUERY_ROWS;
    }
    handleFold(event) {
        this._flush();
        const id = event.currentTarget.dataset.group;
        const next = new Set(this._folded);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        this._folded = next;
    }
    handleToggleSearch() {
        if (this.searchClosed) {
            this.searchOpen = true;
            this._focusNext = '[data-id="search"]';
        } else {
            this.searchOpen = false;
            this._setQuery('');
            this._focusNext = '.tr-find';
        }
    }
    handleSearchKey(event) {
        if (event.key === 'Escape') {
            event.stopPropagation();
            this.handleToggleSearch();
        }
    }
    handleFieldFocus(event) {
        this._lastKey = event.currentTarget.dataset.key;
    }
    handleNext() {
        this._flush();
        const items = this._vm.main;
        const start = items.findIndex((item) => item.key === this._lastKey);
        const status = items.some((r) => r.status === 'missing')
            ? 'missing'
            : 'changed';
        const target =
            items.find((r, i) => i > start && r.status === status) ||
            items.find((r) => r.status === status);
        if (target) this._reveal(target);
    }
    handlePreviewSelect(event) {
        if (!this.hasLanguage || !event.detail?.elementId) return;
        this._flush();
        const prefix = 'el:' + event.detail.elementId + '.';
        const target = this._vm.main.find((row) => row.key.startsWith(prefix));
        if (target) this._reveal(target);
    }
    _reveal(row) {
        const bucket = row.status === 'done' ? 'done' : 'needs';
        if (this._filter !== bucket) this._filter = 'all';
        this.query = '';
        this._advancedOpen = null;
        this._folded = new Set(this._folded);
        this._folded.delete('g' + row.group.order);
        this._pinned.add(row.key);
        this._lastKey = row.key;
        this._focusKey = row.key;
        this._pinRev += 1;
    }

    handleAdvanced() {
        const open = this.advancedExpanded;
        this._flush();
        this._advancedOpen = !open;
    }

    handleFilter(event) {
        this._flush();
        this._filter = event.currentTarget.dataset.value;
        this._folded = new Set();
        this._limit = MAX_QUERY_ROWS;
        this._pinned = new Set();
        this._pinRev += 1;
    }

    handleSearch(event) {
        this._setQuery(event.target.value || '');
    }
    _setQuery(value) {
        this._flush();
        this.query = value;
        this._folded = new Set();
        this._limit = MAX_QUERY_ROWS;
        this._advancedOpen = null;
        this._pinned = new Set();
        this._pinRev += 1;
    }

    // ----- editing -----

    handleEdit(event) {
        const key = event.currentTarget.dataset.key;
        const rich = event.currentTarget.dataset.rich === 'true';
        let value =
            event.currentTarget.dataset.field === 'short'
                ? event.target.value
                : event.detail.value;
        value = value === undefined || value === null ? '' : String(value);
        if (rich && plainText(value) === '') {
            value = '';
        }
        const shown = value;
        value = toStored(
            value,
            answerQuestions(this._spec, this.recordFieldNames),
            { rich }
        );
        this._typed.set(`${this.activeCode}|${key}`, { shown, stored: value });
        this._pending.set(key, { lang: this.activeCode, value });
        clearTimeout(this._timer);
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        this._timer = setTimeout(() => this._flush(), COMMIT_MS);
    }

    handleBlur() {
        this._flush();
    }

    /** Mark a "Check" translation as still right: re-stamps its fingerprint. */
    handleStillCorrect(event) {
        const key = event.currentTarget.dataset.key;
        const lang = this.activeCode;
        const row = translationStatus(this._spec, lang).find(
            (r) => r.key === key
        );
        if (row) {
            this._pinned.add(key);
            this._pinRev += 1;
            this._emit(setTranslation(this._spec, lang, key, row.translation));
        }
    }

    _flush() {
        clearTimeout(this._timer);
        this._timer = null;
        if (!this._pending.size || !this._spec) {
            this._pending.clear();
            return;
        }
        const pending = [...this._pending.entries()];
        this._pending.clear();
        let next = this._spec;
        let changed = false;
        pending.forEach(([key, { lang, value }]) => {
            const current =
                (this._spec.translations &&
                    this._spec.translations[lang] &&
                    this._spec.translations[lang][key]) ||
                '';
            if (current === value) {
                return;
            }
            this._pinned.add(key);
            next = setTranslation(next, lang, key, value);
            changed = true;
        });
        if (changed) {
            this._pinRev += 1;
            // keep the flushed edit in the base for a change made right after
            this._spec = next;
            this._emit(next);
        }
    }

    _emit(spec) {
        this.dispatchEvent(new CustomEvent('specchange', { detail: { spec } }));
    }
}
