/**
 * linkPrefill.js — what a link may fill, and what each value becomes
 * (DEFERRED 56, IMPL_PLAN_LINK_PREFILL §5).
 *
 * Pure: no Apex, no DOM. The viewer reads `ref.state`, hands it here, and
 * applies what comes back as STARTING values (they fill empty answers on
 * open and never overwrite anything).
 *
 * Who may fill what depends only on whether the person is signed in:
 *   - everyone: questions whose "Prefill from link" switch is on, by tag
 *     (`q-k7q2`). Every tag starts with `q-`, and a field API name can never
 *     contain a hyphen, so a tag can never collide with a field name. Inside
 *     Salesforce the link says `c__q-k7q2`: Lightning keeps a `c__` parameter
 *     only when a letter follows and there is no double underscore, which is
 *     why the first choice, `_k7q2` (`c___k7q2`), was dropped (org-proven
 *     2026-12-01; owner switched to `q-`).
 *   - signed-in only: Form fields by field API name, and lookups.
 */
import { calendarDate, fitValue, DOES_NOT_FIT } from 'c/finalAutofillFit';

/** Every tag starts with this (a field API name never has a hyphen). */
export const TAG_PREFIX = 'q-';

/** A link value longer than this is ignored before parsing. */
export const MAX_LINK_VALUE = 1000;

/** The utm parameters saved with a response (they never fill a question). */
const UTM_KEYS = {
    utm_source: 'source',
    utm_medium: 'medium',
    utm_campaign: 'campaign'
};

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
const ID_SHAPE = /^[a-zA-Z0-9]{15}(?:[a-zA-Z0-9]{3})?$/;
/** A plain decimal: optional sign, digits, optional fraction. */
const PLAIN_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

/**
 * The page state as lower-cased keys with ONE leading `c__` removed, so
 * `?q-team=`, `?c__q-team=` and `?C__Q-TEAM=` all read as `q-team`. When the
 * plain and `c__` forms both arrive, the first non-empty one is kept.
 */
export function normalizeParams(state) {
    const out = {};
    if (!state || typeof state !== 'object') {
        return out;
    }
    for (const rawKey of Object.keys(state)) {
        const value = state[rawKey];
        if (value === undefined || value === null) {
            continue;
        }
        let key = String(rawKey).toLowerCase();
        if (key.startsWith('c__')) {
            key = key.slice(3);
        }
        if (!key || Object.prototype.hasOwnProperty.call(out, key)) {
            continue;
        }
        const text = Array.isArray(value) ? value[0] : value;
        if (text === undefined || text === null || String(text) === '') {
            continue;
        }
        out[key] = String(text);
    }
    return out;
}

/** `{ source, medium, campaign }` from the link, only the ones present. */
export function readUtm(params) {
    const out = {};
    for (const [param, key] of Object.entries(UTM_KEYS)) {
        const v = params && params[param];
        if (typeof v === 'string' && v.trim() !== '') {
            out[key] = v.trim().slice(0, MAX_LINK_VALUE);
        }
    }
    return Object.keys(out).length ? out : null;
}

/** The kind an element is filled as from a link, or null when it can't be. */
export function linkKind(el) {
    if (!el || !el.id) {
        return null;
    }
    const cfg = el.config || {};
    if (el.type === 'yesNo' || el.type === 'consent') {
        return 'boolean';
    }
    if (el.type === 'imageChoice') {
        return cfg.multiple ? 'multi' : 'choice';
    }
    if (el.type !== 'field') {
        return null;
    }
    const input = String(
        (el.render && el.render.inputType) || cfg.inputType || 'text'
    ).toLowerCase();
    if (TEXT_INPUTS.has(input)) return 'text';
    if (NUMBER_INPUTS.has(input)) return 'number';
    if (input === 'date') return 'date';
    if (input === 'checkbox') return 'boolean';
    if (input === 'reference' || input === 'lookup') return 'lookup';
    if (input === 'picklist') {
        return MULTI_RENDER.has(cfg.renderAs) ? 'multi' : 'choice';
    }
    // address, datetime, file and anything unknown never fill from a link
    return null;
}

/**
 * Every element a link could fill, read from the spec itself (full or the
 * guest projection — the same walk serves both). Repeating sections are
 * skipped: a link can't say which entry it means.
 *   { [elementId]: { kind, options, field, tag } }
 */
export function linkDescriptors(spec) {
    const out = {};
    for (const page of (spec && spec.pages) || []) {
        for (const sec of page.sections || []) {
            if (!sec || sec.repeat) {
                continue;
            }
            for (const el of sec.elements || []) {
                const kind = linkKind(el);
                if (!kind) {
                    continue;
                }
                const lp = el.linkPrefill;
                out[el.id] = {
                    kind,
                    options: (el.config && el.config.options) || null,
                    field: (el.binding && el.binding.field) || null,
                    tag:
                        lp && lp.enabled && typeof lp.tag === 'string'
                            ? lp.tag.toLowerCase()
                            : null
                };
            }
        }
    }
    return out;
}

