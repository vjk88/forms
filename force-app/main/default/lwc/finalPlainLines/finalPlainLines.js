/**
 * Where a thin line goes between the sections of a Plain form (Section style:
 * Plain, owner 2026-12-24). Plain sections have no box, so the line shows where
 * one ends. Shared by finalLayoutZones (inside a page) and finalNavScroll (from
 * one page to the next). No DOM.
 */
const SEPARATORS = new Set(['divider', 'spacer']);

/** A question or text placed straight on the page, outside any section. */
const isBlock = (section) => Boolean(section.block);

/** A rule hides a loose question, never the wrapper around it, so an empty
 *  wrapper is still in the list but draws nothing. The Studio preview can put a
 *  line there that says why the question is hidden: that one is drawn. */
export const isDrawn = (section) =>
    Boolean(section) &&
    !(
        isBlock(section) &&
        !(section.elements || []).length &&
        !(section.previewHidden || []).length
    );

/** It paints a box of its own, which already shows where it ends. */
const hasOwnBox = ({ surface, ownBox }) =>
    Boolean(
        ownBox || (surface && (surface.bg || surface.border || surface.shadow))
    );

/** A Divider or Spacer the author placed between sections. */
const isSeparator = (section) =>
    isBlock(section) &&
    (section.elements || []).some((el) => SEPARATORS.has(el && el.type));

/** The section closes with a Divider: a second line would only double it. */
const endsWithDivider = (section) => {
    const last = (section.elements || []).slice(-1)[0];
    return Boolean(last) && last.type === 'divider';
};

/** Loose questions in a row read as one group: no line between them. */
const needsLine = (before, section) =>
    Boolean(before) &&
    !(isBlock(before) && isBlock(section)) &&
    !isSeparator(before) &&
    !isSeparator(section) &&
    !endsWithDivider(before) &&
    !hasOwnBox(before) &&
    !hasOwnBox(section);

/** One true/false per section: does a line go above it? Never above the first
 *  one drawn. */
export function linesAbove(sections) {
    let before = null;
    return (sections || []).map((section) => {
        if (!isDrawn(section)) {
            return false;
        }
        const line = needsLine(before, section);
        before = section;
        return line;
    });
}

/** The same question for whole pages stacked in one scroll. */
export function linesAbovePages(pages) {
    let before = null;
    return (pages || []).map((page) => {
        const drawn = ((page && page.sections) || []).filter(isDrawn);
        if (!drawn.length) {
            return false;
        }
        const line = needsLine(before, drawn[0]);
        before = drawn[drawn.length - 1];
        return line;
    });
}
