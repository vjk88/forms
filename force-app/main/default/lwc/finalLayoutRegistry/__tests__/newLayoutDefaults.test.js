import {
    newLayoutDefaults,
    layoutAfterSwitch,
    settleStartWidth
} from 'c/finalLayoutRegistry';
import { buildSampleSpec } from 'c/finalSampleSpec';

// The table every new form starts from. FinalFormCreateControllerTest pins
// the SAME literal against Apex layoutBlock, so the new-form preview and the
// created form cannot drift apart.
const NEW_LAYOUT_TABLE =
    'scroll:medium:-:plain|stepper:medium:-:plain|tabs:medium:-:plain|' +
    'accordion:medium:-:plain|rail:medium:-:plain|' +
    'oneAtATime:medium:-:plain|splitHero:wide:false:plain';
const LAYOUTS = [
    'scroll',
    'stepper',
    'tabs',
    'accordion',
    'rail',
    'oneAtATime',
    'splitHero'
];
const row = (type, block) => {
    const bleed = block.options.fullBleed;
    return `${type}:${block.maxWidth}:${bleed === undefined ? '-' : bleed}:${
        block.sectionDefault
    }`;
};

describe('newLayoutDefaults', () => {
    it('matches the table Apex layoutBlock is pinned to', () => {
        expect(LAYOUTS.map((t) => row(t, newLayoutDefaults(t))).join('|')).toBe(
            NEW_LAYOUT_TABLE
        );
    });

    it('Conversational Split starts carded and Wide too', () => {
        expect(newLayoutDefaults('splitHero', 'oneAtATime')).toEqual({
            type: 'splitHero',
            options: {
                fullBleed: false,
                widthIsStart: true,
                paneFlow: 'oneAtATime'
            },
            maxWidth: 'wide',
            zonesDefault: { arrangement: 'single', gap: 'md' },
            sectionDefault: 'plain'
        });
    });

    it('a layout switch keeps how the sections start, and never adds it', () => {
        LAYOUTS.forEach((t) => {
            expect(
                layoutAfterSwitch(newLayoutDefaults('scroll'), t).sectionDefault
            ).toBe('plain');
            expect(
                'sectionDefault' in layoutAfterSwitch({ type: 'scroll' }, t)
            ).toBe(false);
        });
    });

    it('the preview draws sections with no style of their own', () => {
        const styles = buildSampleSpec({ layout: 'scroll' }).pages.flatMap(
            (p) => p.sections.map((s) => s.style)
        );
        expect(new Set(styles)).toEqual(new Set([undefined]));
    });

    it('pane flow never rides off Split', () => {
        expect(newLayoutDefaults('stepper', 'oneAtATime').options).toEqual({});
    });

    it('hands out a fresh object every call', () => {
        const a = newLayoutDefaults('splitHero');
        a.options.fullBleed = true;
        expect(newLayoutDefaults('splitHero').options.fullBleed).toBe(false);
    });

    it('the new-form preview spec uses exactly these defaults', () => {
        LAYOUTS.forEach((t) => {
            expect(buildSampleSpec({ layout: t }).layout).toEqual(
                newLayoutDefaults(t)
            );
        });
    });

    it('a new survey preview has no width, like the survey template', () => {
        // createSurveyFromTemplate writes layout { type: 'oneAtATime' } only,
        // so the survey opens at One at a time's own 640px column
        const layout = buildSampleSpec({
            layout: 'oneAtATime',
            survey: true
        }).layout;
        expect('maxWidth' in layout).toBe(false);
        expect(layout.type).toBe('oneAtATime');
    });
});

describe('settleStartWidth', () => {
    const start = () => newLayoutDefaults('splitHero');

    it('leaves a carded new Split form alone', () => {
        const l = start();
        expect(settleStartWidth(l)).toBe(l);
    });

    it('full-bleed on: the untouched Wide goes back to Layout default', () => {
        const l = start();
        l.options.fullBleed = true;
        const next = settleStartWidth(l);
        expect('maxWidth' in next).toBe(false);
        expect(next.options).toEqual({ fullBleed: true });
        expect(l.maxWidth).toBe('wide');
    });

    it('full-bleed unset (= on) counts as on', () => {
        const l = start();
        delete l.options.fullBleed;
        expect('maxWidth' in settleStartWidth(l)).toBe(false);
    });

    it('a width that is no longer Wide is the author’s: only the mark goes', () => {
        const l = start();
        l.maxWidth = 'narrow';
        l.options.fullBleed = true;
        const next = settleStartWidth(l);
        expect(next.maxWidth).toBe('narrow');
        expect(next.options.widthIsStart).toBeUndefined();
    });

    it('without the mark nothing is touched (existing forms)', () => {
        const l = { type: 'splitHero', options: {}, maxWidth: 'wide' };
        expect(settleStartWidth(l)).toBe(l);
    });
});

describe('layoutAfterSwitch', () => {
    const scroll = { type: 'scroll', options: {}, maxWidth: 'narrow' };

    it('into Split: carded and Wide', () => {
        const next = layoutAfterSwitch(scroll, 'splitHero', '');
        expect(next.options).toEqual({ fullBleed: false, widthIsStart: true });
        expect(next.maxWidth).toBe('wide');
    });

    it('leaving Split: options rebuilt, width kept', () => {
        const next = layoutAfterSwitch(
            {
                type: 'splitHero',
                options: { fullBleed: false, paneFlow: 'oneAtATime' },
                maxWidth: 'wide'
            },
            'tabs',
            ''
        );
        expect(next.options).toEqual({});
        expect(next.maxWidth).toBe('wide');
    });

    it('Split to Conversational keeps the saved settings, unset included', () => {
        const saved = { type: 'splitHero', options: {}, maxWidth: 'narrow' };
        const next = layoutAfterSwitch(saved, 'splitHero', 'oneAtATime');
        expect(next.options).toEqual({ paneFlow: 'oneAtATime' });
        expect(next.maxWidth).toBe('narrow');
    });

    it('between other layouts nothing new is set; an unset width stays unset', () => {
        const next = layoutAfterSwitch(
            { type: 'scroll', options: { showDividers: true } },
            'oneAtATime',
            ''
        );
        expect(next.options).toEqual({});
        expect('maxWidth' in next).toBe(false);
        expect(next.zonesDefault).toEqual({ arrangement: 'single', gap: 'md' });
    });

    it('does not change the layout it was given', () => {
        const before = JSON.stringify(scroll);
        layoutAfterSwitch(scroll, 'splitHero', 'oneAtATime');
        expect(JSON.stringify(scroll)).toBe(before);
    });
});
