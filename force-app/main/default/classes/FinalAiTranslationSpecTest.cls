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
        '},' +
        '{' +
        '"id": "el_copy",' +
        '"label": "Illustrated message",' +
        '"type": "richText",' +
        '"config": {' +
        '"html": "<p><img src=\\"https://example.test/demo.png\\">Welcome 😀</p>"' +
        '}' +
        '},' +
        '{' +
        '"id": "el_text",' +
        '"type": "field",' +
        '"label": "Question text",' +
        '"config": {' +
        '"inputType": "text"' +
        '}' +
        '},' +
        '{' +
        '"id": "el_textarea",' +
        '"type": "field",' +
        '"label": "Question textarea",' +
        '"config": {' +
        '"inputType": "textarea"' +
        '}' +
        '},' +
        '{' +
        '"id": "el_number",' +
        '"type": "field",' +
        '"label": "Question number",' +
        '"config": {' +
        '"inputType": "number"' +
        '}' +
        '},' +
        '{' +
        '"id": "el_currency",' +
        '"type": "field",' +
        '"label": "Question currency",' +
        '"config": {' +
        '"inputType": "currency"' +
        '}' +
        '},' +
        '{' +
        '"id": "el_percent",' +
        '"type": "field",' +
        '"label": "Question percent",' +
        '"config": {' +
        '"inputType": "percent"' +
        '}' +
        '},' +
        '{' +
        '"id": "el_date",' +
        '"type": "field",' +
        '"label": "Question date",' +
        '"config": {' +
        '"inputType": "date"' +
        '}' +
        '},' +
        '{' +
        '"id": "el_datetime",' +
        '"type": "field",' +
        '"label": "Question datetime",' +
        '"config": {' +
        '"inputType": "datetime"' +
        '}' +
        '},' +
        '{' +
        '"id": "el_email",' +
        '"type": "field",' +
        '"label": "Question email",' +
        '"config": {' +
        '"inputType": "email"' +
        '}' +
        '},' +
        '{' +
        '"id": "el_phone",' +
        '"type": "field",' +
        '"label": "Question phone",' +
        '"config": {' +
        '"inputType": "phone"' +
        '}' +
        '},' +
        '{' +
        '"id": "el_url",' +
        '"type": "field",' +
        '"label": "Question url",' +
        '"config": {' +
        '"inputType": "url"' +
        '}' +
        '},' +
        '{' +
        '"id": "el_picklist",' +
        '"type": "field",' +
        '"label": "Question picklist",' +
        '"config": {' +
        '"inputType": "picklist"' +
        '}' +
        '},' +
        '{' +
        '"id": "el_multipicklist",' +
        '"type": "field",' +
        '"label": "Question multipicklist",' +
        '"config": {' +
        '"inputType": "multipicklist"' +
        '}' +
        '},' +
        '{' +
        '"id": "el_checkbox",' +
        '"type": "field",' +
        '"label": "Question checkbox",' +
        '"config": {' +
        '"inputType": "checkbox"' +
        '}' +
        '},' +
        '{' +
        '"id": "el_rating",' +
        '"type": "rating",' +
        '"label": "Question rating",' +
        '"config": {' +
        '"inputType": "rating"' +
        '}' +
        '},' +
        '{' +
        '"id": "el_nps",' +
        '"type": "nps",' +
        '"label": "Question nps",' +
        '"config": {' +
        '"inputType": "nps"' +
        '}' +
        '},' +
        '{' +
        '"id": "el_scale",' +
        '"type": "scale",' +
        '"label": "Question scale",' +
        '"config": {' +
        '"inputType": "scale"' +
        '}' +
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
        '"key": "el:el_copy.label",' +
        '"source": "Illustrated message",' +
        '"kind": "Question",' +
        '"rich": false,' +
        '"fingerprint": "e8215119"' +
        '},' +
        '{' +
        '"key": "el:el_copy.html",' +
        '"source": "<p><img src=\\"https://example.test/demo.png\\">Welcome 😀</p>",' +
        '"kind": "Content",' +
        '"rich": true,' +
        '"fingerprint": "98df746d"' +
        '},' +
        '{' +
        '"key": "el:el_text.label",' +
        '"source": "Question text",' +
        '"kind": "Question",' +
        '"rich": false,' +
        '"fingerprint": "e9756da8"' +
        '},' +
        '{' +
        '"key": "el:el_textarea.label",' +
        '"source": "Question textarea",' +
        '"kind": "Question",' +
        '"rich": false,' +
        '"fingerprint": "02300e21"' +
        '},' +
        '{' +
        '"key": "el:el_number.label",' +
        '"source": "Question number",' +
        '"kind": "Question",' +
        '"rich": false,' +
        '"fingerprint": "e2f89b9e"' +
        '},' +
        '{' +
        '"key": "el:el_currency.label",' +
        '"source": "Question currency",' +
        '"kind": "Question",' +
        '"rich": false,' +
        '"fingerprint": "ae8e9014"' +
        '},' +
        '{' +
        '"key": "el:el_percent.label",' +
        '"source": "Question percent",' +
        '"kind": "Question",' +
        '"rich": false,' +
        '"fingerprint": "c385ebf4"' +
        '},' +
        '{' +
        '"key": "el:el_date.label",' +
        '"source": "Question date",' +
        '"kind": "Question",' +
        '"rich": false,' +
        '"fingerprint": "5e03c3bb"' +
        '},' +
        '{' +
        '"key": "el:el_datetime.label",' +
        '"source": "Question datetime",' +
        '"kind": "Question",' +
        '"rich": false,' +
        '"fingerprint": "30a6e232"' +
        '},' +
        '{' +
        '"key": "el:el_email.label",' +
        '"source": "Question email",' +
        '"kind": "Question",' +
        '"rich": false,' +
        '"fingerprint": "0943012d"' +
        '},' +
        '{' +
        '"key": "el:el_phone.label",' +
        '"source": "Question phone",' +
        '"kind": "Question",' +
        '"rich": false,' +
        '"fingerprint": "0ae1ab3d"' +
        '},' +
        '{' +
        '"key": "el:el_url.label",' +
        '"source": "Question url",' +
        '"kind": "Question",' +
        '"rich": false,' +
        '"fingerprint": "a51e71f8"' +
        '},' +
        '{' +
        '"key": "el:el_picklist.label",' +
        '"source": "Question picklist",' +
        '"kind": "Question",' +
        '"rich": false,' +
        '"fingerprint": "b882ef4e"' +
        '},' +
        '{' +
        '"key": "el:el_multipicklist.label",' +
        '"source": "Question multipicklist",' +
        '"kind": "Question",' +
        '"rich": false,' +
        '"fingerprint": "9ae66afd"' +
        '},' +
        '{' +
        '"key": "el:el_checkbox.label",' +
        '"source": "Question checkbox",' +
        '"kind": "Question",' +
        '"rich": false,' +
        '"fingerprint": "9f53f8fe"' +
        '},' +
        '{' +
        '"key": "el:el_rating.label",' +
        '"source": "Question rating",' +
        '"kind": "Question",' +
        '"rich": false,' +
        '"fingerprint": "97c5671e"' +
        '},' +
        '{' +
        '"key": "el:el_nps.label",' +
        '"source": "Question nps",' +
        '"kind": "Question",' +
        '"rich": false,' +
        '"fingerprint": "b622b06e"' +
        '},' +
        '{' +
        '"key": "el:el_scale.label",' +
        '"source": "Question scale",' +
        '"kind": "Question",' +
        '"rich": false,' +
        '"fingerprint": "43c7ea1f"' +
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
    // prettier-ignore
    private static final String CHANGES =
        '[' +
        '{' +
        '"op": "addLanguage",' +
        '"language": "fr-ca"' +
        '},' +
        '{' +
        '"op": "setTranslations",' +
        '"language": "fr_CA",' +
        '"translations": {' +
        '"header.title": "  Service  😀 Québec  ",' +
        '"page:0.name": "À votre sujet",' +
        '"el:el_fixture.msg:0": "Erreur obligatoire",' +
        '"el:el_fixture.optalt:photo": "Exemple de photo",' +
        '"sec:sec_fixture.entryLabel": "Personne {index}",' +
        '"el:el_copy.html": "<p><img src=\\"https://example.test/demo.png\\">Bonjour 😀</p>"' +
        '}' +
        '},' +
        '{' +
        '"op": "addLanguage",' +
        '"language": "es"' +
        '},' +
        '{' +
        '"op": "setTranslations",' +
        '"language": "es",' +
        '"translations": {' +
        '"header.title": "Servicio"' +
        '}' +
        '},' +
        '{' +
        '"op": "setTranslations",' +
        '"language": "fr_CA",' +
        '"translations": {' +
        '"el:el_fixture.optalt:photo": " "' +
        '}' +
        '},' +
        '{' +
        '"op": "removeLanguage",' +
        '"language": "es"' +
        '}' +
        ']';
    // prettier-ignore
    private static final String EXPECTED_EDIT =
        '{' +
        '"languages": {' +
        '"default": "en_US",' +
        '"available": [' +
        '"en_US",' +
        '"fr_CA"' +
        ']' +
        '},' +
        '"translations": {' +
        '"fr": {' +
        '"page:0.name": "Parlez-nous de vous",' +
        '"el:el_fixture.msg:0": "Obligatoire"' +
        '},' +
        '"fr_CA": {' +
        '"header.title": "  Service  😀 Québec  ",' +
        '"page:0.name": "À votre sujet",' +
        '"el:el_fixture.msg:0": "Erreur obligatoire",' +
        '"sec:sec_fixture.entryLabel": "Personne {index}",' +
        '"el:el_copy.html": "<p><img src=\\"https://example.test/demo.png\\">Bonjour 😀</p>"' +
        '}' +
        '},' +
        '"translationSources": {' +
        '"fr": {' +
        '"page:0.name": "page-source",' +
        '"el:el_fixture.msg:0": "fixture-source"' +
        '},' +
        '"fr_CA": {' +
        '"header.title": "4b07ba0e",' +
        '"page:0.name": "3969ee38",' +
        '"el:el_fixture.msg:0": "591dc657",' +
        '"sec:sec_fixture.entryLabel": "4f367675",' +
        '"el:el_copy.html": "98df746d"' +
        '}' +
        '},' +
        '"statuses": [' +
        '{' +
        '"key": "header.title",' +
        '"translation": "  Service  😀 Québec  ",' +
        '"status": "done"' +
        '},' +
        '{' +
        '"key": "header.highlight",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "pane.title",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "page:0.name",' +
        '"translation": "À votre sujet",' +
        '"status": "done"' +
        '},' +
        '{' +
        '"key": "sec:sec_fixture.title",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "sec:sec_fixture.entryLabel",' +
        '"translation": "Personne {index}",' +
        '"status": "done"' +
        '},' +
        '{' +
        '"key": "el:el_fixture.label",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_fixture.help",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_fixture.leftLabel",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_fixture.opt:photo",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_fixture.optdesc:photo",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_fixture.optalt:photo",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_fixture.msg:0",' +
        '"translation": "Erreur obligatoire",' +
        '"status": "done"' +
        '},' +
        '{' +
        '"key": "el:el_fixture.msg:vr_fixture",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_copy.label",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_copy.html",' +
        '"translation": "<p><img src=\\"https://example.test/demo.png\\">Bonjour 😀</p>",' +
        '"status": "done"' +
        '},' +
        '{' +
        '"key": "el:el_text.label",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_textarea.label",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_number.label",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_currency.label",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_percent.label",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_date.label",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_datetime.label",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_email.label",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_phone.label",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_url.label",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_picklist.label",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_multipicklist.label",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_checkbox.label",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_rating.label",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_nps.label",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "el:el_scale.label",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "layout.advanceLabel",' +
        '"translation": "",' +
        '"status": "missing"' +
        '},' +
        '{' +
        '"key": "done.message",' +
        '"translation": "",' +
        '"status": "missing"' +
        '}' +
        ']' +
        '}';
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
    static void translationWritesMatchTheStudioFixture() {
        Map<String, Object> spec = FinalMappingRules.asMap(
            JSON.deserializeUntyped(FIXTURE)
        );
        List<Object> changes = FinalMappingRules.asList(
            JSON.deserializeUntyped(CHANGES)
        );
        Map<String, Object> expected = FinalMappingRules.asMap(
            JSON.deserializeUntyped(EXPECTED_EDIT)
        );

        for (Object raw : changes) {
            Map<String, Object> change = FinalMappingRules.asMap(raw);
            FinalAiTranslationSpec.apply(
                spec,
                (String) change.get('op'),
                change
            );
        }
        FinalAiTranslationSpec.pruneTranslations(
            spec,
            FinalAiTranslationSpec.listTexts(spec)
        );

        for (
            String property : new List<String>{
                'languages',
                'translations',
                'translationSources'
            }
        ) {
            Assert.areEqual(
                expected.get(property),
                spec.get(property),
                property
            );
        }
        Map<String, Object> described = FinalAiTranslationSpec.describe(
            spec,
            'fr-ca'
        );
        List<Object> sourceRows = FinalMappingRules.asList(
            described.get('texts')
        );
        List<Object> statuses = new List<Object>();
        for (Object raw : sourceRows) {
            Map<String, Object> row = FinalMappingRules.asMap(raw);
            statuses.add(
                new Map<String, Object>{
                    'key' => row.get('key'),
                    'translation' => row.get('translation'),
                    'status' => row.get('status')
                }
            );
        }
        Assert.areEqual(
            expected.get('statuses'),
            statuses,
            'The translated inventory stays in Studio text order.'
        );
    }

    @IsTest
    static void guideUsesCurrentCatalogAndActualOperationExamples() {
        FinalAiChangeGuide.Request guide = new FinalAiChangeGuide.Request();
        guide.kind = 'survey';
        guide.layer = 'structure';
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
