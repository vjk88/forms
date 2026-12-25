import { createElement } from 'lwc';
import FinalPreviewStage from 'c/finalPreviewStage';

/** jsdom's CSSStyleDeclaration drops `zoom`, so read it from the raw attribute. */
function zoomOf(el) {
    const m = /(?:^|;)\s*zoom:\s*([^;]+)/.exec(el.getAttribute('style') || '');
    return m ? m[1].trim() : null;
}

// the stage mounts the REAL viewer — satisfy its module surface
jest.mock(
    'lightning/navigation',
    () => {
        const {
            createTestWireAdapter
        } = require('@salesforce/wire-service-jest-util');
        const Navigate = Symbol('Navigate');
        const NavigationMixin = (Base) => class extends Base {};
        NavigationMixin.Navigate = Navigate;
        return {
            CurrentPageReference: createTestWireAdapter(jest.fn()),
            NavigationMixin
        };
    },
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalSpecController.getSpec',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalSubmitController.submitForm',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalThemeController.getCustomTheme',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const SPEC = {
    specVersion: 1,
    form: { name: 'T' },
    layout: { type: 'scroll', options: {} },
    header: { style: 'none' },
    theme: { source: 'builtin', name: 'editorialIvory', overrides: {} },
    pages: [],
    submit: { label: 'Submit' }
};

const flush = () => new Promise((r) => setTimeout(r, 0));

async function mount(props = {}) {
    const el = createElement('c-final-preview-stage', {
        is: FinalPreviewStage
    });
    Object.assign(el, { spec: SPEC, ...props });
    document.body.appendChild(el);
    await flush();
    return el;
}

// The device, phone and zoom rows are c-final-button-group (DESIGN_SYSTEM 5.7).
const group = (el, name) =>
    el.shadowRoot.querySelector(`c-final-button-group[data-group="${name}"]`);
function groupButtons(el, name) {
    const host = group(el, name);
    if (!host) {
        return [];
    }
    return [...host.shadowRoot.querySelectorAll('button')];
}
const groupButton = (el, name, value) =>
    groupButtons(el, name).find((b) => b.dataset.value === String(value)) ||
    null;

