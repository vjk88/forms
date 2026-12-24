/**
 * Answers inside text (DEFERRED 80): what the live form needs.
 *
 * Form text may hold `{!el_x}` or `{!el_x|backup words}`. fillHtml() and
 * fillText() swap each one for the answer as people read it, or for the backup
 * words when there is no answer. An answer is typed by a respondent, so it
 * only ever goes in as escaped plain text: never as HTML, and never read again
 * for more placeholders.
 *
 * How the Studio shows and edits placeholders is c/finalTextAnswers.
 */
import { lookOf, matrixPoints, optionsFor } from 'c/finalChoiceLook';
import { agreementPoints, emojiName, questionText } from 'c/finalTranslate';

/** `{!el_x}` or `{!el_x|there}`: 1 = what it reads, 2 = the backup words.
 *  The twin of Apex FinalTextAnswers.TOKEN. */
const TOKEN = /\{!([A-Za-z0-9_$][\w$.:-]*)(?:\|([^{}]*))?\}/g;

/** A placeholder that reads a field of the record in the link:
 *  `{!$link.FirstName}`, or `{!$link.f1}` on a guest's form (Apex
 *  FinalRecordText). */
export const RECORD = '$link.';

/** A copy: a shared global regex would carry its position between callers. */
export function answerPattern() {
    return new RegExp(TOKEN.source, 'g');
}

/** What a text reads (question ids, record fields), each once, in the order written. */
export function readsOf(text) {
    if (typeof text !== 'string' || !text.includes('{!')) return [];
    return [...new Set([...text.matchAll(answerPattern())].map((m) => m[1]))];
}

