@IsTest
private with sharing class FinalAiDescribeFormTest {
    private static final String LIVE_SPEC = '{"specVersion":1,"form":{"type":"survey"},"pages":[]}';

    @IsTest
    static void readsTheWholeSavedDraftAndReturnsTheStudioStamp() {
        Id formId = makeForm('Published');
        String prefix = LIVE_SPEC.left(LIVE_SPEC.length() - 1) + ',"extra":"';
        String draft =
            prefix +
            'x'.repeat(FinalSpecStore.PART - prefix.length() - 1) +
            '😀' +
            'y'.repeat(FinalSpecStore.PART) +
            '"}';
        Id draftId = FinalStudioController.saveDraft(formId, draft);

        Test.startTest();
        FinalAiDescribeForm.Response response = call(formId, null, null);
        Test.stopTest();

        Assert.isTrue(
            response.ok,
            response.message ?? 'Expected a successful describe.'
        );
        Assert.areEqual(draftId, response.versionId);
        Assert.areEqual(draft, response.detailJson);
        Form_Version__c row = [
            SELECT Spec_JSON_2__c, Spec_JSON_3__c
            FROM Form_Version__c
            WHERE Id = :draftId
            WITH USER_MODE
        ];
        Assert.isTrue(row.Spec_JSON_2__c.startsWith('😀'));
        Assert.isNotNull(row.Spec_JSON_3__c);
        Assert.isFalse(call(formId, 'live', null).ok);
        Assert.areEqual(
            FinalStudioController.loadStudio(formId).get('stamp'),
            response.stamp
        );
        Assert.isNull(
            response.objectApiName,
            'An unconnected Survey has no target object.'
        );
    }

    @IsTest
    static void fallsBackToLiveAndRefusesArchivedRoots() {
        Id liveId = makeForm('Published');
        Id archivedId = makeForm('Archived');

        Test.startTest();
        FinalAiDescribeForm.Response live = call(liveId, 'draft', null);
        FinalAiDescribeForm.Response archived = call(archivedId, null, null);
        Test.stopTest();

        Assert.isTrue(
            live.ok,
            live.message ?? 'Expected a successful describe.'
        );
        Assert.areEqual(LIVE_SPEC, live.detailJson);
        Assert.isFalse(archived.ok);
        Assert.isNull(archived.detailJson);
    }

    @IsTest
    static void returnsAnOutlineWithLabelledRules() {
        Id formId = makeForm('Published');
        FinalStudioController.saveDraft(
            formId,
            '{"specVersion":1,"form":{"type":"survey"},"pages":[{"id":"pg_example","name":"Intake","sections":[{"id":"sec_example","title":"Questions","elements":[{"id":"el_ready","type":"field","label":"Ready?"},{"id":"el_notes","type":"field","label":"Notes","visibility":{"action":"show","logic":"all","rules":[{"source":"el_ready","operator":"equals","value":"Yes"}]}}]}]}]}'
        );

        Test.startTest();
        FinalAiDescribeForm.Response result = call(formId, null, 'outline');
        Test.stopTest();

        Assert.isTrue(
            result.ok,
            result.message ?? 'Expected a successful describe.'
        );
        Assert.isTrue(result.detailJson.contains('el_notes'));
        Assert.isTrue(result.detailJson.contains('Ready? equals Yes'));
    }

    private static Id makeForm(String status) {
        Form__c form = new Form__c(
            Name = 'Describe fixture',
            Form_Type__c = 'Survey',
            Primary_Context_Object__c = 'Contact',
            Status__c = status
        );
        insert as user form;
        Form_Version__c version = new Form_Version__c(
            Form__c = form.Id,
            Version_Number__c = 1,
            Status__c = 'Published'
        );
        FinalSpecStore.write(version, LIVE_SPEC);
        insert as user version;
        return form.Id;
    }

    private static FinalAiDescribeForm.Response call(
        Id formId,
        String which,
        String detail
    ) {
        FinalAiDescribeForm.Request request = new FinalAiDescribeForm.Request();
        request.formId = formId;
        request.which = which;
        request.detail = detail;
        return FinalAiDescribeForm.invoke(
            new List<FinalAiDescribeForm.Request>{ request }
        )[0];
    }
}
