import { placeValidationTarget } from 'c/finalViewDestination';

/**
 * A target far down a panel that has just opened: the first glide can stop
 * short (the Studio preview sizes its scroll box a frame later), so the
 * helper looks again once layout settles and finishes the glide only when the
 * target is still out of view.
 */
const settle = () =>
    new Promise((resolve) =>
        requestAnimationFrame(() =>
            requestAnimationFrame(() => setTimeout(resolve, 5))
        )
    );

let observers;
const OriginalIO = window.IntersectionObserver;

beforeEach(() => {
    observers = [];
    window.IntersectionObserver = class {
        constructor(cb) {
            this.cb = cb;
            this.disconnect = jest.fn();
            observers.push(this);
        }
        observe(target) {
            this.target = target;
        }
    };
    window.matchMedia = jest.fn(() => ({ matches: false }));
});

afterEach(() => {
    window.IntersectionObserver = OriginalIO;
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
});

function offscreenButton() {
    const button = document.createElement('button');
    document.body.appendChild(button);
    button.getBoundingClientRect = () => ({
        top: 1148,
        bottom: 1177,
        height: 29,
        width: 120
    });
    button.scrollIntoView = jest.fn();
    button.focus = jest.fn();
    return button;
}

const place = (button, current = () => true) =>
    placeValidationTarget(null, button, button, 7, {}, current);

const report = (observer, clipHeight) =>
    observer.cb([
        {
            intersectionRect: { height: clipHeight },
            boundingClientRect: { height: 29 }
        }
    ]);

describe('finishing a glide once a just-opened panel settles', () => {
    it('glides at once, then again when the target is still out of view', async () => {
        const button = offscreenButton();
        place(button);
        expect(button.scrollIntoView).toHaveBeenCalledTimes(1);
        expect(button.focus).toHaveBeenCalledWith({ preventScroll: true });

        await settle();
        expect(observers).toHaveLength(1);
        report(observers[0], 0);
        expect(observers[0].disconnect).toHaveBeenCalled();
        expect(button.scrollIntoView).toHaveBeenCalledTimes(2);
        expect(button.scrollIntoView.mock.calls[1][0]).toEqual(
            button.scrollIntoView.mock.calls[0][0]
        );
        expect(button.focus).toHaveBeenCalledTimes(1);
    });

    it('leaves the page alone when the first glide already brought it into view', async () => {
        const button = offscreenButton();
        place(button);
        await settle();
        report(observers[0], 29);
        expect(button.scrollIntoView).toHaveBeenCalledTimes(1);
    });

    it('does nothing more after a newer request, a cancel or removal', async () => {
        let current = true;
        const stale = offscreenButton();
        place(stale, () => current);
        current = false;

        const cancelled = offscreenButton();
        const cancel = place(cancelled);
        cancel();

        const removed = offscreenButton();
        place(removed);
        document.body.removeChild(removed);

        await settle();
        expect(observers).toHaveLength(0);
        for (const button of [stale, cancelled, removed])
            expect(button.scrollIntoView).toHaveBeenCalledTimes(1);
    });
});
