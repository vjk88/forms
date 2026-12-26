import { createElement } from 'lwc';
import FinalElementRenderer from 'c/finalElementRenderer';

const FIELD = (over = {}) => ({
    id: 'e1',
    type: 'field',
    label: 'Last Name',
    required: false,
    help: null,
    labelPosition: 'top',
    config: { inputType: 'text' },
    ...over
});

async function mount(element) {
    const cmp = createElement('c-final-element-renderer', {
        is: FinalElementRenderer
    });
    cmp.element = element;
    document.body.appendChild(cmp);
    await Promise.resolve();
    return cmp;
}

/** Salesforce's own lookup loads on demand (c/finalStandardLookup), one
 *  component down, so it needs a real turn to arrive. */
async function standardLookupIn(cmp) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    const holder = cmp.shadowRoot.querySelector('.std-lookup > *');
    return holder && holder.shadowRoot
        ? holder.shadowRoot.querySelector('lightning-input-field')
        : null;
}

describe('c-final-element-renderer', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    describe('help text accessibility (review F2)', () => {
        it('helptext renders OUTSIDE the aria-hidden label, as its sibling', async () => {
            const cmp = await mount(FIELD({ help: 'We need this' }));
            const help = cmp.shadowRoot.querySelector('lightning-helptext');
            expect(help).not.toBeNull();
            // never inside a hidden region — axe aria-hidden-focus
            expect(help.closest('[aria-hidden="true"]')).toBeNull();
            expect(
                help.parentElement.classList.contains('field-label-row')
            ).toBe(true);
        });

        it('only the label itself is aria-hidden', async () => {
            const cmp = await mount(FIELD({ help: 'hint' }));
            const label = cmp.shadowRoot.querySelector('label.field-label');
            expect(label.getAttribute('aria-hidden')).toBe('true');
        });

        it('custom label shown → native field-level-help suppressed (no double help)', async () => {
            const cmp = await mount(FIELD({ help: 'hint' }));
            const input = cmp.shadowRoot.querySelector('lightning-input');
            expect(input.fieldLevelHelp).toBeUndefined();
        });

        it('labelPosition hidden → help rides the native field instead', async () => {
            const cmp = await mount(
                FIELD({ help: 'hint', labelPosition: 'hidden' })
            );
            expect(
                cmp.shadowRoot.querySelector('label.field-label')
            ).toBeNull();
            const input = cmp.shadowRoot.querySelector('lightning-input');
            expect(input.fieldLevelHelp).toBe('hint');
        });
    });

    describe('labelPosition (review F3)', () => {
        it('top → stacked block (no row class)', async () => {
            const cmp = await mount(FIELD());
            const field = cmp.shadowRoot.querySelector('.field');
            expect(field.classList.contains('label-left')).toBe(false);
        });

        it('left → row layout class on the field', async () => {
            const cmp = await mount(FIELD({ labelPosition: 'left' }));
            const field = cmp.shadowRoot.querySelector('.field');
            expect(field.classList.contains('label-left')).toBe(true);
        });

        it('left + textarea → top-aligned variant', async () => {
            const cmp = await mount(
                FIELD({
                    labelPosition: 'left',
                    config: { inputType: 'textarea' }
                })
            );
            const field = cmp.shadowRoot.querySelector('.field');
            expect(field.classList.contains('label-left')).toBe(true);
            expect(field.classList.contains('field-textarea')).toBe(true);
        });
    });

    describe('read-only marker (cross-host audit, stage 1)', () => {
        const DROPDOWN = (over = {}) =>
            FIELD({
                config: {
                    inputType: 'picklist',
                    renderAs: 'Dropdown',
                    options: [
                        { label: 'First option', value: 'o1' },
                        { label: 'Second option', value: 'o2' }
                    ]
                },
                ...over
            });

        it('a read-only dropdown carries field-readonly, so CSS can tell it from an enabled one', async () => {
            const cmp = await mount(DROPDOWN({ readOnly: true }));
            expect(
                cmp.shadowRoot.querySelector('lightning-combobox')
            ).not.toBeNull();
            expect(
                cmp.shadowRoot
                    .querySelector('.field')
                    .classList.contains('field-readonly')
            ).toBe(true);
        });

        it('an editable dropdown does not', async () => {
            const cmp = await mount(DROPDOWN());
            expect(
                cmp.shadowRoot
                    .querySelector('.field')
                    .classList.contains('field-readonly')
            ).toBe(false);
        });
    });

    describe('labelStyle (review F15)', () => {
        it.each([
            ['uppercase', 'label-uppercase'],
            ['muted', 'label-muted']
        ])('%s maps to its class', async (style, cls) => {
            const cmp = await mount(FIELD({ labelStyle: style }));
            const label = cmp.shadowRoot.querySelector('label.field-label');
            expect(label.classList.contains(cls)).toBe(true);
        });

        it('default/unknown adds no style class', async () => {
            const cmp = await mount(FIELD({ labelStyle: 'default' }));
            const label = cmp.shadowRoot.querySelector('label.field-label');
            expect(label.className).toBe('field-label');
        });
    });

    describe('valuechange payload (review F7)', () => {
        it('text input emits event.target.value', async () => {
            const cmp = await mount(FIELD());
            const handler = jest.fn();
            cmp.addEventListener('valuechange', handler);
            const input = cmp.shadowRoot.querySelector('lightning-input');
            input.value = 'Ada';
            input.type = 'text';
            input.dispatchEvent(new CustomEvent('change'));
            expect(handler.mock.calls[0][0].detail).toEqual({
                elementId: 'e1',
                value: 'Ada'
            });
        });

        it('checkbox emits event.target.checked — not the constant value', async () => {
            const cmp = await mount(
                FIELD({ config: { inputType: 'checkbox' } })
            );
            const handler = jest.fn();
            cmp.addEventListener('valuechange', handler);
            const input = cmp.shadowRoot.querySelector('lightning-input');
            input.type = 'checkbox';
            input.checked = true;
            input.value = 'on'; // the garbage the old code forwarded
            input.dispatchEvent(new CustomEvent('change'));
            expect(handler.mock.calls[0][0].detail).toEqual({
                elementId: 'e1',
                value: true
            });
        });

        it('clicking the custom label toggles a checkbox and emits (cross-shadow click-through)', async () => {
            const cmp = await mount(
                FIELD({ config: { inputType: 'checkbox' } })
            );
            const handler = jest.fn();
            cmp.addEventListener('valuechange', handler);
            const input = cmp.shadowRoot.querySelector('lightning-input');
            input.checked = false;
            cmp.shadowRoot.querySelector('label.field-label').click();
            expect(input.checked).toBe(true);
            expect(handler.mock.calls[0][0].detail.value).toBe(true);
        });

        it('clicking the label of a text field only focuses — no event', async () => {
            const cmp = await mount(FIELD());
            const handler = jest.fn();
            cmp.addEventListener('valuechange', handler);
            cmp.shadowRoot.querySelector('label.field-label').click();
            expect(handler).not.toHaveBeenCalled();
        });
    });

    it('unsupported type renders the placeholder, never crashes', async () => {
        const cmp = await mount({ id: 'x', type: 'martian' });
        expect(cmp.shadowRoot.querySelector('.unsupported')).not.toBeNull();
    });

    describe('richText empty state', () => {
        it('no authored html → honest frame, not fake body copy', async () => {
            const cmp = await mount({ id: 'r1', type: 'richText', config: {} });
            expect(
                cmp.shadowRoot.querySelector('.block-richtext-empty')
            ).not.toBeNull();
            expect(
                cmp.shadowRoot.querySelector('lightning-formatted-rich-text')
            ).toBeNull();
        });

        it('authored html renders normally', async () => {
            const cmp = await mount({
                id: 'r2',
                type: 'richText',
                config: { html: '<p>Hello</p>' }
            });
            expect(
                cmp.shadowRoot.querySelector('.block-richtext-empty')
            ).toBeNull();
            const rt = cmp.shadowRoot.querySelector(
                'lightning-formatted-rich-text'
            );
            expect(rt).not.toBeNull();
            expect(rt.value).toBe('<p>Hello</p>');
        });
    });

    describe('callout empty state', () => {
        it('no authored message → honest frame, no fake copy, no tone icon', async () => {
            const cmp = await mount({ id: 'c1', type: 'callout', config: {} });
            expect(
                cmp.shadowRoot.querySelector('.block-callout-empty')
            ).not.toBeNull();
            expect(cmp.shadowRoot.querySelector('.block-callout')).toBeNull();
            expect(
                cmp.shadowRoot.querySelector('lightning-formatted-rich-text')
            ).toBeNull();
        });

        it('authored message renders the tinted panel + tone icon', async () => {
            const cmp = await mount({
                id: 'c2',
                type: 'callout',
                config: { html: '<p>Heads up</p>', variant: 'warning' }
            });
            expect(
                cmp.shadowRoot.querySelector('.block-callout-empty')
            ).toBeNull();
            expect(
                cmp.shadowRoot.querySelector('.block-callout.tone-warning')
            ).not.toBeNull();
        });
    });

    describe('consent empty state', () => {
        it('no authored terms → honest frame and NO checkbox (never guest-checkable)', async () => {
            const cmp = await mount({ id: 'n1', type: 'consent', config: {} });
            expect(
                cmp.shadowRoot.querySelector('.block-consent-empty')
            ).not.toBeNull();
            expect(cmp.shadowRoot.querySelector('lightning-input')).toBeNull();
        });

        it('authored terms render checkbox + rich terms', async () => {
            const cmp = await mount({
                id: 'n2',
                type: 'consent',
                label: 'Agree',
                config: { html: '<p>The real terms</p>' }
            });
            expect(
                cmp.shadowRoot.querySelector('.block-consent-empty')
            ).toBeNull();
            expect(
                cmp.shadowRoot.querySelector('lightning-input')
            ).not.toBeNull();
            const rt = cmp.shadowRoot.querySelector(
                '.consent-text lightning-formatted-rich-text'
            );
            expect(rt).not.toBeNull();
            expect(rt.value).toBe('<p>The real terms</p>');
        });
    });

    describe('input typing', () => {
        // The map used to stop at `date`, so every DateTime field rendered as
        // a free-text box that happily accepted "ghfhfhfghfh".
        const CASES = [
            ['text', 'text'],
            ['email', 'email'],
            ['phone', 'tel'],
            ['number', 'number'],
            ['date', 'date'],
            ['datetime', 'datetime'],
            ['url', 'url']
        ];
        it.each(CASES)(
            'renders a %s field as lightning-input type %s',
            async (specType, nativeType) => {
                const cmp = await mount(
                    FIELD({
                        id: 'el_x',
                        config: { inputType: specType }
                    })
                );
                const input = cmp.shadowRoot.querySelector('lightning-input');
                expect(input).not.toBeNull();
                expect(input.type).toBe(nativeType);
            }
        );
    });

    it.each([
        ['currency', 'currency'],
        ['percent', 'percent-fixed']
    ])(
        'renders %s amounts with number input and the expected formatter',
        async (kind, formatter) => {
            const cmp = await mount(
                FIELD({ id: 'el_amount', config: { inputType: kind } })
            );
            const input = cmp.shadowRoot.querySelector('lightning-input');
            expect(input.type).toBe('number');
            expect(input.formatter).toBe(formatter);
            expect(input.step).toBe('0.01');
        }
    );

    describe('lookup rendering', () => {
        it('a bound reference field renders the standard Salesforce lookup', async () => {
            // "Default" for a reference field means the platform's own field:
            // a lookup is what the schema already says it is.
            const cmp = await mount(
                FIELD({
                    id: 'el_acc',
                    binding: { object: 'Case', field: 'AccountId' },
                    config: { inputType: 'reference' }
                })
            );
            expect(await standardLookupIn(cmp)).not.toBeNull();
            expect(cmp.shadowRoot.querySelector('c-final-lookup')).toBeNull();
        });

        it('unwraps the array a native lookup hands back, so the answer is a plain Id', async () => {
            // Documented platform contract: lightning-input-field returns a
            // lookup selection as ["001…"]. Passing the array on made Autofill's
            // record read never resolve. The fixture uses the REAL shape.
            const cmp = await mount(
                FIELD({
                    id: 'el_acc',
                    binding: { object: 'Case', field: 'AccountId' },
                    config: { inputType: 'reference' }
                })
            );
            const handler = jest.fn();
            cmp.addEventListener('valuechange', handler);
            const field = await standardLookupIn(cmp);

            field.dispatchEvent(
                new CustomEvent('change', {
                    detail: { value: ['001000000000001AAA'] }
                })
            );
            expect(handler.mock.calls[0][0].detail).toEqual({
                elementId: 'el_acc',
                value: '001000000000001AAA'
            });

            // Cleared: the platform sends an empty array.
            field.dispatchEvent(
                new CustomEvent('change', { detail: { value: [] } })
            );
            expect(handler.mock.calls[1][0].detail.value).toBeNull();
        });

        it('a polymorphic lookup renders native even when filters are asked for', async () => {
            // Task "Related To" can point at many objects. Our search box needs
            // exactly one, so a form-level Filtered_Search default must not
            // reach it: the platform's own field renders instead.
            const cmp = await mount(
                FIELD({
                    id: 'el_what',
                    binding: { object: 'Task', field: 'WhatId' },
                    config: {
                        inputType: 'reference',
                        polymorphic: true,
                        renderAs: 'Filtered_Search'
                    }
                })
            );
            expect(await standardLookupIn(cmp)).not.toBeNull();
            expect(cmp.shadowRoot.querySelector('c-final-lookup')).toBeNull();
        });

        it('renders c-final-lookup when the author asked for filters, and forwards valuechange', async () => {
            const cmp = await mount(
                FIELD({
                    id: 'el_acc',
                    binding: { object: 'Case', field: 'AccountId' },
                    config: {
                        inputType: 'reference',
                        renderAs: 'Filtered_Search'
                    }
                })
            );
            const lookup = cmp.shadowRoot.querySelector('c-final-lookup');
            expect(lookup).not.toBeNull();
            // The control is NOT told which object to search. The server reads
            // that from the published spec, so a rewritten property buys
            // nothing. It gets only enough to identify the config.
            expect(lookup.targetObject).toBeUndefined();
            expect(lookup.elementId).toBe('el_acc');

            const handler = jest.fn();
            cmp.addEventListener('valuechange', handler);

            lookup.dispatchEvent(
                new CustomEvent('valuechange', {
                    detail: { elementId: 'el_acc', value: '001000000000001AAA' }
                })
            );

            expect(handler).toHaveBeenCalledTimes(1);
            expect(handler.mock.calls[0][0].detail).toEqual({
                elementId: 'el_acc',
                value: '001000000000001AAA'
            });
        });
    });
});
