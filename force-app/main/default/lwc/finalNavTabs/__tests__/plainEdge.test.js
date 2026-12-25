import { createElement } from 'lwc';
import FinalNavTabs from 'c/finalNavTabs';

// Section style: Plain puts the first tab on the questions' edge, so a side
// fades only while tabs are scrolled out of sight there.
const pages = [
    { id: 'p1', name: 'One', sections: [] },
    { id: 'p2', name: 'Two', sections: [] }
];

async function mount(options, { scrollLeft = 0, scrollWidth = 300 } = {}) {
    const el = createElement('c-final-nav-tabs', { is: FinalNavTabs });
    Object.assign(el, { pages, options });
    document.body.appendChild(el);
    const list = el.shadowRoot.querySelector('.tab-list');
    Object.defineProperty(list, 'clientWidth', { value: 300 });
    Object.defineProperty(list, 'scrollWidth', { value: scrollWidth });
    list.scrollLeft = scrollLeft;
    list.dispatchEvent(new CustomEvent('scroll'));
    await Promise.resolve();
    return el.shadowRoot.querySelector('.tab-strip').className;
}

afterEach(() => {
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
});

describe('Tabbed pages with Section style: Plain', () => {
    it('no fade while every tab fits', async () => {
        expect(await mount({ flat: true })).toBe(
            'tab-strip edge-flat strip-underline'
        );
    });

    it.each([
        ['the start', 0, 'more-end', 'more-start'],
        ['the end', 200, 'more-start', 'more-end']
    ])(
        'scrolled to %s: only the other side fades',
        async (_n, scrollLeft, yes, no) => {
            const cls = await mount(
                { flat: true },
                { scrollLeft, scrollWidth: 500 }
            );
            expect(cls).toContain(yes);
            expect(cls).not.toContain(no);
        }
    );

    it('in the middle both sides fade', async () => {
        const cls = await mount(
            { flat: true },
            { scrollLeft: 100, scrollWidth: 500 }
        );
        expect(cls).toContain('more-start more-end');
    });

    it('any other section style keeps the strip it has', async () => {
        expect(await mount({}, { scrollLeft: 100, scrollWidth: 500 })).toBe(
            'tab-strip'
        );
    });
});
