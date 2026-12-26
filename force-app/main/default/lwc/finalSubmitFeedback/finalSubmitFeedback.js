import { t } from 'c/finalTranslate';

// LWR and Lightning ("Disconnected or Canceled") supply a transport diagnostic
// in the same field as the server's actionable refusal. Keep genuine closure
// and version messages.
const TRANSPORT_ERROR =
    /^(?:failed to get error from response|disconnected or canceled|failed to fetch|networkerror when attempting to fetch resource|load failed|network error)\.?$/i;

/** `translate` turns the fallback's label name into words (a question passes
 *  its own, so its translation wins). */
export function submissionFailure(
    error,
    fallback = 'Final_Run_SaveFailed',
    translate = t
) {
    const message = error?.body?.message;
    if (
        typeof message !== 'string' ||
        !message.trim() ||
        error?.status === 0 ||
        TRANSPORT_ERROR.test(message.trim())
    ) {
        return translate(fallback);
    }
    return message;
}

// Only the component that rendered the message measures it. An automatic
// frame delegates scrolling to its website. Other layouts use the browser's
// scroll chain, including the outer page when the frame itself is clipped.
export function revealStatus(element, contentSized, alignment = 'center') {
    if (!element?.isConnected || element.hidden) return null;
    const { top, height, width } = element.getBoundingClientRect();
    if (
        !(width > 0 && height > 0 && Number.isFinite(top)) ||
        getComputedStyle(element).visibility !== 'visible'
    )
        return null;
    if (contentSized) return { top, extent: Math.ceil(height) };
    if (
        window.parent !== window ||
        top < 0 ||
        top + height > window.innerHeight
    ) {
        // A fixed frame can be clipped by its parent even when the bar fits
        // inside the frame. A permanent scroll margin would move an already
        // visible button in that case. Only add clearance for bottom overflow.
        const pad =
            alignment === 'nearest' &&
            top + height > window.innerHeight &&
            height + 16 <= window.innerHeight;
        const previous = element.style.scrollMarginBlockEnd;
        if (pad) element.style.scrollMarginBlockEnd = '16px';
        try {
            element.scrollIntoView?.({
                block: height > window.innerHeight ? 'start' : alignment,
                inline: 'nearest',
                behavior: 'instant'
            });
        } finally {
            if (pad) element.style.scrollMarginBlockEnd = previous;
        }
    }
    return null;
}
