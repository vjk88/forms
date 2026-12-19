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
