import { LightningElement, api } from 'lwc';
import { placeValidationTarget } from 'c/finalViewDestination';
import {
    shouldAdvanceOnKey,
    isMultilineTarget,
    resolveAdvanceOrigin
} from 'c/finalStepFlow';
import { applyScaleRowLayout } from 'c/finalScaleLayout';
import { lookOf, optionsFor, matrixPoints } from 'c/finalChoiceLook';
import { t, agreementPoints, emojiName, questionText } from 'c/finalTranslate';

function sameChoiceValue(left, right) {
    return (
        left === right ||
        (Array.isArray(left) &&
            Array.isArray(right) &&
            left.length === right.length &&
            left.every((value, index) => value === right[index]))
    );
}

/**
 * finalElementRenderer — one spec element.
 *
 * Types (schema §4 / BUILDER_SURFACES §1): `field` with Display-as variants
 * (renderAs: dropdown / radio / checkbox group / multi-select / toggle /
 * slider), plus the content roster — richText, image, callout, divider,
 * spacer, consent, emptySpace, file. Unknown types render the forward-compat
 * placeholder, never crash the form.
 *
 * Emits plain non-composed `valuechange` events — no bubbles/composed
 * (catalog §2). Consent is a boolean answer; its "acceptance required" is an
 * ordinary required validation entry (false fails required — engine §7).
 */

/**
 * Spec inputType → lightning-input type.
 *
 * Anything missing here falls through to 'text', which is silent and wrong:
 * a DateTime field rendered as a free-text box accepts "ghfhfhfghfh". Keep
 * this in step with `FinalStudioController.inputTypeOf`, which is what
 * decides the spec vocabulary in the first place.
 */
const INPUT_TYPES = {
    text: 'text',
    email: 'email',
    phone: 'tel',
    number: 'number',
    currency: 'number',
    percent: 'number',
    date: 'date',
    datetime: 'datetime',
    url: 'url',
    checkbox: 'checkbox'
};

/** The five text parts of an address answer, and the three that "required"
 *  demands (street, city, country) with their runtime labels. */
const ADDRESS_TEXT_KEYS = [
    'street',
    'city',
    'province',
    'postalCode',
    'country'
];
const ADDRESS_REQUIRED_PARTS = [
    ['street', 'Final_Run_AddressStreet'],
    ['city', 'Final_Run_AddressCity'],
    ['country', 'Final_Run_AddressCountry']
];

/**
 * The address answer: only the parts that hold something, or null when no
 * text part is left (so every existing blank check keeps working). The two
 * codes and the coordinates travel only with a search pick; a hand edit
 * calls this without `fromPick`, which leaves them out.
 */
function normaliseAddress(parts, fromPick = false) {
    const out = {};
    ADDRESS_TEXT_KEYS.forEach((k) => {
        const v = parts[k];
        if (typeof v === 'string' && v.trim() !== '') {
            out[k] = fromPick ? v.trim() : v;
        }
    });
    if (Object.keys(out).length === 0) {
        return null;
    }
    if (fromPick) {
        ['provinceCode', 'countryCode'].forEach((k) => {
            const v = parts[k];
            if (typeof v === 'string' && v.trim() !== '') {
                out[k] = v.trim();
            }
        });
        ['latitude', 'longitude'].forEach((k) => {
            const v = parts[k];
            if (typeof v === 'number' && Number.isFinite(v)) {
                out[k] = v;
            }
        });
    }
    return out;
}

/** Mirrors `FinalSubmitService.MAX_FILE_B64_CHARS` in raw-byte terms — base64
 *  inflates by 4/3, and the SERVER is the enforcement point. This copy exists
 *  only so a doomed file is refused before the user waits for an upload.
 *  The value is MEASURED against Apex's 6 MB synchronous heap (the submit path
 *  holds the base64 three times over) — see the constant's comment there
 *  before changing it. ~880 KB of real file. */
const MAX_FILE_B64_CHARS = 1200000;
const MAX_FILE_BYTES = Math.floor((MAX_FILE_B64_CHARS * 3) / 4);

/** Decoded byte count of a base64 payload, padding accounted for. */
function b64Bytes(b64) {
    if (!b64) {
        return 0;
    }
    const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
    return Math.max(0, Math.floor((b64.length * 3) / 4) - pad);
}

function formatBytes(bytes) {
    if (bytes < 1024) {
        return `${bytes} B`;
    }
    const kb = bytes / 1024;
    return kb < 1024 ? `${Math.round(kb)} KB` : `${(kb / 1024).toFixed(1)} MB`;
}

/** FileReader gives a data URL; the wire carries bare base64 (schema §8), so
 *  the `data:…;base64,` prefix is stripped here rather than server-side. */
function readAsBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = reader.onabort = () => reject(reader.error);
        reader.onload = () => {
            const result = String(reader.result || '');
            const comma = result.indexOf(',');
            resolve(comma >= 0 ? result.slice(comma + 1) : result);
        };
        reader.readAsDataURL(file);
    });
}

const SPACER_HEIGHTS = { small: 12, medium: 28, large: 56 };

/** el.value as a number, or null. Prefill and REST payloads legally send
 *  numerics as strings ("4") — coerce, never typeof-gate. The slider
 *  learned this in #187; scale and likert share the rule now. */
function numericAnswer(raw) {
    if (typeof raw !== 'number' && typeof raw !== 'string') {
        return null;
    }
    if (raw === '' || isNaN(Number(raw))) {
        return null;
    }
    return Number(raw);
}

const IMAGE_SIZE_WIDTHS = {
    small: '160px',
    medium: '320px',
    large: '520px',
    full: '100%',
    fit: 'auto'
};

/** Jump numbers already acted on (IMPL_PLAN_BLOCKED_MESSAGE §3). Module-level
 *  on purpose: a renderer destroyed and recreated — an Accordion panel closed
 *  and reopened, a page left and come back to — must not replay a jump. */
const focusDone = new Set();

/** Where the cursor goes, best first: the question's own control, then a
 *  roving radio/chip group's current stop, then any plain control. Tiers,
 *  because one selector list answers in DOCUMENT order, not list order. */
const FOCUS_TIERS = [
    'lightning-input, lightning-textarea, lightning-combobox, lightning-radio-group, lightning-checkbox-group, lightning-slider, c-final-lookup',
    '[tabindex="0"]',
    'input:not([tabindex="-1"]), textarea, select, button:not([disabled])'
];

const CALLOUT_ICONS = {
    info: 'utility:info',
    success: 'utility:success',
    warning: 'utility:warning',
    error: 'utility:error'
};

// Survey scale family (SURVEY_PLAN §2.2, slice S2): one interaction grammar —
// an ordered row of ≥44px radio chips; selected = accent fill (catalog law).
const EMOJI_FACES = ['😠', '😕', '😐', '🙂', '😍'];
const RATING_GLYPHS = { star: '★', heart: '♥', thumb: '👍' };
const SCALE_SIZES = [5, 7, 10];

export default class FinalElementRenderer extends LightningElement {
    get questionLabels() {
        return this.cfg.questionLabels;
    }
    _t(name, ...args) {
        return questionText(this.questionLabels, name, ...args);
    }

    _element;
    @api
    get element() {
        return this._element;
    }
    set element(value) {
        const previous = this._element;
        if (
            value?.id !== previous?.id ||
            value?.upload?.context !== previous?.upload?.context
        ) {
            this._fileReadGeneration += 1;
            this._localFiles = undefined;
            this.fileError = undefined;
        }

        // Preview reconciliation is authoritative over widget-local caches.
        const previewChanged =
            value?.previewRevision !== undefined &&
            (value.previewRevision !== previous?.previewRevision ||
                value.id !== previous?.id);
        if (previewChanged) {
            this._fileReadGeneration += 1;
            this._scaleValue = undefined;
            this._rankOrder = undefined;
            this._matrixPicks = undefined;
            this._sliderVal = undefined;
            this._sliderSent = undefined;
            this._localFiles = undefined;
            this.fileError = undefined;
        }
        this._element = value;
        // An echo of a chip edit preserves the open Other input and its
        // untrimmed text. A different parent answer replaces local state.
        const isChoiceEcho =
            this._choiceSent !== undefined &&
            sameChoiceValue(value?.value, this._choiceSent);
        if (
            previewChanged ||
            !previous ||
            value?.id !== previous.id ||
            (!isChoiceEcho && !sameChoiceValue(value?.value, previous.value))
        ) {
            this._hydrateChoice();
        }
        this._loadStandardLookup();
    }

    /** Keyboard-advance must be decided HERE: past this shadow boundary LWS
     *  retargets keydown origins to this host, so a nav layout cannot tell
     *  an input Enter from a chip Enter (org QA 2026-08-01 — chip Enter
     *  advanced without selecting). Inside our own scope origins are still
     *  real elements (or decidable lightning-* hosts); when one qualifies we
     *  re-emit the semantic `advancekey`, and `advancefocus` mirrors the
     *  multiline state for the helper wording. Navs ignore raw keydown /
     *  focusin from this subtree (fromElementRenderer).
     *  Wired in connectedCallback, NOT the constructor — a constructor
     *  template listener registers in jsdom but never fires under
     *  production LWS (org probe 2026-08-01); the guard survives LWR
     *  reconnects without double-adding. */
    _advanceWired = false;

