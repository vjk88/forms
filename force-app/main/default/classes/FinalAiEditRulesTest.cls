@IsTest
private with sharing class FinalAiEditRulesTest {
    private static final String FIXTURE =
        '{"specVersion":1,"form":{"type":"freeform"},' +
        '"pages":[{"id":"pg_main","name":"Main","sections":[{"id":"sec_main","title":"Questions","elements":[' +
        '{"id":"el_age","type":"field","label":"Age","config":{"inputType":"number"}},' +
        '{"id":"el_email","type":"field","label":"Email","config":{"inputType":"email"}}]},' +
        '{"id":"sec_repeat","repeat":{"entryLabel":"Person {index}"},"elements":[' +
        '{"id":"el_inside","type":"field","label":"Inside","config":{"inputType":"text"}}]}]}]}';

    @IsTest
    static void writesVisibilityAndValidationAndRemovesThemById() {
        Id formId = makeDraft();
        Test.startTest();
        FinalAiEditRules.Response result = edit(
            formId,
            '[' +
                '{"op":"setVisibility","targetType":"question","target":"Email","visibility":{"action":"show","logic":"custom","customLogic":"NOT (1 AND 2)","rules":[' +
                '{"source":"el_age","operator":"lessThan","value":18},{"source":"el_age","operator":"isBlank"}]}},' +
                '{"op":"addValidation","question":"el_email","validation":{"type":"required","message":"Email is required."}}]'
        );
        Assert.isTrue(result.ok, result.message ?? 'Expected both rules.');
        Map<String, Object> email = FinalMappingRules.questionMap(spec(formId))
            .get('el_email');
        Assert.areEqual(true, email.get('required'));
        Map<String, Object> entry = FinalMappingRules.asMap(
            FinalMappingRules.asList(email.get('validation'))[0]
        );
        String ruleId = (String) entry.get('id');
        Assert.isTrue(Pattern.matches('vr_[a-z0-9]{8}', ruleId));
        FinalAiEditRules.Response cleared = edit(
            formId,
            '[{"op":"clearVisibility","targetType":"question","target":"el_email"},' +
                '{"op":"removeValidation","question":"el_email","ruleId":"' +
                ruleId +
                '"}]'
        );
        Test.stopTest();
        Assert.isTrue(
            cleared.ok,
            cleared.message ?? 'Expected the rules to be removed.'
        );
        email = FinalMappingRules.questionMap(spec(formId)).get('el_email');
        Assert.areEqual(false, email.get('required'));
        Assert.isNull(email.get('visibility'));
        Assert.isTrue(
            FinalMappingRules.asList(email.get('validation')).isEmpty()
        );
    }

    @IsTest
    static void refusesScopeCustomLogicAndInvalidPatternsAtomically() {
        Id formId = makeDraft();
        Test.startTest();
        FinalAiEditRules.Response scope = edit(
            formId,
            '[{"op":"setVisibility","targetType":"page","target":"pg_main","visibility":{"action":"show","logic":"all","rules":[{"source":"el_inside","operator":"equals","value":"yes"}]}}]'
        );
        FinalAiEditRules.Response logic = edit(
            formId,
            '[{"op":"setVisibility","targetType":"page","target":"pg_main","visibility":{"action":"show","logic":"custom","customLogic":"1 AND (2)","rules":[{"source":"el_age","operator":"equals","value":3}]}}]'
        );
        FinalAiEditRules.Response invalid = edit(
            formId,
            '[{"op":"addValidation","question":"el_age","validation":{"type":"range","min":1,"max":100}},' +
            '{"op":"addValidation","question":"el_email","validation":{"type":"pattern","pattern":"["}}]'
        );
        Test.stopTest();
        Assert.isFalse(scope.ok);
        Assert.isTrue(scope.message.toLowerCase().contains('repeat'));
        Assert.isFalse(logic.ok);
        Assert.isTrue(logic.message.contains('2'));
        Assert.isFalse(invalid.ok);
        Assert.areEqual(2, invalid.failedChange);
        Assert.areEqual(
            FIXTURE,
            FinalStudioController.loadStudio(formId).get('specJson')
        );
    }

    @IsTest
    static void reusesAutofillValidatorAndKeepsStableIds() {
        Id formId = makeDraft();
        Test.startTest();
        FinalAiEditRules.Response blocked = edit(
            formId,
            '[{"op":"addAutofillRule","name":"User email","source":{"type":"user"},"mappings":[{"from":"Email","to":"el_email","guestAllowed":true}]}]'
        );
        Assert.isFalse(blocked.ok);
        Assert.areEqual(1, blocked.failedChange);
        FinalAiEditRules.Response added = edit(
            formId,
            '[{"op":"addAutofillRule","name":"User email","source":{"type":"user"},"mappings":[{"from":"Email","to":"el_email","guestAllowed":false}]}]'
        );
        Assert.isTrue(
            added.ok,
            added.message ?? 'Expected a signed-in Autofill rule.'
        );
        List<Object> rules = autofillRules(formId);
        Map<String, Object> first = FinalMappingRules.asMap(rules[0]);
        String ruleId = (String) first.get('id');
        FinalAiEditRules.Response changed = edit(
            formId,
            '[{"op":"updateAutofillRule","ruleId":"' +
                ruleId +
                '","name":"Employee email"}]'
        );
        Test.stopTest();
        Assert.isTrue(
            changed.ok,
            changed.message ?? 'Expected a narrow name update.'
        );
        Map<String, Object> updated = FinalMappingRules.asMap(
            autofillRules(formId)[0]
        );
        Assert.areEqual(ruleId, updated.get('id'));
        Assert.areEqual(first.get('mappings'), updated.get('mappings'));
        Assert.areEqual('Employee email', updated.get('name'));
        Assert.isTrue(
            FinalAutofillValidator.validate(spec(formId), formId).isEmpty()
        );
    }

    @IsTest
    static void compilesPresetsAndDoesNotMakeConditionalRulesUnconditional() {
        Id formId = makeDraft();
        Test.startTest();
        FinalAiEditRules.Response result = edit(
            formId,
            '[{"op":"addValidation","question":"el_email","validation":{"type":"pattern","preset":"email"}},' +
                '{"op":"addValidation","question":"el_email","validation":{"type":"pattern","preset":"length","minLen":3,"maxLen":100}},' +
                '{"op":"addValidation","question":"el_email","validation":{"type":"required","when":{"action":"show","logic":"all","rules":[{"source":"el_age","operator":"greaterThan","value":18}]}}},' +
                '{"op":"addValidation","question":"el_age","validation":{"type":"range","min":0,"max":150}},' +
                '{"op":"addValidation","question":"el_email","validation":{"type":"custom","compareTo":"el_inside"}}]'
        );
        Assert.isFalse(result.ok);
        Assert.areEqual(5, result.failedChange);
        result = edit(
            formId,
            '[{"op":"addValidation","question":"el_email","validation":{"type":"pattern","preset":"email"}},' +
                '{"op":"addValidation","question":"el_email","validation":{"type":"pattern","preset":"length","minLen":3,"maxLen":100}},' +
                '{"op":"addValidation","question":"el_email","validation":{"type":"required","when":{"action":"show","logic":"all","rules":[{"source":"el_age","operator":"greaterThan","value":18}]}}},' +
                '{"op":"addValidation","question":"el_age","validation":{"type":"range","min":0,"max":150}},' +
                '{"op":"setVisibility","targetType":"section","target":"sec_main","visibility":{"action":"hide","logic":"all","rules":[{"source":"user:Title","operator":"equals","value":"Staff"}]}}]'
        );
        Test.stopTest();
        Assert.isTrue(
            result.ok,
            result.message ??
                'Expected validation presets and signed-in User visibility.'
        );
        Map<String, Object> email = FinalMappingRules.questionMap(spec(formId))
            .get('el_email');
        Assert.areEqual(false, email.get('required'));
        List<Object> rules = FinalMappingRules.asList(email.get('validation'));
        Assert.isTrue(
            ((String) FinalMappingRules.asMap(rules[0]).get('pattern'))
                .contains('@')
        );
        Assert.isTrue(
            ((String) FinalMappingRules.asMap(rules[1]).get('pattern'))
                .contains('{3,100}')
        );
    }

    @IsTest
    static void patchesAndRemovesLinkAutofill() {
        Id formId = makeDraft();
        Test.startTest();
        FinalAiEditRules.Response added = edit(
            formId,
            '[{"op":"addAutofillRule","source":{"type":"link","objectApiName":"Contact"},"policy":"alwaysReplace","mappings":[{"from":"Email","to":"el_email"}]}]'
        );
        Assert.isTrue(
            added.ok,
            added.message ?? 'Expected a Freeform link recipe.'
        );
        Map<String, Object> rule = FinalMappingRules.asMap(
            autofillRules(formId)[0]
        );
        Map<String, Object> mapping = FinalMappingRules.asMap(
            FinalMappingRules.asList(rule.get('mappings'))[0]
        );
        String id = (String) rule.get('id');
        String mappingId = (String) mapping.get('id');
        FinalAiEditRules.Response patched = edit(
            formId,
            '[{"op":"updateAutofillRule","ruleId":"' +
                id +
                '","enabled":false,"mappings":[{"id":"' +
                mappingId +
                '","guestAllowed":true}]}]'
        );
        Assert.isTrue(
            patched.ok,
            patched.message ?? 'Expected a patch by mapping ID.'
        );
        Map<String, Object> saved = FinalMappingRules.asMap(
            autofillRules(formId)[0]
        );
        Map<String, Object> savedMapping = FinalMappingRules.asMap(
            FinalMappingRules.asList(saved.get('mappings'))[0]
        );
        Assert.areEqual(false, saved.get('enabled'));
        Assert.areEqual('alwaysReplace', saved.get('policy'));
        Assert.areEqual(mappingId, savedMapping.get('id'));
        Assert.areEqual('Email', savedMapping.get('from'));
        Assert.areEqual(true, savedMapping.get('guestAllowed'));
        FinalAiEditRules.Response removed = edit(
            formId,
            '[{"op":"removeAutofillRule","ruleId":"' + id + '"}]'
        );
        Test.stopTest();
        Assert.isTrue(
            removed.ok,
            removed.message ?? 'Expected the rule to be removed.'
        );
        Assert.isTrue(autofillRules(formId).isEmpty());
    }

    private static Id makeDraft() {
        Id id = (Id) FinalFormCreateController.createFreeformFromTemplate(
                'blank',
                'Rule fixture',
                null,
                null,
                null
            )
            .get('formId');
        FinalStudioController.saveDraft(id, FIXTURE);
        return id;
    }

    private static FinalAiEditRules.Response edit(Id id, String changes) {
        FinalAiEditRules.Request request = new FinalAiEditRules.Request();
        request.formId = id;
        request.stamp = (String) FinalStudioController.loadStudio(id)
            .get('stamp');
        request.changesJson = changes;
        return FinalAiEditRules.invoke(
            new List<FinalAiEditRules.Request>{ request }
        )[0];
    }

    private static Map<String, Object> spec(Id id) {
        return FinalMappingRules.asMap(
            JSON.deserializeUntyped(
                (String) FinalStudioController.loadStudio(id).get('specJson')
            )
        );
    }

    private static List<Object> autofillRules(Id id) {
        Map<String, Object> settings = FinalMappingRules.asMap(
            spec(id).get('settings')
        );
        Map<String, Object> prefill = FinalMappingRules.asMap(
            settings.get('prefill')
        );
        return FinalMappingRules.asList(prefill.get('autofillRules'));
    }
}
