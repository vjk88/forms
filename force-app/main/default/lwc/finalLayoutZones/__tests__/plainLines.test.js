import { createElement } from 'lwc';
import FinalLayoutZones from 'c/finalLayoutZones';
import FinalNavScroll from 'c/finalNavScroll';

// Section style: Plain has no box, so a thin line shows where a section ends.
const sec = (id) => ({ id, title: id, elements: [] });
// (which sections get one is pinned in c/finalPlainLines)
const block = (id, type = 'field') => ({
    id,
    block: true,
    elements: [{ id: `${id}_e`, type }]
});

function mount(tag, is, props) {
    const el = createElement(tag, { is });
    Object.assign(el, props);
    document.body.appendChild(el);
    return el;
}

const lines = (zones) =>
    [...zones.shadowRoot.querySelectorAll('c-final-section-renderer')].map(
        (s) => s.classList.contains('zone-ruled')
    );

const zonesOf = (sections, flat = true) =>
    lines(
        mount('c-final-layout-zones', FinalLayoutZones, {
            sections,
            zones: { flat }
        })
    );

afterEach(() => {
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
});

describe('the line between Plain sections', () => {
    it('sits between sections, never above the first', () => {
        expect(zonesOf([sec('a'), sec('b'), sec('c')])).toEqual([
            false,
            true,
            true
        ]);
    });

    it('is not drawn for any other section style', () => {
        expect(zonesOf([sec('a'), sec('b')], false)).toEqual([false, false]);
    });

    it('loose questions in a row stay one group', () => {
        expect(zonesOf([sec('a'), block('b'), block('c'), sec('d')])).toEqual([
            false,
            true,
            false,
            true
        ]);
    });

    it.each(['divider', 'spacer'])(
        'a %s the author placed is not doubled',
        (type) => {
            expect(zonesOf([sec('a'), block('b', type), sec('c')])).toEqual([
                false,
                false,
                false
            ]);
        }
    );
});

describe('a loose question that a rule hides', () => {
    const empty = { id: 'h', block: true, elements: [] };
    const classes = (sections, flat = true) =>
        [
            ...mount('c-final-layout-zones', FinalLayoutZones, {
                sections,
                zones: { flat }
            }).shadowRoot.querySelectorAll('c-final-section-renderer')
        ].map((s) => s.classList.contains('zone-empty'));

    it('takes no room in a Plain form', () => {
        expect(classes([sec('a'), empty, sec('b')])).toEqual([
            false,
            true,
            false
        ]);
    });

    it('stays when the preview says why it is hidden', () => {
        const why = { ...empty, previewHidden: [{ id: 'x', index: 0 }] };
        expect(classes([sec('a'), why])).toEqual([false, false]);
    });

    it('is left alone in every other section style', () => {
        expect(classes([sec('a'), empty], false)).toEqual([false, false]);
    });
});

describe('the line between pages in Continuous scroll', () => {
    const pages = [
        { id: 'p0', sections: [] },
        { id: 'p1', name: 'Contact', sections: [sec('a')] },
        { id: 'p2', name: 'Project', sections: [sec('b')] },
        { id: 'p3', name: 'Hidden', sections: [] },
        { id: 'p4', name: 'Confirm', sections: [sec('c')] }
    ];
    const ruled = (options) =>
        [
            ...mount('c-final-nav-scroll', FinalNavScroll, {
                pages,
                options
            }).shadowRoot.querySelectorAll('.page-block')
        ].map((b) => b.classList.contains('page-ruled'));

    it('parts pages that have questions, and skips empty ones', () => {
        expect(ruled({ flat: true })).toEqual([
            false,
            false,
            true,
            false,
            true
        ]);
    });

    it('steps aside when page dividers already draw a line', () => {
        expect(ruled({ flat: true, showDividers: true })).not.toContain(true);
    });

    it('is not drawn for any other section style', () => {
        expect(ruled({})).not.toContain(true);
    });
});
