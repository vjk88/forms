import { createElement } from 'lwc';
import FinalElementRenderer from 'c/finalElementRenderer';

/**
 * Survey question polish (DEFERRED #25, IMPL_PLAN_SURVEY_POLISH_25.md):
 * ranking drags by the grip with finger, mouse or pen and says what moved;
 * picture tiles are named by their label and description; chosen chips go
 * bold without moving; the matrix headings stay in view.
 */
const fs = require('fs');
const path = require('path');

const css = fs
    .readFileSync(
        path.join(__dirname, '..', 'finalElementRenderer.css'),
        'utf8'
    )
    .replace(/\r\n/g, '\n')
    .replace(/\/\*[\s\S]*?\*\//g, '');

const flat = (text) => text.replace(/\s+/g, ' ').trim();

/** Declarations of every rule whose selector list contains `selector`. */
function bodiesFor(text, selector) {
    return [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter((m) =>
            m[1]
                .split(',')
                .map((s) => flat(s))
                .includes(selector)
        )
        .map((m) => flat(m[2]))
        .join(' ');
}

const flush = async () => {
    for (let i = 0; i < 4; i++) {
        // eslint-disable-next-line no-await-in-loop
        await Promise.resolve();
    }
};

function mount(element) {
    const el = createElement('c-final-element-renderer', {
        is: FinalElementRenderer
    });
    el.element = element;
    document.body.appendChild(el);
    return el;
}

afterEach(() => {
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
});

const RANKING = {
    id: 'rk',
    type: 'ranking',
    label: 'Rank these',
    config: {
        options: [
            { value: 'a', label: 'Alpha' },
            { value: 'b', label: 'Bravo' },
            { value: 'c', label: 'Charlie' },
            { value: 'd', label: 'Delta' }
        ]
    }
};

const rows = (el) => [...el.shadowRoot.querySelectorAll('li.rank-row')];
const labels = (el) =>
    rows(el).map((r) => r.querySelector('.rank-label').textContent);
const announced = (el) =>
    el.shadowRoot.querySelector('.rank-sr').textContent.trim();

/** Rows stand 50px apart, 40px tall: middles at 20, 70, 120, 170. */
function layOut(el) {
    rows(el).forEach((row, i) => {
        row.getBoundingClientRect = () => ({
            top: i * 50,
            height: 40,
            bottom: i * 50 + 40,
            left: 0,
            right: 300,
            width: 300
        });
    });
}

function pointer(type, { y = 0, id = 1, kind = 'mouse', button = 0 } = {}) {
    const e = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientY: y,
        button
    });
    Object.defineProperty(e, 'pointerId', { value: id });
    Object.defineProperty(e, 'pointerType', { value: kind });
    Object.defineProperty(e, 'isPrimary', { value: true });
    return e;
}

async function mountRanking() {
    const el = mount(RANKING);
    await flush(); // the presented order is committed once on first render
    const handler = jest.fn();
    el.addEventListener('valuechange', handler);
    layOut(el);
    return { el, handler };
}

