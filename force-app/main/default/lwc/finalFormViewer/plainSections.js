import { isClear } from './headerFade';

/**
 * Section style: Plain (owner 2026-12-24). Read from the resolved tokens, not
 * from the theme's setting, so a form published earlier follows too. The engine
 * writes all three tokens only when a form-wide style was picked. A fill or a
 * border chosen on top of Plain paints a box again, which needs its padding.
 */
export function isPlainSectionStyle(tokens) {
    const t = tokens || {};
    return (
        t['--c-section-bg'] !== undefined &&
        isClear(t['--c-section-bg']) &&
        t['--c-section-border'] === 'none' &&
        t['--c-section-shadow'] === 'none'
    );
}

/** Marks a section to draw without padding. One that paints its own background,
 *  border or shadow is left alone. */
export function flatSection(section) {
    const own = (section && section.surface) || {};
    return own.bg || own.border || own.shadow
        ? section
        : { ...section, flat: true };
}
