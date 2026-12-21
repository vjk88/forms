import { lookOf, optionsFor } from 'c/finalChoiceLook';

// The viewer stamps renderDefault on rendered fields. Guides read the draft
// directly, so they supply the same form-level defaults separately.
export function previewChoices(el, fieldDefaults) {
    if (el.type !== 'field') return null;
    const c = el.config || {};
    const { look, multi } = lookOf(
        c,
        fieldDefaults?.[c.inputType] || el.renderDefault
    );
    // A text field switched back to Default can retain old author rows.
    if (look === 'default' && c.inputType !== 'picklist') return null;
    const options = optionsFor(c, look).filter(
        (o) => !o.disabled && o.value != null && o.value !== ''
    );
    return { multi, options };
}

// No org reads. Undefined means that a convincing sample needs a real
// record, a deliberate decision, or an input shape we don't support.
export function sampleAnswer(el, today = new Date()) {
    const c = el.config || {};
    if (el.readOnly || el.disabled || c.readOnly || c.disabled)
        return undefined;
    switch (el.type) {
        case 'yesNo':
            return true;
        case 'rating':
        case 'scale':
        case 'emojiScale':
            return Math.min(4, c.size || c.max || 5);
        case 'nps':
            return 9;
        case 'likert':
            return c.points?.[0]?.value ?? 1;
        case 'matrix':
            return c.rows?.length
                ? Object.fromEntries(
                      c.rows.map((row) => [
                          row.value,
                          c.points?.[0]?.value ?? 1
                      ])
                  )
                : undefined;
        case 'ranking':
        case 'imageChoice': {
            const values = (c.options || [])
                .filter((o) => !o.disabled && o.value != null && o.value !== '')
                .map((o) => o.value);
            if (!values.length) return undefined;
            if (el.type === 'ranking') return values;
            return c.multiple ? [values[0]] : values[0];
        }
        case 'field':
            break;
        default:
            return undefined;
    }
    const type = c.inputType || el.render?.inputType || 'text';
    if (['reference', 'lookup', 'address', 'file', 'consent'].includes(type))
        return undefined;
    const choices = previewChoices(el);
    if (choices) {
        if (!choices.options.length) return undefined;
        const first = choices.options[0].value;
        return choices.multi ? [first] : first;
    }
    const range =
        (el.validation || []).find((v) => v.type === 'range' && !v.when) || {};
    const min = range.min ?? c.min;
    const max = range.max ?? c.max;
    const name = (el.binding?.field || el.label || '')
        .toLowerCase()
        .replace(/\s/g, '');
    switch (type) {
        case 'number':
        case 'currency':
        case 'percent': {
            const n = Math.max(min ?? -Infinity, Math.min(max ?? Infinity, 3));
            return Number.isFinite(n) && !(n > max) ? n : undefined;
        }
        case 'date':
        case 'datetime': {
            const date = new Date(today.getTime());
            date.setDate(date.getDate() + 3);
            const value =
                type === 'date'
                    ? date.toISOString().slice(0, 10)
                    : date.toISOString();
            if (typeof min === 'string' && value < min) return min;
            if (typeof max === 'string' && value > max) return max;
            return value;
        }
        case 'email':
            return 'alex@example.com';
        case 'phone':
            return '202-555-0137';
        case 'url':
            return 'https://example.com';
        case 'textarea':
            return 'The ice maker stopped working on Monday.';
        case 'checkbox':
            return true;
        case 'text':
            if (name.includes('firstname')) return 'Alex';
            if (name.includes('lastname')) return 'Morgan';
            if (name.includes('name')) return 'Alex Morgan';
            if (name.includes('subject')) return 'Ice maker stopped working';
            return 'Sample answer';
        default:
            return undefined;
    }
}

// The browser may disable session storage. Keep the preference usable for
// this component even then. Only booleans cross preview sessions.
export function tabFlag(name, value) {
    const key = 'final.studio.' + name;
    try {
        if (value === undefined) return sessionStorage.getItem(key) === 'true';
        sessionStorage.setItem(key, String(Boolean(value)));
    } catch {
        return Boolean(value);
    }
    return Boolean(value);
}
