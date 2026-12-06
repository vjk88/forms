import {
    ruleMatches,
    evaluateVisibility,
    evaluateCustomLogic,
    validateEntry,
    validateElement,
    lintVisibility,
    validateCustomLogic,
    UNKNOWN
} from 'c/finalExpressionEngine';

const ctx = (values, types = {}) => ({
    getValue: (id) => values[id],
    getType: (id) => types[id] || 'field'
});

describe('ruleMatches — an untouched tick box is unticked (review 6-3)', () => {
    const match = (operator, value, answer, type) =>
        ruleMatches(
            { source: 'q', operator, value },
            ctx(answer === undefined ? {} : { q: answer }, { q: type })
        );

    it.each([
        // [operator, value, ticked, unticked after a tick, never touched]
        ['equals', 'true', true, false, false],
        ['notEquals', 'true', false, true, true],
        ['equals', 'false', false, true, true],
        ['notEquals', 'false', true, false, false]
    ])(
        'checkbox %s %s: ticked %s, unticked %s, untouched %s',
        (operator, value, ticked, unticked, untouched) => {
            expect(match(operator, value, true, 'checkbox')).toBe(ticked);
            expect(match(operator, value, false, 'checkbox')).toBe(unticked);
            expect(match(operator, value, undefined, 'checkbox')).toBe(
                untouched
            );
            expect(match(operator, value, null, 'checkbox')).toBe(untouched);
            // a consent box reads the same way
            expect(match(operator, value, undefined, 'consent')).toBe(
                untouched
            );
        }
    );

    it('blank checks still see a real blank on a tick box', () => {
        expect(match('isBlank', undefined, undefined, 'consent')).toBe(true);
        expect(match('isNotBlank', undefined, undefined, 'consent')).toBe(
            false
        );
    });

    it('a Yes/No question left blank is still unanswered, not No', () => {
        expect(match('equals', 'false', undefined, 'yesNo')).toBe(false);
        expect(match('notEquals', 'false', undefined, 'yesNo')).toBe(true);
        expect(match('equals', 'false', false, 'yesNo')).toBe(true);
    });
});

