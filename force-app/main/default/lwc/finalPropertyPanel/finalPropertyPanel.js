import { LightningElement, api, wire } from 'lwc';
import { getObjectInfo } from 'lightning/uiObjectInfoApi';
import describeFields from '@salesforce/apex/FinalStudioController.describeFields';
import addressStatus from '@salesforce/apex/FinalAddressController.status';
import listLookupObjects from '@salesforce/apex/FinalLookupController.listLookupObjects';
import listSurveyTopics from '@salesforce/apex/FinalStudioController.listSurveyTopics';
import createSurveyTopic from '@salesforce/apex/FinalStudioController.createSurveyTopic';
import canCreateSurveyTopics from '@salesforce/apex/FinalStudioController.canCreateSurveyTopics';
import uploadImage from '@salesforce/apex/FinalAssetController.uploadImage';
import deleteImage from '@salesforce/apex/FinalAssetController.deleteImage';
import { usesAnalytics, usesQuestions } from 'c/finalFormTypes';
import LOCALE from '@salesforce/i18n/locale';
import CURRENCY from '@salesforce/i18n/currency';
import TIME_ZONE from '@salesforce/i18n/timeZone';
import {
    compileForBrowser,
    evaluate,
    formatResult
} from 'c/finalFormulaEngine';
import {
    FORMULA_TYPE,
    idsRead,
    kindOf,
    nameProblem,
    plainMessage,
    toDisplay
} from 'c/finalFormulaAuthoring';
import {
    lookOf,
    configFor,
    optionsFor,
    drawsSchemaOptions,
    toSchemaOptions
} from 'c/finalChoiceLook';
import { limitProblems, MAX_ENTRIES_PER_GROUP } from 'c/finalRepeatGroups';
import { findIcons, iconLabel } from 'c/finalSectionIconNames';
import { isTextGuide } from 'c/finalNosyGuides';

/**
 * finalPropertyPanel — the selected node's editor, a direct port of the
 * legacy formStudio inspector surfaces (BUILDER_SURFACES — owner 2026-07-10:
 * "copy the UI and features directly from FormBuilder"). Per-type (§5):
 * Field / Display text / Image / Callout / Divider / Spacer / Consent /
 * File upload / Empty space / Section / Repeating Group / Page — each shows
 * only its own properties. Owner deltas: NO delete button, NO binding
 * re-pick (fixed at drag), NO per-field label styling (global), segmented
 * buttons over dropdowns, prefill controls wait for the Autofill slice.
 *
 * DUMB view: the studio owns the spec. Intents — `propchange` {patch} ·
 * `configchange` {patch} · `repeatchange` {patch} · `blockstylechange`
 * {style} · `validationchange` {entries} · `addchildfield` {field}.
 * `required` is authoring sugar the STUDIO compiles into the validation
 * entry (schema §4); Behavior + the Consent acceptance toggle both ride it.
 *
 * Images upload as Salesforce Files (FinalAssetController); only URL +
 * versionId land in the spec, never base64.
 *
 * pp- prefixed classes (LEX leak rule).
 */

const IMAGE_SIZES = [
    { label: 'Small', value: 'small' },
    { label: 'Medium', value: 'medium' },
    { label: 'Large', value: 'large' },
    { label: 'Full width', value: 'full' },
    { label: 'Fit', value: 'fit' }
];

const CALLOUT_TONES = [
    { label: 'Info', value: 'info' },
    { label: 'Success', value: 'success' },
    { label: 'Warning', value: 'warning' },
    { label: 'Error', value: 'error' }
];

const SPACER_SIZES = [
    { label: 'Small', value: 'small' },
    { label: 'Medium', value: 'medium' },
    { label: 'Large', value: 'large' }
];

// Tiles is not built yet: shown, greyed out, with a help line saying so
// (owner 2026-11-12 "Show them as 'Coming soon'", DESIGN_SYSTEM 5.7). Table
// is built (Part 2 slice 1, owner "Yes, both"). Never a choice that
// silently does nothing.
const REPEAT_STYLES = [
    { label: 'Stacked', value: 'stacked' },
    { label: 'Table', value: 'table' },
    { label: 'Tiles', value: 'tileModal', disabled: true }
];

/** Field types whose look is picked with the Appearance tiles
 *  (IMPL_PLAN_APPEARANCE_PICKER). Every other type keeps the Display as list. */
const CHOICE_TYPES = new Set(['text', 'textarea', 'picklist']);

/** The 2 × 2 grid under the Default card, in the image's order. */
const GRID_LOOKS = ['dropdown', 'radio', 'chips', 'cards'];

/** Display-as choices per inputType (legacy renderAsOptions, BUILDER_SURFACES §2). */
function renderAsChoicesFor(inputType, polymorphic) {
    const isReference = inputType === 'reference' || inputType === 'lookup';
    const opts = [{ label: 'Default (from schema)', value: 'Default' }];
    if (inputType === 'text' || inputType === 'textarea') {
        opts.push(
            { label: 'Dropdown', value: 'Dropdown' },
            { label: 'Radio buttons', value: 'Radio_Buttons' },
            { label: 'Checkbox group', value: 'Checkbox_Group' }
        );
    }
    if (inputType === 'picklist') {
        opts.push(
            { label: 'Radio buttons', value: 'Radio_Buttons' },
            { label: 'Dropdown', value: 'Dropdown' }
        );
    }
    if (inputType === 'checkbox') {
        opts.push({ label: 'Toggle', value: 'Toggle' });
    }
    if (inputType === 'number') {
        opts.push({ label: 'Slider', value: 'Slider' });
    }
    if (isReference && !polymorphic) {
        // Polymorphic lookups (Task "Related To") never get our search box:
        // it needs exactly one object. Owner ruling 2026-09-13, a system
        // limitation, so Default is the only option they can have.
        // 'Default' for a reference field IS the standard Salesforce lookup —
        // it renders lightning-input-field and the platform does whatever it
        // already does, configured lookup filter included. The only thing
        // worth naming is the alternative: our own search box, where the
        // author decides which records are offered.
        opts.push({ label: 'Search with filters', value: 'Filtered_Search' });
    }
    return opts;
}

/** The combobox's last option, with the permission: opens the inline box. */
const CREATE_TOPIC_VALUE = '__create__';

/** The icon nearest in the row below (dir 1) or above (dir -1). */
function nextRow(all, at, dir) {
    const spots = all.map((el) => el.getBoundingClientRect());
    const here = spots[at];
    const beyond = spots.filter((r) => (r.top - here.top) * dir > 1);
    if (!beyond.length) return null;
    const top = beyond.reduce(
        (best, r) => ((best - r.top) * dir > 0 ? r.top : best),
        beyond[0].top
    );
    const gap = (r) => Math.abs(r.left - here.left);
    const row = beyond.filter((r) => Math.abs(r.top - top) <= 1);
    const pick = row.reduce((a, r) => (gap(r) < gap(a) ? r : a));
    return all[spots.indexOf(pick)];
}

export default class FinalPropertyPanel extends LightningElement {
    /** 'element' | 'section' | 'page' (block wrapper sections arrive as
     *  their inner element — the studio resolves that before passing). */
    @api kind;

    /** The spec's form type. Topics (chart tags) are survey analytics, so
     *  they appear only for a type that HAS analytics - a Freeform shows
     *  the same question inspectors without them (FREEFORM_SPEC D4). */
    @api formType;

    get showTopics() {
        return this.isSurveyQuestion && usesAnalytics(this.formType);
    }
    /** The object a FIELD element binds against (read-only display). */
    @api bindingObjectApi;
    /** The form's own object (Contact): where a group's quiet fills copy
     *  from (P2.6). */
    @api formObjectApi;
    /** The hosting section's column count (Width control scope). */
    @api sectionColumns = 1;
    /** The form's "Display as" default per field type
     *  (spec.settings.fieldDefaults), so the tiles show what the form draws. */
    @api fieldDefaults;
    /** Set when the layout already shows this section's page name, so the
     *  viewer tucks the section's heading away: { pageName, by, always }
     *  (Studio selectionHeaderRepeat). null when the heading is on screen. */
    @api headerRepeat = null;
    /** Wrapper style when the node is a STANDALONE content block, else null. */
    @api blockStyle;
    /** The form record Id — uploads link their file to it. */
    @api formId;
    /** Rule sources for THIS node (studio-scoped per §7): [{id, label}]. */
    @api ruleSources = [];
    /** SO-3 record-field sources ([{id: 'record:Api', label}]) — surveys
     *  with a connected object; empty everywhere else. */
    @api recordRuleSources = [];
    /** The linked record's object, for its searchable field picker. */
    @api recordRuleObject;
    /** Whether the form is public (Current user conditions explain guests). */
    @api formIsPublic = false;
    /** Map(id → {type, repeatSectionId}) — the rule editor's lint index. */
    @api ruleIndex;
    /** The repeat section this node lives inside, or null (lint scoping). */
    @api hostRepeatSectionId;
    /** DEFERRED 56: the link tags OTHER questions use (lower-cased), so a
     *  tag typed here can be refused as a duplicate on the spot. */
    @api linkTags = [];
    /**
     * Calculated answers (#78): { questions: readableQuestions(spec),
     * taken: lower-cased names other elements use, objectFields: on Forms,
     * the object's lower-cased field names, calculated: the preview's
     * worked-out results { id: { status, value } } }.
     */
    @api formulaContext;

    /** The questions a text can show the answer to, [{ id, name }]. */
    @api answerQuestions;
    /** Where its record fields come from (recordSource). */
    @api recordSource;

    /** A question inside a repeating group takes no starting value. */
    get inRepeatSection() {
        return Boolean(this.hostRepeatSectionId);
    }

    /** Re-emitted as-is: the Studio writes the spec (one mutate path). */
    handleStartingValue(event) {
        event.stopPropagation();
        this._emit('startingvaluechange', { ...event.detail });
    }

    _node;
    _childObject;
    uploading = false;
    uploadError;
    iconSearch = '';
    /** The icon holding the picker's one tab stop while it has focus. */
    _iconStop = null;

