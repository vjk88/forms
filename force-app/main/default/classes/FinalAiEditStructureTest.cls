@IsTest
private with sharing class FinalAiEditStructureTest {
    private static final String EXISTING =
        '{"specVersion":1,' +
        '"form":{"type":"survey"},"header":{"logo":{"url":"https://example.test/logo.png"}},"pages":[' +
        '{"id":"pg_initial","name":"Start","sections":[{"id":"sec_main","title":"Questions","elements":[' +
        '{"id":"el_ready","type":"field","label":"Ready?","config":{"inputType":"text"},' +
        '"validation":[{"type":"required","message":"Answer this"}]},' +
        '{"id":"el_image","type":"richText","label":"Illustration","config":{"html":"<p><img src=\\"https://example.test/inline.png\\"></p>"}},' +
        '{"id":"el_why","type":"field","label":"Reason","config":{"inputType":"textarea"},' +
        '"visibility":{"action":"show","logic":"all","rules":[{"source":"el_ready","operator":"equals","value":"Yes"}]}}' +
        ']}]}],"languages":{"default":"en_US","available":["en_US","fr"]},' +
        '"translations":{"fr":{"el:el_ready.label":"Prêt ?","el:el_ready.msg:0":"Répondez"}},' +
        '"translationSources":{"fr":{"el:el_ready.msg:0":"old-source"}},' +
        '"resolved":{"engineVersion":1}}';

    @IsTest
    static void appliesPagesSectionsQuestionsAndContentInOneDraft() {
        Id formId = makeSurvey(EXISTING, false);
        String initialStamp = FinalStudioController.stampOf(EXISTING);
        Test.startTest();
        FinalAiEditStructure.Response result = edit(
            formId,
            initialStamp,
            '[' +
                '{"op":"addPage","name":"Second","before":"Start"},' +
                '{"op":"renamePage","page":"Second","name":"Follow-up"},' +
                '{"op":"movePage","page":"Follow-up"},' +
                '{"op":"addSection","page":"Follow-up","title":"Details"},' +
                '{"op":"updateSection","section":"Details","columns":2,"style":"card","collapsible":true},' +
                '{"op":"moveSection","section":"Questions","toPage":"Follow-up","before":"Details"},' +
                '{"op":"addQuestion","section":"Details","type":"email","label":"Email","required":true},' +
                '{"op":"updateQuestion","question":"Email","help":"A work address","width":2},' +
                '{"op":"moveQuestion","question":"Email","toSection":"Questions","before":"Ready?"},' +
                '{"op":"addContent","type":"consent","page":"Follow-up","label":"Terms"},' +
                '{"op":"updateContent","content":"Terms","config":{"html":"<p>Accept the terms.</p>"}},' +
                '{"op":"updateQuestion","question":"Ready?","label":"Still ready?"}' +
                ']'
        );
        Test.stopTest();

        Assert.isTrue(
            result.ok,
            result.message ?? 'Expected a successful change.'
        );
        Assert.areEqual(
            12,
            ((List<Object>) JSON.deserializeUntyped(result.summariesJson))
                .size()
        );
        Assert.isTrue(result.warningsJson.contains('fr'));
        Map<String, Object> spec = read(formId);
        Assert.isFalse(spec.containsKey('resolved'));
        Assert.areEqual(
            EXISTING,
            FinalSpecStore.read(
                [
                    SELECT Id, Spec_JSON__c, Spec_JSON_2__c, Spec_JSON_3__c
                    FROM Form_Version__c
                    WHERE Form__c = :formId AND Status__c = 'Published'
                    WITH USER_MODE
                ]
            )
        );
        Assert.isTrue(
            JSON.serialize(spec.get('header'))
                .contains('https://example.test/logo.png')
        );
        Assert.areEqual(
            result.stamp,
            FinalStudioController.loadStudio(formId).get('stamp')
        );
        Assert.areEqual(
            2,
            FinalStudioController.loadStudio(formId).get('versionNumber')
        );

        Map<String, Map<String, Object>> questions = FinalMappingRules.questionMap(
            spec
        );
        Assert.areEqual('Still ready?', questions.get('el_ready').get('label'));
        Map<String, Object> rule = (Map<String, Object>) ((List<Object>) questions.get(
                'el_ready'
            )
            .get('validation'))[0];
        Assert.isTrue(
            Pattern.matches('vr_[0-9a-z]{8}', (String) rule.get('id'))
        );
        Map<String, Object> translations = FinalMappingRules.asMap(
            FinalMappingRules.asMap(spec.get('translations')).get('fr')
        );
        Assert.areEqual(
            'Répondez',
            translations.get('el:el_ready.msg:' + rule.get('id'))
        );
        Assert.isFalse(translations.containsKey('el:el_ready.msg:0'));

        Map<String, Object> followUp = FinalMappingRules.asMap(
            FinalMappingRules.asList(spec.get('pages'))[1]
        );
        List<Object> sections = FinalMappingRules.asList(
            followUp.get('sections')
        );
        Map<String, Object> moved = FinalMappingRules.asMap(sections[1]);
        List<Object> items = FinalMappingRules.asList(moved.get('elements'));
        Map<String, Object> email = FinalMappingRules.asMap(items[0]);
        Assert.areEqual('Email', email.get('label'));
        Assert.areEqual('Email', FinalSubmitService.answerTypeOf(email));
        Assert.areEqual(2, email.get('width'));
        Map<String, Object> image = FinalMappingRules.asMap(items[2]);
        Assert.areEqual(
            '<p><img src="https://example.test/inline.png"></p>',
            FinalMappingRules.asMap(image.get('config')).get('html')
        );
        Map<String, Object> terms = FinalMappingRules.asMap(sections[3]);
        Assert.areEqual(true, terms.get('block'));
        Map<String, Object> consent = FinalMappingRules.asMap(
            FinalMappingRules.asList(terms.get('elements'))[0]
        );
        Map<String, Object> consentRule = FinalMappingRules.asMap(
            FinalMappingRules.asList(consent.get('validation'))[0]
        );
        Assert.areEqual(
            'Please accept to continue.',
            consentRule.get('message')
        );
    }

    @IsTest
    static void refusesDanglingReferencesAndKeepsBothVersionsIntact() {
        Id formId = makeSurvey(EXISTING, true);
        String stamp = FinalStudioController.stampOf(EXISTING);
        Test.startTest();
        FinalAiEditStructure.Response broken = edit(
            formId,
            stamp,
            '[' +
                '{"op":"renamePage","page":"Start","name":"Changed"},' +
                '{"op":"removeQuestion","question":"el_ready"}]'
        );
        FinalAiEditStructure.Response stale = edit(
            formId,
            'old-stamp',
            '[{"op":"removePage","page":"Start"}]'
        );
        FinalAiEditStructure.Response lastPage = edit(
            formId,
            stamp,
            '[{"op":"removePage","page":"Start"}]'
        );
        FinalAiEditStructure.Response badType = edit(
            formId,
            stamp,
            '[{"op":"addQuestion","section":"Questions","type":"lookup"}]'
        );
        Test.stopTest();
        Assert.isFalse(broken.ok);
        Assert.areEqual(2, broken.failedChange);
        Assert.isTrue(broken.message.contains('el_ready'));
        Assert.isFalse(stale.ok);
        Assert.isTrue(stale.message.contains('Describe form'));
        Assert.isFalse(lastPage.ok);
        Assert.isTrue(lastPage.message.contains('at least one page'));
        Assert.isFalse(badType.ok);
        Assert.isTrue(badType.message.contains('lookup'));
        Assert.areEqual(
            EXISTING,
            FinalStudioController.loadStudio(formId).get('specJson')
        );
    }

    @IsTest
    static void preservesDraftIdentityAndPrunesKeysForRemovedQuestions() {
        Id formId = makeSurvey(EXISTING, true);
        Map<String, Object> before = FinalStudioController.loadStudio(formId);
        Test.startTest();
        FinalAiEditStructure.Response result = edit(
            formId,
            (String) before.get('stamp'),
            '[' +
                '{"op":"removeQuestion","question":"el_why"},' +
                '{"op":"removeQuestion","question":"Ready?"},' +
                '{"op":"addSection","page":"Start","title":"Empty"},' +
                '{"op":"removeSection","section":"Empty"},' +
                '{"op":"addContent","type":"divider","page":"Start","label":"Divider"},' +
                '{"op":"removeContent","content":"Divider"},' +
                '{"op":"addPage","name":"Transient"},' +
                '{"op":"removePage","page":"Transient"}]'
        );
        Test.stopTest();
        Assert.isTrue(
            result.ok,
            result.message ?? 'Expected the draft to update.'
        );
        Map<String, Object> after = FinalStudioController.loadStudio(formId);
        Assert.areEqual(
            before.get('draftVersionId'),
            after.get('draftVersionId')
        );
        Assert.isFalse(
            ((String) after.get('specJson')).contains('el:el_ready')
        );
    }

    @IsTest
    static void refusesUnknownFieldsAmbiguousLabelsAndLateBadChanges() {
        Id formId = makeSurvey(EXISTING.replace('"Reason"', '"Ready?"'), true);
        Map<String, Object> before = FinalStudioController.loadStudio(formId);
        String stamp = (String) before.get('stamp');
        Test.startTest();
        FinalAiEditStructure.Response refused = edit(
            formId,
            stamp,
            '[' +
                '{"op":"addPage","name":"Do not save"},' +
                '{"op":"updateQuestion","question":"Ready?","label":"Ambiguous"}]'
        );
        FinalAiEditStructure.Response unknown = edit(
            formId,
            stamp,
            '[{"op":"updateSection","section":"Questions","repeat":true}]'
        );
        FinalAiChangeEngine.EditResult layer = FinalAiChangeEngine.apply(
            formId,
            stamp,
            'rules',
            '[{"op":"removeSection","section":"Questions"}]'
        );
        FinalAiEditStructure.Response cap = edit(
            formId,
            stamp,
            '[' +
                '{"op":"addPage","name":"Exceeded"},'.repeat(50) +
                '{"op":"addPage","name":"Exceeded"}]'
        );
        Test.stopTest();
        Assert.isFalse(refused.ok);
        Assert.areEqual(2, refused.failedChange);
        Assert.isTrue(refused.message.contains('el_ready, el_why'));
        Assert.isFalse(unknown.ok);
        Assert.isTrue(unknown.message.contains('repeat'));
        Assert.isFalse(layer.ok);
        Assert.isFalse(cap.ok);
        Assert.areEqual(
            before.get('specJson'),
            FinalStudioController.loadStudio(formId).get('specJson')
        );
    }

    @IsTest
    static void createsBoundAndUnboundQuestionsUsingStudioTypes() {
        Id formId = (Id) FinalFormCreateController.createForm(
                'Field types',
                'Contact',
                null,
                null,
                null
            )
            .get('formId');
        Map<String, Object> original = FinalStudioController.loadStudio(formId);
        Map<String, Object> formSpec = read(formId);
        Map<String, Object> page = FinalMappingRules.asMap(
            FinalMappingRules.asList(formSpec.get('pages'))[0]
        );
        Map<String, Object> section = FinalMappingRules.asMap(
            FinalMappingRules.asList(page.get('sections'))[0]
        );
        Id survey = makeSurvey(EXISTING, true);

        Test.startTest();
        FinalAiEditStructure.Response formResult = edit(
            formId,
            (String) original.get('stamp'),
            '[' +
                '{"op":"addQuestion","section":"' +
                section.get('id') +
                '","field":"Birthdate","required":true}]'
        );
        FinalAiEditStructure.Response surveyResult = edit(
            survey,
            FinalStudioController.stampOf(EXISTING),
            '[' +
                '{"op":"addQuestion","section":"Questions","type":"multipicklist","label":"Options","choices":[{"label":"Red","value":"red"}]},' +
                '{"op":"addQuestion","section":"Questions","type":"rating","label":"Stars","config":{"max":7}},' +
                '{"op":"addQuestion","section":"Questions","type":"nps","label":"Recommend"},' +
                '{"op":"addQuestion","section":"Questions","type":"scale","label":"Agree","config":{"size":6}}]'
        );
        Test.stopTest();
        Assert.isTrue(
            formResult.ok,
            formResult.message ?? 'Expected the bound field.'
        );
        Assert.isTrue(
            surveyResult.ok,
            surveyResult.message ?? 'Expected the unbound questions.'
        );
        Assert.isTrue(
            ((String) FinalStudioController.loadStudio(formId).get('specJson'))
                .contains('"Birthdate"')
        );
        Map<String, Object> spec = read(survey);
        for (
            Map<String, Object> question : FinalMappingRules.questionsInOrder(
                spec
            )
        ) {
            if (question.get('label') == 'Options') {
                Assert.areEqual(
                    'Options',
                    FinalSubmitService.answerTypeOf(question)
                );
                Assert.isTrue(
                    JSON.serialize(question).contains('Checkbox_Group')
                );
            }
            if (question.get('label') == 'Stars') {
                Assert.areEqual(
                    7,
                    FinalMappingRules.asMap(question.get('analytics'))
                        .get('scaleMax')
                );
            }
        }
    }

    @IsTest
    static void preservesExistingIssuesButRefusesToBreakMappingAndAutofill() {
        String source = EXISTING.replace(
            '"source":"el_ready"',
            '"source":"el_legacy_missing"'
        );
        String json =
            source.left(source.length() - 1) +
            ',"settings":{"prefill":{"autofillRules":[{"id":"af_fixture","source":{"type":"lookup","elementId":"el_why"},' +
            '"mappings":[{"to":"el_ready","from":"Email"}]}]}},"mapping":{"actions":[{"id":"act_example",' +
            '"operation":"findOrCreate","object":"Contact","fields":[{"field":"LastName","source":{"kind":"answer",' +
            '"elementKey":"el_ready"}},{"field":"AccountId","source":{"kind":"recordRef","ref":"answer:el_why"}}],' +
            '"match":{"source":{"kind":"answer","elementKey":"el_why"},"filter":{"rows":[{"value":"$field.el_ready"}]},' +
            '"soql":"Name = {!el_why}"}}]}}';
        Id formId = makeSurvey(json, true);
        String stamp = FinalStudioController.stampOf(json);
        Test.startTest();
        FinalAiEditStructure.Response refused = edit(
            formId,
            stamp,
            '[{"op":"removeQuestion","question":"el_ready"}]'
        );
        FinalAiEditStructure.Response allowed = edit(
            formId,
            stamp,
            '[{"op":"renamePage","page":"Start","name":"Renamed"}]'
        );
        Test.stopTest();

        Assert.isFalse(refused.ok);
        Assert.areEqual(1, refused.failedChange);
        Assert.isTrue(
            refused.message.contains('act_example') ||
            refused.message.contains('af_fixture')
        );
        Assert.isTrue(
            allowed.ok,
            allowed.message ?? 'The existing missing rule source is unrelated.'
        );
        Assert.isTrue(
            ((String) FinalStudioController.loadStudio(formId).get('specJson'))
                .contains('el_legacy_missing')
        );
    }

    @IsTest
    static void validatesMissingMalformedArchivedAndOversizeRequests() {
        Id formId = makeSurvey(EXISTING, true);
        Id archived = makeSurvey(EXISTING, true);
        update as user new Form__c(Id = archived, Status__c = 'Archived');
        String stamp = FinalStudioController.stampOf(EXISTING);
        Test.startTest();
        FinalAiEditStructure.Response missing = edit(formId, null, '[]');
        FinalAiEditStructure.Response malformed = edit(formId, stamp, '[');
        FinalAiEditStructure.Response archivedResult = edit(
            archived,
            stamp,
            '[{"op":"removeQuestion","question":"el_why"}]'
        );
        FinalAiEditStructure.Response tooLarge = edit(
            formId,
            stamp,
            'x'.repeat(FinalSpecStore.MAX + 1)
        );
        FinalAiEditStructure.Response unknown = edit(
            formId,
            stamp,
            '[{"op":"publish"}]'
        );
        FinalAiEditStructure.Response missingOp = edit(formId, stamp, '[{}]');
        Test.stopTest();

        Assert.isFalse(missing.ok);
        Assert.isFalse(malformed.ok);
        Assert.isFalse(archivedResult.ok);
        Assert.isTrue(archivedResult.message.contains('archived'));
        Assert.isFalse(tooLarge.ok);
        Assert.isFalse(unknown.ok);
        Assert.areEqual(1, unknown.failedChange);
        Assert.isFalse(missingOp.ok);
        Assert.areEqual(1, missingOp.failedChange);
        Assert.areEqual(
            EXISTING,
            FinalStudioController.loadStudio(formId).get('specJson')
        );
    }

    @IsTest
    static void refusesMissingAndInvalidStoredSpecs() {
        Form__c missing = new Form__c(
            Name = 'No saved spec',
            Form_Type__c = 'Survey',
            Primary_Context_Object__c = 'Contact'
        );
        insert as user missing;
        String corruptSpec = '[]';
        Id corrupt = makeSurvey(corruptSpec, true);
        String changes = '[{"op":"addPage","name":"A page"}]';

        Test.startTest();
        FinalAiEditStructure.Response unavailable = edit(
            UserInfo.getUserId(),
            'stamp',
            changes
        );
        FinalAiEditStructure.Response noSpec = edit(
            missing.Id,
            'stamp',
            changes
        );
        FinalAiEditStructure.Response invalid = edit(
            corrupt,
            FinalStudioController.stampOf(corruptSpec),
            changes
        );
        Test.stopTest();

        Assert.isFalse(unavailable.ok);
        Assert.isTrue(unavailable.message.contains('unavailable'));
        Assert.isFalse(noSpec.ok);
        Assert.isTrue(noSpec.message.contains('no specification'));
        Assert.isFalse(invalid.ok);
        Assert.isTrue(invalid.message.contains('repair in Studio'));
    }

    private static Id makeSurvey(String json, Boolean draftOnly) {
        Form__c form = new Form__c(
            Name = 'Structure fixture',
            Form_Type__c = 'Survey',
            Primary_Context_Object__c = 'Contact'
        );
        insert as user form;
        if (!draftOnly) {
            form.Status__c = 'Published';
            update as user form;
        }
        Form_Version__c version = new Form_Version__c(
            Form__c = form.Id,
            Version_Number__c = 1,
            Engine_Version__c = 1,
            Status__c = draftOnly ? 'Draft' : 'Published'
        );
        FinalSpecStore.write(version, json);
        insert as user version;
        return form.Id;
    }

    private static Map<String, Object> read(Id formId) {
        return (Map<String, Object>) JSON.deserializeUntyped(
            (String) FinalStudioController.loadStudio(formId).get('specJson')
        );
    }

    private static FinalAiEditStructure.Response edit(
        Id formId,
        String stamp,
        String changes
    ) {
        FinalAiEditStructure.Request request = new FinalAiEditStructure.Request();
        request.formId = formId;
        request.stamp = stamp;
        request.changesJson = changes;
        return FinalAiEditStructure.invoke(
            new List<FinalAiEditStructure.Request>{ request }
        )[0];
    }
}
