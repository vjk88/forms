import { LightningElement, api } from 'lwc';

/**
 * finalStartingValue — the inspector's "Starting value" group (DEFERRED 56,
 * IMPL_PLAN_LINK_PREFILL §7.1; mock: mocks/link-prefill-mock.html).
 *
 * Two things a question can start with when the form opens:
 *   - a DEFAULT VALUE the author sets (text, number, date or Today, a choice
 *     by value, ticked/not ticked, Yes/No);
 *   - a value from the LINK, by a `q-` tag (switch + tag), or — on a Form,
 *     for signed-in people — by the bound field's API name (a fact, no
 *     switch).
 *
 * Emits intent only (`startingvaluechange`, detail `{ defaultValue }` or
 * `{ linkPrefill }`); the Studio writes the spec. `defaultValue: undefined`
 * means "clear it".
 */

/** The tag after `q-`: letters/digits first, then letters, digits, - or _. */
const TAG_BODY = /^[a-z0-9][a-z0-9_-]{0,27}$/;
const TAG_PREFIX = 'q-';
const TEXT_INPUTS = new Set([
    'text',
    'textarea',
    'email',
    'phone',
    'tel',
    'url'
]);
const NUMBER_INPUTS = new Set(['number', 'currency', 'percent', 'slider']);
const MULTI_RENDER = new Set(['Checkbox_Group', 'Custom_MultiSelect']);

/**
 * What the default-value control is for this element, or null when the
 * question takes no default (lookup, address, file, display…).
 */
export function startingKind(el) {
    if (!el) return null;
    const cfg = el.config || {};
    if (el.type === 'yesNo') return 'yesNo';
    if (el.type === 'consent') return 'boolean';
    if (el.type === 'imageChoice') return cfg.multiple ? 'multi' : 'choice';
    if (el.type !== 'field') return null;
    const input = String(
        (el.render && el.render.inputType) || cfg.inputType || 'text'
    ).toLowerCase();
    if (input === 'textarea') return 'textarea';
    if (TEXT_INPUTS.has(input)) return 'text';
    if (NUMBER_INPUTS.has(input)) return 'number';
    if (input === 'date') return 'date';
    if (input === 'checkbox') return 'boolean';
    if (input === 'reference' || input === 'lookup') return 'lookup';
    if (input === 'picklist') {
        return MULTI_RENDER.has(cfg.renderAs) ? 'multi' : 'choice';
    }
    return null;
}

/** A fresh random tag: `q-` + a letter + 3 letters/digits, not in `taken`. */
export function mintTag(taken) {
    const letters = 'abcdefghijkmnpqrstuvwxyz';
    const chars = letters + '23456789';
    const used = new Set((taken || []).map((t) => String(t).toLowerCase()));
    for (let i = 0; i < 200; i++) {
        let tag = letters[Math.floor(Math.random() * letters.length)];
        for (let j = 0; j < 3; j++) {
            tag += chars[Math.floor(Math.random() * chars.length)];
        }
        if (!used.has(TAG_PREFIX + tag)) return TAG_PREFIX + tag;
    }
    return TAG_PREFIX + Date.now().toString(36).slice(-6);
}

/** Why a tag body can't be used, or null. */
export function tagProblem(body, taken) {
    const b = String(body || '').toLowerCase();
    if (!TAG_BODY.test(b) || b.includes('__')) {
        return 'Use letters, digits, - or _ (never two _ in a row), up to 28 characters, starting with a letter or digit.';
    }
    const used = new Set((taken || []).map((t) => String(t).toLowerCase()));
    if (used.has(TAG_PREFIX + b)) {
        return 'Another question already uses this tag. Type another, or press New random tag.';
    }
    return null;
}

export default class FinalStartingValue extends LightningElement {
    _node;

