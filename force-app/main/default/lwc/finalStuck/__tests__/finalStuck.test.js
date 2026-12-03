import { observeStuck, observePinTop } from 'c/finalStuck';

describe('c-final-stuck observeStuck', () => {
    afterEach(() => {
        delete global.IntersectionObserver;
    });

    function fakeIO() {
        const state = { callback: null, observed: null, disconnected: false };
        global.IntersectionObserver = class {
            constructor(cb) {
                state.callback = cb;
            }
            observe(el) {
                state.observed = el;
            }
            disconnect() {
                state.disconnected = true;
            }
        };
        return state;
    }

    function targetAt(top) {
        const el = document.createElement('div');
        el.getBoundingClientRect = () => ({ top });
        return el;
    }

    it('missing sentinel/target or no IO support → inert noop', () => {
        expect(typeof observeStuck(null, targetAt(0), () => {})).toBe(
            'function'
        );
        expect(
            typeof observeStuck(document.createElement('div'), null, () => {})
        ).toBe('function');
        // no global IO defined here
        expect(
            typeof observeStuck(
                document.createElement('div'),
                targetAt(0),
                () => {}
            )
        ).toBe('function');
    });

    it('pinned ONLY when the element stops following its sentinel (gap opens)', () => {
        const io = fakeIO();
        const sentinel = document.createElement('div');
        const seen = [];
        // strip held at 120 by sticky (nested scroll container top)
        observeStuck(sentinel, targetAt(120), (s) => seen.push(s));
        expect(io.observed).toBe(sentinel);

        // sentinel scrolled up past the strip → pinned
        io.callback([
            { isIntersecting: false, boundingClientRect: { top: 60 } }
        ]);
        // sentinel visible again → unpinned
        io.callback([
            { isIntersecting: true, boundingClientRect: { top: 140 } }
        ]);
        // sentinel below the fold, strip right behind it (initial load):
        // adjacent, gap < threshold → NOT pinned
        io.callback([
            { isIntersecting: false, boundingClientRect: { top: 119 } }
        ]);
        expect(seen).toEqual([true, false, false]);
    });

    it('returned disposer disconnects the observer', () => {
        const io = fakeIO();
        const stop = observeStuck(
            document.createElement('div'),
            targetAt(0),
            () => {}
        );
        stop();
        expect(io.disconnected).toBe(true);
    });
});

describe('c-final-stuck observePinTop', () => {
    let observed;
    beforeEach(() => {
        observed = [];
        global.ResizeObserver = class {
            observe(el) {
                observed.push(el);
            }
            disconnect() {
                observed = [];
            }
        };
    });
    afterEach(() => {
        delete global.ResizeObserver;
    });

    function box(rect, position) {
        const el = document.createElement('div');
        el.style.position = position || 'static';
        el.getBoundingClientRect = () => rect;
        document.body.appendChild(el);
        return el;
    }
    const content = () => box({ left: 0, right: 600, top: 60, height: 900 });

    it('a sticky strip above the content hands down its height', () => {
        const host = document.createElement('div');
        const strip = box(
            { left: 0, right: 600, top: 0, height: 47.2 },
            'sticky'
        );
        observePinTop(strip, content(), host);
        expect(host.style.getPropertyValue('--c-pin-top')).toBe('48px');
        expect(observed).toHaveLength(2);
    });

    it('a zoomed strip (the Studio preview at Fit) hands down its own, unzoomed height', () => {
        const host = document.createElement('div');
        // a 44px strip drawn at 75%: the screen sees 33px
        const strip = box(
            { left: 0, right: 450, top: 0, height: 33 },
            'sticky'
        );
        Object.defineProperty(strip, 'currentCSSZoom', { value: 0.75 });
        observePinTop(strip, content(), host);
        expect(host.style.getPropertyValue('--c-pin-top')).toBe('44px');
    });

    it('a side rail beside the content leaves 0px (it never covers it)', () => {
        const host = document.createElement('div');
        const rail = box(
            { left: 620, right: 880, top: 0, height: 300 },
            'sticky'
        );
        observePinTop(rail, content(), host);
        expect(host.style.getPropertyValue('--c-pin-top')).toBe('0px');
    });

    it('a strip that does not stick (LEX static, drawer) leaves 0px', () => {
        const host = document.createElement('div');
        const strip = box(
            { left: 0, right: 600, top: 0, height: 48 },
            'static'
        );
        observePinTop(strip, content(), host);
        expect(host.style.getPropertyValue('--c-pin-top')).toBe('0px');
    });

    it('missing parts or no ResizeObserver: inert noop', () => {
        delete global.ResizeObserver;
        const host = document.createElement('div');
        const stop = observePinTop(box({}), content(), host);
        expect(typeof stop).toBe('function');
        expect(host.style.getPropertyValue('--c-pin-top')).toBe('');
    });
});
