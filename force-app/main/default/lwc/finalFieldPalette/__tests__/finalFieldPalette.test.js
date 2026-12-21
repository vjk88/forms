import { createElement } from 'lwc';
import FinalFieldPalette from 'c/finalFieldPalette';
import describeFields from '@salesforce/apex/FinalStudioController.describeFields';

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

const FIELDS = [
    {
        apiName: 'LastName',
        label: 'Last Name',
        inputType: 'text',
        required: true
    },
    { apiName: 'Email', label: 'Email', inputType: 'email', required: false }
];

const flush = () => new Promise((r) => setTimeout(r, 0));

// the icon rail is c/finalStudioRail; its buttons live in its own shadow
const rail = (el) => el.shadowRoot.querySelector('c-final-studio-rail');
const railTab = (el, key) =>
    rail(el).shadowRoot.querySelector(`[data-tab="${key}"]`);

function mount(props = {}) {
    const el = createElement('c-final-field-palette', {
        is: FinalFieldPalette
    });
    Object.assign(el, { objectApi: 'Contact' }, props);
    document.body.appendChild(el);
    return el;
}

describe('c-final-field-palette', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('lists describe fields; used ones dim as ADDED and refuse re-add', async () => {
        const el = mount({ usedFields: ['Email'] });
        describeFields.emit(FIELDS);
        await flush();
        const items = el.shadowRoot.querySelectorAll('.fp-item');
        expect(items).toHaveLength(2);
        expect(
            el.shadowRoot.querySelector('.fp-item.added .fp-label').textContent
        ).toContain('Email');
        // each field's API name, quietly under its label
        expect(
            [...el.shadowRoot.querySelectorAll('.fp-api')].map(
                (n) => n.textContent
            )
        ).toEqual(['LastName', 'Email']);

        const handler = jest.fn();
        el.addEventListener('addfield', handler);
        items[1].click(); // Email = added → refused
        expect(handler).not.toHaveBeenCalled();
        items[0].click();
        expect(handler.mock.calls[0][0].detail.field.apiName).toBe('LastName');
    });

    it('Fields header names the primary object; absent without one', async () => {
        const el = mount();
        describeFields.emit(FIELDS);
        await flush();
        expect(el.shadowRoot.querySelector('.fp-head-label').textContent).toBe(
            'Fields — Contact'
        );
        expect(el.shadowRoot.querySelector('.fp-head-sub').textContent).toBe(
            'primary object'
        );

        el.objectApi = undefined; // no target object → note, no header
        await flush();
        expect(el.shadowRoot.querySelector('.fp-head')).toBeNull();
        expect(el.shadowRoot.querySelector('.fp-note')).not.toBeNull();

        el.objectApi = 'Contact';
        await flush();
        railTab(el, 'blocks').click();
        await flush();
        // Blocks has its OWN header — never the object one
        expect(el.shadowRoot.querySelector('.fp-head-label').textContent).toBe(
            'Content blocks'
        );
    });

    it('filters a long list, handles no results and returns focus on Escape', async () => {
        const el = mount();
        const elements = Array.from({ length: 8 }, (_, i) => ({
            type: 'field',
            id: 'el_' + i,
            label: 'Category ' + i
        }));
        el.spec = { pages: [{ sections: [{ elements }] }] };
        const jump = jest.fn();
        el.addEventListener('logicjump', jump);
        railTab(el, 'logic').click();
        await flush();
        const root = el.shadowRoot;
        const add = root.querySelector('[data-add=visibility]');
        add.click();
        await flush();
        const search = root.querySelector('.fp-find');
        search.value = 'nonsense';
        search.dispatchEvent(new CustomEvent('change'));
        await flush();
        expect(root.querySelector('.fp-next').disabled).toBe(true);
        search.value = 'Category 7';
        search.dispatchEvent(new CustomEvent('change'));
        await flush();
        expect(root.querySelector('.fp-choice').value).toBe('el_7');
        root.querySelector('.fp-choice').dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
        );
        await flush();
        expect(root.querySelector('.fp-pick')).toBeNull();
        expect(root.activeElement).toBe(add);
        expect(jump).not.toHaveBeenCalled();
        add.click();
        await flush();
        expect(root.querySelector('.fp-choice').options).toHaveLength(8);
    });

    it('asks only for eligible inputs, preselects the current one and can cancel', async () => {
        const el = mount();
        el.spec = {
            pages: [
                {
                    sections: [
                        {
                            elements: [
                                { id: 'a', type: 'field' },
                                { id: 'b', type: 'field' },
                                {
                                    id: 'c',
                                    type: 'field',
                                    config: { inputType: 'address' }
                                },
                                { id: 'd', type: 'richText' }
                            ]
                        }
                    ]
                }
            ]
        };
        el.selectedQuestion = 'b';
        const change = jest.fn();
        el.addEventListener('logicjump', change);
        railTab(el, 'logic').click();
        await flush();
        const root = el.shadowRoot;
        root.querySelector('[data-add=checks]').click();
        await flush();
        const select = root.querySelector('select');
        expect(select.options).toHaveLength(2);
        expect(select.value).toBe('b');
        root.querySelector('.fp-pick button:last-child').click();
        await flush();
        expect(change).not.toHaveBeenCalled();
        expect(root.querySelector('.fp-pick')).toBeNull();
    });

    it('search filters and Logic groups disclose rules on request', async () => {
        const el = mount();
        describeFields.emit(FIELDS);
        await flush();
        const search = el.shadowRoot.querySelector('.fp-search');
        // lightning-input: the value is on the element; change fires per keystroke
        search.value = 'email';
        search.dispatchEvent(new CustomEvent('change'));
        await flush();
        expect(el.shadowRoot.querySelectorAll('.fp-item')).toHaveLength(1);

        railTab(el, 'logic').click();
        await flush();
        // Logic is LIVE (slice 5): empty state, then the aggregate index
        expect(el.shadowRoot.querySelector('.fp-note').textContent).toContain(
            'No rules yet'
        );
        el.logicIndex = [
            {
                key: 'k1',
                kind: 'element',
                id: 'el_9',
                category: 'visibility',
                pageLabel: 'Page 2',
                label: 'Email',
                summary: 'Hidden by 2 rules'
            }
        ];
        await flush();
        const jumps = [];
        el.addEventListener('logicjump', (e) => jumps.push(e.detail));
        expect(el.shadowRoot.querySelector('.fp-logic')).toBeNull();
        const group = el.shadowRoot.querySelector('[data-group=visibility]');
        expect(group.getAttribute('aria-expanded')).toBe('false');
        group.click();
        await flush();
        expect(group.getAttribute('aria-expanded')).toBe('true');
        const row = el.shadowRoot.querySelector('.fp-logic');
        expect(row.textContent).toContain('Page 2');
        expect(row.textContent).toContain('Email');
        expect(row.textContent).toContain('Hidden by 2 rules');
        row.click();
        expect(jumps).toEqual([
            {
                kind: 'element',
                id: 'el_9',
                category: 'visibility',
                groups: { visibility: true }
            }
        ]);
    });

    it('dragstart stamps the typed marker + JSON payload; ADDED rows refuse the drag', async () => {
        const { PALETTE_FIELD_MIME } = require('c/finalBuilderCanvas');
        const el = mount({ usedFields: ['Email'] });
        describeFields.emit(FIELDS);
        await flush();
        const items = el.shadowRoot.querySelectorAll('.fp-item');

        const store = {};
        const dt = {
            types: [],
            effectAllowed: '',
            setData(t, v) {
                store[t] = v;
                this.types.push(t);
            }
        };
        const start = new CustomEvent('dragstart', { cancelable: true });
        start.dataTransfer = dt;
        items[0].dispatchEvent(start); // LastName — draggable
        expect(dt.types).toContain(PALETTE_FIELD_MIME);
        expect(dt.effectAllowed).toBe('copy');
        expect(JSON.parse(store['text/plain'])).toEqual({
            t: 'palette-field',
            field: expect.objectContaining({ apiName: 'LastName' })
        });

        const blocked = new CustomEvent('dragstart', { cancelable: true });
        blocked.dataTransfer = dt;
        items[1].dispatchEvent(blocked); // Email is ADDED
        expect(blocked.defaultPrevented).toBe(true);
    });

    it('unbound legacy elements dedupe by LABEL — canvas is the truth (owner rule)', async () => {
        // "Last Name" exists on the canvas as an unbound demo element: the
        // palette must show it ADDED and refuse click-add and drag alike
        const el = mount({ usedFields: [], usedLabels: ['last name'] });
        describeFields.emit(FIELDS);
        await flush();
        const items = el.shadowRoot.querySelectorAll('.fp-item');
        expect(items[0].classList.contains('added')).toBe(true); // LastName

        const handler = jest.fn();
        el.addEventListener('addfield', handler);
        items[0].click();
        expect(handler).not.toHaveBeenCalled();

        const start = new CustomEvent('dragstart', { cancelable: true });
        start.dataTransfer = { types: [], setData() {} };
        items[0].dispatchEvent(start);
        expect(start.defaultPrevented).toBe(true);
    });

    it('Blocks tab lists the schema roster; click-add + drag stamp palette-el', async () => {
        const { PALETTE_EL_MIME } = require('c/finalBuilderCanvas');
        const el = mount();
        describeFields.emit(FIELDS);
        await flush();
        railTab(el, 'blocks').click();
        await flush();

        // the FULL FormStudio roster (BUILDER_SURFACES §1, minus Hero) +
        // the inside-only Empty space under its Layout group
        const items = el.shadowRoot.querySelectorAll('.fp-item[data-type]');
        expect([...items].map((i) => i.dataset.type)).toEqual([
            'richText',
            'image',
            'callout',
            'divider',
            'spacer',
            'consent',
            'file',
            // a Form's calculated answer is a block (#78 §11)
            'calculated',
            'emptySpace'
        ]);

        const adds = [];
        el.addEventListener('addblock', (e) => adds.push(e.detail));
        const divider = el.shadowRoot.querySelector(
            '.fp-item[data-type="divider"]'
        );
        divider.click();
        divider.click(); // blocks repeat freely — no ADDED dedupe
        el.shadowRoot.querySelector('.fp-item[data-type="emptySpace"]').click();
        expect(adds).toEqual([
            { blockType: 'divider' },
            { blockType: 'divider' },
            { blockType: 'emptySpace' }
        ]);

        const store = {};
        const dt = {
            types: [],
            effectAllowed: '',
            setData(t, v) {
                store[t] = v;
                this.types.push(t);
            }
        };
        const start = new CustomEvent('dragstart', { cancelable: true });
        start.dataTransfer = dt;
        items[0].dispatchEvent(start);
        expect(dt.types).toContain(PALETTE_EL_MIME);
        expect(dt.effectAllowed).toBe('copy');
        expect(JSON.parse(store['text/plain'])).toEqual({
            t: 'palette-el',
            elType: 'richText'
        });

        // Empty space rides its OWN inside-only marker (palette-cell)
        const { PALETTE_CELL_MIME } = require('c/finalBuilderCanvas');
        const cellStore = {};
        const cellDt = {
            types: [],
            effectAllowed: '',
            setData(t, v) {
                cellStore[t] = v;
                this.types.push(t);
            }
        };
        const cellStart = new CustomEvent('dragstart', { cancelable: true });
        cellStart.dataTransfer = cellDt;
        el.shadowRoot
            .querySelector('.fp-item[data-type="emptySpace"]')
            .dispatchEvent(cellStart);
        expect(cellDt.types).toContain(PALETTE_CELL_MIME);
        expect(cellDt.types).not.toContain(PALETTE_EL_MIME);
        expect(JSON.parse(cellStore['text/plain'])).toEqual({
            t: 'palette-el',
            elType: 'emptySpace'
        });
    });

    it('Repeating Group is a first-class item (§4): click + typed drag; disabled without an object', async () => {
        const { PALETTE_REP_MIME } = require('c/finalBuilderCanvas');
        const el = mount();
        describeFields.emit(FIELDS);
        await flush();
        railTab(el, 'blocks').click();
        await flush();

        const item = el.shadowRoot.querySelector('.fp-item:not([data-type])');
        expect(item.textContent).toContain('Repeating Group');
        expect(item.disabled).toBe(false);

        const adds = [];
        el.addEventListener('addrepeater', () => adds.push(1));
        item.click();
        expect(adds).toHaveLength(1);

        const store = {};
        const dt = {
            types: [],
            effectAllowed: '',
            setData(t, v) {
                store[t] = v;
                this.types.push(t);
            }
        };
        const start = new CustomEvent('dragstart', { cancelable: true });
        start.dataTransfer = dt;
        item.dispatchEvent(start);
        expect(dt.types).toContain(PALETTE_REP_MIME);
        expect(dt.effectAllowed).toBe('copy');
        expect(JSON.parse(store['text/plain'])).toEqual({ t: 'palette-rep' });

        // §4.5: no primary context object → inform-and-abort (disabled + why)
        el.objectApi = undefined;
        await flush();
        const dead = el.shadowRoot.querySelector('.fp-item:not([data-type])');
        expect(dead.disabled).toBe(true);
        expect(dead.title).toContain('target object');
        const blocked = new CustomEvent('dragstart', { cancelable: true });
        blocked.dataTransfer = dt;
        dead.dispatchEvent(blocked);
        expect(blocked.defaultPrevented).toBe(true);
    });

    it('Autofill tab renders c-final-autofill-panel', async () => {
        const el = mount({ spec: { pages: [] }, formId: 'f001' });
        await flush();

        const autofillTabBtn = railTab(el, 'autofill');
        autofillTabBtn.click();
        await flush();

        const panel = el.shadowRoot.querySelector('c-final-autofill-panel');
        expect(panel).not.toBeNull();
    });

    it('Calculated is a block only on Forms, and drags inside-only', async () => {
        const {
            PALETTE_CALC_MIME,
            PALETTE_EL_MIME
        } = require('c/finalBuilderCanvas');
        const blockTypes = async (el) => {
            railTab(el, 'blocks').click();
            await flush();
            return [
                ...el.shadowRoot.querySelectorAll('.fp-item[data-type]')
            ].map((i) => i.dataset.type);
        };
        const free = mount({ formType: 'freeform' });
        await flush();
        expect(await blockTypes(free)).not.toContain('calculated');
        const survey = mount({ formType: 'survey' });
        await flush();
        expect(await blockTypes(survey)).not.toContain('calculated');

        const form = mount({ formType: 'form' });
        await flush();
        expect(await blockTypes(form)).toContain('calculated');
        const calc = form.shadowRoot.querySelector(
            '.fp-item[data-type="calculated"]'
        );
        const adds = [];
        form.addEventListener('addblock', (e) => adds.push(e.detail));
        calc.click();
        expect(adds).toEqual([{ blockType: 'calculated' }]);

        const store = {};
        const dt = {
            types: [],
            effectAllowed: '',
            setData(t, v) {
                store[t] = v;
                this.types.push(t);
            }
        };
        const start = new CustomEvent('dragstart', { cancelable: true });
        start.dataTransfer = dt;
        calc.dispatchEvent(start);
        expect(dt.types).toContain(PALETTE_CALC_MIME);
        expect(dt.types).not.toContain(PALETTE_EL_MIME);
        expect(JSON.parse(store['text/plain'])).toEqual({
            t: 'palette-el',
            elType: 'calculated'
        });
    });

    it('Freeform and Survey have Autofill and Mapping in the rail; Form has Autofill', async () => {
        const tabs = (el) => rail(el).tabs.map((t) => t.key);
        const free = mount({ formType: 'freeform' });
        await flush();
        expect(tabs(free)).toEqual([
            'fields',
            'blocks',
            'logic',
            'autofill',
            'mapping'
        ]);
        const form = mount({ formType: 'form' });
        await flush();
        expect(tabs(form)).toEqual(['fields', 'blocks', 'logic', 'autofill']);
        // Surveys write records through mapping steps (Map to field retired).
        const survey = mount({ formType: 'survey' });
        await flush();
        expect(tabs(survey)).toContain('mapping');
    });

    it('showMapping opens the Mapping tab with its summary', async () => {
        const el = mount({ formType: 'freeform', spec: { pages: [] } });
        await flush();
        el.showMapping();
        await flush();
        expect(rail(el).value).toBe('mapping');
        expect(railTab(el, 'mapping').getAttribute('aria-pressed')).toBe(
            'true'
        );
        expect(
            el.shadowRoot.querySelector('c-final-mapping-summary')
        ).toBeTruthy();
    });
});
