@IsTest
private with sharing class FinalAiEditMappingTest {
    private static final String FREEFORM =
        '{"specVersion":1,"form":{"type":"freeform"},' +
        '"pages":[{"id":"pg_main","name":"Main","sections":[{"id":"sec_main","title":"Questions",' +
        '"elements":[{"id":"el_last","type":"field","label":"Last name","config":{"inputType":"text"}},' +
        '{"id":"el_email","type":"field","label":"Email","config":{"inputType":"email"}}]}]}]}';

    @IsTest
    static void keepsReferencesOrderedAndRefusesDanglingChanges() {
        Id formId = draft(FREEFORM, 'freeform');
        Test.startTest();
        FinalAiEditMapping.Response first = edit(
            formId,
            '[' +
                '{"op":"addMappingStep","object":"Contact","operation":"create","fields":[' +
                '{"field":"LastName","source":{"kind":"answer","elementKey":"el_last"}}]}]'
        );
        Assert.isTrue(
            first.ok,
            first.message ?? 'Expected the first create step.'
        );
        String head = (String) steps(formId)[0].get('id');
        FinalAiEditMapping.Response next = edit(
            formId,
            '[' +
                '{"op":"addMappingStep","object":"Contact","operation":"create","fields":[' +
                '{"field":"LastName","source":{"kind":"literal","value":"Second contact"}},' +
                '{"field":"ReportsToId","source":{"kind":"recordRef","ref":"action:' +
                head +
                '"}}]}]'
        );
        Assert.isTrue(
            next.ok,
            next.message ?? 'Expected the dependent Contact step.'
        );
        String later = (String) steps(formId)[1].get('id');

        FinalAiEditMapping.Response outOfOrder = edit(
            formId,
            '[{"op":"moveMappingStep","stepId":"' +
                later +
                '","before":"' +
                head +
                '"}]'
        );
        FinalAiEditMapping.Response dangling = edit(
            formId,
            '[{"op":"removeMappingStep","stepId":"' + head + '"}]'
        );
        Assert.isFalse(outOfOrder.ok);
        Assert.areEqual(1, outOfOrder.failedChange);
        Assert.isFalse(dangling.ok);
        Assert.areEqual(1, dangling.failedChange);
        Assert.areEqual(head, steps(formId)[0].get('id'));

        FinalAiEditMapping.Response cleanup = edit(
            formId,
            '[' +
                '{"op":"removeMappingStep","stepId":"' +
                later +
                '"},' +
                '{"op":"removeMappingStep","stepId":"' +
                head +
                '"}]'
        );
        Test.stopTest();
        Assert.isTrue(
            cleanup.ok,
            cleanup.message ?? 'Expected the valid final batch.'
        );
        Assert.isTrue(steps(formId).isEmpty());
    }

    @IsTest
    static void refusesUpdateOnlyAndWritesToTheMatchingField() {
        Id formId = draft(FREEFORM, 'freeform');
        Test.startTest();
        FinalAiEditMapping.Response updateOnly = edit(
            formId,
            '[{"op":"addMappingStep","object":"Contact","operation":"update","fields":[]}]'
        );
        FinalAiEditMapping.Response matchField = edit(
            formId,
            '[' +
                '{"op":"addMappingStep","object":"Contact","operation":"findOrCreate","match":{"onMatch":"update","filter":{"logic":"all","rows":[{"fieldPath":"Email","operator":"eq","value":"$field.el_email"}]}},' +
                '"fields":[{"field":"LastName","source":{"kind":"answer","elementKey":"el_last"}},' +
                '{"field":"Email","source":{"kind":"answer","elementKey":"el_email"},"writeOnMatch":true}]}]'
        );
        Test.stopTest();
        Assert.isFalse(updateOnly.ok);
        Assert.isTrue(updateOnly.message.contains('update'));
        Assert.isFalse(matchField.ok);
        Assert.isTrue(matchField.message.contains('Email'));
        Assert.areEqual(
            FREEFORM,
            FinalStudioController.loadStudio(formId).get('specJson')
        );
    }

    @IsTest
    static void editedLegacyMatchFoldsButAnUntouchedMatchDoesNot() {
        String old =
            FREEFORM.left(FREEFORM.length() - 1) +
            ',"mapping":{"actions":[{"id":"act_legacy","object":"Contact","operation":"findOrCreate","match":{"field":"Email","source":{"kind":"answer","elementKey":"el_email"},"onMatch":"reuse"},' +
            '"fields":[{"field":"LastName","source":{"kind":"answer","elementKey":"el_last"}}]}]}}';
        Id formId = draft(old, 'freeform');
        Test.startTest();
        FinalAiEditMapping.Response moved = edit(
            formId,
            '[{"op":"moveMappingStep","stepId":"act_legacy"}]'
        );
        Assert.isTrue(
            moved.ok,
            moved.message ?? 'Expected an unchanged match after the move.'
        );
        Assert.areEqual(
            'Email',
            FinalMappingRules.asMap(steps(formId)[0].get('match')).get('field')
        );
        FinalAiEditMapping.Response changed = edit(
            formId,
            '[{"op":"updateMappingStep","stepId":"act_legacy","match":{"onMatch":"reuse"}}]'
        );
        Test.stopTest();
        Assert.isTrue(
            changed.ok,
            changed.message ?? 'Expected the edited legacy rule to fold.'
        );
        Map<String, Object> match = FinalMappingRules.asMap(
            steps(formId)[0].get('match')
        );
        Assert.isFalse(match.containsKey('field'));
        Map<String, Object> filter = FinalMappingRules.asMap(
            match.get('filter')
        );
        Map<String, Object> row = FinalMappingRules.asMap(
            FinalMappingRules.asList(filter.get('rows'))[0]
        );
        Assert.areEqual('Email', row.get('fieldPath'));
        Assert.areEqual('$field.el_email', row.get('value'));
    }

    @IsTest
    static void keepsFormsOutOfMappingSteps() {
        Id id = (Id) FinalFormCreateController.createForm(
                'Classic mapped fixture',
                'Contact',
                null,
                null,
                null
            )
            .get('formId');
        Test.startTest();
        FinalAiEditMapping.Response refused = edit(
            id,
            '[{"op":"addMappingStep","object":"Contact","operation":"create","fields":[]}]'
        );
        Test.stopTest();
        Assert.isFalse(refused.ok);
        Assert.isTrue(refused.message.contains('Survey'));
    }

    private static Id draft(String spec, String kind) {
        Id id = (Id) FinalFormCreateController.createFreeformFromTemplate(
                'blank',
                'Mapping ' + kind,
                null,
                null,
                null
            )
            .get('formId');
        FinalStudioController.saveDraft(id, spec);
        return id;
    }

    private static List<Map<String, Object>> steps(Id id) {
        Map<String, Object> loaded = FinalStudioController.loadStudio(id);
        return FinalMappingRules.actionsOf(
            FinalMappingRules.asMap(
                JSON.deserializeUntyped((String) loaded.get('specJson'))
            )
        );
    }

    private static FinalAiEditMapping.Response edit(Id id, String changes) {
        FinalAiEditMapping.Request request = new FinalAiEditMapping.Request();
        request.formId = id;
        request.stamp = (String) FinalStudioController.loadStudio(id)
            .get('stamp');
        request.changesJson = changes;
        return FinalAiEditMapping.invoke(
            new List<FinalAiEditMapping.Request>{ request }
        )[0];
    }
}
