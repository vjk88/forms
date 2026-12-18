import {
    FUNCTIONS,
    makeName,
    nameProblem,
    toDisplay,
    toStored,
    idsRead,
    FORMULA_TYPE,
    kindOf,
    readableQuestions,
    takenNames,
    plainMessage,
    nameOf,
    unknownNames
} from 'c/finalFormulaAuthoring';

const lower = (...names) => new Set(names.map((n) => n.toLowerCase()));

describe('finalFormulaAuthoring names (spec §6)', () => {
    it('makes a name from a label', () => {
        expect(makeName('Ticket type')).toBe('Ticket_Type');
        expect(makeName('  How many tickets? ')).toBe('How_Many_Tickets');
        expect(makeName('Café crème')).toBe('Cafe_Creme');
        expect(makeName('2nd choice')).toBe('Q_2nd_Choice');
        expect(makeName('')).toBe('Question');
        expect(makeName('***')).toBe('Question');
        expect(makeName('If')).toBe('If_Answer');
    });

    it('adds _2, _3 to stay unique and keeps 40 characters', () => {
        expect(makeName('Total', lower('total'))).toBe('Total_2');
        expect(makeName('Total', lower('total', 'TOTAL_2'))).toBe('Total_3');
        const long = 'a'.repeat(60);
        expect(makeName(long)).toHaveLength(40);
        const taken = lower(makeName(long));
        const second = makeName(long, taken);
        expect(second).toHaveLength(40);
        expect(second.endsWith('_2')).toBe(true);
    });

    it('says what is wrong with a name', () => {
        expect(nameProblem('Total')).toBeNull();
        expect(nameProblem('')).toMatch(/Enter a name/);
        expect(nameProblem('1abc')).toMatch(/starting with a letter/);
        expect(nameProblem('a__b')).toMatch(/two underscores/);
        expect(nameProblem('ab_')).toMatch(/end the name/);
        expect(nameProblem('Sum-1')).toMatch(/letters, numbers/);
        expect(nameProblem('x'.repeat(41))).toMatch(/40 characters/);
        expect(nameProblem('round')).toMatch(/function name/);
        expect(nameProblem('SQRT')).toMatch(/function name/);
        expect(nameProblem('true')).toMatch(/function name/);
        expect(nameProblem('total', lower('Total'))).toMatch(
            /already has this name/
        );
    });
});

describe('finalFormulaAuthoring stored ⇄ shown (C2)', () => {
    const nameById = { el_q: 'Quantity', el_t: 'Ticket_Type' };
    const idByNameLower = { quantity: 'el_q', ticket_type: 'el_t' };

    it('shows names and stores ids, leaving quotes, comments and functions alone', () => {
        const shown =
            'Quantity * CASE(Ticket_Type, "Quantity", 250, 0) /* Quantity */';
        const stored = toStored(shown, idByNameLower);
        expect(stored).toBe(
            '{!el_q} * CASE({!el_t}, "Quantity", 250, 0) /* Quantity */'
        );
        expect(toDisplay(stored, nameById)).toBe(shown);
    });

    it('matches names ignoring case and keeps unknown names', () => {
        expect(toStored('quantity + Other', idByNameLower)).toBe(
            '{!el_q} + Other'
        );
    });

    it('never turns a function call into a reference', () => {
        expect(toStored('Quantity (2)', { quantity: 'el_q' })).toBe(
            'Quantity (2)'
        );
    });

    it('keeps a reference to a deleted question visible', () => {
        expect(toDisplay('{!el_gone} + {!el_q}', nameById)).toBe(
            '{!el_gone} + Quantity'
        );
        expect(idsRead('{!el_gone} + {!el_q} + {!el_q}')).toEqual([
            'el_gone',
            'el_q'
        ]);
    });

    it('shows broken text as stored and refuses to store it', () => {
        expect(toDisplay('"open', nameById)).toBe('"open');
        expect(() => toStored('"open', idByNameLower)).toThrow(/never closed/);
        expect(idsRead('"open')).toEqual([]);
    });

    it('lists exactly the allowed functions (spec §7.2)', () => {
        expect(FUNCTIONS).toHaveLength(45);
        expect(FUNCTIONS.find((f) => f.name === 'TODAY').insert).toBe(
            'TODAY()'
        );
    });
});