    @api
    get node() {
        return this._node;
    }
    set node(value) {
        // a "Name in formulas" error belongs to the answer that had it
        if ((value && value.id) !== (this._node && this._node.id)) {
            this._clearNameError = true;
            // nor does an icon search follow you to the next section
            this.iconSearch = '';
            this._iconStop = null;
        }
        this._node = value;
        // undefined (not null) keeps the wire idle when there is no repeater
        this._childObject =
            (value && value.repeat && value.repeat.childObject) || undefined;
        // a bound picklist: its object's describe refreshes Salesforce's
        // choices when the author picks Default to schema
        const b = value && value.binding;
        this._schemaObject =
            value &&
            value.type === 'field' &&
            value.config &&
            value.config.inputType === 'picklist' &&
            b &&
            b.object &&
            b.field
                ? b.object
                : undefined;
    }

    _schemaObject;
    schemaFields;

    @wire(describeFields, { objectApi: '$_schemaObject' })
    wiredSchema({ data }) {
        if (data) {
            this.schemaFields = data;
        }
    }

    /** Does this org have an address search provider? (cacheable) */
    _addressStatus = null;

    @wire(addressStatus)
    wiredAddressStatus({ data }) {
        if (data) {
            this._addressStatus = data;
        }
    }

    childFields;
    childError;

    @wire(describeFields, { objectApi: '$_childObject' })
    wiredChild({ data, error }) {
        if (data) {
            this.childFields = data;
            this.childError = undefined;
        } else if (error) {
            this.childError = 'The child object’s fields could not be loaded.';
        }
    }

    /** The related list's object, for its label (DEFERRED 62): the
     *  inspector says "Job Application", never "Job_Application__c". */
    _childInfo;

    @wire(getObjectInfo, { objectApiName: '$_childObject' })
    wiredChildInfo({ data }) {
        this._childInfo = data || null;
    }

    /** The child object's label; its API name until that loads. */
    get childObjectLabel() {
        return (
            (this._childInfo && this._childInfo.label) ||
            this.repeat.childObject
        );
    }

    get childObjectPlural() {
        return (
            (this._childInfo && this._childInfo.labelPlural) ||
            this.repeat.childObject
        );
    }

    get n() {
        return this._node || {};
    }

    get cfg() {
        return this.n.config || {};
    }

    // ---- type resolution (§5: one inspector per type) ----

    get isElement() {
        return this.kind === 'element';
    }

    get isField() {
        return this.isElement && this.n.type === 'field';
    }

    get isRichText() {
        return this.isElement && this.n.type === 'richText';
    }

    get isImage() {
        return this.isElement && this.n.type === 'image';
    }

    get isCallout() {
        return this.isElement && this.n.type === 'callout';
    }

    get isDivider() {
        return this.isElement && this.n.type === 'divider';
    }

    get isSpacer() {
        return this.isElement && this.n.type === 'spacer';
    }

    get isConsent() {
        return this.isElement && this.n.type === 'consent';
    }

    @api stagedUploads = false;
    get fileAcceptValue() {
        return this.cfg.accept || '';
    }
    get fileMultipleValue() {
        return this.cfg.multiple ?? this.stagedUploads;
    }
    get fileMaxCountValue() {
        return this.cfg.maxFiles ?? null;
    }
    get fileMaxMiBValue() {
        return this.cfg.maxSizeBytes ? this.cfg.maxSizeBytes / 1048576 : null;
    }
    get fileHint() {
        return this.stagedUploads
            ? 'Leave a limit blank to add none. People who aren’t signed in also have the limits your admin set in Final Settings, under File uploads.'
            : 'File uploads are off for your org, so only signed-in people can attach files, up to 879 KB in all. An admin can turn them on in Final Settings, under File uploads.';
    }
    handleFileAccept(event) {
        this._config({ accept: event.target.value });
    }
    handleFileMultiple(event) {
        this._config({ multiple: event.target.checked });
    }
    handleFileLimit(event) {
        const name = event.target.dataset.limit;
        const raw = event.target.value;
        this._config({
            [name]:
                raw === ''
                    ? null
                    : Number(raw) * (name === 'maxSizeBytes' ? 1048576 : 1)
        });
    }

    get isFile() {
        return this.isElement && this.n.type === 'file';
    }

    get isEmptySpace() {
        return this.isElement && this.n.type === 'emptySpace';
    }

    /** Content types that carry a Label input (legacy: everything editable
     *  except Empty space; divider has no label either). */
    get hasContentLabel() {
        return (
            this.isRichText ||
            this.isImage ||
            this.isCallout ||
            this.isConsent ||
            this.isFile
        );
    }

    get isOtherElement() {
        return (
            this.isElement &&
            !this.isFormula &&
            !this.isField &&
            !this.hasContentLabel &&
            !this.isDivider &&
            !this.isSpacer &&
            !this.isEmptySpace &&
            !this.isSurveyQuestion
        );
    }

    // ---- calculated answer (#78, CALCULATED_ANSWERS_SPEC §11) ----

    get isFormula() {
        return this.isElement && this.n.type === FORMULA_TYPE;
    }

    /** Freeform and Survey questions a formula can read carry a name (§6). */
    get showFormulaName() {
        return (
            this.isElement &&
            !this.isFormula &&
            usesQuestions(this.formType) &&
            Boolean(kindOf(this.n))
        );
    }

    get formulaNameValue() {
        return this.n.formulaName || '';
    }

    handleFormulaName(event) {
        const input = event.target;
        const name = String(input.value || '').trim();
        const taken = new Set(this.formulaContext?.taken || []);
        const fields = new Set(this.formulaContext?.objectFields || []);
        const problem =
            nameProblem(name, taken) ||
            (fields.has(name.toLowerCase())
                ? `${name} is a field on this form’s object. Choose another name.`
                : null);
        input.setCustomValidity(problem || '');
        input.reportValidity();
        if (!problem) this._prop({ formulaName: name });
    }

    get resultTypeOptions() {
        return [
            { label: 'Checkbox', value: 'checkbox' },
            { label: 'Currency', value: 'currency' },
            { label: 'Date', value: 'date' },
            { label: 'Number', value: 'number' },
            { label: 'Percent', value: 'percent' },
            { label: 'Text', value: 'text' }
        ];
    }

    get formulaIsNumeric() {
        return ['number', 'currency', 'percent'].includes(this.cfg.resultType);
    }

    handleResultType(event) {
        const resultType = event.detail.value;
        this._config({ resultType });
        // only a number result can be a score (§10.4)
        if (
            !['number', 'currency', 'percent'].includes(resultType) &&
            this.n.analytics
        ) {
            this._prop({ analytics: null });
        }
    }

    get decimalSeg() {
        const value = Number.isInteger(this.cfg.decimals)
            ? this.cfg.decimals
            : 2;
        return {
            options: [0, 1, 2, 3, 4].map((d) => ({
                label: String(d),
                value: String(d)
            })),
            value: String(value)
        };
    }

    handleDecimals(event) {
        this._config({ decimals: Number(event.detail.value) });
    }

    get blanksSeg() {
        return {
            options: [
                { label: 'Count as zero', value: 'zero' },
                { label: 'Leave blank', value: 'blank' }
            ],
            value: this.cfg.blanks === 'blank' ? 'blank' : 'zero'
        };
    }

    handleBlanks(event) {
        this._config({ blanks: event.detail.value });
    }

    get formulaShown() {
        return this.cfg.showOnForm !== false;
    }

    /** A helper is never hidden (§9.3), so it has no show/hide rule. */
    handleShowOnForm(event) {
        const shown = event.target.checked;
        this._config({ showOnForm: shown });
        if (!shown && this.n.visibility) this._prop({ visibility: null });
    }

    get showVisibility() {
        return !(this.isFormula && !this.formulaShown);
    }

    get _formulaNames() {
        const out = {};
        for (const q of this.formulaContext?.questions || []) {
            if (q.name) out[q.id] = q.name;
        }
        return out;
    }

    get formulaText() {
        return toDisplay(this.cfg.formula || '', this._formulaNames);
    }

    get hasFormulaText() {
        return Boolean(String(this.cfg.formula || '').trim());
    }

    handleEditFormula() {
        this._emit('editformula', { id: this.n.id });
    }

    /**
     * The quick check the inspector can make on its own: formulon in the
     * browser, every answer blank. Check syntax in the editor also asks
     * Salesforce.
     */
    get formulaStatus() {
        if (!this.hasFormulaText) {
            return { text: 'No formula yet.', cls: 'pp-hint' };
        }
        const kinds = {};
        for (const q of this.formulaContext?.questions || []) {
            kinds[q.id] = q.kind;
        }
        const stored = this.cfg.formula;
        const missing = idsRead(stored).filter((id) => !kinds[id]);
        if (missing.length) {
            return {
                text: `It reads {!${missing[0]}}, a question that is no longer on the form or that a formula can’t read. Replace it in Edit formula.`,
                cls: 'pp-formula-status pp-formula-status--bad'
            };
        }
        const reads = {};
        for (const id of idsRead(stored)) reads[id] = kinds[id];
        const result = evaluate(compileForBrowser(stored), {
            reads,
            values: {},
            resultType: this.cfg.resultType,
            decimals: this.cfg.decimals,
            blanks: this.cfg.blanks,
            timeZone: TIME_ZONE
        });
        if (result.status === 'error' && result.reason === 'FAILED') {
            return {
                text: plainMessage(
                    result.message,
                    this._formulaNames,
                    this.formulaText
                ),
                cls: 'pp-formula-status pp-formula-status--bad'
            };
        }
        return {
            text: '✓ No syntax errors',
            cls: 'pp-formula-status pp-formula-status--ok'
        };
    }

    get previewResult() {
        const result = (this.formulaContext?.calculated || {})[this.n.id];
        if (!result) return { text: '—', error: false };
        if (result.status === 'error') return { text: '#Error!', error: true };
        if (result.status === 'blank') return { text: 'Blank', error: false };
        if (this.cfg.resultType === 'checkbox') {
            return {
                text: result.value ? 'Checked' : 'Not checked',
                error: false
            };
        }
        return {
            text: formatResult(result, {
                resultType: this.cfg.resultType,
                decimals: this.cfg.decimals,
                currencyCode: CURRENCY,
                locale: LOCALE
            }),
            error: false
        };
    }

    get previewResultClass() {
        return this.previewResult.error
            ? 'pp-result-value pp-result-value--error'
            : 'pp-result-value';
    }

