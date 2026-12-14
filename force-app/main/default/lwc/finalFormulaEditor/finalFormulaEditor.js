import { LightningElement, api } from 'lwc';
import LOCALE from '@salesforce/i18n/locale';
import CURRENCY from '@salesforce/i18n/currency';
import TIME_ZONE from '@salesforce/i18n/timeZone';
import checkFormula from '@salesforce/apex/FinalFormulaController.checkFormula';
import {
    compileForBrowser,
    evaluate,
    formatResult
} from 'c/finalFormulaEngine';
import {
    CATEGORIES,
    FUNCTIONS,
    OPERATORS,
    idsRead,
    readableQuestions,
    toDisplay,
    toStored
} from 'c/finalFormulaAuthoring';

/**
 * finalFormulaEditor: the body of the "Edit formula" dialog (#78,
 * CALCULATED_ANSWERS_SPEC §11, mocks/formula-editor-mock.html). The Studio
 * hosts it in finalStudioDialog and applies the formula on Apply.
 *
 * The author writes names (Ticket_Type); the spec stores ids ({!el_x}).
 * Check syntax runs in the spec's order: Apex's own checks first (refused
 * functions, DATE/VALUE/REGEX limits), then formulon in the browser (names,
 * types, choices), then Salesforce's build() and the loop check. Try it works
 * the formula out in the browser with test values that start from the
 * preview's answers. fe- classes (LEX leak rule).
 */

export const KIND_WORDS = {
    number: 'Number',
    currency: 'Currency',
    percent: 'Percent',
    text: 'Text',
    picklist: 'Choice',
    multipicklist: 'Choices',
    checkbox: 'Yes or no',
    date: 'Date'
};

export const RESULT_WORDS = {
    number: 'Number',
    currency: 'Currency',
    percent: 'Percent',
    text: 'Text',
    checkbox: 'Checkbox',
    date: 'Date'
};

const NUMERIC_RESULTS = new Set(['number', 'currency', 'percent']);
const SALESFORCE_SAYS = 'Salesforce says: ';

/** Spaces round an operator, as Salesforce's own Insert Operator does. */
function operatorSnippet(value) {
    return value === '()'
        ? { text: '()', back: 1 }
        : { text: ` ${value} `, back: 0 };
}

export default class FinalFormulaEditor extends LightningElement {
    /** The calculated answer being edited (the draft's element). */
    @api element;
    /** The whole draft spec: names, kinds and choices of what it can read. */
    @api spec;
    @api formId;
    /** The Studio preview's answers, { elementId: raw answer }. */
    @api previewAnswers;
    /** The Studio preview's worked-out calculated answers, { id: result }. */
    @api previewCalculated;

    text = '';
    category = 'all';
    selectedFunction = 'IF';
    /** idle | checking | ok | bad */
    checkState = 'idle';
    checkMessage = 'Not checked yet.';
    /** Try it values the author changed, { elementId: raw }. */
    tests = {};
    _checkSeq = 0;
    _filled = false;

    connectedCallback() {
        const stored = this.element?.config?.formula || '';
        this.text = toDisplay(stored, this.nameById);
    }

    /** A textarea ignores a value attribute: the text goes in once, by hand
     *  (typing and the Insert menus keep it in step from then on). */
    renderedCallback() {
        if (this._filled || !this.refs.formula) return;
        this._filled = true;
        this.refs.formula.value = this.text;
    }

    // ------------------------------------------------------------ the form

    get config() {
        return this.element?.config || {};
    }

    /** Everything this formula may read, itself included (a loop is named). */
    get readable() {
        return readableQuestions(this.spec);
    }

    get nameById() {
        const out = {};
        for (const q of this.readable) if (q.name) out[q.id] = q.name;
        return out;
    }

    get idByNameLower() {
        const out = {};
        for (const q of this.readable) {
            if (q.name) out[q.name.toLowerCase()] = q.id;
        }
        return out;
    }

    get questionById() {
        const out = {};
        for (const q of this.readable) out[q.id] = q;
        return out;
    }

    /** Elements as the spec has them (for choice options in Try it). */
    get elementById() {
        const out = {};
        for (const page of this.spec?.pages || []) {
            for (const section of page.sections || []) {
                for (const el of section.elements || []) {
                    if (el?.id) out[el.id] = el;
                }
            }
        }
        return out;
    }

    // ------------------------------------------------------- insert menus

    get questionItems() {
        return this.readable
            .filter((q) => q.id !== this.element?.id)
            .map((q) => ({
                key: q.id,
                value: q.name || `{!${q.id}}`,
                label: `${q.label} · ${KIND_WORDS[q.kind] || q.kind}`
            }));
    }

    get noQuestions() {
        return this.questionItems.length === 0;
    }

    get operatorItems() {
        return OPERATORS;
    }

    handleInsertQuestion(event) {
        this._insert(event.detail.value, 0);
    }

    handleInsertOperator(event) {
        const { text, back } = operatorSnippet(event.detail.value);
        this._insert(text, back);
    }

