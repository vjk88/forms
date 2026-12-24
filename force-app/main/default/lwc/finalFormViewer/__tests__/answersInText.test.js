import { createElement } from 'lwc';
import FinalFormViewer from 'c/finalFormViewer';
import getSpecEnvelope from '@salesforce/apex/FinalRuntimeController.getSpecEnvelope';
import recordNames from '@salesforce/apex/FinalLookupController.recordNames';

jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));
jest.mock(
    '@salesforce/apex/FinalRuntimeController.getSpecEnvelope',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalLookupController.recordNames',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const field = (id, label, inputType, more = {}) => ({
    id,
    type: 'field',
    label,
    config: { inputType, ...(more.config || {}) },
    render: { inputType },
    ...(more.visibility ? { visibility: more.visibility } : {})
});

const SPEC = (html, more = {}) => ({
    specVersion: 1,
    form: { name: 'Texts', type: 'freeform' },
    layout: { type: 'scroll', options: {} },
    header: { style: 'none' },
    theme: null,
    settings: {},
    submit: { label: 'Send' },
    pages: [
        {
            id: 'pg_1',
            name: 'One',
            sections: [
                {
                    id: 'sec_1',
                    title: 'S',
                    columns: 1,
                    elements: [
                        field('el_name', 'First name', 'text'),
                        field('el_qty', 'Quantity', 'number'),
                        field('el_vip', 'Guest name', 'text', {
                            visibility: {
                                action: 'show',
                                logic: 'all',
                                rules: [
                                    {
                                        source: 'el_name',
                                        operator: 'equals',
                                        value: 'VIP'
                                    }
                                ]
                            }
                        }),
                        field('el_who', 'Contact', 'reference', {
                            config: { referenceTo: 'Contact' }
                        }),
                        {
                            id: 'el_total',
                            type: 'formula',
                            label: 'Total',
                            formulaName: 'Total',
                            config: {
                                formula: '{!el_qty} * 125',
                                resultType: 'currency',
                                decimals: 2,
                                blanks: 'blank',
                                showOnForm: true
                            }
                        },
                        {
                            id: 'el_text',
                            type: 'richText',
                            label: 'Summary',
                            config: { html }
                        }
                    ]
                }
            ]
        }
    ],
    ...more
});

const flush = () => new Promise((r) => setTimeout(r, 0));

function deepQueryAll(root, selector, acc = []) {
    acc.push(...root.querySelectorAll(selector));
    for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) deepQueryAll(el.shadowRoot, selector, acc);
    }
    return acc;
}

async function mount(spec, props = {}) {
    getSpecEnvelope.mockResolvedValue({
        versionId: 'a0Vserved',
        spec: JSON.stringify(spec)
    });
    const el = createElement('c-final-form-viewer', { is: FinalFormViewer });
    el.versionId = 'a0Vx';
    Object.assign(el, props);
    document.body.appendChild(el);
    await flush();
    await flush();
    return el;
}

const shown = (el) =>
    deepQueryAll(
        el.shadowRoot,
        '.block-richtext lightning-formatted-rich-text'
    )[0];

async function answer(el, elementId, value, label) {
    deepQueryAll(el.shadowRoot, 'c-final-element-renderer')
        .find((r) => r.element.id === elementId)
        .dispatchEvent(
            new CustomEvent('valuechange', {
                detail: { elementId, value, ...(label ? { label } : {}) }
            })
        );
    // a calculated answer waits for typing to pause
    await new Promise((r) => setTimeout(r, 170));
}

describe('answers inside text (#80)', () => {
    afterEach(() => {
        document.body.replaceChildren();
        jest.clearAllMocks();
    });

    it('fills in as the person types, calculated answers included', async () => {
        const el = await mount(
            SPEC('<p>Thanks, {!el_name|there}! That is {!el_total|free}.</p>')
        );
        expect(shown(el).value).toBe('<p>Thanks, there! That is free.</p>');
        await answer(el, 'el_name', '<b>Sarah</b>');
        await answer(el, 'el_qty', 2);
        expect(shown(el).value).toBe(
            '<p>Thanks, &lt;b&gt;Sarah&lt;/b&gt;! That is $250.00.</p>'
        );
        expect(shown(el).disableLinkify).toBe(true);
    });

    it('leaves text without answers as it was', async () => {
        const el = await mount(SPEC('<p>See www.acme.com {braces}</p>'));
        expect(shown(el).value).toBe('<p>See www.acme.com {braces}</p>');
        expect(shown(el).disableLinkify).toBeFalsy();
    });

    it('a question a rule hides has no answer', async () => {
        const el = await mount(SPEC('<p>{!el_vip|nobody}</p>'));
        await answer(el, 'el_name', 'VIP');
        await answer(el, 'el_vip', 'Ann');
        expect(shown(el).value).toBe('<p>Ann</p>');
        await answer(el, 'el_name', 'Bob');
        expect(shown(el).value).toBe('<p>nobody</p>');
    });

    it('shows a picked record’s name, never its id', async () => {
        const el = await mount(SPEC('<p>{!el_who|someone}</p>'));
        await answer(el, 'el_who', '003000000000001AAA', 'Sarah Lee');
        expect(shown(el).value).toBe('<p>Sarah Lee</p>');
        expect(recordNames).not.toHaveBeenCalled();

        // Salesforce's own lookup field gives only the id
        recordNames.mockResolvedValue({ '003000000000002AAA': 'Ann Ray' });
        await answer(el, 'el_who', '003000000000002AAA');
        await flush();
        expect(recordNames).toHaveBeenCalledTimes(1);
        expect(shown(el).value).toBe('<p>Ann Ray</p>');

        recordNames.mockRejectedValue(new Error('no'));
        await answer(el, 'el_who', '003000000000003AAA');
        await flush();
        expect(shown(el).value).toBe('<p>someone</p>');
    });

    it('the thank-you title and message use the answers just sent', async () => {
        const spec = SPEC('<p>Hi</p>', {
            settings: {
                completion: {
                    mode: 'screen',
                    title: 'Thanks, {!el_name|there}!',
                    message: '<p>We saved {!el_total}.</p>'
                }
            }
        });
        const el = await mount(spec, { delegateSubmit: true });
        await answer(el, 'el_name', 'Sarah <i>');
        await answer(el, 'el_qty', 2);
        deepQueryAll(el.shadowRoot, 'c-final-submit-bar')[0].dispatchEvent(
            new CustomEvent('submit')
        );
        await flush();
        el.completeSubmit({ submissionId: 'a0S' });
        await flush();
        const done = deepQueryAll(el.shadowRoot, 'c-final-after-submit')[0];
        expect(done.config.title).toBe('Thanks, Sarah <i>!');
        expect(done.config.message).toBe('<p>We saved $250.00.</p>');
        expect(
            done.shadowRoot.querySelector('lightning-formatted-rich-text')
                .disableLinkify
        ).toBe(true);
    });

    it('a deleted question shows the backup words', async () => {
        const el = await mount(SPEC('<p>Hi {!el_gone|you}{!el_gone2}</p>'));
        expect(shown(el).value).toBe('<p>Hi you</p>');
    });
});