export function escapeHtml(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// A web address or an email address in text the author typed.
const ADDRESS =
    /(?:https?:\/\/|www\.)[^\s<>"'{}]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gi;
const TRAILING = /(?:&[a-z0-9#]+;|[.,;:!?)\]])+$/i;

/**
 * lightning-formatted-rich-text turns every bare address into a link, which
 * would make a link of an address a respondent typed. A text with answers in
 * it therefore switches that off, and the author's own addresses are linked
 * here, before any answer goes in.
 */
function linkAddresses(words) {
    return words.replace(ADDRESS, (found) => {
        const tail = (found.match(TRAILING) || [''])[0];
        const address = found.slice(0, found.length - tail.length);
        if (!address) return found;
        let href = address;
        if (/^www\./i.test(address)) href = `http://${address}`;
        else if (!/^https?:/i.test(address)) href = `mailto:${address}`;
        return `<a href="${href}" target="_blank">${address}</a>${tail}`;
    });
}

/**
 * Rich text with its answers in. `wordsOf(id)` gives an answer in words, or
 * '' for none. Placeholders inside a tag (a link's address) are left alone.
 */
export function fillHtml(html, wordsOf) {
    let inLink = 0;
    return String(html)
        .split(/(<[^>]*>)/)
        .map((part) => {
            if (part.startsWith('<')) {
                if (/^<a[\s>]/i.test(part)) inLink += 1;
                else if (/^<\/a\s*>/i.test(part)) inLink -= 1;
                return part;
            }
            const authored = inLink > 0 ? part : linkAddresses(part);
            return authored.replace(answerPattern(), (whole, id, backup) => {
                const words = wordsOf(id);
                return words
                    ? escapeHtml(words).replace(/\r\n|\r|\n/g, '<br>')
                    : backup || '';
            });
        })
        .join('');
}

/** Plain text with its answers in (the page escapes it when it draws it). */
export function fillText(text, wordsOf) {
    return String(text).replace(
        answerPattern(),
        (whole, id, backup) => wordsOf(id) || backup || ''
    );
}

// ------------------------------------------------------- an answer in words

const isBlank = (value) =>
    value === undefined ||
    value === null ||
    value === '' ||
    (Array.isArray(value) && value.length === 0);

function numberWords(value, ctx, style) {
    const n = Number(value);
    if (!Number.isFinite(n)) return String(value);
    return new Intl.NumberFormat(ctx.locale, {
        maximumFractionDigits: 10,
        ...style
    }).format(n);
}

function currencyWords(value, ctx, code) {
    const currency = code || ctx.currency || 'USD';
    const { maximumFractionDigits } = new Intl.NumberFormat(ctx.locale, {
        style: 'currency',
        currency
    }).resolvedOptions();
    return numberWords(value, ctx, {
        style: 'currency',
        currency,
        maximumFractionDigits
    });
}

/** Dates and times have no zone of their own, so they are read as UTC. */
function dateWords(iso, ctx) {
    const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
    return new Intl.DateTimeFormat(ctx.locale, {
        dateStyle: 'medium',
        timeZone: 'UTC'
    }).format(new Date(Date.UTC(y, m - 1, d)));
}

function dateTimeWords(iso, ctx) {
    return new Intl.DateTimeFormat(ctx.locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: ctx.timeZone
    }).format(new Date(iso));
}

function timeWords(iso, ctx) {
    const [h, m] = String(iso).split(':').map(Number);
    return new Intl.DateTimeFormat(ctx.locale, {
        timeStyle: 'short',
        timeZone: 'UTC'
    }).format(new Date(Date.UTC(2000, 0, 1, h, m)));
}

/** One line: "1 Main St, Springfield, IL 62701, USA". */
function addressWords(address) {
    const part = (name) => String(address[name] || '').trim();
    const place = [part('city'), part('province')].filter(Boolean).join(', ');
    const locality = [place, part('postalCode')].filter(Boolean).join(' ');
    return [
        part('street').replace(/\s*\n\s*/g, ', '),
        locality,
        part('country')
    ]
        .filter(Boolean)
        .join(', ');
}

function yesNoWords(value, config) {
    const yes = value === true || value === 'true';
    return yes
        ? config.yesLabel ||
              questionText(config.questionLabels, 'Final_Run_Yes')
        : config.noLabel || questionText(config.questionLabels, 'Final_Run_No');
}

function labelIn(rows, value) {
    const row = (rows || []).find(
        (r) => r && String(r.value) === String(value)
    );
    return row ? row.label || String(row.value) : String(value);
}

function choiceWords(value, el, config) {
    let rows = config.options || [];
    if (el.type === 'field') {
        rows = optionsFor(config, lookOf(config, el.renderDefault).look);
        // the form may draw one list while an older answer came from the other
        rows = [
            ...rows,
            ...(config.options || []),
            ...(config.schemaOptions || [])
        ];
    }
    const picked = Array.isArray(value) ? value : [value];
    return picked
        .map((v) => labelIn(rows, v))
        .join(el.type === 'ranking' ? ' > ' : ', ');
}

function matrixWords(value, config) {
    return (config.rows || [])
        .filter((row) => row && !isBlank(value[row.value]))
        .map(
            (row) =>
                `${row.label || row.value}: ${labelIn(
                    matrixPoints(config),
                    value[row.value]
                )}`
        )
        .join('; ');
}

function fieldWords(value, el, config, ctx) {
    const kind = (el.render && el.render.inputType) || config.inputType;
    switch (kind) {
        case 'reference':
        case 'lookup':
            // a record's id is never shown: no name yet reads as no answer
            return ctx.recordName(value) || '';
        case 'address':
            return addressWords(value);
        case 'checkbox':
            return yesNoWords(value, config);
        case 'date':
            return dateWords(value, ctx);
        case 'datetime':
        case 'datetime-local':
            return dateTimeWords(value, ctx);
        case 'time':
            return timeWords(value, ctx);
        case 'currency':
            return currencyWords(value, ctx, el.render?.currencyCode);
        case 'percent':
            return `${numberWords(value, ctx)}%`;
        case 'number':
        case 'slider':
            return (
                (config.valuePrefix || '') +
                numberWords(value, ctx) +
                (config.valueSuffix || '')
            );
        case 'picklist':
        case 'multipicklist':
            return choiceWords(
                typeof value === 'string' ? value.split(';') : value,
                el,
                config
            );
        default:
            return Array.isArray(value) || (config.options || []).length
                ? choiceWords(value, el, config)
                : String(value).trim();
    }
}

/**
 * An answer as people read it: a choice's label, a date or an amount in the
 * reader's language, a record's name. '' when there is no answer. `el` is the
 * question from the translated form. ctx: { locale, currency, timeZone,
 * recordName(id) }. Calculated answers are worded by the viewer itself.
 */
export function answerWords(el, value, ctx) {
    if (!el || isBlank(value)) return '';
    const config = el.config || {};
    try {
        switch (el.type) {
            case 'field':
                return fieldWords(value, el, config, ctx);
            case 'yesNo':
            case 'consent':
                return yesNoWords(value, config);
            case 'likert':
                return labelIn(
                    (config.points || []).length
                        ? config.points
                        : agreementPoints('likert'),
                    value
                );
            case 'emojiScale':
                return emojiName(config.questionLabels, Number(value) - 1);
            case 'matrix':
                return matrixWords(value, config);
            case 'imageChoice':
            case 'ranking':
                return choiceWords(value, el, config);
            case 'file':
                return (Array.isArray(value) ? value : [value])
                    .map((file) => file && file.name)
                    .filter(Boolean)
                    .join(', ');
            default:
                return typeof value === 'object'
                    ? ''
                    : (config.valuePrefix || '') +
                          String(value) +
                          (config.valueSuffix || '');
        }
    } catch {
        // an answer that doesn't fit its question (an old draft, a bad link)
        return typeof value === 'object' ? '' : String(value);
    }
}

/**
 * A field of the record in the link, in words. `entry` is what the server
 * sent: { type, value, currency }, or nothing when the field is blank or this
 * person may not see it. ctx: as answerWords, with yes and no.
 */
export function recordWords(entry, ctx) {
    if (!entry) return '';
    return answerWords(
        {
            type: 'field',
            config: {
                inputType: entry.type,
                yesLabel: ctx.yes,
                noLabel: ctx.no
            },
            render: { currencyCode: entry.currency }
        },
        entry.value,
        ctx
    );
}
