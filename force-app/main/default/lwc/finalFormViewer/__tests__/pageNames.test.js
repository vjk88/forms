import { createElement } from 'lwc';
import FinalNavStepper from 'c/finalNavStepper';
import FinalNavRail from 'c/finalNavRail';
import FinalNavSplitHero from 'c/finalNavSplitHero';
import FinalNavOneAtATime from 'c/finalNavOneAtATime';
import FinalNavTabs from 'c/finalNavTabs';

// Focus lands on the page's name after Next. A screen reader reads out all of
// whatever takes focus, so the questions must stay outside it.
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
    return nav;
};

const names = (nav, label) => {
    const name = nav.shadowRoot.querySelector('.page-focus-name');
    expect(name).not.toBeNull();
    expect(name.textContent).toBe(label);
    expect(name.tabIndex).toBe(-1);
    expect(name.childElementCount).toBe(0);
    // straight before the questions, so the next Tab reaches the first one
    expect(name.nextElementSibling.tagName).toBe('C-FINAL-LAYOUT-ZONES');
    expect(nav.focusDestination()).toBe(true);
    expect(nav.shadowRoot.activeElement === name).toBe(true);
    // the box around the questions neither takes focus nor repeats the name
    const panel = name.parentElement;
    for (const attr of ['tabindex', 'role', 'aria-label'])
        expect(panel.hasAttribute(attr)).toBe(false);
};

describe('the page name that takes focus after Next', () => {
    afterEach(() => document.body.replaceChildren());

    it.each([
        ['Stepper', FinalNavStepper],
        ['Rail', FinalNavRail],
        ['Split Hero', FinalNavSplitHero],
        ['Tabs', FinalNavTabs]
    ])('%s: the page, or its step', async (_, is) => {
        for (const [index, label] of ['About you', 'Step 2'].entries()) {
            // eslint-disable-next-line no-await-in-loop
            names(await mount(is, index), label);
        }
    });

    it.each([
        ['One at a time', FinalNavOneAtATime],
        ['Split Hero, one at a time', FinalNavSplitHero]
    ])('%s: the section title, the page, or its step', async (_, is) => {
        for (const [title, page, label] of [
            ['Contact', 'About you', 'Contact'],
            ['', 'About you', 'About you'],
            ['', '', 'Step 1']
        ]) {
            // eslint-disable-next-line no-await-in-loop
            const nav = await mount(is, 0, {
                options: { paneFlow: 'oneAtATime' },
                pages: [
                    {
                        id: 'p',
                        name: page,
                        sections: [{ id: 's', title, elements: [] }]
                    }
                ]
            });
            names(nav, label);
        }
    });

    it('Tabs: the name sits in the tab panel its tab already names', async () => {
        const root = (await mount(FinalNavTabs, 0)).shadowRoot;
        expect(
            root
                .querySelector('.page-focus-name')
                .closest('[role="tabpanel"]')
                .getAttribute('aria-labelledby')
        ).toBe(root.querySelector('[aria-selected="true"]').id);
    });
});
