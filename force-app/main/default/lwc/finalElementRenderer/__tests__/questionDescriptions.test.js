import { createElement } from 'lwc';
import FinalElementRenderer from 'c/finalElementRenderer';

/** The visible instructions and error are read with the control they belong
 *  to, in that order, and only while they are on the page. */

const OPTIONS = [
    { value: 'a', label: 'A' },
    { value: 'b', label: 'B' }
];
const field = (render, config = {}) => ({
    type: 'field',
    config: { ...render, ...config }
});
const pick = (renderAs, extra = {}) =>
    field({ inputType: 'picklist' }, { renderAs, options: OPTIONS, ...extra });

// question, the element that carries the description
const CONTROLS = [
    ['text', field({ inputType: 'text' }), 'lightning-input'],
    ['number', field({ inputType: 'number' }), 'lightning-input'],
    ['date', field({ inputType: 'date' }), 'lightning-input'],
    ['long text', field({ inputType: 'textarea' }), 'lightning-textarea'],
    ['dropdown', pick('Dropdown'), 'lightning-combobox'],
    [
        'toggle',
        field({ inputType: 'checkbox' }, { renderAs: 'Toggle' }),
        'lightning-input'
    ],
    [
        'slider',
        field({ inputType: 'number' }, { renderAs: 'Slider', min: 0, max: 5 }),
        'input[type="range"]'
    ],
    ['chips', pick('Radio_Buttons', { optionStyle: 'chips' }), '.choice-row'],
    ['address', field({ inputType: 'address' }), '.addr'],
    ['yes/no', { type: 'yesNo', config: {} }, '.yn-row'],
    [
        'pictures',
        { type: 'imageChoice', config: { options: OPTIONS } },
        '.ic-grid'
    ],
    ['rating', { type: 'rating', config: { max: 5 } }, '.scale-row'],
    ['agreement scale', { type: 'likert', config: {} }, '.likert-row'],
    [
        'ranking',
        { type: 'ranking', config: { options: OPTIONS } },
        '.rank-list'
    ],
    ['matrix', { type: 'matrix', config: { rows: OPTIONS } }, '.mx-table']
];

const mount = (question) => {
    const el = createElement('c-final-element-renderer', {
        is: FinalElementRenderer
    });
    el.element = { id: 'e1', label: 'Question', ...question };
    document.body.appendChild(el);
    return el;
};
/** The words a described element points at, in order. */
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
                ? found[0].textContent
                : `${found.length} elements called ${id}`;
        });

afterEach(() => document.body.replaceChildren());

describe.each(CONTROLS)('%s', (name, question, selector) => {
    it('reads its instructions, then its error, then neither', async () => {
        const el = mount({ ...question, description: 'Include code 123' });
        expect(heard(el, selector)).toEqual(['Include code 123']);
        el.element = { ...el.element, errors: ['Answer this.'] };
        await Promise.resolve();
        expect(heard(el, selector)).toEqual([
            'Include code 123',
            'Answer this.'
        ]);
        // instructions moved into the help bubble
        el.element = { ...el.element, descriptionDisplay: 'help', errors: [] };
        await Promise.resolve();
        expect(heard(el, selector)).toEqual([]);
    });
});

// the platform's groups ignore aria-describedby, so their hidden label says it
it.each([
    ['Radio_Buttons', 'lightning-radio-group'],
    ['Checkbox_Group', 'lightning-checkbox-group']
])('%s says instructions and error in its hidden label', async (as, tag) => {
    const el = mount({ ...pick(as), description: 'Include code 123' });
    const group = el.shadowRoot.querySelector(tag);
    expect(group.label).toBe('Question. Include code 123');
    expect(group.variant).toBe('label-hidden');
    el.element = { ...el.element, label: 'Which one?', errors: ['Pick one.'] };
    await Promise.resolve();
    expect(group.label).toBe('Which one? Include code 123. Pick one.');
    el.element = { ...el.element, descriptionDisplay: 'help', errors: [] };
    await Promise.resolve();
    expect(group.label).toBe('Which one?');
});

