@IsTest
private with sharing class FinalAiTranslationSpecTest {
    // BEGIN GENERATED TEST DATA
    // prettier-ignore
    private static final String FIXTURE =
        '{' +
        '"header": {' +
        '"title": "Service  😀\\tDesk",' +
        '"highlight": {' +
        '"text": "Before you start"' +
        '}' +
        '},' +
        '"layout": {' +
        '"options": {' +
        '"paneTitle": "Customer intake",' +
        '"advanceLabel": "Continue"' +
        '}' +
        '},' +
        '"settings": {' +
        '"completion": {' +
        '"message": "<p>Thanks</p>"' +
        '}' +
        '},' +
        '"pages": [' +
        '{' +
        '"name": "Tell us about yourself",' +
        '"sections": [' +
        '{' +
        '"id": "sec_fixture",' +
        '"title": "Details",' +
        '"repeat": {' +
        '"entryLabel": "Contact {index}"' +
        '},' +
        '"elements": [' +
        '{' +
        '"id": "el_fixture",' +
        '"type": "field",' +
        '"label": "Your name",' +
        '"help": "Given and family names",' +
        '"config": {' +
        '"leftLabel": "Very  low",' +
        '"options": [' +
        '{' +
        '"value": "photo",' +
        '"label": "Photo",' +
        '"description": "Available",' +
        '"alt": "Form sample 😀"' +
        '}' +
        ']' +
        '},' +
        '"validation": [' +
        '{' +
        '"type": "required",' +
        '"message": "Required text"' +
        '},' +
        '{' +
        '"id": "vr_fixture",' +
        '"type": "range",' +
        '"message": "Enter a valid value"' +
        '}' +
        ']' +
        '}' +
        ']' +
        '}' +
        ']' +
        '}' +
        '],' +
        '"translations": {' +
        '"fr": {' +
        '"page:0.name": "Parlez-nous de vous",' +
        '"el:el_fixture.msg:0": "Obligatoire",' +
        '"el:deleted.label": "À supprimer"' +
        '}' +
        '},' +
        '"translationSources": {' +
        '"fr": {' +
        '"page:0.name": "page-source",' +
        '"el:el_fixture.msg:0": "fixture-source",' +
        '"el:deleted.label": "unused"' +
        '}' +
        '}' +
        '}';
    // prettier-ignore
    private static final String EXPECTED =
        '[' +
        '{' +
        '"key": "header.title",' +
        '"source": "Service  😀\\tDesk",' +
        '"kind": "Form title",' +
        '"rich": true,' +
        '"fingerprint": "4b07ba0e"' +
        '},' +
        '{' +
        '"key": "header.highlight",' +
        '"source": "Before you start",' +
        '"kind": "Highlight",' +
        '"rich": false,' +
        '"fingerprint": "ee8ba885"' +
        '},' +
        '{' +
        '"key": "pane.title",' +
        '"source": "Customer intake",' +
        '"kind": "Pane title",' +
        '"rich": true,' +
        '"fingerprint": "5a2573eb"' +
        '},' +
        '{' +
        '"key": "page:0.name",' +
        '"source": "Tell us about yourself",' +
        '"kind": "Page name",' +
        '"rich": false,' +
        '"fingerprint": "3969ee38"' +
        '},' +
        '{' +
        '"key": "sec:sec_fixture.title",' +
        '"source": "Details",' +
        '"kind": "Section title",' +
        '"rich": false,' +
        '"fingerprint": "0ec24245"' +
        '},' +
        '{' +
        '"key": "sec:sec_fixture.entryLabel",' +
        '"source": "Contact {index}",' +
        '"kind": "Entry name",' +
        '"rich": false,' +
        '"fingerprint": "4f367675"' +
        '},' +
        '{' +
        '"key": "el:el_fixture.label",' +
        '"source": "Your name",' +
        '"kind": "Question",' +
        '"rich": false,' +
        '"fingerprint": "3a0663bd"' +
        '},' +
        '{' +
        '"key": "el:el_fixture.help",' +
        '"source": "Given and family names",' +
        '"kind": "Help text",' +
        '"rich": false,' +
        '"fingerprint": "21c942fd"' +
        '},' +
        '{' +
        '"key": "el:el_fixture.leftLabel",' +
        '"source": "Very  low",' +
        '"kind": "Scale · left end",' +
        '"rich": false,' +
        '"fingerprint": "93e8b923"' +
        '},' +
        '{' +
        '"key": "el:el_fixture.opt:photo",' +
        '"source": "Photo",' +
        '"kind": "Option · photo",' +
        '"rich": false,' +
        '"fingerprint": "53219983"' +
        '},' +
        '{' +
        '"key": "el:el_fixture.optdesc:photo",' +
        '"source": "Available",' +
        '"kind": "Option description · photo",' +
        '"rich": false,' +
        '"fingerprint": "72402638"' +
        '},' +
        '{' +
        '"key": "el:el_fixture.optalt:photo",' +
        '"source": "Form sample 😀",' +
        '"kind": "Picture description · photo",' +
        '"rich": false,' +
        '"fingerprint": "787ecc78"' +
        '},' +
        '{' +
        '"key": "el:el_fixture.msg:0",' +
        '"source": "Required text",' +
        '"kind": "Error message",' +
        '"rich": false,' +
        '"fingerprint": "591dc657"' +
        '},' +
        '{' +
        '"key": "el:el_fixture.msg:vr_fixture",' +
        '"source": "Enter a valid value",' +
        '"kind": "Error message",' +
        '"rich": false,' +
        '"fingerprint": "6010f1c9"' +
        '},' +
        '{' +
        '"key": "layout.advanceLabel",' +
        '"source": "Continue",' +
        '"kind": "Continue button",' +
        '"rich": false,' +
        '"fingerprint": "ab43d664"' +
        '},' +
        '{' +
        '"key": "done.message",' +
        '"source": "<p>Thanks</p>",' +
        '"kind": "Thank-you message",' +
        '"rich": true,' +
        '"fingerprint": "c343272f"' +
        '}' +
        ']';
    // END GENERATED TEST DATA

    @IsTest
    static void matchesStudioTextKeysOrderAndFingerprints() {
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            FIXTURE
        );
        List<Object> expectedRows = (List<Object>) JSON.deserializeUntyped(
            EXPECTED
        );
        List<FinalAiTranslationSpec.Text> actual = FinalAiTranslationSpec.listTexts(
            spec
        );
        Assert.areEqual(expectedRows.size(), actual.size());
        for (Integer i = 0; i < actual.size(); i++) {
            FinalAiTranslationSpec.Text row = actual[i];
            Map<String, Object> expectedRow = (Map<String, Object>) expectedRows[
                i
            ];
            Assert.areEqual(expectedRow.get('key'), row.key);
            Assert.areEqual(expectedRow.get('source'), row.source);
            Assert.areEqual(expectedRow.get('kind'), row.kind);
            Assert.areEqual(expectedRow.get('rich'), row.rich);
            String fingerprint = FinalAiTranslationSpec.textFingerprint(
                row.source
            );
            Assert.areEqual(
                expectedRow.get('fingerprint'),
                fingerprint,
                row.key
            );
            Assert.areEqual(
                'done',
                FinalAiTranslationSpec.translationStatus(
                    row.source,
                    'Translated',
                    fingerprint
                )
            );
            Assert.areEqual(
                'changed',
                FinalAiTranslationSpec.translationStatus(
                    row.source,
                    'Translated',
                    null
                )
            );
            Assert.areEqual(
                'missing',
                FinalAiTranslationSpec.translationStatus(
                    row.source,
                    '\u00a0',
                    fingerprint
                )
            );
        }
    }

    @IsTest
    static void migratesRuleKeysAndPrunesDeletedTextInBothTables() {
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            FIXTURE
        );
        FinalAiTranslationSpec.ensureAuthoringIds(spec);
        FinalAiTranslationSpec.ensureAuthoringIds(spec);
        List<FinalAiTranslationSpec.Text> texts = FinalAiTranslationSpec.listTexts(
            spec
        );
        String newKey;
        for (FinalAiTranslationSpec.Text row : texts) {
            if (row.source == 'Required text') {
                newKey = row.key;
            }
        }
        Assert.isNotNull(newKey);
        Assert.isTrue(
            Pattern.matches('el:el_fixture\\.msg:vr_[0-9a-z]{8}', newKey)
        );
        String pageKey;
        for (FinalAiTranslationSpec.Text entry : texts) {
            if (entry.source == 'Tell us about yourself') {
                pageKey = entry.key;
            }
        }
        Assert.isTrue(Pattern.matches('page:pg_[a-f0-9]{16}\\.name', pageKey));
        FinalAiTranslationSpec.pruneTranslations(spec, texts);
        for (
            String block : new List<String>{
                'translations',
                'translationSources'
            }
        ) {
            Map<String, Object> table = FinalMappingRules.asMap(
                FinalMappingRules.asMap(spec.get(block)).get('fr')
            );
            Assert.isFalse(table.containsKey('el:deleted.label'));
            Assert.isFalse(table.containsKey('el:el_fixture.msg:0'));
            Assert.isTrue(table.containsKey(newKey));
            Assert.isFalse(table.containsKey('page:0.name'));
            Assert.isTrue(table.containsKey(pageKey));
        }
    }

    @IsTest
    static void guideUsesCurrentCatalogAndActualOperationExamples() {
        FinalAiChangeGuide.Request guide = new FinalAiChangeGuide.Request();
        guide.kind = 'survey';
        FinalAiChangeGuide.Request invalidKind = new FinalAiChangeGuide.Request();
        invalidKind.kind = 'bad kind';
        FinalAiChangeGuide.Request invalidLayer = new FinalAiChangeGuide.Request();
        invalidLayer.layer = 'not a layer';

        List<FinalAiChangeGuide.Response> responses = FinalAiChangeGuide.invoke(
            new List<FinalAiChangeGuide.Request>{
                guide,
                invalidKind,
                invalidLayer
            }
        );
        Assert.isTrue(responses[0].ok);
        Assert.isFalse(responses[1].ok);
        Assert.isFalse(responses[2].ok);
        Map<String, Object> result = (Map<String, Object>) JSON.deserializeUntyped(
            responses[0].guideJson
        );
        Map<String, Object> themes = FinalMappingRules.asMap(
            result.get('themes')
        );
        Assert.areEqual('Forest Mist', themes.get('forestMist'));
        Assert.isFalse(themes.containsKey('forest'));
        Map<String, Object> layouts = FinalMappingRules.asMap(
            result.get('layouts')
        );
        Assert.areEqual('Conversational', layouts.get('splitHero:oneAtATime'));
        List<Object> operations = FinalMappingRules.asList(
            result.get('operations')
        );
        Assert.areEqual(15, operations.size());
        for (Object entry : operations) {
            Map<String, Object> operation = FinalMappingRules.asMap(entry);
            Assert.areEqual(
                operation.get('name'),
                FinalMappingRules.asMap(operation.get('example')).get('op')
            );
        }
    }
}