describe('ruleMatches — operators', () => {
    it.each([
        ['number', '10.0', '10', true, false],
        ['number', '11', '10', false, true],
        ['number', '', '0', false, true],
        ['number', '', '', true, false],
        ['number', 'invalid', '10', false, true],
        ['number', '0', ' ', false, true],
        ['nps', 10, '10.0', true, false],
        ['rating', 4, '4.0', true, false],
        ['scale', 5, '5.0', true, false],
        ['text', '10.0', '10', false, true],
        ['text', 'Yes', 'yes', false, true],
        ['radio', '010', '10', false, true],
        ['picklist', ['Yes'], 'yes', false, true]
    ])(
        '%s answer %j against %j gives equals %s and notEquals %s',
        (type, answer, value, equals, notEquals) => {
            const c = ctx({ q: answer }, { q: type });
            expect(
                ruleMatches({ source: 'q', operator: 'equals', value }, c)
            ).toBe(equals);
            expect(
                ruleMatches({ source: 'q', operator: 'notEquals', value }, c)
            ).toBe(notEquals);
        }
    );

    it('equals / notEquals compare loosely as strings (inputs arrive stringly)', () => {
        const c = ctx({ a: '5', b: 5, c: 'Yes' });
        expect(
            ruleMatches({ source: 'a', operator: 'equals', value: 5 }, c)
        ).toBe(true);
        expect(
            ruleMatches({ source: 'b', operator: 'equals', value: '5' }, c)
        ).toBe(true);
        expect(
            ruleMatches({ source: 'c', operator: 'notEquals', value: 'No' }, c)
        ).toBe(true);
        expect(
            ruleMatches({ source: 'missing', operator: 'equals', value: '' }, c)
        ).toBe(true);
    });

    it('equals / notEquals on multi-select arrays check membership, not stringified join', () => {
        const c = ctx({ m: ['OptionA', 'OptionB'], one: ['Solo'], none: [] });
        // pre-fix: String(['OptionA','OptionB']) === "OptionA,OptionB" never matched
        expect(
            ruleMatches(
                { source: 'm', operator: 'equals', value: 'OptionA' },
                c
            )
        ).toBe(true);
        expect(
            ruleMatches(
                { source: 'm', operator: 'equals', value: 'OptionC' },
                c
            )
        ).toBe(false);
        expect(
            ruleMatches({ source: 'one', operator: 'equals', value: 'Solo' }, c)
        ).toBe(true);
        // notEquals is the exact complement — the pair always partitions
        expect(
            ruleMatches(
                { source: 'm', operator: 'notEquals', value: 'OptionA' },
                c
            )
        ).toBe(false);
        expect(
            ruleMatches(
                { source: 'm', operator: 'notEquals', value: 'OptionC' },
                c
            )
        ).toBe(true);
        // empty selection equals nothing (blank checks stay isBlank's job)
        expect(
            ruleMatches({ source: 'none', operator: 'equals', value: '' }, c)
        ).toBe(false);
        expect(
            ruleMatches(
                { source: 'none', operator: 'notEquals', value: 'X' },
                c
            )
        ).toBe(true);
        // numeric scale answers stored as numbers still match string rule values
        const n = ctx({ picks: [1, 3] });
        expect(
            ruleMatches({ source: 'picks', operator: 'equals', value: '3' }, n)
        ).toBe(true);
    });

    it('contains: case-insensitive substring; arrays check membership', () => {
        const c = ctx({ t: 'Hello World', m: ['A', 'C'] });
        expect(
            ruleMatches(
                { source: 't', operator: 'contains', value: 'world' },
                c
            )
        ).toBe(true);
        expect(
            ruleMatches({ source: 'm', operator: 'contains', value: 'C' }, c)
        ).toBe(true);
        expect(
            ruleMatches({ source: 'm', operator: 'contains', value: 'B' }, c)
        ).toBe(false);
    });

    it('isBlank / isNotBlank treat "", null, undefined, [] as blank', () => {
        const c = ctx({ e: '', arr: [], v: 0 });
        expect(ruleMatches({ source: 'e', operator: 'isBlank' }, c)).toBe(true);
        expect(ruleMatches({ source: 'arr', operator: 'isBlank' }, c)).toBe(
            true
        );
        expect(ruleMatches({ source: 'nope', operator: 'isBlank' }, c)).toBe(
            true
        );
        expect(ruleMatches({ source: 'v', operator: 'isNotBlank' }, c)).toBe(
            true
        );
    });

    it('greaterThan/lessThan: numeric when both parse; FALSE when not comparable (§7 fail-safe)', () => {
        const c = ctx({ n: '42', s: 'abc' });
        expect(
            ruleMatches({ source: 'n', operator: 'greaterThan', value: 40 }, c)
        ).toBe(true);
        expect(
            ruleMatches({ source: 'n', operator: 'lessThan', value: 40 }, c)
        ).toBe(false);
        // "abc" > "abb" would be true as strings — must be FALSE, never silent
        expect(
            ruleMatches(
                { source: 's', operator: 'greaterThan', value: 'abb' },
                c
            )
        ).toBe(false);
    });

    it('date sources compare as dates', () => {
        const c = ctx({ d: '2026-07-08' }, { d: 'date' });
        expect(
            ruleMatches(
                { source: 'd', operator: 'greaterThan', value: '2026-01-01' },
                c
            )
        ).toBe(true);
        expect(
            ruleMatches(
                { source: 'd', operator: 'lessThan', value: '2026-01-01' },
                c
            )
        ).toBe(false);
    });

    it('unknown operator is false, never a throw', () => {
        expect(
            ruleMatches(
                { source: 'a', operator: 'regex', value: '.' },
                ctx({ a: 'x' })
            )
        ).toBe(false);
    });
});

