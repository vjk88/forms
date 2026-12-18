// #78 calculated answers: the Studio's side of formulas.
//  - names: every question a formula can read has a name ("Name in formulas")
//  - the stored formula keeps question ids ({!el_x}); the Studio shows names (C2)
//  - the function list and operators the editor offers (spec §7.2, §11)
// Pure functions only, so they are tested in jest and shared by every Studio
// surface that shows or edits a formula.
import { tokenize } from 'c/finalFormulaEngine';

export const CATEGORIES = [
    { value: 'all', label: 'All function categories' },
    { value: 'logical', label: 'Logical' },
    { value: 'math', label: 'Math' },
    { value: 'text', label: 'Text' },
    { value: 'date', label: 'Date' }
];

// Spec §7.2: the only functions a form formula may use. Same list as
// FinalFormulaService.ALLOWED_FUNCTIONS.
export const FUNCTIONS = [
    [
        'AND',
        'logical',
        'AND(logical1, logical2, ...)',
        'True when every value is true.'
    ],
    [
        'OR',
        'logical',
        'OR(logical1, logical2, ...)',
        'True when any value is true.'
    ],
    [
        'NOT',
        'logical',
        'NOT(logical)',
        'Turns true into false, and false into true.'
    ],
    [
        'IF',
        'logical',
        'IF(logical_test, value_if_true, value_if_false)',
        'One value when the test is true, another when it is false.'
    ],
    [
        'CASE',
        'logical',
        'CASE(expression, value1, result1, value2, result2, ..., else_result)',
        'Compares a value with each listed value and gives the matching result, or the last one.'
    ],
    [
        'ISBLANK',
        'logical',
        'ISBLANK(expression)',
        'True when the value is blank. For a single choice, use ISBLANK(TEXT(choice)).'
    ],
    [
        'ISNULL',
        'logical',
        'ISNULL(expression)',
        'Like ISBLANK, kept for older formulas.'
    ],
    [
        'BLANKVALUE',
        'logical',
        'BLANKVALUE(expression, substitute)',
        'The value, or the substitute when it is blank.'
    ],
    [
        'NULLVALUE',
        'logical',
        'NULLVALUE(expression, substitute)',
        'Like BLANKVALUE, kept for older formulas.'
    ],
    [
        'ISNUMBER',
        'logical',
        'ISNUMBER(text)',
        'True when the text is a number.'
    ],
    [
        'ISPICKVAL',
        'logical',
        'ISPICKVAL(choice, "value")',
        'True when a single choice has this value. Type the value in.'
    ],
    [
        'INCLUDES',
        'logical',
        'INCLUDES(multi_select, "value")',
        'True when a multi-select includes this value. Type the value in.'
    ],
    ['ABS', 'math', 'ABS(number)', 'The number without its sign.'],
    [
        'CEILING',
        'math',
        'CEILING(number)',
        'Rounds away from zero to a whole number: 2.1 gives 3, -2.1 gives -3.'
    ],
    [
        'FLOOR',
        'math',
        'FLOOR(number)',
        'Rounds toward zero to a whole number: 2.9 gives 2, -2.9 gives -2.'
    ],
    [
        'MCEILING',
        'math',
        'MCEILING(number)',
        'Rounds up to a whole number: -2.5 gives -2.'
    ],
    [
        'MFLOOR',
        'math',
        'MFLOOR(number)',
        'Rounds down to a whole number: -2.5 gives -3.'
    ],
    ['MAX', 'math', 'MAX(number, number, ...)', 'The largest number.'],
    ['MIN', 'math', 'MIN(number, number, ...)', 'The smallest number.'],
    ['MOD', 'math', 'MOD(number, divisor)', 'The remainder after dividing.'],
    [
        'ROUND',
        'math',
        'ROUND(number, num_digits)',
        'Rounds to this many decimal places, halves away from zero.'
    ],
    [
        'BEGINS',
        'text',
        'BEGINS(text, compare_text)',
        'True when the text starts with these characters.'
    ],
    [
        'CONTAINS',
        'text',
        'CONTAINS(text, compare_text)',
        'True when the text contains these characters.'
    ],
    [
        'FIND',
        'text',
        'FIND(search_text, text, start_num)',
        "Where the search text first appears, counting from 1; 0 when it isn't there. start_num is optional."
    ],
    [
        'LEFT',
        'text',
        'LEFT(text, num_chars)',
        'The first characters of the text.'
    ],
    [
        'RIGHT',
        'text',
        'RIGHT(text, num_chars)',
        'The last characters of the text.'
    ],
    [
        'MID',
        'text',
        'MID(text, start_num, num_chars)',
        'Characters from the middle of the text, starting at start_num.'
    ],
    ['LEN', 'text', 'LEN(text)', 'How many characters the text has.'],
    ['LOWER', 'text', 'LOWER(text)', 'The text in lower case.'],
    ['UPPER', 'text', 'UPPER(text)', 'The text in upper case.'],
    [
        'TRIM',
        'text',
        'TRIM(text)',
        'The text without spaces at the start and end.'
    ],
    [
        'LPAD',
        'text',
        'LPAD(text, padded_length, pad_string)',
        'Adds characters to the start until the text is this long.'
    ],
    [
        'RPAD',
        'text',
        'RPAD(text, padded_length, pad_string)',
        'Adds characters to the end until the text is this long.'
    ],
    [
        'SUBSTITUTE',
        'text',
        'SUBSTITUTE(text, old_text, new_text)',
        'Replaces every old_text with new_text.'
    ],
    [
        'TEXT',
        'text',
        'TEXT(value)',
        'Turns a number, date or single choice into text.'
    ],
    [
        'REGEX',
        'text',
        'REGEX(text, "pattern")',
        'True when the whole text matches the pattern. Type the pattern in.'
    ],
    [
        'VALUE',
        'text',
        'VALUE(text)',
        'Turns one text question (or TEXT of one choice) into a number.'
    ],
    ['TODAY', 'date', 'TODAY()', "Today's date."],
    [
        'DATE',
        'date',
        'DATE(year, month, day)',
        'A date from three typed-in numbers.'
    ],
    [
        'DATEVALUE',
        'date',
        'DATEVALUE("yyyy-mm-dd")',
        'A date from text written as year-month-day.'
    ],
    ['DAY', 'date', 'DAY(date)', 'The day of the month, 1 to 31.'],
    ['MONTH', 'date', 'MONTH(date)', 'The month, 1 to 12.'],
    ['YEAR', 'date', 'YEAR(date)', 'The year, four digits.'],
    [
        'WEEKDAY',
        'date',
        'WEEKDAY(date)',
        'The day of the week: 1 for Sunday to 7 for Saturday.'
    ],
    [
        'ADDMONTHS',
        'date',
        'ADDMONTHS(date, num)',
        'The date this many months later.'
    ]
].map(([name, category, syntax, description]) => ({
    name,
    category,
    syntax,
    description,
    // What Insert puts in the formula: the name and its brackets
    insert: name === 'TODAY' ? 'TODAY()' : `${name}()`
}));