describe('ranking: drag by the grip', () => {
    it('a grip drag shows where it lands and saves once, on release', async () => {
        const { el, handler } = await mountRanking();
        const grip = rows(el)[0].querySelector('.rank-grip');
        grip.dispatchEvent(pointer('pointerdown', { y: 20, kind: 'touch' }));
        await flush();
        expect(rows(el)[0].classList.contains('rank-dragging')).toBe(true);

        grip.dispatchEvent(pointer('pointermove', { y: 125, kind: 'touch' }));
        await flush();
        expect(rows(el)[3].classList.contains('rank-drop-before')).toBe(true);
        expect(handler).not.toHaveBeenCalled();

        grip.dispatchEvent(pointer('pointerup', { y: 125, kind: 'touch' }));
        await flush();
        expect(handler).toHaveBeenCalledTimes(1);
        expect(handler.mock.calls[0][0].detail.value).toEqual([
            'b',
            'c',
            'a',
            'd'
        ]);
        expect(labels(el)).toEqual(['Bravo', 'Charlie', 'Alpha', 'Delta']);
        expect(el.shadowRoot.querySelector('.rank-dragging')).toBeNull();
        expect(announced(el)).toBe('Alpha moved to 3 of 4');
    });

    it('dragging past the last row drops it at the end', async () => {
        const { el, handler } = await mountRanking();
        const grip = rows(el)[1].querySelector('.rank-grip');
        grip.dispatchEvent(pointer('pointerdown', { y: 70 }));
        grip.dispatchEvent(pointer('pointermove', { y: 400 }));
        await flush();
        expect(rows(el)[3].classList.contains('rank-drop-after')).toBe(true);
        grip.dispatchEvent(pointer('pointerup', { y: 400 }));
        await flush();
        expect(handler.mock.calls[0][0].detail.value).toEqual([
            'a',
            'c',
            'd',
            'b'
        ]);
    });

    it('Escape puts the item back: nothing saved, nothing said', async () => {
        const { el, handler } = await mountRanking();
        const grip = rows(el)[0].querySelector('.rank-grip');
        grip.dispatchEvent(pointer('pointerdown', { y: 20 }));
        grip.dispatchEvent(pointer('pointermove', { y: 125 }));
        await flush();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await flush();
        expect(el.shadowRoot.querySelector('.rank-drop-before')).toBeNull();
        grip.dispatchEvent(pointer('pointerup', { y: 125 }));
        await flush();
        expect(handler).not.toHaveBeenCalled();
        expect(labels(el)).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta']);
        expect(announced(el)).toBe('');
    });

    it('a cancelled pointer puts the item back', async () => {
        const { el, handler } = await mountRanking();
        const grip = rows(el)[0].querySelector('.rank-grip');
        grip.dispatchEvent(pointer('pointerdown', { y: 20 }));
        grip.dispatchEvent(pointer('pointermove', { y: 125 }));
        grip.dispatchEvent(pointer('pointercancel', { y: 125 }));
        await flush();
        expect(el.shadowRoot.querySelector('.rank-dragging')).toBeNull();
        expect(handler).not.toHaveBeenCalled();
    });

    it('a touch on the row, not the grip, starts nothing (the page can scroll)', async () => {
        const { el, handler } = await mountRanking();
        const label = rows(el)[0].querySelector('.rank-label');
        label.dispatchEvent(pointer('pointerdown', { y: 20, kind: 'touch' }));
        label.dispatchEvent(pointer('pointermove', { y: 125, kind: 'touch' }));
        label.dispatchEvent(pointer('pointerup', { y: 125, kind: 'touch' }));
        await flush();
        expect(el.shadowRoot.querySelector('.rank-dragging')).toBeNull();
        expect(handler).not.toHaveBeenCalled();
        expect(rows(el)[0].getAttribute('draggable')).toBeNull();
    });

    it('only the grip stops a finger from scrolling, and only it shows the grab cursor', () => {
        const grip = bodiesFor(css, '.rank-grip');
        expect(grip).toMatch(/touch-action:\s*none;/);
        expect(grip).toMatch(/cursor:\s*grab;/);
        const row = bodiesFor(css, '.rank-row');
        expect(row).not.toMatch(/touch-action/);
        expect(row).not.toMatch(/cursor:\s*grab/);
    });

    it('the drop line uses the mark colour', () => {
        expect(bodiesFor(css, '.rank-row.rank-drop-before::before')).toMatch(
            /background:\s*var\(--c-accent-mark,\s*var\(--c-accent\)\);/
        );
    });
});

describe('ranking: arrows say what moved and keep focus on the item', () => {
    const arrow = (el, index, delta) =>
        el.shadowRoot.querySelector(
            `button.rank-btn[data-index="${index}"][data-delta="${delta}"]`
        );
    const focused = (el) => el.shadowRoot.activeElement;

    it('second to first: focus lands on its Down arrow, which undoes the move', async () => {
        const { el, handler } = await mountRanking();
        arrow(el, 1, -1).click();
        await flush();
        expect(labels(el)).toEqual(['Bravo', 'Alpha', 'Charlie', 'Delta']);
        expect(announced(el)).toBe('Bravo moved to 1 of 4');
        expect(focused(el)).toBe(arrow(el, 0, 1));

        focused(el).click();
        await flush();
        expect(labels(el)).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta']);
        expect(announced(el)).toBe('Bravo moved to 2 of 4');
        expect(handler).toHaveBeenCalledTimes(2);
    });

    it('penultimate to last: focus lands on its Up arrow, which undoes the move', async () => {
        const { el } = await mountRanking();
        arrow(el, 2, 1).click();
        await flush();
        expect(labels(el)).toEqual(['Alpha', 'Bravo', 'Delta', 'Charlie']);
        expect(focused(el)).toBe(arrow(el, 3, -1));

        focused(el).click();
        await flush();
        expect(labels(el)).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta']);
    });

    it('an interior move keeps the same-direction arrow', async () => {
        const { el } = await mountRanking();
        arrow(el, 1, 1).click();
        await flush();
        expect(labels(el)).toEqual(['Alpha', 'Charlie', 'Bravo', 'Delta']);
        expect(focused(el)).toBe(arrow(el, 2, 1));
    });

    it('the live region is polite', async () => {
        const { el } = await mountRanking();
        expect(
            el.shadowRoot.querySelector('.rank-sr').getAttribute('aria-live')
        ).toBe('polite');
    });
});