    /** Surveys: a number result can join the score reports (§10.4, R4). */
    get showFormulaScore() {
        return this.formulaIsNumeric && usesAnalytics(this.formType);
    }

    get isScore() {
        return this.n.analytics?.role === 'score';
    }

    get scoreLowest() {
        return this.n.analytics?.scaleMin ?? '';
    }

    get scoreHighest() {
        return this.n.analytics?.scaleMax ?? '';
    }

    handleScoreToggle(event) {
        this._prop({
            analytics: event.target.checked
                ? { role: 'score', scaleMin: 0, scaleMax: 100 }
                : null
        });
    }

    handleScoreBound(event) {
        const key = event.target.dataset.bound;
        const raw = event.target.value;
        const value = raw === '' || raw == null ? null : Number(raw);
        this._prop({
            analytics: {
                ...(this.n.analytics || {}),
                role: 'score',
                [key]: value
            }
        });
    }

    // ---- survey scale-family inspector (S2b — SURVEY_PLAN §5) ----

    get isNpsQuestion() {
        return this.isElement && this.n.type === 'nps';
    }

    get isRatingQuestion() {
        return this.isElement && this.n.type === 'rating';
    }

    get isOpinionScaleQuestion() {
        return this.isElement && this.n.type === 'scale';
    }

    get isEmojiScaleQuestion() {
        return this.isElement && this.n.type === 'emojiScale';
    }

    /** End labels apply to the scale family EXCEPT emoji — the faces are the
     *  labels (owner 2026-07-31); the renderer speaks sentiment aria instead. */
    get showEndLabels() {
        return this.isScaleFamilyQuestion && !this.isEmojiScaleQuestion;
    }

    get isScaleFamilyQuestion() {
        return (
            this.isNpsQuestion ||
            this.isRatingQuestion ||
            this.isOpinionScaleQuestion ||
            this.isEmojiScaleQuestion
        );
    }

    get isYesNoQuestion() {
        return this.isElement && this.n.type === 'yesNo';
    }

    get isImageChoiceQuestion() {
        return this.isElement && this.n.type === 'imageChoice';
    }

    get isLikertQuestion() {
        return this.isElement && this.n.type === 'likert';
    }

    get isRankingQuestion() {
        return this.isElement && this.n.type === 'ranking';
    }

    get isMatrixQuestion() {
        return this.isElement && this.n.type === 'matrix';
    }

    get isSurveyQuestion() {
        return (
            this.isScaleFamilyQuestion ||
            this.isYesNoQuestion ||
            this.isImageChoiceQuestion ||
            this.isLikertQuestion ||
            this.isRankingQuestion ||
            this.isMatrixQuestion
        );
    }

    // ---- ranking + matrix editors (S4) ----

    get plainOptionRows() {
        return (this.cfg.options || []).map((o, index) => ({
            ...o,
            index,
            key: `${index}`
        }));
    }

    handleAddPlainOption() {
        const options = [
            ...(this.cfg.options || []),
            {
                value: this._mintOptionValue('opt'),
                label: ''
            }
        ];
        this._config({ options });
    }

    /** The selected matrix's scale, as the respondent sees it. */
    get matrixScaleHint() {
        const points = this.cfg.points;
        if (Array.isArray(points) && points.length > 1) {
            const first = points[0].label;
            const last = points[points.length - 1].label;
            return `Scale: ${first} → ${last} (${points.length} points).`;
        }
        return 'Scale: Disagree → Strongly agree (4 points).';
    }

    get matrixStatementRows() {
        return (this.cfg.rows || []).map((r, index) => ({
            ...r,
            label: r.label || '',
            index,
            key: `${index}`
        }));
    }

    handleMatrixRowChange(event) {
        const index = Number(event.currentTarget.dataset.index);
        const rows = (this.cfg.rows || []).map((r, i) => {
            return i === index ? { ...r, label: event.target.value } : r;
        });
        this._config({ rows });
    }

    handleAddMatrixRow() {
        const rows = [
            ...(this.cfg.rows || []),
            { value: this._mintOptionValue('row'), label: '' }
        ];
        this._config({ rows });
    }

    handleRemoveMatrixRow(event) {
        const index = Number(event.currentTarget.dataset.index);
        this._config({
            rows: (this.cfg.rows || []).filter((r, i) => i !== index)
        });
    }

    // ---- yesNo / imageChoice inspectors (S3) ----

    handleYesLabel(event) {
        this._config({ yesLabel: event.target.value });
    }

    handleNoLabel(event) {
        this._config({ noLabel: event.target.value });
    }

    handleImageMultiple(event) {
        this._config({ multiple: event.target.checked });
    }

    get imageOptionRows() {
        return ((this.cfg.options || []).length ? this.cfg.options : []).map(
            (o, index) => ({
                ...o,
                label: o.label || '',
                alt: o.alt || '',
                index,
                key: `${index}`,
                uploadName: `Upload a picture for ${
                    (o.label || '').trim() || `option ${index + 1}`
                }`,
                hasImage: Boolean(o.url)
            })
        );
    }

    /** Per-option picture upload — same proven ContentVersion pipeline as
     *  the Image block (owner 2026-07-31: URL-only was a 'Baaaad job'). */
    handleOptionImageUpload(event) {
        const index = Number(event.currentTarget.dataset.index);
        const file = event.target.files && event.target.files[0];
        event.target.value = '';
        if (!file) {
            return;
        }
        this.uploading = true;
        this.uploadError = undefined;
        const reader = new FileReader();
        reader.onload = async () => {
            try {
                const res = await uploadImage({
                    base64Data: reader.result,
                    fileName: file.name,
                    formId: this.formId
                });
                const options = (this.cfg.options || []).map((o, i) => {
                    return i === index
                        ? {
                              ...o,
                              url: res.url,
                              contentVersionId: res.contentVersionId
                          }
                        : o;
                });
                this._config({ options });
            } catch (e) {
                this.uploadError =
                    (e && e.body && e.body.message) ||
                    'The image could not be uploaded.';
            } finally {
                this.uploading = false;
            }
        };
        reader.readAsDataURL(file);
    }

    handleImageOptionChange(event) {
        const index = Number(event.currentTarget.dataset.index);
        const prop = event.currentTarget.dataset.field;
        const options = (this.cfg.options || []).map((o, i) => {
            return i === index ? { ...o, [prop]: event.target.value } : o;
        });
        this._config({ options });
    }

    /** Unique option/row values — length-based minting collides after a
     *  delete (duplicate keys corrupt renders; matrix double-selects —
     *  S4 gate finding #4). */
    _mintOptionValue(prefix) {
        return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
    }

    handleAddImageOption() {
        const options = [
            ...(this.cfg.options || []),
            {
                value: this._mintOptionValue('opt'),
                label: '',
                url: ''
            }
        ];
        this._config({ options });
    }

    handleRemoveImageOption(event) {
        const index = Number(event.currentTarget.dataset.index);
        this._config({
            options: (this.cfg.options || []).filter((o, i) => i !== index)
        });
    }

    // ---- Appearance (IMPL_PLAN_APPEARANCE_PICKER, DEFERRED 36) ----
    // One picker replaces "Display as" + "Choice look" for choice fields. Each
    // tile writes renderAs AND optionStyle (c/finalChoiceLook), so a look can
    // always be undone by picking another tile.

    get showAppearanceTiles() {
        return this.isField && CHOICE_TYPES.has(this.cfg.inputType);
    }

    get isBound() {
        return Boolean(this.n.binding && this.n.binding.field);
    }

    get isBoundPicklist() {
        return this.isBound && this.cfg.inputType === 'picklist';
    }

    /** A choice question with no Salesforce field behind it has no schema
     *  to default to: its Default draws the same dropdown as Dropdown. */
    get offersDefaultTile() {
        return this.isBound || this.cfg.inputType !== 'picklist';
    }

    get formDefault() {
        return (this.fieldDefaults || {})[this.cfg.inputType];
    }

    /** What respondents see right now - never just the last click. */
    get currentLook() {
        const cur = lookOf(this.cfg, this.formDefault);
        if (cur.look === 'default' && !this.offersDefaultTile) {
            return { look: 'dropdown', multi: false };
        }
        return cur;
    }

    /** Salesforce decides one-or-several for a bound picklist; the schema's
     *  own control has no options to tick. */
    _severalAllowed(look) {
        return !this.isBoundPicklist && look !== 'default';
    }

    /** The Appearance tiles (c/finalPictureChoice): a full-width Default
     *  card over the grid, each with a drawing of the control. */
    get lookOptions() {
        const several = this.currentLook.multi;
        const options = [];
        if (this.offersDefaultTile) {
            const text = this.cfg.inputType !== 'picklist';
            options.push({
                value: 'default',
                label: this.isBound ? 'Default to schema' : 'Text box',
                desc: text
                    ? 'A plain text box. People type their answer.'
                    : 'Uses this field’s choices and labels from Salesforce.',
                art: 'select',
                wide: true
            });
        }
        const names = {
            dropdown: 'Dropdown',
            radio: several ? 'Checkboxes' : 'Radio list',
            chips: 'Chips',
            cards: 'Cards'
        };
        const arts = {
            dropdown: 'select',
            radio: several ? 'checkbox' : 'radio',
            chips: 'chips',
            cards: 'cards'
        };
        GRID_LOOKS.forEach((look) =>
            options.push({ value: look, label: names[look], art: arts[look] })
        );
        return options;
    }

    get lookValue() {
        return this.currentLook.look;
    }

    handleLookChange(event) {
        this._pickLook(event.detail.value);
    }

    _pickLook(look) {
        if (!look) {
            return;
        }
        const several = this._severalAllowed(look) && this.currentLook.multi;
        const patch = configFor(look, several);
        if (look === 'default' && this.isBoundPicklist) {
            // fresh from describe: the values Salesforce has today
            const fresh = this.freshSchemaOptions;
            if (fresh.length) {
                patch.schemaOptions = fresh;
            }
        }
        if (look !== 'default' && !(this.cfg.options || []).length) {
            // something to edit: Salesforce's choices when there are any
            const seed = (this.cfg.schemaOptions || []).map((o) => ({
                label: o.label,
                value: o.value
            }));
            patch.options = seed.length ? seed : [{ label: '', value: '' }];
        }
        this._config(patch);
    }