export const OPERATORS = [
    ['+', 'Add'],
    ['-', 'Subtract'],
    ['*', 'Multiply'],
    ['/', 'Divide'],
    ['&', 'Join text'],
    ['()', 'Brackets'],
    ['=', 'Equals'],
    ['<>', 'Not equal'],
    ['<', 'Less than'],
    ['<=', 'Less than or equal'],
    ['>', 'Greater than'],
    ['>=', 'Greater than or equal'],
    ['&&', 'And'],
    ['||', 'Or']
].map(([value, label]) => ({ value, label: `${value}  ${label}` }));

const OTHER_FUNCTION_NAMES = [
    // §7.3: refused, so they are still function names and can't be names
    'SQRT',
    'LN',
    'LOG',
    'EXP',
    'NOW',
    'DATETIMEVALUE',
    'TIMEVALUE',
    'TIMENOW',
    'HOUR',
    'MINUTE',
    'SECOND',
    'MILLISECOND',
    'HYPERLINK',
    'IMAGE',
    'BR',
    'CURRENCYRATE',
    'GEOLOCATION',
    'DISTANCE',
    'GETSESSIONID',
    'CASESAFEID'
];
const RESERVED = new Set([
    ...FUNCTIONS.map((f) => f.name),
    ...OTHER_FUNCTION_NAMES,
    'TRUE',
    'FALSE',
    'NULL'
]);

export const NAME_MAX = 40;
const NAME_SHAPE = /^[A-Za-z][A-Za-z0-9_]*$/;

/**
 * What is wrong with a formula name, in plain words, or null when it's fine
 * (spec §6). `takenLower`: the other names in the form, lower case.
 */
