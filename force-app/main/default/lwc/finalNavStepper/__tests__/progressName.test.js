import { createElement } from 'lwc';
import FinalNavStepper from 'c/finalNavStepper';

/** The bar says what it is and where the person is, also when the author hides
 *  the "Step 1 of 3" line. */
const page = (n) => ({ id: `p${n}`, name: `Page ${n}`, sections: [] });
const mount = (props) => {
    const nav = createElement('c-final-nav-stepper', { is: FinalNavStepper });
    Object.assign(nav, {
        pages: [page(1), page(2), page(3)],
        currentPageIndex: 0,
        options: { mode: 'progressBar' },
        ...props
    });
    document.body.appendChild(nav);
    return nav;
};
const bars = (nav) => [
    ...nav.shadowRoot.querySelectorAll('[role="progressbar"]')
];
const read = (bar) =>
    ['aria-label', 'aria-valuenow', 'aria-valuetext'].map((a) =>
        bar.getAttribute(a)
    );

afterEach(() => document.body.replaceChildren());

it.each([false, true])('step count shown: %s', (showStepCount) => {
    const nav = mount({ options: { mode: 'progressBar', showStepCount } });
    expect(bars(nav).map(read)).toEqual([
        ['Form progress', '33', 'Step 1 of 3']
    ]);
});

it('follows the last step and a page that a rule hides', async () => {
    const nav = mount({ currentPageIndex: 2 });
    expect(read(bars(nav)[0]).slice(1)).toEqual(['100', 'Step 3 of 3']);
    nav.pages = [page(1), page(3)];
    nav.currentPageIndex = 0;
    await Promise.resolve();
    expect(read(bars(nav)[0]).slice(1)).toEqual(['50', 'Step 1 of 2']);
});

it('says no count when no page applies', () => {
    const nav = mount({ pages: [] });
    expect(bars(nav).every((b) => !b.hasAttribute('aria-valuetext'))).toBe(
        true
    );
});