    /**
     * The selected element (read-only; never mutated). The inspector reuses
     * this component when another question is picked, so anything typed or
     * chosen here for the last question (a draft tag and its error, "A date"
     * mode, "Copied") is forgotten when the question changes.
     */
    @api
    get node() {
        return this._node;
    }
    set node(value) {
        const changed = (this._node && this._node.id) !== (value && value.id);
        this._node = value;
        if (changed) {
            this._draftTag = null;
            this.tagError = null;
            this._dateModePicked = null;
            this.copyState = null;
        }
    }
    /** 'form' | 'survey' | 'freeform' */
    @api formType;
    @api formIsPublic = false;
    /** The question sits inside a repeating group: nothing to show. */
    @api inRepeat = false;
    /** Tags other questions on this form use (lower-cased). */
    @api otherTags = [];

    /** The tag body being typed, when it isn't valid yet. */
    _draftTag = null;
    tagError = null;
    /** null | 'copied' | 'failed' */
    copyState = null;

    get n() {
        return this.node || {};
    }

    get kind() {
        return startingKind(this.node);
    }

    get isForm() {
        return !this.formType || this.formType === 'form';
    }

    get isLookup() {
        return this.kind === 'lookup';
    }

    get boundField() {
        const b = this.n.binding;
        return (b && b.field) || null;
    }

    /** The whole group is hidden when the question takes no starting value. */
    get show() {
        return Boolean(this.kind) && !this.inRepeat;
    }

    // ---------------------------------------------------------- default

    get hasDefaultControl() {
        return this.kind && this.kind !== 'lookup';
    }

    /** The default as stored: top-level key first, legacy config second. */
    get currentDefault() {
        const n = this.n;
        if (Object.prototype.hasOwnProperty.call(n, 'defaultValue')) {
            return n.defaultValue;
        }
        return n.config ? n.config.defaultValue : undefined;
    }

    get isTextDefault() {
        return this.kind === 'text';
    }
    get isTextareaDefault() {
        return this.kind === 'textarea';
    }
    get isNumberDefault() {
        return this.kind === 'number';
    }
    get isDateDefault() {
        return this.kind === 'date';
    }
    get isChoiceDefault() {
        return this.kind === 'choice';
    }
    get isMultiDefault() {
        return this.kind === 'multi';
    }
    get isBooleanDefault() {
        return this.kind === 'boolean';
    }
    get isYesNoDefault() {
        return this.kind === 'yesNo';
    }

    get textInputType() {
        const input = String(
            (this.n.config && this.n.config.inputType) || 'text'
        ).toLowerCase();
        if (input === 'email') return 'email';
        if (input === 'url') return 'url';
        if (input === 'phone' || input === 'tel') return 'tel';
        return 'text';
    }

    get scalarDefault() {
        const v = this.currentDefault;
        return v === undefined || v === null || typeof v === 'object'
            ? ''
            : String(v);
    }

    get options() {
        return ((this.n.config && this.n.config.options) || [])
            .filter((o) => o && o.value !== undefined && o.value !== null)
            .map((o) => ({
                label: o.label || String(o.value),
                value: String(o.value)
            }));
    }

    get choiceOptions() {
        return [{ label: 'None', value: '' }, ...this.options];
    }

    get choiceValue() {
        const v = this.currentDefault;
        return typeof v === 'string' || typeof v === 'number' ? String(v) : '';
    }

    get multiValue() {
        const v = this.currentDefault;
        return Array.isArray(v) ? v.map(String) : [];
    }

    /** A choice default whose value is no longer one of the options. */
    get staleChoice() {
        if (!this.isChoiceDefault && !this.isMultiDefault) return null;
        const values = new Set(this.options.map((o) => o.value));
        const picked = this.isMultiDefault
            ? this.multiValue
            : this.choiceValue
              ? [this.choiceValue]
              : [];
        return picked.find((v) => !values.has(v)) || null;
    }

    get dateMode() {
        const v = this.currentDefault;
        if (v && typeof v === 'object' && v.today === true) return 'today';
        if (typeof v === 'string' && v) return 'date';
        return this._dateModePicked || 'none';
    }
    _dateModePicked = null;

    get dateSeg() {
        return {
            options: [
                { label: 'None', value: 'none' },
                { label: 'Today', value: 'today' },
                { label: 'A date', value: 'date' }
            ],
            value: this.dateMode
        };
    }

