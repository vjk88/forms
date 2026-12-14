/**
 * Calculated answers (#78): the browser side of the formula engine.
 *
 * A stored formula reads questions as `{!el_x}` and may carry comments. Apex
 * (FinalFormulaService) compiles it at publish into `render.formula` (bare ids,
 * no comments) for browsers, and a slot version for FormulaEval on the server.
 * compileForBrowser() makes the same `render.formula`, so the Studio can work
 * one out before publish.
 *
 * evaluate() runs a render formula through the patched formulon with the same
 * rules the server applies (CALCULATED_ANSWERS_SPEC §5, §7.4, §8, §9.1):
 *   - every input is checked first; a bad one makes the result an error
 *   - VALUE() only reads a plain number below 10^14
 *   - "Count as zero" turns blank number inputs into 0
 *   - results are range-checked, rounded half away from zero, percent x 100,
 *     text cut to 1,300 characters, a blank checkbox is false
 * The same shared case file (__tests__/formulaCases.json) runs here in jest and
 * on the server in FinalFormulaCasesTest, so the two can't drift apart.
 */
import { parse } from 'c/finalFormulon';
import Decimal from 'c/finalDecimal';

export const RESULT_TYPES = [
    'checkbox',
    'currency',
    'date',
    'number',
    'percent',
    'text'
];
export const READ_KINDS = [
    'number',
    'currency',
    'percent',
    'text',
    'picklist',
    'multipicklist',
    'checkbox',
    'date'
];

const NUMBER_TEXT = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const NUMBER_LIMIT = new Decimal('1e14');
const TEXT_INPUT_MAX = 32768;
const TEXT_RESULT_MAX = 1300;
const DATE_MIN = '1700-01-01';
const DATE_MAX = '4000-12-31';
const TODAY_ID = 'forms_today';
const TEXT_ID = 'forms_text_';
const NUMBER_KINDS = new Set(['number', 'currency', 'percent']);
const DATA_TYPE_BY_RESULT = {
    checkbox: 'checkbox',
    currency: 'number',
    date: 'date',
    number: 'number',
    percent: 'number',
    text: 'text'
};
const DATA_TYPE_BY_KIND = {
    number: 'number',
    currency: 'number',
    percent: 'number',
    text: 'text',
    picklist: 'picklist',
    multipicklist: 'multipicklist',
    checkbox: 'checkbox',
    date: 'date'
};

export class FormulaSyntaxError extends Error {
    constructor(code, message) {
        super(message);
        this.code = code;
    }
}

// Whitespace is exactly space, tab, CR and LF on both sides (Apex matches).
const TOKEN = [
    ['ws', /[ \t\r\n]+/y],
    ['id', /[A-Za-z_][A-Za-z0-9_]*/y],
    ['num', /\d+(\.\d*)?|\.\d+/y]
];
const REF = /\{!([A-Za-z][A-Za-z0-9_]*)\}/y;

/**
 * Splits a formula into tokens. Quoted text is one token (a backslash escapes
 * the next character), so nothing inside quotes is ever read as a comment, a
 * reference or a function. FinalFormulaService.tokenize is the same in Apex.
 */
export function tokenize(formula) {
    const s = formula == null ? '' : String(formula);
    const tokens = [];
    let i = 0;
    while (i < s.length) {
        const ch = s[i];
        if (ch === '"' || ch === "'") {
            let j = i + 1;
            while (j < s.length && s[j] !== ch) j += s[j] === '\\' ? 2 : 1;
            if (j >= s.length)
                throw new FormulaSyntaxError(
                    'UNCLOSED_TEXT',
                    'A quoted text is never closed.'
                );
            tokens.push({ t: 'str', v: s.slice(i, j + 1) });
            i = j + 1;
            continue;
        }
        if (ch === '/' && s[i + 1] === '*') {
            const end = s.indexOf('*/', i + 2);
            if (end < 0)
                throw new FormulaSyntaxError(
                    'UNCLOSED_COMMENT',
                    'A comment is never closed (*/ is missing).'
                );
            tokens.push({ t: 'comment', v: s.slice(i, end + 2) });
            i = end + 2;
            continue;
        }
        if (ch === '{' && s[i + 1] === '!') {
            REF.lastIndex = i;
            const m = REF.exec(s);
            if (!m)
                throw new FormulaSyntaxError(
                    'BAD_REFERENCE',
                    'A question reference is broken.'
                );
            tokens.push({ t: 'ref', v: m[0], id: m[1] });
            i += m[0].length;
            continue;
        }
        let matched = false;
        for (const [t, re] of TOKEN) {
            re.lastIndex = i;
            const m = re.exec(s);
            if (m) {
                tokens.push({ t, v: m[0] });
                i += m[0].length;
                matched = true;
                break;
            }
        }
        if (!matched) {
            tokens.push({ t: 'op', v: ch });
            i += 1;
        }
    }
    return tokens;
}

