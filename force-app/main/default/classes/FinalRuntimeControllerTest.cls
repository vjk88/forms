@IsTest
private with sharing class FinalRuntimeControllerTest {
    private static final String SPEC = '{"specVersion":1,"form":{"type":"survey"},"pages":[]}';
    private static final String NOT_PUBLISHED = 'No published specification found for this form.';

    @IsTest
    static void respondentCannotOpenDraftByVersionId() {
        User respondent = respondentUser();
        Id versionId;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Map<String, Object> created = FinalFormCreateController.createSurveyFromTemplate(
                'blank',
                'Unpublished viewer fixture',
                null,
                null,
                null,
                null
            );
            versionId = (Id) created.get('versionId');
            Assert.isNotNull(
                FinalSpecController.getSpec(null, versionId),
                'The Studio reader must still load its saved draft.'
            );
        }

        Test.startTest();
        System.runAs(respondent) {
            assertViewerRefuses(versionId);
        }
        Test.stopTest();
    }

    @IsTest
    static void respondentCannotOpenArchivedVersionById() {
        User respondent = respondentUser();
        Id versionId;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            versionId = makeVersion('Archived').Id;
        }

        Test.startTest();
        System.runAs(respondent) {
            assertViewerRefuses(versionId);
        }
        Test.stopTest();
    }

    @IsTest
    static void respondentCanOpenPublishedVersionById() {
        User respondent = respondentUser();
        Form_Version__c version;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            version = makeVersion('Published');
        }

        Test.startTest();
        System.runAs(respondent) {
            Map<String, Object> result = FinalRuntimeController.getSpecEnvelope(
                null,
                version.Id
            );
            Assert.areEqual(version.Id, result.get('versionId'));
            Assert.areEqual(version.Form__c, result.get('formId'));
            Assert.areEqual(SPEC, result.get('spec'));
        }
        Test.stopTest();
    }

    private static void assertViewerRefuses(Id versionId) {
        try {
            FinalRuntimeController.getSpecEnvelope(null, versionId);
            Assert.fail(
                'A respondent must not receive an unpublished specification.'
            );
        } catch (AuraHandledException e) {
            Assert.areEqual(
                NOT_PUBLISHED,
                e.getMessage(),
                'Use the ordinary missing published-spec response.'
            );
        }
    }

    private static Form_Version__c makeVersion(String status) {
        Form__c form = new Form__c(
            Name = 'Pinned viewer fixture',
            Form_Type__c = 'Survey',
            Primary_Context_Object__c = 'Contact'
        );
        insert as user form;
        Form_Version__c version = new Form_Version__c(
            Form__c = form.Id,
            Version_Number__c = 1,
            Engine_Version__c = 1,
            Status__c = status
        );
        FinalSpecStore.write(version, SPEC);
        insert as user version;
        return version;
    }

    private static User respondentUser() {
        User respondent = new User(
            Alias = 'rtview',
            Email = 'runtime-viewer@example.com',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            LastName = 'Runtime Viewer',
            LocaleSidKey = 'en_US',
            ProfileId = [
                SELECT Id
                FROM Profile
                WHERE Name = 'Minimum Access - Salesforce'
                WITH USER_MODE
                LIMIT 1
            ]
            .Id,
            TimeZoneSidKey = 'America/Los_Angeles',
            Username = 'runtime-viewer.' +
                Crypto.getRandomLong() +
                '@example.com'
        );
        insert as user respondent;
        PermissionSet respondentSet = [
            SELECT Id
            FROM PermissionSet
            WHERE Name = 'Final_Form_Respondent'
            WITH USER_MODE
            LIMIT 1
        ];
        insert as user new PermissionSetAssignment(
            AssigneeId = respondent.Id,
            PermissionSetId = respondentSet.Id
        );
        return respondent;
    }
}