    get freshSchemaOptions() {
        const name = this.n.binding && this.n.binding.field;
        const field = (this.schemaFields || []).find((f) => f.apiName === name);
        return field ? toSchemaOptions(field.options) : [];
    }

    get showSeveralSwitch() {
        return (
            this.showAppearanceTiles &&
            this._severalAllowed(this.currentLook.look)
        );
    }

    get severalDisabled() {
        return this.currentLook.look === 'dropdown';
    }

    get severalChecked() {
        return this.currentLook.multi;
    }

    get severalHint() {
        return this.severalDisabled
            ? 'A dropdown takes one answer. Pick Radio list, Chips or Cards for several.'
            : 'Let people pick more than one.';
    }

    handleSeveral(event) {
        this._config(configFor(this.currentLook.look, event.target.checked));
    }

    /** Options: Salesforce's read-only list under Default to schema, the
     *  author's rows under every other look, none for a plain text box. */
    get showOptionsSection() {
        if (!this.showAppearanceTiles) {
            return false;
        }
        return (
            this.currentLook.look !== 'default' ||
            this.cfg.inputType === 'picklist'
        );
    }

    get showSchemaList() {
        return this.currentLook.look === 'default';
    }

    get showOptionsEditor() {
        return this.showOptionsSection && !this.showSchemaList;
    }

    get schemaHasEmoji() {
        return optionsFor(this.cfg, 'default').some((o) => o.emoji);
    }

    /** Same small Label · Value heading row as the editable table. */
    get schemaHeadClass() {
        return this.schemaHasEmoji
            ? 'pp-schema-head pp-schema-row with-emoji'
            : 'pp-schema-head pp-schema-row';
    }

    /** Label + value; an emoji column only when an older field still draws
     *  one (Salesforce's own list never has any). */
    get schemaRows() {
        const rows = optionsFor(this.cfg, 'default');
        const withEmoji = rows.some((o) => o.emoji);
        return rows.map((o, i) => ({
            key: `sch_${i}`,
            label: o.label || o.value,
            value: o.value,
            emoji: o.emoji || '',
            withEmoji,
            cls: withEmoji ? 'pp-schema-row with-emoji' : 'pp-schema-row'
        }));
    }

    get schemaHint() {
        return drawsSchemaOptions(this.cfg, 'default')
            ? 'These are this field’s choices in Salesforce. Pick another look to rename them or add emoji.'
            : 'These came from Salesforce when the field was added. Click Default to schema to refresh them, or pick another look to rename them or add emoji.';
    }

    get showAllowOther() {
        return ['radio', 'chips', 'cards'].includes(this.currentLook.look);
    }

    // ---- Rules (Required / Read only) ----

    /** A required read-only field can't be answered, so turning one on
     *  turns the other off. Same props as the old Behavior control. */
    handleRule(event) {
        const on = event.target.checked;
        if (event.target.dataset.rule === 'required') {
            this._prop(
                on ? { required: true, readOnly: false } : { required: false }
            );
        } else {
            this._prop(
                on ? { readOnly: true, required: false } : { readOnly: false }
            );
        }
    }

    // ---- option reordering (the ⋮⋮ handle) ----

    _dragFrom = null;
    dropTarget = null; // { index, after }
    moveMessage = '';
    _focusGrip = null;

    _moveOption(from, to) {
        const options = [...(this.cfg.options || [])];
        if (from === to || from < 0 || to < 0 || to >= options.length) {
            return;
        }
        const [row] = options.splice(from, 1);
        options.splice(to, 0, row);
        this._config({ options });
        const name = row.label || row.value || `Option ${from + 1}`;
        this.moveMessage = `${name}, position ${to + 1} of ${options.length}`;
        this._focusGrip = to;
    }

    handleGripKey(event) {
        const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
        if (!step) {
            return;
        }
        event.preventDefault();
        const from = Number(event.currentTarget.dataset.index);
        this._moveOption(from, from + step);
    }

    /** The option's Move menu: Move up or Move down. */
    handleOptionMove(event) {
        const from = Number(event.currentTarget.dataset.index);
        const to = from + (event.detail.value === 'up' ? -1 : 1);
        this._moveOption(from, to);
        // the menu goes along with its option, not the drag handle
        this._focusGrip = null;
        // after the platform hands focus back to the button it closed from
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        setTimeout(() => {
            this.template
                .querySelector(`.pp-optmove[data-index="${to}"]`)
                ?.focus();
        }, 0);
    }

    handleGripDragStart(event) {
        this._dragFrom = Number(event.currentTarget.dataset.index);
        if (event.dataTransfer) {
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', 'pp-option');
            const row = event.currentTarget.closest('.pp-optgroup');
            if (row && event.dataTransfer.setDragImage) {
                event.dataTransfer.setDragImage(row, 16, 16);
            }
        }
    }

    handleOptionDragOver(event) {
        // only our own option drags may land here (never a palette field)
        if (this._dragFrom === null) {
            return;
        }
        event.preventDefault();
        const index = Number(event.currentTarget.dataset.index);
        const box = event.currentTarget.getBoundingClientRect();
        const after = event.clientY > box.top + box.height / 2;
        const cur = this.dropTarget;
        if (!cur || cur.index !== index || cur.after !== after) {
            this.dropTarget = { index, after };
        }
    }

    handleOptionDrop(event) {
        if (this._dragFrom === null) {
            return;
        }
        event.preventDefault();
        const from = this._dragFrom;
        const target = this.dropTarget;
        this._endDrag();
        if (!target) {
            return;
        }
        let to = target.after ? target.index + 1 : target.index;
        if (from < to) {
            to -= 1;
        }
        this._moveOption(from, to);
    }

    handleGripDragEnd() {
        this._endDrag();
    }

    _endDrag() {
        this._dragFrom = null;
        this.dropTarget = null;
    }

    /** Keyboard moves re-render the list from the Studio's answer: put the
     *  cursor back on the handle or tile that moved. */
    _restoreFocus() {
        if (this._focusGrip !== null) {
            const grip = this.template.querySelector(
                `.pp-grip[data-index="${this._focusGrip}"]`
            );
            this._focusGrip = null;
            if (grip) {
                grip.focus();
            }
        }
    }

    handleAllowOther(event) {
        this._config({ allowOther: event.target.checked });
    }

    get hasCaption() {
        return Boolean(this.n.description);
    }

    // ---- topics picker (S2c — vocabulary chips, round-6 model) ----

    /** Vocabulary, lazy-loaded the first time a survey question is open. */
    allTopics;
    topicError;
    _topicsRequested = false;
    /** Whether this user holds Create_Survey_Topics (asked once; the server
     *  re-checks on create, so this only shows or hides the option). */
    canCreateTopics = false;
    creatingTopic = false;
    newTopicName = '';
    _focusNewTopic = false;
    /** Set when the inline box closes, so focus returns to the combobox. */
    _focusPick = false;
    savingTopic = false;
    /** True once the topic list AND the create permission have both landed. */
    topicsReady = false;

    @api
    reveal(category) {
        if (category === 'visibility') {
            return this.template
                .querySelector('c-final-conditions-summary[data-rule]')
                ?.openEditor();
        }
        if (isTextGuide(category)) {
            this.template
                .querySelector('c-final-answer-text-editor')
                ?.focusInsert();
            return undefined;
        }
        const topics =
            category === 'results' && this.template.querySelector('.pp-topics');
        const checks =
            category === 'checks' &&
            this.template.querySelector('c-final-validation-editor');
        const target =
            checks ||
            topics ||
            this.template.querySelector(
                '[data-prop="label"], lightning-input, lightning-combobox'
            );
        target?.scrollIntoView?.({ block: 'nearest' });
        if (checks) checks.focusEditor();
        else target?.focus();
        return undefined;
    }

    renderedCallback() {
        this._restoreFocus();
        if (this._clearNameError) {
            this._clearNameError = false;
            for (const input of this.template.querySelectorAll(
                '.pp-formula-name'
            )) {
                input.setCustomValidity('');
                input.reportValidity();
            }
        }
        if (this._focusNewTopic) {
            this._focusNewTopic = false;
            const box = this.template.querySelector('.pp-topic-new-name');
            if (box) {
                box.focus();
            }
        }
        if (this.isUnboundLookup) {
            this._loadLookupObjects();
        }
        if (this.isSurveyQuestion && !this._topicsRequested) {
            this._topicsRequested = true;
            // Both answers land together, so the field never flashes the
            // "no topics" line before the permission is known.
            const permission = canCreateSurveyTopics().catch(() => false);
            Promise.all([listSurveyTopics(), permission])
                .then(([topics, can]) => {
                    this.canCreateTopics = can === true;
                    this.allTopics = topics;
                    this.topicsReady = true;
                })
                .catch(() => {
                    this.topicError =
                        'Topics could not be loaded — try reopening.';
                });
        }
        if (this._focusPick) {
            this._focusPick = false;
            const pick = this.template.querySelector('.pp-topic-pick');
            if (pick) {
                pick.focus();
            }
        }
    }

    get topicChips() {
        return ((this.n.analytics || {}).topics || []).filter((t) => t && t.id);
    }

    /** Chips as shown: a topic switched off since it was added stays (it is
     *  the question's history) but says so. Not judged until the list loads. */
    get topicChipViews() {
        const active = new Set((this.allTopics || []).map((t) => t.id));
        return this.topicChips.map((t) => {
            const inactive = Boolean(this.allTopics) && !active.has(t.id);
            return {
                id: t.id,
                name: t.name,
                label: inactive ? `${t.name} (inactive)` : t.name,
                removeLabel: `Remove topic ${t.name}`
            };
        });
    }

    /** Active topics not already on the question. */
    get availableTopics() {
        const used = new Set(this.topicChips.map((t) => t.id));
        return (this.allTopics || []).filter((t) => !used.has(t.id));
    }

    /** Combobox options: the unused active topics, then (with the
     *  permission) "Create a topic…" as the last one. */
    get topicOptions() {
        const options = this.availableTopics.map((t) => ({
            label: t.name,
            value: t.id
        }));
        if (this.canCreateTopics) {
            options.push({
                label: 'Create a topic…',
                value: CREATE_TOPIC_VALUE
            });
        }
        return options;
    }