    get showDatePicker() {
        return this.dateMode === 'date';
    }

    get dateValue() {
        const v = this.currentDefault;
        return typeof v === 'string' ? v : '';
    }

    get booleanSeg() {
        return {
            options: [
                { label: 'Not ticked', value: 'off' },
                { label: 'Ticked', value: 'on' }
            ],
            value: this.currentDefault === true ? 'on' : 'off'
        };
    }

    get yesNoSeg() {
        const v = this.currentDefault;
        return {
            options: [
                { label: 'None', value: 'none' },
                { label: 'Yes', value: 'yes' },
                { label: 'No', value: 'no' }
            ],
            value: v === true ? 'yes' : v === false ? 'no' : 'none'
        };
    }

    _emitDefault(value) {
        this.dispatchEvent(
            new CustomEvent('startingvaluechange', {
                detail: { defaultValue: value }
            })
        );
    }

    handleTextDefault(event) {
        const v = event.target.value;
        this._emitDefault(v === '' || v === null ? undefined : v);
    }

    handleNumberDefault(event) {
        const raw = event.target.value;
        const n = raw === '' || raw === null ? NaN : Number(raw);
        this._emitDefault(Number.isFinite(n) ? n : undefined);
    }

    handleDateMode(event) {
        const mode = event.detail.value;
        this._dateModePicked = mode;
        if (mode === 'today') this._emitDefault({ today: true });
        else if (mode === 'none') this._emitDefault(undefined);
        // 'A date' waits for the picker
    }

    handleDateDefault(event) {
        const v = event.target.value;
        this._emitDefault(v ? v : undefined);
    }

    handleChoiceDefault(event) {
        const v = event.detail.value;
        this._emitDefault(v ? v : undefined);
    }

    handleMultiDefault(event) {
        const v = event.detail.value || [];
        this._emitDefault(v.length ? [...v] : undefined);
    }

    handleBooleanDefault(event) {
        this._emitDefault(event.detail.value === 'on' ? true : undefined);
    }

    handleYesNoDefault(event) {
        const v = event.detail.value;
        this._emitDefault(v === 'yes' ? true : v === 'no' ? false : undefined);
    }

    // ------------------------------------------------------------- link

    /** A signed-in person's link fills a Form field by its API name. */
    /**
     * The fact box, whenever the tag switch isn't there to carry the field
     * name: a private Form, and a public Form's lookup (no switch). A public
     * Form's other questions fold the field name into the example lines
     * instead (mock C), next to the tag guests use.
     */
    get showFieldNameFact() {
        return this.isForm && Boolean(this.boundField) && !this.showSwitch;
    }

    /** The toggle's accessible name says what the badge shows. */
    get switchLabel() {
        return this.isLookup
            ? 'Prefill from link (signed in only)'
            : 'Prefill from link';
    }

    get fieldNameParam() {
        return `?c__${this.boundField}=`;
    }

    /**
     * The tag switch: Survey and Freeform always; a Form only when it is
     * public (tags are what guests use); never on a Form lookup (guests
     * never fill lookups, and signed-in people already use the field name).
     */
    get showSwitch() {
        if (this.isForm) {
            return Boolean(this.formIsPublic) && !this.isLookup;
        }
        return true;
    }

    get lp() {
        return this.n.linkPrefill || null;
    }

    get switchOn() {
        return Boolean(this.lp && this.lp.enabled);
    }

    get tagBody() {
        if (this._draftTag !== null) return this._draftTag;
        const tag = (this.lp && this.lp.tag) || '';
        return tag.toLowerCase().startsWith(TAG_PREFIX)
            ? tag.slice(TAG_PREFIX.length)
            : tag;
    }

    get fullTag() {
        return TAG_PREFIX + this.tagBody;
    }

    get showLookupBadge() {
        return this.isLookup;
    }

