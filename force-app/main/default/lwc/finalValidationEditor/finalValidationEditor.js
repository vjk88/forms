import { LightningElement, api } from 'lwc';

/**
 * finalValidationEditor — a field's extra checks (schema §7, BUILDER_SURFACES
 * §4). PRESET-BASED for people who don't code (owner 2026-07-10: "formula
 * expressions are wild… this is for simple users"): Email / Phone / Web
 * address / Number range / Text length / Match another answer. Presets
 * compile to ordinary §7 entries (pattern/range/custom) — the runtime never
 * learns new shapes; the `preset` key (+ minLen/maxLen) is round-trip sugar
 * the parsers ignore.
 *
 * `required` is NOT listed here — the inspector's Behavior control owns that
 * entry (schema §4 sugar rule); the studio merges on save.
 *
 * DUMB view: emits the FULL next entries array as `validationchange`
 * {entries}. ve- prefixed classes (LEX leak rule).
 */

const PRESETS = [
    {
        key: 'email',
        label: 'Email format',
        make: () => ({
            type: 'pattern',
            preset: 'email',
            pattern: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$',
            message: 'Enter a valid email address.'
        })
    },
    {
        key: 'phone',
        label: 'Phone format',
        make: () => ({
            type: 'pattern',
            preset: 'phone',
            pattern: '^[+()\\-.\\s\\d]{7,20}$',
            message: 'Enter a valid phone number.'
        })
    },
    {
        key: 'url',
        label: 'Web address',
        make: () => ({
            type: 'pattern',
            preset: 'url',
            pattern: '^(https?://)?[\\w.-]+\\.[A-Za-z]{2,}([/?#].*)?$',
            message: 'Enter a valid web address.'
        })
    },
    {
        key: 'range',
        label: 'Number range',
        make: () => ({
            type: 'range',
            min: null,
            max: null,
            message: 'This number is out of range.'
        })
    },
    {
        key: 'length',
        label: 'Text length',
        make: () => ({
            type: 'pattern',
            preset: 'length',
            minLen: 0,
            maxLen: 255,
            pattern: lengthPattern(0, 255),
            message: 'The text length is not valid.'
        })
    },
    {
        key: 'match',
        label: 'Match another answer',
        make: () => ({
            type: 'custom',
            compareTo: '',
            operator: 'equals',
            message: 'The answers must match.'
        })
    }
];

function lengthPattern(min, max) {
    return `^[\\s\\S]{${min || 0},${max || ''}}$`;
}

/** Which preset an entry belongs to (round-trip via the sugar key). */
function presetOf(entry) {
    if (entry.preset) {
        return entry.preset;
    }
    if (entry.type === 'range') {
        return 'range';
    }
    if (entry.type === 'custom') {
        return 'match';
    }
    return 'email';
}

export default class FinalValidationEditor extends LightningElement {
    /** Validation entries WITHOUT the required entry (panel filters). */
    @api entries = [];
    @api
    focusEditor() {
        this.template
            .querySelector('lightning-input, lightning-combobox, .ve-add')
            ?.focus();
    }
    /** [{id, label}] — compareTo candidates for Match another answer. */
    @api sources = [];

    get rows() {
        return (this.entries || []).map((entry, i) => {
            const preset = presetOf(entry);
            return {
                key: `v_${i}`,
                index: i,
                entry,
                // ''-guarded input views: raw <input> stamps the literal
                // string "undefined" for a missing binding (0 must survive)
                min: entry.min == null ? '' : entry.min,
                max: entry.max == null ? '' : entry.max,
                minLen: entry.minLen == null ? '' : entry.minLen,
                maxLen: entry.maxLen == null ? '' : entry.maxLen,
                message: entry.message || '',
                isRange: preset === 'range',
                isLength: preset === 'length',
                isMatch: preset === 'match',
                // lightning-combobox: { label, value } plus the chosen value
                presetOptions: PRESETS.map((p) => ({
                    value: p.key,
                    label: p.label
                })),
                presetValue: preset,
                sourceOptions: (this.sources || []).map((s) => ({
                    value: s.id,
                    label: s.label
                })),
                compareTo: entry.compareTo || ''
            };
        });
    }

    get empty() {
        return !(this.entries || []).length;
    }

    _emit(entries) {
        this.dispatchEvent(
            new CustomEvent('validationchange', { detail: { entries } })
        );
    }

    _next() {
        return JSON.parse(JSON.stringify(this.entries || []));
    }

    handleAdd() {
        const next = this._next();
        next.push(PRESETS[0].make());
        this._emit(next);
    }

    handleRemove(event) {
        const next = this._next();
        next.splice(Number(event.currentTarget.dataset.index), 1);
        this._emit(next);
    }

    /** Switching preset resets the entry to that preset's shape — stale
     *  params never linger. A message the AUTHOR customized survives, but a
     *  preset's own default message must NOT follow the author to a new preset
     *  (that bug left "Phone format" showing the email default message). */
    handlePreset(event) {
        const i = Number(event.currentTarget.dataset.index);
        const preset = PRESETS.find((p) => p.key === event.detail.value);
        if (!preset) {
            return;
        }
        const next = this._next();
        const current = next[i];
        // the message is "custom" only if it differs from the OUTGOING
        // preset's default; otherwise let the new preset supply its own
        const outgoing = PRESETS.find((p) => p.key === presetOf(current || {}));
        const outgoingDefault = outgoing ? outgoing.make().message : '';
        const customMessage =
            current && current.message && current.message !== outgoingDefault
                ? current.message
                : '';
        next[i] = preset.make();
        // the rule keeps its id: its translations belong to the slot, not the
        // preset
        if (current && current.id) {
            next[i].id = current.id;
        }
        if (customMessage) {
            next[i].message = customMessage;
        }
        this._emit(next);
    }

    handleParam(event) {
        const { index, param } = event.currentTarget.dataset;
        const next = this._next();
        const entry = next[Number(index)];
        if (!entry) {
            return;
        }
        // lightning-combobox (compareTo) sends detail.value; lightning-input's
        // commit carries no detail, its value is on the element
        let v =
            event.detail && 'value' in event.detail
                ? event.detail.value
                : event.target.value;
        if (['min', 'max', 'minLen', 'maxLen'].includes(param)) {
            v = v === '' ? null : Number(v);
        }
        entry[param] = v;
        // length edits recompile the pattern the engine actually runs
        if (entry.preset === 'length') {
            entry.pattern = lengthPattern(entry.minLen, entry.maxLen);
        }
        this._emit(next);
    }
}