    connectedCallback() {
        // The public site can put a kept page back into a fresh world, which
        // refuses a class from the old one: fetch it again every time
        // (finalFormViewer._refreshNavCtor tells the whole story).
        this.standardLookup = undefined;
        this._loadStandardLookup();
        if (this._advanceWired) {
            return;
        }
        this._advanceWired = true;
        this.template.addEventListener('keydown', (event) => {
            const origin = resolveAdvanceOrigin(
                event.composedPath ? event.composedPath() : [],
                event.target
            );
            if (shouldAdvanceOnKey(event, origin)) {
                this.dispatchEvent(
                    new CustomEvent('advancekey', {
                        bubbles: true,
                        composed: true
                    })
                );
            }
        });
        this.template.addEventListener('focusin', (event) => {
            const origin = resolveAdvanceOrigin(
                event.composedPath ? event.composedPath() : [],
                event.target
            );
            this.dispatchEvent(
                new CustomEvent('advancefocus', {
                    bubbles: true,
                    composed: true,
                    detail: { multiline: isMultilineTarget(origin) }
                })
            );
        });
    }

    /** Scale-family local selection. MUST be a DECLARED field — LWC only
     *  tracks declared fields; an expando assignment never repaints (the
     *  S2 "selection doesn't paint" bug). */
    _scaleValue;

    /** Choice-family local state (S3) — same declared-field law. */
    _choiceValue;
    _choiceValues;
    _choiceSent;
    _otherOn = false;
    _otherText = '';

    /** S4 local state: ranking order (array of values), matrix picks
     *  (REASSIGNED map — mutation never repaints). Ranking drag (#25):
     *  _rankDrag = { from, slot, pointerId } while a grip is held (slot = the
     *  gap the item would land in, 0..n); _rankAnnouncement = the polite
     *  "X moved to 2 of 5"; _rankFocus = the arrow to focus after the move
     *  renders. */
    _rankOrder;
    _matrixPicks;
    _rankDrag;
    _rankAnnouncement = '';
    _rankFocus;
    _rankKeyHandler;

    /** Slider local state (same declared-field law): _sliderVal covers live
     *  drag + hosts that don't round-trip answers; _sliderSent remembers our
     *  own echo so an EXTERNAL el.value write (prefill, reset) wins over it. */
    _sliderVal;
    _sliderSent;

    /** File upload: local picks (win over the hydrated answer), the drag-over
     *  flag, and the client-side rejection message. */
    _localFiles;
    _fileReadGeneration = 0;
    _fileDragging = false;
    fileError;

    get el() {
        return this.element || {};
    }

    get cfg() {
        return this.el.config || {};
    }

    get isField() {
        return this.el.type === 'field';
    }

    /** A calculated answer the viewer worked out (`el.calculated`, #78). */
    get isCalculated() {
        return this.el.type === 'formula';
    }

    get calc() {
        return this.el.calculated || { text: '', blank: true };
    }

    get showCalcLabel() {
        return this.el.labelPosition !== 'hidden' && Boolean(this.el.label);
    }

    get calcValueClass() {
        return this.calc.error
            ? 'field-calc-value field-calc-value--error'
            : 'field-calc-value';
    }

    /** Validation failures annotated by the viewer after a blocked advance
     *  or submit (`el.errors`) — rendered inline, themeable, live-updating. */
    get errors() {
        return this.el.errors || [];
    }

    get hasErrors() {
        return this.errors.length > 0;
    }

    /** The question-level error list. An address question's part messages are
     *  already drawn on the parts themselves, so the list stays for the
     *  generic all-blank message and for server refusals. */
    get fieldErrors() {
        if (this.isAddress && this.addressInvalidPart) return [];
        // The searchable lookup owns its first error. Its locked pill and
        // guest notice have no alert, so keep the full list in those cases.
        if (
            this.isLookup &&
            !this.lookupGuestBlocked &&
            !((this.el.readOnly || this.el.disabled) && this.el.value)
        ) {
            return this.errors.filter(
                (message) => message !== this.lookupError
            );
        }
        return this.errors;
    }

    /** The blocked click this question was last changed after. */
    _changedAfter;

    /** A blocked click can turn many questions red at once, and a screen
     *  reader reads every alert the moment it appears. So only two speak: the
     *  one the click landed on, and one the person has changed since. The
     *  rest say their error when reached. */
    get errorIsQuiet() {
        const { blockedClick, focusRequest } = this.el;
        return Boolean(
            blockedClick && !focusRequest && this._changedAfter !== blockedClick
        );
    }

    get errorsRole() {
        return this.errorIsQuiet ? null : 'alert';
    }

    get showFieldErrors() {
        return this.hasErrors && this.fieldErrors.length > 0;
    }

    // ---- Display-as variants (BUILDER_SURFACES §2: config.renderAs) ----

    /**
     * The element's own choice wins; otherwise the form's default for this
     * field type; otherwise the schema's. One getter feeds every variant
     * below, so a form-level default reaches all of them at once.
     */
    get renderAs() {
        return (
            this.cfg.renderAs || (this.el && this.el.renderDefault) || 'Default'
        );
    }

    /** Which tile the Studio shows for this field (c/finalChoiceLook), the
     *  form-level default included. */
    get choiceLook() {
        return lookOf(this.cfg, this.el && this.el.renderDefault);
    }

    /** Options: the author's rows, except a picklist on Default to schema,
     *  which shows Salesforce's own labels (c/finalChoiceLook optionsFor). */
    get options() {
        return optionsFor(this.cfg, this.choiceLook.look).map((o) => ({
            label: o.label || o.value,
            value: o.value,
            // Card Deck parity (owner 2026-08-01) — the normalize was
            // silently dropping the per-option extras
            emoji: o.emoji,
            description: o.description
        }));
    }

    /** Radio, checkbox and dropdown take plain text: the emoji goes in
     *  front of the label (a sublabel can't be drawn there at all). */
    get nativeOptions() {
        return this.options.map((o) => ({
            label: o.emoji ? `${o.emoji} ${o.label}` : o.label,
            value: o.value
        }));
    }

    get hasOptions() {
        return this.options.length > 0;
    }

    get isRadioGroup() {
        return (
            this.isField && this.renderAs === 'Radio_Buttons' && this.hasOptions
        );
    }

    get isCheckboxGroup() {
        return (
            this.isField &&
            (this.renderAs === 'Checkbox_Group' ||
                this.renderAs === 'Custom_MultiSelect') &&
            this.hasOptions
        );
    }

    get isDropdown() {
        return (
            this.isField &&
            this.hasOptions &&
            (this.renderAs === 'Dropdown' ||
                // picklists render as a dropdown by default — a text input
                // for a constrained field is a data-quality bug
                (this.renderAs === 'Default' &&
                    this.cfg.inputType === 'picklist'))
        );
    }

    /** lightning-checkbox-group REQUIRES an array value — undefined crashes
     *  the base component internally (value.indexOf) and takes the whole
     *  Aura page down with it (owner console screenshot, 2026-07-31). */
    get checkboxGroupValues() {
        return Array.isArray(this.el.value) ? this.el.value : [];
    }

    get isToggle() {
        return (
            this.isField &&
            this.renderAs === 'Toggle' &&
            this.cfg.inputType === 'checkbox'
        );
    }

    get isSlider() {
        return this.isField && this.renderAs === 'Slider';
    }

    /** Sanitized bounds: a half-typed or inverted authored config (min ≥ max,
     *  step ≤ 0, blanks) must degrade to a working control, never a frozen
     *  one. Guarantees max > min and step > 0. */
    get slider() {
        const s = this.cfg.slider || {};
        let min = Number(s.min);
        let max = Number(s.max);
        let step = Number(s.step);
        if (!Number.isFinite(min)) {
            min = 0;
        }
        if (!Number.isFinite(max)) {
            max = 100;
        }
        if (!Number.isFinite(step) || step <= 0) {
            step = 1;
        }
        if (max <= min) {
            max = min + step * 10;
        }
        return { min, max, step };
    }

    get isTextarea() {
        return (
            this.isField &&
            this.cfg.inputType === 'textarea' &&
            !this.isRadioGroup &&
            !this.isCheckboxGroup &&
            !this.isDropdown
        );
    }

    get isAnyLookup() {
        return (
            this.isField &&
            (this.cfg.inputType === 'reference' ||
                this.cfg.inputType === 'lookup')
        );
    }

    /** Our own search box — only when the author asked for filters. */
    get isLookup() {
        return this.isAnyLookup && !this.isNativeLookup;
    }

    /**
     * The platform's own field, and the DEFAULT for a reference field: a
     * lookup is what the schema says it is, so "Default" can only mean the
     * standard Salesforce lookup. Everything the platform then does with it —
     * configured lookup filters, dependent lookups, record-type behaviour —
     * is the platform's business and happens without us reading, mirroring or
     * warning about any of it.
     *
     * Falls back to our own control when there is no field to hand over:
     * survey questions bind nothing, and the guest projection strips bindings,
     * so `lightning-input-field` would have no `field-name` to render.
     */
    get isNativeLookup() {
        return (
            this.isAnyLookup &&
            // A polymorphic lookup renders native even when a form-level
            // default says Filtered_Search: our box needs exactly one object.
            (this.cfg.polymorphic || this.renderAs !== 'Filtered_Search') &&
            Boolean(this.nativeObjectApiName && this.nativeFieldName)
        );
    }

    /** c/finalStandardLookup once it has arrived. Kept out of the first
     *  download because `lightning-input-field` carries a text editor and a
     *  data table, and no public form or survey ever shows it. */
    standardLookup;
    standardLookupFailed = false;

    async _loadStandardLookup() {
        if (!this.isNativeLookup || this.standardLookup) {
            return;
        }
        try {
            const module = await import('c/finalStandardLookup');
            this.standardLookup = module.default;
            this.standardLookupFailed = false;
        } catch {
            this.standardLookupFailed = true;
        }
    }

