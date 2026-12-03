/**
 * finalStuck — the sticky-paint tripwire (IMPL_PLAN_PROGRESS_WAYFINDING §2).
 *
 * A sticky wayfinding strip needs its surface ONLY while pinned (so scrolled
 * content can't show through it). Painting it permanently is the glass-theme
 * band bug: translucent content-bg stacked on the card reads as a foreign gray
 * band even before any scroll.
 *
 * Watch a zero-height sentinel rendered immediately ABOVE the sticky element.
 * Pinned == the element stopped following its sentinel: the sentinel keeps
 * scrolling up while sticky holds the element, so a vertical gap opens between
 * them. Comparing against the ELEMENT (not the viewport top) makes this work
 * inside nested scroll containers too — the studio preview stage scrolls in
 * its own box ~120px below the viewport top, where a viewport-zero check
 * never fires.
 */
const PIN_GAP_PX = 4;

export function observeStuck(sentinel, target, onChange) {
    if (!sentinel || !target || typeof IntersectionObserver === 'undefined') {
        return () => {};
    }
    const io = new IntersectionObserver(([entry]) => {
        onChange(
            !entry.isIntersecting &&
                entry.boundingClientRect.top <
                    target.getBoundingClientRect().top - PIN_GAP_PX
        );
    });
    io.observe(sentinel);
    return () => io.disconnect();
}

/**
 * observePinTop — anything that pins INSIDE the content (matrix column
 * headings) must pin BELOW a pinned wayfinding strip, not under it.
 *
 * Sets `--c-pin-top` on `host` to the strip's height; the variable inherits
 * through every shadow root down to the content. Zero when the strip can't
 * cover the content: it doesn't stick (LEX `--c-nav-sticky: static`, the
 * rail's drawer mode, sticky:false) or it sits BESIDE the content (the wide
 * side rail: no horizontal overlap; horizontal positions ignore scrolling,
 * so the check holds mid-scroll).
 */
export function observePinTop(strip, content, host) {
    if (!strip || !content || !host || typeof ResizeObserver === 'undefined') {
        return () => {};
    }
    const measure = () => {
        const s = strip.getBoundingClientRect();
        const c = content.getBoundingClientRect();
        const sticks = getComputedStyle(strip).position === 'sticky';
        const covers = s.left < c.right && s.right > c.left;
        // The rect is in SCREEN px, after any CSS zoom; the `top` it feeds is
        // zoomed again. The Studio preview zooms the form to fit (Fit at 75%
        // handed down 34px for a 44px strip, drawn as 25.6px: the headings
        // slid 7.5px under the strip), so undo the zoom first. 1 everywhere
        // else, where nothing is zoomed.
        const zoom = strip.currentCSSZoom || 1;
        host.style.setProperty(
            '--c-pin-top',
            sticks && covers ? `${Math.ceil(s.height / zoom)}px` : '0px'
        );
    };
    const ro = new ResizeObserver(measure);
    ro.observe(strip);
    ro.observe(content);
    measure();
    return () => ro.disconnect();
}
