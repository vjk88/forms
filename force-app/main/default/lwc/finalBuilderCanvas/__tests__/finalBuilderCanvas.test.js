import { createElement } from 'lwc';
import FinalBuilderCanvas, {
    canMoveElement,
    PALETTE_FIELD_MIME,
    PALETTE_EL_MIME,
    PALETTE_FILE_MIME,
    PALETTE_CALC_MIME
} from 'c/finalBuilderCanvas';
import { getObjectInfos } from 'lightning/uiObjectInfoApi';

/** Minimal DataTransfer stand-in (jsdom has no DragEvent/DataTransfer). */
function makeDataTransfer() {
    const store = {};
    return {
        types: [],
        effectAllowed: '',
        dropEffect: '',
        setData(type, value) {
            store[type] = value;
            this.types.push(type);
        },
        getData(type) {
            return store[type] || '';
        }
    };
}

function dragEvent(type, dataTransfer, opts = {}) {
    const e = new CustomEvent(type, {
        bubbles: true,
        composed: true,
        cancelable: true
    });
    e.dataTransfer = dataTransfer;
    Object.assign(e, opts);
    return e;
}

const SPEC = {
    pages: [
        {
            id: 'pg_1',
            name: 'Details',
            sections: [
                {
                    id: 'sec_1',
                    title: 'Contact',
                    elements: [
                        {
                            id: 'el_1',
                            type: 'field',
                            label: 'Email',
                            required: true
                        },
                        { id: 'el_2', type: 'field', label: 'Phone' }
                    ]
                }
            ]
        },
        { id: 'pg_2', name: 'Wrap', sections: [] }
    ]
};

function mount(props = {}) {
    const el = createElement('c-final-builder-canvas', {
        is: FinalBuilderCanvas
    });
    Object.assign(el, { spec: SPEC, currentPageIndex: 0 }, props);
    document.body.appendChild(el);
    return el;
}