describe('evaluateVisibility — logic + action', () => {
    const rules = [
        { source: 'a', operator: 'equals', value: 'Yes' },
        { source: 'b', operator: 'isNotBlank' }
    ];

    it('no config / empty rules → visible', () => {
        expect(evaluateVisibility(null, ctx({}))).toBe(true);
        expect(evaluateVisibility({ action: 'show', rules: [] }, ctx({}))).toBe(
            true
        );
    });

    it('all (AND) vs any (OR)', () => {
        const c = ctx({ a: 'Yes', b: '' });
        expect(
            evaluateVisibility({ action: 'show', logic: 'all', rules }, c)
        ).toBe(false);
        expect(
            evaluateVisibility({ action: 'show', logic: 'any', rules }, c)
        ).toBe(true);
    });

    it('hide inverts the match', () => {
        const c = ctx({ a: 'Yes', b: 'x' });
        expect(
            evaluateVisibility({ action: 'hide', logic: 'all', rules }, c)
        ).toBe(false);
        expect(
            evaluateVisibility(
                { action: 'hide', logic: 'all', rules },
                ctx({ a: 'No' })
            )
        ).toBe(true);
    });

    it('custom logic: "1 AND (2 OR 3)"; malformed → fail safe (show-rule hides)', () => {
        const three = [
            { source: 'a', operator: 'equals', value: '1' },
            { source: 'b', operator: 'equals', value: '2' },
            { source: 'c', operator: 'equals', value: '3' }
        ];
        const c = ctx({ a: '1', b: 'no', c: '3' });
        expect(
            evaluateVisibility(
                {
                    action: 'show',
                    logic: 'custom',
                    customLogic: '1 AND (2 OR 3)',
                    rules: three
                },
                c
            )
        ).toBe(true);
        expect(
            evaluateVisibility(
                {
                    action: 'show',
                    logic: 'custom',
                    customLogic: '1 AND AND 2',
                    rules: three
                },
                c
            )
        ).toBe(false);
    });
});

describe('evaluateCustomLogic parser', () => {
    it('parses precedence and parens; rejects garbage and bad indexes', () => {
        expect(evaluateCustomLogic('1 OR 2 AND 3', [true, false, false])).toBe(
            true
        ); // AND binds tighter
        expect(
            evaluateCustomLogic('(1 OR 2) AND 3', [true, false, false])
        ).toBe(false);
        expect(evaluateCustomLogic('4', [true])).toBe(null);
        expect(evaluateCustomLogic('1 XOR 2', [true, true])).toBe(null);
        expect(evaluateCustomLogic('', [])).toBe(null);
    });
});

describe('validation entries (§7)', () => {
    it('required fails blank AND false (unchecked consent box)', () => {
        const e = { type: 'required', message: 'Required' };
        expect(validateEntry(e, '', ctx({}))).toBe('Required');
        expect(validateEntry(e, false, ctx({}))).toBe('Required');
        expect(validateEntry(e, 'x', ctx({}))).toBe(null);
    });

    it('pattern skips blanks; malformed regex never blocks', () => {
        const e = { type: 'pattern', pattern: '^\\d+$', message: 'Digits' };
        expect(validateEntry(e, '', ctx({}))).toBe(null);
        expect(validateEntry(e, 'abc', ctx({}))).toBe('Digits');
        expect(
            validateEntry(
                { type: 'pattern', pattern: '(', message: 'x' },
                'abc',
                ctx({})
            )
        ).toBe(null);
    });

    it('range: numeric bounds; non-numeric value fails', () => {
        const e = { type: 'range', min: 18, max: 120, message: '18-120' };
        expect(validateEntry(e, '17', ctx({}))).toBe('18-120');
        expect(validateEntry(e, '19', ctx({}))).toBe(null);
        expect(validateEntry(e, 'abc', ctx({}))).toBe('18-120');
    });

    it('custom compareTo: Email == ConfirmEmail', () => {
        const e = {
            type: 'custom',
            compareTo: 'confirm',
            operator: 'equals',
            message: 'Must match'
        };
        expect(validateEntry(e, 'a@x.com', ctx({ confirm: 'a@x.com' }))).toBe(
            null
        );
        expect(validateEntry(e, 'a@x.com', ctx({ confirm: 'b@x.com' }))).toBe(
            'Must match'
        );
    });

    it('when gates: the entry only applies when its condition holds', () => {
        const e = {
            type: 'required',
            message: 'Required',
            when: {
                logic: 'all',
                rules: [{ source: 'other', operator: 'equals', value: 'Yes' }]
            }
        };
        expect(validateEntry(e, '', ctx({ other: 'Yes' }))).toBe('Required');
        expect(validateEntry(e, '', ctx({ other: 'No' }))).toBe(null);
    });

    it('validateElement collects every failure in order', () => {
        const el = {
            validation: [
                { type: 'required', message: 'R' },
                { type: 'pattern', pattern: '^\\d+$', message: 'P' }
            ]
        };
        expect(validateElement(el, '', ctx({}))).toEqual(['R']);
        expect(validateElement(el, 'abc', ctx({}))).toEqual(['P']);
        expect(validateElement({}, 'x', ctx({}))).toEqual([]);
    });
});