describe('finalFormulaAuthoring kinds and questions (spec �4, C12, C14)', () => {
    const field = (inputType, config = {}) => ({
        type: 'field',
        config: { inputType, ...config }
    });

    it('reads each element type as a kind', () => {
        expect(FORMULA_TYPE).toBe('formula');
        for (const type of [
            'nps',
            'rating',
            'scale',
            'emojiScale',
            'likert',
            'slider'
        ]) {
            expect(kindOf({ type })).toBe('number');
        }
        expect(kindOf({ type: 'yesNo' })).toBe('checkbox');
        expect(kindOf({ type: 'consent' })).toBe('checkbox');
        expect(kindOf({ type: 'lookup' })).toBe('text');
        expect(kindOf({ type: 'imageChoice', config: {} })).toBe('picklist');
        expect(
            kindOf({ type: 'imageChoice', config: { multiple: true } })
        ).toBe('multipicklist');
    });

    it('reads field input types', () => {
        expect(kindOf(field('number'))).toBe('number');
        expect(kindOf(field('slider'))).toBe('number');
        expect(kindOf(field('currency'))).toBe('currency');
        expect(kindOf(field('percent'))).toBe('percent');
        expect(kindOf(field('text'))).toBe('text');
        expect(kindOf({ type: 'field' })).toBe('text');
        expect(kindOf(field('date'))).toBe('date');
        expect(kindOf(field('checkbox'))).toBe('checkbox');
        expect(kindOf(field('picklist'))).toBe('picklist');
        expect(kindOf(field('multipicklist'))).toBe('multipicklist');
        expect(kindOf(field('picklist', { renderAs: 'Checkbox_Group' }))).toBe(
            'multipicklist'
        );
        expect(
            kindOf(field('picklist', { renderAs: 'Custom_MultiSelect' }))
        ).toBe('multipicklist');
    });

    it('reads a formula as its result type', () => {
        const f = (resultType) => ({ type: 'formula', config: { resultType } });
        expect(kindOf(f('number'))).toBe('number');
        expect(kindOf(f('currency'))).toBe('number');
        expect(kindOf(f('percent'))).toBe('number');
        expect(kindOf(f('text'))).toBe('text');
        expect(kindOf(f('checkbox'))).toBe('checkbox');
        expect(kindOf(f('date'))).toBe('date');
        expect(kindOf(f('weird'))).toBeNull();
    });

    it('cannot read the rest', () => {
        expect(kindOf(null)).toBeNull();
        expect(kindOf({ type: 'heading' })).toBeNull();
        expect(kindOf(field('address'))).toBeNull();
        expect(kindOf(field('datetime'))).toBeNull();
        expect(kindOf(field('time'))).toBeNull();
    });

    const spec = {
        pages: [
            {
                sections: [
                    {
                        elements: [
                            {
                                id: 'a',
                                type: 'field',
                                label: 'Qty',
                                formulaName: 'Qty',
                                config: { inputType: 'number' }
                            },
                            { id: 'h', type: 'heading' },
                            { id: 'b', type: 'yesNo', label: 'Agree' }
                        ]
                    },
                    {
                        repeat: { min: 1 },
                        elements: [
                            {
                                id: 'r',
                                type: 'field',
                                label: 'Row',
                                config: { inputType: 'number' }
                            }
                        ]
                    }
                ]
            },
            {
                sections: [
                    {
                        elements: [
                            {
                                id: 'c',
                                type: 'formula',
                                formulaName: 'Total',
                                config: { resultType: 'currency' }
                            }
                        ]
                    }
                ]
            }
        ]
    };

    it('lists readable questions in form order, skipping repeating sections', () => {
        expect(readableQuestions(spec)).toEqual([
            { id: 'a', label: 'Qty', name: 'Qty', kind: 'number' },
            { id: 'b', label: 'Agree', name: null, kind: 'checkbox' },
            { id: 'c', label: 'Total', name: 'Total', kind: 'number' }
        ]);
        expect(readableQuestions(null)).toEqual([]);
    });

    it('collects lower-cased names in use, leaving one out', () => {
        expect([...takenNames(spec)].sort()).toEqual(['qty', 'total']);
        expect([...takenNames(spec, 'a')]).toEqual(['total']);
    });
});

describe('plainMessage', () => {
    const msg = (fn) =>
        `Incorrect parameter type for function '${fn}()'. Expected Number, received Text`;

    it('names the operator the author typed, not the engine function', () => {
        expect(plainMessage(msg('ADD'), {}, 'Qty + "x"')).toBe(
            "Incorrect parameter type for operator '+'. Expected Number, received Text"
        );
        expect(plainMessage(msg('GREATERTHANOREQUAL'))).toContain(
            "operator '>='"
        );
    });

    it('names & for a join with no +', () => {
        expect(plainMessage(msg('ADD'), {}, 'Name & 1')).toContain(
            "operator '&'"
        );
    });

    it('keeps real functions and turns ids into names', () => {
        expect(plainMessage(msg('ROUND'), {})).toContain("function 'ROUND()'");
        expect(plainMessage('el_qty is blank', { el_qty: 'Qty' })).toBe(
            'Qty is blank'
        );
    });
});

describe('Forms: field questions are read by their field name (§6)', () => {
    const formSpec = {
        form: { type: 'form', targetObject: 'Opportunity' },
        pages: [
            {
                sections: [
                    {
                        elements: [
                            {
                                id: 'el_amount',
                                type: 'field',
                                label: 'Amount',
                                binding: {
                                    object: 'Opportunity',
                                    field: 'Amount'
                                },
                                config: { inputType: 'currency' }
                            },
                            {
                                id: 'el_x',
                                type: 'formula',
                                label: 'Expected',
                                formulaName: 'Expected_Revenue',
                                config: { resultType: 'currency', formula: '' }
                            }
                        ]
                    }
                ]
            }
        ]
    };

    it('names a field question by its field, a formula by its formulaName', () => {
        const [amount, calc] = formSpec.pages[0].sections[0].elements;
        expect(nameOf(amount)).toBe('Amount');
        expect(nameOf(calc)).toBe('Expected_Revenue');
        expect(nameOf({ id: 'b', type: 'richText' })).toBeNull();
        expect(readableQuestions(formSpec).map((q) => q.name)).toContain(
            'Amount'
        );
        expect([...takenNames(formSpec, 'el_x')]).toEqual(['amount']);
    });

    it('lists the names a formula reads that are not questions', () => {
        expect(
            unknownNames(
                'IF(ISBLANK(Amount), 0, Amount * Probability) + TRUE',
                {
                    amount: 'el_amount'
                }
            )
        ).toEqual(['Probability']);
        expect(
            unknownNames('ROUND(Amount, 2)', { amount: 'el_amount' })
        ).toEqual([]);
        expect(unknownNames('"unclosed', {})).toEqual([]);
    });
});