    _insert(snippet, back) {
        const box = this.refs.formula;
        const start = box ? box.selectionStart : this.text.length;
        const end = box ? box.selectionEnd : this.text.length;
        this.text = this.text.slice(0, start) + snippet + this.text.slice(end);
        if (box) {
            box.value = this.text;
            const caret = start + snippet.length - back;
            box.focus();
            box.setSelectionRange(caret, caret);
        }
        this._changed();
    }

    handleInput(event) {
        this.text = event.target.value;
        this._changed();
    }

    _changed() {
        this._checkSeq += 1; // an answer still on its way is for old text
        this.checkState = 'idle';
        this.checkMessage = 'Not checked yet.';
        this.dispatchEvent(
            new CustomEvent('formulachange', { detail: { value: this.text } })
        );
    }

    // ------------------------------------------------------- function list

    get categoryOptions() {
        return CATEGORIES;
    }

    get functionRows() {
        return FUNCTIONS.filter(
            (f) => this.category === 'all' || f.category === this.category
        ).map((f) => {
            const selected = f.name === this.selectedFunction;
            return {
                name: f.name,
                selected: String(selected),
                tabindex: selected ? '0' : '-1',
                cls: selected ? 'fe-fn fe-fn--selected' : 'fe-fn'
            };
        });
    }

    get selectedDoc() {
        return FUNCTIONS.find((f) => f.name === this.selectedFunction);
    }

    handleCategory(event) {
        this.category = event.detail.value;
        const rows = this.functionRows;
        if (
            !rows.some((r) => r.name === this.selectedFunction) &&
            rows.length
        ) {
            this.selectedFunction = rows[0].name;
        }
    }

    handleFunctionClick(event) {
        this.selectedFunction = event.currentTarget.dataset.name;
    }

    handleFunctionDoubleClick(event) {
        this.selectedFunction = event.currentTarget.dataset.name;
        this.handleInsertFunction();
    }

    /** Up and Down move through the list; Enter inserts (listbox keys). */
    handleFunctionKeydown(event) {
        const rows = this.functionRows;
        const at = rows.findIndex((r) => r.name === this.selectedFunction);
        let next = at;
        if (event.key === 'ArrowDown') next = Math.min(rows.length - 1, at + 1);
        else if (event.key === 'ArrowUp') next = Math.max(0, at - 1);
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = rows.length - 1;
        else if (event.key === 'Enter') {
            event.preventDefault();
            this.handleInsertFunction();
            return;
        } else return;
        event.preventDefault();
        this.selectedFunction = rows[next].name;
        Promise.resolve().then(() => {
            this.template.querySelector('.fe-fn--selected')?.focus();
        });
    }

    handleInsertFunction() {
        const fn = this.selectedDoc;
        if (fn)
            this._insert(
                fn.insert,
                fn.insert.endsWith('()') && fn.name !== 'TODAY' ? 1 : 0
            );
    }

    // -------------------------------------------------------- check syntax

    /** The formula as stored, or null with why when it can't be read. */
    _stored() {
        try {
            return { value: toStored(this.text, this.idByNameLower) };
        } catch (e) {
            return { problem: e.message };
        }
    }

    /** Ids in a message become names (the engine speaks in ids). */
    _named(message) {
        let out = String(message || '');
        for (const [id, name] of Object.entries(this.nameById)) {
            out = out.split(id).join(name);
        }
        return out;
    }

    get checkClass() {
        return `fe-check fe-check--${this.checkState}`;
    }

    get checking() {
        return this.checkState === 'checking';
    }

    get checkText() {
        return this.checkState === 'ok'
            ? '✓ No syntax errors'
            : this.checkMessage;
    }

    _bad(message) {
        this.checkState = 'bad';
        this.checkMessage = message;
    }

    async handleCheck() {
        const stored = this._stored();
        if (stored.problem) {
            this._bad(stored.problem);
            return;
        }
        if (!stored.value.trim()) {
            this._bad('Write a formula first.');
            return;
        }
        const seq = ++this._checkSeq;
        this.checkState = 'checking';
        this.checkMessage = 'Checking with Salesforce…';
        // formulon, in the browser, with every answer blank
        const local = this._work(stored.value, {});
        let problem = null;
        let failed = null;
        try {
            problem = await checkFormula({
                formId: this.formId,
                specJson: JSON.stringify(this._candidate(stored.value)),
                elementId: this.element.id
            });
        } catch (e) {
            failed =
                e?.body?.message ||
                'Salesforce couldn’t check the formula. Try again.';
        }
        if (seq !== this._checkSeq) return; // the text changed meanwhile
        const serverText = problem ? problem.text : null;
        const late =
            serverText &&
            (serverText.startsWith(SALESFORCE_SAYS) || problem.code === 'LOOP');
        if (failed) this._bad(failed);
        else if (serverText && !late)
            this._bad(serverText); // §7.3, §7.4 first
        else if (local.status === 'error' && local.reason === 'FAILED')
            this._bad(this._named(local.message));
        else if (serverText) this._bad(serverText);
        else {
            this.checkState = 'ok';
            this.checkMessage = '';
        }
    }

