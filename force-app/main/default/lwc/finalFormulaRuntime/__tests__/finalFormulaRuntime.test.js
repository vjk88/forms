import {
    calculate,
    formulaPlan,
    isFormula,
    isHelper,
    payloadCalculated,
    ruleTypeOf,
    ruleValues,
    sameValues,
    withoutHelpers
} from 'c/finalFormulaRuntime';

const num = (id) => ({
    id,
    type: 'field',
    label: id,
    config: { inputType: 'number' }
});
const pct = (id) => ({
    id,
    type: 'field',
    label: id,
    config: { inputType: 'percent' }
});
const formula = (id, text, config = {}) => ({
    id,
    type: 'formula',
    binding: null,
    label: id,
    formulaName: id,
    config: {
        resultType: 'number',
        decimals: 2,
        blanks: 'zero',
        showOnForm: true,
        formula: text,
        ...config
    }
});
const specOf = (elements, section = {}) => ({
    pages: [
        {
            id: 'p1',
            sections: [{ id: 's1', elements, ...section }]
        }
    ]
});

describe('formulaPlan', () => {
    it('puts a formula after the formula it reads, even when listed first', () => {
        const plan = formulaPlan(
            specOf([
                formula('el_b', '{!el_a} + 1'),
                formula('el_a', '{!el_q} * 2'),
                num('el_q')
            ])
        );
        expect(plan.order.indexOf('el_a')).toBeLessThan(
            plan.order.indexOf('el_b')
        );
    });

    it('marks both drafts in a loop as LOOP errors', () => {
        const plan = formulaPlan(
            specOf([formula('el_a', '{!el_b}'), formula('el_b', '{!el_a}')])
        );
        const r = calculate(plan, { answers: {} });
        expect(r.el_a).toMatchObject({ status: 'error', reason: 'LOOP' });
        expect(r.el_b).toMatchObject({ status: 'error', reason: 'LOOP' });
    });

    it('records helpers', () => {
        const plan = formulaPlan(
            specOf([formula('el_h', '1', { showOnForm: false })])
        );
        expect(plan.helperIds.has('el_h')).toBe(true);
    });
});

describe('calculate', () => {
    it('an empty formula is blank', () => {
        const plan = formulaPlan(specOf([formula('el_t', '  ')]));
        expect(calculate(plan, { answers: {} }).el_t.status).toBe('blank');
    });

    it('reading an id that is gone is an error', () => {
        const plan = formulaPlan(specOf([formula('el_t', '{!el_nope} + 1')]));
        expect(calculate(plan, { answers: {} }).el_t.status).toBe('error');
    });

    it('a question inside a repeat section is not readable', () => {
        const plan = formulaPlan({
            pages: [
                {
                    id: 'p',
                    sections: [
                        {
                            id: 's_rep',
                            repeat: { childObject: 'Case' },
                            elements: [num('el_in')]
                        },
                        { id: 's2', elements: [formula('el_t', '{!el_in}')] }
                    ]
                }
            ]
        });
        expect(calculate(plan, { answers: { el_in: '3' } }).el_t.status).toBe(
            'error'
        );
    });

    it('multiplies two answers', () => {
        const plan = formulaPlan(
            specOf([
                num('el_qty'),
                num('el_price'),
                formula('el_t', '{!el_qty} * {!el_price}')
            ])
        );
        const r = calculate(plan, {
            answers: { el_qty: '2', el_price: '3.5' }
        });
        expect(r.el_t.status).toBe('value');
        expect(r.el_t.value).toBe(7);
    });

    it('reads a percent question as its fraction', () => {
        const plan = formulaPlan(
            specOf([pct('el_p'), formula('el_t', '{!el_p}')])
        );
        const r = calculate(plan, { answers: { el_p: '50' } });
        expect(r.el_t.value).toBeCloseTo(0.5);
    });

    it('a hidden read id reads blank (zero with blanks:zero)', () => {
        const plan = formulaPlan(
            specOf([num('el_q'), formula('el_t', '{!el_q} + 5')])
        );
        const r = calculate(plan, {
            answers: { el_q: '10' },
            hidden: new Set(['el_q'])
        });
        expect(r.el_t.value).toBe(5);
    });

    it('a formula reading an errored formula is an error', () => {
        const plan = formulaPlan(
            specOf([
                formula('el_bad', '{!el_nope}'),
                formula('el_t', '{!el_bad} + 1')
            ])
        );
        const r = calculate(plan, { answers: {} });
        expect(r.el_bad.status).toBe('error');
        expect(r.el_t.status).toBe('error');
    });

    it('a formula reading a percent formula reads its unrounded raw', () => {
        const plan = formulaPlan(
            specOf([
                num('el_q'),
                formula('el_pc', '{!el_q} / 3', {
                    resultType: 'percent',
                    decimals: 0
                }),
                formula('el_t', '{!el_pc}', { decimals: 6 })
            ])
        );
        const r = calculate(plan, { answers: { el_q: '1' } });
        expect(r.el_pc.value).not.toBe(r.el_pc.raw);
        expect(r.el_t.raw).toBeCloseTo(r.el_pc.raw, 10);
        expect(r.el_t.raw).toBeCloseTo(1 / 3, 6);
    });
});

