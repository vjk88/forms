import { floatTracker, keepRowInList } from 'c/finalViewDestination';

function popup(bottom, height = 100) {
    const el = document.createElement('div');
    document.body.appendChild(el);
    el.getBoundingClientRect = () => ({ bottom, height, top: bottom - height });
    return el;
}

describe('floatTracker', () => {
    afterEach(() => {
        while (document.body.firstChild) document.body.firstChild.remove();
    });

    it('announces the open list bottom once per change, and its closing', () => {
        const owner = document.createElement('div');
        const seen = [];
        owner.addEventListener('floatextent', (e) => {
            expect(e.bubbles && e.composed).toBe(true);
            seen.push(e.detail.bottom);
        });
        const tracker = floatTracker(owner);
        tracker.update(null); // never opened: silent
        expect(seen).toEqual([]);
        const list = popup(420.2);
        tracker.update(list);
        tracker.update(list); // unchanged: silent
        expect(seen).toEqual([421]);
        tracker.update(null);
        expect(seen).toEqual([421, 0]);
        tracker.update(null);
        expect(seen).toEqual([421, 0]);
    });

    it('release marks the extent gone so the host drops it', () => {
        const owner = document.createElement('div');
        let extent;
        owner.addEventListener('floatextent', (e) => {
            extent = e.detail;
        });
        const tracker = floatTracker(owner);
        tracker.update(popup(300));
        tracker.release();
        expect(extent).toEqual({ bottom: 0, gone: true });
    });

    it('a zero-height list counts as closed', () => {
        const owner = document.createElement('div');
        const seen = [];
        owner.addEventListener('floatextent', (e) =>
            seen.push(e.detail.bottom)
        );
        floatTracker(owner).update(popup(300, 0));
        expect(seen).toEqual([]);
    });
});

describe('keepRowInList', () => {
    it('scrolls only the list to show a row below or above it', () => {
        const list = {
            scrollTop: 0,
            getBoundingClientRect: () => ({ top: 10, bottom: 110 })
        };
        keepRowInList(list, {
            getBoundingClientRect: () => ({ top: 100, bottom: 135 })
        });
        expect(list.scrollTop).toBe(25);
        keepRowInList(list, {
            getBoundingClientRect: () => ({ top: -5, bottom: 20 })
        });
        expect(list.scrollTop).toBe(10);
        keepRowInList(null, null);
    });
});
