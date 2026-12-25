import { createElement } from 'lwc';
import FinalFormViewer from 'c/finalFormViewer';
import { resolveTokens } from 'c/finalThemeEngine';
import { linesAbove } from 'c/finalPlainLines';
import { isPlainSectionStyle, flatSection, plainStart } from '../plainSections';

jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));

// Section style: Plain, finished (owner 2026-12-24): with nothing painted
// around a section, nothing is inset for it either. Only a Plain form changes.
const PLAIN = {
    '--c-section-bg': 'transparent',
    '--c-section-border': 'none',
    '--c-section-shadow': 'none'
};
const FIVE = ['scroll', 'stepper', 'tabs', 'rail', 'accordion'];

const field = (id) => ({
    id,
    type: 'field',
    label: id,
    render: { inputType: 'text' }
});

const SPEC = ({ layout, tokens, header, settings, sections } = {}) => ({
    specVersion: 1,
    form: { name: 'T', type: 'survey' },
    layout,
    header: { style: 'standard', title: 'Pulse', ...header },
    theme: null,
    submit: { label: 'Send' },
    settings: settings || {},
    pages: [
        {
            id: 'pg_1',
            name: 'One',
            sections: sections || [
                { id: 's1', title: 'A', columns: 1, elements: [field('a')] },
                { id: 's2', title: 'B', columns: 1, elements: [field('b')] }
            ]
        }
    ],
    ...(tokens
        ? {
              resolved: {
                  tokens,
                  engineVersion: 1,
                  resolvedAt: '2026-12-24T00:00:00Z'
              }
          }
        : {})
});

const flush = () => new Promise((r) => setTimeout(r, 0));

async function mount(spec) {
    const el = createElement('c-final-form-viewer', { is: FinalFormViewer });
    el.spec = spec;
    document.body.appendChild(el);
    await flush();
    await flush();
    const frame = el.shadowRoot.querySelector('c-final-page-frame');
    return {
        nav: frame.querySelector('x-test'),
        header: el.shadowRoot.querySelector('c-final-form-header')
    };
}

const isFlat = (nav) => ({
    options: Boolean(nav.options && nav.options.flat),
    zones: nav.pages.map((p) => Boolean(p.zones.flat)),
    sections: nav.pages.flatMap((p) => p.sections.map((s) => Boolean(s.flat)))
});
const ALL = { options: true, zones: [true], sections: [true, true] };
const NONE = { options: false, zones: [false], sections: [false, false] };

afterEach(() => {
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
});

describe('Section style: Plain on the five page layouts', () => {
    it.each(FIVE)('%s: sections, lines and header all follow', async (type) => {
        const { nav, header } = await mount(
            SPEC({ layout: { type }, tokens: PLAIN })
        );
        expect(isFlat(nav)).toEqual(ALL);
        expect(header.aligned).toBe(true);
    });

    it.each(FIVE)('%s: Default (Card) is untouched', async (type) => {
        const { nav, header } = await mount(SPEC({ layout: { type } }));
        expect(isFlat(nav)).toEqual(NONE);
        expect(header.aligned).toBe(false);
    });

    it.each(['oneAtATime', 'splitHero'])(
        '%s keeps its own rules',
        async (type) => {
            const { nav } = await mount(
                SPEC({ layout: { type }, tokens: PLAIN })
            );
            expect(isFlat(nav).options).toBe(false);
            expect(isFlat(nav).sections).not.toContain(true);
        }
    );

    it.each(['twocol', 'grid', 'bento'])(
        'sections side by side (%s) keep their padding',
        async (arrangement) => {
            const { nav } = await mount(
                SPEC({
                    layout: { type: 'scroll', zonesDefault: { arrangement } },
                    tokens: PLAIN
                })
            );
            expect(isFlat(nav)).toEqual(NONE);
        }
    );

    it.each([
        ['a colour', { tokens: { '--c-header-bg': '#112233' } }],
        ['a photo', { header: { bgImage: { url: '/x.png' } } }]
    ])('a header with %s of its own keeps its padding', async (_n, extra) => {
        const { nav, header } = await mount(
            SPEC({
                layout: { type: 'scroll' },
                header: extra.header,
                tokens: { ...PLAIN, ...extra.tokens }
            })
        );
        expect(isFlat(nav)).toEqual(ALL);
        expect(header.aligned).toBe(false);
    });

    it('a section with its own background keeps its padding', async () => {
        const { nav } = await mount(
            SPEC({
                layout: { type: 'scroll' },
                tokens: PLAIN,
                sections: [
                    {
                        id: 's1',
                        title: 'A',
                        columns: 1,
                        surface: { bg: '#ffeecc' },
                        elements: [field('a')]
                    },
                    {
                        id: 's2',
                        title: 'B',
                        columns: 1,
                        elements: [field('b')]
                    }
                ]
            })
        );
        expect(isFlat(nav).sections).toEqual([false, true]);
    });
});

