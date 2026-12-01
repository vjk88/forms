import { createElement } from 'lwc';
import FinalStartingValue, {
    startingKind,
    mintTag,
    tagProblem
} from 'c/finalStartingValue';

/** DEFERRED 56 (IMPL_PLAN_LINK_PREFILL §7.1): the Starting value group. */
const opts = [
    { label: 'Gold', value: 'gold' },
    { label: 'Silver', value: 'silver' }
];

function mount(props) {
    const el = createElement('c-final-starting-value', {
        is: FinalStartingValue
    });
    Object.assign(el, props);
    document.body.appendChild(el);
    const events = [];
    el.addEventListener('startingvaluechange', (e) => events.push(e.detail));
    return { el, events };
}

const $ = (el, sel) => el.shadowRoot.querySelector(sel);
const $$ = (el, sel) => [...el.shadowRoot.querySelectorAll(sel)];
const flush = () => Promise.resolve();

afterEach(() => {
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
});

describe('startingKind', () => {
    it.each([
        [{ type: 'field', config: { inputType: 'text' } }, 'text'],
        [{ type: 'field', config: { inputType: 'email' } }, 'text'],
        [{ type: 'field', config: { inputType: 'textarea' } }, 'textarea'],
        [{ type: 'field', config: { inputType: 'number' } }, 'number'],
        [{ type: 'field', config: { inputType: 'date' } }, 'date'],
        [{ type: 'field', config: { inputType: 'checkbox' } }, 'boolean'],
        [{ type: 'consent', config: {} }, 'boolean'],
        [{ type: 'yesNo', config: {} }, 'yesNo'],
        [{ type: 'imageChoice', config: { multiple: false } }, 'choice'],
        [{ type: 'imageChoice', config: { multiple: true } }, 'multi'],
        [
            {
                type: 'field',
                config: { inputType: 'picklist', renderAs: 'Dropdown' }
            },
            'choice'
        ],
        [
            {
                type: 'field',
                config: { inputType: 'picklist', renderAs: 'Checkbox_Group' }
            },
            'multi'
        ],
        [{ type: 'field', config: { inputType: 'reference' } }, 'lookup'],
        [{ type: 'field', config: { inputType: 'address' } }, null],
        [{ type: 'file', config: {} }, null],
        [{ type: 'nps', config: {} }, null]
    ])('%j → %s', (el, kind) => {
        expect(startingKind({ id: 'x', ...el })).toBe(kind);
    });
});

describe('tags', () => {
    it('mints q- plus four characters, never one already taken', () => {
        for (let i = 0; i < 50; i++) {
            const tag = mintTag(['q-aaaa']);
            expect(tag).toMatch(/^q-[a-z][a-z0-9]{3}$/);
            expect(tag).not.toBe('q-aaaa');
        }
    });
    it('refuses a bad body, a double underscore and a duplicate', () => {
        expect(tagProblem('team', [])).toBeNull();
        expect(tagProblem('my_team-2', [])).toBeNull();
        expect(tagProblem('', [])).toMatch(/letters/);
        expect(tagProblem('a__b', [])).toMatch(/two _/);
        expect(tagProblem('a b', [])).toMatch(/letters/);
        expect(tagProblem('team', ['q-team'])).toMatch(/already uses/);
    });
});