    get topicsLoaded() {
        return this.topicsReady && Array.isArray(this.allTopics);
    }

    /** Active topics exist, all are on this question, and the user cannot
     *  create more: say so rather than let the field vanish. */
    get showAllTopicsUsed() {
        return (
            this.topicsLoaded &&
            this.allTopics.length > 0 &&
            this.availableTopics.length === 0 &&
            !this.canCreateTopics
        );
    }

    /** The picker shows once the list is in, and only when it has something
     *  to offer (nothing left to add and no right to create: no empty box). */
    get showTopicPicker() {
        return this.topicsLoaded && this.topicOptions.length > 0;
    }

    /** No active topics at all and no right to create one. */
    get showNoTopics() {
        return (
            this.topicsLoaded &&
            this.allTopics.length === 0 &&
            !this.canCreateTopics
        );
    }

    handleRemoveTopic(event) {
        const id = event.currentTarget.dataset.id;
        this._patchTopics(this.topicChips.filter((t) => t.id !== id));
    }

    /** Picking adds a chip; "Create a topic…" opens the inline box instead. */
    handleTopicPick(event) {
        const value = event.detail.value;
        event.target.value = '';
        this.topicError = undefined;
        if (value === CREATE_TOPIC_VALUE) {
            this.newTopicName = '';
            this.creatingTopic = true;
            this._focusNewTopic = true;
            return;
        }
        const topic = this.availableTopics.find((t) => t.id === value);
        if (topic) {
            this._addTopicChip(topic);
        }
    }

    /** lightning-input fires `change` on every keystroke (its inner native
     *  `input` never reaches us in the Studio), so this listens to change. */
    handleNewTopicInput(event) {
        const value =
            event.detail && event.detail.value !== undefined
                ? event.detail.value
                : event.target.value;
        this.newTopicName = value || '';
        event.target.setCustomValidity('');
    }

    /** The message lives on the input itself (announced once, tied to it). */
    _flagNameInvalid(message) {
        const box = this.template.querySelector('.pp-topic-new-name');
        if (box) {
            box.setCustomValidity(message);
            box.reportValidity();
        }
    }

    handleNewTopicKeydown(event) {
        if (event.key === 'Escape') {
            event.stopPropagation();
            this.handleCancelNewTopic();
        } else if (event.key === 'Enter') {
            event.preventDefault();
            this.handleAddNewTopic();
        }
    }

    handleCancelNewTopic() {
        this.creatingTopic = false;
        this.newTopicName = '';
        this.topicError = undefined;
        this._focusPick = true;
    }

    /** The server is the gate (permission, same-name reuse in any case or
     *  spacing); a name already in the list just attaches that topic. */
    async handleAddNewTopic() {
        if (this.savingTopic) {
            return;
        }
        // the box itself is the truth (an Enter can land before the last
        // keystroke's change was handled)
        const box = this.template.querySelector('.pp-topic-new-name');
        const typed = box && box.value !== undefined ? box.value : null;
        const raw = (typed !== null ? typed : this.newTopicName || '')
            .trim()
            .replace(/\s+/g, ' ');
        if (!raw) {
            this._flagNameInvalid('Type a name for the topic.');
            return;
        }
        this.topicError = undefined;
        const match = (this.allTopics || []).find(
            (t) => t.name.toLowerCase() === raw.toLowerCase()
        );
        this.savingTopic = true;
        try {
            const topic =
                match || (await createSurveyTopic({ topicName: raw }));
            if (!(this.allTopics || []).some((t) => t.id === topic.id)) {
                this.allTopics = [...(this.allTopics || []), topic].sort(
                    (a, b) => a.name.localeCompare(b.name)
                );
            }
            this._addTopicChip(topic);
            this.creatingTopic = false;
            this.newTopicName = '';
            this._focusPick = true;
        } catch (e) {
            this._flagNameInvalid(
                (e && e.body && e.body.message) ||
                    'That topic could not be added.'
            );
        } finally {
            this.savingTopic = false;
        }
    }

    _addTopicChip(topic) {
        if (!this.topicChips.some((t) => t.id === topic.id)) {
            this._patchTopics([
                ...this.topicChips,
                { id: topic.id, name: topic.name }
            ]);
        }
    }

    _patchTopics(topics) {
        this._prop({
            analytics: { ...(this.n.analytics || {}), topics }
        });
    }

    /** Rating max: segmented 5|10 (owner ruling Q1 — never a spinner,
     *  never 7). */
    get ratingMaxSeg() {
        return this._seg(
            [
                { label: '5', value: '5' },
                { label: '10', value: '10' }
            ],
            String(this.cfg.max === 10 ? 10 : 5)
        );
    }

    get ratingIconSeg() {
        return this._seg(
            [
                { label: '★ Star', value: 'star' },
                { label: '♥ Heart', value: 'heart' },
                { label: '👍 Thumb', value: 'thumb' }
            ],
            this.cfg.icon || 'star'
        );
    }

    /** Opinion Scale size: presets 5/7/10 (principle 2.0.5 — the 1–7
     *  research scale lives HERE, not on rating). */
    get scaleSizeSeg() {
        return this._seg(
            [
                { label: '5', value: '5' },
                { label: '7', value: '7' },
                { label: '10', value: '10' }
            ],
            String([5, 7, 10].includes(this.cfg.size) ? this.cfg.size : 5)
        );
    }

    /** NPS detractor coloring: theme accent default, classic opt-in (Q2). */
    get npsColoringSeg() {
        return this._seg(
            [
                { label: 'Theme accent', value: 'accent' },
                { label: 'Classic 🔴🟠🟢', value: 'classic' }
            ],
            this.cfg.coloring === 'classic' ? 'classic' : 'accent'
        );
    }

    /** Caption display (round-4 ruling): visible line | help bubble. */
    get captionDisplaySeg() {
        return this._seg(
            [
                { label: 'Caption line', value: 'caption' },
                { label: 'ⓘ Help bubble', value: 'help' }
            ],
            this.n.descriptionDisplay === 'help' ? 'help' : 'caption'
        );
    }

    handleSurveyRequired(event) {
        this._prop({ required: event.target.checked });
    }

    handleCaption(event) {
        this._prop({ description: event.target.value });
    }

    /** Section survives the one-per-screen split as ONE screen (Card Deck
     *  multi-input step, owner 2026-08-01). */
    handleKeepTogether(event) {
        this._prop({ keepTogether: event.target.checked });
    }

    handleCaptionDisplay(event) {
        this._prop({
            descriptionDisplay: event.detail.value
        });
    }

    /** Scale-bound changes keep analytics.scaleMax in lockstep — normalized
     *  scores must never disagree with the widget's own bounds. */
    handleRatingMax(event) {
        const max = Number(event.detail.value);
        this._config({ max });
        this._prop({
            analytics: {
                ...(this.n.analytics || {}),
                scaleMin: 1,
                scaleMax: max
            }
        });
    }

    handleRatingIcon(event) {
        this._config({ icon: event.detail.value });
    }

    handleScaleSize(event) {
        const size = Number(event.detail.value);
        this._config({ size });
        this._prop({
            analytics: {
                ...(this.n.analytics || {}),
                scaleMin: 1,
                scaleMax: size
            }
        });
    }

    handleNpsColoring(event) {
        this._config({ coloring: event.detail.value });
    }

    handleEndLabel(event) {
        const side = event.currentTarget.dataset.side;
        const patch =
            side === 'left'
                ? { leftLabel: event.target.value }
                : { rightLabel: event.target.value };
        this._config(patch);
    }

    get isRepeater() {
        return this.kind === 'section' && Boolean(this.n.repeat);
    }

    get isSection() {
        return this.kind === 'section' && !this.n.repeat;
    }

    /** A section or a related list: both get the section look settings. */
    get isAnySection() {
        return this.kind === 'section';
    }

    get sectionTitleLabel() {
        return this.isRepeater ? 'Group title' : 'Title';
    }

    /** A Table already gives each question its own column, so Columns is
     *  for a section and for a list drawn as cards. */
    get showColumnsSetting() {
        return this.isSection || !this.repeatIsTable;
    }

    get isPage() {
        return this.kind === 'page';
    }

    // ---- header ----

    get title() {
        if (this.isPage) {
            return this.n.name || 'Page';
        }
        if (this.kind === 'section') {
            return (
                this.n.title ||
                (this.isRepeater ? 'Repeating group' : 'Section')
            );
        }
        return this.n.label || this.n.type || 'Element';
    }

    get subtitle() {
        if (this.isField) {
            // ALWAYS name the input kind — "what field is this?" should
            // never require detective work (owner, 2026-07-31)
            const kind = this.cfg.inputType || 'text';
            const bound = this.n.binding && this.n.binding.field;
            return bound
                ? `Field · ${kind} · ${this.bindingObjectApi}.${bound}`
                : `Field · ${kind} · survey answer (no object)`;
        }
        if (this.isRepeater) {
            return `Repeating group · ${this.childObjectLabel}`;
        }
        const names = {
            richText: 'Display text',
            image: 'Image',
            callout: 'Callout',
            divider: 'Divider',
            spacer: 'Spacer',
            consent: 'Consent',
            file: 'File upload',
            emptySpace: 'Empty space',
            nps: 'Question · NPS',
            rating: 'Question · Rating',
            scale: 'Question · Opinion Scale',
            emojiScale: 'Question · Emoji Scale',
            likert: 'Question · Likert',
            yesNo: 'Question · Yes / No',
            ranking: 'Question · Ranking',
            matrix: 'Question · Matrix',
            imageChoice: 'Question · Image Choice',
            formula: 'Calculated answer'
        };
        if (this.isElement) {
            return names[this.n.type] || 'Element';
        }
        return this.isPage ? 'Page' : 'Section';
    }

    // ---- segmented option builders ----

    /** A finalButtonGroup's inputs (DESIGN_SYSTEM 5.7): its options and the
     *  chosen value. Every value is a string, as data-value gave before. */
    _seg(options, current) {
        return { options, value: current };
    }

    // ---- field inspector (BUILDER_SURFACES §2) ----