describe('lintVisibility (build-time, same engine)', () => {
    const index = new Map([
        ['a', { type: 'field', repeatSectionId: null }],
        ['r', { type: 'field', repeatSectionId: 'sec_rep' }],
        ['d', { type: 'date', repeatSectionId: null }]
    ]);

    it('flags unknown sources, bad operators, repeater escapes, non-numeric comparisons', () => {
        const problems = lintVisibility(
            {
                logic: 'custom',
                customLogic: '1 AND',
                rules: [
                    { source: 'ghost', operator: 'equals', value: '1' },
                    { source: 'r', operator: 'equals', value: '1' },
                    { source: 'a', operator: 'greaterThan', value: 'abc' },
                    { source: 'a', operator: 'regex', value: '.' }
                ]
            },
            index,
            null
        );
        expect(problems.some((p) => p.includes('not found'))).toBe(true);
        expect(problems.some((p) => p.includes('repeatable'))).toBe(true);
        expect(problems.some((p) => p.includes('numeric'))).toBe(true);
        expect(problems.some((p) => p.includes('unknown operator'))).toBe(true);
        expect(problems.some((p) => p.includes('malformed'))).toBe(true);
    });

    it('clean config + date comparisons lint clean', () => {
        expect(
            lintVisibility(
                {
                    logic: 'all',
                    rules: [
                        {
                            source: 'd',
                            operator: 'greaterThan',
                            value: '2026-01-01'
                        }
                    ]
                },
                index,
                null
            )
        ).toEqual([]);
    });

    it('inside its own repeat section, a repeater element is a legal source', () => {
        expect(
            lintVisibility(
                { logic: 'all', rules: [{ source: 'r', operator: 'isBlank' }] },
                index,
                'sec_rep'
            )
        ).toEqual([]);
    });
});

// ---- SO-3: record-sourced rows resolve to server-shipped verdicts ----
import { factKey, isRecordRule } from 'c/finalExpressionEngine';

describe('record rules (SO-3)', () => {
    const factsCtx = (values, facts) => ({
        getValue: (id) => values[id],
        getType: () => 'field',
        getRecordFacts: () => facts
    });

    it('substitutes the fact instead of evaluating a value', () => {
        const rule = {
            source: 'record:Status__c',
            operator: 'equals',
            value: 'Active'
        };
        const on = factsCtx({}, { [factKey(rule)]: true });
        const off = factsCtx({}, { [factKey(rule)]: false });
        expect(ruleMatches(rule, on)).toBe(true);
        expect(ruleMatches(rule, off)).toBe(false);
    });

    it('no record context = no match (plain links degrade safely)', () => {
        const rule = {
            source: 'record:Status__c',
            operator: 'equals',
            value: 'Active'
        };
        expect(ruleMatches(rule, factsCtx({}, null))).toBe(false);
        // a ctx built before SO-3 (no getRecordFacts) also degrades
        expect(
            ruleMatches(rule, {
                getValue: () => undefined,
                getType: () => 'field'
            })
        ).toBe(false);
    });

    it('mixed rules combine frozen facts with live answers', () => {
        const recordRow = {
            source: 'record:Plan__c',
            operator: 'equals',
            value: 'Enterprise'
        };
        const config = {
            action: 'show',
            logic: 'all',
            rules: [
                recordRow,
                { source: 'nps', operator: 'lessThan', value: 7 }
            ]
        };
        const facts = { [factKey(recordRow)]: true };
        expect(evaluateVisibility(config, factsCtx({ nps: 5 }, facts))).toBe(
            true
        );
        expect(evaluateVisibility(config, factsCtx({ nps: 9 }, facts))).toBe(
            false
        );
    });

    it('lint accepts record rows without an element index entry', () => {
        const problems = lintVisibility(
            {
                action: 'show',
                logic: 'all',
                rules: [
                    {
                        source: 'record:Status__c',
                        operator: 'equals',
                        value: 'Active'
                    }
                ]
            },
            new Map(),
            null
        );
        expect(problems).toEqual([]);
        expect(isRecordRule({ source: 'record:X' })).toBe(true);
        expect(isRecordRule({ source: 'el_x' })).toBe(false);
    });
});

