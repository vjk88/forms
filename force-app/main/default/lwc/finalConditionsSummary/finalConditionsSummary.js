import { LightningElement, api, wire } from 'lwc';
import { getObjectInfo } from 'lightning/uiObjectInfoApi';
import FinalConditionsModal from 'c/finalConditionsModal';
import { removedLabel, USER_EXTRAS } from 'c/finalRuleEditor';
import { labelForPath, typeForPath } from 'c/finalFieldPicker';
import { yesNoChoices } from 'c/finalChoiceLook';

/**
 * What a screen shows of its conditions (IMPL_PLAN_F2_SEARCH decision 19):
 * each condition spelled out in words, numbered so the logic line means
 * something, and Edit conditions — which opens the dialog. The old Form
 * Builder panel (propertyPanel.visibilityDisplay) did this with API names;
 * this uses the labels the author picked from.
 *
 * Emits `conditionschange` {value} only when the dialog is applied.
 * cs- prefixed classes (LEX leak rule).
 */

const OPERATOR_WORDS = {
    equals: 'equals',
    notEquals: 'does not equal',
    contains: 'contains',
    greaterThan: 'is greater than',
    lessThan: 'is less than',
    isBlank: 'is blank',
    isNotBlank: 'is not blank',
    lte: 'is at most',
    gte: 'is at least',
    in: 'is one of',
    nin: 'is not one of',
    includes: 'includes any of',
    excludes: 'excludes all of'
};

const NO_VALUE = new Set(['isBlank', 'isNotBlank']);
const LIST_OPERATORS = new Set(['in', 'nin', 'includes', 'excludes']);
const MAX_SHOWN = 5;

export function conditionType(el) {
    return el.type === 'yesNo'
        ? { type: 'yesNo', options: yesNoChoices(el.config) }
        : el.config?.inputType;
}

/**
 * One condition as a sentence. `labels` maps a source id or field path to
 * the label the author saw. `types` carries the input subtype or the native
 * Yes/No labels. A source that is gone reads "Removed question"
 * (or its field path on a record screen) — never an element id, never blank.
 */
export function describeCondition(
    rule,
    labels = new Map(),
    types = new Map(),
    isVisibility = true,
    answersOn = false,
    linkName = 'The record in the link'
) {
    const source = (rule && rule.source) || '';
    let subject = labels.get(source) || '';
    if (subject && source.startsWith('record:')) {
        subject = `Linked record › ${subject}`;
    }
    if (!subject) {
        // Gone from the form: never a raw element id, never blank.
        subject = source
            ? removedLabel(source, isVisibility)
            : '(no field chosen)';
    }
    const op = OPERATOR_WORDS[rule.operator] || rule.operator || '';
    if (NO_VALUE.has(rule.operator)) {
        return `${subject} ${op}`;
    }
    const raw = rule.value;
    const type = types.get(source);
    let shown;
    if (
        type?.type === 'yesNo' &&
        ['equals', 'notEquals'].includes(rule.operator)
    ) {
        const choice = type.options?.find(
            (o) => String(o.value) === String(raw)
        );
        // A legacy comparison with the literal text "Yes" will not match true.
        shown = choice
            ? '“' + choice.label + '”'
            : '“' + (raw ?? '') + '” (invalid choice)';
    } else if (type === 'checkbox' && (raw === 'true' || raw === 'false')) {
        shown = raw === 'true' ? 'True' : 'False';
    } else if (
        answersOn &&
        typeof raw === 'string' &&
        raw.startsWith('$field.')
    ) {
        // On the mapping screen a $field. value is a question's answer.
        shown = labels.has(raw)
            ? `the answer to “${labels.get(raw)}”`
            : 'the answer to a removed question';
    } else if (answersOn && raw === '$link.Id') {
        shown = `${linkName.charAt(0).toLowerCase()}${linkName.slice(1)}`;
    } else if (typeof raw === 'string' && raw.startsWith('$User.')) {
        shown = labels.get(raw) || `Current user › ${raw.slice(6)}`;
    } else if (typeof raw === 'string' && raw.startsWith('$record.')) {
        shown = labels.get(raw) || `This record › ${raw.slice(8)}`;
    } else if (LIST_OPERATORS.has(rule.operator)) {
        const items = Array.isArray(raw)
            ? raw
            : String(raw == null ? '' : raw)
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
        shown = items.map((v) => `“${v}”`).join(', ');
    } else {
        shown = `“${raw == null ? '' : raw}”`;
    }
    return `${subject} ${op} ${shown}`;
}