    handleStandardLookupRetry() {
        this.standardLookupFailed = false;
        this._loadStandardLookup();
    }

    get tryAgainLabel() {
        return this._t('Final_Run_TryAgain');
    }

    get nativeObjectApiName() {
        const b = this.el && this.el.binding;
        return (
            (b && b.object) || (this.el && this.el.targetObjectApiName) || null
        );
    }

    get nativeFieldName() {
        const b = this.el && this.el.binding;
        return (b && b.field) || null;
    }

    get nativeRecordId() {
        return (this.el && this.el.recordId) || null;
    }

    get nativeDisabled() {
        return Boolean(this.el && (this.el.disabled || this.el.readOnly));
    }

    // ---- our lookup's runtime context, stamped onto the element by the
    // viewer so it does not have to be threaded through every layout layer
    get lookupCtx() {
        return (this.el && this.el.lookup) || {};
    }

    get lookupSearchElementId() {
        return this.lookupCtx.searchElementId;
    }

    get lookupFormId() {
        return this.lookupCtx.formId || null;
    }

    get lookupVersionId() {
        return this.lookupCtx.versionId || null;
    }

    get lookupPreviewConfig() {
        return this.lookupCtx.previewConfig || null;
    }

    get lookupAnswers() {
        return this.lookupCtx.answers || {};
    }

    /** Changes whenever a value this lookup filters on changes. */
    get lookupFilterKey() {
        return this.lookupCtx.filterKey || '';
    }

    get lookupSavedFilterKey() {
        return this.lookupCtx.savedFilterKey;
    }

    get lookupGuestBlocked() {
        return this.lookupCtx.guestBlocked === true;
    }

    get lookupDisplayLabel() {
        return this.lookupCtx.displayLabel || '';
    }

    get lookupError() {
        const fromServer = (this.el && this.el.errors) || [];
        return this.lookupCtx.error || (fromServer.length ? fromServer[0] : '');
    }

    /** A record that no longer fits is news from another question: it always
     *  speaks. */
    get quietLookupError() {
        return this.errorIsQuiet && !this.lookupCtx.error;
    }

    get lookupTargetObject() {
        return (
            this.cfg.referenceTo ||
            this.cfg.targetObject ||
            (this.el && this.el.lookupTargetObject) ||
            null
        );
    }

    // ---- address: an optional search box above five fields ----

    get isAddress() {
        return this.isField && this.cfg.inputType === 'address';
    }

    /** The current answer's parts ({} when none). */
    get addressParts() {
        const v = this.el.value;
        return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    }

    get addressStreet() {
        return this.addressParts.street || '';
    }

    get addressCity() {
        return this.addressParts.city || '';
    }

    get addressProvince() {
        return this.addressParts.province || '';
    }

    get addressPostalCode() {
        return this.addressParts.postalCode || '';
    }

    get addressCountry() {
        return this.addressParts.country || '';
    }

    get streetLabel() {
        return this._t('Final_Run_AddressStreet');
    }

    get cityLabel() {
        return this._t('Final_Run_AddressCity');
    }

    get provinceLabel() {
        return this._t('Final_Run_AddressProvince');
    }

    get postalCodeLabel() {
        return this._t('Final_Run_AddressPostalCode');
    }

    get countryLabel() {
        return this._t('Final_Run_AddressCountry');
    }

    get addressSearchLabel() {
        return this._t('Final_Run_AddressSearch');
    }

    /** The viewer stamps `address` ({ formId, versionId, searchable, guest, ticket })
     *  on the element: search needs a form to ask the server about, and a
     *  provider; a guest also carries the page's ticket. */
    get addressCtx() {
        return (this.el && this.el.address) || {};
    }

    get addressSearchable() {
        return this.addressCtx.searchable === true && !this.el.readOnly;
    }

    get addressFormId() {
        return this.addressCtx.formId || null;
    }

    get addressGuest() {
        return this.addressCtx.guest === true;
    }

    get addressTicket() {
        return this.addressCtx.ticket || null;
    }

    /** Which required part the question's error names, or undefined. The
     *  message is built from the same label and sentence the engine uses. */
    get addressInvalidPart() {
        const first = this.errors[0];
        if (!first) {
            return undefined;
        }
        return ADDRESS_REQUIRED_PARTS.find(
            ([, label]) =>
                first ===
                this._t('Final_Run_AddressPartRequired', this._t(label))
        );
    }

    _partMissingMessage(label) {
        return this.el.required
            ? this._t('Final_Run_AddressPartRequired', this._t(label))
            : undefined;
    }

    get streetMissingMessage() {
        return this._partMissingMessage('Final_Run_AddressStreet');
    }

    get cityMissingMessage() {
        return this._partMissingMessage('Final_Run_AddressCity');
    }

    get countryMissingMessage() {
        return this._partMissingMessage('Final_Run_AddressCountry');
    }

    handleAddressPartChange(event) {
        const part = event.target.dataset.part;
        if (!part) {
            return;
        }
        // Typing by hand means the parts no longer match what the search
        // returned: keep the typed text, drop the codes and the coordinates.
        const next = {};
        ADDRESS_TEXT_KEYS.forEach((k) => {
            next[k] = this.addressParts[k];
        });
        next[part] = event.target.value;
        this.dispatchValue(normaliseAddress(next));
    }

    /** A picked search result replaces every part, codes and coordinates
     *  included. */
    handleAddressPick(event) {
        const r = (event && event.detail) || {};
        this.dispatchValue(normaliseAddress(r, true));
    }

    /** The search gave up: put the cursor in Street rather than leave it on a
     *  box that is about to disappear, and carry what was typed across if
     *  Street is still empty. */
    handleAddressSearchDown(event) {
        const term = String((event.detail && event.detail.term) || '').trim();
        if (term && !String(this.addressParts.street || '').trim()) {
            const next = {};
            ADDRESS_TEXT_KEYS.forEach((k) => {
                next[k] = this.addressParts[k];
            });
            next.street = term;
            this.dispatchValue(normaliseAddress(next));
        }
        const street = this.template.querySelector(
            '[data-part="street"]:not(label)'
        );
        if (street && typeof street.focus === 'function') {
            street.focus();
        }
    }

    handleAddressLabelClick(event) {
        const part = event.currentTarget.dataset.part;
        const target = this.template.querySelector(
            `[data-part="${part}"]:not(label)`
        );
        if (target && typeof target.focus === 'function') {
            target.focus();
        }
    }

    /** When the question shows a "<Part> is required." error, mark EVERY empty
     *  required part on the native control (so each reads as one to fix, with
     *  the same words blur uses), and clear a part the moment it has a value or
     *  the error goes. reportValidity on a cleared part wipes stale text. */
    _syncAddressValidity() {
        if (!this.isAddress) {
            return;
        }
        const partMessage = Boolean(this.addressInvalidPart);
        ADDRESS_REQUIRED_PARTS.forEach(([key, label]) => {
            const input = this.template.querySelector(
                `[data-part="${key}"]:not(label)`
            );
            if (!input || typeof input.setCustomValidity !== 'function') {
                return;
            }
            const empty = !String(this.addressParts[key] || '').trim();
            if (partMessage && empty) {
                input.setCustomValidity(
                    this._t('Final_Run_AddressPartRequired', this._t(label))
                );
                this._addrMarked = this._addrMarked || new Set();
                this._addrMarked.add(key);
            } else if (this._addrMarked && this._addrMarked.has(key)) {
                input.setCustomValidity('');
                this._addrMarked.delete(key);
            } else {
                input.setCustomValidity('');
                return;
            }
            if (typeof input.reportValidity === 'function') {
                input.reportValidity();
            }
        });
    }

    get isInput() {
        return (
            this.isField &&
            !this.isLookup &&
            !this.isAddress &&
            !this.isTextarea &&
            !this.isRadioGroup &&
            !this.isCheckboxGroup &&
            !this.isDropdown &&
            !this.isToggle &&
            !this.isSlider
        );
    }

    get nativeNumberFormatter() {
        if (this.cfg.inputType === 'currency') {
            return 'currency';
        }
        if (this.cfg.inputType === 'percent') {
            return 'percent-fixed';
        }
        return undefined;
    }

    get nativeNumberStep() {
        return this.nativeNumberFormatter ? '0.01' : undefined;
    }

    get inputType() {
        return INPUT_TYPES[this.cfg.inputType] || 'text';
    }

    /** Hydration for the general lightning-input (viewer answer round-trip,
     *  prefill, back/forward remounts — ext audit 2026-08-02: natives never
     *  displayed el.value). Checkbox variants answer in `checked`; everything
     *  else in `value` — binding the wrong one is meaningless to the control. */
    get nativeInputValue() {
        return this.inputType === 'checkbox' ? undefined : this.el.value;
    }

    get nativeInputChecked() {
        return this.inputType === 'checkbox'
            ? Boolean(this.el.value)
            : undefined;
    }

    get toggleChecked() {
        return Boolean(this.el.value);
    }

    // ---- content blocks (schema §4: binding null always) ----

    get isRichText() {
        return this.el.type === 'richText';
    }

    get isImage() {
        return this.el.type === 'image';
    }

    get isDivider() {
        return this.el.type === 'divider';
    }

    get isSpacer() {
        return this.el.type === 'spacer';
    }

    get isCallout() {
        return this.el.type === 'callout';
    }

    get isConsent() {
        return this.el.type === 'consent';
    }

    get isEmptySpace() {
        return this.el.type === 'emptySpace';
    }

    get isStagedFile() {
        return this.el.type === 'file' && this.el.upload?.staged === true;
    }
    get uploadQuestionLabel() {
        return this._buttonGroupName(this.el.label || this.filePrompt);
    }

