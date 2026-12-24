import { createElement } from 'lwc';
import FinalNavSplitHero from 'c/finalNavSplitHero';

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

async function mount(options = {}, pages = PAGES()) {
    const cmp = createElement('c-final-nav-split-hero', {
        is: FinalNavSplitHero
    });
    cmp.options = options;
    cmp.pages = pages;
    document.body.appendChild(cmp);
    await Promise.resolve();
    return cmp;
}

describe('c-final-nav-split-hero', () => {
    it('keeps a destination for a focused page with no visible questions', async () => {
        const cmp = await mount({ paneFlow: 'pages', contentSized: true });
        const panel = cmp.shadowRoot.querySelector('.page-panel');
        panel.getBoundingClientRect = () => ({
            top: 171,
            width: 348,
            height: 0
        });
        expect(cmp.focusDestination('panel')).toBe(true);
        expect(cmp.getPanelTop('panel')).toBe(171);
        panel.hidden = true;
        expect(cmp.getPanelTop('panel')).toBeNull();
    });
    it('does not let a queued panel focus override a newer correction on that screen', async () => {
        const cmp = await mount({ paneFlow: 'oneAtATime' });
        const frames = [];
        const spy = jest
            .spyOn(window, 'requestAnimationFrame')
            .mockImplementation((cb) => frames.push(cb));
        try {
            cmp.shadowRoot.querySelector('.advance-btn').click();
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
        const cmp = await mount({ paneFlow: 'oneAtATime', contentSized: true });
        cmp.options = { paneFlow: 'oneAtATime', contentSized: true };
        cmp.pageValidity = [false, true];
        await Promise.resolve();
        const changed = jest.fn();
        cmp.addEventListener('screenchange', changed);
        const advance = () =>
            cmp.shadowRoot.querySelector('.advance-btn').click();
        advance();
        await Promise.resolve();
        advance();
        await Promise.resolve();
        expect(changed).toHaveBeenCalledTimes(1);
        expect(changed.mock.calls[0][0].bubbles).toBe(false);
    });
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it.each([true, false])(
        'content sizing keeps pane settings with bleed %s',
        async (fullBleed) => {
            const cmp = await mount({
                contentSized: true,
                fullBleed,
                side: 'right',
                ratio: 'third'
            });
            const cls = cmp.shadowRoot.querySelector('.layout').classList;
            expect(cls.contains('content-sized')).toBe(true);
            expect(cls.contains(fullBleed ? 'mode-bleed' : 'mode-card')).toBe(
                true
            );
            expect(cls.contains('side-right')).toBe(true);
            expect(cls.contains('ratio-third')).toBe(true);
        }
    );
    it('re-assigning pages preserves the screen position (review F10)', async () => {
        const cmp = await mount({ paneFlow: 'oneAtATime' });
        const text = () =>
            cmp.shadowRoot.querySelector('.progress-text').textContent;
        expect(text()).toBe('Step 1 of 3');
        cmp.shadowRoot.querySelector('.advance-btn').click();
        await Promise.resolve();
        expect(text()).toBe('Step 2 of 3');

        cmp.pages = PAGES();
        await Promise.resolve();
        expect(text()).toBe('Step 2 of 3');
    });

    it('uses configured Back and Continue labels in conversational pane flow', async () => {
        const cmp = await mount({
            paneFlow: 'oneAtATime',
            advanceLabel: 'Proceed'
        });
        cmp.backLabel = 'Previous';
        await Promise.resolve();
        expect(
            cmp.shadowRoot.querySelector('.advance-btn').textContent.trim()
        ).toBe('Proceed');
        cmp.shadowRoot.querySelector('.advance-btn').click();
        await Promise.resolve();
        expect(
            cmp.shadowRoot.querySelector('.back-link').textContent.trim()
        ).toBe('Previous');
    });

    it('theme-dressed pane (no config) consumes header tokens', async () => {
        const cmp = await mount({});
        const pane = cmp.shadowRoot.querySelector('.pane');
        expect(pane.getAttribute('style')).toContain('var(--c-header-bg)');
        expect(pane.getAttribute('style')).toContain('var(--c-header-text)');
    });

    it('legacy paneBg is ignored — pane stays theme-dressed (sweep slice 3a)', async () => {
        const cmp = await mount({ paneBg: '#fff', paneBgOpacity: 40 });
        const pane = cmp.shadowRoot.querySelector('.pane');
        expect(pane.getAttribute('style')).toContain('var(--c-header-bg)');
        expect(pane.getAttribute('style')).not.toContain('rgba(255');
    });

    it('mapped banner image paints on its own layer at the image opacity; the pane keeps the fill', async () => {
        const cmp = await mount({
            paneImage: { url: 'https://x/img.png', opacity: 40 }
        });
        const pane = cmp.shadowRoot.querySelector('.pane');
        const style = pane.getAttribute('style');
        expect(style).toContain('var(--c-header-bg)');
        expect(style).toContain('var(--c-header-bg-gradient, none)');
        expect(style).toContain('var(--c-header-text)');
        expect(style).not.toContain('url(');
        // the banner replaces the theme's header photo
        expect(style).not.toContain('--c-header-bg-image');
        expect(style).toContain('background-image: none,');
        const layer = pane.querySelector('.banner-layer');
        expect(layer.getAttribute('aria-hidden')).toBe('true');
        expect(layer.getAttribute('style')).toContain(
            'url("https://x/img.png")'
        );
        expect(layer.getAttribute('style')).toContain('opacity: 0.4');
    });

    it('no mapped banner → no banner layer', async () => {
        const cmp = await mount({});
        expect(cmp.shadowRoot.querySelector('.pane .banner-layer')).toBeNull();
        expect(
            cmp.shadowRoot.querySelector('.pane').getAttribute('style')
        ).toContain('var(--c-header-bg-image, none)');
    });

    it('viewer bleed prop wins over options; options stay the direct-mount fallback', async () => {
        // prop false beats the default-ON fullBleed option
        let cmp = await mount({});
        cmp.bleed = false;
        await Promise.resolve();
        expect(cmp.shadowRoot.querySelector('.layout').className).not.toContain(
            'mode-bleed'
        );
        // prop true beats an explicit fullBleed:false
        cmp = await mount({ fullBleed: false });
        cmp.bleed = true;
        await Promise.resolve();
        expect(cmp.shadowRoot.querySelector('.layout').className).toContain(
            'mode-bleed'
        );
    });

    it('conversational controls row honors the arrangement (audit fix)', async () => {
        const cmp = await mount({ paneFlow: 'oneAtATime' });
        // default = this layout's registry split
        expect(cmp.shadowRoot.querySelector('.controls').className).toContain(
            'arr-split'
        );
        cmp.arrangement = 'together-left';
        await Promise.resolve();
        expect(cmp.shadowRoot.querySelector('.controls').className).toContain(
            'arr-start'
        );
        cmp.arrangement = 'together-right';
        await Promise.resolve();
        expect(cmp.shadowRoot.querySelector('.controls').className).toContain(
            'arr-end'
        );
    });

    it('carded owns the screen (mode-card); bleed is mode-bleed; sticky is gone', async () => {
        // carded (fullBleed:false): the card fills the screen, questions scroll
        let cls = (await mount({ fullBleed: false })).shadowRoot.querySelector(
            '.layout'
        ).className;
        expect(cls).toContain('mode-card');
        expect(cls).not.toContain('mode-bleed');
        // the retired sticky option changes nothing
        cls = (
            await mount({ fullBleed: false, sticky: false })
        ).shadowRoot.querySelector('.layout').className;
        expect(cls).toContain('mode-card');
        expect(cls).not.toContain('sticky-pane');
        // bleed (default)
        cls = (await mount({ sticky: true })).shadowRoot.querySelector(
            '.layout'
        ).className;
        expect(cls).toContain('mode-bleed');
        expect(cls).not.toContain('mode-card');
        expect(cls).not.toContain('sticky-pane');
    });

    it('carded CSS: screen-high layout, full-height pane, the questions column scrolls', () => {
        const css = require('fs')
            .readFileSync(
                require('path').join(__dirname, '..', 'finalNavSplitHero.css'),
                'utf8'
            )
            .replace(/\/\*[\s\S]*?\*\//g, '');
        expect(css).toMatch(
            /\.mode-card\s*\{[^}]*height:[^;]*100dvh - var\(--frame-offset, 0px\) - var\(--frame-chrome-y, 0px\)/
        );
        expect(css).toMatch(/\.mode-card \.pane\s*\{[^}]*min-height:\s*0;/);
        expect(css).toMatch(/\.mode-card \.form\s*\{[^}]*overflow-y:\s*auto;/);
        expect(css).not.toMatch(/sticky-pane/);
        const frame = require('fs').readFileSync(
            require('path').join(
                __dirname,
                '..',
                '..',
                'finalPageFrame',
                'finalPageFrame.css'
            ),
            'utf8'
        );
        expect(frame).toMatch(
            /--frame-chrome-y:\s*calc\(var\(--frame-pad-top\) \+ 3 \* var\(--c-space-6\) \+ 4px\)/
        );
    });

    it('progress dots carry no hard-coded color classes (review F5 rides currentColor)', async () => {
        const cmp = await mount({});
        const dots = cmp.shadowRoot.querySelectorAll('.dot');
        expect(dots.length).toBe(2); // Pages flow: one per page
        expect(dots[0].className).toBe('dot active');
    });

    it('title + subtitle default to the CENTER zone (owner arrangement 2026-07-12)', async () => {
        const cmp = await mount({ paneTitle: 'T', paneSubtitle: 'S' });
        expect(
            cmp.shadowRoot.querySelector('.zone-center .pane-title')
        ).not.toBeNull();
        expect(
            cmp.shadowRoot.querySelector('.zone-center .pane-subtitle')
        ).not.toBeNull();
        expect(cmp.shadowRoot.querySelector('.zone-top').children.length).toBe(
            0
        );
    });

    it('Pane side + width options drive layout classes (sweep BUILD slice 2)', async () => {
        const cmp = await mount({ side: 'right', ratio: 'third' });
        const layout = cmp.shadowRoot.querySelector('.layout');
        expect(layout.classList.contains('side-right')).toBe(true);
        expect(layout.classList.contains('ratio-third')).toBe(true);

        const def = await mount({});
        const dl = def.shadowRoot.querySelector('.layout');
        expect(dl.classList.contains('side-left')).toBe(true);
        expect(dl.classList.contains('ratio-half')).toBe(true);
    });

    it('blockPlacement is ignored (reader deleted — sweep DELETE 2026-07-18)', async () => {
        const cmp = await mount({
            paneTitle: 'T',
            blockPlacement: { title: 'top' }
        });
        expect(
            cmp.shadowRoot.querySelector('.zone-top .pane-title')
        ).toBeNull();
        expect(
            cmp.shadowRoot.querySelector('.zone-center .pane-title')
        ).not.toBeNull();
    });

    it('highlight placement aboveTitle renders the kicker BEFORE the title, no divider', async () => {
        const cmp = await mount({
            paneTitle: 'T',
            paneHighlight: { text: 'H', placement: 'aboveTitle' }
        });
        const center = cmp.shadowRoot.querySelector('.zone-center');
        const kids = Array.from(center.children).map((el) =>
            el.tagName.toLowerCase()
        );
        expect(kids[0]).toBe('c-final-form-highlight');
        expect(kids[1]).toBe('div'); // .pane-title follows the kicker
        expect(cmp.shadowRoot.querySelector('.pane-divider')).toBeNull();
    });

    it('bottom highlight = highlight → divider → progress; no highlight, no divider', async () => {
        let cmp = await mount({ paneHighlight: { text: 'H' } });
        expect(
            cmp.shadowRoot.querySelector('.zone-bottom c-final-form-highlight')
        ).not.toBeNull();
        const divider = cmp.shadowRoot.querySelector('.pane-divider');
        expect(divider).not.toBeNull();
        // divider sits between the zones and the progress footer
        expect(
            divider.nextElementSibling.className.includes('pane-progress')
        ).toBe(true);

        cmp = await mount({});
        expect(cmp.shadowRoot.querySelector('.pane-divider')).toBeNull();
    });

    it('pane title renders rich text (header.title is a richtext field)', async () => {
        const cmp = await mount({
            paneTitle: '<p>See <em>your</em> numbers</p>'
        });
        const rich = cmp.shadowRoot.querySelector(
            '.pane-title lightning-formatted-rich-text'
        );
        expect(rich).not.toBeNull();
        expect(rich.value).toBe('<p>See <em>your</em> numbers</p>');
    });
});