    get switchHint() {
        if (this.isLookup) {
            return 'The link carries the record’s Id. It fills only if the person can see that record.';
        }
        if (this.isForm) {
            return 'Guest links need a tag. Field names never appear in a public link.';
        }
        if (this.kind === 'multi') {
            return 'Separate several options with commas. The link must carry option values.';
        }
        if (this.kind === 'choice') {
            return 'The link must carry the option’s value.';
        }
        if (this.kind === 'boolean' || this.kind === 'yesNo') {
            return 'true / false, yes / no or 1 / 0.';
        }
        return 'A link that carries this tag fills the answer.';
    }

    get tagHelp() {
        return this.isLookup
            ? 'Guest links skip this question, so a record’s name never reaches the public. Filling it also runs any Autofill rules that use this lookup.'
            : 'Random so nobody can tell which question it fills. Rename it if you like; links already sent stop working.';
    }

    /** People can edit a link, so a read-only question can still change. */
    get showReadOnlyWarning() {
        if (!this.n.readOnly) return false;
        return this.switchOn || this.showFieldNameFact;
    }

    /** The help under the default, in plain view (it also says who wins). */
    get defaultHint() {
        if (this.kind === 'choice' || this.kind === 'multi') {
            return 'Picked from this question’s options and saved by value, so renaming a label keeps it. A link value replaces it.';
        }
        if (this.kind === 'date') {
            return '“Today” is the day the person opens the form, in their time zone. A link value replaces it.';
        }
        return 'Filled in when the form opens. A link value replaces it.';
    }

    /** What Copy copies, and exactly what the box shows first. */
    get exampleLine() {
        if (!this.switchOn) return null;
        return `?${this.fullTag}=`;
    }

    /** "Guests:" on a Form whose fields fill by name; plain "Link:" else. */
    get exampleLead() {
        return this.isForm && this.boundField ? 'Guests:' : 'Link:';
    }

    /** The other ways to write it: inside Salesforce, and by field name. */
    get exampleOthers() {
        const field = this.isForm ? this.boundField : null;
        if (field) {
            return [
                {
                    key: 'site',
                    label: 'Signed in on the site:',
                    code: `?${this.fullTag}= or ?${field}=`
                },
                {
                    key: 'sf',
                    label: 'Inside Salesforce:',
                    code: `?c__${this.fullTag}= or ?c__${field}=`
                }
            ];
        }
        return [
            {
                key: 'sf',
                label: 'Inside Salesforce:',
                code: `?c__${this.fullTag}=`
            }
        ];
    }

    get copyLabel() {
        if (this.copyState === 'copied') return 'Copied';
        if (this.copyState === 'failed') return 'Couldn’t copy';
        return 'Copy';
    }

    handleSwitch(event) {
        const on = event.target.checked;
        const existing = this.lp && this.lp.tag;
        const tag = existing || mintTag(this.otherTags);
        this._draftTag = null;
        this.tagError = null;
        this._emitLink({ enabled: on, tag });
    }

    handleTagInput(event) {
        const body = String(event.target.value || '')
            .trim()
            .toLowerCase();
        const problem = tagProblem(body, this.otherTags);
        // the error sits on the box itself (5.19): red edge + its message
        const input = event.target;
        if (input && typeof input.setCustomValidity === 'function') {
            input.setCustomValidity(problem || '');
            if (typeof input.reportValidity === 'function') {
                input.reportValidity();
            }
        }
        if (problem) {
            // keep what they typed; nothing is written until it's valid
            this._draftTag = body;
            this.tagError = problem;
            return;
        }
        this._draftTag = null;
        this.tagError = null;
        this._emitLink({ enabled: this.switchOn, tag: TAG_PREFIX + body });
    }

    handleNewTag() {
        this._draftTag = null;
        this.tagError = null;
        this._emitLink({
            enabled: this.switchOn,
            tag: mintTag(this.otherTags)
        });
    }

    async handleCopy() {
        try {
            await navigator.clipboard.writeText(this.exampleLine);
            this.copyState = 'copied';
        } catch {
            this.copyState = 'failed';
        }
    }

    _emitLink(linkPrefill) {
        this.dispatchEvent(
            new CustomEvent('startingvaluechange', {
                detail: { linkPrefill }
            })
        );
    }
}
