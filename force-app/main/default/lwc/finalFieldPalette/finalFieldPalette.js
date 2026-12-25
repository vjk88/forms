import { LightningElement, api, wire } from 'lwc';
import describeFields from '@salesforce/apex/FinalStudioController.describeFields';
import {
    PALETTE_FIELD_MIME,
    PALETTE_EL_MIME,
    PALETTE_REP_MIME,
    PALETTE_CELL_MIME,
    PALETTE_FILE_MIME,
    PALETTE_CALC_MIME
} from 'c/finalBuilderCanvas';
import { usesQuestions, usesMappingSteps, FREEFORM } from 'c/finalFormTypes';
import { isTextGuide } from 'c/finalNosyGuides';
import { isAnswerable } from 'c/finalRepeatGroups';

/** Survey question roster (SURVEY_PLAN §2.1 — S2 slice ships the scale
 *  family + open text/number; S3-S4 grow it). Click-add mints unbound
 *  elements; answers land in the answer store, so no describe, no dedupe. */
/** A calculated answer (#78): a question on Surveys and Freeform, a block on
 *  Forms, where it has no field (CALCULATED_ANSWERS_SPEC §11). */
const CALCULATED = {
    type: 'calculated',
    label: 'Calculated',
    icon: 'formula',
    title: 'An answer worked out from other answers with a formula, like a Salesforce formula field'
};

const QUESTIONS = [
    {
        type: 'nps',
        label: 'NPS',
        icon: 'gauge',
        title: 'Net Promoter Score — the 0–10 "would you recommend us?" row'
    },
    {
        type: 'rating',
        label: 'Rating',
        icon: 'favorite',
        title: 'Stars, hearts, or thumbs — a quick quality rating'
    },
    {
        type: 'scale',
        label: 'Opinion Scale',
        icon: 'opinion_scale',
        title: 'Numbered buttons — intensity on a 1–5/7/10 scale'
    },
    {
        type: 'emojiScale',
        label: 'Emoji Scale',
        icon: 'emoji',
        title: 'Smiley faces — sentiment at a glance'
    },
    {
        type: 'likert',
        label: 'Likert',
        icon: 'likert',
        title: 'The agree↔disagree scale, labeled chips'
    },
    {
        type: 'yesNo',
        label: 'Yes / No',
        icon: 'yes_no',
        title: 'Two big buttons — a binary answer'
    },
    {
        type: 'ranking',
        label: 'Ranking',
        icon: 'ranking',
        title: 'Drag (or arrow-key) items into preference order'
    },
    {
        type: 'matrix',
        label: 'Matrix',
        icon: 'table',
        title: 'Many statements, one shared scale — stacks on phones'
    },
    {
        type: 'imageChoice',
        label: 'Image Choice',
        icon: 'image_choice',
        title: 'Respondents answer by picking a picture'
    },
    {
        type: 'surveyShortText',
        label: 'Short Text',
        icon: 'text',
        title: 'Open-ended words, one line'
    },
    {
        type: 'surveyLongText',
        label: 'Long Text',
        icon: 'long_text',
        title: 'Open-ended words, a paragraph'
    },
    {
        type: 'surveyNumber',
        label: 'Number',
        icon: 'number_input',
        title: 'A typed number'
    },
    {
        type: 'questionAddress',
        label: 'Address',
        icon: 'location',
        title: 'A postal address, with optional address search'
    },
    CALCULATED
];

/** The FormStudio content roster (BUILDER_SURFACES §1, minus retired Hero) —
 *  blocks repeat freely (no ADDED dedupe). */
const BLOCKS = [
    {
        type: 'richText',
        label: 'Display text',
        icon: 'rich_text',
        title: 'Rich text — headings, paragraphs, links'
    },
    {
        type: 'image',
        label: 'Image',
        icon: 'image',
        title: 'An uploaded image'
    },
    {
        type: 'callout',
        label: 'Callout',
        icon: 'info',
        title: 'A highlighted info / success / warning / error message'
    },
    {
        type: 'divider',
        label: 'Divider',
        icon: 'divider',
        title: 'A horizontal rule between content'
    },
    {
        type: 'spacer',
        label: 'Spacer',
        icon: 'spacer',
        title: 'Vertical breathing room'
    },
    {
        type: 'consent',
        label: 'Consent',
        icon: 'consent',
        title: 'Terms text with an agree checkbox'
    },
    {
        type: 'file',
        label: 'File Upload',
        icon: 'attachment',
        title: 'Respondents attach files when they submit'
    }
];