describe('c-final-builder-canvas', () => {
    it.each([true, false])(
        'uses the related list write mode for field notes (readOnly=%s)',
        (readOnly) => {
            const spec = JSON.parse(JSON.stringify(SPEC));
            spec.form = { type: 'form', targetObject: 'Contact' };
            const section = spec.pages[0].sections[0];
            section.repeat = { childObject: 'Case', readOnly };
            section.elements[0].binding = { field: 'Subject' };
            const note = mount({ spec }).shadowRoot.querySelector(
                '[data-category=binding]'
            );
            expect(note.textContent).toContain(
                (readOnly ? 'Read from' : 'Saved to') + ' Case · Subject'
            );
        }
    );
    it.each(['form', 'freeform', 'survey'])(
        'suggests short sections without changing the %s draft',
        async (type) => {
            const canvas = mount();
            const tip = () =>
                canvas.shadowRoot.querySelector('.bc-section-tip');
            async function show(n, layout, settings = {}, extra = {}) {
                const elements = [
                    ...Array.from({ length: n }, (_, i) => ({
                        id: 'f' + i,
                        label: 'Field ' + i,
                        type: 'field'
                    })),
                    { id: 'info', type: 'richText' },
                    { id: 'calc', type: 'formula' },
                    { id: 'img', type: 'image' }
                ];
                const spec = {
                    form: { type },
                    layout,
                    settings,
                    pages: [
                        { id: 'p', sections: [{ id: 's', elements, ...extra }] }
                    ]
                };
                const original = JSON.stringify(spec);
                canvas.spec = spec;
                await Promise.resolve();
                expect(JSON.stringify(spec)).toBe(original);
            }
            const single = { type: 'oneAtATime' };
            await show(3, single);
            expect(tip()).toBeNull();
            await show(4, single);
            expect(tip().textContent).toContain('1–3');
            await show(3, single);
            expect(tip()).toBeNull();
            await show(4, { type: 'splitHero' });
            expect(tip()).toBeNull();
            await show(4, {
                type: 'splitHero',
                options: { paneFlow: 'oneAtATime' }
            });
            expect(tip()).toBeTruthy();
            await show(4, single, { onePerScreen: true });
            expect(Boolean(tip())).toBe(type !== 'survey');
            await show(
                4,
                single,
                { onePerScreen: true },
                { keepTogether: true }
            );
            expect(tip()).toBeTruthy();
            await show(
                4,
                single,
                { onePerScreen: true },
                { repeat: { min: 1 } }
            );
            expect(tip()).toBeTruthy();
            await show(4, { type: 'stepper' });
            expect(tip()).toBeNull();
        }
    );
    it('switches from ordinary sections to a page mixing repeaters and standalone blocks', async () => {
        const spec = JSON.parse(JSON.stringify(SPEC));
        spec.pages[1].sections = [
            {
                id: 'r2',
                repeat: { childObject: 'Contact' },
                elements: [{ id: 'child', type: 'field' }]
            },
            { id: 'r3', repeat: { childObject: 'Case' }, elements: [] },
            {
                id: 'block',
                block: true,
                elements: [{ id: 'text', type: 'richText' }]
            }
        ];
        const el = mount({ spec });
        el.currentPageIndex = 1;
        await Promise.resolve();
        expect(el.shadowRoot.querySelectorAll('.bc-section')).toHaveLength(2);
        expect(el.shadowRoot.querySelectorAll('.bc-block')).toHaveLength(1);
        el.currentPageIndex = 0;
        await Promise.resolve();
        expect(el.shadowRoot.querySelectorAll('.bc-section')).toHaveLength(1);
    });
    it('uses native selection buttons with named delete actions and keyboard focus navigation', () => {
        const el = mount();
        const root = el.shadowRoot;
        const buttons = [...root.querySelectorAll('[data-nav]')];
        expect(buttons.every((button) => button.tagName === 'BUTTON')).toBe(
            true
        );
        expect(
            root.querySelector('.bc-row .bc-x').getAttribute('aria-label')
        ).toBe('Remove Email');
        const first = buttons.find((button) => button.dataset.id === 'el_1');
        first.focus();
        first.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: 'ArrowDown',
                bubbles: true,
                cancelable: true
            })
        );
        expect(root.activeElement.dataset.id).toBe('el_2');
        root.activeElement.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: 'Home',
                bubbles: true,
                cancelable: true
            })
        );
        expect(root.activeElement.dataset.id).toBe('pg_1');
        const selected = jest.fn();
        el.addEventListener('select', selected);
        first.click(); // native button activation used by Enter/Space
        expect(selected.mock.calls[0][0].detail).toEqual({
            kind: 'element',
            id: 'el_1'
        });
    });

    it('Alt+Down reorders, restores focus to the moved item, and announces it', async () => {
        const el = mount();
        el.addEventListener('select', (event) => {
            el.selection = event.detail;
        });
        const root = el.shadowRoot;
        const first = root.querySelector('[data-nav][data-id="el_1"]');
        first.click();
        await Promise.resolve();
        // the context menu was removed (owner 2026-09-06) — selection adds no chrome
        expect(root.querySelector('.bc-popup')).toBeNull();
        expect(root.querySelector('.bc-actions')).toBeNull();

        const moves = [];
        el.addEventListener('moveelement', (event) => {
            moves.push(event.detail);
            const next = JSON.parse(JSON.stringify(SPEC));
            next.pages[0].sections[0].elements.reverse();
            el.spec = next;
        });
        first.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: 'ArrowDown',
                altKey: true,
                bubbles: true,
                cancelable: true
            })
        );
        await Promise.resolve();
        await Promise.resolve();
        expect(moves).toEqual([
            { id: 'el_1', sectionId: 'sec_1', beforeId: null }
        ]);
        expect(root.activeElement.dataset.id).toBe('el_1');
        expect(root.querySelector('[role="status"]').textContent).toContain(
            'position 2 of 2'
        );
    });
    describe('Move… without dragging', () => {
        const MOVES = {
            pages: [
                SPEC.pages[0],
                {
                    id: 'pg_2',
                    name: 'Follow-up',
                    sections: [
                        {
                            id: 'sec_2',
                            title: 'Notifications',
                            elements: [
                                { id: 'el_9', type: 'field', label: 'Mobile' }
                            ]
                        }
                    ]
                }
            ]
        };
        const settle = async () => {
            for (let i = 0; i < 4; i += 1) {
                // eslint-disable-next-line no-await-in-loop
                await Promise.resolve();
            }
        };
        const moveButtons = (el) => [
            ...el.shadowRoot.querySelectorAll('.bc-move')
        ];
        const dialog = (el) =>
            el.shadowRoot.querySelector('c-final-studio-dialog');
        const pick = async (el, name, value) => {
            const box = el.shadowRoot.querySelector(`[data-move="${name}"]`);
            box.value = value;
            box.dispatchEvent(new CustomEvent('change'));
            await settle();
        };
        const open = async (selection, props = {}) => {
            const el = mount({ spec: MOVES, selection, ...props });
            const sent = [];
            ['moveelement', 'movesection', 'movepage', 'select'].forEach(
                (name) =>
                    el.addEventListener(name, (e) =>
                        sent.push([name, e.detail])
                    )
            );
            moveButtons(el)[0].click();
            await settle();
            return { el, sent };
        };
        const EMAIL = { kind: 'element', id: 'el_1' };

        it('shows on the selected item only, named after it', () => {
            expect(moveButtons(mount({ spec: MOVES }))).toHaveLength(0);
            const names = [
                [EMAIL, 'Move… Email'],
                [{ kind: 'section', id: 'sec_1' }, 'Move… Contact'],
                [{ kind: 'page', id: 'pg_1' }, 'Move… Details']
            ];
            names.forEach(([selection, name]) => {
                const buttons = moveButtons(mount({ spec: MOVES, selection }));
                expect(buttons).toHaveLength(1);
                expect(buttons[0].getAttribute('aria-label')).toBe(name);
            });
            // the only page has nowhere to go, like its ×
            expect(
                moveButtons(
                    mount({
                        spec: { pages: [SPEC.pages[0]] },
                        selection: { kind: 'page', id: 'pg_1' }
                    })
                )
            ).toHaveLength(0);
        });

        it('a block picked in the preview still gets one', () => {
            const spec = JSON.parse(JSON.stringify(MOVES));
            spec.pages[0].sections.push({
                id: 'sec_b',
                block: true,
                elements: [{ id: 'el_b', type: 'image' }]
            });
            const buttons = moveButtons(
                mount({ spec, selection: { kind: 'element', id: 'el_b' } })
            );
            expect(buttons).toHaveLength(1);
            expect(buttons[0].getAttribute('aria-label')).toBe('Move… Image');
        });

        it('asks where, starting at the current spot, and sends one move', async () => {
            const { el, sent } = await open(EMAIL);
            expect(dialog(el).label).toBe('Move “Email”');
            const box = (name) =>
                el.shadowRoot.querySelector(`[data-move="${name}"]`);
            const names = (name) =>
                [...box(name).querySelectorAll('option')].map((o) =>
                    o.textContent.trim()
                );
            expect(box('page').value).toBe('pg_1');
            expect(box('section').value).toBe('sec_1');
            expect(box('position').value).toBe('el_2');
            expect(names('page')).toEqual([
                'Page 1 · Details',
                'Page 2 · Follow-up'
            ]);
            await pick(el, 'page', 'pg_2');
            expect(box('section').value).toBe('sec_2');
            expect(names('position')).toEqual(['Before “Mobile”', 'At end']);
            await pick(el, 'position', 'el_9');
            dialog(el).dispatchEvent(new CustomEvent('confirm'));
            await settle();
            expect(sent).toEqual([
                [
                    'moveelement',
                    { id: 'el_1', sectionId: 'sec_2', beforeId: 'el_9' }
                ]
            ]);
            expect(dialog(el)).toBeNull();
        });

        it('lands on the moved row and says where it went, once', async () => {
            const { el } = await open(EMAIL);
            await pick(el, 'page', 'pg_2');
            el.addEventListener('moveelement', () => {
                const next = JSON.parse(JSON.stringify(MOVES));
                const [email] = next.pages[0].sections[0].elements.splice(0, 1);
                next.pages[1].sections[0].elements.push(email);
                el.spec = next;
                el.currentPageIndex = 1;
            });
            dialog(el).dispatchEvent(new CustomEvent('confirm'));
            await settle();
            const at = el.shadowRoot.activeElement;
            expect(at.dataset.id).toBe('el_1');
            expect(at.classList.contains('bc-select')).toBe(true);
            expect(
                el.shadowRoot.querySelector('[role="status"]').textContent
            ).toBe('Email moved to Follow-up, Notifications, at the end.');
        });

        it('leaving, or keeping the same spot, changes nothing and returns to the button', async () => {
            for (const how of ['dismiss', 'confirm']) {
                // eslint-disable-next-line no-await-in-loop
                const { el, sent } = await open(EMAIL);
                dialog(el).dispatchEvent(new CustomEvent(how));
                // eslint-disable-next-line no-await-in-loop
                await settle();
                expect(dialog(el)).toBeNull();
                expect(sent).toEqual([]);
                expect(el.shadowRoot.activeElement).toBe(moveButtons(el)[0]);
            }
        });

        it('a spot that disappeared meanwhile: says so, stays open, moves nothing', async () => {
            const { el, sent } = await open(EMAIL);
            await pick(el, 'page', 'pg_2');
            await pick(el, 'position', 'el_9');
            const next = JSON.parse(JSON.stringify(MOVES));
            next.pages[1].sections[0].elements = [];
            el.spec = next;
            await settle();
            // never quietly shows another place as the chosen one
            expect(
                el.shadowRoot.querySelector('[data-move="position"]').value
            ).toBe('');
            dialog(el).dispatchEvent(new CustomEvent('confirm'));
            await settle();
            expect(sent).toEqual([]);
            expect(dialog(el)).not.toBeNull();
            expect(
                el.shadowRoot.querySelector('.bc-move-problem').textContent
            ).toContain('isn’t there any more');
        });

        it('nowhere else to go: explains instead of asking', async () => {
            const { el } = await open(
                { kind: 'section', id: 'sec_1' },
                { spec: { pages: [SPEC.pages[0]] } }
            );
            expect(el.shadowRoot.querySelector('[data-move]')).toBeNull();
            expect(
                el.shadowRoot.querySelector('.bc-move-none').textContent
            ).toContain('nowhere else');
        });
    });

    it('focuses the next question after delete, and never announces a rejected mutation as success', async () => {
        const el = mount();
        const root = el.shadowRoot;
        root.querySelector('.bc-row .bc-x').click();
        // Host declines the deletion and later sends an unrelated edit.
        el.spec = JSON.parse(JSON.stringify(SPEC));
        await Promise.resolve();
        expect(root.querySelector('[role="status"]').textContent).toBe('');
        root.querySelector('.bc-row .bc-x').click();
        const next = JSON.parse(JSON.stringify(SPEC));
        next.pages[0].sections[0].elements.shift();
        el.spec = next;
        await Promise.resolve();
        await Promise.resolve();
        expect(root.activeElement.dataset.id).toBe('el_2');
        expect(root.querySelector('[role="status"]').textContent).toBe(
            'Email removed.'
        );
    });
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('opens the right use without selecting or moving the card', async () => {
        const spec = JSON.parse(JSON.stringify(SPEC));
        spec.form = { type: 'survey' };
        const sec = spec.pages[0].sections[0];
        sec.visibility = {
            action: 'show',
            rules: [{ source: 'el_2', operator: 'equals', value: 'Yes' }]
        };
        sec.elements[0].validation = [
            { type: 'required' },
            { type: 'pattern', preset: 'email' }
        ];
        const source = { kind: 'answer', elementKey: 'el_1' };
        spec.mapping = {
            actions: [
                {
                    id: 'a',
                    operation: 'findOrCreate',
                    object: 'Contact',
                    match: { field: 'Email', source, onMatch: 'reuse' },
                    fields: [{ field: 'Email', source }]
                },
                {
                    id: 'b',
                    operation: 'create',
                    object: 'Case',
                    fields: [{ field: 'SuppliedEmail', source }]
                }
            ]
        };
        const canvas = mount({ spec });
        const root = canvas.shadowRoot,
            notify = jest.fn(),
            select = jest.fn();
        canvas.addEventListener('buildnote', notify);
        canvas.addEventListener('select', select);
        expect(
            root.querySelector('.bc-section > .bn-note').textContent
        ).toContain('Shows when Phone');
        const row = root.querySelector('.bc-row');
        expect(row.textContent).toContain('Used to find Contact');
        expect(row.textContent).toContain('Saved to new Contact · Email');
        expect(row.textContent).toContain('Saved to Case · Supplied Email');
        const more = row.querySelector('[data-action=more]');
        expect(more.getAttribute('aria-label')).toContain('email format');
        more.click();
        await Promise.resolve();
        row.querySelector('[data-category=checks]').click();
        expect(notify.mock.calls[0][0].detail).toMatchObject({
            category: 'checks',
            id: 'el_1'
        });
        row.querySelectorAll('[data-category=mapping]')[1].click();
        expect(notify.mock.calls[1][0].detail).toMatchObject({
            field: 'Email',
            actionId: 'a'
        });
        expect(select).not.toHaveBeenCalled();
    });

    it('renders page chips, sections, and question hints from the spec', () => {
        const el = mount();
        const chips = el.shadowRoot.querySelectorAll('.bc-chip');
        expect(chips[0].textContent.trim()).toBe('Page 1 · Details');
        expect(chips[2].textContent.trim()).toBe('+ Page');
        expect(el.shadowRoot.querySelectorAll('.bc-row')).toHaveLength(2);
        expect(el.shadowRoot.querySelectorAll('.bc-hint')).toHaveLength(2);
        expect(el.shadowRoot.querySelector('.bc-req')).not.toBeNull();
    });

    it('click selects elements/sections and emits intents; selection highlights', async () => {
        const el = mount({ selection: { kind: 'element', id: 'el_2' } });
        expect(
            el.shadowRoot.querySelector('.bc-row.selected .bc-row-label')
                .textContent
        ).toContain('Phone');

        const events = [];
        ['select', 'addpage', 'addsection', 'removeelement'].forEach((t) =>
            el.addEventListener(t, (e) => events.push([t, e.detail]))
        );
        el.shadowRoot.querySelector('.bc-row').click();
        el.shadowRoot.querySelector('.bc-chip.add').click();
        el.shadowRoot.querySelector('.bc-add-section').click();
        el.shadowRoot.querySelector('.bc-row .bc-x').click();
        // .bc-x stops propagation — remove fires WITHOUT a select
        expect(events.map(([t]) => t)).toEqual([
            'select',
            'addpage',
            'addsection',
            'removeelement'
        ]);
        expect(events[0][1]).toEqual({ kind: 'element', id: 'el_1' });
        expect(events[3][1]).toEqual({ id: 'el_1' });
    });

    it('empty page shows the numbered empty state', () => {
        const el = mount({ currentPageIndex: 1 });
        expect(el.shadowRoot.querySelector('.bc-empty ol')).not.toBeNull();
    });

    // ---- DnD (the legacy port, CANVAS_RULES §7) ----

    it('gatekeeper: a palette field is droppable ON a section, native no-drop over a gap (§1)', () => {
        const el = mount();
        const dt = makeDataTransfer();
        dt.types.push(PALETTE_FIELD_MIME); // mid-drag only types are visible

        const section = el.shadowRoot.querySelector('.bc-section');
        const over = dragEvent('dragover', dt);
        const pd = jest.spyOn(over, 'preventDefault');
        section.dispatchEvent(over); // capture listener on .bc sees it
        expect(pd).toHaveBeenCalled();
        expect(dt.dropEffect).toBe('copy');

        const gap = el.shadowRoot.querySelector('.bc-gap');
        const overGap = dragEvent('dragover', dt);
        const pdGap = jest.spyOn(overGap, 'preventDefault');
        gap.dispatchEvent(overGap);
        expect(pdGap).not.toHaveBeenCalled(); // rejection = native no-drop
        expect(dt.dropEffect).toBe('none');
    });

    it('palette field dropped on an element row emits dropfield with the before position', () => {
        const el = mount();
        const drops = [];
        el.addEventListener('dropfield', (e) => drops.push(e.detail));
        const dt = makeDataTransfer();
        dt.setData(
            'text/plain',
            JSON.stringify({
                t: 'palette-field',
                field: { apiName: 'Email', label: 'Email' }
            })
        );
        const row = el.shadowRoot.querySelectorAll('.bc-row')[1]; // el_2
        row.dispatchEvent(dragEvent('drop', dt));
        expect(drops).toEqual([
            {
                field: { apiName: 'Email', label: 'Email' },
                sectionId: 'sec_1',
                beforeId: 'el_2'
            }
        ]);
    });

    it('element drag → drop on a row emits moveelement; highlight is imperative (no re-render)', () => {
        const el = mount();
        const moves = [];
        el.addEventListener('moveelement', (e) => moves.push(e.detail));
        const dt = makeDataTransfer();
        const rows = el.shadowRoot.querySelectorAll('.bc-row');

        rows[1].dispatchEvent(dragEvent('dragstart', dt)); // drag Phone
        expect(JSON.parse(dt.getData('text/plain'))).toEqual({
            t: 'element',
            id: 'el_2',
            sectionId: 'sec_1'
        });

        // dragover an allowed row paints the insertion line DIRECTLY on the node
        rows[0].dispatchEvent(dragEvent('dragover', dt));
        expect(rows[0].classList.contains('bc-drop-before')).toBe(true);

        rows[0].dispatchEvent(dragEvent('drop', dt));
        expect(rows[0].classList.contains('bc-drop-before')).toBe(false); // cleared
        expect(moves).toEqual([
            { id: 'el_2', sectionId: 'sec_1', beforeId: 'el_1' }
        ]);
    });

    it('section drag: gap shows the insertion slot and drop emits movesection', () => {
        const el = mount();
        const moves = [];
        el.addEventListener('movesection', (e) => moves.push(e.detail));
        const dt = makeDataTransfer();

        const section = el.shadowRoot.querySelector('.bc-section');
        section.dispatchEvent(dragEvent('dragstart', dt));

        const endGap = el.shadowRoot.querySelector('.bc-gap-end');
        endGap.dispatchEvent(dragEvent('dragover', dt));
        expect(endGap.classList.contains('bc-gap-over')).toBe(true);

        endGap.dispatchEvent(dragEvent('drop', dt));
        expect(moves).toEqual([
            { id: 'sec_1', beforeSectionId: null, pageId: 'pg_1' }
        ]);
    });

    it('page chip accepts a dragged element (cross-page move) and a page reorder', () => {
        const el = mount();
        const got = [];
        ['moveelement', 'movepage'].forEach((t) =>
            el.addEventListener(t, (e) => got.push([t, e.detail]))
        );
        const chips = el.shadowRoot.querySelectorAll('.bc-chip');

        const dtEl = makeDataTransfer();
        el.shadowRoot
            .querySelector('.bc-row')
            .dispatchEvent(dragEvent('dragstart', dtEl));
        chips[1].dispatchEvent(dragEvent('drop', dtEl)); // onto Page 2

        const dtPg = makeDataTransfer();
        chips[1].dispatchEvent(dragEvent('dragstart', dtPg));
        chips[0].dispatchEvent(dragEvent('drop', dtPg)); // Page 2 before Page 1

        expect(got).toEqual([
            ['moveelement', { id: 'el_1', pageId: 'pg_2' }],
            ['movepage', { id: 'pg_2', beforeId: 'pg_1' }]
        ]);
    });

    it('palette block: gap shows the slot; gap drop = standalone, section drop = element inside (§1/§3)', () => {
        const el = mount();
        const drops = [];
        el.addEventListener('dropblock', (e) => drops.push(e.detail));
        const dt = makeDataTransfer();
        dt.types.push('final/palette-el');

        // gaps accept blocks (unlike fields) — highlight + preventDefault
        const gap = el.shadowRoot.querySelector('.bc-gap');
        const over = dragEvent('dragover', dt);
        const pd = jest.spyOn(over, 'preventDefault');
        gap.dispatchEvent(over);
        expect(pd).toHaveBeenCalled();
        // must agree with the palette's effectAllowed='copy' or real
        // browsers cancel the drop (the org-QA bug jsdom can't see)
        expect(dt.dropEffect).toBe('copy');
        expect(gap.classList.contains('bc-gap-over')).toBe(true);

        dt.setData(
            'text/plain',
            JSON.stringify({ t: 'palette-el', elType: 'divider' })
        );
        gap.dispatchEvent(dragEvent('drop', dt));
        // into the section body → an element, appended
        el.shadowRoot
            .querySelector('.bc-section')
            .dispatchEvent(dragEvent('drop', dt));
        expect(drops).toEqual([
            { blockType: 'divider', beforeSectionId: 'sec_1', pageId: 'pg_1' },
            { blockType: 'divider', sectionId: 'sec_1', beforeId: null }
        ]);
    });

    it('block sections render as compact rows, refuse fields, and take sibling blocks before them (§3)', () => {
        const spec = JSON.parse(JSON.stringify(SPEC));
        spec.pages[0].sections.push({
            id: 'sec_blk',
            title: '',
            style: 'plain',
            block: true,
            elements: [
                { id: 'el_blk', type: 'richText', label: 'Display text' }
            ]
        });
        const el = mount({ spec });
        const block = el.shadowRoot.querySelector('.bc-block');
        expect(block.textContent).toContain('Display text');

        // a dragged FIELD gets a native no-drop over the block
        const dtField = makeDataTransfer();
        dtField.types.push(PALETTE_FIELD_MIME);
        const overField = dragEvent('dragover', dtField);
        const pdField = jest.spyOn(overField, 'preventDefault');
        block.dispatchEvent(overField);
        expect(pdField).not.toHaveBeenCalled();

        // a palette BLOCK over it = sibling insertion line + standalone drop
        const drops = [];
        el.addEventListener('dropblock', (e) => drops.push(e.detail));
        const dtEl = makeDataTransfer();
        dtEl.types.push('final/palette-el');
        block.dispatchEvent(dragEvent('dragover', dtEl));
        expect(block.classList.contains('bc-drop-before')).toBe(true);
        dtEl.setData(
            'text/plain',
            JSON.stringify({ t: 'palette-el', elType: 'spacer' })
        );
        block.dispatchEvent(dragEvent('drop', dtEl));
        expect(drops).toEqual([
            { blockType: 'spacer', beforeSectionId: 'sec_blk', pageId: 'pg_1' }
        ]);
    });

    it('palette repeater: sibling line on sections, gap + chip drops emit droprepeater (§4)', () => {
        const el = mount();
        const drops = [];
        el.addEventListener('droprepeater', (e) => drops.push(e.detail));
        const dt = makeDataTransfer();
        dt.types.push('final/palette-rep');

        // over a section → allowed, copy, sibling insertion line (never IN)
        const section = el.shadowRoot.querySelector('.bc-section');
        const over = dragEvent('dragover', dt);
        const pd = jest.spyOn(over, 'preventDefault');
        section.dispatchEvent(over);
        expect(pd).toHaveBeenCalled();
        expect(dt.dropEffect).toBe('copy');
        expect(section.classList.contains('bc-drop-before')).toBe(true);

        dt.setData('text/plain', JSON.stringify({ t: 'palette-rep' }));
        section.dispatchEvent(dragEvent('drop', dt));

        const gap = el.shadowRoot.querySelector('.bc-gap-end');
        gap.dispatchEvent(dragEvent('dragover', dt));
        expect(gap.classList.contains('bc-gap-over')).toBe(true);
        gap.dispatchEvent(dragEvent('drop', dt));

        const chips = el.shadowRoot.querySelectorAll('.bc-chip');
        chips[1].dispatchEvent(dragEvent('drop', dt));

        expect(drops).toEqual([
            { beforeSectionId: 'sec_1', pageId: 'pg_1' },
            { beforeSectionId: null, pageId: 'pg_1' },
            { pageId: 'pg_2' }
        ]);
    });

    it('repeat sections wear the child-object chip on the blueprint', () => {
        const spec = JSON.parse(JSON.stringify(SPEC));
        spec.pages[0].sections.push({
            id: 'sec_rep',
            title: 'Line items',
            repeat: { childObject: 'OrderItem__c' },
            elements: []
        });
        const el = mount({ spec });
        const chip = el.shadowRoot.querySelector('.bc-repeat');
        expect(chip.textContent).toContain('OrderItem__c');
    });

    it('the chip names the object by its label once Salesforce answers (DEFERRED 62)', async () => {
        const spec = JSON.parse(JSON.stringify(SPEC));
        spec.pages[0].sections.push({
            id: 'sec_rep',
            title: 'Line items',
            repeat: { childObject: 'OrderItem__c' },
            elements: []
        });
        const el = mount({ spec });
        getObjectInfos.emit({
            results: [
                {
                    statusCode: 200,
                    result: { apiName: 'OrderItem__c', label: 'Order Item' }
                }
            ]
        });
        await Promise.resolve();
        const chip = el.shadowRoot.querySelector('.bc-repeat');
        expect(chip.textContent).toBe('↻ repeats · Order Item');
    });

    it('element drags cannot enter a repeater section (§2 data-context signatures)', () => {
        const spec = JSON.parse(JSON.stringify(SPEC));
        spec.pages[0].sections.push({
            id: 'sec_rep',
            title: 'Line items',
            repeat: { childObject: 'OrderItem__c' },
            elements: []
        });
        const el = mount({ spec });
        const dt = makeDataTransfer();
        el.shadowRoot
            .querySelector('.bc-row')
            .dispatchEvent(dragEvent('dragstart', dt)); // parent-context field

        const repeater = el.shadowRoot.querySelectorAll('.bc-section')[1];
        const over = dragEvent('dragover', dt);
        const pd = jest.spyOn(over, 'preventDefault');
        repeater.dispatchEvent(over);
        expect(pd).not.toHaveBeenCalled(); // native no-drop, no highlight
        expect(repeater.classList.contains('bc-drop-on')).toBe(false);
    });

    // ---- calculated answers (#78) ----

    function specWithFormula(config) {
        const spec = JSON.parse(JSON.stringify(SPEC));
        spec.pages[0].sections[0].elements = [
            {
                id: 'el_f',
                type: 'formula',
                label: 'Order total',
                binding: null,
                formulaName: 'Order_Total',
                config: { resultType: 'number', ...config }
            }
        ];
        return spec;
    }

    const tags = (el) =>
        [...el.shadowRoot.querySelectorAll('.bc-badge')].map((n) =>
            n.textContent.replace(/\s+/g, ' ').trim()
        );

    it('a calculated answer shows its label and a Calculated tag', () => {
        const el = mount({ spec: specWithFormula({ showOnForm: true }) });
        const row = el.shadowRoot.querySelector('.bc-row');
        expect(row.querySelector('.bc-row-label').textContent).toContain(
            'Order total'
        );
        expect(tags(el)).toEqual(['Calculated']);
    });

    it('a calculated answer not shown on the form wears a second tag', () => {
        const el = mount({ spec: specWithFormula({ showOnForm: false }) });
        expect(tags(el)).toEqual(['Calculated', 'Not shown on the form']);
    });

    it('ordinary questions wear no such tags', () => {
        expect(tags(mount())).toEqual([]);
    });

    // the tags must not break the label's if/else: a question row shows its
    // text, never its raw type key beside it (found on the Studio host)
    it('no question row shows a type word beside its label', () => {
        const plain = mount();
        expect(plain.shadowRoot.querySelectorAll('.bc-ctype')).toHaveLength(0);
        const calc = mount({ spec: specWithFormula({ showOnForm: true }) });
        expect(calc.shadowRoot.querySelectorAll('.bc-ctype')).toHaveLength(0);
    });

    it('focusElement puts focus on that row, or the first row when it is gone', () => {
        const el = mount({ spec: specWithFormula({ showOnForm: true }) });
        const rows = [
            ...el.shadowRoot.querySelectorAll('button[data-kind="element"]')
        ];
        const last = rows[rows.length - 1];
        el.focusElement(last.dataset.id);
        expect(el.shadowRoot.activeElement).toBe(last);
        el.focusElement('el_gone');
        expect(el.shadowRoot.activeElement).toBe(rows[0]);
    });

    it('a calculated answer is refused over a repeatable section, like a file', () => {
        const spec = specWithFormula({ showOnForm: true });
        spec.pages[0].sections.push({
            id: 'sec_rep',
            title: 'Line items',
            repeat: { childObject: 'OrderItem__c' },
            elements: []
        });
        const el = mount({ spec });
        const dt = makeDataTransfer();
        el.shadowRoot
            .querySelector('.bc-row')
            .dispatchEvent(dragEvent('dragstart', dt));
        const repeater = el.shadowRoot.querySelectorAll('.bc-section')[1];
        const over = dragEvent('dragover', dt);
        const pd = jest.spyOn(over, 'preventDefault');
        repeater.dispatchEvent(over);
        expect(pd).not.toHaveBeenCalled();
        expect(repeater.classList.contains('bc-drop-on')).toBe(false);
    });

    it('canMoveElement refuses a calculated answer into a repeating group only', () => {
        const formula = { id: 'f', type: 'formula' };
        const plain = { id: 'a' };
        const repeating = { repeat: { childObject: 'X__c' } };
        expect(canMoveElement(formula, plain, repeating)).toBe(false);
        expect(canMoveElement(formula, plain, { id: 'other' })).toBe(true);
        // inside a repeat it can't move to another one either (contexts differ)
        expect(canMoveElement({ id: 'a' }, plain, plain)).toBe(true);
    });

    // ---- schema §4.1: no file elements inside repeatable sections ----
    //
    // A flat `files` array keyed by elementId can't tell entry 1's file from
    // entry 2's, so it could never be attached to the right child record — and
    // N × the base64 cap is a heap bomb. `file` is a BLOCK, and blocks
    // otherwise land anywhere, so this needs its own guard.

    /** SPEC + a repeatable section, mounted. */
    function mountWithRepeater() {
        const spec = JSON.parse(JSON.stringify(SPEC));
        spec.pages[0].sections.push({
            id: 'sec_rep',
            title: 'Line items',
            repeat: { childObject: 'OrderItem__c' },
            elements: []
        });
        return mount({ spec });
    }

    /** Mid-drag, only dataTransfer TYPES are readable — a file block stamps
     *  the generic block marker plus its own narrower one. */
    function blockDrag(isFile) {
        const dt = makeDataTransfer();
        dt.types.push(PALETTE_EL_MIME);
        if (isFile) {
            dt.types.push(PALETTE_FILE_MIME);
        }
        return dt;
    }

    function dragOver(node, dt) {
        const over = dragEvent('dragover', dt);
        const pd = jest.spyOn(over, 'preventDefault');
        node.dispatchEvent(over);
        return pd;
    }

    it('§4.1: a File Upload block is refused over a repeatable section', () => {
        const el = mountWithRepeater();
        const repeater = el.shadowRoot.querySelectorAll('.bc-section')[1];
        const dt = blockDrag(true);

        expect(dragOver(repeater, dt)).not.toHaveBeenCalled(); // native no-drop
        expect(dt.dropEffect).toBe('none');
    });

    it('§4.1: the same File Upload block IS accepted over a plain section', () => {
        const el = mountWithRepeater();
        const plain = el.shadowRoot.querySelectorAll('.bc-section')[0];
        const dt = blockDrag(true);

        expect(dragOver(plain, dt)).toHaveBeenCalled();
        expect(dt.dropEffect).toBe('copy');
    });

    it('§4.1: a File Upload block still drops in a gap (outside every section)', () => {
        const el = mountWithRepeater();
        const gap = el.shadowRoot.querySelector('.bc-gap');
        const dt = blockDrag(true);

        expect(dragOver(gap, dt)).toHaveBeenCalled();
        expect(dt.dropEffect).toBe('copy');
    });

    it("#78: a Form's calculated answer lands inside a plain section only", () => {
        const el = mountWithRepeater();
        const [plain, repeater] = el.shadowRoot.querySelectorAll('.bc-section');
        const gap = el.shadowRoot.querySelector('.bc-gap');
        const calc = () => {
            const dt = makeDataTransfer();
            dt.types.push(PALETTE_CALC_MIME);
            return dt;
        };

        const inPlain = calc();
        expect(dragOver(plain, inPlain)).toHaveBeenCalled();
        expect(inPlain.dropEffect).toBe('copy');
        const inRepeater = calc();
        expect(dragOver(repeater, inRepeater)).not.toHaveBeenCalled();
        expect(inRepeater.dropEffect).toBe('none');
        const inGap = calc();
        expect(dragOver(gap, inGap)).not.toHaveBeenCalled();
    });

    it('§4.1 is scoped to file: other blocks still enter a repeatable section', () => {
        const el = mountWithRepeater();
        const repeater = el.shadowRoot.querySelectorAll('.bc-section')[1];
        const dt = blockDrag(false); // e.g. Rich text / Divider

        expect(dragOver(repeater, dt)).toHaveBeenCalled();
        expect(dt.dropEffect).toBe('copy');
    });
});
