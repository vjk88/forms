import { createElement } from 'lwc';
import FinalFormViewer from 'c/finalFormViewer';

jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));

// F8 gating: pageValidity is the engine's truth, Next/Submit deny on invalid
// pages, and denial REVEALS the failures inline (before that, quiet).
const SPEC = {
    specVersion: 1,
    form: { name: 'Gated' },
    layout: { type: 'stepper', options: { navigation: 'gated' } },
    header: { style: 'none' },
    theme: null,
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
                            id: 'el_email',
                            type: 'field',
                            label: 'Email',
                            required: true,
                            render: { inputType: 'text' },
                            validation: [
                                {
                                    type: 'required',
                                    message: 'Email is required.'
                                }
                            ]
                        }
                    ]
                }
            ]
        },
        {
            id: 'pg_2',
            name: 'Two',
            sections: [
                {
                    id: 'sec_2',
                    title: 'T',
                    style: 'plain',
                    columns: 1,
                    elements: [
                        {
                            id: 'el_notes',
                            type: 'field',
                            label: 'Notes',
                            render: { inputType: 'text' }
                        }
                    ]
                }
            ]
        }
    ]
};

const flush = () => new Promise((r) => setTimeout(r, 0));

function deepQuery(root, selector) {
    const direct = root.querySelector(selector);
    if (direct) {
        return direct;
    }
    for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) {
            const found = deepQuery(el.shadowRoot, selector);
            if (found) {
                return found;
            }
        }
    }
    return null;
}

async function mount(spec = SPEC) {
    const el = createElement('c-final-form-viewer', { is: FinalFormViewer });
    el.spec = JSON.parse(JSON.stringify(spec));
    document.body.appendChild(el);
    await flush();
    await flush();
    return el;
}

const type = (el, value) => {
    const input = deepQuery(el.shadowRoot, 'lightning-input');
    input.value = value;
    input.type = 'text';
    input.dispatchEvent(new CustomEvent('change'));
};