    /** Only our own control is configurable; the platform's is not ours to
     *  configure, so offering filter boxes beside it would be a lie. */
    get showLookupFilter() {
        const t = this.cfg.inputType;
        return (
            (t === 'reference' || t === 'lookup') &&
            !this.cfg.polymorphic &&
            this.cfg.renderAs === 'Filtered_Search' &&
            // an unbound lookup says what it searches first
            Boolean(this.lookupTargetObject)
        );
    }

    /**
     * A record lookup question (Freeform): no bound field says which object
     * it searches, so the author picks one here (IMPL_PLAN_F2_AUTOFILL 6.0).
     */
    get isUnboundLookup() {
        const t = this.cfg.inputType;
        return (
            (t === 'reference' || t === 'lookup') &&
            !(this.n && this.n.binding && this.n.binding.field)
        );
    }

    lookupObjects = [];
    /** 'idle' | 'loading' | 'ready' | 'error' — asked once; a failure is
     *  said, never retried on every render. */
    lookupObjectsState = 'idle';

    _loadLookupObjects() {
        if (this.lookupObjectsState !== 'idle') {
            return;
        }
        this.lookupObjectsState = 'loading';
        listLookupObjects()
            .then((rows) => {
                this.lookupObjects = rows || [];
                this.lookupObjectsState = 'ready';
            })
            .catch(() => {
                this.lookupObjects = [];
                this.lookupObjectsState = 'error';
            });
    }

    get lookupObjectOptions() {
        return this.lookupObjects;
    }

    get lookupObjectPlaceholder() {
        if (this.lookupObjectsState === 'error') {
            return 'The objects couldn’t be loaded';
        }
        if (this.lookupObjectsState !== 'ready') {
            return 'Loading…';
        }
        return this.lookupObjects.length
            ? 'Search objects'
            : 'No objects you can search';
    }

    /** Only once there is an object to change away from. */
    get showLookupObjectHint() {
        return Boolean(this.cfg.referenceTo);
    }

    /**
     * One change, one undo step: the object the question shows AND the one
     * search reads. What each result shows, which fields are searched and
     * the filter named the old object's fields, so they start over.
     */
    handleLookupObject(event) {
        const objectApi = event.detail.value || null;
        if (objectApi === (this.cfg.referenceTo || null)) {
            return;
        }
        this._prop({
            config: { ...this.cfg, referenceTo: objectApi },
            lookupConfig: { targetObject: objectApi }
        });
    }

    get lookupTargetObject() {
        return (
            this.cfg.referenceTo ||
            this.cfg.targetObject ||
            (this.lookupConfigValue && this.lookupConfigValue.targetObject) ||
            null
        );
    }

    get lookupConfigValue() {
        return this.n.lookupConfig || null;
    }

    handleLookupConfigChange(event) {
        const value = (event.detail && event.detail.value) || null;
        // The target object is ours to stamp, not the author's to type: it
        // comes from the field this element already binds.
        const next =
            value && this.lookupTargetObject
                ? { ...value, targetObject: this.lookupTargetObject }
                : value;
        // lookupConfig lives on the ELEMENT, beside binding, not inside
        // `config` — the server reads it straight off the published element.
        this._prop({ lookupConfig: next });
    }

    get renderAsOptions() {
        const cur = this.cfg.renderAs || 'Default';
        return renderAsChoicesFor(this.cfg.inputType, this.cfg.polymorphic).map(
            (o) => ({
                ...o,
                selected: o.value === cur ? true : undefined
            })
        );
    }

    /** The Display as list, for field types without Appearance tiles
     *  (checkbox → Toggle, number → Slider, lookup → Search with filters). */
    get hasRenderAsChoices() {
        // an unbound lookup is always our search box: nothing to choose
        return (
            !this.showAppearanceTiles &&
            !this.isUnboundLookup &&
            this.renderAsOptions.length > 1
        );
    }

    get optionRows() {
        const options = this.cfg.options || [];
        const multi = this.currentLook.multi;
        const drop = this.dropTarget;
        const firstAt = new Map();
        return options.map((o, i) => {
            const label = o.label || '';
            const value = o.value || '';
            const blank = (t) => !t.trim();
            // Both are required and every value is its own (exact match):
            // Autofill picks an option by its value, never its label. A row
            // nobody has typed in yet stays quiet; publish still refuses it.
            let labelProblem = '';
            let valueProblem = '';
            if (!(blank(label) && blank(value))) {
                if (blank(label)) {
                    labelProblem = 'Enter a label.';
                }
                if (blank(value)) {
                    valueProblem = 'Enter a value.';
                } else if (value === '__other__') {
                    valueProblem =
                        'That value is kept for “Other”. Choose another.';
                } else if (multi && value.includes(';')) {
                    valueProblem = 'A value here can’t contain “;”.';
                } else if (firstAt.has(value)) {
                    valueProblem = `Same value as option ${firstAt.get(value) + 1}. Each value must be different.`;
                }
            }
            if (!blank(value) && !firstAt.has(value)) {
                firstAt.set(value, i);
            }
            const problem = [labelProblem, valueProblem]
                .filter(Boolean)
                .join(' ');
            let groupClass = 'pp-optgroup';
            if (drop && drop.index === i) {
                groupClass += drop.after ? ' drop-after' : ' drop-before';
            }
            return {
                key: `opt_${i}`,
                index: i,
                label,
                value,
                groupClass,
                // the position is said once, by the live region after a move
                gripLabel: `Move ${label || `option ${i + 1}`}. Use the up and down arrow keys.`,
                emojiLabel: `Emoji for option ${i + 1} (optional)`,
                labelName: `Option ${i + 1} label`,
                valueName: `Option ${i + 1} value`,
                moveName: `Move ${label || `option ${i + 1}`}`,
                isFirst: i === 0,
                isLast: i === options.length - 1,
                removeName: `Remove ${label || `option ${i + 1}`}`,
                // Card Deck parity (owner 2026-08-01): per-option emoji + sublabel
                emoji: o.emoji || '',
                description: o.description || '',
                problem,
                problemId: `opt-problem-${i}`,
                labelInvalid: labelProblem ? 'true' : 'false',
                valueInvalid: valueProblem ? 'true' : 'false',
                labelClass: labelProblem ? 'pp-input pp-input-bad' : 'pp-input',
                valueClass: valueProblem ? 'pp-input pp-input-bad' : 'pp-input'
            };
        });
    }

    /** A sublabel shows only on chips and cards: a plain radio, checkbox or
     *  dropdown can't draw a second line. */
    get showOptionSublabels() {
        const look = this.currentLook.look;
        return look === 'chips' || look === 'cards';
    }

    /** Raw <input value={x}> writes the LITERAL string "undefined" into the
     *  box when x is missing — plain inputs don't null-guard the way
     *  lightning-input does. Every unset-able config that feeds a pp-input
     *  goes through one of these ''-defaulted views. */
    get yesLabelText() {
        return this.cfg.yesLabel || '';
    }

    get noLabelText() {
        return this.cfg.noLabel || '';
    }

    get endLeftText() {
        return this.cfg.leftLabel || '';
    }

    get endRightText() {
        return this.cfg.rightLabel || '';
    }

    get sliderPrefixText() {
        return this.cfg.valuePrefix || '';
    }

    get sliderSuffixText() {
        return this.cfg.valueSuffix || '';
    }

    get isSlider() {
        return this.cfg.renderAs === 'Slider';
    }

    get slider() {
        const s = this.cfg.slider || {};
        return {
            min: s.min != null ? s.min : 0,
            max: s.max != null ? s.max : 100,
            step: s.step != null ? s.step : 1
        };
    }

    // ---- Width (multi-column sections only — legacy showWidth) ----

    get cols() {
        return Number(this.sectionColumns) || 1;
    }

    /** Fields, sizable content, and Empty space size; divider/spacer never. */
    get showWidth() {
        return (
            this.cols > 1 &&
            (this.isField ||
                this.hasContentLabel ||
                this.isEmptySpace ||
                (this.isFormula && this.formulaShown))
        );
    }

    get widthSeg() {
        const cur = Math.min(Math.max(Number(this.n.width) || 1, 1), this.cols);
        const opts = [];
        for (let k = 1; k <= this.cols; k++) {
            opts.push({
                label: k === this.cols ? 'Full' : String(k),
                value: String(k)
            });
        }
        return this._seg(opts, String(cur));
    }

    get showEmptySpaceNote() {
        return this.isEmptySpace && this.cols <= 1;
    }

    // ---- content inspectors ----

    get imageSizeSeg() {
        return this._seg(IMAGE_SIZES, this.cfg.size || 'full');
    }

    get calloutToneSeg() {
        return this._seg(CALLOUT_TONES, this.cfg.variant || 'info');
    }

    get spacerSizeSeg() {
        return this._seg(SPACER_SIZES, this.cfg.size || 'medium');
    }

    get hasImageSrc() {
        return Boolean(this.cfg.src);
    }

    /** Not `disabled`: that would drop the keyboard's place mid-upload. */
    get uploadBusy() {
        return this.uploading ? 'true' : null;
    }

    handleUploadClick(event) {
        if (this.uploading) event.preventDefault();
    }

    get uploadLabel() {
        if (this.uploading) {
            return 'Uploading…';
        }
        return this.hasImageSrc ? 'Replace image' : 'Upload image';
    }

    get consentRequired() {
        return this.n.required !== false && this.n.required !== undefined
            ? Boolean(this.n.required)
            : false;
    }

    get consentSeg() {
        return this._seg(
            [
                { label: 'Required', value: 'required' },
                { label: 'Optional', value: 'optional' }
            ],
            this.consentRequired ? 'required' : 'optional'
        );
    }

    /** Standalone block style (legacy: only standalone, never the
     *  plain-only types — the studio decides and passes blockStyle). */
    get showBlockStyle() {
        return Boolean(this.blockStyle);
    }

    get blockStyleSeg() {
        return this._seg(
            [
                { label: 'Plain', value: 'plain' },
                { label: 'Card', value: 'card' },
                { label: 'Boxed', value: 'boxed' }
            ],
            this.blockStyle || 'plain'
        );
    }

    // ---- section inspector (BUILDER_SURFACES §3) ----

    get columnsSeg() {
        return this._seg(
            [
                { label: '1', value: '1' },
                { label: '2', value: '2' },
                { label: '3', value: '3' },
                { label: '4', value: '4' }
            ],
            String(this.n.columns || 1)
        );
    }

