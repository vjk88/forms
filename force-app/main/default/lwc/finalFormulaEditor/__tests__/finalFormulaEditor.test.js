import { createElement } from 'lwc';
import FinalFormulaEditor from 'c/finalFormulaEditor';
import checkFormula from '@salesforce/apex/FinalFormulaController.checkFormula';

jest.mock(
    '@salesforce/apex/FinalFormulaController.checkFormula',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const TOTAL = {
    id: 'el_total',
    type: 'formula',
    label: 'Total',
    formulaName: 'Total',
    config: {
        resultType: 'number',
        decimals: 2,
        blanks: 'zero',
        formula: '{!el_qty} * {!el_price}',
        showOnForm: true
    }
};

function makeSpec() {
    return {
        pages: [
            {
                id: 'p1',
                sections: [
                    {
                        id: 's1',
                        elements: [
                            {
                                id: 'el_qty',
                                type: 'field',
                                label: 'Quantity',
                                formulaName: 'Qty',
                                config: { inputType: 'number' }
                            },
                            {
                                id: 'el_price',
                                type: 'field',
                                label: 'Price',
                                formulaName: 'Price',
                                config: { inputType: 'currency' }
                            },
                            {
                                id: 'el_type',
                                type: 'field',
                                label: 'Ticket type',
                                formulaName: 'Ticket_Type',
                                config: {
                                    inputType: 'picklist',
                                    options: [
                                        { label: 'Adult', value: 'adult' },
                                        { label: 'Child', value: 'child' }
                                    ]
                                }
                            },
                            JSON.parse(JSON.stringify(TOTAL))
                        ]
                    }
                ]
            }
        ]
    };
}

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0));

function mount(props = {}) {
    const spec = props.spec || makeSpec();
    const element = createElement('c-final-formula-editor', {
        is: FinalFormulaEditor
    });
    Object.assign(element, {
        element: JSON.parse(JSON.stringify(TOTAL)),
        spec,
        formId: 'a00000000000001',
        previewAnswers: { el_qty: '2', el_price: '3.5' },
        ...props
    });
    document.body.appendChild(element);
    return element;
}

const $ = (el, sel) => el.shadowRoot.querySelector(sel);
const $$ = (el, sel) => [...el.shadowRoot.querySelectorAll(sel)];

function type(el, text) {
    const box = $(el, 'textarea');
    box.value = text;
    box.dispatchEvent(new CustomEvent('input'));
    return box;
}

async function check(el) {
    $(el, '.fe-check-button').click();
    await flushPromises();
}