    get uploadContext() {
        return this.el.upload?.context;
    }
    get uploadPreview() {
        return this.el.upload?.preview === true;
    }
    handleStagedFiles(event) {
        event.stopPropagation();
        this._commitFiles(event.detail.value);
    }

    get isFile() {
        return this.el.type === 'file';
    }

    // ---- file upload (schema §8 `files`) --------------------------------
    //
    // Everything here is UX. The submit Apex re-checks size, type and the
    // element allow-list, because the client is not an enforcement point
    // (DEFERRED #24). Answers ride the normal `valuechange` channel as
    // [{name, base64}]; the viewer lifts them into the payload's `files`.

    /** Local edits win over the viewer's hydrated answer, matching the
     *  other multi-value widgets. */
    get fileValues() {
        if (this._localFiles) {
            return this._localFiles;
        }
        return Array.isArray(this.el.value) ? this.el.value : [];
    }

    get hasFiles() {
        return this.fileValues.length > 0;
    }

    get fileRows() {
        return this.fileValues.map((f, i) => ({
            key: `${i}:${f.name}`,
            name: f.name,
            size: formatBytes(b64Bytes(f.base64)),
            removeLabel: this._t('Final_Run_RemoveFile', f.name)
        }));
    }

    get requiredTitle() {
        return this._t('Final_Run_Required');
    }

    get ownAnswerPlaceholder() {
        return this._t('Final_Run_OwnAnswerPlaceholder');
    }

    get unsupportedText() {
        return t('Final_Run_UnsupportedElement');
    }

    get fileInputId() {
        return `file-${this.el.id}`;
    }

    get fileHintId() {
        return `filehint-${this.el.id}`;
    }

    get fileAccept() {
        return this.cfg.accept || undefined;
    }

    get fileMultiple() {
        return Boolean(this.cfg.multiple);
    }

    get filePrompt() {
        return this.fileMultiple
            ? this._t('Final_Run_AddFiles')
            : this._t('Final_Run_AddFile');
    }

    get fileButtonLabel() {
        return this.el.label
            ? `${this.filePrompt} — ${this.el.label}`
            : this.filePrompt;
    }

    get fileDescribedBy() {
        return this._describe(this.fileHintId);
    }

    get fileHint() {
        const cap = this._t('Final_Run_FileUpTo', formatBytes(MAX_FILE_BYTES));
        return this.cfg.accept
            ? this._t('Final_Run_FileHintAccept', this.cfg.accept, cap)
            : this._t('Final_Run_FileHintAny', cap);
    }

    get fileDropClass() {
        return this._fileDragging
            ? 'block-file-frame is-dragover'
            : 'block-file-frame';
    }

    /** The file block is not a `.field`, so it carries `has-errors` itself
     *  while it shows a message (a failed validation OR a rejected file); the
     *  invalid line is drawn by the same CSS as every other control. */
    get fileRootClass() {
        return this.hasErrors || this.fileError
            ? 'block-file has-errors'
            : 'block-file';
    }

    handleFileBrowse() {
        const input = this.template.querySelector('.block-file-input');
        if (input) {
            input.click();
        }
    }

    handleFileDragOver(event) {
        event.preventDefault();
        this._fileDragging = true;
    }

    handleFileDragLeave() {
        this._fileDragging = false;
    }

    handleFileDrop(event) {
        event.preventDefault();
        this._fileDragging = false;
        const dt = event.dataTransfer;
        this._ingestFiles(dt && dt.files ? Array.from(dt.files) : []);
    }

    /** Reads the input by query rather than `event.target`: once this
     *  renderer is nested inside the section/nav chain, synthetic shadow (and
     *  LWS in the org) retargets `target` to a host element, which carries no
     *  `.files` — see [[reference-lws-keyboard-events]] for the same trap. */
    handleFilePick() {
        const input = this.template.querySelector('.block-file-input');
        if (!input) {
            return;
        }
        this._ingestFiles(Array.from(input.files || []));
        input.value = ''; // re-picking the same file must re-fire
    }

    handleFileRemove(event) {
        const key = event.currentTarget.dataset.key;
        const kept = this.fileRows
            .map((r, i) => (r.key === key ? -1 : i))
            .filter((i) => i >= 0)
            .map((i) => this.fileValues[i]);
        this.fileError = undefined;
        this._commitFiles(kept);
    }

    /** Read each pick to base64, rejecting oversize before it reaches the
     *  answer store so a doomed payload is never assembled. */
    _ingestFiles(picked) {
        if (!picked.length) {
            return;
        }
        // The viewer holds Submit through the valuechange (or read error).
        // Each selection has its own promise, including overlapping drops.
        const settled = this._readFiles(picked);
        this.dispatchEvent(
            new CustomEvent('filereadstart', {
                bubbles: true,
                composed: true,
                detail: {
                    settled,
                    cancel: () => {
                        this._fileReadGeneration += 1;
                    }
                }
            })
        );
    }

    async _readFiles(picked) {
        const generation = this._fileReadGeneration;
        const oversize = picked.filter((f) => f.size > MAX_FILE_BYTES);
        const usable = picked.filter((f) => f.size <= MAX_FILE_BYTES);
        const chosen = this.fileMultiple ? usable : usable.slice(0, 1);

        let read;
        try {
            read = await Promise.all(
                chosen.map((file) =>
                    readAsBase64(file).then((base64) => ({
                        name: file.name,
                        base64
                    }))
                )
            );
        } catch {
            if (generation === this._fileReadGeneration)
                this.fileError = this._t('Final_Run_FileReadFailed');
            return;
        }

        if (generation !== this._fileReadGeneration) return;
        this.fileError = oversize.length
            ? this._t(
                  'Final_Run_FileTooLarge',
                  oversize[0].name,
                  formatBytes(MAX_FILE_BYTES)
              )
            : undefined;
        this._commitFiles(
            this.fileMultiple ? [...this.fileValues, ...read] : read
        );
    }

    _commitFiles(files) {
        this._localFiles = files;
        this.dispatchValue(files);
    }

    get hasRichText() {
        return Boolean(this.cfg.html);
    }

    /** Answers are in this text (DEFERRED 80): an address a respondent typed
     *  must not become a link. The viewer already linked the author's own. */
    get hasAnswers() {
        return this.el.hasAnswers === true;
    }

    get richTextHtml() {
        return this.cfg.html || '';
    }

    get hasImageSrc() {
        return Boolean(this.cfg.src);
    }

    get imageAlt() {
        return this.cfg.alt || '';
    }

    get imageStyle() {
        const w = IMAGE_SIZE_WIDTHS[this.cfg.size] || IMAGE_SIZE_WIDTHS.full;
        return w === 'auto' ? '' : `width: ${w}`;
    }

    get spacerStyle() {
        // size presets only (panel writer); the legacy raw-px `height`
        // tolerance was deleted 2026-07-18 (sweep DELETE ruling).
        const h = SPACER_HEIGHTS[this.cfg.size] || 28;
        return `height: ${h}px`;
    }

    get calloutClass() {
        const tone = CALLOUT_ICONS[this.cfg.variant]
            ? this.cfg.variant
            : 'info';
        return `block-callout tone-${tone}`;
    }

    get calloutIcon() {
        return CALLOUT_ICONS[this.cfg.variant] || CALLOUT_ICONS.info;
    }

    get hasCalloutHtml() {
        return Boolean(this.cfg.html);
    }

    get calloutHtml() {
        return this.cfg.html || '';
    }

    get hasConsentHtml() {
        return Boolean(this.cfg.html);
    }

