// Salesforce's own controls, and c/finalStandardLookup, which only wraps one.
const PLATFORM_CONTROL = /^LIGHTNING-|-FINAL-STANDARD-LOOKUP$/;
const isPlatformControl = (control) =>
    PLATFORM_CONTROL.test(control?.tagName || '');

// DOM stays with its owning component. Only a viewport coordinate leaves it.
export function targetTop(element) {
    if (!element?.isConnected || element.hidden) return null;
    const rect = element.getBoundingClientRect();
    // A page with no visible questions can still be focused above its
    // navigation buttons. Its top is real even when its content height is zero.
    if (!(rect.width > 0) || !Number.isFinite(rect.top)) return null;
    return getComputedStyle(element).visibility === 'visible' ? rect.top : null;
}

export function focusTarget(element) {
    if (!element?.isConnected || element.hidden) return false;
    element.focus({ preventScroll: true });
    return element.getRootNode().activeElement === element;
}

/** The start of a page, brought back into view after Next or Back. `nearest`
 *  moves nothing when it already shows, and stops at every scroll box on the
 *  way out (the Studio preview, a Split Hero pane). */
export function showStart(element) {
    element?.scrollIntoView?.({
        block: 'nearest',
        inline: 'nearest',
        behavior: 'instant'
    });
}

// Keep this event inside the component chain. No DOM reference or field
// identity crosses a shadow boundary.
export function relayFormTarget(owner, detail) {
    owner.dispatchEvent(new CustomEvent('formtargetready', { detail }));
}

// A Lightning input may ignore preventScroll. After a panel opens it can
// briefly be below the old frame edge. Give the website the destination
// immediately, then let the input take focus once the resize reaches it.
function focusAfterResize(anchor, control, current) {
    let check;
    let deadline;
    const cancel = () => {
        window.removeEventListener('resize', check);
        window.removeEventListener('keydown', cancel, true);
        window.removeEventListener('pointerdown', cancel, true);
        window.removeEventListener('focusin', cancel, true);
        clearTimeout(deadline);
    };
    check = () => {
        if (!anchor.isConnected || !control.isConnected || !current()) {
            cancel();
            return;
        }
        if (anchor.getBoundingClientRect().bottom <= window.innerHeight + 1) {
            cancel();
            control.focus({ preventScroll: true });
        }
    };
    // A capped frame might never grow. Do not steal focus on a later resize.
    // eslint-disable-next-line @lwc/lwc/no-async-operation
    deadline = setTimeout(cancel, 1000);
    window.addEventListener('resize', check);
    window.addEventListener('keydown', cancel, true);
    window.addEventListener('pointerdown', cancel, true);
    window.addEventListener('focusin', cancel, true);
    return cancel;
}

export function placeValidationTarget(
    owner,
    anchor,
    control,
    n,
    model,
    current
) {
    // Local repeat Add/Remove uses string keys and never navigates a website.
    if (model.contentSized && Number.isFinite(n)) {
        const top = targetTop(anchor);
        const wait =
            top !== null &&
            isPlatformControl(control) &&
            anchor.getBoundingClientRect().bottom > window.innerHeight + 1;
        if (!wait) control?.focus({ preventScroll: true });
        if (top !== null) relayFormTarget(owner, { n, top });
        if (wait) return focusAfterResize(anchor, control, current);
        return null;
    }

    const rect = anchor.getBoundingClientRect();
    const visible =
        rect.height > 0 && rect.top >= 0 && rect.bottom <= window.innerHeight;
    // A field inside Studio or Split Hero can sit within the browser window
    // but outside its scrolling pane. Let the browser intersect every clip
    // without walking out of this component's shadow tree.
    if (
        visible &&
        Number.isFinite(n) &&
        typeof IntersectionObserver === 'function'
    ) {
        let settle = null;
        const observer = new IntersectionObserver(([entry]) => {
            observer.disconnect();
            if (!anchor.isConnected || !current() || !entry) return;
            const { intersectionRect: clip, boundingClientRect: box } = entry;
            const fits = clip.height >= box.height - 1 && clip.height > 0;
            settle = placeLocalTarget(
                anchor,
                control,
                model,
                box,
                fits,
                current
            );
        });
        observer.observe(anchor);
        return () => {
            observer.disconnect();
            settle?.();
        };
    }
    return placeLocalTarget(anchor, control, model, rect, visible, current);
}

