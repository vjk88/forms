import { createElement } from 'lwc';
import FinalElementRenderer from 'c/finalElementRenderer';

/**
 * A screen reader reads an alert the moment it appears. After a blocked click
 * only the question the cursor lands on may do that: with every red question
 * an alert, NVDA read them all in a row (heard 2026-12-24, DEFERRED 47).
 * The others keep their red message and say it when reached.
 */
const options = [
    { label: 'North', value: 'N' },
    { label: 'South', value: 'S' }
];
const KINDS = {
    'text field': { type: 'field', render: { inputType: 'text' } },
    chips: {
        type: 'field',
        config: { renderAs: 'chips', options },
        render: { inputType: 'picklist' }
    },
    consent: { type: 'consent', config: { html: '<p>Terms</p>' } },
    upload: { type: 'file', config: {} },
    matrix: {
        type: 'matrix',
        config: { rows: options, columns: options }
    },
    'yes or no': { type: 'yesNo', config: {} }
};
const flush = () => Promise.resolve();

async function mount(extra, kind = 'text field') {
    const cmp = createElement('c-final-element-renderer', {
        is: FinalElementRenderer
    });
    cmp.element = {
        id: 'el_a',
        label: 'Email',
        errors: ['Email is required.'],
        ...KINDS[kind],
        ...extra
    };
    document.body.appendChild(cmp);
    await flush();
    return cmp;
}
const message = (cmp) => cmp.shadowRoot.querySelector('.field-errors');

describe('whose error is read out loud', () => {
    afterEach(() => document.body.replaceChildren());

    it.each(Object.keys(KINDS))(
        '%s: shown but quiet when the click landed elsewhere',
        async (kind) => {
            const cmp = await mount({ blockedClick: 7 }, kind);
            expect(message(cmp).textContent).toBe('Email is required.');
            expect(message(cmp).getAttribute('role')).toBeNull();
        }
    );

    it.each(Object.keys(KINDS))(
        '%s: read out when the click landed on it',
        async (kind) => {
            const cmp = await mount({ blockedClick: 7, focusRequest: 7 }, kind);
            expect(message(cmp).getAttribute('role')).toBe('alert');
        }
    );

    it('read out when no click was blocked (Studio testing, old hosts)', async () => {
        const cmp = await mount({});
        expect(message(cmp).getAttribute('role')).toBe('alert');
    });

    it('changing the answer lets its own error speak, until the next blocked click', async () => {
        const cmp = await mount({ blockedClick: 7 });
        const input = cmp.shadowRoot.querySelector('lightning-input');
        input.dispatchEvent(
            new CustomEvent('change', { detail: { value: 'x' } })
        );
        cmp.element = {
            ...cmp.element,
            errors: ['Enter a full email address.']
        };
        await flush();
        expect(message(cmp).getAttribute('role')).toBe('alert');
        cmp.element = { ...cmp.element, blockedClick: 8 };
        await flush();
        expect(message(cmp).getAttribute('role')).toBeNull();
    });

    it('a lookup is told to stay quiet too, but not about a record that no longer fits', async () => {
        const lookup = async (extra, error) => {
            const cmp = await mount({
                config: { inputType: 'reference', renderAs: 'Filtered_Search' },
                lookup: { error },
                ...extra
            });
            return cmp.shadowRoot.querySelector('c-final-lookup').quietError;
        };
        expect(await lookup({ blockedClick: 7 })).toBe(true);
        expect(await lookup({ blockedClick: 7, focusRequest: 7 })).toBe(false);
        expect(await lookup({ blockedClick: 7 }, 'No longer fits.')).toBe(
            false
        );
    });
});
