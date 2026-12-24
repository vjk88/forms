import { createElement } from 'lwc';
import FinalNavOneAtATime from 'c/finalNavOneAtATime';

const PAGES = () => [
    {
        id: 'p1',
        sections: [
            { id: 's1', elements: [] },
            { id: 's2', elements: [] }
        ]
    },
    { id: 'p2', sections: [{ id: 's3', elements: [] }] }
];

async function mount(pages = PAGES()) {
    const cmp = createElement('c-final-nav-one-at-a-time', {
        is: FinalNavOneAtATime
    });
    cmp.pages = pages;
    document.body.appendChild(cmp);
    await Promise.resolve();
    return cmp;
}

const progressText = (cmp) =>
    cmp.shadowRoot.querySelector('.progress-text').textContent;

describe('c-final-nav-one-at-a-time', () => {
    it('does not let a queued panel focus override a newer correction on that screen', async () => {
        const cmp = await mount();
        const frames = [];
        const spy = jest
            .spyOn(window, 'requestAnimationFrame')
            .mockImplementation((cb) => frames.push(cb));
        try {
            cmp.shadowRoot.querySelector('.primary-btn').click();
            await Promise.resolve();
            const pages = PAGES();
            pages[0].sections[1].screenFocusRequest = 6109;
            cmp.pages = pages;
            await Promise.resolve();
            const name = cmp.shadowRoot.querySelector('.page-focus-name');
            const focus = jest.spyOn(name, 'focus');
            expect(frames.length).toBeGreaterThan(0);
            frames.forEach((cb) => cb());
            expect(focus).not.toHaveBeenCalled();
        } finally {
            spy.mockRestore();
        }
    });

    it('emits one local screen change on success and none for a gated move', async () => {
        const cmp = await mount();
        cmp.options = { paneFlow: 'oneAtATime', contentSized: true };
        cmp.pageValidity = [false, true];
        await Promise.resolve();
        const changed = jest.fn();
        cmp.addEventListener('screenchange', changed);
        const advance = () =>
            cmp.shadowRoot.querySelector('.primary-btn').click();
        advance();
        await Promise.resolve();
        advance();
        await Promise.resolve();
        expect(changed).toHaveBeenCalledTimes(1);
        expect(changed.mock.calls[0][0].bubbles).toBe(false);
    });
    it('keeps Continue usable but disables the terminal Save while the viewer is loading', async () => {
        const cmp = await mount();
        cmp.submitDisabled = true;
        const submit = jest.fn();
        cmp.addEventListener('submit', submit);
        await Promise.resolve();
        const button = () => cmp.shadowRoot.querySelector('.primary-btn');
        expect(button().disabled).toBe(false);
        button().click();
        await Promise.resolve();
        button().click();
        await Promise.resolve();
        expect(button().disabled).toBe(true);
        button().dispatchEvent(new CustomEvent('click'));
        expect(submit).not.toHaveBeenCalled();
        cmp.submitDisabled = false;
        await Promise.resolve();
        button().click();
        expect(submit).toHaveBeenCalledTimes(1);
    });
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('one section per screen on the shared engine', async () => {
        const cmp = await mount();
        expect(progressText(cmp)).toBe('1 of 3');
    });

    it('uses the configured Back and Continue labels on its own action row', async () => {
        const cmp = await mount();
        cmp.backLabel = 'Previous';
        cmp.options = { advanceLabel: 'Proceed' };
        await Promise.resolve();
        expect(
            cmp.shadowRoot.querySelector('.primary-btn').textContent.trim()
        ).toBe('Proceed');
        cmp.shadowRoot.querySelector('.primary-btn').click();
        await Promise.resolve();
        expect(
            cmp.shadowRoot.querySelector('.back-link').textContent.trim()
        ).toBe('Previous');
    });

    it('advancekey (element renderer verdict) advances only when keyboard mode is on', async () => {
        const cmp = await mount();
        cmp.options = { advanceTrigger: 'keyboard' };
        await Promise.resolve();
        const fire = () =>
            cmp.shadowRoot.querySelector('.primary-btn').dispatchEvent(
                new CustomEvent('advancekey', {
                    bubbles: true,
                    composed: true
                })
            );
        fire();
        await Promise.resolve();
        expect(progressText(cmp)).toBe('2 of 3');

        // keyboard mode off → the verdict is ignored
        cmp.options = {};
        await Promise.resolve();
        fire();
        await Promise.resolve();
        expect(progressText(cmp)).toBe('2 of 3');
    });

    it('stays put on Enter while Autofill fills the form (owner 2026-09-27)', async () => {
        const cmp = await mount();
        cmp.options = { advanceTrigger: 'keyboard' };
        cmp.locked = true;
        await Promise.resolve();
        cmp.shadowRoot
            .querySelector('.primary-btn')
            .dispatchEvent(
                new CustomEvent('advancekey', { bubbles: true, composed: true })
            );
        await Promise.resolve();
        expect(progressText(cmp)).toBe('1 of 3');

        cmp.locked = false;
        await Promise.resolve();
        cmp.shadowRoot
            .querySelector('.primary-btn')
            .dispatchEvent(
                new CustomEvent('advancekey', { bubbles: true, composed: true })
            );
        await Promise.resolve();
        expect(progressText(cmp)).toBe('2 of 3');
    });

    it('raw keydown retargeted to the renderer host is ignored (LWS: advancekey speaks instead)', async () => {
        const cmp = await mount();
        cmp.options = { advanceTrigger: 'keyboard' };
        await Promise.resolve();
        // simulate the org shape: Enter whose origin resolves to the host
        const target = cmp.shadowRoot.querySelector('.primary-btn');
        const evt = new KeyboardEvent('keydown', {
            key: 'Enter',
            bubbles: true,
            composed: true
        });
        Object.defineProperty(evt, 'composedPath', {
            value: () => [
                { tagName: 'C-FINAL-ELEMENT-RENDERER' },
                { tagName: 'DIV' }
            ]
        });
        target.dispatchEvent(evt);
        await Promise.resolve();
        expect(progressText(cmp)).toBe('1 of 3');
    });

    it('re-assigning pages preserves the screen position (review F10)', async () => {
        const cmp = await mount();
        cmp.shadowRoot.querySelector('.primary-btn').click();
        await Promise.resolve();
        expect(progressText(cmp)).toBe('2 of 3');

        // P3 visibility rules will re-pass a same-shape pages array mid-fill —
        // the user must NOT teleport back to question one.
        cmp.pages = PAGES();
        await Promise.resolve();
        expect(progressText(cmp)).toBe('2 of 3');
    });

    it('hiding an EARLIER screen keeps the user on the same screen (identity, not index)', async () => {
        const cmp = await mount();
        cmp.shadowRoot.querySelector('.primary-btn').click();
        await Promise.resolve();
        expect(progressText(cmp)).toBe('2 of 3'); // on s2

        // a rule hides s1 — the list renumbers, the user must stay on s2
        cmp.pages = [
            {
                id: 'p1',
                sections: [{ id: 's2', elements: [] }]
            },
            { id: 'p2', sections: [{ id: 's3', elements: [] }] }
        ];
        await Promise.resolve();
        // pre-fix: index 1 was kept, silently landing the user on s3
        expect(progressText(cmp)).toBe('1 of 2');
    });

    it('shrinking the screen list clamps the position (review F10)', async () => {
        const cmp = await mount();
        cmp.shadowRoot.querySelector('.primary-btn').click();
        await Promise.resolve();
        cmp.shadowRoot.querySelector('.primary-btn').click();
        await Promise.resolve();
        expect(progressText(cmp)).toBe('3 of 3');

        cmp.pages = [{ id: 'p1', sections: [{ id: 's1', elements: [] }] }];
        await Promise.resolve();
        expect(progressText(cmp)).toBe('1 of 1');
    });

    it('F8 advance-denial: forward off an invalid page dispatches advanceblocked and stays put', async () => {
        const cmp = await mount();
        cmp.pageValidity = [false, true];
        await Promise.resolve();
        const blocked = [];
        cmp.addEventListener('advanceblocked', (e) => blocked.push(e.detail));

        // s1 → s2 stays INSIDE page 1 — free even while the page is invalid
        cmp.shadowRoot.querySelector('.primary-btn').click();
        await Promise.resolve();
        expect(progressText(cmp)).toBe('2 of 3');
        expect(blocked).toHaveLength(0);

        // s2 → s3 crosses to page 2 — denied, announced, position kept
        cmp.shadowRoot.querySelector('.primary-btn').click();
        await Promise.resolve();
        expect(progressText(cmp)).toBe('2 of 3');
        expect(blocked).toEqual([{ pageIndex: 0 }]);

        // valid page → the same move goes through
        cmp.pageValidity = [true, true];
        await Promise.resolve();
        cmp.shadowRoot.querySelector('.primary-btn').click();
        await Promise.resolve();
        expect(progressText(cmp)).toBe('3 of 3');
    });

    it('last screen swaps the primary to Submit and dispatches submit', async () => {
        const cmp = await mount([
            { id: 'p1', sections: [{ id: 's1', elements: [] }] }
        ]);
        const handler = jest.fn();
        cmp.addEventListener('submit', handler);
        const btn = cmp.shadowRoot.querySelector('.primary-btn');
        expect(btn.textContent).toBe('Submit');
        btn.click();
        expect(handler).toHaveBeenCalled();
    });
});