// ---- NOT and three-valued conditions (IMPL_PLAN_F2_SEARCH decision 18) ----

describe('custom logic with NOT', () => {
    it.each([
        ['NOT 1', [true], false],
        ['NOT 1', [false], true],
        ['1 AND NOT 2', [true, false], true],
        ['NOT 1 AND 2', [false, true], true], // NOT binds tighter than AND
        ['NOT (1 OR 2)', [false, false], true],
        ['not not 1', [true], true]
    ])('%s over %p is %p', (expr, results, expected) => {
        expect(evaluateCustomLogic(expr, results)).toBe(expected);
    });

    it('checks NOT like the rest of the grammar', () => {
        expect(validateCustomLogic('1 AND NOT 2', 2)).toBeNull();
        expect(validateCustomLogic('NOT', 1)).toContain('incomplete');
        expect(validateCustomLogic('1 NOT 2', 2)).toContain('Unexpected');
        expect(validateCustomLogic('1 XOR 2', 2)).toBe(
            'Only condition numbers, AND, OR, NOT and brackets are allowed.'
        );
    });
});

describe('unavailable context is unknown, not false', () => {
    const facts = { 'record:Title|equals|Manager': true };
    const withContext = (available, values = {}) => ({
        getValue: (id) => values[id],
        getType: () => 'field',
        getRecordFacts: () => (available ? facts : null),
        isAvailable: (kind) => (kind === 'record' ? available : true)
    });
    const answer = (value) => ({
        source: 'el_1',
        operator: 'equals',
        value
    });
    const record = {
        source: 'record:Title',
        operator: 'equals',
        value: 'Manager'
    };
    const show = (rules, logic = 'all', customLogic = null) => ({
        action: 'show',
        logic,
        customLogic,
        rules
    });

    it('NOT can’t reveal a question when there is no record', () => {
        const rule = show([record], 'custom', 'NOT 1');
        expect(evaluateVisibility(rule, withContext(false))).toBe(false);
        expect(
            evaluateVisibility({ ...rule, action: 'hide' }, withContext(false))
        ).toBe(true); // a Hide that can't be judged never hides
    });

    it('an answer can still decide an OR on its own', () => {
        const rule = show([answer('Yes'), record], 'any');
        expect(
            evaluateVisibility(rule, withContext(false, { el_1: 'Yes' }))
        ).toBe(true);
        expect(
            evaluateVisibility(rule, withContext(false, { el_1: 'No' }))
        ).toBe(false);
        expect(
            evaluateVisibility(
                show([answer('Yes'), record], 'custom', '1 OR NOT 2'),
                withContext(false, { el_1: 'Yes' })
            )
        ).toBe(true);
    });

    it('with the record there, NOT works normally', () => {
        expect(
            evaluateVisibility(
                show([record], 'custom', 'NOT 1'),
                withContext(true)
            )
        ).toBe(false);
    });

    it('user conditions are unknown while user details are unavailable', () => {
        const user = {
            source: 'user:Profile.Name',
            operator: 'equals',
            value: 'Partner'
        };
        const c = {
            getValue: () => 'Partner',
            getType: () => 'field',
            isAvailable: (kind) => kind !== 'user'
        };
        expect(evaluateVisibility(show([user], 'custom', 'NOT 1'), c)).toBe(
            false
        );
    });

    // Every rule saved before decision 18 has no NOT. For those, three-valued
    // logic with "unknown counts as not met" must equal the old evaluator,
    // which read an unavailable record condition as false. Checked over
    // every shape and every true / false / unavailable assignment.
    it('changes nothing for any rule without NOT', () => {
        const shapes = [
            ['all', null, 2],
            ['any', null, 2],
            ['custom', '1 AND 2', 2],
            ['custom', '1 OR 2', 2],
            ['custom', '1 AND (2 OR 3)', 3],
            ['custom', '(1 OR 2) AND 3', 3],
            ['custom', '1 OR 2 AND 3', 3]
        ];
        const states = ['yes', 'no', 'unavailable'];
        for (const [logic, customLogic, n] of shapes) {
            const combos = states.length ** n;
            for (let k = 0; k < combos; k++) {
                const pick = Array.from(
                    { length: n },
                    (_, i) => states[Math.floor(k / states.length ** i) % 3]
                );
                // answers carry yes/no; an "unavailable" slot is a record row
                const rules = pick.map((state, i) => {
                    if (state === 'unavailable') {
                        return {
                            source: 'record:Title',
                            operator: 'equals',
                            value: 'Manager'
                        };
                    }
                    return {
                        source: `el_${i}`,
                        operator: 'equals',
                        value: 'Yes'
                    };
                });
                const values = {};
                pick.forEach((state, i) => {
                    values[`el_${i}`] = state === 'yes' ? 'Yes' : 'No';
                });
                for (const action of ['show', 'hide']) {
                    const config = { action, logic, customLogic, rules };
                    const now = evaluateVisibility(
                        config,
                        withContext(false, values)
                    );
                    // the old reading: no isAvailable, no facts → record rows false
                    const before = evaluateVisibility(config, {
                        getValue: (id) => values[id],
                        getType: () => 'field',
                        getRecordFacts: () => null
                    });
                    expect({ logic, customLogic, pick, action, now }).toEqual({
                        logic,
                        customLogic,
                        pick,
                        action,
                        now: before
                    });
                }
            }
        }
    });

    it('exports UNKNOWN for callers that need to name it', () => {
        expect(UNKNOWN).toBe('unknown');
    });
});