/** The ids of the questions a stored formula reads, in order of first use. */
export function readsOf(formula) {
    return [
        ...new Set(
            tokenize(formula)
                .filter((t) => t.t === 'ref')
                .map((t) => t.id)
        )
    ];
}

/** Stored formula -> render formula: comments become one space, `{!id}` becomes `id`. */
export function compileForBrowser(formula) {
    return tokenize(formula)
        .map((t) => (t.t === 'comment' ? ' ' : t.t === 'ref' ? t.id : t.v))
        .join('');
}

const nextSolid = (tokens, from) => {
    let k = from;
    while (
        k < tokens.length &&
        (tokens[k].t === 'ws' || tokens[k].t === 'comment')
    )
        k += 1;
    return k;
};
const isOp = (tok, v) => tok && tok.t === 'op' && tok.v === v;
const isId = (tok, name) =>
    tok && tok.t === 'id' && tok.v.toUpperCase() === name;

// Measured on FormulaEval (2026-12-14): \\ and \" collapse to one character;
// \' \n \r \t stay exactly as typed (two characters); any other escape is a
// syntax error.
const ESCAPES = {
    '\\': '\\',
    '"': '"',
    "'": "\\'",
    n: '\\n',
    r: '\\r',
    t: '\\t'
};

/** Quoted formula text -> its value, read the way Salesforce reads it. */
export function unquote(str) {
    let out = '';
    for (let i = 1; i < str.length - 1; i += 1) {
        if (str[i] === '\\') {
            const next = str[i + 1];
            if (!(next in ESCAPES) || i + 1 >= str.length - 1) {
                throw new FormulaSyntaxError(
                    'BAD_ESCAPE',
                    `\\${next || ''} isn't a valid escape in quoted text.`
                );
            }
            out += ESCAPES[next];
            i += 1;
        } else {
            out += str[i];
        }
    }
    return out;
}

/**
 * Reads a render formula once, for formulon:
 *  - quoted text becomes a stand-in id holding its value: formulon can't read
 *    escapes like \" inside quotes, and Salesforce can
 *  - TODAY() becomes a stand-in id the engine fills with the server's date (C4)
 *  - the questions read by VALUE() are listed so their answers can be checked
 *    first (§7.4)
 */
function prepare(renderFormula) {
    const tokens = tokenize(renderFormula);
    const out = [];
    const valueIds = new Set();
    const texts = {};
    let usesToday = false;
    for (let k = 0; k < tokens.length; k += 1) {
        const tok = tokens[k];
        if (tok.t === 'str') {
            const id = `${TEXT_ID}${Object.keys(texts).length}`;
            texts[id] = {
                type: 'literal',
                dataType: 'text',
                value: unquote(tok.v),
                options: {}
            };
            out.push(` ${id} `);
            continue;
        }
        if (isId(tok, 'TODAY')) {
            const open = nextSolid(tokens, k + 1);
            const close = nextSolid(tokens, open + 1);
            if (isOp(tokens[open], '(') && isOp(tokens[close], ')')) {
                out.push(TODAY_ID);
                usesToday = true;
                k = close;
                continue;
            }
        }
        if (isId(tok, 'VALUE')) {
            const open = nextSolid(tokens, k + 1);
            if (isOp(tokens[open], '(')) {
                let arg = nextSolid(tokens, open + 1);
                if (
                    isId(tokens[arg], 'TEXT') &&
                    isOp(tokens[nextSolid(tokens, arg + 1)], '(')
                ) {
                    arg = nextSolid(tokens, nextSolid(tokens, arg + 1) + 1);
                }
                if (tokens[arg] && tokens[arg].t === 'id')
                    valueIds.add(tokens[arg].v);
            }
        }
        out.push(tok.t === 'comment' ? ' ' : tok.v);
    }
    return { formula: out.join(''), valueIds, usesToday, texts };
}

const PREPARED = new Map();
function prepared(renderFormula) {
    let p = PREPARED.get(renderFormula);
    if (!p) {
        p = prepare(renderFormula);
        if (PREPARED.size > 500) PREPARED.clear();
        PREPARED.set(renderFormula, p);
    }
    return p;
}

const BAD = Symbol('bad input');
const isBlankRaw = (v) => v === null || v === undefined || v === '';