/** Every condition of a block as one line, joined the way they combine. */
export function describeConditions(when, labels, types) {
    const custom = when.logic === 'custom';
    const parts = when.rules.map((rule, i) => {
        const words = describeCondition(rule, labels, types);
        return custom ? i + 1 + '. ' + words : words;
    });
    return custom
        ? parts.join(' · ') + ' (' + when.customLogic + ')'
        : parts.join(when.logic === 'any' ? ' or ' : ' and ');
}

/** Shared by the authoring surfaces. Keep the respondent viewer free
 * of editor dependencies by passing only the finished sentences. */
export function visibilityDescriptions(spec) {
    const labels = new Map(),
        types = new Map(),
        owners = [];
    for (const page of spec?.pages || []) {
        owners.push(page);
        for (const sec of page.sections || []) {
            owners.push(sec);
            for (const el of sec.elements || []) {
                owners.push(el);
                labels.set(el.id, el.label || el.type);
                types.set(el.id, conditionType(el));
            }
        }
    }
    const sentences = {};
    for (const owner of owners) {
        const v = owner.visibility;
        if (!v?.rules?.length) continue;
        v.rules.forEach((r) => {
            const source = r.source || '';
            if (source.startsWith('record:'))
                labels.set(source, source.slice(7));
            if (source.startsWith('user:'))
                labels.set(source, 'Current user · ' + source.slice(5));
        });
        const when = describeConditions(v, labels, types);
        sentences[owner.id] =
            (v.action === 'hide' ? 'Hide when ' : 'Show when ') + when;
    }
    return sentences;
}

export default class FinalConditionsSummary extends LightningElement {
    /** The conditions, in the rule editor's shape ({action, logic, customLogic, rules}). */
    @api value;
    /** 'visibility' | 'lookup' | 'mapping' — see c/finalRuleEditor. */
    @api columns = 'visibility';
    @api sources = [];
    @api recordSources = [];
    @api sourceIndex;
    @api hostRepeatSectionId;
    @api noun = 'field';
    @api extraOperators;
    /** The objects the field picker searches — see c/finalRuleEditor. */
    @api fieldObject;
    /** Whether the form is public — user conditions say what that means. */
    @api isPublic = false;
    /** Lookup filters: may compare with the signed-in person (D55). */
    @api allowCurrentUser = false;
    /** After-submit outcomes: answers only, no Show/Hide. */
    @api answersOnly = false;
    /** A related list: rows may compare with this record's fields. */
    @api compareRecordObject;

    /** That object's Salesforce info, for its label (DEFERRED 62). */
    _compareInfo;

    @wire(getObjectInfo, { objectApiName: '$compareRecordObject' })
    wiredCompareInfo({ data }) {
        this._compareInfo = data || null;
    }

    /** "Job Application", not "Job_Application__c"; the API name until
     *  the label loads. */
    get compareRecordLabel() {
        return (
            (this._compareInfo && this._compareInfo.label) ||
            this.compareRecordObject
        );
    }
    /** The dialog's line above the conditions, when not the default. */
    @api logicHeading;
    /** Mapping screen: the questions a row may compare with (Task 7). */
    @api answerChoices = [];
    /** Mapping: the object the link carries; "" = no link choice. */
    @api linkLabel = '';
    /** How that record is named (freeform link vs the survey's record). */
    @api linkName = 'The record in the link';
    @api recordObject;
    /** The dialog's title and sentence. */
    @api label;
    @api description;
    /** Off while the fields it would offer are still loading. */
    @api disabled = false;

    _opening = false;

    get isVisibility() {
        return !this.columns || this.columns === 'visibility';
    }

