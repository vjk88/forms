/** Blueprint labels for content types (schema §4 / BUILDER_SURFACES §1). */
export const BLOCK_LABELS = {
    richText: 'Display text',
    image: 'Image',
    divider: 'Divider',
    spacer: 'Spacer',
    callout: 'Callout',
    consent: 'Consent',
    emptySpace: 'Empty space',
    file: 'File upload',
    nps: 'NPS',
    rating: 'Rating',
    scale: 'Opinion scale',
    emojiScale: 'Emoji scale',
    likert: 'Likert',
    yesNo: 'Yes / No',
    imageChoice: 'Image choice',
    ranking: 'Ranking',
    matrix: 'Matrix',
    formula: 'Calculated'
};

/** Shared by destination controls and Studio's mutation boundary. */
export function canMoveElement(element, source, target) {
    const context = (section) => section?.repeat?.childObject || null;
    return Boolean(
        element &&
        source &&
        !source.block &&
        target &&
        !target.block &&
        // a file or a calculated answer may never sit in a repeating group
        !(
            (element.type === 'file' || element.type === 'formula') &&
            target.repeat
        ) &&
        context(source) === context(target)
    );
}

export function findItem(pages, kind, id) {
    for (const page of pages) {
        if (kind === 'page' && page.id === id)
            return { item: page, page, siblings: pages };
        for (const section of page.sections || []) {
            if (kind === 'section' && section.id === id)
                return {
                    item: section,
                    section,
                    page,
                    siblings: page.sections
                };
            const item = (section.elements || []).find((el) => el.id === id);
            if (kind === 'element' && item)
                return { item, section, page, siblings: section.elements };
        }
    }
    return null;
}

/** What the author calls a page, section, block or question. */
export function labelOf(kind, item) {
    if (kind === 'page') return item.name || 'Untitled page';
    if (kind === 'section')
        return item.block
            ? BLOCK_LABELS[item.elements?.[0]?.type] || 'Block'
            : item.title || 'Untitled section';
    return item.label || BLOCK_LABELS[item.type] || item.type;
}

/** Their labels, the second "Phone" as "Phone (2)". */
export function labelsOf(kind, items) {
    const seen = new Map();
    return items.map((item) => {
        const label = labelOf(kind, item);
        const nth = (seen.get(label) || 0) + 1;
        seen.set(label, nth);
        return nth > 1 ? `${label} (${nth})` : label;
    });
}

/** What moves when this is selected: a block is a whole section, even when its
 *  inside was picked in the live preview. */
export function moveSource(pages, selection) {
    const hit = findItem(pages, selection?.kind, selection?.id);
    if (!hit) return null;
    return selection.kind === 'element' && hit.section.block
        ? { kind: 'section', id: hit.section.id }
        : { kind: selection.kind, id: selection.id };
}

/**
 * Every place an item may go, in the form's order, its current spot included:
 * [{ pageId, sectionId, beforeId, label }]. `beforeId` null is the end;
 * `sectionId` null with a page is a new section there, for a question whose
 * page has no section that can take it.
 */
export function moveDestinations(pages, kind, id) {
    const hit = findItem(pages, kind, id);
    if (!hit) return [];
    const spots = (pageId, sectionId, items) => {
        const labels = labelsOf(kind, items);
        return [
            ...items.map((item, i) => ({
                pageId,
                sectionId,
                beforeId: item.id,
                label: `Before “${labels[i]}”`
            })),
            { pageId, sectionId, beforeId: null, label: 'At end' }
        ].filter((spot) => spot.beforeId !== id);
    };
    if (kind === 'page') return spots(null, null, pages);
    if (kind === 'section')
        return pages.flatMap((page) =>
            spots(page.id, null, page.sections || [])
        );
    return pages.flatMap((page) => {
        const fits = (page.sections || []).filter((section) =>
            canMoveElement(hit.item, hit.section, section)
        );
        if (!fits.length && !hit.section.repeat && !hit.section.block)
            return spots(page.id, null, []);
        return fits.flatMap((section) =>
            spots(page.id, section.id, section.elements || [])
        );
    });
}

/** Where an item sits now, as a destination, or null when it is gone. */
export function currentDestination(pages, kind, id) {
    const hit = findItem(pages, kind, id);
    if (!hit) return null;
    return {
        pageId: kind === 'page' ? null : hit.page.id,
        sectionId: kind === 'element' ? hit.section.id : null,
        beforeId: hit.siblings[hit.siblings.indexOf(hit.item) + 1]?.id || null
    };
}

export const sameSpot = (a, b) =>
    Boolean(a && b) &&
    ['pageId', 'sectionId', 'beforeId'].every((key) => a[key] === b[key]);

/** The event that makes this move, { name, detail }, or null when there is
 *  nothing to do: the item or the spot is gone, not allowed, or the same. */
export function moveIntent(pages, { kind, id }, to) {
    const { pageId, sectionId, beforeId } = to;
    if (
        sameSpot(to, currentDestination(pages, kind, id)) ||
        !moveDestinations(pages, kind, id).some((spot) => sameSpot(spot, to))
    )
        return null;
    if (kind === 'page') return { name: 'movepage', detail: { id, beforeId } };
    if (kind === 'section')
        return {
            name: 'movesection',
            detail: { id, pageId, beforeSectionId: beforeId }
        };
    return {
        name: 'moveelement',
        detail: sectionId ? { id, sectionId, beforeId } : { id, pageId }
    };
}