/** A number answer as a Decimal, or BAD. Same checks as the server's readNumber. */
function readNumber(raw) {
    let d;
    if (typeof raw === 'number') {
        if (!Number.isFinite(raw)) return BAD;
        d = new Decimal(raw);
    } else if (typeof raw === 'string' && NUMBER_TEXT.test(raw)) {
        d = new Decimal(raw);
    } else {
        return BAD;
    }
    return d.abs().lt(NUMBER_LIMIT) ? d : BAD;
}

function readDate(raw) {
    const m = typeof raw === 'string' ? ISO_DATE.exec(raw) : null;
    if (!m || raw < DATE_MIN || raw > DATE_MAX) return BAD;
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return d.toISOString().slice(0, 10) === raw ? d : BAD;
}

/**
 * One answer -> a formulon literal, or BAD (§7.4 input checks). A value
 * shaped `{ error }` (another calculated answer that failed) is BAD too, so the
 * error carries on, as #Error! does in Salesforce.
 */
function toLiteral(kind, raw, zeroBlanks) {
    const dataType = DATA_TYPE_BY_KIND[kind];
    if (!dataType) return BAD;
    if (raw !== null && typeof raw === 'object' && !Array.isArray(raw))
        return BAD;
    let value = null;
    if (NUMBER_KINDS.has(kind)) {
        if (isBlankRaw(raw)) {
            value = zeroBlanks ? 0 : null;
        } else {
            const d = readNumber(raw);
            if (d === BAD) return BAD;
            value = (kind === 'percent' ? d.dividedBy(100) : d).toNumber();
        }
    } else if (kind === 'checkbox') {
        if (raw === true || raw === false) value = raw;
        else if (!isBlankRaw(raw)) return BAD;
    } else if (kind === 'date') {
        if (!isBlankRaw(raw)) {
            value = readDate(raw);
            if (value === BAD) return BAD;
        }
    } else if (kind === 'multipicklist') {
        const list = Array.isArray(raw)
            ? raw
            : isBlankRaw(raw)
              ? []
              : String(raw).split(';');
        if (list.some((v) => typeof v !== 'string')) return BAD;
        const picked = list.filter((v) => v !== '');
        if (picked.join(';').length > TEXT_INPUT_MAX) return BAD;
        value = picked.length ? picked : null;
    } else {
        if (!isBlankRaw(raw) && typeof raw !== 'string') return BAD;
        if (!isBlankRaw(raw) && raw.length > TEXT_INPUT_MAX) return BAD;
        value = isBlankRaw(raw) ? null : raw;
    }
    return { type: 'literal', dataType, value, options: {} };
}

const pad2 = (n) => String(n).padStart(2, '0');

