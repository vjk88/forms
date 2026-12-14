import { createElement } from 'lwc';
import FinalFormViewer from 'c/finalFormViewer';
import getSpecEnvelope from '@salesforce/apex/FinalRuntimeController.getSpecEnvelope';

jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));
jest.mock(
    '@salesforce/apex/FinalRuntimeController.getSpecEnvelope',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const formula = (id, label, text, config = {}) => ({
    id,
    type: 'formula',
    binding: null,
    label,
    formulaName: id.replace('el_', ''),
    config: {
        resultType: 'number',
        decimals: 2,
        blanks: 'zero',
        showOnForm: true,
        formula: text,
        ...config
    }
});

const SPEC = (type = 'freeform', extra = []) => ({
    specVersion: 1,
    form: { name: 'Calc', type },
    layout: { type: 'scroll', options: {} },
    header: { style: 'none' },
    theme: null,
    settings: { completion: { mode: 'screen' } },
    submit: { label: 'Send' },
    pages: [
        {
            id: 'pg_1',
            name: 'One',
            sections: [
                {
                    id: 'sec_1',
                    title: 'S',
                    style: 'plain',
                    columns: 1,
                    elements: [
                        {
                            id: 'el_qty',
                            type: 'field',
                            label: 'Qty',
                            config: { inputType: 'number' },
                            render: { inputType: 'number' }
                        },
                        {
                            id: 'el_price',
                            type: 'field',
                            label: 'Price',
                            config: { inputType: 'number' },
                            render: { inputType: 'number' }
                        },
                        formula(
                            'el_total',
                            'Grand total',
                            '{!el_qty} * {!el_price}',
                            {
                                resultType: 'number',
                                decimals: 2
                            }
                        ),
                        formula('el_help', 'Secret helper', '{!el_qty} + 1', {
                            showOnForm: false
                        }),
                        ...extra
                    ]
                }
            ]
        }
    ]
});

const flush = () => new Promise((r) => setTimeout(r, 0));

function deepQueryAll(root, selector, acc = []) {
    acc.push(...root.querySelectorAll(selector));
    for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) deepQueryAll(el.shadowRoot, selector, acc);
    }
    return acc;
}
const deepQuery = (root, selector) => deepQueryAll(root, selector)[0] || null;

function typeInto(el, label, value) {
    const input = deepQueryAll(el.shadowRoot, 'lightning-input').find(
        (i) => i.label === label
    );
    if (!input) throw new Error(`no input labelled "${label}"`);
    input.value = value;
    input.type = 'text';
    input.dispatchEvent(new CustomEvent('change'));
}

const totalText = (el) => {
    const p = deepQueryAll(el.shadowRoot, 'p.field-calc-value');
    // the value without the visually hidden label that names it
    return p.length ? p[0].lastChild.textContent.trim() : null;
};

async function mount(spec, props = {}) {
    getSpecEnvelope.mockResolvedValue({
        versionId: 'a0Vserved',
        spec: JSON.stringify(spec)
    });
    const el = createElement('c-final-form-viewer', { is: FinalFormViewer });
    el.versionId = 'a0Vx';
    el.delegateSubmit = true;
    Object.assign(el, props);
    el.payloads = [];
    el.addEventListener('submitrequest', (e) =>
        el.payloads.push(e.detail.payload)
    );
    document.body.appendChild(el);
    await flush();
    await flush();
    return el;
}

async function submit(el) {
    deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
        new CustomEvent('submit')
    );
    await flush();
    await flush();
}

