import { createElement } from 'lwc';
import FinalNavStepper from 'c/finalNavStepper';
import FinalNavRail from 'c/finalNavRail';
import FinalNavSplitHero from 'c/finalNavSplitHero';
import FinalNavOneAtATime from 'c/finalNavOneAtATime';
import FinalNavTabs from 'c/finalNavTabs';

// Focus lands on the page after Next, so the page needs a name to announce.
const pages = [
    { id: 'p1', name: 'About you', sections: [] },
    { id: 'p2', name: '', sections: [] }
];
const mount = async (is, currentPageIndex, more) => {
    const nav = createElement('c-nav', { is });
    Object.assign(nav, {
        pages,
        currentPageIndex,
        pageValidity: [true, true],
        ...more
    });
    document.body.appendChild(nav);
    await Promise.resolve();
    return nav.shadowRoot;
};

describe('the page that takes focus after Next', () => {
    afterEach(() => document.body.replaceChildren());

    it.each([
        ['Stepper', FinalNavStepper],
        ['Rail', FinalNavRail],
        ['Split Hero', FinalNavSplitHero]
    ])('%s: a group named after the page, or its step', async (name, is) => {
        for (const [index, label] of ['About you', 'Step 2'].entries()) {
            // eslint-disable-next-line no-await-in-loop
            const panel = (await mount(is, index)).querySelector('.page-panel');
            expect(panel.getAttribute('role')).toBe('group');
            expect(panel.getAttribute('aria-label')).toBe(label);
        }
    });

    it.each([
        ['One at a time', FinalNavOneAtATime],
        ['Split Hero, one at a time', FinalNavSplitHero]
    ])('%s: the section title, the page, or its step', async (name, is) => {
        for (const [title, page, label] of [
            ['Contact', 'About you', 'Contact'],
            ['', 'About you', 'About you'],
            ['', '', 'Step 1']
        ]) {
            // eslint-disable-next-line no-await-in-loop
            const root = await mount(is, 0, {
                options: { paneFlow: 'oneAtATime' },
                pages: [
                    {
                        id: 'p',
                        name: page,
                        sections: [{ id: 's', title, elements: [] }]
                    }
                ]
            });
            const panel = root.querySelector('.screen-panel');
            expect(panel.getAttribute('role')).toBe('group');
            expect(panel.getAttribute('aria-label')).toBe(label);
        }
    });

    it('Tabs: the tab panel around it already carries the name', async () => {
        const root = await mount(FinalNavTabs, 0);
        const panel = root.querySelector('.page-panel');
        expect(panel.hasAttribute('role')).toBe(false);
        expect(
            panel.closest('[role="tabpanel"]').getAttribute('aria-labelledby')
        ).toBe(root.querySelector('[aria-selected="true"]').id);
    });
});