/** Today's date in an IANA time zone ('YYYY-MM-DD'); the browser's own day when none. */
export function todayIn(timeZone, now = new Date()) {
    if (timeZone) {
        try {
            const parts = new Intl.DateTimeFormat('en-CA', {
                timeZone,
                year: 'numeric',
                month: '2-digit',
                day: '2-digit'
            }).formatToParts(now);
            const get = (type) => parts.find((p) => p.type === type).value;
            return `${get('year')}-${get('month')}-${get('day')}`;
        } catch {
            // an unknown zone falls back to the browser's day
        }
    }
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

const error = (reason, message) => ({
    status: 'error',
    value: null,
    raw: null,
    reason,
    message
});
const blank = () => ({ status: 'blank', value: null, raw: null });

/**
 * Works out one calculated answer.
 *
 * @param {string} renderFormula `render.formula` (bare ids, no comments)
 * @param {object} ctx
 *   reads      { id: kind } for every question the formula reads (READ_KINDS)
 *   values     { id: raw answer }; a missing or hidden question is blank (C5)
 *   resultType one of RESULT_TYPES
 *   decimals   0-4 (number, currency, percent)
 *   blanks     'zero' (default) or 'blank' (C9)
 *   today      'YYYY-MM-DD' (wins) or timeZone: the server's zone (C4)
 * @returns {{status: 'value'|'blank'|'error', value: *, raw: *, reason?: string, message?: string}}
 *   value: what is shown and saved (rounded; percent x 100; date 'YYYY-MM-DD')
 *   raw:   what another formula reads (unrounded; percent as its decimal) (C6, C8)
 */
export function evaluate(renderFormula, ctx = {}) {
    const resultType = ctx.resultType;
    const wanted = DATA_TYPE_BY_RESULT[resultType];
    if (!wanted) return error('FAILED', `Unknown result type ${resultType}.`);
    let prep;
    try {
        prep = prepared(renderFormula);
    } catch (e) {
        return error('FAILED', e.message);
    }
    const zeroBlanks = ctx.blanks !== 'blank';
    const reads = ctx.reads || {};
    const values = ctx.values || {};
    const subs = { ...prep.texts };
    for (const [id, kind] of Object.entries(reads)) {
        const literal = toLiteral(kind, values[id], zeroBlanks);
        if (literal === BAD)
            return error(
                'BAD_INPUT',
                `The answer to ${id} can't be used in a formula.`
            );
        subs[id] = literal;
    }
    for (const id of prep.valueIds) {
        const raw = values[id];
        if (
            !isBlankRaw(raw) &&
            (typeof raw !== 'string' || readNumber(raw) === BAD)
        ) {
            return error('VALUE_NOT_NUMBER', 'VALUE needs a number.');
        }
    }
    if (prep.usesToday) {
        const today = ctx.today || todayIn(ctx.timeZone);
        subs[TODAY_ID] = {
            type: 'literal',
            dataType: 'date',
            value: readDate(today),
            options: {}
        };
    }
    let result;
    try {
        result = parse(prep.formula, subs);
    } catch (e) {
        return error('FAILED', e.message);
    }
    if (result.type === 'error') {
        const message = result.message || result.errorType;
        return error(
            /division/i.test(message) ? 'DIVIDE_BY_ZERO' : 'FAILED',
            message
        );
    }
    const isBlank =
        result.dataType === 'null' ||
        result.value === null ||
        result.value === undefined;
    if (wanted === 'checkbox') {
        if (!isBlank && result.dataType !== 'checkbox')
            return error('FAILED', 'The formula must give yes or no.');
        const b = isBlank ? false : result.value === true;
        return { status: 'value', value: b, raw: b };
    }
    if (isBlank) return blank();
    if (result.dataType !== wanted)
        return error(
            'FAILED',
            `The formula gives ${result.dataType}, not ${wanted}.`
        );
    return finish(resultType, result.value, ctx.decimals);
}

function finish(resultType, value, decimals) {
    if (resultType === 'text') {
        const text = String(value).slice(0, TEXT_RESULT_MAX);
        return text === ''
            ? blank()
            : { status: 'value', value: text, raw: text };
    }
    if (resultType === 'date') {
        const iso = Number.isNaN(value.getTime())
            ? ''
            : value.toISOString().slice(0, 10);
        if (!ISO_DATE.test(iso) || iso < DATE_MIN || iso > DATE_MAX) {
            return error('OUT_OF_RANGE', 'The date is outside 1700 to 4000.');
        }
        return { status: 'value', value: iso, raw: iso };
    }
    if (typeof value !== 'number' || !Number.isFinite(value))
        return error('OUT_OF_RANGE', 'The number is too big.');
    const places = Math.min(
        4,
        Math.max(0, Number.isInteger(decimals) ? decimals : 2)
    );
    const shown = (
        resultType === 'percent'
            ? new Decimal(value).times(100)
            : new Decimal(value)
    ).toDecimalPlaces(places, Decimal.ROUND_HALF_UP);
    if (shown.abs().gte(NUMBER_LIMIT))
        return error('OUT_OF_RANGE', 'The number is too big.');
    return { status: 'value', value: shown.toNumber() + 0, raw: value };
}

/**
 * A worked-out answer as people read it (§9.1, §13): `decimals` places in the
 * reader's locale, currency in the form's currency (C7), percent with a %
 * sign, dates in the medium style. '' for a blank, '#Error!' for an error (as
 * Salesforce shows one), '' for a checkbox, which callers draw as a box.
 */
export function formatResult(
    result,
    { resultType, decimals, currencyCode, locale } = {}
) {
    if (!result || result.status === 'blank') return '';
    if (result.status === 'error') return '#Error!';
    const v = result.value;
    const places = Math.min(
        4,
        Math.max(0, Number.isInteger(decimals) ? decimals : 2)
    );
    const digits = {
        minimumFractionDigits: places,
        maximumFractionDigits: places
    };
    try {
        switch (resultType) {
            case 'number':
                return new Intl.NumberFormat(locale, digits).format(v);
            case 'currency':
                return new Intl.NumberFormat(locale, {
                    style: 'currency',
                    currency: currencyCode || 'USD',
                    ...digits
                }).format(v);
            case 'percent':
                return `${new Intl.NumberFormat(locale, digits).format(v)}%`;
            case 'date': {
                const [y, m, d] = String(v).split('-').map(Number);
                return new Intl.DateTimeFormat(locale, {
                    dateStyle: 'medium',
                    timeZone: 'UTC'
                }).format(new Date(Date.UTC(y, m - 1, d)));
            }
            case 'checkbox':
                return '';
            default:
                return String(v);
        }
    } catch {
        return String(v);
    }
}
