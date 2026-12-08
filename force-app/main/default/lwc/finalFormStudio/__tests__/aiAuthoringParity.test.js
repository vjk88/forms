import {
    addLanguage,
    removeLanguage,
    setTranslation,
    pruneTranslations,
    listTexts,
    textFingerprint,
    translationStatus
} from 'c/finalTranslate';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import parity from '../../../../../../scripts/qa/ai-translation-parity.json';

describe('Forms actions agree with Studio authoring', () => {
    it('uses the current Studio theme, layout and translation inventory', () => {
        const generator = path.resolve(
            'scripts/qa/generate-ai-mcp-fixtures.cjs'
        );
        expect(() =>
            execFileSync(process.execPath, [generator, '--check'])
        ).not.toThrow();
    });

    it('shares the author text inventory and source fingerprints with Apex', () => {
        const entries = listTexts(parity.spec).map(
            ({ key, text, kind, rich }) => ({
                key,
                source: text,
                kind,
                rich,
                fingerprint: textFingerprint(text)
            })
        );
        expect(entries).toEqual(parity.expected);
        const statuses = translationStatus(parity.spec, 'fr');
        expect(
            statuses.find(({ key }) => key === 'el:el_fixture.msg:0').status
        ).toBe('changed');
    });

    it('shares language additions, translation writes and removal with Apex', () => {
        let edited = parity.spec;
        for (const change of parity.changes) {
            if (change.op === 'addLanguage') {
                edited = addLanguage(edited, change.language);
            } else if (change.op === 'removeLanguage') {
                edited = removeLanguage(edited, change.language);
            } else {
                for (const [key, translation] of Object.entries(
                    change.translations
                )) {
                    edited = setTranslation(
                        edited,
                        change.language,
                        key,
                        translation
                    );
                }
            }
        }
        edited = pruneTranslations(edited);
        expect({
            languages: edited.languages,
            translations: edited.translations,
            translationSources: edited.translationSources,
            statuses: translationStatus(edited, 'fr_CA').map(
                ({ key, translation, status }) => ({ key, translation, status })
            )
        }).toEqual(parity.expectedEdit);
    });
});