    get showHeader() {
        // a heading the layout tucks away counts as off: the toggle matches the
        // preview, and the first click (an explicit true) shows it anyway
        return this.n.showHeader !== false && !this.headerRepeat;
    }

    get hasHeaderRepeat() {
        return Boolean(this.headerRepeat);
    }

    /** Why the heading is not on the preview, in the words a person would use. */
    get headerRepeatHint() {
        const r = this.headerRepeat;
        if (!r) {
            return '';
        }
        const back = r.always
            ? ''
            : ' On a narrow screen, where those labels shrink to numbers or dots, it comes back.';
        return `The ${r.by} already names this page “${r.pageName}”, so this heading would say it twice. Screen readers still read it.${back} Switch the header on to show it anyway.`;
    }

    get collapsible() {
        return Boolean(this.n.collapsible);
    }

    get startsCollapsed() {
        return Boolean(this.n.defaultCollapsed);
    }

    get hasIcon() {
        return Boolean(this.n.icon);
    }

    /** The chosen icon's name, shown beside the label: with 300 icons the
     *  highlighted one is usually out of sight in the list. */
    get iconNow() {
        return iconLabel(this.n.icon);
    }

    /** The drawn section icons by topic, searched by their friendly names and
     *  words (c/finalSectionIconNames). One tab stop: arrow keys move. */
    get iconTopics() {
        const current = this.n.icon;
        const topics = findIcons(this.iconSearch);
        const shown = topics.flatMap((t) => t.icons.map((i) => i.key));
        const stop =
            [this._iconStop, current].find((key) => shown.includes(key)) ||
            shown[0];
        return topics.map((topic) => ({
            label: topic.label,
            icons: topic.icons.map((icon) => ({
                key: icon.key,
                label: icon.label,
                pressed: String(icon.key === current),
                tab: icon.key === stop ? '0' : '-1',
                cls: icon.key === current ? 'pp-ic on' : 'pp-ic'
            }))
        }));
    }

    get noIconMatch() {
        return this.iconTopics.length === 0;
    }

    // ---- repeater inspector (§4.4 — DEDICATED) ----

    get repeat() {
        return this.n.repeat || {};
    }

    /** Tiles can't be drawn yet, so a spec that says tiles shows (and
     *  renders) Stacked. */
    get repeatStyleSeg() {
        return this._seg(
            REPEAT_STYLES,
            this.repeat.style === 'table' ? 'table' : 'stacked'
        );
    }

    get repeatIsTable() {
        return this.repeat.style === 'table';
    }

    // ---- related list settings (IMPL_PLAN_RELATED_RECORDS Part 2) ----

    get repeatReadOnly() {
        return this.repeat.readOnly === true;
    }

    get repeatEditable() {
        return !this.repeatReadOnly;
    }

    /** Link to record is on unless the builder turned it off. */
    get repeatLink() {
        return this.repeat.link !== false;
    }

    /** The "Show" conditions in the lookup editor's own shape. */
    get repeatShowValue() {
        return {
            filter: (this.repeat.show && this.repeat.show.filter) || null
        };
    }

    get repeatShowHeading() {
        return `Show ${this.childObjectLabel || 'related'} records where`;
    }

    get repeatShowLabel() {
        return `Which ${this.childObjectLabel || 'related'} records to show`;
    }

    /** Honest about slice 1: on a record page nothing can change yet. */
    get repeatReadOnlyHint() {
        return this.repeatReadOnly
            ? 'People see these records but can’t change, add or delete them. Hidden on a form that creates a record.'
            : 'On a record page, rows can’t be changed or added yet.';
    }

    /** Delete on a record page (slice 3): off unless the builder says so. */
    get repeatAllowDelete() {
        return this.repeat.allowDelete === true;
    }

    handleRepeatAllowDelete(event) {
        this._repeatPatch('allowDelete', event.target.checked ? true : null);
    }

    handleRepeatReadOnly(event) {
        this._repeatPatch('readOnly', event.target.checked ? true : null);
    }

    handleRepeatLink(event) {
        this._repeatPatch('link', event.target.checked ? null : false);
    }

    /** Only the conditions are kept: a list has no results display. */
    handleRepeatShow(event) {
        const filter =
            event.detail && event.detail.value
                ? event.detail.value.filter
                : null;
        const rows = (filter && filter.rows) || [];
        this._repeatPatch('show', rows.length ? { filter } : null);
    }

    // `{index}` can't be written in the template: it reads as a binding.
    get entryTitlePlaceholder() {
        return 'Entry {index}';
    }

    /** A Table numbers its rows; the title still heads each card when the
     *  table doesn't fit (a phone). */
    get entryTitleHelp() {
        return this.repeatIsTable
            ? 'Heads each card when the table doesn’t fit. {index} becomes the number, like Case 1, Case 2.'
            : '{index} becomes the entry number, like Case 1, Case 2.';
    }

    /** Older or imported limits that a respondent could never meet: shown
     *  here, refused at Publish (IMPL_PLAN_RELATED_RECORDS §5). */
    get repeatLimitError() {
        const p = limitProblems(this.repeat.min, this.repeat.max);
        if (p.min || p.max) {
            return p.min || p.max;
        }
        return this._limitsCross(this.repeat.min, this.repeat.max)
            ? 'Min rows can’t exceed Max rows.'
            : '';
    }

    /** Min above the effective maximum (blank/0 Max = 50). */
    _limitsCross(min, max) {
        const m = min === null || min === undefined || min === '' ? 1 : +min;
        const x =
            max === null || max === undefined || max === '' || +max === 0
                ? MAX_ENTRIES_PER_GROUP
                : +max;
        return m > x;
    }

    get childHeading() {
        return `Fields — ${this.childObjectLabel}`;
    }

    // ---- Fill on new records (P2.6) ----

    get repeatFills() {
        return Array.isArray(this.repeat.fill) ? this.repeat.fill : [];
    }

    /** What a fill can't set: the group's questions and the link field. */
    get fillTakenFields() {
        const taken = (this.n.elements || [])
            .map((el) => el.binding && el.binding.field)
            .filter(Boolean);
        if (this.repeat.relationshipField) {
            taken.push(this.repeat.relationshipField);
        }
        return taken;
    }

    get fillChildFields() {
        return this.childFields || [];
    }

    handleRepeatFill(event) {
        const fills = event.detail.fills || [];
        this._repeatPatch('fill', fills.length ? fills : null);
    }

    get _filledFields() {
        return new Set(this.repeatFills.map((f) => f.field));
    }

    /** Child list dedupes against fields already in THIS section (§4.4). */
    get childRows() {
        const used = new Set(
            (this.n.elements || [])
                .map((el) => el.binding && el.binding.field)
                .filter(Boolean)
        );
        // a field filled quietly on new records can't also be a question
        const filled = this._filledFields;
        // The link field (Contact ID under a Case group) is set by the save
        // itself; as a question the respondent could overwrite it (§7).
        const link = this.repeat.relationshipField;
        return (this.childFields || [])
            .filter((f) => f.apiName !== link)
            .map((f) => {
                const isFilled = filled.has(f.apiName);
                const added = used.has(f.apiName) || isFilled;
                let title = `Add ${f.label} to the group`;
                if (isFilled) {
                    title = `${f.label} is filled on new records`;
                } else if (added) {
                    title = `${f.label} is already in this group`;
                }
                return {
                    ...f,
                    added,
                    addedText: isFilled ? 'Filled' : 'Added',
                    cls: added ? 'pp-childfield added' : 'pp-childfield',
                    title
                };
            });
    }

    get childLoading() {
        return this.isRepeater && !this.childFields && !this.childError;
    }

    // ---- rules (owner ruling: THIS visibility editor stays) ----

    get ruleNoun() {
        if (this.isPage) {
            return 'page';
        }
        if (this.kind === 'section') {
            return this.isRepeater ? 'group' : 'section';
        }
        return this.isField ? 'field' : 'block';
    }

    /** The conditions dialog's title and sentence (Form Designer wording). */
    get visibilityDialogLabel() {
        return `Visibility — ${this.title}`;
    }

    get lookupFilterDialogLabel() {
        return `Filter — ${this.title}`;
    }

    get visibilityDialogDescription() {
        return `Choose when this ${this.ruleNoun} shows.`;
    }

    /** `required` stays the Behavior control's entry — checks list the rest. */
    get extraValidation() {
        return (this.n.validation || []).filter((v) => v.type !== 'required');
    }

    /** compareTo candidates = other elements, never this one. */
    get compareSources() {
        return (this.ruleSources || []).filter((s) => s.id !== this.n.id);
    }

    /** Checks are a FIELD affordance (schema: validation on elements). An
     *  address has none of its own: its only rule is Required. */
    get showChecks() {
        return this.isField && !this.isAddressQuestion;
    }

    /** An address has no placeholder: it is five labelled boxes. */
    get showPlaceholder() {
        return !this.isAddressQuestion;
    }

    // ---- address question: the search switch ----

    get isAddressQuestion() {
        return this.isField && this.cfg.inputType === 'address';
    }

    get addressConfigured() {
        return Boolean(this._addressStatus && this._addressStatus.configured);
    }

    /** Off and locked until the org has a provider, whatever the spec says. */
    get addressSearchOn() {
        return this.addressConfigured && this.cfg.addressSearch === true;
    }

    get addressSearchDisabled() {
        return !this.addressConfigured;
    }

    get addressSearchHint() {
        if (!this._addressStatus) {
            return '';
        }
        if (!this.addressConfigured) {
            return 'No address search is set up for your organization, so people type the address. An admin can set it up on the Final Settings tab.';
        }
        if (this._addressStatus.provider === 'Custom') {
            return "Suggests addresses as people type, using your organization's own address provider. Each search counts against your organization's account with that provider.";
        }
        const who = this._addressStatus.providerLabel || 'your provider';
        return `Suggests addresses as people type, using ${who}. Each search counts against your organization's account with that provider.`;
    }

    handleAddressSearch(event) {
        this._config({ addressSearch: event.target.checked });
    }

    // ---- intents ----

    _emit(name, detail) {
        this.dispatchEvent(new CustomEvent(name, { detail }));
    }

    _prop(patch) {
        this._emit('propchange', { patch });
    }

    _config(patch) {
        this._emit('configchange', { patch });
    }

