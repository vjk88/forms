/**
 * Calculated answers at run time (#78, CALCULATED_ANSWERS_SPEC §9): shared by
 * the viewer and the Studio's Try it.
 *
 * Pure: no LWC, no DOM, no Apex. The viewer builds one plan when a form
 * loads, then calls calculate() with the answers and the questions a rule
 * hides right now. The results live in their own map, never in the answers
 * (§9.1), so Autofill, link prefill and the Forms payload never see them.
 *
 * - The plan puts every calculated answer after everything it reads. Publish
 *   refuses loops (§11); a draft in the Studio may still hold one, and the
 *   answers in it are errors until it's broken.
 * - A question hidden by a rule reads as blank (C5). Another calculated
 *   answer reads as its unrounded result (C6), and one in error makes the
 *   reader an error too, as #Error! carries on in Salesforce.
 * - A helper (Show on the form off) is never on the page and never hidden
 *   (§9.3): the viewer strips it from the pages it draws.
 */
import { compileForBrowser, evaluate } from 'c/finalFormulaEngine';
import { FORMULA_TYPE, idsRead, kindOf } from 'c/finalFormulaAuthoring';

const NUMERIC = new Set(['number', 'currency', 'percent']);

/** What a show/hide rule sees a calculated answer as (§9.2). */
export function ruleTypeOf(resultType) {
    if (NUMERIC.has(resultType)) return 'number';
    if (resultType === 'date' || resultType === 'checkbox') return resultType;
    return 'text';
}

export function isFormula(el) {
    return Boolean(el) && el.type === FORMULA_TYPE;
}

export function isHelper(el) {
    return isFormula(el) && (el.config || {}).showOnForm === false;
}

const loopError = () => ({
    status: 'error',
    value: null,
    raw: null,
    reason: 'LOOP',
    message: 'These calculated answers depend on each other in a loop.'
});

const goneError = () => ({
    status: 'error',
    value: null,
    raw: null,
    reason: 'FAILED',
    message: 'It reads a question that isn’t on the form.'
});

/**
 * One walk of the whole spec (never the one-per-screen split).
 * @returns {{ formulas: Map<string, object>, order: string[], helperIds: Set<string> }}
 */
export function formulaPlan(spec) {
    const kinds = {};
    const formulas = new Map();
    const helperIds = new Set();
    for (const page of (spec && spec.pages) || []) {
        for (const section of page.sections || []) {
            for (const el of section.elements || []) {
                if (!el || !el.id) continue;
                // a question in a repeating group has one answer per entry,
                // so no formula can read it (§4)
                if (!section.repeat) {
                    const kind = kindOf(el);
                    if (kind) kinds[el.id] = kind;
                }
                if (isFormula(el)) {
                    formulas.set(el.id, el);
                    if (isHelper(el)) helperIds.add(el.id);
                }
            }
        }
    }
    const infos = new Map();
    for (const [id, el] of formulas) {
        const config = el.config || {};
        const stored = String(config.formula || '');
        const reads = {};
        let gone = false;
        for (const read of idsRead(stored)) {
            if (kinds[read]) reads[read] = kinds[read];
            else gone = true;
        }
        infos.set(id, {
            id,
            empty: !stored.trim(),
            gone,
            formula: compileForBrowser(stored),
            reads,
            resultType: config.resultType || 'number',
            decimals: config.decimals,
            blanks: config.blanks,
            currencyCode: (el.render && el.render.currencyCode) || null
        });
    }
    // depth-first: what a formula reads comes first; a formula met again
    // while still open is in a loop
    const order = [];
    const state = new Map(); // 1 = open, 2 = done
    const looped = new Set();
    const visit = (id, path) => {
        if (state.get(id) === 2) return;
        if (state.get(id) === 1) {
            for (const member of path.slice(path.indexOf(id))) {
                looped.add(member);
            }
            return;
        }
        state.set(id, 1);
        path.push(id);
        for (const read of Object.keys(infos.get(id).reads)) {
            if (infos.has(read)) visit(read, path);
        }
        path.pop();
        state.set(id, 2);
        order.push(id);
    };
    for (const id of infos.keys()) visit(id, []);
    for (const id of looped) infos.get(id).looped = true;
    return { formulas: infos, order, helperIds };
}

/** What another formula reads from a worked-out result. */
function asInput(result) {
    if (!result || result.status === 'blank') return null;
    if (result.status === 'error') return { error: true };
    return result.raw;
}

/**
 * Works out every calculated answer in plan order.
 * @param {object} plan formulaPlan()
 * @param {object} ctx { answers, hidden: Set of ids a rule hides, timeZone, today }
 * @returns {Object<string, object>} { id: evaluate() result }
 */
export function calculate(plan, ctx = {}) {
    const answers = ctx.answers || {};
    const hidden = ctx.hidden || new Set();
    const results = {};
    for (const id of plan.order) {
        const f = plan.formulas.get(id);
        if (f.looped) {
            results[id] = loopError();
            continue;
        }
        if (f.empty) {
            results[id] = { status: 'blank', value: null, raw: null };
            continue;
        }
        if (f.gone) {
            results[id] = goneError();
            continue;
        }
        const values = {};
        for (const read of Object.keys(f.reads)) {
            if (hidden.has(read)) continue; // blank (C5)
            values[read] = plan.formulas.has(read)
                ? asInput(results[read])
                : answers[read];
        }
        results[id] = evaluate(f.formula, {
            reads: f.reads,
            values,
            resultType: f.resultType,
            decimals: f.decimals,
            blanks: f.blanks,
            timeZone: ctx.timeZone,
            today: ctx.today
        });
    }
    return results;
}

/**
 * What show/hide rules read (§9.2): the rounded, shown value (10 for 10%);
 * an answer in error, or blank, reads as blank.
 */
export function ruleValues(results) {
    const out = {};
    for (const [id, r] of Object.entries(results || {})) {
        out[id] = r && r.status === 'value' ? r.value : undefined;
    }
    return out;
}

export function sameValues(a, b) {
    const keys = Object.keys(a || {});
    if (keys.length !== Object.keys(b || {}).length) return false;
    return keys.every((k) => Object.is(a[k], (b || {})[k]));
}

/**
 * The pages the viewer draws: helpers taken out. A section left with nothing
 * but helpers goes too, and so does a page left with no sections.
 */
export function withoutHelpers(pages) {
    let changed = false;
    const out = [];
    for (const page of pages || []) {
        let pageChanged = false;
        const sections = [];
        for (const section of page.sections || []) {
            const elements = section.elements || [];
            const kept = elements.filter((el) => !isHelper(el));
            if (kept.length === elements.length) {
                sections.push(section);
                continue;
            }
            pageChanged = true;
            if (kept.length) sections.push({ ...section, elements: kept });
        }
        if (!pageChanged) {
            out.push(page);
            continue;
        }
        changed = true;
        if (sections.length || !(page.sections || []).length) {
            out.push({ ...page, sections });
        }
    }
    return changed ? out : pages;
}

/**
 * The payload's `calculated` map (Freeform, Surveys; §9.3): every helper,
 * and every shown calculated answer a rule doesn't hide. The server works
 * the values out again and only reads which ids were in play (C3).
 */
export function payloadCalculated(plan, results, hidden) {
    const out = {};
    for (const id of plan.order) {
        if (!plan.helperIds.has(id) && hidden && hidden.has(id)) continue;
        const r = results[id];
        out[id] = r && r.status === 'value' ? r.value : null;
    }
    return out;
}
