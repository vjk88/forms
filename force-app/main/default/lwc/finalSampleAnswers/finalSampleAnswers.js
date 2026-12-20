// No org reads. Undefined means that a convincing sample needs a real
// record, a deliberate decision, or an input shape we don't support.
export function sampleAnswer(el, today = new Date()) {
    const c = el.config || {};
    if (el.readOnly || el.disabled || c.readOnly || c.disabled)
        return undefined;
    const options = (c.options || [])
        .filter((o) => !o.disabled && o.value != null && o.value !== '')
        .map((o) => o.value);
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
            return options.length ? options : undefined;
        case 'imageChoice':
            return options.length && c.multiple ? [options[0]] : options[0];
        case 'field':
            break;
        default:
            return undefined;
    }
    const type = c.inputType || el.render?.inputType || 'text';
    if (['reference', 'lookup', 'address', 'file', 'consent'].includes(type))
        return undefined;
    if (options.length) {
        return ['Checkbox_Group', 'Custom_MultiSelect'].includes(
            c.renderAs || el.renderDefault
        )
            ? [options[0]]
            : options[0];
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