describe('c-final-form-viewer calculated answers (#78)', () => {
    afterEach(() => {
        jest.useRealTimers();
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
    });

    it('draws the shown Total with its value and never draws the helper', async () => {
        const el = await mount(SPEC());
        typeInto(el, 'Qty', '2');
        typeInto(el, 'Price', '3.5');
        await new Promise((r) => setTimeout(r, 200));
        await flush();
        expect(totalText(el)).toBe('7.00');
        expect(deepQueryAll(el.shadowRoot, 'p.field-calc-value')).toHaveLength(
            1
        );
        expect(el.shadowRoot.textContent).not.toContain('Secret helper');
        const labels = deepQueryAll(el.shadowRoot, 'c-final-element-renderer');
        expect(labels.some((r) => r.element.id === 'el_help')).toBe(false);
    });

    it('waits 150 ms after typing before the Total changes', async () => {
        const el = await mount(SPEC());
        jest.useFakeTimers(); // after mount: its flush waits on a real timer
        // helper: flush microtasks under fake timers
        const tick = () =>
            Promise.resolve()
                .then(() => Promise.resolve())
                .then(() => Promise.resolve())
                .then(() => Promise.resolve());
        typeInto(el, 'Qty', '2');
        typeInto(el, 'Price', '3');
        jest.advanceTimersByTime(150);
        await tick();
        expect(totalText(el)).toBe('6.00');

        typeInto(el, 'Qty', '4');
        await tick();
        jest.advanceTimersByTime(149);
        await tick();
        expect(totalText(el)).toBe('6.00');
        jest.advanceTimersByTime(1);
        await tick();
        expect(totalText(el)).toBe('12.00');
    });

    it('Freeform submit sends calculated for both ids and keeps formulas out of answers', async () => {
        const el = await mount(SPEC());
        typeInto(el, 'Qty', '2');
        typeInto(el, 'Price', '3');
        await flush();
        await submit(el);
        const p = el.payloads[0];
        expect(Object.keys(p.calculated).sort()).toEqual([
            'el_help',
            'el_total'
        ]);
        expect(p.calculated.el_total).toBe(6);
        expect(p.calculated.el_help).toBe(3);
        expect('el_total' in p.answers).toBe(false);
        expect('el_help' in p.answers).toBe(false);
    });

    it('a Forms spec sends no calculated key', async () => {
        const el = await mount(SPEC('form'));
        typeInto(el, 'Qty', '2');
        await flush();
        await submit(el);
        expect(el.payloads).toHaveLength(1);
        expect('calculated' in el.payloads[0]).toBe(false);
    });

    it('a rule reading the Total shows a question once Total > 10', async () => {
        const gated = {
            id: 'el_big',
            type: 'field',
            label: 'Big order note',
            render: { inputType: 'text' },
            visibility: {
                action: 'show',
                logic: 'all',
                rules: [
                    { source: 'el_total', operator: 'greaterThan', value: '10' }
                ]
            }
        };
        const el = await mount(SPEC('freeform', [gated]));
        const has = () =>
            deepQueryAll(el.shadowRoot, 'lightning-input').some(
                (i) => i.label === 'Big order note'
            );
        expect(has()).toBe(false);
        typeInto(el, 'Qty', '4');
        typeInto(el, 'Price', '5');
        await new Promise((r) => setTimeout(r, 200));
        await flush();
        expect(has()).toBe(true);
        typeInto(el, 'Qty', '1');
        await new Promise((r) => setTimeout(r, 200));
        await flush();
        expect(has()).toBe(false);
    });

    it('preserve-preview dispatches previewvalues with answers and calculated', async () => {
        const seen = [];
        getSpecEnvelope.mockResolvedValue({
            versionId: 'a0Vserved',
            spec: JSON.stringify(SPEC())
        });
        const el = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        el.versionId = 'a0Vx';
        el.preservePreview = true;
        el.addEventListener('previewvalues', (e) => seen.push(e.detail));
        document.body.appendChild(el);
        await flush();
        await flush();
        expect(seen.length).toBeGreaterThan(0);
        typeInto(el, 'Qty', '2');
        typeInto(el, 'Price', '3');
        await new Promise((r) => setTimeout(r, 200));
        await flush();
        const last = seen[seen.length - 1];
        expect(last.answers.el_qty).toBeDefined();
        expect(last.calculated.el_total.value).toBe(6);
    });
});