// ---- DEFERRED 29: a value its question no longer offers ----
import { goneValues, goneValueEffect } from 'c/finalExpressionEngine';

describe('goneValues / lint: a value the question no longer offers', () => {
    const OPTIONS = [{ value: 'Web' }, { value: 'Phone' }];
    const index = (extra) =>
        new Map([
            [
                'q',
                {
                    type: 'field',
                    repeatSectionId: null,
                    options: OPTIONS,
                    optionsLive: true,
                    ...extra
                }
            ]
        ]);
    const cfg = (rule) => ({ logic: 'all', rules: [rule] });

    it('finds an equals / notEquals value that is not in the list', () => {
        expect(
            goneValues(
                {
                    rules: [
                        { source: 'q', operator: 'equals', value: 'Fax' },
                        { source: 'q', operator: 'notEquals', value: 'Fax' },
                        { source: 'q', operator: 'equals', value: 'Web' }
                    ]
                },
                index()
            ).map((g) => [g.ruleIndex, g.operator, g.value])
        ).toEqual([
            [0, 'equals', 'Fax'],
            [1, 'notEquals', 'Fax']
        ]);
    });

    it('lint warns, in the usual style, and says what it means', () => {
        const equals = lintVisibility(
            cfg({ source: 'q', operator: 'equals', value: 'Fax' }),
            index(),
            null
        );
        expect(equals).toEqual([
            'Rule 1: “Fax” is no longer one of this question’s choices, so it can never match.'
        ]);
        const not = lintVisibility(
            cfg({ source: 'q', operator: 'notEquals', value: 'Fax' }),
            index(),
            null
        );
        expect(not[0]).toContain('so it is always met');
        expect(goneValueEffect('contains')).toBe('it can never match');
    });

    it('is quiet when the value is offered, blank, or the list is not known', () => {
        const q = { source: 'q', operator: 'equals' };
        expect(goneValues(cfg({ ...q, value: 'Web' }), index())).toEqual([]);
        expect(goneValues(cfg({ ...q, value: '' }), index())).toEqual([]);
        // a saved copy of the list may be out of date: never judged
        expect(
            goneValues(
                cfg({ ...q, value: 'Fax' }),
                index({ optionsLive: false })
            )
        ).toEqual([]);
        // no list at all (plain text question)
        expect(
            goneValues(
                cfg({ ...q, value: 'Fax' }),
                new Map([['q', { type: 'field' }]])
            )
        ).toEqual([]);
        // isBlank carries no value
        expect(
            goneValues(
                cfg({ source: 'q', operator: 'isBlank', value: 'Fax' }),
                index()
            )
        ).toEqual([]);
    });

    it('Contains is judged only on an answer that holds several values', () => {
        const rule = { source: 'q', operator: 'contains', value: 'Fa' };
        expect(goneValues(cfg(rule), index())).toEqual([]); // text search
        expect(goneValues(cfg(rule), index({ multi: true }))).toHaveLength(1);
    });

    it('record and current-user rows have no list here', () => {
        expect(
            goneValues(
                cfg({
                    source: 'record:Status',
                    operator: 'equals',
                    value: 'x'
                }),
                index()
            )
        ).toEqual([]);
    });
});