describe('c-final-starting-value', () => {
    it('hides itself for a question that takes no starting value', async () => {
        const { el } = mount({ node: { id: 'el', type: 'nps', config: {} } });
        await flush();
        expect($(el, '.sv-group')).toBeNull();
    });

    it('hides itself inside a repeating group', async () => {
        const { el } = mount({
            node: { id: 'el', type: 'field', config: { inputType: 'text' } },
            inRepeat: true,
            formType: 'freeform'
        });
        await flush();
        expect($(el, '.sv-group')).toBeNull();
    });

    it('writes a text default and clears it with an empty box', async () => {
        const { el, events } = mount({
            node: { id: 'el', type: 'field', config: { inputType: 'text' } },
            formType: 'survey'
        });
        await flush();
        const input = $(el, 'lightning-input.sv-default');
        input.value = 'Hello';
        input.dispatchEvent(new CustomEvent('change'));
        input.value = '';
        input.dispatchEvent(new CustomEvent('change'));
        expect(events).toEqual([
            { defaultValue: 'Hello' },
            { defaultValue: undefined }
        ]);
    });

    it('reads a legacy config default when the element has none of its own', async () => {
        const { el } = mount({
            node: {
                id: 'el',
                type: 'field',
                config: { inputType: 'text', defaultValue: 'Legacy' }
            },
            formType: 'survey'
        });
        await flush();
        expect($(el, 'lightning-input.sv-default').value).toBe('Legacy');
    });

    it('a top-level null hides the legacy default', async () => {
        const { el } = mount({
            node: {
                id: 'el',
                type: 'field',
                defaultValue: null,
                config: { inputType: 'text', defaultValue: 'Legacy' }
            },
            formType: 'survey'
        });
        await flush();
        expect($(el, 'lightning-input.sv-default').value).toBe('');
    });

    it('writes a number as a number (0 included)', async () => {
        const { el, events } = mount({
            node: { id: 'el', type: 'field', config: { inputType: 'number' } },
            formType: 'freeform'
        });
        await flush();
        const input = $(el, 'lightning-input.sv-default');
        input.value = '0';
        input.dispatchEvent(new CustomEvent('change'));
        expect(events).toEqual([{ defaultValue: 0 }]);
    });

    it('date: Today writes { today: true }; None clears', async () => {
        const { el, events } = mount({
            node: { id: 'el', type: 'field', config: { inputType: 'date' } },
            formType: 'freeform'
        });
        await flush();
        const seg = $(el, 'c-final-button-group');
        seg.dispatchEvent(
            new CustomEvent('change', { detail: { value: 'today' } })
        );
        seg.dispatchEvent(
            new CustomEvent('change', { detail: { value: 'none' } })
        );
        expect(events).toEqual([
            { defaultValue: { today: true } },
            { defaultValue: undefined }
        ]);
    });

    it('choice: picks by value and flags a default that is no longer an option', async () => {
        const { el, events } = mount({
            node: {
                id: 'el',
                type: 'field',
                defaultValue: 'bronze',
                config: {
                    inputType: 'picklist',
                    renderAs: 'Dropdown',
                    options: opts
                }
            },
            formType: 'freeform'
        });
        await flush();
        expect($(el, '.sv-error').textContent).toMatch(
            /isn’t one of the options any more\. Pick\s+another, or None/
        );
        expect($(el, '.sv-error').getAttribute('role')).toBeNull();
        $(el, 'lightning-combobox').dispatchEvent(
            new CustomEvent('change', { detail: { value: 'silver' } })
        );
        expect(events).toEqual([{ defaultValue: 'silver' }]);
    });

    it('multiple choice writes an array; checkbox writes true or clears', async () => {
        const multi = mount({
            node: {
                id: 'm',
                type: 'imageChoice',
                config: { multiple: true, options: opts }
            },
            formType: 'freeform'
        });
        await flush();
        $(multi.el, 'lightning-checkbox-group').dispatchEvent(
            new CustomEvent('change', { detail: { value: ['gold', 'silver'] } })
        );
        expect(multi.events).toEqual([{ defaultValue: ['gold', 'silver'] }]);

        const box = mount({
            node: { id: 'c', type: 'consent', config: {} },
            formType: 'freeform'
        });
        await flush();
        const seg = $(box.el, 'c-final-button-group');
        seg.dispatchEvent(
            new CustomEvent('change', { detail: { value: 'on' } })
        );
        seg.dispatchEvent(
            new CustomEvent('change', { detail: { value: 'off' } })
        );
        expect(box.events).toEqual([
            { defaultValue: true },
            { defaultValue: undefined }
        ]);
    });

    it('Yes/No writes a boolean', async () => {
        const { el, events } = mount({
            node: { id: 'y', type: 'yesNo', config: {} },
            formType: 'survey'
        });
        await flush();
        $(el, 'c-final-button-group').dispatchEvent(
            new CustomEvent('change', { detail: { value: 'no' } })
        );
        expect(events).toEqual([{ defaultValue: false }]);
    });

    it('switching the link on mints a q- tag; switching off keeps it', async () => {
        const { el, events } = mount({
            node: { id: 'el', type: 'field', config: { inputType: 'text' } },
            formType: 'survey',
            otherTags: ['q-taken']
        });
        await flush();
        const toggle = $$(el, 'lightning-input').find(
            (i) => i.type === 'toggle'
        );
        toggle.checked = true;
        toggle.dispatchEvent(new CustomEvent('change'));
        expect(events[0].linkPrefill.enabled).toBe(true);
        expect(events[0].linkPrefill.tag).toMatch(/^q-[a-z][a-z0-9]{3}$/);

        el.node = {
            id: 'el',
            type: 'field',
            config: { inputType: 'text' },
            linkPrefill: { enabled: true, tag: 'q-k7q2' }
        };
        await flush();
        const toggle2 = $$(el, 'lightning-input').find(
            (i) => i.type === 'toggle'
        );
        toggle2.checked = false;
        toggle2.dispatchEvent(new CustomEvent('change'));
        expect(events[1]).toEqual({
            linkPrefill: { enabled: false, tag: 'q-k7q2' }
        });
    });

    it('a bad or duplicate tag shows an error and writes nothing', async () => {
        const { el, events } = mount({
            node: {
                id: 'el',
                type: 'field',
                config: { inputType: 'text' },
                linkPrefill: { enabled: true, tag: 'q-k7q2' }
            },
            formType: 'freeform',
            otherTags: ['q-team']
        });
        await flush();
        const tag = $(el, 'lightning-input.sv-tag');
        expect(tag.value).toBe('k7q2'); // q- is fixed text in front
        // the error sits on the box itself (red edge + message)
        tag.setCustomValidity = jest.fn();
        tag.reportValidity = jest.fn();
        tag.value = 'team';
        tag.dispatchEvent(new CustomEvent('change'));
        await flush();
        expect(tag.setCustomValidity).toHaveBeenLastCalledWith(
            expect.stringMatching(/already uses this tag\. Type another/)
        );
        expect(tag.reportValidity).toHaveBeenCalled();
        tag.value = 'my__tag';
        tag.dispatchEvent(new CustomEvent('change'));
        await flush();
        expect(events).toEqual([]);
        tag.value = 'city';
        tag.dispatchEvent(new CustomEvent('change'));
        expect(tag.setCustomValidity).toHaveBeenLastCalledWith('');
        expect(events).toEqual([
            { linkPrefill: { enabled: true, tag: 'q-city' } }
        ]);
    });

    it('forgets a draft tag when another question is picked', async () => {
        const { el } = mount({
            node: {
                id: 'q1',
                type: 'field',
                config: { inputType: 'text' },
                linkPrefill: { enabled: true, tag: 'q-one' }
            },
            formType: 'freeform',
            otherTags: ['q-team']
        });
        await flush();
        const tag = $(el, 'lightning-input.sv-tag');
        tag.value = 'team'; // a duplicate: kept as a draft, not written
        tag.dispatchEvent(new CustomEvent('change'));
        await flush();
        expect($(el, 'lightning-input.sv-tag').value).toBe('team');
        el.node = {
            id: 'q2',
            type: 'field',
            config: { inputType: 'text' },
            linkPrefill: { enabled: true, tag: 'q-two' }
        };
        await flush();
        expect($(el, 'lightning-input.sv-tag').value).toBe('two');
    });

    it('the example shows exactly what Copy copies', async () => {
        const writeText = jest.fn(() => Promise.resolve());
        Object.defineProperty(navigator, 'clipboard', {
            value: { writeText },
            configurable: true
        });
        const { el } = mount({
            node: {
                id: 'el',
                type: 'field',
                config: { inputType: 'text' },
                binding: { object: 'Case', field: 'Subject' },
                linkPrefill: { enabled: true, tag: 'q-k7q2' }
            },
            formType: 'form',
            formIsPublic: true
        });
        await flush();
        const text = $(el, '.sv-example').textContent;
        expect(text).toContain('Guests:');
        expect(text).toContain('?q-k7q2=');
        expect(text).toContain('?c__q-k7q2= or ?c__Subject=');
        expect($(el, '.sv-fact')).toBeNull(); // folded into the example
        $(el, '.sv-example lightning-button').click();
        await flush();
        expect(writeText).toHaveBeenCalledWith('?q-k7q2=');
    });

    it('a private Form shows the field-name fact and no switch', async () => {
        const { el } = mount({
            node: {
                id: 'el',
                type: 'field',
                config: { inputType: 'email' },
                binding: { object: 'Case', field: 'SuppliedEmail' }
            },
            formType: 'form',
            formIsPublic: false
        });
        await flush();
        expect($(el, '.sv-fact').textContent).toContain('?c__SuppliedEmail=');
        expect(
            $$(el, 'lightning-input').find((i) => i.type === 'toggle')
        ).toBeUndefined();
    });

    it('a public Form adds the switch, but never on a lookup', async () => {
        const text = mount({
            node: {
                id: 'el',
                type: 'field',
                config: { inputType: 'text' },
                binding: { object: 'Case', field: 'Subject' }
            },
            formType: 'form',
            formIsPublic: true
        });
        await flush();
        expect(
            $$(text.el, 'lightning-input').find((i) => i.type === 'toggle')
        ).toBeDefined();

        const look = mount({
            node: {
                id: 'lk',
                type: 'field',
                config: { inputType: 'reference' },
                binding: { object: 'Case', field: 'AccountId' }
            },
            formType: 'form',
            formIsPublic: true
        });
        await flush();
        expect(
            $$(look.el, 'lightning-input').find((i) => i.type === 'toggle')
        ).toBeUndefined();
        expect($(look.el, '.sv-fact')).not.toBeNull();
    });

    it('a Freeform lookup gets the switch with the Signed in only badge and no default', async () => {
        const { el } = mount({
            node: {
                id: 'lk',
                type: 'field',
                config: { inputType: 'reference' },
                linkPrefill: { enabled: true, tag: 'q-a8tv' }
            },
            formType: 'freeform'
        });
        await flush();
        expect($(el, '.sv-badge').textContent).toBe('Signed in only');
        expect($(el, '.sv-default')).toBeNull();
    });

    it('warns on a read-only question a link can fill, private Forms included', async () => {
        const { el } = mount({
            node: {
                id: 'el',
                type: 'field',
                readOnly: true,
                config: { inputType: 'text' },
                binding: { object: 'Case', field: 'Subject' }
            },
            formType: 'form',
            formIsPublic: false
        });
        await flush();
        expect($(el, '.sv-notice').textContent).toMatch(
            /anyone can edit a link/
        );

        const off = mount({
            node: {
                id: 'el2',
                type: 'field',
                readOnly: true,
                config: { inputType: 'text' }
            },
            formType: 'freeform'
        });
        await flush();
        expect($(off.el, '.sv-notice')).toBeNull(); // switch off: nothing fills
    });
});
