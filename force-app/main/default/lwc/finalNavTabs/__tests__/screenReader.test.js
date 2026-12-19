import { createElement } from 'lwc';
import FinalNavTabs from 'c/finalNavTabs';

/**
 * What a screen reader hears in Tabbed pages (DEFERRED 39): every tab names
 * the panel it controls and the panel is named by the active tab.
 */
const PAGES = [
    {
        id: 'p1',
        name: 'Details',
        sections: [{ id: 's1', title: 'Contact details', elements: [] }]
    },
    {
        id: 'p2',
        name: 'Preferences',
        sections: [{ id: 's2', title: 'How to reach you', elements: [] }]
    }
];

const flush = () => Promise.resolve();

function mount(tag, Ctor, props) {
    const el = createElement(tag, { is: Ctor });
    Object.assign(el, props);
    document.body.appendChild(el);
    return el;
}

/** The section titles rendered inside a host, through the zones shadow. */
function sectionHeadings(root) {
    return [...root.querySelectorAll('c-final-layout-zones')].flatMap((z) =>
        [...z.shadowRoot.querySelectorAll('c-final-section-renderer')].map(
            (s) => s.shadowRoot.querySelector('.sec-title')
        )
    );
}

describe('Tabbed pages: the panel is tied to its tab', () => {
    it('leaves arrow, Home and End focus to the viewer and only scrolls the strip horizontally', async () => {
        const cmp = mount('c-final-nav-tabs', FinalNavTabs, {
            pages: PAGES,
            options: { contentSized: true },
            currentPageIndex: 0
        });
        const root = cmp.shadowRoot,
            list = root.querySelector('[role=tablist]');
        const tabs = root.querySelectorAll('[role=tab]');
        list.getBoundingClientRect = () => ({
            top: 44,
            left: 0,
            right: 200,
            width: 200,
            height: 40
        });
        root.querySelector('.tab-strip').getBoundingClientRect =
            list.getBoundingClientRect;
        cmp.addEventListener('pagechange', (e) => {
            cmp.currentPageIndex = e.detail.index;
        });
        for (const [key, index] of [
            ['End', 1],
            ['Home', 0],
            ['ArrowRight', 1],
            ['ArrowLeft', 0]
        ]) {
            list.dispatchEvent(new KeyboardEvent('keydown', { key }));
            // Each key starts from the tab selected by the preceding key.
            // eslint-disable-next-line no-await-in-loop
            await flush();
            tabs[index].getBoundingClientRect = () => ({
                top: 44,
                left: index ? 190 : -80,
                right: index ? 280 : 10,
                width: 90,
                height: 40
            });
            cmp.focusDestination('tab');
            expect(root.activeElement).toBe(tabs[index]);
            expect(list.scrollLeft).toBe(index ? 80 : 0);
            expect(cmp.getPanelTop('tab')).toBe(44);
        }
    });
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('every tab controls the panel, and the panel is named by the active tab', async () => {
        const el = mount('c-final-nav-tabs', FinalNavTabs, {
            pages: PAGES,
            currentPageIndex: 0
        });
        await flush();
        const tabs = [...el.shadowRoot.querySelectorAll('[role="tab"]')];
        const panel = el.shadowRoot.querySelector('[role="tabpanel"]');
        expect(panel.id).toBeTruthy();
        tabs.forEach((tab) => {
            expect(tab.getAttribute('aria-controls')).toBe(panel.id);
        });
        expect(tabs[0].id).not.toBe(tabs[1].id);
        expect(panel.getAttribute('aria-labelledby')).toBe(tabs[0].id);

        el.currentPageIndex = 1;
        await flush();
        expect(panel.getAttribute('aria-labelledby')).toBe(tabs[1].id);
    });

    it('section titles in a tab stay h3: the tab strip is not a heading', async () => {
        const el = mount('c-final-nav-tabs', FinalNavTabs, {
            pages: PAGES,
            currentPageIndex: 0
        });
        await flush();
        const [title] = sectionHeadings(el.shadowRoot);
        expect(title.tagName).toBe('H3');
    });
    it('a page with no name is a Step, as in the stepper', async () => {
        const el = mount('c-final-nav-tabs', FinalNavTabs, {
            pages: [
                { ...PAGES[0], name: '' },
                { ...PAGES[1], name: undefined }
            ],
            currentPageIndex: 0
        });
        await flush();
        const tabs = [...el.shadowRoot.querySelectorAll('[role="tab"]')];
        expect(tabs.map((t) => t.textContent.trim())).toEqual([
            'Step 1',
            'Step 2'
        ]);
    });
});
