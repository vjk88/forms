@IsTest
private with sharing class FinalAiEditTranslationsTest {
    private static final String SOURCE =
        '{"specVersion":1,"form":{"type":"survey"},"header":{"title":"Welcome"},' +
        '"pages":[{"name":"Details","sections":[{"id":"sec_repeat","title":"Contacts",' +
        '"repeat":{"entryLabel":"Contact {index}"},"elements":[' +
        '{"id":"el_email","type":"field","label":"Email address","validation":[' +
        '{"type":"required","message":"Email is required."}]}]}]}]}';

    @IsTest
    static void describesAndWritesTheLegacyKeysItReturned() {
        Id formId = draft(SOURCE);
        String original = stamp(formId);
        Test.startTest();
        FinalAiEditTranslations.Response added = edit(
            formId,
            original,
            '[{"op":"addLanguage","language":"fr-ca"},{"op":"addLanguage","language":"es"}]'
        );
        Assert.isTrue(
            added.ok,
            added.message ?? 'Expected the target languages.'
        );
        FinalAiDescribeForm.Response report = describe(formId, 'fr-CA');
        Assert.isTrue(
            report.ok,
            report.message ?? 'Expected a translation inventory.'
        );
        Map<String, Object> detail = FinalMappingRules.asMap(
            JSON.deserializeUntyped(report.detailJson)
        );
        Assert.areEqual('en_US', detail.get('defaultLanguage'));
        Assert.areEqual(
            1,
            FinalMappingRules.asList(detail.get('languages')).size()
        );
        for (Object row : FinalMappingRules.asList(detail.get('texts'))) {
            Map<String, Object> entry = FinalMappingRules.asMap(row);
            Assert.areEqual('fr_CA', entry.get('language'));
            Assert.areEqual('missing', entry.get('status'));
        }

        FinalAiEditTranslations.Response updated = edit(
            formId,
            report.stamp,
            '[{"op":"setTranslations","language":"fr-ca","translations":{"header.title":"Bienvenue",' +
            '"sec:sec_repeat.entryLabel":"Contact {index}"}},{"op":"setLanguageOptions","showSwitcher":false}]'
        );
        Assert.isTrue(
            updated.ok,
            updated.message ?? 'Expected translated texts.'
        );
        Map<String, Object> saved = read(formId);
        Assert.areEqual(
            false,
            FinalMappingRules.asMap(saved.get('languages')).get('showSwitcher')
        );
        Assert.areEqual(
            'Bienvenue',
            table(saved, 'translations', 'fr_CA').get('header.title')
        );
        Assert.areEqual(
            FinalAiTranslationSpec.textFingerprint('Welcome'),
            table(saved, 'translationSources', 'fr_CA').get('header.title')
        );
        FinalAiDescribeForm.Response translated = describe(formId, 'fr_CA');
        Assert.isTrue(translated.detailJson.contains('"status":"done"'));
        Test.stopTest();
    }

    @IsTest
    static void acceptsPageAndValidationPositionKeysOnTheFirstWrite() {
        String legacySpec =
            SOURCE.left(SOURCE.length() - 1) +
            ',"languages":{"default":"en_US","available":["en_US","fr"]}}';
        Id formId = draft(legacySpec);

        Test.startTest();
        FinalAiDescribeForm.Response original = describe(formId, 'fr');
        Assert.isTrue(original.detailJson.contains('page:0.name'));
        Assert.isTrue(original.detailJson.contains('el:el_email.msg:0'));
        FinalAiEditTranslations.Response edited = edit(
            formId,
            original.stamp,
            '[{"op":"setTranslations","language":"fr","translations":{"page:0.name":"Renseignements",' +
            '"el:el_email.msg:0":"Adresse obligatoire."}}]'
        );
        Test.stopTest();

        Assert.isTrue(
            edited.ok,
            edited.message ?? 'The Describe keys must work on the first write.'
        );
        Map<String, Object> saved = read(formId);
        Map<String, Object> texts = table(saved, 'translations', 'fr');
        Assert.isFalse(texts.containsKey('page:0.name'));
        Assert.isFalse(texts.containsKey('el:el_email.msg:0'));
        for (
            FinalAiTranslationSpec.Text entry : FinalAiTranslationSpec.listTexts(
                saved
            )
        ) {
            if (entry.source == 'Details') {
                Assert.areEqual('Renseignements', texts.get(entry.key));
            } else if (entry.source == 'Email is required.') {
                Assert.areEqual('Adresse obligatoire.', texts.get(entry.key));
            }
        }
        Assert.areEqual(2, texts.size());
    }

    @IsTest
    static void refusesInvalidBatchesAndClearsBothTables() {
        Id formId = draft(SOURCE);
        Test.startTest();
        FinalAiEditTranslations.Response added = edit(
            formId,
            stamp(formId),
            '[{"op":"addLanguage","language":"fr"},{"op":"addLanguage","language":"es"},' +
                '{"op":"setTranslations","language":"fr","translations":{"header.title":"Bienvenue"}},' +
                '{"op":"setTranslations","language":"es","translations":{"header.title":"Bienvenido"}}]'
        );
        Assert.isTrue(
            added.ok,
            added.message ?? 'Expected the two translations.'
        );
        String before = (String) FinalStudioController.loadStudio(formId)
            .get('specJson');
        FinalAiEditTranslations.Response bad = edit(
            formId,
            added.stamp,
            '[{"op":"clearTranslations","language":"fr","keys":["header.title"]},' +
            '{"op":"setTranslations","language":"es","translations":{"sec:sec_repeat.entryLabel":"Contacto"}}]'
        );
        Assert.isFalse(bad.ok);
        Assert.areEqual(2, bad.failedChange);
        Assert.isTrue(bad.message.contains('{index}'));
        Assert.areEqual(
            before,
            FinalStudioController.loadStudio(formId).get('specJson')
        );

        FinalAiEditTranslations.Response stale = edit(
            formId,
            'old-stamp',
            '[{"op":"clearTranslations","language":"fr"}]'
        );
        Assert.isFalse(stale.ok);
        Assert.isFalse(
            edit(
                    formId,
                    added.stamp,
                    '[{"op":"setTranslations","language":"en_US","translations":{"header.title":"No"}}]'
                )
                .ok
        );
        Assert.isFalse(
            edit(
                    formId,
                    added.stamp,
                    '[{"op":"setTranslations","language":"de","translations":{"header.title":"Nein"}}]'
                )
                .ok
        );
        Assert.isFalse(
            edit(
                    formId,
                    added.stamp,
                    '[{"op":"setTranslations","language":"fr","translations":{"el:wrong.label":"Invalide"}}]'
                )
                .ok
        );

        FinalAiEditTranslations.Response cleared = edit(
            formId,
            added.stamp,
            '[{"op":"setTranslations","language":"fr","translations":{"header.title":" \u00a0 "}},' +
            '{"op":"removeLanguage","language":"es"}]'
        );
        Test.stopTest();
        Assert.isTrue(
            cleared.ok,
            cleared.message ??
                'Expected blank text and removal to clear both tables.'
        );
        Map<String, Object> saved = read(formId);
        for (
            String block : new List<String>{
                'translations',
                'translationSources'
            }
        ) {
            Assert.isTrue(table(saved, block, 'fr').isEmpty());
            Assert.isFalse(
                FinalMappingRules.asMap(saved.get(block)).containsKey('es')
            );
        }
    }

    @IsTest
    static void clearSelectedAndAllLeavesTheOtherLanguageAlone() {
        String savedSpec =
            SOURCE.left(SOURCE.length() - 1) +
            ',"languages":{"default":"en_US","available":["en_US","fr","es"]},' +
            '"translations":{"fr":{"header.title":"Bienvenue","el:el_email.label":"Courriel"},' +
            '"es":{"header.title":"Bienvenido"}},' +
            '"translationSources":{"fr":{"header.title":"f1","el:el_email.label":"f2"},"es":{"header.title":"s1"}}}';
        Id formId = draft(savedSpec);

        Test.startTest();
        FinalAiEditTranslations.Response selected = edit(
            formId,
            stamp(formId),
            '[{"op":"clearTranslations","language":"fr","keys":["header.title"]}]'
        );
        Assert.isTrue(
            selected.ok,
            selected.message ?? 'Expected selected keys to be cleared.'
        );
        Map<String, Object> partial = read(formId);
        Assert.areEqual(
            'Courriel',
            table(partial, 'translations', 'fr').get('el:el_email.label')
        );
        Assert.isFalse(
            table(partial, 'translations', 'fr').containsKey('header.title')
        );
        Assert.isFalse(
            table(partial, 'translationSources', 'fr')
                .containsKey('header.title')
        );

        FinalAiEditTranslations.Response all = edit(
            formId,
            selected.stamp,
            '[{"op":"clearTranslations","language":"fr"}]'
        );
        Test.stopTest();

        Assert.isTrue(
            all.ok,
            all.message ?? 'Expected all French texts to be cleared.'
        );
        Map<String, Object> saved = read(formId);
        for (
            String block : new List<String>{
                'translations',
                'translationSources'
            }
        ) {
            Assert.isTrue(table(saved, block, 'fr').isEmpty());
            Assert.areEqual(
                table(partial, block, 'es'),
                table(saved, block, 'es')
            );
        }
    }

    @IsTest
    static void describesChangedSourceTextAfterAStructureEdit() {
        String savedSpec =
            SOURCE.left(SOURCE.length() - 1) +
            ',"languages":{"default":"en_US","available":["en_US","fr","es"]},' +
            '"translations":{"fr":{"el:el_email.label":"Courriel"}},' +
            '"translationSources":{"fr":{"el:el_email.label":"' +
            FinalAiTranslationSpec.textFingerprint('Email address') +
            '"}}}';
        Id formId = draft(savedSpec);

        Test.startTest();
        FinalAiDescribeForm.Response before = describe(formId, 'fr');
        Assert.isTrue(before.detailJson.contains('"status":"done"'));
        FinalAiChangeEngine.EditResult renamed = FinalAiChangeEngine.apply(
            formId,
            before.stamp,
            'structure',
            '[{"op":"updateQuestion","question":"el_email","label":"Work email address"}]'
        );
        FinalAiDescribeForm.Response after = describe(formId, null);
        Test.stopTest();

        Assert.isTrue(
            renamed.ok,
            renamed.message ?? 'Expected the original text edit.'
        );
        Assert.isTrue(
            after.ok,
            after.message ?? 'Expected the translation view.'
        );
        Map<String, Object> detail = FinalMappingRules.asMap(
            JSON.deserializeUntyped(after.detailJson)
        );
        Assert.areEqual(
            2,
            FinalMappingRules.asList(detail.get('languages')).size()
        );
        for (Object raw : FinalMappingRules.asList(detail.get('texts'))) {
            Map<String, Object> entry = FinalMappingRules.asMap(raw);
            if (entry.get('key') == 'el:el_email.label') {
                String status = entry.get('language') == 'fr'
                    ? 'changed'
                    : 'missing';
                Assert.areEqual(status, entry.get('status'));
                Assert.areEqual('Work email address', entry.get('source'));
            }
        }
    }

    @IsTest
    static void titleEditPreservesDefaultTranslationsAndFingerprints() {
        String sourceJson =
            '{"specVersion":1,"form":{"type":"survey"},"header":{"title":"Before"},' +
            '"languages":{"default":"en_US","available":["en_US","fr"]},' +
            '"pages":[{"id":"p","sections":[{"id":"s","elements":[' +
            '{"id":"q","type":"yesNo","label":"Confirm","required":true},' +
            '{"id":"service","type":"matrix","config":{"rows":[{"value":"a","label":"Service"}]}}]}]}]}';
        Map<String, Object> spec = FinalMappingRules.asMap(
            JSON.deserializeUntyped(sourceJson)
        );
        Map<String, String> labels = new Map<String, String>{
            'el:q.label' => 'Confirmer',
            'el:q.yesLabel' => 'Oui',
            'question:Required' => 'obligatoire',
            'el:service.point:2' => 'Sans avis',
            'submit.nextLabel' => 'Suivant',
            'submit.label' => 'Envoyer'
        };
        Map<String, String> fingerprints = new Map<String, String>();
        for (String key : labels.keySet()) {
            fingerprints.put(key, 'saved-' + key);
        }
        spec.put('translations', new Map<String, Object>{ 'fr' => labels });
        spec.put(
            'translationSources',
            new Map<String, Object>{ 'fr' => fingerprints }
        );
        Id formId = draft(JSON.serialize(spec));
        String original = stamp(formId);
        Test.startTest();
        FinalAiChangeEngine.EditResult result = FinalAiChangeEngine.apply(
            formId,
            original,
            'look',
            '[{"op":"setHeader","title":"After"}]'
        );
        Test.stopTest();
        Assert.isTrue(
            result.ok,
            result.message ?? 'The header edit must succeed.'
        );
        Map<String, Object> saved = read(formId);
        Assert.areEqual(
            'After',
            FinalMappingRules.asMap(saved.get('header')).get('title'),
            'Only the header changes.'
        );
        Assert.areEqual(
            6,
            table(saved, 'translations', 'fr').size(),
            'All six translated labels must survive the edit.'
        );
        for (String key : labels.keySet()) {
            Assert.areEqual(
                labels.get(key),
                table(saved, 'translations', 'fr').get(key),
                key
            );
            Assert.areEqual(
                fingerprints.get(key),
                table(saved, 'translationSources', 'fr').get(key),
                key
            );
        }
    }

    private static Id draft(String spec) {
        Map<String, Object> created = FinalFormCreateController.createSurveyFromTemplate(
            'blank',
            'Translation draft fixture',
            null,
            null,
            null,
            null
        );
        Id formId = (Id) created.get('formId');
        FinalStudioController.saveDraft(formId, spec);
        return formId;
    }

    private static String stamp(Id formId) {
        return (String) FinalStudioController.loadStudio(formId).get('stamp');
    }

    private static Map<String, Object> read(Id formId) {
        return FinalMappingRules.asMap(
            JSON.deserializeUntyped(
                (String) FinalStudioController.loadStudio(formId)
                    .get('specJson')
            )
        );
    }

    private static Map<String, Object> table(
        Map<String, Object> spec,
        String block,
        String language
    ) {
        return FinalMappingRules.asMap(
            FinalMappingRules.asMap(spec.get(block)).get(language)
        );
    }

    private static FinalAiDescribeForm.Response describe(
        Id formId,
        String language
    ) {
        FinalAiDescribeForm.Request request = new FinalAiDescribeForm.Request();
        request.formId = formId;
        request.detail = 'translations';
        request.language = language;
        return FinalAiDescribeForm.invoke(
            new List<FinalAiDescribeForm.Request>{ request }
        )[0];
    }

    private static FinalAiEditTranslations.Response edit(
        Id formId,
        String stamp,
        String changes
    ) {
        FinalAiEditTranslations.Request request = new FinalAiEditTranslations.Request();
        request.formId = formId;
        request.stamp = stamp;
        request.changesJson = changes;
        return FinalAiEditTranslations.invoke(
            new List<FinalAiEditTranslations.Request>{ request }
        )[0];
    }
}