/**
 * The link plan: lower-cased parameter → elementId, in two layers.
 *   - tags (everyone; a lookup's tag only when signed in)
 *   - signed-in: Form fields by field API name, from the full spec or, on
 *     the projected site spec, from the members-only plan
 *     (`memberPlan = { fields: {param: elId}, lookupTags: {tag: elId} }`).
 * `tags` and `fields` stay separate so the caller can let a tag win.
 */
export function buildLinkPlan(
    spec,
    descriptors,
    { signedIn = false, memberPlan = null } = {}
) {
    const tags = {};
    const fields = {};
    // A spec published before the type was written into it is a Form (the
    // server's FinalFormTypes.fromSpecOrDefault reads it the same way).
    const type = spec && spec.form ? spec.form.type : undefined;
    const isForm = !type || type === 'form';
    for (const [elId, d] of Object.entries(descriptors || {})) {
        if (d.tag && d.tag.startsWith(TAG_PREFIX)) {
            if (d.kind !== 'lookup' || signedIn) {
                tags[d.tag] = elId;
            }
        }
        if (signedIn && isForm && d.field) {
            fields[String(d.field).toLowerCase()] = elId;
        }
    }
    if (signedIn && memberPlan) {
        for (const [param, elId] of Object.entries(memberPlan.fields || {})) {
            if (descriptors && descriptors[elId]) {
                fields[String(param).toLowerCase()] = elId;
            }
        }
        for (const [tag, elId] of Object.entries(memberPlan.lookupTags || {})) {
            if (descriptors && descriptors[elId]) {
                tags[String(tag).toLowerCase()] = elId;
            }
        }
    }
    return { tags, fields };
}

function parseBoolean(text) {
    const t = String(text).trim().toLowerCase();
    if (t === 'true' || t === 'yes' || t === '1') return true;
    if (t === 'false' || t === 'no' || t === '0') return false;
    return DOES_NOT_FIT;
}

function parseMulti(text, options) {
    const known =
        Array.isArray(options) && options.length
            ? new Set(options.filter(Boolean).map((o) => String(o.value)))
            : null;
    const out = [];
    for (const part of String(text).split(',')) {
        const v = part.trim();
        if (!v || out.includes(v)) continue;
        if (known && !known.has(v)) continue;
        out.push(v);
    }
    return out.length ? out : DOES_NOT_FIT;
}

/**
 * One link value as the answer its question takes, or DOES_NOT_FIT.
 * Booleans and selections are parsed here, never through fitValue (which
 * would turn them into strings).
 */
export function parseLinkValue(raw, descriptor) {
    if (raw === undefined || raw === null || !descriptor) {
        return DOES_NOT_FIT;
    }
    const text = String(raw);
    if (text.length > MAX_LINK_VALUE || text.trim() === '') {
        return DOES_NOT_FIT;
    }
    switch (descriptor.kind) {
        case 'boolean':
            return parseBoolean(text);
        case 'multi':
            return parseMulti(text, descriptor.options);
        case 'choice':
            return fitValue(text, {
                answerType: 'Choice',
                options: descriptor.options
            });
        case 'number':
            // plain decimals only: Number() alone would read `0x10` as 16
            // and `1e3` as 1000 (independent review, finding 7)
            return PLAIN_NUMBER.test(text.trim())
                ? fitValue(text.trim(), { answerType: 'Number' })
                : DOES_NOT_FIT;
        case 'date':
            return calendarDate(text.trim()) || DOES_NOT_FIT;
        case 'lookup':
            return ID_SHAPE.test(text.trim()) ? text.trim() : DOES_NOT_FIT;
        case 'text':
            return text;
        default:
            return DOES_NOT_FIT;
    }
}

/**
 * What this link fills: `{ values: {elId: answer}, lookups: {elId: recordId} }`.
 * Field names are read first and tags second, so when one link carries both
 * for the same question the TAG wins (the author chose it on purpose).
 * Lookups come back separately: the viewer resolves them on the server,
 * after every other value is placed.
 */
export function linkValues(plan, params, descriptors) {
    const values = {};
    const lookups = {};
    if (!plan || !params) {
        return { values, lookups };
    }
    const take = (map) => {
        for (const [param, elId] of Object.entries(map || {})) {
            if (!Object.prototype.hasOwnProperty.call(params, param)) {
                continue;
            }
            const d = descriptors && descriptors[elId];
            const parsed = parseLinkValue(params[param], d);
            if (parsed === DOES_NOT_FIT) {
                continue;
            }
            if (d.kind === 'lookup') {
                lookups[elId] = parsed;
                delete values[elId];
            } else {
                values[elId] = parsed;
                delete lookups[elId];
            }
        }
    };
    take(plan.fields);
    take(plan.tags);
    return { values, lookups };
}