// New forms start their sections Plain (owner 2026-12-25). The start is a note
// in the layout block, so a form made before has none and draws as it did.
describe('A form whose sections start Plain', () => {
    const start = (type, extra) => ({
        type,
        sectionDefault: 'plain',
        ...extra
    });
    const stylesOf = (nav) =>
        nav.pages.flatMap((p) => p.sections.map((s) => s.style));

    it.each(FIVE)('%s: draws like Plain without a pick', async (type) => {
        const { nav, header } = await mount(SPEC({ layout: start(type) }));
        expect(isFlat(nav)).toEqual(ALL);
        expect(stylesOf(nav)).toEqual(['plain', 'plain']);
        expect(header.aligned).toBe(true);
    });

    it('published: a snapshot with no section colours is still Plain', async () => {
        const { nav } = await mount(
            SPEC({
                layout: start('scroll'),
                tokens: { '--c-accent': '#123456' }
            })
        );
        expect(isFlat(nav)).toEqual(ALL);
    });

    it('a form without the note keeps its cards', async () => {
        const { nav } = await mount(SPEC({ layout: { type: 'scroll' } }));
        expect(isFlat(nav)).toEqual(NONE);
        expect(stylesOf(nav)).toEqual([undefined, undefined]);
    });

    it('One at a time keeps its open sections', async () => {
        const { nav } = await mount(SPEC({ layout: start('oneAtATime') }));
        expect(nav.options.openSections).toBe(true);
        expect(isFlat(nav).options).toBe(false);
    });

    it('sections side by side go Plain but keep their padding', async () => {
        const { nav } = await mount(
            SPEC({
                layout: start('scroll', {
                    zonesDefault: { arrangement: 'grid' }
                })
            })
        );
        expect(isFlat(nav)).toEqual(NONE);
        expect(stylesOf(nav)).toEqual(['plain', 'plain']);
    });

    it.each([
        ['Card', { ...PLAIN, '--c-section-bg': '#eee' }],
        ['a fill of its own', { '--c-section-bg': '#ffffff' }],
        ['a border of its own', { '--c-section-border': '1px solid #333' }]
    ])('%s picked in Design wins', async (_n, tokens) => {
        const { nav } = await mount(SPEC({ layout: start('scroll'), tokens }));
        expect(isFlat(nav)).toEqual(NONE);
    });

    const withBox = [
        {
            id: 's1',
            title: '',
            style: 'card',
            block: true,
            columns: 1,
            elements: [field('a')]
        },
        { id: 's2', title: 'B', columns: 1, elements: [field('b')] }
    ];

    it("a loose question's own Card style still draws its box", async () => {
        const { nav } = await mount(
            SPEC({ layout: start('scroll'), sections: withBox })
        );
        expect(isFlat(nav).sections).toEqual([false, true]);
        expect(nav.pages[0].sections[0].style).toBe('card');
        // its box already shows where it ends, so no line beside it
        expect(linesAbove(nav.pages[0].sections)).toEqual([false, false]);
    });

    it('...until Plain is picked for every section', async () => {
        const { nav } = await mount(
            SPEC({ layout: start('scroll'), sections: withBox, tokens: PLAIN })
        );
        expect(isFlat(nav)).toEqual(ALL);
        expect(linesAbove(nav.pages[0].sections)).toEqual([false, true]);
    });

    it('never changes the form it was given', () => {
        const pages = Object.freeze([
            Object.freeze({
                id: 'p',
                sections: Object.freeze([Object.freeze({ id: 's' })])
            })
        ]);
        expect(plainStart(pages)[0].sections[0].style).toBe('plain');
        expect(pages[0].sections[0].style).toBeUndefined();
    });
});

describe('isPlainSectionStyle', () => {
    it('is Plain and nothing else', () => {
        expect(isPlainSectionStyle(PLAIN)).toBe(true);
        expect(isPlainSectionStyle(undefined)).toBe(false);
        expect(isPlainSectionStyle({})).toBe(false);
    });

    it.each([
        ['Outline', { '--c-section-border': '1px solid red' }],
        ['Boxed', { '--c-section-bg': 'color-mix(in srgb, red 7%, blue)' }],
        ['a custom fill on Plain', { '--c-section-bg': '#ffffff' }],
        ['a shadow', { '--c-section-shadow': '0 1px 2px #000' }]
    ])('%s still draws a box', (_name, change) => {
        expect(isPlainSectionStyle({ ...PLAIN, ...change })).toBe(false);
    });

    // Tested 2026-12-24: the slider at 50 put the unfinished look back.
    it.each([
        ['plain', 0, true],
        ['plain', 50, true],
        ['plain', 100, true],
        ['card', 50, false],
        ['boxed', 50, false]
    ])('Section style %s with Fill opacity %i', (style, pct, plain) => {
        const tokens = resolveTokens({
            sectionStyle: style,
            palette: { sectionBgOpacity: pct }
        });
        expect(isPlainSectionStyle(tokens)).toBe(plain);
    });

    it('a half-clear colour is still a colour', () => {
        const half = 'color-mix(in srgb, #fff 50%, transparent)';
        expect(isPlainSectionStyle({ ...PLAIN, '--c-section-bg': half })).toBe(
            false
        );
    });

    it('a border switched off alone is not Plain (the fill is still there)', () => {
        expect(isPlainSectionStyle({ '--c-section-border': 'none' })).toBe(
            false
        );
    });

    it('never changes the section it was given', () => {
        const sec = Object.freeze({ id: 's' });
        expect(flatSection(sec)).toEqual({ id: 's', flat: true });
    });
});