describe('c-final-form-viewer gating (F8)', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('Next denies on an invalid page, reveals the failure, and advances once fixed', async () => {
        const el = await mount();
        const bar = deepQuery(el.shadowRoot, 'c-final-submit-bar');

        // quiet before any attempt — no premature red
        expect(deepQuery(el.shadowRoot, '.field-error')).toBeNull();

        bar.dispatchEvent(new CustomEvent('next'));
        await flush();
        // still on page 1 (its field is still rendered), failure now inline
        expect(deepQuery(el.shadowRoot, '.field-error').textContent).toBe(
            'Email is required.'
        );

        type(el, 'a@b.co');
        await flush();
        // errors live-update once revealed
        expect(deepQuery(el.shadowRoot, '.field-error')).toBeNull();

        const bar2 = deepQuery(el.shadowRoot, 'c-final-submit-bar');
        bar2.dispatchEvent(new CustomEvent('next'));
        await flush();
        // page 2's field renders now
        expect(
            deepQuery(el.shadowRoot, 'c-final-element-renderer').element.label
        ).toBe('Notes');
    });

    it('typed answers survive Back — remounted native inputs rehydrate from the store', async () => {
        const el = await mount();
        type(el, 'a@b.co');
        await flush();
        deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('next')
        );
        await flush();
        // page 2 mounted — page 1's input is GONE from the DOM
        expect(
            deepQuery(el.shadowRoot, 'c-final-element-renderer').element.label
        ).toBe('Notes');

        deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('back')
        );
        await flush();
        // pre-fix: the remounted lightning-input rendered BLANK while the
        // answers store still held (and would submit) the typed value
        expect(deepQuery(el.shadowRoot, 'lightning-input').value).toBe(
            'a@b.co'
        );
    });

    it('Submit validates every page: jumps to the first invalid one instead of completing', async () => {
        const el = await mount();
        const bar = deepQuery(el.shadowRoot, 'c-final-submit-bar');
        bar.dispatchEvent(new CustomEvent('submit'));
        await flush();

        expect(deepQuery(el.shadowRoot, 'c-final-after-submit')).toBeNull();
        expect(deepQuery(el.shadowRoot, '.field-error')).not.toBeNull();

        type(el, 'a@b.co');
        await flush();
        const bar2 = deepQuery(el.shadowRoot, 'c-final-submit-bar');
        bar2.dispatchEvent(new CustomEvent('submit'));
        await flush();
        expect(deepQuery(el.shadowRoot, 'c-final-after-submit')).not.toBeNull();
        expect(deepQuery(el.shadowRoot, '.viewer-empty')).toBeNull();
    });

    it('gated stepper locks steps past the first invalid page (real pageValidity)', async () => {
        const el = await mount();
        const step2 = deepQuery(el.shadowRoot, '.step-btn[disabled]');
        expect(step2).not.toBeNull();
        expect(step2.textContent).toContain('Two');

        type(el, 'a@b.co');
        await flush();
        expect(deepQuery(el.shadowRoot, '.step-btn[disabled]')).toBeNull();
    });

    it('can render no Stepper pages on a plain link when every page requires a linked record', async () => {
        const visibility = {
            action: 'show',
            logic: 'all',
            rules: [{ source: 'record:Name', operator: 'isNotBlank' }]
        };
        const el = await mount({
            ...SPEC,
            pages: SPEC.pages.map((page) => ({ ...page, visibility }))
        });

        expect(deepQuery(el.shadowRoot, '.page-panel')).toBeNull();
        expect(deepQuery(el.shadowRoot, '.step-count')).toBeNull();
        const status = deepQuery(el.shadowRoot, '.viewer-empty');
        expect(status.getAttribute('role')).toBe('status');
        expect(status.textContent.trim()).toBe('No questions apply');
        expect(deepQuery(el.shadowRoot, 'c-final-submit-bar').showSubmit).toBe(
            false
        );
    });

    it('revealed errors stay on THEIR page when a rule hides an earlier page (identity, not index)', async () => {
        // A (rule-hidden by toggle) · B (toggle + required email) · C (required last)
        const spec = {
            ...JSON.parse(JSON.stringify(SPEC)),
            pages: [
                {
                    id: 'pg_a',
                    name: 'A',
                    visibility: {
                        action: 'show',
                        logic: 'all',
                        rules: [
                            {
                                source: 'el_toggle',
                                operator: 'notEquals',
                                value: 'hide'
                            }
                        ]
                    },
                    sections: [
                        {
                            id: 'sec_a',
                            style: 'plain',
                            columns: 1,
                            elements: [
                                {
                                    id: 'el_a',
                                    type: 'field',
                                    label: 'A field',
                                    render: { inputType: 'text' }
                                }
                            ]
                        }
                    ]
                },
                {
                    id: 'pg_b',
                    name: 'B',
                    sections: [
                        {
                            id: 'sec_b',
                            style: 'plain',
                            columns: 1,
                            elements: [
                                {
                                    id: 'el_toggle',
                                    type: 'field',
                                    label: 'Toggle',
                                    render: { inputType: 'text' }
                                },
                                {
                                    id: 'el_email',
                                    type: 'field',
                                    label: 'Email',
                                    required: true,
                                    render: { inputType: 'text' },
                                    validation: [
                                        {
                                            type: 'required',
                                            message: 'Email is required.'
                                        }
                                    ]
                                }
                            ]
                        }
                    ]
                },
                {
                    id: 'pg_c',
                    name: 'C',
                    sections: [
                        {
                            id: 'sec_c',
                            style: 'plain',
                            columns: 1,
                            elements: [
                                {
                                    id: 'el_last',
                                    type: 'field',
                                    label: 'Last',
                                    required: true,
                                    render: { inputType: 'text' },
                                    validation: [
                                        {
                                            type: 'required',
                                            message: 'Last is required.'
                                        }
                                    ]
                                }
                            ]
                        }
                    ]
                }
            ]
        };
        const el = await mount(spec);

        // A → B
        deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('next')
        );
        await flush();
        // blocked Next on B reveals B's failure
        deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('next')
        );
        await flush();
        expect(deepQuery(el.shadowRoot, '.field-error').textContent).toBe(
            'Email is required.'
        );

        // typing 'hide' into the toggle hides page A — the visible list
        // renumbers ([B, C]) but the view must STAY on B (identity, not
        // index) with its revealed failure still showing. Pre-fix the view
        // silently jumped to C (and, before #190, decorated it with a
        // phantom "Last is required.").
        type(el, 'hide');
        await flush();
        expect(
            deepQuery(el.shadowRoot, 'c-final-element-renderer').element.label
        ).toBe('Toggle');
        expect(deepQuery(el.shadowRoot, '.field-error').textContent).toBe(
            'Email is required.'
        );
    });

    it('specs without validation stay all-valid (no gating, no errors possible)', async () => {
        const plain = JSON.parse(JSON.stringify(SPEC));
        plain.pages[0].sections[0].elements[0].validation = [];
        plain.pages[0].sections[0].elements[0].required = false;
        const el = await mount(plain);
        const bar = deepQuery(el.shadowRoot, 'c-final-submit-bar');
        bar.dispatchEvent(new CustomEvent('next'));
        await flush();
        expect(
            deepQuery(el.shadowRoot, 'c-final-element-renderer').element.label
        ).toBe('Notes');
    });
});
