@IsTest
private with sharing class FinalAiFindFormsTest {
    @IsTest
    static void findsLiteralNamesByKindBeforeApplyingTheLimit() {
        List<Form__c> forms = new List<Form__c>{
            new Form__c(
                Name = 'Intake 25%_ QA',
                Form_Type__c = 'Survey',
                Primary_Context_Object__c = 'Contact'
            ),
            new Form__c(
                Name = 'Intake 25AB QA',
                Form_Type__c = 'Survey',
                Primary_Context_Object__c = 'Contact'
            ),
            new Form__c(Name = 'Intake 25%_ QA', Form_Type__c = 'Freeform')
        };
        insert as user forms;
        FinalStudioController.saveDraft(forms[0].Id, '{"specVersion":1}');

        FinalAiFindForms.Request literal = new FinalAiFindForms.Request();
        literal.searchText = 'intake 25%_';
        literal.kind = 'survey';
        literal.resultLimit = 1;
        FinalAiFindForms.Request freeform = new FinalAiFindForms.Request();
        freeform.kind = 'freeform';

        Test.startTest();
        List<FinalAiFindForms.Response> response = FinalAiFindForms.invoke(
            new List<FinalAiFindForms.Request>{ literal, freeform }
        );
        Test.stopTest();

        List<Object> found = (List<Object>) JSON.deserializeUntyped(
            response[0].formsJson
        );
        Assert.areEqual(1, found.size());
        Map<String, Object> first = (Map<String, Object>) found[0];
        Assert.areEqual(String.valueOf(forms[0].Id), first.get('id'));
        Assert.isTrue((Boolean) first.get('hasDraft'));
        String link = (String) first.get('studioUrl');
        Assert.isTrue(
            link.toLowerCase().contains('/apex/finalstudio?c__formid='),
            link
        );
        List<Object> others = (List<Object>) JSON.deserializeUntyped(
            response[1].formsJson
        );
        Assert.areEqual(1, others.size());
        Assert.areEqual(
            String.valueOf(forms[2].Id),
            ((Map<String, Object>) others[0]).get('id')
        );
    }

    @IsTest
    static void preservesArchivedStatusAndIgnoresDraftsBelowLive() {
        Form__c form = new Form__c(
            Name = 'Archived catalog fixture',
            Form_Type__c = 'Survey',
            Primary_Context_Object__c = 'Contact',
            Status__c = 'Archived'
        );
        insert as user form;
        insert as user new List<Form_Version__c>{
            new Form_Version__c(
                Form__c = form.Id,
                Version_Number__c = 1,
                Status__c = 'Draft'
            ),
            new Form_Version__c(
                Form__c = form.Id,
                Version_Number__c = 2,
                Status__c = 'Published'
            )
        };
        FinalAiFindForms.Request request = new FinalAiFindForms.Request();
        request.searchText = 'Archived catalog fixture';

        Test.startTest();
        FinalAiFindForms.Response response = FinalAiFindForms.invoke(
            new List<FinalAiFindForms.Request>{ request }
        )[0];
        Test.stopTest();

        List<Object> found = (List<Object>) JSON.deserializeUntyped(
            response.formsJson
        );
        Map<String, Object> row = (Map<String, Object>) found[0];
        Assert.areEqual('Archived', row.get('status'));
        Assert.isFalse((Boolean) row.get('hasDraft'));
    }
}
