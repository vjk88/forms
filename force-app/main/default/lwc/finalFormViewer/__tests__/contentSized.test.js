import { createElement } from 'lwc';
import FinalFormViewer from 'c/finalFormViewer';

jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));

function find(root, selector) {
    const direct = root.querySelector(selector);
    if (direct) return direct;
    for (const child of root.querySelectorAll('*')) {
        if (child.shadowRoot) {
            const found = find(child.shadowRoot, selector);
            if (found) return found;
        }
    }
    return null;
}

async function mount(
    contentSized,
    {
        repeat = false,
        type = 'scroll',
        paneFlow = 'pages',
        navigation = false
    } = {}
) {
    const viewer = createElement('c-final-form-viewer', {
        is: FinalFormViewer
    });
    const options = { paneFlow, contentSized: !contentSized };
    const spec = {
        specVersion: 1,
        form: { name: 'Contacts', targetObject: 'Case' },
        layout: { type, options },
        header: { style: 'none' },
        theme: null,
        submit: { label: 'Send' },
        pages: [
            {
                id: 'p1',
                name: 'Details',
                sections: [
                    {
                        id: 'contacts',
                        style: 'plain',
                        columns: 2,
                        ...(repeat ? { repeat: { min: 1, max: 3 } } : {}),
                        elements: [
                            {
                                id: 'contact',
                                type: 'field',
                                label: 'Contact',
                                binding: { object: 'Case', field: 'ContactId' },
                                config: {
                                    inputType: 'reference',
                                    renderAs: 'Filtered_Search'
                                },
                                lookupConfig: {
                                    targetObject: 'Contact',
                                    searchFields: ['Name'],
                                    displayFields: ['Name']
                                }
                            },
                            {
                                id: 'address',
                                type: 'field',
                                label: 'Address',
                                config: {
                                    inputType: 'address',
                                    addressSearch: true
                                }
                            }
                        ]
                    }
                ]
            }
        ]
    };
    if (navigation) {
        spec.pages = [1, 2, 3].map((n) => ({
            id: 'p' + n,
            name: 'Page ' + n,
            sections: (n === 1 ? ['a', 'b'] : ['a']).map((key) => ({
                id: 'section' + n + key,
                style: 'plain',
                columns: 1,
                elements: [
                    {
                        id: 'field' + n + key,
                        type: 'field',
                        label: 'Name ' + n + key,
                        render: { inputType: 'text' },
                        ...(n === 2
                            ? {
                                  required: true,
                                  validation: [{ type: 'required' }]
                              }
                            : {})
                    }
                ]
            }))
        }));
    }
    viewer.formId = 'a0F1';
    viewer.versionId = 'a0V1';
    viewer.contentSized = contentSized;
    viewer.spec = spec;
    document.body.appendChild(viewer);
    await new Promise((resolve) => setTimeout(resolve, 0));
    return { viewer, options, root: viewer.shadowRoot };
}