    handleLabel(event) {
        this._prop({ label: event.target.value });
    }

    handlePlaceholder(event) {
        this._prop({ placeholder: event.target.value });
    }

    handleHelp(event) {
        this._prop({ help: event.target.value });
    }

    get renderAsValue() {
        return this.cfg.renderAs || 'Default';
    }

    handleRenderAs(event) {
        const renderAs = event.detail.value;
        const patch = { renderAs };
        // custom choices need rows to edit; seed picklists from describe
        if (
            ['Dropdown', 'Radio_Buttons', 'Checkbox_Group'].includes(
                renderAs
            ) &&
            !(this.cfg.options || []).length
        ) {
            patch.options = [{ label: '', value: '' }];
        }
        this._config(patch);
    }

    handleOptionChange(event) {
        const { index, field } = event.currentTarget.dataset;
        const options = (this.cfg.options || []).map((o) => ({ ...o }));
        const row = options[Number(index)];
        if (!row) {
            return;
        }
        const text = event.target.value;
        // On creation only: an option whose value was never set takes its
        // label as its value. After that, label and value are the author's
        // own, edited separately (owner 2026-09-27).
        if (field === 'label' && !row.value) {
            row.value = text;
        }
        row[field] = text;
        this._config({ options });
    }

    handleAddOption() {
        const options = [...(this.cfg.options || []), { label: '', value: '' }];
        this._config({ options });
    }

    handleRemoveOption(event) {
        const options = (this.cfg.options || []).filter(
            (_o, i) => i !== Number(event.currentTarget.dataset.index)
        );
        // never empty: Chips and Cards only draw with options, so removing
        // the last one would quietly turn the look into a choiceless radio
        this._config({
            options: options.length ? options : [{ label: '', value: '' }]
        });
    }

    handleSlider(event) {
        const { param } = event.currentTarget.dataset;
        const v = Number(event.target.value);
        // a cleared/garbage box keeps the stored value (never coerce to 0 —
        // step 0 freezes the control); the renderer sanitizes min/max order
        if (!Number.isFinite(v)) {
            return;
        }
        if (param === 'step' && v <= 0) {
            return;
        }
        this._config({ slider: { ...this.slider, [param]: v } });
    }

    /** Slider readout units — "$" + "225" + " / night". */
    handleSliderAffix(event) {
        const patch =
            event.currentTarget.dataset.side === 'prefix'
                ? { valuePrefix: event.target.value }
                : { valueSuffix: event.target.value };
        this._config(patch);
    }

    handleWidth(event) {
        this._prop({ width: Number(event.detail.value) });
    }

    // content
    handleRichText(event) {
        this._config({ html: event.target.value });
    }

    /** Display text and Callout: text that can hold answers (DEFERRED 80). */
    handleAnswerText(event) {
        this._config({ html: event.detail.value });
    }

    handleImageAlt(event) {
        this._config({ alt: event.target.value });
    }

    handleImageSize(event) {
        this._config({ size: event.detail.value });
    }

    handleCalloutTone(event) {
        this._config({ variant: event.detail.value });
    }

    handleSpacerSize(event) {
        this._config({ size: event.detail.value });
    }

    handleConsentToggle(event) {
        this._prop({
            required: event.detail.value === 'required'
        });
    }

    handleBlockStyle(event) {
        this._emit('blockstylechange', {
            style: event.detail.value
        });
    }

    /** Upload → Salesforce File → {src, versionId} into config (legacy
     *  _uploadAndStore; the previous file is cleaned up on replace). */
    handleImageUpload(event) {
        const file = event.target.files && event.target.files[0];
        event.target.value = ''; // allow re-picking the same file
        if (!file) {
            return;
        }
        const previousVersionId = this.cfg.versionId;
        this.uploading = true;
        this.uploadError = undefined;
        const reader = new FileReader();
        reader.onload = async () => {
            try {
                const res = await uploadImage({
                    base64Data: reader.result,
                    fileName: file.name,
                    formId: this.formId
                });
                this._config({ src: res.url, versionId: res.contentVersionId });
                if (previousVersionId) {
                    deleteImage({
                        contentVersionId: previousVersionId,
                        formId: this.formId || null
                    });
                }
            } catch (e) {
                this.uploadError =
                    (e && e.body && e.body.message) ||
                    'The image could not be uploaded.';
            } finally {
                this.uploading = false;
            }
        };
        reader.readAsDataURL(file);
    }

    handleImageRemove() {
        const previousVersionId = this.cfg.versionId;
        this._config({ src: null, versionId: null });
        if (previousVersionId) {
            deleteImage({
                contentVersionId: previousVersionId,
                formId: this.formId || null
            });
        }
    }

    // section
    handleTitle(event) {
        this._prop({ title: event.target.value });
    }

    handleDescription(event) {
        this._prop({ description: event.target.value });
    }

    handleColumns(event) {
        this._prop({ columns: Number(event.detail.value) });
    }

    // lightning-input toggles: the new state is event.target.checked
    handleHeaderToggle(event) {
        this._prop({ showHeader: event.target.checked });
    }

    handleCollapsibleToggle(event) {
        this._prop({ collapsible: event.target.checked });
    }

    handleCollapsedDefaultToggle(event) {
        this._prop({ defaultCollapsed: event.target.checked });
    }

    handleIconSearch(event) {
        this.iconSearch = event.target.value;
    }

    /** Arrows, Home and End move between icons. Up and Down go by what is on
     *  screen, because a topic's last row is rarely full. */
    handleIconKey(event) {
        const all = [...this.template.querySelectorAll('.pp-ic')];
        const at = all.indexOf(event.currentTarget);
        const next = {
            ArrowRight: () => all[at + 1],
            ArrowLeft: () => all[at - 1],
            ArrowDown: () => nextRow(all, at, 1),
            ArrowUp: () => nextRow(all, at, -1),
            Home: () => all[0],
            End: () => all[all.length - 1]
        }[event.key];
        if (!next) return;
        event.preventDefault();
        const target = next();
        if (!target) return;
        this._iconStop = target.dataset.icon;
        target.focus();
    }

    /** Leaving the picker hands the tab stop back to the chosen icon. */
    handleIconBlur(event) {
        const to = event.relatedTarget;
        if (!to || !to.dataset || !to.dataset.icon) this._iconStop = null;
    }

    handleSelectIcon(event) {
        this._iconStop = event.currentTarget.dataset.icon;
        this._prop({ icon: event.currentTarget.dataset.icon });
    }

    handleClearIcon() {
        this._prop({ icon: null });
    }

    // page
    handlePageName(event) {
        this._prop({ name: event.target.value });
    }

    // repeater
    _repeatPatch(key, value) {
        this._emit('repeatchange', { patch: { [key]: value } });
    }

    handleRepeatStyle(event) {
        this._repeatPatch('style', event.detail.value);
    }

    handleAddLabel(event) {
        this._repeatPatch('addLabel', event.target.value);
    }

    handleEntryLabel(event) {
        this._repeatPatch('entryLabel', event.target.value);
    }

    handleRemoveLabel(event) {
        this._repeatPatch('removeLabel', event.target.value);
    }

    /** Says what's wrong under the box and saves nothing (5.19); a good
     *  value clears it. */
    /** Which limit box holds a refused value right now: { min, max }. */
    _refusedLimits = {};

    _limitInput(input, message) {
        this._refusedLimits = {
            ...this._refusedLimits,
            [input.dataset.prop]: Boolean(message)
        };
        if (typeof input.setCustomValidity === 'function') {
            input.setCustomValidity(message || '');
            input.reportValidity();
        }
        return !message;
    }

    /** Min rows: a whole number 0–50, never above the effective maximum.
     *  Blank = the default of 1. */
    handleMin(event) {
        const input = event.target;
        const v = input.value;
        const problem =
            limitProblems(v, null).min ||
            (this._limitsCross(v, this.repeat.max)
                ? 'Min rows can’t exceed Max rows.'
                : '');
        if (this._limitInput(input, problem)) {
            this._repeatPatch('min', v === '' ? null : Number(v));
            this._recheckLimit('max', null, v);
        }
    }

    /** Max rows: blank or 0 = up to 50, else a whole number 1–50 that is
     *  not below Min. */
    handleMax(event) {
        const input = event.target;
        const v = input.value;
        const problem =
            limitProblems(null, v).max ||
            (this._limitsCross(this.repeat.min, v)
                ? 'Max rows can’t be less than Min rows.'
                : '');
        if (this._limitInput(input, problem)) {
            this._repeatPatch('max', v === '' || +v === 0 ? null : Number(v));
            this._recheckLimit('min', v, null);
        }
    }

    /**
     * After one box saves, the other box may hold a value that was refused
     * only because of it (Min 5 against Max 3, then Max raised to 10). Its
     * message must not outlive the reason: check it again, and save it now
     * that it fits.
     */
    _recheckLimit(prop, newMax, newMin) {
        const input = this.template.querySelector(`[data-prop="${prop}"]`);
        if (!input || !this._refusedLimits[prop]) {
            return; // nothing was refused there
        }
        const v = input.value;
        const problem =
            prop === 'min'
                ? limitProblems(v, null).min ||
                  (this._limitsCross(v, newMax)
                      ? 'Min rows can’t exceed Max rows.'
                      : '')
                : limitProblems(null, v).max ||
                  (this._limitsCross(newMin, v)
                      ? 'Max rows can’t be less than Min rows.'
                      : '');
        if (this._limitInput(input, problem)) {
            this._repeatPatch(
                prop,
                v === '' || (prop === 'max' && +v === 0) ? null : Number(v)
            );
        }
    }

    handleAddChildField(event) {
        const apiName = event.currentTarget.dataset.api;
        const field = (this.childFields || []).find(
            (f) => f.apiName === apiName
        );
        if (!field) {
            return;
        }
        const used = (this.n.elements || []).some(
            (el) => el.binding && el.binding.field === apiName
        );
        if (used || this._filledFields.has(apiName)) {
            return;
        }
        this._emit('addchildfield', { field: { ...field } });
    }

    // rules
    handleRuleChange(event) {
        this._prop({ visibility: event.detail.value });
    }

    handleValidationChange(event) {
        this._emit('validationchange', { entries: event.detail.entries });
    }
}
