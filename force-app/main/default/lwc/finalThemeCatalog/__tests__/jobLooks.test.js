import {
    getBuiltinTheme,
    getBrandCopy,
    listBuiltinThemes,
    resolveSpecForPublish
} from 'c/finalThemeCatalog';
import { resolveTokens } from 'c/finalThemeEngine';

// The six looks named for the job they suit (2026-12-24). Readability is
// covered by the engine's contrast tests, which read the whole gallery.
const LOOKS = {
    serviceDesk: ['publicSans'],
    clinic: ['figtree'],
    campus: ['libreBaskerville', 'sourceSerif4'],
    goodCause: ['nunito'],
    boardroom: ['ebGaramond', 'lato'],
    poster: ['bebasNeue', 'inter']
};
const publish = (name) =>
    resolveSpecForPublish({
        specVersion: 1,
        theme: { source: 'builtin', name }
    }).resolved;

describe('the six job looks', () => {
    it.each(Object.entries(LOOKS))(
        '%s: a published form knows which fonts to load',
        (key, fonts) => {
            expect(
                publish(key)
                    .fonts.map((f) => f.key)
                    .sort()
            ).toEqual([...fonts].sort());
        }
    );

    it.each(Object.keys(LOOKS))('%s has its own sample title', (key) => {
        expect(getBrandCopy(key).title).not.toBe(getBrandCopy('nope').title);
    });

    it('only Poster has a bigger form title', () => {
        const scaled = listBuiltinThemes()
            .map((t) => t.key)
            .filter(
                (k) =>
                    resolveTokens(getBuiltinTheme(k), null)[
                        '--c-title-scale'
                    ] !== undefined
            );
        expect(scaled).toEqual(['poster']);
        expect(publish('poster').tokens['--c-title-scale']).toBe(2.5);
    });
});