describe('address answers (required = street, city, country)', () => {
    const el = (extra = []) => ({
        type: 'field',
        config: { inputType: 'address' },
        validation: [{ type: 'required', message: 'Need an address' }, ...extra]
    });
    const full = { street: '1 Main St', city: 'Reno', country: 'USA' };

    it("a blank address gets the entry's own required message", () => {
        expect(validateElement(el(), null, ctx({}))).toEqual([
            'Need an address'
        ]);
        expect(validateElement(el(), undefined, ctx({}))).toEqual([
            'Need an address'
        ]);
    });

    it('names the first missing part: street, then city, then country', () => {
        expect(
            validateElement(el(), { city: 'Reno', country: 'USA' }, ctx({}))
        ).toEqual(['Street is required.']);
        expect(
            validateElement(el(), { street: '1 Main', country: 'USA' }, ctx({}))
        ).toEqual(['City is required.']);
        expect(
            validateElement(el(), { street: '1 Main', city: 'Reno' }, ctx({}))
        ).toEqual(['Country is required.']);
        expect(validateElement(el(), { postalCode: '89501' }, ctx({}))).toEqual(
            ['Street is required.']
        );
    });

    it('treats a whitespace-only part as missing', () => {
        expect(
            validateElement(el(), { ...full, city: '   ' }, ctx({}))
        ).toEqual(['City is required.']);
    });

    it('passes when street, city and country are filled; province and postal code stay optional', () => {
        expect(validateElement(el(), full, ctx({}))).toEqual([]);
    });

    it('skips pattern, range and custom entries for an address', () => {
        const e = el([
            { type: 'pattern', pattern: '^zzz$', message: 'P' },
            { type: 'range', min: 5, max: 6, message: 'R' },
            { type: 'custom', compareTo: 'x', operator: 'equals', message: 'C' }
        ]);
        expect(validateElement(e, full, ctx({}))).toEqual([]);
    });

    it('an address with no required entry never fails', () => {
        const e = { type: 'field', config: { inputType: 'address' } };
        expect(validateElement(e, { city: 'Reno' }, ctx({}))).toEqual([]);
    });

    it('honours a when gate on the required entry', () => {
        const e = el();
        e.validation[0].when = {
            logic: 'all',
            rules: [{ source: 'q', operator: 'equals', value: 'yes' }]
        };
        expect(validateElement(e, { city: 'Reno' }, ctx({ q: 'no' }))).toEqual(
            []
        );
        expect(validateElement(e, { city: 'Reno' }, ctx({ q: 'yes' }))).toEqual(
            ['Street is required.']
        );
    });
});

describe('hidden rule sources (review 6-2)', () => {
    it('a hidden tick box is not read as unticked', () => {
        const hiddenCtx = {
            getValue: () => undefined,
            getType: () => 'checkbox',
            isHidden: () => true
        };
        const rule = { source: 'el_ok', operator: 'equals', value: 'false' };
        expect(ruleMatches(rule, hiddenCtx)).toBe(false);
        expect(ruleMatches(rule, { ...hiddenCtx, isHidden: () => false })).toBe(
            true
        );
    });
});