describe('finalFormulaEditor', () => {
    beforeEach(() => {
        checkFormula.mockReset();
        checkFormula.mockResolvedValue(null);
    });

    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    describe('the text', () => {
        it('shows the stored formula with names', () => {
            const el = mount();
            expect($(el, 'textarea').value).toBe('Qty * Price');
        });

        it('tells the host when the text changes', () => {
            const el = mount();
            const handler = jest.fn();
            el.addEventListener('formulachange', handler);
            type(el, 'Qty + 1');
            expect(handler).toHaveBeenCalledTimes(1);
            expect(handler.mock.calls[0][0].detail).toEqual({
                value: 'Qty + 1'
            });
        });

        it('gives back the stored formula for Apply', () => {
            const el = mount();
            expect(el.storedFormula()).toEqual({
                ok: true,
                value: '{!el_qty} * {!el_price}'
            });
        });

        it('keeps a name it does not know as typed', () => {
            const el = mount();
            type(el, 'Nope * Price');
            expect(el.storedFormula()).toEqual({
                ok: true,
                value: 'Nope * {!el_price}'
            });
        });

        it('refuses a formula with an unclosed quote', async () => {
            const el = mount();
            type(el, 'IF(Qty > 1, "oops, 2)');
            const result = el.storedFormula();
            expect(result.ok).toBe(false);
            expect(result.message).toBeTruthy();
            await Promise.resolve();
            expect($(el, '.fe-check--bad')).not.toBeNull();
        });
    });

    describe('Check syntax', () => {
        it('says all is well when Salesforce has no complaint', async () => {
            const el = mount();
            await check(el);
            expect(checkFormula).toHaveBeenCalledTimes(1);
            const args = checkFormula.mock.calls[0][0];
            expect(args.formId).toBe('a00000000000001');
            expect(args.elementId).toBe('el_total');
            expect(
                JSON.parse(args.specJson).pages[0].sections[0].elements[3]
                    .config.formula
            ).toBe('{!el_qty} * {!el_price}');
            expect($(el, '.fe-check').textContent).toContain(
                '✓ No syntax errors'
            );
            expect($(el, '.fe-check--ok')).not.toBeNull();
        });

        it('on a Form, asks for a field that is not on the form yet', async () => {
            const el = mount({
                objectFields: [
                    { apiName: 'Amount', label: 'Amount' },
                    { apiName: 'TotalOpportunityQuantity', label: 'Quantity' }
                ]
            });
            await Promise.resolve();
            type(el, 'Qty * TotalOpportunityQuantity');
            await Promise.resolve();
            await check(el);
            expect(checkFormula).not.toHaveBeenCalled();
            expect($(el, '.fe-check').textContent).toContain(
                'Add Quantity to the form first. It can be hidden.'
            );
            // Try it names the same fix, not the engine's spelling note
            expect($(el, '.fe-result').textContent).toContain(
                'Add Quantity to the form first.'
            );
            expect($(el, '.fe-check--bad')).not.toBeNull();
        });

        it('shows what Salesforce says', async () => {
            checkFormula.mockResolvedValue({
                text: 'Salesforce says: bad',
                code: 'FORMULA'
            });
            const el = mount();
            await check(el);
            expect($(el, '.fe-check').textContent).toContain(
                'Salesforce says: bad'
            );
            expect($(el, '.fe-check--bad')).not.toBeNull();
        });

        it('shows a problem the server found before Salesforce', async () => {
            checkFormula.mockResolvedValue({
                text: 'REGEX needs a fixed pattern.',
                code: 'FORMULA'
            });
            const el = mount();
            await check(el);
            expect($(el, '.fe-check').textContent).toContain(
                'REGEX needs a fixed pattern.'
            );
        });

        it('shows the message when the call fails', async () => {
            checkFormula.mockRejectedValue({ body: { message: 'Boom' } });
            const el = mount();
            await check(el);
            expect($(el, '.fe-check').textContent).toContain('Boom');
            expect($(el, '.fe-check--bad')).not.toBeNull();
        });

        it('asks for a formula when the box is empty', async () => {
            const el = mount();
            type(el, '   ');
            await check(el);
            expect(checkFormula).not.toHaveBeenCalled();
            expect($(el, '.fe-check').textContent).toContain(
                'Write a formula first.'
            );
        });

        it('drops an answer that arrives after the text changed', async () => {
            let resolve;
            checkFormula.mockReturnValue(
                new Promise((r) => {
                    resolve = r;
                })
            );
            const el = mount();
            $(el, '.fe-check-button').click();
            await Promise.resolve();
            type(el, 'Qty + 1');
            resolve({ text: 'Salesforce says: stale', code: 'FORMULA' });
            await flushPromises();
            expect($(el, '.fe-check').textContent).not.toContain('stale');
            expect($(el, '.fe-check--idle')).not.toBeNull();
        });
    });

    describe('Insert question', () => {
        it('lists the other questions, not itself', () => {
            const el = mount();
            const labels = $$(
                el,
                '.fe-insert-question lightning-menu-item'
            ).map((i) => i.label);
            // the name it inserts is on the item, so the author can match them
            expect(labels).toEqual([
                'Quantity · Number · Qty',
                'Price · Currency · Price',
                'Ticket type · Choice · Ticket_Type'
            ]);
        });

        it('inserts the name of the chosen question', () => {
            const el = mount();
            const menu = $(el, '.fe-insert-question');
            menu.dispatchEvent(
                new CustomEvent('select', { detail: { value: 'Ticket_Type' } })
            );
            // no caret was placed in the box, so it lands where the cursor is
            expect($(el, 'textarea').value).toContain('Ticket_Type');
        });

        it('inserts at the caret and tells the host', () => {
            const el = mount();
            const handler = jest.fn();
            el.addEventListener('formulachange', handler);
            const box = type(el, 'Qty * Price');
            handler.mockClear();
            box.setSelectionRange(3, 3);
            $(el, '.fe-insert-question').dispatchEvent(
                new CustomEvent('select', { detail: { value: 'Ticket_Type' } })
            );
            expect(box.value).toBe('QtyTicket_Type * Price');
            expect(handler.mock.calls[0][0].detail.value).toBe(
                'QtyTicket_Type * Price'
            );
        });

        it('puts spaces round an operator', () => {
            const el = mount();
            type(el, 'Qty');
            const box = $(el, 'textarea');
            box.setSelectionRange(3, 3);
            $(el, '.fe-insert-operator').dispatchEvent(
                new CustomEvent('select', { detail: { value: '+' } })
            );
            expect(box.value).toBe('Qty + ');
        });
    });

    describe('function list', () => {
        const selected = (el) =>
            $$(el, '[role="option"]').find(
                (o) => o.getAttribute('aria-selected') === 'true'
            );

        it('starts on IF', () => {
            const el = mount();
            expect(selected(el).dataset.name).toBe('IF');
        });

        it('selects a function on click', async () => {
            const el = mount();
            const row = $$(el, '[role="option"]').find(
                (o) => o.dataset.name === 'MAX'
            );
            row.click();
            await Promise.resolve();
            expect(selected(el).dataset.name).toBe('MAX');
            expect($(el, '.fe-syntax').textContent).toContain('MAX(');
        });

        it('moves with the arrow keys', async () => {
            const el = mount();
            const names = $$(el, '[role="option"]').map((o) => o.dataset.name);
            const at = names.indexOf('IF');
            $(el, '[role="listbox"]').dispatchEvent(
                new KeyboardEvent('keydown', {
                    key: 'ArrowDown',
                    bubbles: true
                })
            );
            await Promise.resolve();
            expect(selected(el).dataset.name).toBe(names[at + 1]);
            $(el, '[role="listbox"]').dispatchEvent(
                new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })
            );
            await Promise.resolve();
            expect(selected(el).dataset.name).toBe('IF');
        });

        it('inserts the selected function with the caret inside', () => {
            const el = mount();
            type(el, '');
            $(el, '.fe-insert-function').click();
            const box = $(el, 'textarea');
            expect(box.value).toBe('IF()');
            expect(box.selectionStart).toBe(3);
        });

        it('inserts on Enter', () => {
            const el = mount();
            type(el, '');
            $(el, '[role="listbox"]').dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
            );
            expect($(el, 'textarea').value).toBe('IF()');
        });

        it('narrows to a category', async () => {
            const el = mount();
            $(el, '.fe-category').dispatchEvent(
                new CustomEvent('change', { detail: { value: 'math' } })
            );
            await Promise.resolve();
            const names = $$(el, '[role="option"]').map((o) => o.dataset.name);
            expect(names).toContain('ROUND');
            expect(names).not.toContain('IF');
            expect(selected(el).dataset.name).toBe(names[0]);
        });
    });

    describe('Try it', () => {
        const result = (el) => $(el, '.fe-value').textContent;

        it('starts from the preview answers', () => {
            const el = mount();
            expect(result(el)).toBe('7.00');
            expect($(el, '.fe-result').textContent).toContain(
                'Number result, 2 decimal places'
            );
        });

        it('shows one test input per question read', () => {
            const el = mount();
            const inputs = $$(el, '.fe-try-cell lightning-input');
            expect(inputs.map((i) => i.dataset.id)).toEqual([
                'el_qty',
                'el_price'
            ]);
            expect(inputs[0].value).toBe('2');
        });

        it('works the answer out again when a test value changes', async () => {
            const el = mount();
            const qty = $(el, '[data-id="el_qty"]');
            qty.dispatchEvent(
                new CustomEvent('change', { detail: { value: '4' } })
            );
            await Promise.resolve();
            expect(result(el)).toBe('14.00');
        });

        it('follows another calculated answer back to its questions and shows it read-only (mock inputsOf)', async () => {
            const spec = makeSpec();
            const elements = spec.pages[0].sections[0].elements;
            elements[1] = {
                id: 'el_price',
                type: 'formula',
                label: 'Ticket price',
                formulaName: 'Price',
                config: {
                    resultType: 'currency',
                    decimals: 2,
                    formula: 'IF(ISPICKVAL({!el_type}, "child"), 20, 45)',
                    showOnForm: false
                }
            };
            const el = mount({
                spec,
                previewAnswers: { el_qty: '2', el_type: 'adult' }
            });
            expect(result(el)).toBe('90.00');
            // the helper's own question is offered; the helper is not typed into
            expect(
                $(el, 'lightning-combobox[data-id="el_type"]')
            ).not.toBeNull();
            expect($(el, '[data-id="el_price"]')).toBeNull();
            expect($(el, '.fe-calc-ref').textContent).toContain('45.00');

            const type = $(el, 'lightning-combobox[data-id="el_type"]');
            type.dispatchEvent(
                new CustomEvent('change', { detail: { value: 'child' } })
            );
            await Promise.resolve();
            expect(result(el)).toBe('40.00');
            expect($(el, '.fe-calc-ref').textContent).toContain('20.00');
        });

        it("names the operator, not the engine's function, in an error", async () => {
            const el = mount();
            type(el, 'Qty + "x"');
            await Promise.resolve();
            const note = [
                ...el.shadowRoot.querySelectorAll('.fe-result .fe-help')
            ]
                .map((p) => p.textContent)
                .join(' ');
            expect(note).toContain("operator '+'");
            expect(note).not.toContain('ADD()');
        });

        it('shows #Error! for a divide by zero', async () => {
            const el = mount();
            type(el, 'Qty / 0');
            await Promise.resolve();
            expect(result(el)).toBe('#Error!');
            expect($(el, '.fe-value--error')).not.toBeNull();
        });

        it('shows a dash with no formula', async () => {
            const el = mount();
            type(el, '');
            await Promise.resolve();
            expect(result(el)).toBe('—');
        });

        it('offers a choice list for a single choice', async () => {
            const el = mount();
            type(el, 'IF(ISPICKVAL(Ticket_Type, "adult"), 10, 5)');
            await Promise.resolve();
            const combo = $(el, 'lightning-combobox[data-id="el_type"]');
            expect(combo).not.toBeNull();
            expect(combo.options.map((o) => o.value)).toEqual([
                '',
                'adult',
                'child'
            ]);
            combo.dispatchEvent(
                new CustomEvent('change', { detail: { value: 'adult' } })
            );
            await Promise.resolve();
            expect(result(el)).toBe('10.00');
        });
    });
});