describe('ruleValues / sameValues', () => {
    it('gives the rounded shown value, undefined for error and blank', () => {
        const plan = formulaPlan(
            specOf([
                num('el_q'),
                formula('el_v', '{!el_q} / 3', { decimals: 1 }),
                formula('el_e', '{!el_nope}'),
                formula('el_b', '')
            ])
        );
        const rv = ruleValues(calculate(plan, { answers: { el_q: '10' } }));
        expect(rv.el_v).toBeCloseTo(3.3, 5);
        expect(rv.el_e).toBeUndefined();
        expect(rv.el_b).toBeUndefined();
    });

    it('sameValues compares by key and Object.is', () => {
        expect(sameValues({ a: 1 }, { a: 1 })).toBe(true);
        expect(sameValues({ a: 1 }, { a: 2 })).toBe(false);
        expect(sameValues({ a: 1 }, { a: 1, b: 2 })).toBe(false);
        expect(sameValues(undefined, {})).toBe(true);
    });
});

describe('withoutHelpers', () => {
    it('removes helpers and drops a section left with only helpers', () => {
        const helper = formula('el_h', '1', { showOnForm: false });
        const pages = [
            {
                id: 'p',
                sections: [
                    { id: 's1', elements: [num('el_q'), helper] },
                    { id: 's2', elements: [helper] }
                ]
            }
        ];
        const out = withoutHelpers(pages);
        expect(out).toHaveLength(1);
        expect(out[0].sections).toHaveLength(1);
        expect(out[0].sections[0].elements.map((e) => e.id)).toEqual(['el_q']);
    });

    it('keeps the same array when there are no helpers', () => {
        const pages = specOf([num('el_q'), formula('el_t', '1')]).pages;
        expect(withoutHelpers(pages)).toBe(pages);
    });
});

describe('payloadCalculated', () => {
    it('includes helpers always, drops hidden shown formulas, null for error', () => {
        const plan = formulaPlan(
            specOf([
                num('el_q'),
                formula('el_h', '{!el_q} + 1', { showOnForm: false }),
                formula('el_s', '{!el_q} + 2'),
                formula('el_x', '{!el_q} + 3'),
                formula('el_e', '{!el_nope}')
            ])
        );
        const results = calculate(plan, { answers: { el_q: '1' } });
        const out = payloadCalculated(plan, results, new Set(['el_x', 'el_h']));
        expect(out.el_h).toBe(2);
        expect(out.el_s).toBe(3);
        expect('el_x' in out).toBe(false);
        expect(out.el_e).toBeNull();
    });
});

describe('small helpers', () => {
    it('ruleTypeOf / isFormula / isHelper', () => {
        expect(ruleTypeOf('currency')).toBe('number');
        expect(ruleTypeOf('percent')).toBe('number');
        expect(ruleTypeOf('date')).toBe('date');
        expect(ruleTypeOf('checkbox')).toBe('checkbox');
        expect(ruleTypeOf('text')).toBe('text');
        expect(isFormula(formula('a', '1'))).toBe(true);
        expect(isFormula(num('a'))).toBe(false);
        expect(isHelper(formula('a', '1', { showOnForm: false }))).toBe(true);
        expect(isHelper(formula('a', '1'))).toBe(false);
    });
});