it('a scale reads its instructions before what its ends mean', () => {
    const el = mount({
        type: 'nps',
        description: 'Think of last week',
        config: { leftLabel: 'Never', rightLabel: 'Always' },
        errors: ['Answer this.']
    });
    const words = heard(el, '.scale-row');
    expect(words[0]).toBe('Think of last week');
    expect(words[1]).toMatch(/Never.*Always/);
    expect(words[2]).toBe('Answer this.');
});

it('a record lookup hands its instructions to the search box', () => {
    const el = mount({
        ...field({ inputType: 'reference' }, { renderAs: 'Filtered_Search' }),
        binding: { object: 'Case', field: 'ContactId' },
        lookupConfig: {
            targetObject: 'Contact',
            searchFields: ['Name'],
            displayFields: ['Name']
        },
        description: 'Search by last name'
    });
    expect(el.shadowRoot.querySelector('c-final-lookup').instructions).toBe(
        'Search by last name'
    );
});

describe('consent', () => {
    const consent = (more = {}) => ({
        type: 'consent',
        label: 'I agree to the privacy policy',
        config: { html: '<p>Read the terms.</p>' },
        ...more
    });
    const box = (el) => el.shadowRoot.querySelector('lightning-input');
    const words = (el) => el.shadowRoot.querySelector('.consent-label');

    it('links in the terms are underlined, whatever else they carry', () => {
        const shown = (html) =>
            mount({ type: 'consent', label: 'Yes', config: { html } })
                .shadowRoot.querySelector('.consent-text')
                .querySelector('lightning-formatted-rich-text').value;
        const line = 'text-decoration: underline';
        expect(shown('<p>Read <a href="/t">the terms</a>.</p>')).toBe(
            `<p>Read <a href="/t" style="${line}">the terms</a>.</p>`
        );
        expect(shown('<a style="color: red;" href="/t">x</a>')).toBe(
            `<a style="color: red;; ${line}" href="/t">x</a>`
        );
        // nothing but links
        const plain = '<p><abbr>GDPR</abbr> &lt;a&gt;</p>';
        expect(shown(plain)).toBe(plain);
    });

    it("shows the author's label and names the box with the same words", () => {
        const el = mount(consent());
        expect(words(el).textContent.trim()).toBe(
            'I agree to the privacy policy'
        );
        expect(box(el).label).toBe('I agree to the privacy policy');
    });

    it.each([undefined, null, '', '   '])(
        'an older form with the label %p says Consent',
        (label) => {
            const el = mount(consent({ label }));
            expect(words(el).textContent.trim()).toBe('Consent');
            expect(box(el).label).toBe('Consent');
        }
    );

    it('reads the terms, then the error; the terms sit outside the label', async () => {
        const el = mount(consent({ errors: ['Tick the box.'] }));
        const ids = box(el).getAttribute('aria-describedby').split(' ');
        const terms = el.shadowRoot.querySelector('.consent-text');
        expect(ids[0]).toBe(terms.id);
        expect(ids[1]).toBe(el.shadowRoot.querySelector('.field-errors').id);
        expect(words(el).contains(terms)).toBe(false);
    });

    it('clicking the words ticks and unticks; clicking the terms does not', async () => {
        const el = mount(consent());
        const sent = [];
        el.addEventListener('valuechange', ({ detail }) => {
            sent.push(detail.value);
            el.element = { ...el.element, value: detail.value };
        });
        for (let i = 0; i < 2; i += 1) {
            words(el).click();
            // eslint-disable-next-line no-await-in-loop
            await Promise.resolve();
        }
        el.shadowRoot.querySelector('.consent-text').click();
        expect(sent).toEqual([true, false]);
    });

    it('a consent that starts ticked, or was ticked before Back, shows its tick', async () => {
        const el = mount(consent({ value: true }));
        expect(box(el).checked).toBe(true);
        el.element = { ...el.element, value: false };
        await Promise.resolve();
        expect(box(el).checked).toBe(false);
    });
});
