import {
    compileForBrowser,
    evaluate,
    readsOf,
    todayIn,
    tokenize
} from 'c/finalFormulaEngine';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import CASES from './formulaCases.json';

// #78: the shared case file. Every case here also runs on the server, through
// FinalFormulaService and FormulaEval, in the generated FinalFormulaCasesTest.
// `expect` is what Salesforce answers. `browser` overrides it only where the
// browser can't match (server-only refusals are checked in Apex alone).

function expand(v) {
    return v && typeof v === 'object' && !Array.isArray(v) && 'repeat' in v
        ? v.repeat.repeat(v.times)
        : v;
}

function runInBrowser(c) {
    const reads = {};
    const values = {};
    for (const [id, input] of Object.entries(CASES.inputs[c.inputs])) {
        reads[id] = input.kind;
        values[id] = expand(input.value);
    }
    for (const [id, v] of Object.entries(c.values || {})) {
        values[id] = expand(v);
    }
    let render;
    try {
        render = compileForBrowser(c.formula);
    } catch (e) {
        return { refused: e.code };
    }
    return evaluate(render, {
        reads,
        values,
        resultType: c.type,
        decimals: c.decimals,
        blanks: c.blanks,
        today: '2026-12-14'
    });
}

const sameNumber = (a, b) =>
    typeof a === 'number' &&
    (a === b || Math.abs(a - b) <= Math.abs(b) * 1e-15 + 1e-12);

/** null when the browser's answer matches the case, else why not. */
function judge(c, got) {
    const want = c.browser || c.expect;
    if (want.refused) {
        if (!c.browser) return null; // a server-only refusal (Check syntax asks Apex)
        return got.refused === want.refused
            ? null
            : `wanted refused ${want.refused}`;
    }
    if (want.error) {
        if (got.status !== 'error') return 'wanted an error';
        return want.error === 'ANY' || want.error === got.reason
            ? null
            : `wanted error ${want.error}, got ${got.reason}`;
    }
    if (want.blank) return got.status === 'blank' ? null : 'wanted blank';
    if (got.status !== 'value') return 'wanted a value';
    const expected = expand(want.value);
    if (typeof expected === 'number') {
        return sameNumber(got.value, expected) ? null : 'wrong number';
    }
    return got.value === expected ? null : 'wrong value';
}

describe('shared formula cases, browser side', () => {
    it.each(CASES.cases.map((c) => [c.id, c]))('%s', (id, c) => {
        const got = runInBrowser(c);
        expect({ id, problem: judge(c, got), got }).toEqual({
            id,
            problem: null,
            got
        });
    });

    it('the generated Apex test holds exactly these cases', () => {
        const generator = path.resolve(
            'scripts/qa/generate-formula-cases-test.cjs'
        );
        expect(() =>
            execFileSync(process.execPath, [generator, '--check'])
        ).not.toThrow();
    });
});

describe('compileForBrowser', () => {
    it('unwraps question ids and turns each comment into one space', () => {
        expect(
            compileForBrowser('{!el_a1} /* total */ * {!el_b2}/*x*/+1')
        ).toBe('el_a1   * el_b2 +1');
    });

    it('leaves quoted text alone, escaped quotes included', () => {
        expect(compileForBrowser('"{!el_a} /* not */ \\"q\\"" & {!el_b}')).toBe(
            '"{!el_a} /* not */ \\"q\\"" & el_b'
        );
    });

    it('lists the questions a formula reads, first use first, once each', () => {
        expect(readsOf('{!el_b} + {!el_a} + {!el_b} + "{!el_c}"')).toEqual([
            'el_b',
            'el_a'
        ]);
    });

    it.each([
        ['"open', 'UNCLOSED_TEXT'],
        ['1 /* open', 'UNCLOSED_COMMENT'],
        ['{!bad id} + 1', 'BAD_REFERENCE'],
        ['{!} + 1', 'BAD_REFERENCE']
    ])('refuses %s as %s', (formula, code) => {
        expect(() => tokenize(formula)).toThrow(
            expect.objectContaining({ code })
        );
    });
});

describe('evaluate', () => {
    const ctx = (extra) => ({
        reads: { el_n: 'number', el_p: 'percent' },
        values: { el_n: 4, el_p: 10 },
        resultType: 'number',
        decimals: 2,
        ...extra
    });

    it('gives the shown value and the unrounded value later formulas read (C6)', () => {
        expect(evaluate('el_n / 3', ctx())).toEqual({
            status: 'value',
            value: 1.33,
            raw: 4 / 3
        });
    });

    it('reads a percent as its decimal and shows a percent result x 100 (C8)', () => {
        expect(evaluate('el_p', ctx({ resultType: 'percent' }))).toEqual({
            status: 'value',
            value: 10,
            raw: 0.1
        });
    });

    it('uses the date it is given for TODAY() (the server zone, C4)', () => {
        expect(
            evaluate(
                'TODAY()',
                ctx({ resultType: 'date', today: '2027-03-04' })
            ).value
        ).toBe('2027-03-04');
    });

    it('carries an error from another calculated answer', () => {
        expect(
            evaluate('el_n + 1', ctx({ values: { el_n: { error: 'FAILED' } } }))
                .reason
        ).toBe('BAD_INPUT');
    });

    it('treats a question with no answer as blank (C5)', () => {
        expect(
            evaluate('el_n + 1', ctx({ values: {}, blanks: 'blank' })).status
        ).toBe('blank');
    });

    it('knows today in a time zone', () => {
        const now = new Date(Date.UTC(2026, 11, 14, 3, 0, 0));
        expect(todayIn('America/Los_Angeles', now)).toBe('2026-12-13');
        expect(todayIn('Asia/Kolkata', now)).toBe('2026-12-14');
    });
});
