import { createElement } from 'lwc';
import FinalPropertyPanel from 'c/finalPropertyPanel';

jest.mock(
    '@salesforce/apex/FinalStudioController.describeFields',
    () => {
        const {
            createApexTestWireAdapter
        } = require('@salesforce/sfdx-lwc-jest');
        return { default: createApexTestWireAdapter(jest.fn()) };
    },
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalLookupController.listLookupObjects',
    () => ({ default: jest.fn(() => Promise.resolve([])) }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalAssetController.uploadImage',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalAssetController.deleteImage',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const flush = () => Promise.resolve();

const CONTEXT = {
    questions: [
        { id: 'el_qty', label: 'Qty', name: 'Qty', kind: 'number' },
        { id: 'el_price', label: 'Price', name: 'Price', kind: 'currency' }
    ],
    taken: ['qty', 'price'],
    calculated: { el_total: { status: 'value', value: 7, raw: 7 } }
};

function formulaNode(extra = {}) {
    return {
        id: 'el_total',
        type: 'formula',
        label: 'Total',
        formulaName: 'Total',
        config: {
            resultType: 'number',
            decimals: 2,
            blanks: 'zero',
            formula: '{!el_qty} * {!el_price}',
            showOnForm: true,
            ...(extra.config || {})
        },
        ...Object.fromEntries(
            Object.entries(extra).filter(([k]) => k !== 'config')
        )
    };
}

function mount(props = {}) {
    const el = createElement('c-final-property-panel', {
        is: FinalPropertyPanel
    });
    Object.assign(el, {
        node: formulaNode(),
        kind: 'element',
        formType: 'freeform',
        formulaContext: CONTEXT,
        ...props
    });
    document.body.appendChild(el);
    return el;
}

const $ = (el, sel) => el.shadowRoot.querySelector(sel);
const $$ = (el, sel) => [...el.shadowRoot.querySelectorAll(sel)];

/** Record the events the panel emits, by name. */
function listen(el, ...names) {
    const seen = {};
    for (const name of names) {
        seen[name] = [];
        el.addEventListener(name, (e) => seen[name].push(e.detail));
    }
    return seen;
}

const byLabel = (el, label) =>
    $$(el, 'lightning-input, lightning-combobox').find(
        (i) => i.label === label
    );

const hasGroup = (el, title) =>
    $$(el, '.pp-grouptitle').some((h) => h.textContent.trim() === title);

describe('finalPropertyPanel calculated answer inspector (#78)', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    describe('the formula', () => {
        it('shows the formula with names', () => {
            const el = mount();
            expect($(el, '.pp-formula').textContent).toBe('Qty * Price');
        });

        it('shows no formula box when there is none', () => {
            const el = mount({
                node: formulaNode({ config: { formula: '' } })
            });
            expect($(el, '.pp-formula')).toBeNull();
            expect($(el, '[role="status"]').textContent).toContain(
                'No formula yet.'
            );
        });

        it('says the syntax is fine', () => {
            const el = mount();
            expect($(el, '.pp-formula-status--ok').textContent).toContain(
                '✓ No syntax errors'
            );
        });

        it('says when it reads a question that is gone', () => {
            const el = mount({
                node: formulaNode({
                    config: { formula: '{!el_gone} * 2' }
                })
            });
            expect($(el, '.pp-formula-status--bad').textContent).toContain(
                'no longer on the form'
            );
        });

        it('shows the preview result', () => {
            const el = mount();
            expect($(el, '.pp-result-value').textContent).toBe('7.00');
        });

        it('shows #Error! and a dash for an error and for no result', async () => {
            const el = mount({
                formulaContext: {
                    ...CONTEXT,
                    calculated: { el_total: { status: 'error' } }
                }
            });
            expect($(el, '.pp-result-value--error').textContent).toBe(
                '#Error!'
            );
            el.formulaContext = { ...CONTEXT, calculated: {} };
            await flush();
            expect($(el, '.pp-result-value').textContent).toBe('—');
        });

        it('asks the Studio to open the editor', () => {
            const el = mount();
            const seen = listen(el, 'editformula');
            $(el, '.pp-edit-formula').click();
            expect(seen.editformula).toEqual([{ id: 'el_total' }]);
        });
    });

    describe('result type and showing it', () => {
        it('changes the result type and drops a score it can no longer be', () => {
            const el = mount({
                formType: 'survey',
                node: formulaNode({
                    analytics: { role: 'score', scaleMin: 0, scaleMax: 100 }
                })
            });
            const seen = listen(el, 'configchange', 'propchange');
            byLabel(el, 'Result type').dispatchEvent(
                new CustomEvent('change', { detail: { value: 'text' } })
            );
            expect(seen.configchange).toEqual([
                { patch: { resultType: 'text' } }
            ]);
            expect(seen.propchange).toEqual([{ patch: { analytics: null } }]);
        });

        it('leaves analytics alone when the node has none', () => {
            const el = mount();
            const seen = listen(el, 'configchange', 'propchange');
            byLabel(el, 'Result type').dispatchEvent(
                new CustomEvent('change', { detail: { value: 'text' } })
            );
            expect(seen.configchange).toHaveLength(1);
            expect(seen.propchange).toEqual([]);
        });

        it('keeps analytics when the new type is still a number', () => {
            const el = mount({
                formType: 'survey',
                node: formulaNode({ analytics: { role: 'score' } })
            });
            const seen = listen(el, 'propchange');
            byLabel(el, 'Result type').dispatchEvent(
                new CustomEvent('change', { detail: { value: 'percent' } })
            );
            expect(seen.propchange).toEqual([]);
        });

        it('only offers decimals and blanks for a number result', async () => {
            const el = mount();
            expect(hasGroup(el, 'Blank answers')).toBe(true);
            expect($(el, 'c-final-button-group')).not.toBeNull();
            el.node = formulaNode({ config: { resultType: 'text' } });
            await flush();
            expect(hasGroup(el, 'Blank answers')).toBe(false);
        });

        it('turning Show on the form off clears the visibility rule', async () => {
            const visibility = {
                all: [{ field: 'el_qty', op: 'eq', value: 1 }]
            };
            const el = mount({ node: formulaNode({ visibility }) });
            expect(hasGroup(el, 'Visibility')).toBe(true);
            const seen = listen(el, 'configchange', 'propchange');
            const toggle = byLabel(el, 'Show on the form');
            toggle.checked = false;
            toggle.dispatchEvent(new CustomEvent('change'));
            expect(seen.configchange).toEqual([
                { patch: { showOnForm: false } }
            ]);
            expect(seen.propchange).toEqual([{ patch: { visibility: null } }]);

            // the Studio writes it, and the panel gets the node back
            el.node = formulaNode({ config: { showOnForm: false } });
            await flush();
            expect(hasGroup(el, 'Visibility')).toBe(false);
        });

        it('turning it off with no rule sends no visibility change', () => {
            const el = mount();
            const seen = listen(el, 'configchange', 'propchange');
            const toggle = byLabel(el, 'Show on the form');
            toggle.checked = false;
            toggle.dispatchEvent(new CustomEvent('change'));
            expect(seen.configchange).toHaveLength(1);
            expect(seen.propchange).toEqual([]);
        });

        it('shows Visibility for a shown calculated answer', () => {
            expect(hasGroup(mount(), 'Visibility')).toBe(true);
        });
    });

    describe('Score', () => {
        it('is offered for a numeric result on a survey', () => {
            const el = mount({ formType: 'survey' });
            expect(hasGroup(el, 'Score')).toBe(true);
        });

        it('is not offered on a Freeform', () => {
            expect(hasGroup(mount({ formType: 'freeform' }), 'Score')).toBe(
                false
            );
        });

        it('is not offered for a text result', () => {
            const el = mount({
                formType: 'survey',
                node: formulaNode({ config: { resultType: 'text' } })
            });
            expect(hasGroup(el, 'Score')).toBe(false);
        });

        it('turns the score on with a 0 to 100 scale', () => {
            const el = mount({ formType: 'survey' });
            const seen = listen(el, 'propchange');
            const toggle = byLabel(el, 'Count in score reports');
            toggle.checked = true;
            toggle.dispatchEvent(new CustomEvent('change'));
            expect(seen.propchange).toEqual([
                {
                    patch: {
                        analytics: { role: 'score', scaleMin: 0, scaleMax: 100 }
                    }
                }
            ]);
        });
    });

    describe('Name in formulas', () => {
        function nameInput(el) {
            const input = $(el, '.pp-formula-name');
            input.setCustomValidity = jest.fn();
            input.reportValidity = jest.fn();
            return input;
        }
        function rename(input, value) {
            input.value = value;
            input.dispatchEvent(new CustomEvent('change'));
        }

        it('shows the current name', () => {
            expect($(mount(), '.pp-formula-name').value).toBe('Total');
        });

        it('refuses a name another question already uses', () => {
            const el = mount();
            const seen = listen(el, 'propchange');
            const input = nameInput(el);
            rename(input, 'QTY');
            expect(input.setCustomValidity).toHaveBeenCalledWith(
                expect.stringMatching(/\S/)
            );
            expect(input.reportValidity).toHaveBeenCalled();
            expect(seen.propchange).toEqual([]);
        });

        it('on a Form, refuses the name of a field on its object', () => {
            const el = mount({
                formType: 'form',
                formulaContext: { ...CONTEXT, objectFields: ['description'] }
            });
            const seen = listen(el, 'propchange');
            const input = nameInput(el);
            rename(input, 'Description');
            expect(input.setCustomValidity).toHaveBeenCalledWith(
                'Description is a field on this form’s object. Choose another name.'
            );
            expect(seen.propchange).toEqual([]);
        });

        it('refuses a name Salesforce would not accept', () => {
            const el = mount();
            const seen = listen(el, 'propchange');
            const input = nameInput(el);
            rename(input, '2 bad name');
            expect(input.setCustomValidity).toHaveBeenCalledWith(
                expect.stringMatching(/\S/)
            );
            expect(seen.propchange).toEqual([]);
        });

        it('saves a good name and clears the complaint', () => {
            const el = mount();
            const seen = listen(el, 'propchange');
            const input = nameInput(el);
            rename(input, '  Grand_Total ');
            expect(input.setCustomValidity).toHaveBeenCalledWith('');
            expect(seen.propchange).toEqual([
                { patch: { formulaName: 'Grand_Total' } }
            ]);
        });

        it('shows on a Freeform number question', () => {
            const el = mount({
                node: {
                    id: 'el_qty',
                    type: 'field',
                    label: 'Qty',
                    formulaName: 'Qty',
                    config: { inputType: 'number' }
                },
                formType: 'freeform'
            });
            const input = $(el, '.pp-formula-name');
            expect(input).not.toBeNull();
            expect(input.value).toBe('Qty');
            expect($(el, '.pp-formula')).toBeNull();
        });

        it('does not show on a Form question', () => {
            const el = mount({
                node: {
                    id: 'el_qty',
                    type: 'field',
                    label: 'Qty',
                    config: { inputType: 'number' }
                },
                formType: 'form'
            });
            expect($(el, '.pp-formula-name')).toBeNull();
        });

        it('does not show on a question a formula cannot read', () => {
            const el = mount({
                node: {
                    id: 'el_addr',
                    type: 'field',
                    label: 'Address',
                    config: { inputType: 'address' }
                },
                formType: 'freeform'
            });
            expect($(el, '.pp-formula-name')).toBeNull();
        });
    });
});