    /** The draft with this formula in it, as Apex checks it. */
    _candidate(stored) {
        const copy = JSON.parse(JSON.stringify(this.spec));
        for (const page of copy.pages || []) {
            for (const section of page.sections || []) {
                for (const el of section.elements || []) {
                    if (el?.id === this.element.id) {
                        el.config = { ...(el.config || {}), formula: stored };
                    }
                }
            }
        }
        return copy;
    }

    /**
     * For the host's Apply: the formula as stored, or why it can't be. A
     * formula Check syntax hasn't passed may still be applied; Publish
     * refuses it until it's fixed.
     */
    @api
    storedFormula() {
        const stored = this._stored();
        if (stored.problem) {
            this._bad(stored.problem);
            return { ok: false, message: stored.problem };
        }
        return { ok: true, value: stored.value };
    }

    // ------------------------------------------------------------- try it

    _work(stored, values) {
        const reads = {};
        for (const id of idsRead(stored)) {
            const q = this.questionById[id];
            if (q) reads[id] = q.kind;
        }
        return evaluate(compileForBrowser(stored), {
            reads,
            values,
            resultType: this.config.resultType,
            decimals: this.config.decimals,
            blanks: this.config.blanks,
            timeZone: TIME_ZONE
        });
    }

    _testValue(id) {
        if (Object.prototype.hasOwnProperty.call(this.tests, id)) {
            return this.tests[id];
        }
        const answers = this.previewAnswers || {};
        if (Object.prototype.hasOwnProperty.call(answers, id)) {
            return answers[id];
        }
        // another calculated answer: its unrounded result (C6)
        const result = (this.previewCalculated || {})[id];
        return result && result.status === 'value' ? result.raw : undefined;
    }

    get tryRows() {
        const stored = this._stored();
        if (stored.problem) return [];
        const elements = this.elementById;
        return idsRead(stored.value)
            .filter((id) => this.questionById[id] && id !== this.element?.id)
            .map((id) => {
                const q = this.questionById[id];
                const value = this._testValue(id);
                const el = elements[id] || {};
                const options = (el.config?.options || []).map((o) => ({
                    label: o.label || o.value,
                    value: o.value
                }));
                const numeric = ['number', 'currency', 'percent'].includes(
                    q.kind
                );
                return {
                    id,
                    label: `${q.label} (${KIND_WORDS[q.kind]})`,
                    isNumber: numeric,
                    isDate: q.kind === 'date',
                    isCheckbox: q.kind === 'checkbox',
                    isChoice: q.kind === 'picklist' && options.length > 0,
                    isChoices: q.kind === 'multipicklist' && options.length > 0,
                    isText:
                        q.kind === 'text' ||
                        ((q.kind === 'picklist' ||
                            q.kind === 'multipicklist') &&
                            !options.length),
                    options: [{ label: '(blank)', value: '' }, ...options],
                    choices: options,
                    value: value === undefined || value === null ? '' : value,
                    checked: value === true,
                    list: Array.isArray(value) ? value : []
                };
            });
    }

    get hasTryRows() {
        return this.tryRows.length > 0;
    }

    handleTest(event) {
        const { id, kind } = event.target.dataset;
        let value = event.detail?.value ?? event.target.value;
        if (kind === 'checkbox') value = event.target.checked;
        if (kind === 'choice' && value === '') value = null;
        this.tests = { ...this.tests, [id]: value };
    }

    get tryTypeText() {
        const type = RESULT_WORDS[this.config.resultType] || 'Number';
        if (!NUMERIC_RESULTS.has(this.config.resultType))
            return `${type} result`;
        const places = Number.isInteger(this.config.decimals)
            ? this.config.decimals
            : 2;
        return `${type} result, ${places} decimal place${places === 1 ? '' : 's'}`;
    }

    get tryOutcome() {
        const stored = this._stored();
        if (stored.problem || !stored.value.trim()) {
            return { text: '—', note: '' };
        }
        const values = {};
        for (const row of this.tryRows)
            values[row.id] = this._testValue(row.id);
        const result = this._work(stored.value, values);
        if (result.status === 'error') {
            return {
                text: '#Error!',
                note: this._named(result.message),
                error: true
            };
        }
        if (result.status === 'blank') return { text: 'Blank', note: '' };
        if (this.config.resultType === 'checkbox') {
            return { text: result.value ? 'Checked' : 'Not checked', note: '' };
        }
        return {
            text: formatResult(result, {
                resultType: this.config.resultType,
                decimals: this.config.decimals,
                currencyCode: CURRENCY,
                locale: LOCALE
            }),
            note: ''
        };
    }

    get tryValueClass() {
        return this.tryOutcome.error ? 'fe-value fe-value--error' : 'fe-value';
    }
}
