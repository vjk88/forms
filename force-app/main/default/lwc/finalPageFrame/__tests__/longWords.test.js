/**
 * Long words wrap (2026-12-24). A web address in a section title, question or
 * choice used to run off a phone. Jest has no layout, so this reads the
 * stylesheets: the one inherited rule, and the rows where inheriting it is not
 * enough because the words share a flex line with an icon or a button.
 */
const fs = require('fs');
const path = require('path');

const rules = (name) => {
    const css = fs
        .readFileSync(
            path.join(__dirname, '..', '..', name, `${name}.css`),
            'utf8'
        )
        .replace(/\/\*[\s\S]*?\*\//g, '');
    return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
        selectors: m[1].split(',').map((s) => s.trim()),
        body: m[2]
    }));
};

const has = (name, selector, declaration) =>
    rules(name).some(
        (r) => r.selectors.includes(selector) && declaration.test(r.body)
    );

describe('a word wider than its line breaks', () => {
    it('the whole form inherits break-word, which never changes a width', () => {
        expect(
            has('finalPageFrame', ':host', /overflow-wrap:\s*break-word/)
        ).toBe(true);
    });

    it.each([
        ['finalSectionRenderer', '.sec-title'],
        ['finalNavAccordion', '.trigger-label'],
        ['finalElementRenderer', '.field-label'],
        ['finalSectionRenderer', '.rep-entry-label'],
        ['finalElementRenderer', '.mx-statement']
    ])('%s %s breaks where inheriting is not enough', (name, selector) => {
        expect(has(name, selector, /overflow-wrap:\s*anywhere/)).toBe(true);
    });

    it.each(['radio', 'checkbox'])(
        'the platform %s group breaks inside its own shadow',
        (kind) => {
            expect(
                has(
                    'finalElementRenderer',
                    `.field lightning-${kind}-group`,
                    /word-break:\s*break-word/
                )
            ).toBe(true);
        }
    );

    it('a ranking row moves its arrows down before it breaks a word', () => {
        const css = 'finalElementRenderer';
        expect(has(css, '.rank-row', /flex-wrap:\s*wrap/)).toBe(true);
        expect(has(css, '.rank-label', /overflow-wrap:\s*anywhere/)).toBe(
            false
        );
    });

    it.each(['.choice-chip', '.choice-card', '.yn-btn'])(
        '%s is never wider than its row',
        (selector) => {
            expect(
                has(
                    'finalElementRenderer',
                    selector,
                    /max-width:\s*(100%|min\(200px, 100%\))/
                )
            ).toBe(true);
        }
    );
});