describe.each([false, true])('content sizing %s', (contentSized) => {
    let frames, focus;
    beforeEach(() => {
        frames = new Map();
        // jsdom's selector engine cannot resolve inherited visibility across
        // the nested question shadows. Real CSS is exercised in browser QA.
        jest.spyOn(window, 'getComputedStyle').mockReturnValue({
            visibility: 'visible',
            getPropertyValue: () => ''
        });
        let id = 0;
        jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
            frames.set(++id, cb);
            return id;
        });
        jest.spyOn(window, 'cancelAnimationFrame').mockImplementation((token) =>
            frames.delete(token)
        );
        jest.spyOn(
            HTMLElement.prototype,
            'getBoundingClientRect'
        ).mockReturnValue({
            top: 96,
            height: 80,
            width: 350,
            left: 0,
            right: 350
        });
        focus = jest.spyOn(HTMLElement.prototype, 'focus');
    });
    afterEach(() => jest.restoreAllMocks());
    async function tick() {
        await Promise.resolve();
        const callbacks = [...frames.values()];
        frames.clear();
        callbacks.forEach((cb) => cb());
        await Promise.resolve();
    }
    async function navigate(type, paneFlow) {
        const { root, viewer } = await mount(contentSized, {
            navigation: true,
            type,
            paneFlow
        });
        const nav = root.querySelector('.viewer-surface').firstElementChild;
        const bar = root.querySelector('c-final-submit-bar');
        const requests = [];
        viewer.addEventListener('viewscroll', (e) => {
            expect(e.bubbles).toBe(false);
            requests.push(e.detail.top);
        });
        await tick();
        expect(requests).toEqual([]);
        const move = (target, event, detail) =>
            target.dispatchEvent(new CustomEvent(event, { detail }));
        return { nav, bar, viewer, requests, move };
    }
    it.each(['stepper', 'tabs', 'rail', 'splitHero'])(
        'owns Next, Back and equal-height focus in %s',
        async (type) => {
            const { nav, bar, requests, move } = await navigate(type);
            move(bar, 'next');
            await tick();
            const panel = nav.shadowRoot.querySelector('.page-panel');
            expect(requests).toEqual(contentSized ? [96] : []);
            expect(panel.tabIndex).toBe(-1);
            // every form moves focus to the new page; only a website frame
            // asks its parent to scroll
            // (compared as true/false: printing a live element crashes Jest)
            expect(nav.shadowRoot.activeElement === panel).toBe(true);
            expect(focus.mock.calls.some(([opts]) => opts?.preventScroll)).toBe(
                true
            );
            move(bar, 'back');
            await tick();
            expect(requests).toEqual(contentSized ? [96, 96] : []);
            expect(
                nav.shadowRoot.activeElement ===
                    nav.shadowRoot.querySelector('.page-panel')
            ).toBe(true);
        }
    );
    it.each(['stepper', 'tabs', 'rail', 'splitHero'])(
        'shows the start of the new page in %s, in the form itself',
        async (type) => {
            const { nav, bar, move } = await navigate(type);
            const start = nav.shadowRoot.querySelector(
                '.stuck-sentinel, .page-start'
            );
            const shown = [];
            // The start of a Split Hero page is drawn again with the page.
            HTMLElement.prototype.scrollIntoView = function reveal(options) {
                shown.push([this.className, options.block]);
            };
            try {
                move(bar, 'next');
                await tick();
            } finally {
                delete HTMLElement.prototype.scrollIntoView;
            }
            expect(Boolean(start)).toBe(true);
            expect(shown).toEqual(
                contentSized ? [] : [[start.className, 'nearest']]
            );
        }
    );
    it.each(['stepper', 'tabs', 'rail'])(
        'leaves focus alone when a page is picked in %s',
        async (type) => {
            const { nav, move } = await navigate(type);
            focus.mockClear();
            move(nav, 'pagechange', { index: 1 });
            await tick();
            expect(focus.mock.calls.length > 0).toBe(contentSized);
        }
    );
    it.each(['stepper', 'tabs', 'rail', 'accordion', 'scroll'])(
        'only accepts real page choices in %s',
        async (type) => {
            const { nav, move, requests } = await navigate(type);
            move(nav, 'pagechange', { index: 0 });
            await tick();
            expect(requests).toEqual([]);
            move(nav, 'pagechange', { index: 1 });
            await tick();
            const active =
                contentSized && !['accordion', 'scroll'].includes(type);
            expect(requests).toEqual(active ? [96] : []);
            expect(
                nav.shadowRoot.activeElement?.getAttribute('aria-selected') ===
                    'true'
            ).toBe(active && type === 'tabs');
            move(nav, 'pagechange', { index: 1 });
            move(nav, 'valuechange', {
                elementId: 'field2a',
                value: 'Example'
            });
            await tick();
            expect(requests).toHaveLength(active ? 1 : 0);
        }
    );
    it.each(['oneAtATime', 'splitHero'])(
        'one request for each same and cross-page screen move in %s',
        async (type) => {
            const { nav, requests } = await navigate(type, 'oneAtATime');
            for (let i = 1; i <= 2; i++) {
                nav.shadowRoot
                    .querySelector('.primary-btn,.advance-btn')
                    .click();
                // Each action must finish rendering before the next click.
                // eslint-disable-next-line no-await-in-loop
                await tick();
                expect(requests).toHaveLength(contentSized ? i : 0);
                expect(nav.shadowRoot.activeElement).toBe(
                    nav.shadowRoot.querySelector('.screen-panel')
                );
            }
            nav.shadowRoot.querySelector('.primary-btn,.advance-btn').click();
            await tick();
            expect(requests).toHaveLength(contentSized ? 3 : 0);
        }
    );
    it('cancels stale focus and scroll when an advance is immediately blocked', async () => {
        const { bar, requests, move, nav } = await navigate('stepper');
        move(bar, 'next');
        await Promise.resolve();
        const pending = jest.fn();
        nav.shadowRoot.querySelector('.page-panel').focus = pending;
        move(bar, 'next');
        await tick();
        expect(pending).not.toHaveBeenCalled();
        expect(requests).toEqual(contentSized ? [96] : []);
    });
    it.each(['stepper', 'tabs', 'rail', 'splitHero', 'accordion', 'scroll'])(
        'routes a mapped field refusal once in %s',
        async (type) => {
            const { viewer, nav, requests, move } = await navigate(type);
            viewer.failSubmit(null, {
                errors: [
                    { elementId: 'field1a', message: 'Correct this answer.' }
                ]
            });
            await tick();
            const question = find(nav.shadowRoot, 'c-final-element-renderer');
            const n = question.element.focusRequest;
            expect(n).toBeTruthy();
            move(nav, 'formtargetready', { n, top: 100 });
            move(nav, 'formtargetready', { n: n - 1, top: 2 });
            expect(requests).toEqual(contentSized ? [96] : []);
        }
    );
    it.each(['oneAtATime', 'splitHero'])(
        'focuses only the submit banner for a general refusal in %s',
        async (type) => {
            const { viewer, requests } = await navigate(type, 'oneAtATime');
            viewer.failSubmit(null, {
                errors: [{ message: 'Registration is full.' }]
            });
            await tick();
            const banner = viewer.shadowRoot.querySelector(
                '.viewer-submit-error'
            );
            expect(banner.textContent).toContain('Registration is full.');
            expect(banner.querySelector('button')).toBeNull();
            expect(viewer.shadowRoot.activeElement).toBe(banner);
            expect(requests).toEqual(contentSized ? [96] : []);
        }
    );

    it('restores the submit button on failure and focuses the message on lock', async () => {
        const { viewer, bar, requests } = await navigate('scroll');
        viewer.failSubmit(null, { errors: [] });
        await tick();
        expect(bar.shadowRoot.activeElement).toBe(
            bar.shadowRoot.querySelector('button.primary')
        );
        viewer.failSubmit('Already received.', { locked: true });
        await tick();
        expect(bar.shadowRoot.activeElement).toBe(
            bar.shadowRoot.querySelector('.blocked')
        );
        expect(bar.shadowRoot.querySelector('button.primary').disabled).toBe(
            true
        );
        expect(requests).toEqual(contentSized ? [96, 96] : []);
        await tick();
        expect(requests).toHaveLength(contentSized ? 2 : 0);
    });

    it('supersedes a queued failure when the retry is confirmed', async () => {
        const { viewer, requests } = await navigate('scroll');
        viewer.failSubmit('Connection lost.');
        viewer.completeSubmit();
        await tick();
        expect(
            viewer.shadowRoot.querySelector('c-final-after-submit')
        ).not.toBeNull();
        expect(requests).toEqual(contentSized ? [96] : []);
    });

    it('drops removed or hidden targets and superseded moves', async () => {
        const { bar, viewer, requests, move, nav } = await navigate('stepper');
        move(bar, 'next');
        move(bar, 'back');
        await tick();
        expect(requests).toEqual(contentSized ? [96] : []);
        requests.length = 0;
        move(bar, 'next');
        await Promise.resolve();
        nav.shadowRoot.querySelector('.page-panel').getBoundingClientRect =
            () => ({ height: 0, width: 0, top: 0 });
        await tick();
        move(bar, 'back');
        viewer.remove();
        await tick();
        expect(requests).toEqual([]);
    });
    afterEach(() => {
        document.body.replaceChildren();
    });
    it.each(['pages', 'oneAtATime'])(
        'uses the live mode in the page and Split Hero %s flow',
        async (paneFlow) => {
            const { root, options } = await mount(contentSized, {
                type: 'splitHero',
                paneFlow
            });
            expect(
                find(root, '.page').classList.contains('page--content-sized')
            ).toBe(contentSized);
            expect(
                find(root, '.layout').classList.contains('content-sized')
            ).toBe(contentSized);
            expect(options.contentSized).toBe(!contentSized);
        }
    );
    it.each([false, true])(
        'passes sizing to real search controls in a repeat group (%s)',
        async (repeat) => {
            const { root, viewer } = await mount(contentSized, { repeat });
            for (const selector of [
                'c-final-lookup',
                'c-final-address-search'
            ]) {
                const control = find(root, selector);
                expect(control).not.toBeNull();
                expect(control.contentSized).toBe(contentSized);
            }
            expect(find(root, 'c-final-address-search').versionId).toBe('a0V1');
            expect(JSON.stringify(viewer.answers)).not.toContain(
                'contentSized'
            );
        }
    );
});
