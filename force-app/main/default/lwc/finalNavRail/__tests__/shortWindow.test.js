import { createElement } from 'lwc';
import FinalNavRail from 'c/finalNavRail';

// Docked, only the questions scroll, in the height left under the header. In a
// short window (a laptop at 150% zoom) that left them a sliver or nothing, so
// there the whole page scrolls instead.
const realHeight = window.innerHeight;
let top;

function windowHeight(px) {
    Object.defineProperty(window, 'innerHeight', {
        configurable: true,
        writable: true,
        value: px
    });
}

async function mount(options = {}) {
    const cmp = createElement('c-final-nav-rail', { is: FinalNavRail });
    cmp.options = options;
    cmp.pages = [
        { id: 'p1', title: 'One', sections: [] },
        { id: 'p2', title: 'Two', sections: [] }
    ];
    document.body.appendChild(cmp);
    await Promise.resolve();
    await Promise.resolve();
    return cmp;
}

const classes = (cmp) => [...cmp.shadowRoot.querySelector('.layout').classList];

describe('c-final-nav-rail in a short window', () => {
    beforeEach(() => {
        top = 233;
        jest.spyOn(
            HTMLElement.prototype,
            'getBoundingClientRect'
        ).mockImplementation(() => ({ top, left: 0, right: 0, height: 0 }));
    });

    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.restoreAllMocks();
        windowHeight(realHeight);
    });

    it('lets the page scroll when the header leaves too little room', async () => {
        windowHeight(433);
        const cmp = await mount();
        expect(classes(cmp)).not.toContain('dock');
        expect(classes(cmp)).toContain('sticky-rail');
    });

    it('keeps the page still when there is room', async () => {
        windowHeight(650);
        expect(classes(await mount())).toContain('dock');
    });

    it('follows zooming in and back out', async () => {
        windowHeight(900);
        const cmp = await mount();
        expect(classes(cmp)).toContain('dock');

        windowHeight(433);
        window.dispatchEvent(new CustomEvent('resize'));
        await Promise.resolve();
        expect(classes(cmp)).not.toContain('dock');

        windowHeight(900);
        window.dispatchEvent(new CustomEvent('resize'));
        await Promise.resolve();
        expect(classes(cmp)).toContain('dock');
    });

    it('stops listening once it is gone', async () => {
        const removed = jest.spyOn(window, 'removeEventListener');
        const cmp = await mount();
        document.body.removeChild(cmp);
        expect(removed.mock.calls.map(([name]) => name)).toContain('resize');
    });
});