/**
 * finalFieldPalette — the builder's left rail (FORM_STUDIO_IA §4).
 *
 * Rail: Fields / Blocks / Logic / Autofill — Fields is live (describe-driven,
 * FLS-respecting); the rest are honest stubs until their slices. Fields
 * already on the form render dimmed + ADDED (never removed from the list —
 * the palette is the inventory, the canvas is the truth).
 *
 * Click-add emits `addfield`; the same rows are draggable (the DnD port
 * arrives in slice 3b and reuses these payloads).
 */
/**
 * General inputs, added for Freeform (FREEFORM_SPEC D4). The renderer
 * already draws every one of these from config.inputType - only the
 * palette never offered them. Survey's roster is deliberately unchanged.
 */
const GENERAL_QUESTIONS = [
    {
        type: 'questionEmail',
        label: 'Email',
        icon: 'email',
        title: 'An email address, validated as one'
    },
    {
        type: 'questionPhone',
        label: 'Phone',
        icon: 'phone',
        title: 'A phone number'
    },
    {
        type: 'questionDate',
        label: 'Date',
        icon: 'event',
        title: 'A date, picked from a calendar'
    },
    {
        type: 'questionUrl',
        label: 'Link',
        icon: 'link',
        title: 'A web address'
    },
    {
        type: 'questionDropdown',
        label: 'Dropdown',
        icon: 'dropdown',
        title: 'Pick one from a list'
    },
    {
        type: 'questionChoice',
        label: 'Single choice',
        icon: 'single_choice',
        title: 'Pick one - all options on screen'
    },
    {
        type: 'questionMultiChoice',
        label: 'Multiple choice',
        icon: 'choice',
        title: 'Pick any number of options'
    },
    {
        type: 'questionLookup',
        label: 'Record lookup',
        icon: 'lookup',
        title: 'Pick an existing Salesforce record'
    }
];

/** The plain inputs Survey already had (plus Address) belong with the
 *  general ones when Freeform groups its items. */
const PLAIN_TYPES = new Set([
    'surveyShortText',
    'surveyLongText',
    'surveyNumber',
    'questionAddress',
    'calculated'
]);

export default class FinalFieldPalette extends LightningElement {
    /** The form's primary context object API name. */
    @api objectApi;
    /** Narrow Studio workspace: the rail becomes a strip above the list. */
    @api narrow = false;

    get rootClass() {
        return this.narrow ? 'fp fp--narrow' : 'fp';
    }

    get railOrientation() {
        return this.narrow ? 'horizontal' : 'vertical';
    }

    /** The spec's form type. Types that author QUESTIONS (survey, freeform)
     *  get the question roster on the Fields tab instead of describe-driven
     *  fields; a Form still gets its object's fields. */
    @api formType;

    get usesQuestions() {
        return usesQuestions(this.formType);
    }

    /**
     * The question roster, grouped.
     *
     * Survey keeps ONE ungrouped list: its original 12 items plus Address (owner
     * ruling 2026-11-21)
     * (D4 - its palette otherwise does not move). Freeform serves 20, which reads as
     * a wall in one column, so its plain inputs and its feedback widgets
     * are separated.
     */
    get questionGroups() {
        const items = QUESTIONS.map((q) => ({
            ...q,
            tone: PLAIN_TYPES.has(q.type) ? 'blue' : 'violet'
        }));
        if (this.formType !== FREEFORM) {
            return [{ key: 'all', label: '', items }];
        }
        const plain = items.filter((q) => PLAIN_TYPES.has(q.type));
        const widgets = items.filter((q) => !PLAIN_TYPES.has(q.type));
        return [
            {
                key: 'general',
                label: 'Questions',
                items: [
                    ...plain,
                    ...GENERAL_QUESTIONS.map((q) => ({ ...q, tone: 'teal' }))
                ]
            },
            {
                key: 'feedback',
                label: 'Ratings & scales',
                items: widgets
            }
        ];
    }

    get questionsSubhead() {
        return this.formType === FREEFORM
            ? 'kept with the submission; map them to Salesforce later'
            : 'every answer becomes a reportable row';
    }