    /** Links get an underline: colour alone would hide them from people who
     *  can't tell the colours apart. In the text itself, because our styles
     *  don't reach inside the platform's rich text. */
    get consentHtml() {
        const line = 'text-decoration: underline';
        return (this.cfg.html || '').replace(/<a\s[^>]*>/gi, (tag) => {
            if (/\sstyle="/i.test(tag)) {
                return tag.replace(/(\sstyle="[^"]*)"/i, `$1; ${line}"`);
            }
            return tag.replace(/>$/, ` style="${line}">`);
        });
    }

    /** The author's words. Forms published before the label was shown may have
     *  none: those say "Consent" until edited. */
    get consentLabel() {
        return (this.el.label || '').trim() || this._t('Final_Run_Consent');
    }

    get consentDescribedBy() {
        return this._describe(this.termsId);
    }

    /** Our label can't point at the platform's own box, so it does what a
     *  label does: focus the box and flip it. */
    handleConsentLabel() {
        this.template.querySelector('.block-consent lightning-input')?.focus();
        this.dispatchValue(!this.toggleChecked);
    }

    /** The consent row is not a `.field`, so it carries `has-errors` itself
     *  while its message shows; the invalid line is drawn by the same CSS as
     *  every other control. */
    get consentClass() {
        return this.hasErrors ? 'block-consent has-errors' : 'block-consent';
    }

    /**
     * We render our OWN label (themeable) and keep the native field
     * `label-hidden` — a shadow-DOM native label can't take --c-* colours, so
     * on dark themes it renders faint. (Technique from formStudio's
     * formSectionRenderer; the native keeps its assistive-text label for SR.)
     */
    get showCustomLabel() {
        return (
            (this.isField ||
                this.isScaleFamily ||
                this.isYesNo ||
                this.isImageChoice ||
                this.isLikert ||
                this.isRanking ||
                this.isMatrix) &&
            this.el.labelPosition !== 'hidden' &&
            Boolean(this.el.label)
        );
    }

    /**
     * Per-question caption (owner round-4 ruling): `description` +
     * `descriptionDisplay` — 'caption' renders the always-visible muted line,
     * 'help' tucks it behind the ⓘ bubble. Empty renders nothing, never an
     * empty ⓘ.
     */
    get captionText() {
        return this.el.descriptionDisplay === 'help'
            ? undefined
            : this.el.description;
    }

    captionId = 'caption';
    errorsId = 'errors';

    termsId = 'terms';

    requiredId = 'required-note';
    fileErrorId = 'file-error';

    get shownInstructions() {
        const shown =
            this.showCustomLabel ||
            this.isStagedFile ||
            (this.isFile && this.el.label);
        return shown ? this.captionText : undefined;
    }

    /** A group whose own controls are buttons: on/off choices, or an upload
     *  that sends right away. NVDA skips a group's description there (heard
     *  2026-12-24) and aria-required isn't allowed, so its name says it all. */
    get isButtonGroup() {
        return Boolean(
            this.isStagedFile ||
            (this.choiceIsMulti && (this.isChipChoice || this.isImageChoice))
        );
    }

    /** An upload sent with the form can't carry aria-required either; its
     *  button is described as required. */
    get saysRequired() {
        return Boolean(this.el.required && this.isFile && !this.isStagedFile);
    }

    /** What a screen reader adds after a control's name: the instructions, a
     *  hint of the control's own, "Required", then the error. Only ids that
     *  are on the page right now. */
    _describe(hintId) {
        const errorShown = this.isField ? this.showFieldErrors : this.hasErrors;
        return (
            [
                this.shownInstructions && this.captionId,
                hintId,
                this.saysRequired && this.requiredId,
                this.fileError && this.fileErrorId,
                errorShown && this.errorsId
            ]
                .filter(Boolean)
                .join(' ') || null
        );
    }

    get describedBy() {
        return this.isButtonGroup ? null : this._describe();
    }

    _sayAll(words) {
        return words
            .filter(Boolean)
            .map((w) => w.trim())
            .join('. ')
            .replace(/([.!?:…。！？])\. /g, '$1 ');
    }

    _buttonGroupName(label) {
        return this._sayAll([
            label,
            this.el.required && this.requiredTitle,
            this.shownInstructions,
            ...this.errors
        ]);
    }

    /** Salesforce's radio and checkbox groups drop a description (org-proven
     *  2026-12-24; its text boxes keep one), so their hidden label says the
     *  same words in the same order. */
    get platformGroupLabel() {
        return this._sayAll([
            this.el.label,
            this.shownInstructions,
            ...this.errors
        ]);
    }

    /** A tick box or a switch under our own label, which already has the star.
     *  Told "required", Salesforce draws a second one beside the control and
     *  offers no way to hide it, so the hidden label says "required" instead.
     *  With our label hidden, Salesforce's star is the only one: it stays.
     *  The viewer checks the answer either way. */
    get _starIsOnTheLabel() {
        return Boolean(
            this.el.required &&
            this.showCustomLabel &&
            this.inputType === 'checkbox'
        );
    }

    get inputRequired() {
        return this._starIsOnTheLabel ? false : this.el.required;
    }

    get inputLabel() {
        return this._starIsOnTheLabel
            ? this._sayAll([this.el.label, this.requiredTitle])
            : this.el.label;
    }

    /** ⓘ content: authored help wins; else description-as-help. */
    get helpContent() {
        if (this.el.help) {
            return this.el.help;
        }
        return this.el.descriptionDisplay === 'help'
            ? this.el.description
            : undefined;
    }

    /** Help rides the visible helptext next to our label; else on the field. */
    get nativeHelp() {
        return this.showCustomLabel ? undefined : this.helpContent;
    }

    // ---- survey scale family (nps / rating / scale / emojiScale — S2) ----

    get isNps() {
        return this.el.type === 'nps';
    }

    get isRating() {
        return this.el.type === 'rating';
    }

    get isScale() {
        return this.el.type === 'scale';
    }

    get isEmojiScale() {
        return this.el.type === 'emojiScale';
    }

    get isScaleFamily() {
        return this.isNps || this.isRating || this.isScale || this.isEmojiScale;
    }

    /** NPS classic detractor coloring is an OPT-IN (ruling Q2); theme-accent
     *  is the default. */
    get npsClassic() {
        return this.isNps && this.cfg.coloring === 'classic';
    }

    /** Current selection: local pick wins, else a value the viewer rehydrated
     *  onto the element (matches the uncontrolled posture of native inputs). */
    get scaleValue() {
        if (this._scaleValue != null) {
            return this._scaleValue;
        }
        return numericAnswer(this.el.value);
    }

    get scaleBounds() {
        if (this.isLikert) {
            const pts = this.likertPoints;
            return { min: pts[0].value, max: pts[pts.length - 1].value };
        }
        if (this.isNps) {
            return { min: 0, max: 10 };
        }
        if (this.isRating) {
            // segmented 5|10 (owner ruling Q1 — the 7 lives on `scale` only)
            return { min: 1, max: this.cfg.max === 10 ? 10 : 5 };
        }
        if (this.isScale) {
            const size = SCALE_SIZES.includes(this.cfg.size)
                ? this.cfg.size
                : 5;
            return { min: 1, max: size };
        }
        return { min: 1, max: 5 }; // emojiScale
    }

    get scaleItems() {
        const { min, max } = this.scaleBounds;
        const sel = this.scaleValue;
        const glyph = RATING_GLYPHS[this.cfg.icon] || RATING_GLYPHS.star;
        const items = [];
        for (let v = min; v <= max; v++) {
            const isSel = sel != null && v === sel;
            let cls;
            if (this.isRating) {
                cls =
                    sel != null && v <= sel
                        ? 'scale-icon filled'
                        : 'scale-icon';
                // an emoji paints its own colours: the idle state greys it
                // instead of outlining it (IMPL_PLAN_TEXT_CONTRAST, PR 408)
                if (glyph === RATING_GLYPHS.thumb) {
                    cls += ' emoji-glyph';
                }
            } else {
                cls = isSel ? 'scale-chip selected' : 'scale-chip';
                if (this.isEmojiScale) {
                    // big bare faces, not boxed chips (Card Deck treatment)
                    cls += ' emoji-chip';
                }
                if (this.npsClassic) {
                    cls +=
                        v <= 6
                            ? ' nps-detractor'
                            : v <= 8
                              ? ' nps-passive'
                              : ' nps-promoter';
                }
            }
            items.push({
                value: v,
                display: this.isRating
                    ? glyph
                    : this.isEmojiScale
                      ? EMOJI_FACES[v - min]
                      : String(v),
                cls,
                ariaChecked: isSel ? 'true' : 'false',
                // roving tabindex: the selection (or the first chip) is the
                // one tab stop; arrows move within the group
                tabIndex: isSel || (sel == null && v === min) ? '0' : '-1',
                ariaLabel: this.isEmojiScale
                    ? this._t(
                          'Final_Run_EmojiOf',
                          emojiName(this.questionLabels, v - min),
                          v,
                          max
                      )
                    : this.isRating
                      ? this._t('Final_Run_PageOf', v, max)
                      : String(v)
            });
        }
        return items;
    }

    /** el.value as a number, or null (shared coercion — see numericAnswer). */
    get _sliderHydrated() {
        return numericAnswer(this.el.value);
    }

    /** Slider live readout (Card Deck treatment). Resolution order: an
     *  external write that isn't our own echo (prefill, reset, rule write)
     *  wins; then the local drag value; then the hydrated answer; then the
     *  STEP-ALIGNED midpoint as a neutral resting display (an off-step
     *  midpoint would disagree with where the native thumb snaps). */
    get sliderValue() {
        const hydrated = this._sliderHydrated;
        if (hydrated != null && hydrated !== this._sliderSent) {
            return hydrated;
        }
        if (this._sliderVal != null) {
            return this._sliderVal;
        }
        if (hydrated != null) {
            return hydrated;
        }
        const s = this.slider;
        const mid = s.min + Math.round((s.max - s.min) / 2 / s.step) * s.step;
        return Math.min(s.max, mid);
    }

    /** Untouched + unanswered = the resting midpoint is a PREVIEW, not an
     *  answer (nothing dispatches until the user interacts) — the readout
     *  mutes itself so the UI never claims a value that would submit empty. */
    get sliderAnswered() {
        return this._sliderVal != null || this._sliderHydrated != null;
    }

    get sliderValClass() {
        return this.sliderAnswered ? 'slider-val' : 'slider-val idle';
    }

    get sliderValueDisplay() {
        const prefix = this.cfg.valuePrefix || '';
        const suffix = this.cfg.valueSuffix || '';
        return `${prefix}${this.sliderValue}${suffix}`;
    }

    /** End labels are aria-hidden visually-adjacent text; screen readers get
     *  their meaning through the control's accessible name instead
     *  ("Budget, 50 = Tight budget to 400 = No limit"). */
    get sliderAriaLabel() {
        const left = this.cfg.leftLabel;
        const right = this.cfg.rightLabel;
        const s = this.slider;
        if (!left && !right) {
            return this.el.label;
        }
        const lo = left ? this._t('Final_Run_ScaleEnd', s.min, left) : s.min;
        const hi = right ? this._t('Final_Run_ScaleEnd', s.max, right) : s.max;
        return this._t('Final_Run_SliderRange', this.el.label, lo, hi);
    }

    /** Feeds the track's filled-portion gradient (--sl-pct). */
    get sliderStyle() {
        const s = this.slider;
        const pct = ((this.sliderValue - s.min) / (s.max - s.min)) * 100;
        return `--sl-pct: ${Math.max(0, Math.min(100, pct))}%`;
    }

    /** Live drag: repaint the readout locally without spamming the host. */
    handleSliderInput(event) {
        this._sliderVal = Number(event.target.value);
    }

    /** Commit on release / keyboard step / track click. */
    handleSliderChange(event) {
        const v = Number(event.target.value);
        this._sliderVal = v;
        this._sliderSent = v;
        this.dispatchValue(v);
    }

    /** The 0-10 question puts its end labels above the 0 and below the 10 on
     *  every screen, so its group carries a class of its own. On one line it
     *  lines up with the question; wrapped, it is centered. Rating, opinion
     *  scale and emoji share the markup and get the wrapped look on a narrow
     *  form (finalElementRenderer.css). */
    get scaleGroupClass() {
        return this.isNps ? 'scale-group nps-group' : 'scale-group';
    }

    /** A scale wraps by what is MEASURED, never by a guess (finalScaleLayout):
     *  everything fits -> one row; otherwise the fewest, evenly filled rows. It
     *  is measured after every render and whenever the column changes width
     *  (resize, a panel or tab opening). */
    _watchScaleField() {
        const field = this.isScaleFamily
            ? this.template.querySelector('.field')
            : null;
        if (field !== this._scaleField) {
            this._unwatchScaleField();
            this._scaleField = field;
            if (field && typeof ResizeObserver === 'function') {
                this._scaleObserver = new ResizeObserver(() =>
                    applyScaleRowLayout(field)
                );
                this._scaleObserver.observe(field);
            }
        }
        applyScaleRowLayout(field);
    }

    _unwatchScaleField() {
        if (this._scaleObserver) {
            this._scaleObserver.disconnect();
        }
        this._scaleObserver = null;
        this._scaleField = null;
    }

    disconnectedCallback() {
        this._cancelFocus?.();
        this._unwatchScaleField();
        this._endRankDrag();
    }

    get hasEndLabels() {
        // Emoji scales never render end labels (owner 2026-07-31) — the faces
        // carry the meaning visually; screen readers get the localized sentiment.
        if (this.isEmojiScale) {
            return false;
        }
        return Boolean(this.cfg.leftLabel || this.cfg.rightLabel);
    }

    /** The radiogroup's name is just the question; the end labels' meaning
     *  rides as its DESCRIPTION (aria-describedby → a hidden span), so the
     *  name stays short and the visual end labels stay aria-hidden. */
    get scaleGroupAriaLabel() {
        return this.el.label;
    }

    get scaleEndsId() {
        return `scale-ends-${this.el.id}`;
    }

    get scaleDescribedBy() {
        return this._describe(this.hasEndLabels && this.scaleEndsId);
    }

    /** "0 = Not likely to 10 = Extremely" (either end may be absent). */
    get scaleEndsText() {
        if (!this.hasEndLabels) {
            return '';
        }
        const { min, max } = this.scaleBounds;
        const left = this.cfg.leftLabel;
        const right = this.cfg.rightLabel;
        const lo = left ? this._t('Final_Run_ScaleEnd', min, left) : min;
        const hi = right ? this._t('Final_Run_ScaleEnd', max, right) : max;
        return this._t('Final_Run_ScaleRange', lo, hi);
    }

    // ---- S4: likert · ranking · matrix (the promoted trio) ----

    get isLikert() {
        return this.el.type === 'likert';
    }

    /** Likert points: authored config.points, else the classic agree-5. */
    get likertPoints() {
        const authored = this.cfg.points;
        if (Array.isArray(authored) && authored.length) {
            return authored;
        }
        return agreementPoints('likert');
    }

    get likertItems() {
        const sel =
            this._scaleValue != null
                ? this._scaleValue
                : numericAnswer(this.el.value);
        return this.likertPoints.map((pt) => ({
            value: pt.value,
            display: pt.label,
            cls:
                sel === pt.value
                    ? 'choice-chip likert-chip selected'
                    : 'choice-chip likert-chip',
            ariaChecked: sel === pt.value ? 'true' : 'false',
            tabIndex:
                sel === pt.value ||
                (sel == null && pt.value === this.likertPoints[0].value)
                    ? '0'
                    : '-1'
        }));
    }

    handleLikertPick(event) {
        const v = Number(event.currentTarget.dataset.value);
        this._scaleValue = v;
        this.dispatchValue(v);
    }

    get isRanking() {
        return this.el.type === 'ranking';
    }

    /** Current order: local wins, else hydrated el.value (ordered values),
     *  else the authored option order. */
    get rankValues() {
        if (this._rankOrder) {
            return this._rankOrder;
        }
        if (Array.isArray(this.el.value) && this.el.value.length) {
            return this.el.value;
        }
        return (this.cfg.options || []).map((o) => o.value);
    }

    /** value → shown label (authored label, else "Untitled"). */
    get _rankLabels() {
        return new Map(
            (this.cfg.options || []).map((o) => [
                o.value,
                o.label || t('Final_Run_Untitled')
            ])
        );
    }

    get rankRows() {
        const byValue = this._rankLabels;
        const last = this.rankValues.length - 1;
        const drag = this._rankDrag;
        // a drop line only where the item would really move to
        const slot =
            drag && drag.slot !== drag.from && drag.slot !== drag.from + 1
                ? drag.slot
                : null;
        return this.rankValues.map((value, index) => {
            let cls = 'rank-row';
            if (drag && index === drag.from) {
                cls += ' rank-dragging';
            }
            if (slot === index) {
                cls += ' rank-drop-before';
            } else if (slot === last + 1 && index === last) {
                cls += ' rank-drop-after';
            }
            return {
                value,
                label: byValue.get(value) || value,
                index,
                cls,
                position: index + 1,
                upDisabled: index === 0,
                downDisabled: index === last,
                upLabel: this._t(
                    'Final_Run_MoveUp',
                    byValue.get(value) || value
                ),
                downLabel: this._t(
                    'Final_Run_MoveDown',
                    byValue.get(value) || value
                )
            };
        });
    }

    get rankAnnouncement() {
        return this._rankAnnouncement;
    }

    _commitRank(order) {
        this._rankOrder = order;
        this.dispatchValue(order);
    }

    /** Move one item from `from` to index `to`, save, and say so. */
    _moveRank(from, to) {
        const next = [...this.rankValues];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        this._commitRank(next);
        this._rankAnnouncement = this._t(
            'Final_Run_RankMoved',
            this._rankLabels.get(moved) || moved,
            to + 1,
            next.length
        );
    }

    handleRankMove(event) {
        const index = Number(event.currentTarget.dataset.index);
        const delta = Number(event.currentTarget.dataset.delta);
        const to = index + delta;
        const last = this.rankValues.length - 1;
        if (to < 0 || to > last) {
            return;
        }
        this._moveRank(index, to);
        // focus follows the item: the same-direction arrow, or at an end
        // (where that arrow is disabled) the way back (renderedCallback)
        let focusDelta = delta;
        if (to === 0) {
            focusDelta = 1;
        } else if (to === last) {
            focusDelta = -1;
        }
        this._rankFocus = { index: to, delta: focusDelta };
    }

    _takeRankFocus() {
        const f = this._rankFocus;
        if (!f) {
            return;
        }
        this._rankFocus = null;
        const btn = this.template.querySelector(
            `button.rank-btn[data-index="${f.index}"][data-delta="${f.delta}"]`
        );
        if (btn && !btn.disabled) {
            btn.focus();
        }
    }

    /** The gap a pointer at clientY points at: the number of rows whose
     *  middle is above it (0 = before the first, n = after the last).
     *  Measured on every move, so a scroll mid-drag can't go stale. */
    _rankSlotAt(y) {
        return [...this.template.querySelectorAll('li.rank-row')].filter(
            (row) => {
                const box = row.getBoundingClientRect();
                return box.top + box.height / 2 < y;
            }
        ).length;
    }

    /** Ranking drag (#25): pointer events on the grip only — finger, mouse
     *  and pen. The grip alone has touch-action:none, so a swipe anywhere
     *  else on the list still scrolls the page. The order changes once, on
     *  release; Escape or a cancelled pointer leaves it as it was. */
    handleGripDown(event) {
        if (this._rankDrag || event.isPrimary === false) {
            return;
        }
        if (event.pointerType === 'mouse' && event.button !== 0) {
            return;
        }
        event.preventDefault(); // no text selection while dragging
        const grip = event.currentTarget;
        if (typeof grip.setPointerCapture === 'function') {
            try {
                grip.setPointerCapture(event.pointerId);
            } catch {
                // the pointer already ended: the drag just won't follow
            }
        }
        const from = Number(grip.dataset.index);
        this._rankDrag = { from, slot: from, pointerId: event.pointerId };
        this._rankKeyHandler = (e) => {
            if (e.key === 'Escape') {
                this._endRankDrag();
            }
        };
        window.addEventListener('keydown', this._rankKeyHandler);
    }

    handleGripMove(event) {
        const drag = this._rankDrag;
        if (!drag || event.pointerId !== drag.pointerId) {
            return;
        }
        const slot = this._rankSlotAt(event.clientY);
        if (slot !== drag.slot) {
            this._rankDrag = { ...drag, slot };
        }
    }

    handleGripUp(event) {
        const drag = this._rankDrag;
        if (!drag || event.pointerId !== drag.pointerId) {
            return;
        }
        const slot = this._rankSlotAt(event.clientY);
        this._endRankDrag();
        const to = slot > drag.from ? slot - 1 : slot;
        if (to !== drag.from) {
            this._moveRank(drag.from, to);
        }
    }

    handleGripCancel(event) {
        if (this._rankDrag && event.pointerId === this._rankDrag.pointerId) {
            this._endRankDrag();
        }
    }

    _endRankDrag() {
        if (this._rankDrag) {
            this._rankDrag = null;
        }
        if (this._rankKeyHandler) {
            window.removeEventListener('keydown', this._rankKeyHandler);
            this._rankKeyHandler = null;
        }
    }

    get isMatrix() {
        return this.el.type === 'matrix';
    }

    /** Matrix scale points: authored config.points, else agree-4. */
    get matrixPoints() {
        return matrixPoints(this.cfg);
    }

    get matrixPicksMap() {
        if (this._matrixPicks) {
            return this._matrixPicks;
        }
        return this.el.value && typeof this.el.value === 'object'
            ? this.el.value
            : {};
    }

    /** rows × points, each cell pre-classed — the template stays dumb. */
    get matrixRows() {
        const picks = this.matrixPicksMap;
        const points = this.matrixPoints;
        return (this.cfg.rows || []).map((r) => {
            // roving tabindex per row: the row's answer (or the first point
            // when unanswered) is that row's one tab stop; arrows move within
            const picked = picks[r.value];
            const hasPick = points.some((p) => p.value === picked);
            return {
                key: r.value,
                label: r.label || t('Final_Run_Untitled'),
                cells: points.map((pt, i) => ({
                    key: `${r.value}:${pt.value}`,
                    row: r.value,
                    value: pt.value,
                    pointLabel: pt.label,
                    aria: `${r.label || t('Final_Run_Untitled')} — ${pt.label}`,
                    cls: picked === pt.value ? 'mx-dot selected' : 'mx-dot',
                    ariaChecked: picked === pt.value ? 'true' : 'false',
                    tabIndex: (hasPick ? picked === pt.value : i === 0)
                        ? '0'
                        : '-1'
                }))
            };
        });
    }

    get hasMatrixRows() {
        return (this.cfg.rows || []).length > 0;
    }

    handleMatrixPick(event) {
        const { row, value } = event.currentTarget.dataset;
        const point = this.matrixPoints.find((p) => String(p.value) === value);
        if (point) this.commitMatrixPick(row, point.value);
    }

    /** One save path for a row's answer (click and arrow keys both use it). */
    commitMatrixPick(row, value) {
        // REASSIGN (never mutate) — declared-field repaint law
        this._matrixPicks = { ...this.matrixPicksMap, [row]: value };
        this.dispatchValue(this._matrixPicks);
    }

    /** Arrow/Home/End inside ONE matrix row (each row is its own radiogroup).
     *  Mirrors handleScaleKey: arrows select AND move focus. */
    handleMatrixKey(event) {
        const keys = [
            'ArrowLeft',
            'ArrowRight',
            'ArrowUp',
            'ArrowDown',
            'Home',
            'End'
        ];
        if (!keys.includes(event.key)) {
            return;
        }
        event.preventDefault();
        const rowEl = event.currentTarget;
        const row = rowEl.dataset.row;
        const points = this.matrixPoints;
        const cur = points.findIndex(
            (p) => p.value === this.matrixPicksMap[row]
        );
        let idx;
        if (event.key === 'Home') {
            idx = 0;
        } else if (event.key === 'End') {
            idx = points.length - 1;
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
            idx = cur < 0 ? 0 : Math.max(0, cur - 1);
        } else {
            idx = cur < 0 ? 0 : Math.min(points.length - 1, cur + 1);
        }
        const next = points[idx].value;
        this.commitMatrixPick(row, next);
        // move focus with the selection, inside this row only
        Promise.resolve().then(() => {
            const btn = rowEl.querySelectorAll('button[data-value]')[idx];
            if (btn) {
                btn.focus();
            }
        });
    }

    // ---- choice family (S3: yesNo · imageChoice · chips/cards optionStyle) ----

    get isYesNo() {
        return this.el.type === 'yesNo';
    }

    get isImageChoice() {
        return this.el.type === 'imageChoice';
    }

    /** field + options + optionStyle chips|cards → our presentation takes
     *  over from the lightning radio/checkbox groups. */
    get isChipChoice() {
        const look = this.choiceLook.look;
        return this.isField && (look === 'chips' || look === 'cards');
    }

    get isCardStyle() {
        return this.choiceLook.look === 'cards';
    }

    /** Multi-select comes from the renderAs the choice was authored with. */
    get choiceIsMulti() {
        return (
            this.renderAs === 'Checkbox_Group' ||
            this.renderAs === 'Custom_MultiSelect' ||
            (this.isImageChoice && Boolean(this.cfg.multiple))
        );
    }

    get choiceSelectedSet() {
        if (this.choiceIsMulti) {
            const local = this._choiceValues;
            const fromEl = Array.isArray(this.el.value) ? this.el.value : [];
            return new Set(local || fromEl);
        }
        const single =
            this._choiceValue !== undefined
                ? this._choiceValue
                : this.isYesNo && typeof this.el.value === 'boolean'
                  ? String(this.el.value)
                  : this.el.value;
        return new Set(single != null ? [single] : []);
    }

    _hydrateChoice() {
        this._choiceValue = undefined;
        this._choiceValues = undefined;
        this._choiceSent = undefined;
        this._otherOn = false;
        this._otherText = '';
        if (!this.cfg.allowOther || !this.isChipChoice) {
            return;
        }
        const answers = Array.isArray(this.el.value)
            ? this.el.value
            : [this.el.value];
        const optionValues = new Set(this.options.map(({ value }) => value));
        const other = answers.find(
            (answer) =>
                typeof answer === 'string' &&
                answer &&
                !optionValues.has(answer)
        );
        if (other) {
            this._otherOn = true;
            this._otherText = other;
            if (this.choiceIsMulti) {
                this._choiceValues = answers.filter((answer) =>
                    optionValues.has(answer)
                );
            } else {
                this._choiceValue = null;
            }
        }
    }

    get choiceName() {
        const label = this.el.label || t('Final_Run_Untitled');
        return this.isButtonGroup ? this._buttonGroupName(label) : label;
    }

    /** One answer: radio buttons. Several: on/off buttons in a plain group,
     *  where aria-required is not allowed. */
    get choiceRole() {
        return this.choiceIsMulti ? 'group' : 'radiogroup';
    }

    get radioRequired() {
        return this.choiceIsMulti ? null : this.ariaRequired;
    }

    /** What each option says about itself. Radios share one Tab stop: the
     *  picked one, or the first when nothing is picked. */
    _withChoiceState(items) {
        const state = (on) => (on ? 'true' : 'false');
        if (this.choiceIsMulti) {
            return items.map((i) => ({ ...i, ariaPressed: state(i.selected) }));
        }
        const stop = Math.max(
            0,
            items.findIndex((i) => i.selected)
        );
        return items.map((i, at) => ({
            ...i,
            role: 'radio',
            ariaChecked: state(i.selected),
            tabIndex: at === stop ? '0' : '-1'
        }));
    }

    get yesNoItems() {
        const sel = this.choiceSelectedSet;
        const yes = this.cfg.yesLabel || this._t('Final_Run_Yes');
        const no = this.cfg.noLabel || this._t('Final_Run_No');
        return this._withChoiceState(
            [
                ['true', yes],
                ['false', no]
            ].map(([value, display]) => ({
                value,
                display,
                selected: sel.has(value),
                cls: sel.has(value) ? 'yn-btn selected' : 'yn-btn'
            }))
        );
    }

    handleYesNo(event) {
        this._pickSingle(event.currentTarget.dataset.value);
    }

    /** THE save path for one-answer choices: click, Space, Enter and arrows.
     *  Picking the picked answer again does nothing (radios never unpick). */
    _pickSingle(value) {
        if (value === '__other__') {
            if (this._otherOn) return;
            // Other REPLACES the previous pick — never two lit chips with a
            // blank answer (S4 gate finding #6)
            this._otherOn = true;
            this._choiceValue = null;
            this._dispatchChoice();
            return;
        }
        if (this.choiceSelectedSet.has(value)) return;
        this._choiceValue = value;
        if (this.isChipChoice) {
            // Words typed under Other stay in the box for a way back; only a
            // picked Other sends them.
            this._otherOn = false;
            this._dispatchChoice();
        } else {
            this.dispatchValue(this.isYesNo ? value === 'true' : value);
        }
    }

    /** Arrow keys for every one-answer choice (WAI-ARIA radio group): move,
     *  pick and wrap. With Alt, Ctrl or Cmd they belong to the browser. */
    handleSingleChoiceKey(event) {
        const step = {
            ArrowRight: 1,
            ArrowDown: 1,
            ArrowLeft: -1,
            ArrowUp: -1
        }[event.key];
        if (
            !step ||
            this.choiceIsMulti ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey
        ) {
            return;
        }
        const radios = [
            ...event.currentTarget.querySelectorAll('button[data-value]')
        ];
        const at = radios.findIndex((r) => r.contains(event.target));
        if (at < 0) return;
        event.preventDefault();
        const next = radios[(at + step + radios.length) % radios.length];
        this._pickSingle(next.dataset.value);
        next.focus();
    }

    renderedCallback() {
        // ranking: the PRESENTED order is already an answer — commit it once
        // so a respondent who agrees with it isn't blocked by required
        // (S4 gate finding #2)
        if (
            this.isRanking &&
            !this._rankOrder &&
            !Array.isArray(this.el.value) &&
            (this.cfg.options || []).length
        ) {
            this._commitRank(this.rankValues);
        }
        this._watchScaleField();
        this._syncAddressValidity();
        this._takeFocusRequest();
        this._takeRankFocus();
    }

    /** Deliver each blocked action once, even if the panel is mounted again. */
    _takeFocusRequest() {
        const n = this.el.focusRequest;
        if (!n || focusDone.has(n)) return;
        // The standard lookup may still be on its way: the render that brings
        // it in takes the request.
        if (
            this.isNativeLookup &&
            !this.standardLookup &&
            !this.standardLookupFailed
        ) {
            return;
        }
        focusDone.add(n);
        let target = this.isStagedFile
            ? this.refs.stagedQuestion
            : this.refs.standardLookup;
        for (const tier of FOCUS_TIERS) {
            if (target) break;
            target = this.template.querySelector(tier);
        }
        this._cancelFocus?.();
        this._cancelFocus = placeValidationTarget(
            this,
            this.template.host,
            target,
            n,
            this.el,
            () => this.el.focusRequest === n
        );
    }

    get chipChoiceItems() {
        const sel = this.choiceSelectedSet;
        const base = this.isCardStyle ? 'choice-card' : 'choice-chip';
        const items = this.options.map((o) => ({
            value: o.value,
            display: o.label,
            description: o.description,
            // Card Deck parity (owner 2026-08-01): optional per-option emoji
            emoji: o.emoji,
            selected: sel.has(o.value),
            cls: sel.has(o.value) ? `${base} selected` : base
        }));
        if (this.cfg.allowOther) {
            items.push({
                value: '__other__',
                display: this._t('Final_Run_Other'),
                selected: this._otherOn,
                cls: this._otherOn ? `${base} selected` : base
            });
        }
        return this._withChoiceState(items);
    }

    get showOtherInput() {
        return this._otherOn;
    }

    handleChipChoice(event) {
        const v = event.currentTarget.dataset.value;
        const other = v === '__other__';
        if (!this.choiceIsMulti) {
            this._pickSingle(v);
            if (other) this._focusOther();
            return;
        }
        if (other) {
            if (!this._otherOn) {
                this._choiceValues = [...this.choiceSelectedSet];
            }
            this._otherOn = !this._otherOn;
            if (this._otherOn) {
                this._focusOther();
            } else {
                this._otherText = '';
            }
        } else {
            this._toggleChoice(v);
        }
        this._dispatchChoice();
    }

    _toggleChoice(value) {
        const next = new Set(this.choiceSelectedSet);
        if (!next.delete(value)) next.add(value);
        this._choiceValues = [...next];
    }

    /** Only when Other itself is pressed: arrowing past it must not drop a
     *  person into a text box. */
    _focusOther() {
        Promise.resolve().then(() =>
            this.template.querySelector('.choice-other')?.focus()
        );
    }

    get otherAriaLabel() {
        return this._t(
            'Final_Run_OtherAria',
            this.el.label || this._t('Final_Run_ThisQuestion')
        );
    }

    handleOtherText(event) {
        this._otherText = event.target.value;
        this._dispatchChoice();
    }

    /** Single: the option value (or the typed Other text). Multi: the list
     *  (+ Other text appended when present). */
    _dispatchChoice() {
        if (this.choiceIsMulti) {
            const values = [...this.choiceSelectedSet];
            if (this._otherOn && this._otherText.trim()) {
                values.push(this._otherText.trim());
            }
            this._choiceSent = values;
        } else {
            this._choiceSent = this._otherOn
                ? this._otherText.trim()
                : this._choiceValue;
        }
        this.dispatchValue(this._choiceSent);
    }

    /** imageChoice tiles: authored options carry {value, label, url, alt}.
     *  The caption shows the label; the picture's description (#25) is the
     *  image alt. The tile is named by both ("Coast Sandy beach"), set on the
     *  button so nothing is read twice. "Untitled" only when both are blank. */
    get imageTiles() {
        const sel = this.choiceSelectedSet;
        const tiles = (this.cfg.options || []).map((o) => {
            const label = String(o.label || '').trim();
            const alt = String(o.alt || '').trim();
            const name =
                [label, alt].filter(Boolean).join(' ') ||
                t('Final_Run_Untitled');
            // a described picture with no label shows an empty caption line
            // (where the chosen tick still appears)
            return {
                value: o.value,
                caption: label || (alt ? '' : name),
                name,
                alt,
                url: o.url,
                hasImage: Boolean(o.url),
                selected: sel.has(o.value),
                cls: sel.has(o.value) ? 'ic-tile selected' : 'ic-tile'
            };
        });
        return this._withChoiceState(tiles);
    }

    get hasImageTiles() {
        return (this.cfg.options || []).length > 0;
    }

    handleImagePick(event) {
        const v = event.currentTarget.dataset.value;
        if (this.choiceIsMulti) {
            this._toggleChoice(v);
            this.dispatchValue([...this._choiceValues]);
        } else {
            this._pickSingle(v);
        }
    }

    handleScalePick(event) {
        const v = Number(event.currentTarget.dataset.value);
        this._scaleValue = v;
        this.dispatchValue(v);
    }

    handleScaleKey(event) {
        const keys = [
            'ArrowLeft',
            'ArrowRight',
            'ArrowUp',
            'ArrowDown',
            'Home',
            'End'
        ];
        if (!keys.includes(event.key)) {
            return;
        }
        event.preventDefault();
        const { min, max } = this.scaleBounds;
        const cur = this.scaleValue;
        let next;
        if (event.key === 'Home') {
            next = min;
        } else if (event.key === 'End') {
            next = max;
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
            next = cur == null ? min : Math.max(min, cur - 1);
        } else {
            next = cur == null ? min : Math.min(max, cur + 1);
        }
        this._scaleValue = next;
        this.dispatchValue(next);
        // move focus with the selection (radiogroup arrow-key contract)
        Promise.resolve().then(() => {
            const btn = this.template.querySelector(
                `button[data-value="${next}"]`
            );
            if (btn) {
                btn.focus();
            }
        });
    }

    /** `left` lays the field out as a row: label column + control (spec §4).
     *  CHIP-FAMILY questions opt out — a 0–10 row beside a side label can
     *  never fit; their labels stay on top (owner overflow report,
     *  2026-07-31). */
    get fieldClass() {
        let cls = 'field';
        if (this.el.labelPosition === 'left' && this.isField) {
            cls += ' label-left';
        }
        if (this.isTextarea) {
            cls += ' field-textarea';
        }
        if (this.hasErrors) {
            cls += ' has-errors';
        }
        // A single checkbox or a toggle is a small control inside a full-width
        // row, so its invalid line hugs the control instead of spanning the
        // field (CSS keys off this; a text box shares the same lightning-input).
        if (this.isToggle || (this.isInput && this.inputType === 'checkbox')) {
            cls += ' field-checkbox';
        }
        // The platform paints a disabled dropdown on a fixed light-grey box in
        // every theme, so CSS keys its text colour off this (see the colour
        // hooks in finalElementRenderer.css).
        if (this.el.readOnly) {
            cls += ' field-readonly';
        }
        return cls;
    }

    /** aria-required for custom radiogroups; null drops the attribute. */
    get ariaRequired() {
        return this.el.required ? 'true' : null;
    }

    /** labelStyle: default | uppercase | muted (catalog §1). */
    get labelClass() {
        const style = this.el.labelStyle;
        if (style === 'uppercase' || style === 'muted') {
            return `field-label label-${style}`;
        }
        return 'field-label';
    }

    /**
     * The custom label can't reach the native input across shadow roots with
     * `for` — forward the click instead (checkboxes AND toggles flip, like a
     * native label pairing would; everything else just focuses).
     */
    handleLabelClick() {
        const target = this.template.querySelector(
            'lightning-input, lightning-textarea, lightning-combobox, lightning-radio-group, lightning-checkbox-group, lightning-slider, c-final-lookup'
        );
        if (!target) {
            return;
        }
        target.focus();
        if (this.isToggle || (this.inputType === 'checkbox' && this.isInput)) {
            target.checked = !target.checked;
            this.dispatchValue(target.checked);
        }
    }

    handleLookupChange(event) {
        if (event && event.detail) {
            this.dispatchValue(event.detail.value, event.detail.label);
        }
    }

    /**
     * `lightning-input-field` hands a LOOKUP's selection back as an ARRAY in
     * `detail.value` (`["001…"]`). That is documented, even though
     * multi-select lookups are unsupported. Normalise here, the one place a
     * native value enters our code: passing the array on made Autofill's
     * record read never resolve (the form sat on "Finishing Autofill…" for
     * 10 s) and would have saved an array into the lookup field.
     * See RUNTIME_NOTES "Native base components".
     */
    handleNativeFieldChange(event) {
        const raw = event && event.detail ? event.detail.value : null;
        const v = Array.isArray(raw) ? (raw.length ? raw[0] : null) : raw;
        this.dispatchValue(v == null || v === '' ? null : v);
    }

    handleChange(event) {
        // A checkbox's state lives in `checked`; `value` is a constant string.
        const target = event.target;
        this.dispatchValue(
            target.type === 'checkbox' ? target.checked : target.value
        );
    }

    /** Toggles + consent checkboxes answer with the boolean. */
    handleCheckedChange(event) {
        this.dispatchValue(event.target.checked);
    }

    /** lightning radio/checkbox groups put the answer on detail.value. */
    handleDetailChange(event) {
        this.dispatchValue(event.detail.value);
    }

    /** `label`: the name of a picked record, for text that shows it. */
    dispatchValue(value, label) {
        this._changedAfter = this.el.blockedClick;
        this.dispatchEvent(
            new CustomEvent('valuechange', {
                detail: {
                    elementId: this.el.id,
                    value,
                    ...(label ? { label } : {})
                }
            })
        );
    }
}