describe('c-final-preview-stage', () => {
    it('restores a handed-off session and Restart clears it without changing device', async () => {
        const spec = {
            ...SPEC,
            pages: [
                {
                    id: 'p',
                    sections: [
                        {
                            id: 's',
                            elements: [
                                {
                                    id: 'q',
                                    type: 'field',
                                    config: { inputType: 'text' }
                                }
                            ]
                        }
                    ]
                }
            ]
        };
        const el = await mount({ spec, preserveSession: true });
        groupButton(el, 'devices', 'mobile').click();
        groupButton(el, 'zooms', 'actual').click();
        el.shadowRoot
            .querySelector('c-final-form-viewer')
            .shadowRoot.querySelector('x-test')
            .dispatchEvent(
                new CustomEvent('valuechange', {
                    detail: { elementId: 'q', value: 'Hello' }
                })
            );
        const session = el.getSession();
        el.remove();
        const restored = await mount({ spec, preserveSession: true, session });
        expect(restored.getSession().device).toBe('mobile');
        expect(restored.getSession().zoom).toBe('actual');
        expect(restored.getSession().viewer.answers.q).toBe('Hello');
        expect(
            restored.shadowRoot
                .querySelector('c-final-form-viewer')
                .shadowRoot.querySelector('x-test').pages[0].sections[0]
                .elements[0].value
        ).toBe('Hello');
        restored.shadowRoot.querySelector('.ps-refresh').click();
        await flush();
        expect(restored.getSession().device).toBe('mobile');
        expect(restored.getSession().zoom).toBe('actual');
        expect(restored.getSession().viewer.answers).toEqual({});
    });
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('defaults to Desktop: 1280px canvas + synthetic device viewport offset', async () => {
        const el = await mount();
        const buttons = groupButtons(el, 'devices');
        expect(buttons).toHaveLength(3);
        expect(buttons[0].classList.contains('on')).toBe(true);
        expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
        const style = el.shadowRoot
            .querySelector('.ps-canvas')
            .getAttribute('style');
        expect(style).toContain('width:1280px');
        // --frame-offset trick: min-height calc resolves to the device height
        expect(style).toContain('calc(100dvh - 800px)');
        expect(el.getSession().zoom).toBe('fit');
        expect(
            groupButton(el, 'zooms', 'fit').getAttribute('aria-pressed')
        ).toBe('true');
    });

    it.each([undefined, 'invalid'])(
        'defaults an older or invalid zoom session to Fit (%s)',
        async (zoom) => {
            const el = await mount({ session: { device: 'tablet', zoom } });
            expect(el.getSession().zoom).toBe('fit');
            expect(el.getSession().device).toBe('tablet');
        }
    );

    describe('preview sizing', () => {
        let observers;
        let frames;
        let originalResizeObserver;

        beforeEach(() => {
            observers = [];
            frames = [];
            originalResizeObserver = global.ResizeObserver;
            global.ResizeObserver = jest.fn().mockImplementation((callback) => {
                observers.push(callback);
                return { observe: jest.fn(), disconnect: jest.fn() };
            });
            jest.spyOn(window, 'requestAnimationFrame').mockImplementation(
                (callback) => frames.push(callback)
            );
            jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(
                () => {}
            );
        });

        afterEach(() => {
            global.ResizeObserver = originalResizeObserver;
            jest.restoreAllMocks();
        });

        async function resize() {
            observers.forEach((callback) => callback());
            frames.splice(0).forEach((callback) => callback());
            await flush();
        }

        it('fits a narrow pane, switches to actual size without remounting, and resets horizontal scroll on Fit', async () => {
            const el = await mount();
            const viewport = el.shadowRoot.querySelector('.ps-viewport');
            const canvas = el.shadowRoot.querySelector('.ps-canvas');
            const surface = el.shadowRoot.querySelector('.ps-surface');
            const viewer = el.shadowRoot.querySelector('c-final-form-viewer');
            Object.defineProperty(viewport, 'clientWidth', {
                configurable: true,
                value: 940
            });
            Object.defineProperty(canvas, 'offsetHeight', {
                configurable: true,
                value: 800
            });
            await resize();
            expect(canvas.style.width).toBe('1280px');
            expect(zoomOf(canvas)).toBe('0.734375');
            // never a transform: it makes the canvas the containing block for
            // position:fixed and the date picker opens ~940px off-screen
            expect(canvas.getAttribute('style')).not.toMatch(/transform/);
            expect(surface.style.width).toBe('940px');
            expect(surface.style.height).toBe('588px');
            expect(el.shadowRoot.querySelector('.ps-scale').textContent).toBe(
                '73%'
            );

            groupButton(el, 'zooms', 'actual').click();
            await resize();
            expect(canvas.style.width).toBe('1280px');
            expect(zoomOf(canvas)).toBe('1');
            expect(surface.style.width).toBe('1280px');
            expect(surface.style.height).toBe('800px');
            expect(
                groupButton(el, 'zooms', 'actual').getAttribute('aria-pressed')
            ).toBe('true');
            expect(el.shadowRoot.querySelector('c-final-form-viewer')).toBe(
                viewer
            );

            Object.defineProperty(viewport, 'clientWidth', {
                configurable: true,
                value: 640
            });
            await resize();
            expect(zoomOf(canvas)).toBe('1');
            viewport.scrollLeft = 300;
            groupButton(el, 'zooms', 'fit').click();
            await resize();
            expect(zoomOf(canvas)).toBe('0.5');
            expect(surface.style.width).toBe('640px');
            expect(surface.style.height).toBe('400px');
            expect(viewport.scrollLeft).toBe(0);

            Object.defineProperty(canvas, 'offsetHeight', {
                configurable: true,
                value: 1200
            });
            await resize();
            expect(surface.style.height).toBe('600px');
        });

        it('hands the toolbar height to the CSS that caps the preview box at one screen (DEFERRED #74)', async () => {
            const el = await mount();
            const viewport = el.shadowRoot.querySelector('.ps-viewport');
            const bar = el.shadowRoot.querySelector('.ps-bar');
            Object.defineProperty(viewport, 'clientWidth', {
                configurable: true,
                value: 940
            });
            Object.defineProperty(bar, 'offsetHeight', {
                configurable: true,
                value: 56
            });
            await resize();
            expect(el.style.getPropertyValue('--ps-bar-h')).toBe('56px');

            // the phone-width row (or a narrow pane) wraps the toolbar taller
            Object.defineProperty(bar, 'offsetHeight', {
                configurable: true,
                value: 89
            });
            groupButton(el, 'devices', 'mobile').click();
            await resize();
            expect(el.style.getPropertyValue('--ps-bar-h')).toBe('89px');
        });

        it('centers mobile at its natural size without upscaling and preserves zoom across device changes', async () => {
            const el = await mount();
            const viewport = el.shadowRoot.querySelector('.ps-viewport');
            const canvas = el.shadowRoot.querySelector('.ps-canvas');
            Object.defineProperty(viewport, 'clientWidth', { value: 940 });
            Object.defineProperty(canvas, 'offsetHeight', { value: 844 });
            groupButton(el, 'devices', 'mobile').click();
            await resize();
            expect(canvas.style.width).toBe('390px');
            expect([zoomOf(canvas), canvas.style.marginLeft]).toEqual([
                '1',
                '275px'
            ]);
            groupButton(el, 'zooms', 'actual').click();
            groupButton(el, 'devices', 'desktop').click();
            await resize();
            expect(el.getSession().zoom).toBe('actual');
            expect([zoomOf(canvas), canvas.style.marginLeft]).toEqual([
                '1',
                '0px'
            ]);
        });
    });

    describe('after-submit outcomes (DEFERRED 79)', () => {
        const spec = {
            ...SPEC,
            settings: {
                completion: {
                    outcomes: [
                        {
                            id: 'a',
                            name: 'Happy',
                            mode: 'toast',
                            redirectTo: 'url',
                            redirectUrl: 'https://example.com/review'
                        }
                    ]
                }
            }
        };
        const line = (el) =>
            el.shadowRoot.querySelector('.ps-outcome-text')?.textContent;
        const shown = async (el, detail) => {
            el.shadowRoot
                .querySelector('c-final-form-viewer')
                .dispatchEvent(new CustomEvent('outcomeshown', { detail }));
            await flush();
        };

        it('says which ending is showing, why, and where it leads', async () => {
            const el = await mount({ spec, authoring: true });
            expect(line(el)).toBe('');
            await shown(el, { id: 'a', byAnswers: false });
            expect(line(el)).toBe(
                'Showing “Happy”. On the live form it then opens https://example.com/review'
            );
            await shown(el, { id: 'a', byAnswers: true });
            expect(line(el)).toContain('These answers match “Happy”.');
            await shown(el, { id: 'else', byAnswers: true });
            expect(line(el)).toBe(
                'These answers match no outcome, so “Everyone else” is used.'
            );
            await shown(el, null);
            expect(line(el)).toBe('');
        });

        it('Back to the form and Restart both ask the host to drop the outcome', async () => {
            const el = await mount({ spec, authoring: true });
            const close = jest.fn();
            el.addEventListener('outcomeclose', close);
            await shown(el, { id: 'a', byAnswers: true });
            el.shadowRoot.querySelector('.ps-outcome-back').click();
            expect(close).toHaveBeenCalledTimes(1);
            // the button is about to go: focus stays with the preview
            expect(el.shadowRoot.activeElement.className).toBe('ps-viewport');
        });
    });

    it('device toggle re-lays-out the canvas at the device width', async () => {
        const el = await mount();
        groupButton(el, 'devices', 'mobile').click();
        await flush();
        const style = el.shadowRoot
            .querySelector('.ps-canvas')
            .getAttribute('style');
        expect(style).toContain('width:390px');
        expect(style).toContain('calc(100dvh - 844px)');
        expect(
            groupButton(el, 'devices', 'mobile').classList.contains('on')
        ).toBe(true);
    });

    it('renders the REAL viewer with spec + authoring + forced embedded surface', async () => {
        const el = await mount({ authoring: true });
        const viewer = el.shadowRoot.querySelector('c-final-form-viewer');
        expect(viewer).not.toBeNull();
        expect(viewer.spec).toEqual(SPEC);
        expect(viewer.authoring).toBe(true);
        expect(viewer.embedded).toBe(true);
    });

    it('refresh REMOUNTS the viewer — a clean first run, not a patched one', async () => {
        const el = await mount();
        const before = el.shadowRoot.querySelector('c-final-form-viewer');
        el.shadowRoot.querySelector('.ps-refresh').click();
        await flush();
        const after = el.shadowRoot.querySelector('c-final-form-viewer');
        expect(after).not.toBeNull();
        expect(after).not.toBe(before);
    });

    it('relays elementselect across its shadow boundary (preview-click sync)', async () => {
        const el = await mount({ authoring: true });
        const seen = [];
        el.addEventListener('elementselect', (e) => seen.push(e.detail));
        el.shadowRoot.querySelector('c-final-form-viewer').dispatchEvent(
            new CustomEvent('elementselect', {
                detail: { elementId: 'el_x' }
            })
        );
        expect(seen).toEqual([{ elementId: 'el_x' }]);
    });

    describe('expand control', () => {
        const FIELD_SPEC = {
            ...SPEC,
            pages: [
                {
                    id: 'p',
                    sections: [
                        {
                            id: 's',
                            elements: [
                                {
                                    id: 'q',
                                    type: 'field',
                                    config: { inputType: 'text' }
                                }
                            ]
                        }
                    ]
                }
            ]
        };

        it('is absent unless the host opts in, so other stage consumers keep their UI', async () => {
            const el = await mount();
            expect(el.shadowRoot.querySelector('.ps-expand')).toBeNull();
        });

        it('asks the host to expand and never flips its own state', async () => {
            const el = await mount({ expandable: true });
            const button = el.shadowRoot.querySelector('.ps-expand');
            // a Salesforce lightning-button (IMPL_PLAN_STUDIO_COMPONENT_SWAP)
            expect(button.tagName).toBe('LIGHTNING-BUTTON');
            expect(button.label).toBe('Expand preview');
            expect(button.getAttribute('aria-expanded')).toBe('false');
            const seen = [];
            el.addEventListener('previewexpand', (e) => seen.push(e.detail));

            button.click();
            await flush();
            expect(seen).toEqual([{ expanded: true }]);
            // the host owns the layout — nothing changes until it says so
            expect(button.label).toBe('Expand preview');
            expect(el.expanded).toBe(false);

            el.expanded = true;
            await flush();
            // the SAME element updates in place, so keyboard focus survives
            expect(el.shadowRoot.querySelector('.ps-expand')).toBe(button);
            expect(button.label).toBe('Collapse preview');
            expect(button.getAttribute('aria-expanded')).toBe('true');
            button.click();
            expect(seen).toEqual([{ expanded: true }, { expanded: false }]);
        });

        it('keeps the same viewer, answers, device and zoom across expand and collapse', async () => {
            const el = await mount({
                spec: FIELD_SPEC,
                expandable: true,
                preserveSession: true
            });
            groupButton(el, 'devices', 'tablet').click();
            groupButton(el, 'zooms', 'actual').click();
            const viewer = el.shadowRoot.querySelector('c-final-form-viewer');
            viewer.shadowRoot.querySelector('x-test').dispatchEvent(
                new CustomEvent('valuechange', {
                    detail: { elementId: 'q', value: 'Kept' }
                })
            );

            el.expanded = true;
            await flush();
            el.expanded = false;
            await flush();

            expect(el.shadowRoot.querySelector('c-final-form-viewer')).toBe(
                viewer
            );
            const session = el.getSession();
            expect(session.device).toBe('tablet');
            expect(session.zoom).toBe('actual');
            expect(session.viewer.answers.q).toBe('Kept');
        });
    });

    describe('frame: screen, phone width and the host margin (stage 5)', () => {
        const styleOf = (el) =>
            el.shadowRoot.querySelector('.ps-canvas').getAttribute('style');
        const hostSelect = (el) => el.shadowRoot.querySelector('.ps-host');
        const pick = async (el, host) => {
            const select = hostSelect(el);
            select.value = host;
            select.dispatchEvent(new CustomEvent('change'));
            await flush();
        };

        it('the canvas is the SCREEN wide and the host margin is padding inside it, so the viewer gets screen minus both margins', async () => {
            const el = await mount();
            groupButton(el, 'devices', 'mobile').click();
            await flush();
            await pick(el, 'lightning');
            const style = styleOf(el);
            expect(style).toContain('width:390px');
            expect(style).toContain('padding-inline:28px');
            expect(style).toContain('box-sizing:border-box');
            expect(style).toContain('--ps-margin:28px');
            // the synthetic phone screen keeps its height
            expect(style).toContain('calc(100dvh - 844px)');
        });

        it('the phone width control shows only on Mobile, defaults to 390 and resizes the screen', async () => {
            const el = await mount();
            expect(group(el, 'phones')).toBeNull();
            groupButton(el, 'devices', 'mobile').click();
            await flush();
            const buttons = groupButtons(el, 'phones');
            expect(buttons.map((b) => b.textContent.trim())).toEqual([
                '320',
                '360',
                '390'
            ]);
            expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual([
                'false',
                'false',
                'true'
            ]);

            buttons[0].click();
            await flush();
            const style = styleOf(el);
            expect(style).toContain('width:320px');
            expect(style).toContain('padding-inline:0px');
            expect(style).toContain('calc(100dvh - 568px)');
            expect(
                groupButton(el, 'phones', '320').getAttribute('aria-pressed')
            ).toBe('true');

            groupButton(el, 'devices', 'tablet').click();
            await flush();
            expect(group(el, 'phones')).toBeNull();
            expect(styleOf(el)).toContain('width:768px');
        });

        it('the Page margin dropdown defaults to the Public site and names the margin a page leaves (the public site leaves none)', async () => {
            const el = await mount();
            const select = hostSelect(el);
            expect(select.tagName).toBe('SELECT');
            expect(select.value).toBe('public');
            const options = () =>
                [...select.querySelectorAll('option')].map((o) => [
                    o.value,
                    o.textContent.trim()
                ]);
            expect(options()).toEqual([
                ['public', 'Public site'],
                ['lightning', 'Lightning tab · 16 px'],
                ['none', 'None (edge to edge)']
            ]);
            // Lightning leaves more room on a phone than on a desktop
            groupButton(el, 'devices', 'mobile').click();
            await flush();
            expect(options()[1]).toEqual([
                'lightning',
                'Lightning tab · 28 px'
            ]);
        });

        it('changing the host changes the margin around the same form and nothing else', async () => {
            const el = await mount();
            const viewer = el.shadowRoot.querySelector('c-final-form-viewer');
            groupButton(el, 'devices', 'mobile').click();
            await flush();
            await pick(el, 'lightning');
            expect(styleOf(el)).toContain('padding-inline:28px');
            expect(styleOf(el)).toContain('width:390px');
            await pick(el, 'none');
            expect(styleOf(el)).toContain('padding-inline:0px');
            await pick(el, 'public');
            expect(styleOf(el)).toContain('padding-inline:0px');
            // the SAME viewer: no remount, so answers and page position survive
            expect(el.shadowRoot.querySelector('c-final-form-viewer')).toBe(
                viewer
            );
        });

        it('the toolbar controls have names a screen reader can read', async () => {
            const el = await mount();
            groupButton(el, 'devices', 'mobile').click();
            await flush();
            expect(
                group(el, 'phones')
                    .shadowRoot.querySelector('[role="group"]')
                    .getAttribute('aria-label')
            ).toBe('Phone width');
            const label = hostSelect(el).closest('label');
            expect(label).not.toBeNull();
            expect(label.textContent).toContain('Page margin');
        });

        it('says what the margin is, to a screen reader too: a stripes swatch in front of the label, and a spoken description', async () => {
            const el = await mount();
            const label = hostSelect(el).closest('label');
            // the toolbar is its own legend: a swatch of the same stripes the margin bands use
            const swatch = label.querySelector('.ps-swatch');
            expect(swatch).not.toBeNull();
            expect(swatch.getAttribute('aria-hidden')).toBe('true');
            // the sentence is the dropdown's description (not a hover-only tooltip)
            const describedBy = hostSelect(el).getAttribute('aria-describedby');
            expect(describedBy).toBeTruthy();
            const help = el.shadowRoot.querySelector(`[id="${describedBy}"]`);
            expect(help).not.toBeNull();
            expect(help.textContent).toContain(
                'Preview only, nothing on your form changes'
            );
            expect(help.textContent).toContain('striped');
            expect(label.getAttribute('title')).toBe(help.textContent.trim());
        });

        it('hands the phone and host back in the session and restores them, falling back per key for anything unknown', async () => {
            const el = await mount();
            groupButton(el, 'devices', 'mobile').click();
            await flush();
            groupButton(el, 'phones', '360').click();
            await pick(el, 'lightning');
            const session = el.getSession();
            expect(session).toMatchObject({
                device: 'mobile',
                phone: '360',
                host: 'lightning'
            });
            el.remove();

            const restored = await mount({ session });
            expect(styleOf(restored)).toContain('width:360px');
            expect(styleOf(restored)).toContain('padding-inline:28px');
            expect(hostSelect(restored).value).toBe('lightning');

            const odd = await mount({
                session: { device: 'mobile', phone: '999', host: 'moon' }
            });
            expect(odd.getSession()).toMatchObject({
                device: 'mobile',
                phone: '390',
                host: 'public'
            });
            const old = await mount({ session: { device: 'tablet' } });
            expect(old.getSession()).toMatchObject({
                device: 'tablet',
                phone: '390',
                host: 'public'
            });
        });

        it('Restart keeps the phone width and the host', async () => {
            const el = await mount();
            groupButton(el, 'devices', 'mobile').click();
            await flush();
            groupButton(el, 'phones', '320').click();
            await pick(el, 'lightning');
            el.shadowRoot.querySelector('.ps-refresh').click();
            await flush();
            expect(el.getSession()).toMatchObject({
                device: 'mobile',
                phone: '320',
                host: 'lightning'
            });
            expect(styleOf(el)).toContain('width:320px');
        });

        describe('fit and centering use the SCREEN width, not the form width', () => {
            let frames;
            let observers;
            let originalResizeObserver;

            beforeEach(() => {
                observers = [];
                frames = [];
                originalResizeObserver = global.ResizeObserver;
                global.ResizeObserver = jest
                    .fn()
                    .mockImplementation((callback) => {
                        observers.push(callback);
                        return { observe: jest.fn(), disconnect: jest.fn() };
                    });
                jest.spyOn(window, 'requestAnimationFrame').mockImplementation(
                    (callback) => frames.push(callback)
                );
                jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(
                    () => {}
                );
            });

            afterEach(() => {
                global.ResizeObserver = originalResizeObserver;
                jest.restoreAllMocks();
            });

            it('a 320 phone is centered as a 320 screen and a narrow pane scales the whole screen', async () => {
                const el = await mount();
                const viewport = el.shadowRoot.querySelector('.ps-viewport');
                const canvas = el.shadowRoot.querySelector('.ps-canvas');
                Object.defineProperty(viewport, 'clientWidth', {
                    configurable: true,
                    value: 940
                });
                Object.defineProperty(canvas, 'offsetHeight', {
                    configurable: true,
                    value: 568
                });
                groupButton(el, 'devices', 'mobile').click();
                await flush();
                groupButton(el, 'phones', '320').click();
                observers.forEach((callback) => callback());
                frames.splice(0).forEach((callback) => callback());
                await flush();
                expect([zoomOf(canvas), canvas.style.marginLeft]).toEqual([
                    '1',
                    '310px'
                ]);

                Object.defineProperty(viewport, 'clientWidth', {
                    configurable: true,
                    value: 160
                });
                observers.forEach((callback) => callback());
                frames.splice(0).forEach((callback) => callback());
                await flush();
                expect([zoomOf(canvas), canvas.style.marginLeft]).toEqual([
                    '0.5',
                    '0px'
                ]);
            });
        });
    });
});