    handleAddQuestion(event) {
        const questionType = event.currentTarget.dataset.type;
        this.dispatchEvent(
            new CustomEvent('addquestion', { detail: { questionType } })
        );
    }
    /** Bound field API names already on the canvas (dedupe → ADDED chip). */
    @api usedFields = [];
    /** Labels of UNBOUND field elements on the canvas (legacy/demo specs
     *  carry no binding — the canvas is the truth the ADDED state must
     *  agree with, so those dedupe by label). Lowercased by the studio. */
    @api usedLabels = [];
    /** The Logic rail's aggregate index (owner ruling: rules render ON the
     *  properties; this tab lists every rule and jumps to its owner):
     *  [{key, kind, id, label, summary}]. */
    @api logicIndex = [];
    @api selectedQuestion;
    groups = {};
    picking;
    owner;
    questionFilter = '';
    get logicGroups() {
        return ['visibility', 'checks'].map((key) => {
            const items = (this.logicIndex || []).filter(
                (r) => r.category === key
            );
            const open = !!this.groups[key];
            const vis = key === 'visibility';
            return {
                key,
                items,
                empty: !items.length,
                open,
                picking: this.picking === key,
                arrow: open ? '▾' : '▸',
                label:
                    (vis ? 'Visibility' : 'Answer checks') +
                    ' (' +
                    items.length +
                    ')',
                addLabel: vis ? 'Add visibility rule' : 'Add a check'
            };
        });
    }
    toggleLogic(event) {
        const key = event.currentTarget.dataset.group;
        this.groups = { ...this.groups, [key]: !this.groups[key] };
    }
    get candidates() {
        const choices = [];
        (this.spec?.pages || []).forEach((page, index) => {
            for (const s of page.sections || []) {
                for (const el of s.elements || []) {
                    if (
                        !isAnswerable(el) ||
                        (el.type === 'formula' &&
                            el.config?.showOnForm === false)
                    )
                        continue;
                    if (
                        this.picking === 'checks' &&
                        (el.type !== 'field' ||
                            el.config?.inputType === 'address')
                    )
                        continue;
                    choices.push({
                        id: el.id,
                        label:
                            'Page ' +
                            (index + 1) +
                            ' · ' +
                            (el.label || el.type),
                        selected: el.id === this.owner
                    });
                }
            }
        });
        return choices;
    }
    get hasCandidates() {
        return this.candidates.length > 0;
    }
    get showQuestionSearch() {
        return this.candidates.length > 6;
    }
    get matchingQuestions() {
        const q = this.questionFilter.trim().toLowerCase();
        return this.candidates.filter((item) =>
            item.label.toLowerCase().includes(q)
        );
    }
    get noQuestionMatches() {
        return !this.matchingQuestions.length;
    }
    filterQuestions(event) {
        this.questionFilter = event.target.value || '';
    }
    handlePickKey(event) {
        if (event.key === 'Escape') {
            event.stopPropagation();
            event.preventDefault();
            this.cancelRule();
        }
    }
    get addQuestionLabel() {
        return this.usesQuestions ? 'Add a question' : 'Add a field';
    }
    startRule(event) {
        this.picking = event.currentTarget.dataset.add;
        this.questionFilter = '';
        this.owner = this.selectedQuestion;
        this._focusPick = true;
    }
    changeOwner(event) {
        this.owner = event.target.value;
    }
    cancelRule() {
        this.template
            .querySelector('[data-add="' + this.picking + '"]')
            ?.focus();
        this.picking = null;
    }
    addQuestion() {
        this.picking = null;
        this.tab = 'fields';
        this._focusFields = true;
    }
    openOwner() {
        const id = this.template.querySelector('.fp-choice')?.value;
        if (id)
            this.jump({
                kind: 'element',
                id,
                category: this.picking,
                adding: true
            });
    }
    testRules() {
        this.dispatchEvent(new CustomEvent('testrules'));
    }
    jump(detail) {
        this.dispatchEvent(
            new CustomEvent('logicjump', {
                detail: { ...detail, groups: { ...this.groups } }
            })
        );
    }
    @api restoreLogic(request) {
        this.groups = { ...request.groups };
        this.tab = 'logic';
        this.picking = null;
        this._restore = request;
    }
    @api showGuideTool(topic, id) {
        this.tab =
            topic === 'autofill'
                ? 'autofill'
                : topic === 'files' ||
                    isTextGuide(topic) ||
                    (topic === 'formula' && !this.usesQuestions)
                  ? 'blocks'
                  : 'fields';
        Promise.resolve().then(() => {
            if (topic === 'autofill') {
                this.template
                    .querySelector('c-final-autofill-panel')
                    ?.focusSource(id);
                return;
            }
            let find = '.fp-search,.fp-item';
            if (topic === 'formula') find = '[data-type="calculated"]';
            if (isTextGuide(topic)) find = '[data-type="richText"]';
            if (topic === 'files') find = '[data-type="file"]';
            const target = this.template.querySelector(find);
            target?.scrollIntoView?.({ block: 'nearest' });
            target?.focus();
        });
    }
    renderedCallback() {
        if (this._restore) {
            const { category, id, adding } = this._restore;
            this._restore = null;
            const buttons = [...this.template.querySelectorAll('.fp-logic')];
            const row =
                !adding &&
                buttons.find(
                    (b) =>
                        b.dataset.id === id && b.dataset.category === category
                );
            (
                row ||
                this.template.querySelector('[data-add="' + category + '"]')
            )?.focus();
        }
        if (this._focusPick) {
            this._focusPick = false;
            this.template
                .querySelector('.fp-find,.fp-choice,.fp-pick button')
                ?.focus();
        }
        if (this._focusFields) {
            this._focusFields = false;
            this.template.querySelector('.fp-search,.fp-item')?.focus();
        }
    }
    /** The full spec object passed down from studio for Autofill authoring. */
    @api spec;
    /** Form record ID. */
    @api formId;
    /** Whether public guest access is enabled. */
    @api isPublic = false;
    /** Active published version ID. */
    @api activeVersionId;