describe('picture tiles are named by label and description', () => {
    const PICTURES = {
        id: 'pic',
        type: 'imageChoice',
        label: 'Pick a place',
        config: {
            options: [
                { value: 'a', label: 'Coast', url: '/a.png' },
                { value: 'b', label: '', alt: 'Sandy beach', url: '/b.png' },
                {
                    value: 'c',
                    label: ' Coast ',
                    alt: ' Sandy beach ',
                    url: '/c.png'
                },
                { value: 'd', label: '', alt: '', url: '/d.png' }
            ]
        }
    };

    it('label only, description only, both, neither', async () => {
        const el = mount(PICTURES);
        await flush();
        const tiles = [...el.shadowRoot.querySelectorAll('.ic-tile')];
        expect(tiles.map((t) => t.getAttribute('aria-label'))).toEqual([
            'Coast',
            'Sandy beach',
            'Coast Sandy beach',
            '(untitled)'
        ]);
        expect(
            tiles.map((t) => t.querySelector('img').getAttribute('alt'))
        ).toEqual(['', 'Sandy beach', 'Sandy beach', '']);
        // the caption shows the label; a described picture with no label
        // shows an empty one; "(untitled)" only when both are blank
        expect(
            tiles.map((t) => t.querySelector('.ic-label').textContent)
        ).toEqual(['Coast', '', 'Coast', '(untitled)']);
    });
});

describe('chosen chips go bold without moving', () => {
    const textOf = (chip) => chip.querySelector('.chip-text');

    it('yes/no, likert, scale and choice chips carry their words for the bold copy', async () => {
        const els = [
            mount({ id: 'y', type: 'yesNo', label: 'OK?' }),
            mount({ id: 'l', type: 'likert', label: 'Agree?' }),
            mount({ id: 's', type: 'nps', label: 'Recommend?' }),
            mount({
                id: 'c',
                type: 'field',
                label: 'Colour',
                config: {
                    inputType: 'picklist',
                    optionStyle: 'chips',
                    options: [
                        { value: 'r', label: 'Red' },
                        { value: 'g', label: 'Green' }
                    ]
                }
            })
        ];
        await flush();
        const chips = [
            ...els[0].shadowRoot.querySelectorAll('.yn-btn'),
            ...els[1].shadowRoot.querySelectorAll('.likert-chip'),
            ...els[2].shadowRoot.querySelectorAll('.scale-chip'),
            ...els[3].shadowRoot.querySelectorAll('.choice-chip')
        ];
        expect(els[3].shadowRoot.querySelectorAll('.choice-chip').length).toBe(
            2
        );
        expect(chips.length).toBeGreaterThan(15);
        chips.forEach((chip) => {
            const span = textOf(chip);
            expect(span).not.toBeNull();
            expect(span.dataset.text).toBe(span.textContent.trim());
            // the words appear once in the chip's own text
            expect(chip.textContent.trim()).toContain(span.dataset.text);
        });
    });

    it('the bold copy is invisible, takes no height, and has no spoken text', () => {
        const body = bodiesFor(css, '.yn-btn .chip-text::after');
        expect(body).toMatch(/content:\s*attr\(data-text\);/);
        expect(body).toMatch(/content:\s*attr\(data-text\)\s*\/\s*'';/);
        expect(body).toMatch(/visibility:\s*hidden;/);
        expect(body).toMatch(/height:\s*0;/);
        expect(body).toMatch(/font-weight:\s*700;/);
        ['.choice-chip', '.scale-chip:not(.emoji-chip)', '.mx-dot'].forEach(
            (chip) =>
                expect(bodiesFor(css, `${chip} .chip-text::after`)).toBe(body)
        );
    });
});

describe('matrix headings stay in view', () => {
    it('the header row is sticky at the top and paints the surface', () => {
        const head = bodiesFor(css, '.mx-head');
        // sticky everywhere except inside LEX, like the step and tab strips
        expect(head).toMatch(/position:\s*var\(--c-nav-sticky,\s*sticky\);/);
        // below a pinned step/tab/rail strip, never under it (finalStuck)
        expect(head).toMatch(/top:\s*var\(--c-pin-top,\s*0px\);/);
        expect(head).toMatch(
            /background-color:\s*var\(--c-card-backing,\s*var\(--c-content-bg\)\);/
        );
        expect(head).toMatch(/var\(--c-sec-fill,\s*transparent\)/);
    });
});
