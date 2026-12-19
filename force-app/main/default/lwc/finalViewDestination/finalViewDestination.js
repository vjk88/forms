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

// Keep this event inside the component chain. No DOM reference or field
// identity crosses a shadow boundary.
export function relayFormTarget(owner, detail) {
    owner.dispatchEvent(new CustomEvent('formtargetready', { detail }));
}

export function placeValidationTarget(owner, anchor, control, n, model) {
    // Local repeat Add/Remove uses string keys and never navigates a website.
    if (model.contentSized && Number.isFinite(n)) {
        control?.focus({ preventScroll: true });
        const top = targetTop(anchor);
        if (top !== null) relayFormTarget(owner, { n, top });
        return;
    }

    const rect = anchor.getBoundingClientRect();
    const visible =
        rect.height > 0 && rect.top >= 0 && rect.bottom <= window.innerHeight;
    if (visible && model.inlineIfVisible) return;
    if (!visible && anchor.scrollIntoView) {
        // Lightning can scroll as soon as it receives focus. Finish local
        // alignment first so WebKit doesn't interrupt it at a clipped edge.
        const lightning = control?.tagName.startsWith('LIGHTNING-');
        const reduced = window.matchMedia?.(
            '(prefers-reduced-motion: reduce)'
        ).matches;
        anchor.scrollIntoView({
            block: rect.height > window.innerHeight ? 'start' : 'center',
            inline: 'nearest',
            behavior: reduced ? 'auto' : lightning ? 'instant' : 'smooth'
        });
    }
    control?.focus({ preventScroll: true });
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