    get rules() {
        return (
            (this.value &&
                Array.isArray(this.value.rules) &&
                this.value.rules) ||
            []
        );
    }

    get hasRules() {
        return this.rules.length > 0;
    }

    get showRules() {
        return this.hasRules;
    }

    get showEmpty() {
        return !this.hasRules;
    }

    get emptyText() {
        if (this.isMapping) {
            return 'No conditions yet. Add at least one that compares with an answer, like Email equals the answer to “Your email”.';
        }
        if (this.answersOnly) {
            return 'No conditions yet';
        }
        return this.isVisibility ? 'Always shown' : 'No conditions';
    }

    get isMapping() {
        return this.columns === 'mapping';
    }

    get heading() {
        if (this.isMapping) {
            // The step already says "Find an existing Contact where" — only
            // how several conditions combine is left to say.
            if (this.rules.length === 1) {
                return '';
            }
            const how = (this.value && this.value.logic) || 'all';
            if (how === 'any') {
                return 'Any of these:';
            }
            return how === 'custom' ? 'Matching this logic:' : 'All of these:';
        }
        const visibilityLead =
            this.value && this.value.action === 'hide'
                ? 'Hide when'
                : 'Show when';
        const answersLead = this.answersOnly ? 'Use when' : visibilityLead;
        const lead = this.isVisibility ? answersLead : 'Only records where';
        if (this.rules.length === 1) {
            return `${lead}:`;
        }
        const logic = (this.value && this.value.logic) || 'all';
        if (logic === 'any') {
            return `${lead} any is met:`;
        }
        if (logic === 'custom') {
            return `${lead} custom logic is met:`;
        }
        return `${lead} all are met:`;
    }

    get _labels() {
        const map = new Map(Object.entries(this._pathLabels));
        // "$record." labels hold the field part only; the object's label
        // may arrive after them, so it's put in front here, at render
        map.forEach((label, key) => {
            if (key.startsWith('$record.')) {
                map.set(key, `This ${this.compareRecordLabel} › ${label}`);
            }
        });
        [...(this.sources || []), ...(this.recordSources || [])].forEach((s) =>
            map.set(s.id, s.label)
        );
        (this.answerChoices || []).forEach((a) =>
            map.set(`$field.${a.key}`, a.label)
        );
        return map;
    }

    /**
     * Labels for related fields ("Account › Industry"), which aren't in
     * `sources`: looked up through the field picker's session cache.
     */
    _pathLabels = {};
    _labelledFor = '';

    renderedCallback() {
        this._loadRecordTypes();
        const wanted = this.rules
            .flatMap((r) => [
                r.source || '',
                typeof r.value === 'string' && r.value.startsWith('$User.')
                    ? `user:${r.value.slice(6)}`
                    : '',
                typeof r.value === 'string' &&
                r.value.startsWith('$record.') &&
                this.compareRecordObject
                    ? r.value
                    : ''
            ])
            .filter(
                (s) =>
                    s.includes('.') ||
                    s.startsWith('user:') ||
                    s.startsWith('$record.') ||
                    // a Form's linked record has no pre-loaded field list
                    (s.startsWith('record:') &&
                        !(this.recordSources || []).some((r) => r.id === s))
            );
        const key = wanted.join('|');
        if (!wanted.length || key === this._labelledFor) {
            return;
        }
        this._labelledFor = key;
        Promise.all(
            wanted.map((source) => {
                if (source.startsWith('user:')) {
                    const extra = USER_EXTRAS.find((x) => x.value === source);
                    const named = extra
                        ? Promise.resolve(extra.label)
                        : labelForPath('User', source.slice(5));
                    // one label, keyed both ways: a user: source and a $User. value
                    return named.then((label) => [
                        source,
                        `Current user › ${label}`
                    ]);
                }
                if (source.startsWith('$record.')) {
                    return labelForPath(
                        this.compareRecordObject,
                        source.slice(8)
                    ).then((label) => [source, label]);
                }
                const isRecord = source.startsWith('record:');
                const objectApi = isRecord
                    ? this.recordObject
                    : this.fieldObject;
                const path = isRecord ? source.slice(7) : source;
                return labelForPath(objectApi, path).then((label) => [
                    source,
                    label
                ]);
            })
        ).then((pairs) => {
            const labels = Object.fromEntries(pairs);
            Object.keys(labels)
                .filter((k) => k.startsWith('user:'))
                .forEach((k) => {
                    labels[`$User.${k.slice(5)}`] = labels[k];
                });
            this._pathLabels = labels;
        });
    }