function placeLocalTarget(anchor, control, model, rect, visible, current) {
    if (visible && model.inlineIfVisible) return null;
    let settle = null;
    if (!visible && anchor.scrollIntoView) {
        // Lightning can scroll as soon as it receives focus. Finish local
        // alignment first so WebKit doesn't interrupt it at a clipped edge.
        const lightning = isPlatformControl(control);
        const reduced = window.matchMedia?.(
            '(prefers-reduced-motion: reduce)'
        ).matches;
        const options = {
            block: rect.height > window.innerHeight ? 'start' : 'center',
            inline: 'nearest',
            behavior: reduced ? 'auto' : lightning ? 'instant' : 'smooth'
        };
        anchor.scrollIntoView(options);
        settle = finishReveal(anchor, options, current);
    }
    control?.focus({ preventScroll: true });
    return settle;
}

/**
 * A panel that has just opened is still being measured. The Studio preview
 * sizes its scroll box a frame later, so a glide that starts now stops short
 * of a target far down the panel. Look again once layout has settled and
 * finish the glide only if the target is still out of view: on a page that
 * already moved, this does nothing.
 */
function finishReveal(anchor, options, current = () => true) {
    if (typeof requestAnimationFrame !== 'function') return null;
    let frame = 0;
    let timer = 0;
    let observer = null;
    const live = () => anchor.isConnected && current();
    const check = () => {
        timer = 0;
        if (!live()) return;
        if (typeof IntersectionObserver !== 'function') {
            const box = anchor.getBoundingClientRect();
            if (
                box.height > 0 &&
                (box.top < 0 || box.bottom > window.innerHeight)
            )
                anchor.scrollIntoView(options);
            return;
        }
        observer = new IntersectionObserver(([entry]) => {
            observer.disconnect();
            observer = null;
            if (!entry || !live()) return;
            const { intersectionRect: clip, boundingClientRect: box } = entry;
            const want = Math.min(box.height, window.innerHeight);
            if (box.height > 0 && clip.height < want - 1)
                anchor.scrollIntoView(options);
        });
        observer.observe(anchor);
    };
    // Two frames, then the task after them: the preview's own resize runs in
    // the second frame, before this check.
    // eslint-disable-next-line @lwc/lwc/no-async-operation
    frame = requestAnimationFrame(() => {
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        frame = requestAnimationFrame(() => {
            frame = 0;
            // eslint-disable-next-line @lwc/lwc/no-async-operation
            timer = setTimeout(check, 0);
        });
    });
    return () => {
        if (frame) cancelAnimationFrame(frame);
        if (timer) clearTimeout(timer);
        observer?.disconnect();
    };
}

// ----- floating result lists in a website frame -----

/** Scrolls only the list so `row` is visible. Scrolling the row itself into
 *  view could also move the website around the frame. */
export function keepRowInList(list, row) {
    if (!list || !row) return;
    const box = list.getBoundingClientRect();
    const rect = row.getBoundingClientRect();
    if (rect.top < box.top) list.scrollTop += rect.top - box.top;
    else if (rect.bottom > box.bottom)
        list.scrollTop += rect.bottom - box.bottom;
}

/**
 * A floating list draws over the form, so the frame's own measure misses it.
 * The owning control keeps one tracker and calls `update` after each render;
 * the guest host collects trackers from the `floatextent` event and grows the
 * frame by whatever hangs past the form's bottom. Only a page coordinate
 * leaves the control.
 */
export function floatTracker(component) {
    const extent = { bottom: 0, gone: false };
    let announced = false;
    return {
        update(popup) {
            const rect = popup?.isConnected
                ? popup.getBoundingClientRect()
                : null;
            const bottom =
                rect && rect.height > 0
                    ? Math.ceil(rect.bottom + (window.scrollY || 0))
                    : 0;
            if (bottom === extent.bottom && announced) return;
            extent.bottom = bottom;
            extent.gone = false;
            if (!bottom && !announced) return;
            announced = true;
            component.dispatchEvent(
                new CustomEvent('floatextent', {
                    bubbles: true,
                    composed: true,
                    detail: extent
                })
            );
        },
        release() {
            extent.bottom = 0;
            extent.gone = true;
            announced = false;
        }
    };
}
