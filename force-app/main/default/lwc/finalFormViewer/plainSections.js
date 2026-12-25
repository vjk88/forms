import { isClear } from './headerFade';

/** Fill opacity below 100 wraps Plain's "no fill" in a mix. Any share of
 *  nothing is still nothing. */
const FADED_NOTHING =
    /^color-mix\(\s*in srgb,\s*transparent\s+[\d.]+%,\s*transparent\s*\)$/i;

const paintsNothing = (fill) =>
    isClear(fill) || FADED_NOTHING.test(String(fill).trim());

/** What Plain paints: nothing. */
const NOTHING = {
    '--c-section-bg': 'transparent',
    '--c-section-border': 'none',
    '--c-section-shadow': 'none'
};

/** The section styles that draw a box. */
const BOXES = ['card', 'boxed'];

/**
 * New forms start their sections Plain (owner 2026-12-25): the layout block says
 * `sectionDefault: 'plain'`. A form without it draws Card, as every form made
 * before does. It is only the start: a style picked in Design still wins.
 */
export const startsPlain = (spec) =>
    Boolean(spec && spec.layout && spec.layout.sectionDefault === 'plain');

/** The same pages, with Plain written on each section that has no style of its
 *  own. A loose question's Block style is its own. */
export function plainStart(pages) {
    return (pages || []).map((page) => ({
        ...page,
        sections: (page.sections || []).map((section) => ({
            ...section,
            style: section.style || 'plain'
        }))
    }));
}

/**
 * Section style: Plain (owner 2026-12-24). Read from the resolved tokens, not
 * from the theme's setting, so a form published earlier follows too. The engine
 * writes all three tokens only when a form-wide style was picked. A fill or a
 * border chosen on top of Plain paints a box again, which needs its padding.
 * On a form that starts Plain, a missing token means nothing is painted.
 */
export function isPlainSectionStyle(tokens, plainByDefault = false) {
    const t = plainByDefault ? { ...NOTHING, ...tokens } : tokens || {};
    return (
        t['--c-section-bg'] !== undefined &&
        paintsNothing(t['--c-section-bg']) &&
        t['--c-section-border'] === 'none' &&
        t['--c-section-shadow'] === 'none'
    );
}

/** Whether each section's own style still shows. The engine writes a section
 *  shadow only when a form-wide style was picked, and that one wins. */
export const ownStylesShow = (tokens) =>
    (tokens || {})['--c-section-shadow'] === undefined;

/** Marks a section to draw without padding. One that paints its own background,
 *  border or shadow is left alone, and so is a loose question whose own Block
 *  style draws a box (`ownStyles`). */
export function flatSection(section, ownStyles = false) {
    const own = (section && section.surface) || {};
    if (own.bg || own.border || own.shadow) {
        return section;
    }
    return ownStyles && BOXES.includes(section.style)
        ? { ...section, ownBox: true }
        : { ...section, flat: true };
}