    tab = 'fields';
    search = '';
    fields;
    error;

    @wire(describeFields, { objectApi: '$objectApi' })
    wired({ data, error }) {
        if (data) {
            this.fields = data;
            this.error = undefined;
        } else if (error) {
            this.error = 'Fields could not be loaded for this object.';
        }
    }

    get isFields() {
        return this.tab === 'fields';
    }

    get noObject() {
        return !this.objectApi;
    }

    /** Panel header names WHOSE fields these are ("Fields — Contact"). */
    get fieldsHeading() {
        return `Fields — ${this.objectApi}`;
    }

    get isBlocks() {
        return this.tab === 'blocks';
    }

    get isLogic() {
        return this.tab === 'logic';
    }

    get logicEmpty() {
        return !(this.logicIndex || []).length;
    }

    get isAutofill() {
        return this.tab === 'autofill';
    }

    /** Freeform only: the summary, and the button that opens Mapping. */
    get isMapping() {
        return this.tab === 'mapping';
    }

    /** Opens the rail on Mapping (the publish dialog's Go there). */
    @api
    showMapping() {
        this.tab = 'mapping';
    }

    /** Back to "Open mapping" when the Mapping dialog closes. */
    @api
    focusMappingButton() {
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        requestAnimationFrame(() => {
            const summary = this.template.querySelector(
                'c-final-mapping-summary'
            );
            if (summary) {
                summary.focusOpen();
            }
        });
    }

    get isStub() {
        return false;
    }

    get stubLabel() {
        return '';
    }

    get tabs() {
        // vertical icon rail (owner 2026-07-08): c/finalStudioRail, the one
        // the Design pane uses too — icons + tiny labels, never text tabs
        const icons = {
            fields: 'list',
            blocks: 'build',
            logic: 'strategy',
            autofill: 'magicwand',
            mapping: 'data_mapping'
        };
        // Autofill (rules edit in the Studio's dialog) and, for Freeform and
        // Survey, Mapping live here (IMPL_PLAN_F2_AUTOFILL, D63).
        const names = usesMappingSteps(this.formType)
            ? ['fields', 'blocks', 'logic', 'autofill', 'mapping']
            : ['fields', 'blocks', 'logic', 'autofill'];
        return names.map((t) => ({
            key: t,
            label: t[0].toUpperCase() + t.slice(1),
            icon: icons[t]
        }));
    }

    get blocks() {
        // a Form's calculated answer shows a value and saves nothing (R2)
        return this.usesQuestions ? BLOCKS : [...BLOCKS, CALCULATED];
    }

    /** §4.5: a Repeating Group needs a primary context object — without
     *  one the item is disabled and says why (inform-and-abort, no toast). */
    get repeaterDisabled() {
        return !this.objectApi;
    }

    get repeaterTitle() {
        return this.objectApi
            ? 'A group of fields the visitor can repeat — each entry becomes a related record'
            : 'Set the form’s target object first — a Repeating Group creates records related to it';
    }

    get repeaterCls() {
        return this.repeaterDisabled ? 'fp-item added' : 'fp-item';
    }

    _isUsed(field) {
        return (
            (this.usedFields || []).includes(field.apiName) ||
            (this.usedLabels || []).includes(field.label.toLowerCase())
        );
    }

