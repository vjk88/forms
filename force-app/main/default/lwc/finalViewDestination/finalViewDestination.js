// DOM stays with its owning component. Only a viewport coordinate leaves it.
export function targetTop(element) {
    if (!element?.isConnected || element.hidden) return null;
    const rect = element.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0) || !Number.isFinite(rect.top))
        return null;
    return getComputedStyle(element).visibility === 'visible' ? rect.top : null;
}

export function focusTarget(element) {
    if (!element?.isConnected || element.hidden) return false;
    element.focus({ preventScroll: true });
    return element.getRootNode().activeElement === element;
}
