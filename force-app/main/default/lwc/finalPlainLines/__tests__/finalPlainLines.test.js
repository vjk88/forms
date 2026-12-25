import { linesAbove, linesAbovePages } from 'c/finalPlainLines';

const sec = (id, extra) => ({
    id,
    title: id,
    elements: [{ id: `${id}_e`, type: 'field' }],
    ...extra
});
const block = (id, type = 'field') => ({
    id,
    block: true,
    elements: [{ id: `${id}_e`, type }]
});
/** A loose question its own rule hides: the wrapper stays, empty. */
const hidden = (id) => ({ id, block: true, elements: [] });
const el = (type) => ({ id: type, type });

describe('linesAbove', () => {
    it.each([
        ['between sections only', [sec('a'), sec('b'), sec('c')], [0, 1, 1]],
        [
            'a hidden question first draws none above the first section',
            [hidden('x'), sec('a'), sec('b')],
            [0, 0, 1]
        ],
        [
            'a hidden question in the middle leaves one line, not two',
            [sec('a'), hidden('x'), sec('b')],
            [0, 0, 1]
        ],
        [
            'a hidden question last leaves none behind',
            [sec('a'), hidden('x')],
            [0, 0]
        ],
        [
            'loose questions in a row stay one group',
            [sec('a'), block('b'), hidden('x'), block('c'), sec('d')],
            [0, 1, 0, 0, 1]
        ],
        [
            'a Divider placed between sections is not doubled',
            [sec('a'), block('b', 'divider'), sec('c')],
            [0, 0, 0]
        ],
        [
            'a Spacer placed between sections is left as space',
            [sec('a'), block('b', 'spacer'), sec('c')],
            [0, 0, 0]
        ],
        [
            'a Divider closing a section is not doubled',
            [sec('a', { elements: [el('field'), el('divider')] }), sec('b')],
            [0, 0]
        ],
        [
            'a Spacer closing a section still gets the line',
            [sec('a', { elements: [el('field'), el('spacer')] }), sec('b')],
            [0, 1]
        ],
        [
            'a section with a box of its own needs none',
            [sec('a'), sec('b', { surface: { bg: '#fec' } }), sec('c')],
            [0, 0, 0]
        ],
        [
            'a titled section with no questions still counts',
            [sec('a', { elements: [] }), sec('b')],
            [0, 1]
        ]
    ])('%s', (_name, sections, expected) => {
        expect(linesAbove(sections)).toEqual(expected.map(Boolean));
    });

    it('nothing to draw', () => {
        expect(linesAbove(undefined)).toEqual([]);
    });
});

describe('linesAbovePages', () => {
    const page = (...sections) => ({ sections });
    it.each([
        ['between pages', [page(sec('a')), page(sec('b'))], [0, 1]],
        [
            'pages with nothing showing are skipped',
            [page(), page(sec('a')), page(hidden('x')), page(sec('b'))],
            [0, 0, 0, 1]
        ],
        [
            'a page that ends with a Divider is not doubled',
            [page(sec('a'), block('d', 'divider')), page(sec('b'))],
            [0, 0]
        ],
        [
            'loose questions carry on across pages',
            [page(block('a')), page(block('b'))],
            [0, 0]
        ],
        ['a page without sections', [{}, page(sec('a'))], [0, 0]]
    ])('%s', (_name, pages, expected) => {
        expect(linesAbovePages(pages)).toEqual(expected.map(Boolean));
    });
});