    get rows() {
        if (!this.fields) {
            return null;
        }
        const q = this.search.trim().toLowerCase();
        return this.fields
            .filter(
                (f) =>
                    !q ||
                    f.label.toLowerCase().includes(q) ||
                    f.apiName.toLowerCase().includes(q)
            )
            .map((f) => {
                const added = this._isUsed(f);
                return {
                    ...f,
                    added,
                    cls: added ? 'fp-item added' : 'fp-item',
                    title: added
                        ? `${f.label} is already on the form`
                        : `Add ${f.label}`
                };
            });
    }

    get empty() {
        return this.rows && this.rows.length === 0;
    }

    handleTab(event) {
        this.tab = event.detail.key;
        this.dispatchEvent(
            new CustomEvent('toolchange', { detail: { key: this.tab } })
        );
    }

    handleSearch(event) {
        this.search = event.target.value;
    }

    handleAdd(event) {
        const apiName = event.currentTarget.dataset.api;
        const field = (this.fields || []).find((f) => f.apiName === apiName);
        if (!field || this._isUsed(field)) {
            return;
        }
        this.dispatchEvent(
            new CustomEvent('addfield', { detail: { field: { ...field } } })
        );
    }

    /** Blocks repeat freely — click-add mints one at the end of the page. */
    handleAddBlock(event) {
        this.dispatchEvent(
            new CustomEvent('addblock', {
                detail: { blockType: event.currentTarget.dataset.type }
            })
        );
    }

    handleBlockDragStart(event) {
        const elType = event.currentTarget.dataset.type;
        event.dataTransfer.setData(
            'text/plain',
            JSON.stringify({ t: 'palette-el', elType })
        );
        if (elType === 'calculated') {
            // a Form's calculated answer lands inside a section only
            event.dataTransfer.setData(PALETTE_CALC_MIME, '1');
            event.dataTransfer.effectAllowed = 'copy';
            return;
        }
        event.dataTransfer.setData(PALETTE_EL_MIME, '1');
        // File Upload drops like any block except inside a repeatable section
        // (schema §4.1). The payload naming the type can't be read mid-drag,
        // so the canvas needs a typed marker to refuse that one target.
        if (elType === 'file') {
            event.dataTransfer.setData(PALETTE_FILE_MIME, '1');
        }
        event.dataTransfer.effectAllowed = 'copy';
    }

    /** Empty space is INSIDE-only (BUILDER_SURFACES §1): its own typed
     *  marker gives it field-like validity — sections yes, gaps/blocks no. */
    handleCellDragStart(event) {
        event.dataTransfer.setData(
            'text/plain',
            JSON.stringify({ t: 'palette-el', elType: 'emptySpace' })
        );
        event.dataTransfer.setData(PALETTE_CELL_MIME, '1');
        event.dataTransfer.effectAllowed = 'copy';
    }

    /** The Repeating Group is a first-class palette item (§4.1): the drop
     *  position is chosen now, the child object in the picker that follows. */
    handleAddRepeater() {
        if (this.repeaterDisabled) {
            return;
        }
        this.dispatchEvent(new CustomEvent('addrepeater'));
    }

    /** Logic index row → jump to the owner (select + open its properties). */
    handleLogicJump(event) {
        const { kind, id, category } = event.currentTarget.dataset;
        this.jump({ kind, id, category });
    }

    handleRepeaterDragStart(event) {
        if (this.repeaterDisabled) {
            event.preventDefault();
            return;
        }
        event.dataTransfer.setData(
            'text/plain',
            JSON.stringify({ t: 'palette-rep' })
        );
        event.dataTransfer.setData(PALETTE_REP_MIME, '1');
        event.dataTransfer.effectAllowed = 'copy';
    }

    /** Drag-to-canvas. The canvas can't see this component's state mid-drag
     *  (drag DATA is protected until drop), so the drag KIND rides as a
     *  typed dataTransfer marker; the payload itself is text/plain JSON. */
    handleDragStart(event) {
        const apiName = event.currentTarget.dataset.api;
        const field = (this.fields || []).find((f) => f.apiName === apiName);
        if (!field || this._isUsed(field)) {
            event.preventDefault(); // ADDED rows don't drag
            return;
        }
        event.dataTransfer.setData(
            'text/plain',
            JSON.stringify({ t: 'palette-field', field: { ...field } })
        );
        event.dataTransfer.setData(PALETTE_FIELD_MIME, '1');
        // palette items are COPIED into the form (must agree with the
        // canvas gatekeeper's dropEffect or the native badge flickers)
        event.dataTransfer.effectAllowed = 'copy';
    }
}
