import { createElement } from 'lwc';
import FinalFormViewer from 'c/finalFormViewer';

jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));

// Review 6-2 (owner ruling): a rule-hidden question keeps its answer in
// memory, but no other rule reads it, so its follow-ups hide down the chain.
const showWhen = (source, value) => ({
    action: 'show',
    logic: 'all',
    rules: [{ source, operator: 'equals', value }]
});
const text = (id, visibility) => ({
    id,
    type: 'field',
    label: id,
    render: { inputType: 'text' },
    ...(visibility ? { visibility } : {})
});
const spec = (elements) => ({
    specVersion: 1,
    form: { name: 'Chain' },
    layout: { type: 'scroll', options: {} },
    header: { style: 'none' },
    theme: null,
    submit: { label: 'Submit' },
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
                    elements
                }
            ]
        }
    ]
});

const flush = () => new Promise((r) => setTimeout(r, 0));

function deepAll(root, tag, out = []) {
    for (const el of root.querySelectorAll('*')) {
        if (el.tagName === tag) {
            out.push(el);
        }
        if (el.shadowRoot) {
            deepAll(el.shadowRoot, tag, out);
        }
    }
    return out;
}
const shownIds = (host) =>
    deepAll(host.shadowRoot, 'C-FINAL-ELEMENT-RENDERER').map(
        (r) => r.element.id
    );

async function type(host, id, value) {
    const r = deepAll(host.shadowRoot, 'C-FINAL-ELEMENT-RENDERER').find(
        (x) => x.element.id === id
    );
    const input = deepAll(r.shadowRoot, 'LIGHTNING-INPUT')[0];
    input.value = value;
    input.type = 'text';
    input.dispatchEvent(new CustomEvent('change'));
    await flush();
}

describe('rules ignore answers of hidden questions', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('hiding a question hides its follow-ups down the chain, and brings them back with their answers', async () => {
        const host = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        host.spec = spec([
            text('el_a'),
            text('el_b', showWhen('el_a', 'on')),
            text('el_c', showWhen('el_b', 'Yes')),
            text('el_d', showWhen('el_c', 'Go'))
        ]);
        document.body.appendChild(host);
        await flush();

        await type(host, 'el_a', 'on');
        await type(host, 'el_b', 'Yes');
        await type(host, 'el_c', 'Go');
        expect(shownIds(host)).toEqual(['el_a', 'el_b', 'el_c', 'el_d']);

        await type(host, 'el_a', 'off');
        expect(shownIds(host)).toEqual(['el_a']);

        await type(host, 'el_a', 'on');
        expect(shownIds(host)).toEqual(['el_a', 'el_b', 'el_c', 'el_d']);
    });

    it('a hidden question counts as blank for "is blank" rules', async () => {
        const host = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        host.spec = spec([
            text('el_a'),
            text('el_b', showWhen('el_a', 'on')),
            text('el_c', {
                action: 'show',
                logic: 'all',
                rules: [{ source: 'el_b', operator: 'isBlank' }]
            })
        ]);
        document.body.appendChild(host);
        await flush();

        await type(host, 'el_a', 'on');
        await type(host, 'el_b', 'filled');
        expect(shownIds(host)).toEqual(['el_a', 'el_b']);

        await type(host, 'el_a', 'off');
        expect(shownIds(host)).toEqual(['el_a', 'el_c']);
    });

    it('two rules that loop on each other settle instead of hanging', async () => {
        const host = createElement('c-final-form-viewer', {
            is: FinalFormViewer
        });
        host.spec = spec([
            text('el_a', {
                action: 'show',
                logic: 'all',
                rules: [{ source: 'el_b', operator: 'isBlank' }]
            }),
            text('el_b', {
                action: 'show',
                logic: 'all',
                rules: [{ source: 'el_a', operator: 'isBlank' }]
            })
        ]);
        document.body.appendChild(host);
        await flush();
        expect(Array.isArray(shownIds(host))).toBe(true);
    });
});