    /** Record screens: which conditions are on checkbox fields (True/False). */
    _checkboxPaths = {};
    _typedFor = '';

    _loadRecordTypes() {
        if (this.isVisibility || !this.fieldObject) {
            return;
        }
        const paths = this.rules
            .map((r) => r.source)
            .filter((s) => s && !s.startsWith('user:'));
        const key = `${this.fieldObject}|${paths.join('|')}`;
        if (!paths.length || key === this._typedFor) {
            return;
        }
        this._typedFor = key;
        Promise.all(
            paths.map((p) =>
                typeForPath(this.fieldObject, p).then((t) => [p, t])
            )
        ).then((pairs) => {
            if (key !== this._typedFor) {
                return; // an older request, answered late
            }
            const out = {};
            pairs.forEach(([p, t]) => {
                if (t === 'boolean') {
                    out[p] = true;
                }
            });
            this._checkboxPaths = out;
        });
    }

    get _types() {
        const map = new Map();
        Object.keys(this._checkboxPaths).forEach((p) => map.set(p, 'checkbox'));
        if (
            this.sourceIndex &&
            typeof this.sourceIndex.forEach === 'function'
        ) {
            this.sourceIndex.forEach((meta, id) =>
                map.set(id, meta?.type === 'yesNo' ? meta : meta?.inputType)
            );
        }
        return map;
    }

    get items() {
        const labels = this._labels;
        const types = this._types;
        return this.rules.slice(0, MAX_SHOWN).map((rule, i) => ({
            key: `c${i}`,
            number: i + 1,
            // One condition needs no number: nothing refers to it.
            showNumber: this.rules.length > 1,
            text: describeCondition(
                rule,
                labels,
                types,
                this.isVisibility,
                this.columns === 'mapping',
                this.linkName
            )
        }));
    }

    get moreText() {
        const more = this.rules.length - MAX_SHOWN;
        return more > 0 ? `+ ${more} more` : '';
    }

    get logicText() {
        return this.value &&
            this.value.logic === 'custom' &&
            this.value.customLogic
            ? this.isMapping
                ? this.value.customLogic
                : `Logic: ${this.value.customLogic}`
            : '';
    }

    get buttonLabel() {
        return this.hasRules ? 'Edit conditions' : 'Add conditions';
    }

    @api
    openEditor() {
        return this.handleEdit();
    }

    async handleEdit() {
        // One dialog per click, however fast the clicks.
        if (this._opening) {
            return;
        }
        this._opening = true;
        let result;
        try {
            result = await FinalConditionsModal.open({
                size: 'medium',
                label: this.label,
                description: this.description,
                columns: this.columns,
                value: this.value,
                sources: this.sources,
                recordSources: this.recordSources,
                sourceIndex: this.sourceIndex,
                hostRepeatSectionId: this.hostRepeatSectionId,
                noun: this.noun,
                extraOperators: this.extraOperators,
                fieldObject: this.fieldObject,
                isPublic: this.isPublic,
                allowCurrentUser: this.allowCurrentUser,
                answersOnly: this.answersOnly,
                compareRecordObject: this.compareRecordObject,
                logicHeading: this.logicHeading,
                answerChoices: this.answerChoices,
                linkLabel: this.linkLabel,
                linkName: this.linkName,
                recordObject: this.recordObject,
                startWithRow: !this.hasRules
            });
        } finally {
            this._opening = false;
        }
        if (result) {
            this.dispatchEvent(
                new CustomEvent('conditionschange', {
                    detail: { value: result.value }
                })
            );
        }
    }
}
