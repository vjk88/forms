import {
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
});