export function nameProblem(name, takenLower = new Set()) {
    const n = name == null ? '' : String(name);
    if (!n) return 'Enter a name.';
    if (n.length > NAME_MAX) return `Use ${NAME_MAX} characters or fewer.`;
    if (!NAME_SHAPE.test(n))
        return 'Use letters, numbers and underscores, starting with a letter.';
    if (n.includes('__')) return "Don't use two underscores in a row.";
    if (n.endsWith('_')) return "Don't end the name with an underscore.";
    if (RESERVED.has(n.toUpperCase()))
        return `${n} is a function name. Choose another name.`;
    if (takenLower.has(n.toLowerCase()))
        return 'Another question already has this name.';
    return null;
}

/**
 * A name made from a label: "Ticket type" -> "Ticket_Type". Made unique by
 * adding _2, _3 ... (spec §6).
 */
export function makeName(label, takenLower = new Set()) {
    const words = String(label == null ? '' : label)
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .split(/[^A-Za-z0-9]+/)
        .filter(Boolean)
        .map((w) => w[0].toUpperCase() + w.slice(1));
    let base = words.join('_');
    if (!base) base = 'Question';
    if (!/^[A-Za-z]/.test(base)) base = `Q_${base}`;
    base = base.slice(0, NAME_MAX).replace(/_+$/, '');
    if (RESERVED.has(base.toUpperCase()))
        base = `${base}_Answer`.slice(0, NAME_MAX);
    if (!takenLower.has(base.toLowerCase())) return base;
    for (let k = 2; ; k += 1) {
        const tail = `_${k}`;
        const candidate =
            base.slice(0, NAME_MAX - tail.length).replace(/_+$/, '') + tail;
        if (!takenLower.has(candidate.toLowerCase())) return candidate;
    }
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

/** The browser engine names operators as functions; Salesforce says the operator. */
const OPERATOR_WORDS = {
    ADD: '+',
    SUBTRACT: '-',
    MULTIPLY: '*',
    DIVIDE: '/',
    EXPONENTIATE: '^',
    EQUAL: '=',
    UNEQUAL: '<>',
    LESSTHAN: '<',
    LESSTHANOREQUAL: '<=',
    GREATERTHAN: '>',
    GREATERTHANOREQUAL: '>='
};

/**
 * An engine message in the author's words: question ids become their names,
 * and "function 'ADD()'" becomes "operator '+'" (the author typed +, not
 * ADD). `&` joins text and is ADD to the engine too, so a formula with & and
 * no + names the &.
 */
export function plainMessage(message, nameById = {}, formula = '') {
    let out = String(message || '').replace(
        /function '([A-Z]+)\(\)'/g,
        (whole, fn) => {
            let op = OPERATOR_WORDS[fn];
            if (!op) return whole;
            if (fn === 'ADD' && formula.includes('&') && !formula.includes('+'))
                op = '&';
            return `operator '${op}'`;
        }
    );
    for (const [id, name] of Object.entries(nameById)) {
        out = out.split(id).join(name);
    }
    return out;
}

/**
 * Stored formula -> what the Studio shows: `{!el_x}` becomes the question's
 * name. A reference to a question that no longer exists stays as `{!el_x}`, so
 * Check syntax can name it. Text that doesn't tokenize is shown as stored.
 */
export function toDisplay(stored, nameById = {}) {
    let tokens;
    try {
        tokens = tokenize(stored);
    } catch {
        return stored == null ? '' : String(stored);
    }
    return tokens
        .map((tok) => {
            return tok.t === 'ref' && nameById[tok.id]
                ? nameById[tok.id]
                : tok.v;
        })
        .join('');
}

/**
 * What the Studio shows -> stored formula: a name that belongs to a question
 * becomes `{!el_x}`. Quoted text, comments and function names are left alone.
 * Names match ignoring upper/lower case, as Salesforce field names do.
 * Throws FormulaSyntaxError when the text can't be read (an unclosed quote).
 */
export function toStored(display, idByNameLower = {}) {
    const tokens = tokenize(display);
    return tokens
        .map((tok, k) => {
            if (tok.t !== 'id') return tok.v;
            const next = tokens[nextSolid(tokens, k + 1)];
            if (next && next.t === 'op' && next.v === '(') return tok.v;
            const id = idByNameLower[tok.v.toLowerCase()];
            return id ? `{!${id}}` : tok.v;
        })
        .join('');
}

/** Question ids a stored formula reads, or [] when it can't be read. */
export function idsRead(stored) {
    try {
        return [
            ...new Set(
                tokenize(stored)
                    .filter((t) => t.t === 'ref')
                    .map((t) => t.id)
            )
        ];
    } catch {
        return [];
    }
}

// ------------------------------------------------------------------ kinds

export const FORMULA_TYPE = 'formula';
const NUMBER_TYPES = new Set([
    'nps',
    'rating',
    'scale',
    'emojiScale',
    'likert',
    'slider'
]);
const NUMBER_RESULTS = new Set(['number', 'currency', 'percent']);

/**
 * What a formula reads this element as, or null when it can't (C14). The
 * twin of Apex FinalFormulaSpec.kindOf, which Publish uses: keep them equal.
 */
export function kindOf(el) {
    if (!el) return null;
    const config = el.config || {};
    if (el.type === FORMULA_TYPE) {
        // another formula's unrounded result (C6, C8)
        if (NUMBER_RESULTS.has(config.resultType)) return 'number';
        return ['text', 'checkbox', 'date'].includes(config.resultType)
            ? config.resultType
            : null;
    }
    if (NUMBER_TYPES.has(el.type)) return 'number';
    if (el.type === 'yesNo' || el.type === 'consent') return 'checkbox';
    if (el.type === 'imageChoice') {
        return config.multiple === true ? 'multipicklist' : 'picklist';
    }
    if (el.type === 'lookup') return 'text';
    if (el.type !== 'field') return null;
    const input = String(config.inputType || 'text').toLowerCase();
    if (['address', 'datetime', 'datetime-local', 'time'].includes(input)) {
        return null;
    }
    if (input === 'date') return 'date';
    if (input === 'number' || input === 'slider') return 'number';
    if (input === 'currency' || input === 'percent') return input;
    if (input === 'checkbox') return 'checkbox';
    if (input === 'picklist' || input === 'multipicklist') {
        const multi =
            input === 'multipicklist' ||
            config.renderAs === 'Checkbox_Group' ||
            config.renderAs === 'Custom_MultiSelect';
        return multi ? 'multipicklist' : 'picklist';
    }
    return 'text';
}

/**
 * Every element a formula may read, outside repeating groups (C12), in form
 * order: [{ id, label, name, kind }].
 */
export function readableQuestions(spec) {
    const out = [];
    for (const page of (spec && spec.pages) || []) {
        for (const section of page.sections || []) {
            if (section.repeat) continue;
            for (const el of section.elements || []) {
                const kind = el && el.id ? kindOf(el) : null;
                if (kind) {
                    out.push({
                        id: el.id,
                        label: el.label || el.formulaName || el.id,
                        name: nameOf(el),
                        kind
                    });
                }
            }
        }
    }
    return out;
}

/**
 * The name a formula reads a question by (§6): its formulaName, or on Forms,
 * a field question's field API name (`Amount`, `Ticket_Type__c`).
 */
export function nameOf(el) {
    if (!el) return null;
    if (el.formulaName) return el.formulaName;
    return el.type === 'field' && el.binding && el.binding.field
        ? el.binding.field
        : null;
}

/** Lower-cased formula names in use, leaving one element out. */
export function takenNames(spec, exceptId) {
    const out = new Set();
    for (const page of (spec && spec.pages) || []) {
        for (const section of page.sections || []) {
            for (const el of section.elements || []) {
                const name = el && el.id !== exceptId ? nameOf(el) : null;
                if (name) out.add(String(name).toLowerCase());
            }
        }
    }
    return out;
}

/**
 * Names in the formula that aren't a question this formula can read, in the
 * order written (a function's name, TRUE, FALSE and NULL aren't names).
 */
export function unknownNames(display, idByNameLower = {}) {
    let tokens;
    try {
        tokens = tokenize(display);
    } catch {
        return [];
    }
    const out = [];
    tokens.forEach((tok, k) => {
        if (tok.t !== 'id') return;
        const next = tokens[nextSolid(tokens, k + 1)];
        if (next && next.t === 'op' && next.v === '(') return;
        const lower = tok.v.toLowerCase();
        if (lower === 'true' || lower === 'false' || lower === 'null') return;
        if (!idByNameLower[lower] && !out.includes(tok.v)) out.push(tok.v);
    });
    return out;
}
