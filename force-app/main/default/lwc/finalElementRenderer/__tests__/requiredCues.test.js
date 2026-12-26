import { createElement } from 'lwc';
import FinalElementRenderer from 'c/finalElementRenderer';

/** Where a control can't carry aria-required (a group of on/off buttons, an
 *  upload), "required" is part of what is read with it, exactly once. */

const OPTIONS = [
    { value: 'a', label: 'A' },
    { value: 'b', label: 'B' }
];
const several = (extra) => ({
    type: 'field',
    config: {
        inputType: 'multipicklist',
        renderAs: 'Checkbox_Group',
        options: OPTIONS,
        ...extra
    }
});
const file = (extra) => ({
    type: 'file',
    config: { accept: '.pdf' },
    ...extra
});
const STAGED = { upload: { staged: true, context: null } };

const mount = (question) => {
    const el = createElement('c-final-element-renderer', {
        is: FinalElementRenderer
    });
    el.element = { id: 'e1', label: 'Transcript', ...question };
    document.body.appendChild(el);
    return el;
};
const heard = (el, selector) =>
    (
        el.shadowRoot
            .querySelector(selector)
            .getAttribute('aria-describedby') || ''
    )
        .split(' ')
        .filter(Boolean)
        .map((id) => {
            const found = [...el.shadowRoot.querySelectorAll('[id]')].filter(
                (n) => n.id === id
            );
            return found.length === 1
                ? found[0].textContent.trim()
                : `${found.length} elements called ${id}`;
        });

afterEach(() => document.body.replaceChildren());

describe.each([
    ['several chips', several({ optionStyle: 'chips' }), '.choice-row'],
    ['several cards', several({ optionStyle: 'cards' }), '.choice-row'],
    [
        'several pictures',
        { type: 'imageChoice', config: { multiple: true, options: OPTIONS } },
        '.ic-grid'
    ],
    ['an upload right away', file(STAGED), '[role="group"]']
])('%s', (name, question, selector) => {
    // NVDA reads a group's description only when Tab lands on something you
    // type or pick in, never on a button (heard 2026-12-24). So: the name.
    it('says it all in the name: required, instructions, error', async () => {
        const el = mount({
            ...question,
            required: true,
            description: 'Pick all that apply',
            errors: ['Answer this.']
        });
        const group = el.shadowRoot.querySelector(selector);
        expect(group.getAttribute('aria-label')).toBe(
            'Transcript. required. Pick all that apply. Answer this.'
        );
        // once, not twice
        expect(heard(el, selector)).toEqual([]);
        expect(group.hasAttribute('aria-required')).toBe(false);
        el.element = { ...el.element, required: false, errors: [] };
        await Promise.resolve();
        expect(group.getAttribute('aria-label')).toBe(
            'Transcript. Pick all that apply'
        );
        el.element = { ...el.element, description: '' };
        await Promise.resolve();
        expect(group.getAttribute('aria-label')).toBe('Transcript');
    });
});

it.each([
    [
        'one-answer chips',
        { ...several({ renderAs: 'Radio_Buttons', optionStyle: 'chips' }) },
        '.choice-row'
    ],
    [
        'one-answer pictures',
        { type: 'imageChoice', config: { options: OPTIONS } },
        '.ic-grid'
    ]
])('%s say it with aria-required, not twice', (name, question, selector) => {
    const el = mount({ ...question, required: true });
    expect(heard(el, selector)).toEqual([]);
    expect(
        el.shadowRoot.querySelector(selector).getAttribute('aria-required')
    ).toBe('true');
});

describe('an upload sent with the form', () => {
    const button = '.block-file-frame';

    it('is called by what it does and its question', async () => {
        const el = mount(
            file({ required: true, description: 'Last year only' })
        );
        const drop = el.shadowRoot.querySelector(button);
        expect(drop.getAttribute('aria-label')).toBe('Add a file — Transcript');
        const words = heard(el, button);
        expect(words[0]).toBe('Last year only');
        expect(words[1]).toMatch(/\.pdf/);
        expect(words[2]).toBe('required');
        el.element = { ...el.element, label: '', config: { multiple: true } };
        await Promise.resolve();
        expect(drop.getAttribute('aria-label')).toBe('Add files');
    });

    it('a refused file and a missing answer are both read, each once', async () => {
        const el = mount(file({ required: true, errors: ['Add a file.'] }));
        const input = el.shadowRoot.querySelector('input[type="file"]');
        const big = new File(['x'], 'big.pdf');
        Object.defineProperty(big, 'size', { value: 9e9 });
        Object.defineProperty(input, 'files', { value: [big] });
        input.dispatchEvent(new CustomEvent('change'));
        await new Promise((r) => {
            setTimeout(r, 0);
        });
        const words = heard(el, button);
        expect(words).toHaveLength(4);
        expect(words.join()).not.toMatch(/elements called/);
        expect(words[2]).toMatch(/big\.pdf/);
        expect(words[3]).toBe('Add a file.');
    });
});

/** Told "required", Salesforce draws a star of its own beside a tick box or a
 *  switch, next to the one on the question (seen 2026-12-25 on all hosts). */
describe.each([
    ['a tick box', { inputType: 'checkbox' }],
    ['a switch', { inputType: 'checkbox', renderAs: 'Toggle' }]
])('%s', (name, config) => {
    const question = (extra) => ({
        type: 'field',
        label: 'I live here',
        required: true,
        config,
        ...extra
    });
    const parts = (el) => ({
        stars: el.shadowRoot.querySelectorAll('.field-req').length,
        input: el.shadowRoot.querySelector('lightning-input')
    });

    it('shows one star, and still says it is required', () => {
        const { stars, input } = parts(mount(question()));
        expect(stars).toBe(1);
        expect(input.required).toBe(false);
        expect(input.label).toBe('I live here. required');
    });

    it('keeps the star beside the control when the label is hidden', () => {
        const { stars, input } = parts(
            mount(question({ labelPosition: 'hidden' }))
        );
        expect(stars).toBe(0);
        expect(input.required).toBe(true);
        expect(input.label).toBe('I live here');
    });

    it('says nothing extra when it is optional', () => {
        const { stars, input } = parts(mount(question({ required: false })));
        expect(stars).toBe(0);
        expect(input.required).toBe(false);
        expect(input.label).toBe('I live here');
    });
});

it('a text box still tells Salesforce it is required', () => {
    const el = mount({
        type: 'field',
        label: 'First name',
        required: true,
        config: { inputType: 'text' }
    });
    const input = el.shadowRoot.querySelector('lightning-input');
    expect(input.required).toBe(true);
    expect(input.label).toBe('First name');
});
