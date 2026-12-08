@IsTest
private with sharing class FinalAiCreateFormTest {
    @IsTest
    static void createsVersionOneThroughAllThreeStudioRoutes() {
        FinalAiCreateForm.Request form = request('form', 'AI Intake');
        form.objectApiName = 'Account';
        form.description = 'Private builder note';
        form.layout = 'splitHero:oneAtATime';
        form.theme = 'forestMist';

        FinalAiCreateForm.Request survey = request('survey', 'AI Satisfaction');
        survey.objectApiName = 'Case';
        survey.templateKey = 'csat';

        FinalAiCreateForm.Request freeform = request('freeform', 'AI Contact');
        freeform.templateKey = 'contact';

        Test.startTest();
        List<FinalAiCreateForm.Response> responses = FinalAiCreateForm.invoke(
            new List<FinalAiCreateForm.Request>{ form, survey, freeform }
        );
        Test.stopTest();

        List<Map<String, Object>> outlines = assertDrafts(responses);
        Map<String, Object> formLayout = FinalMappingRules.asMap(
            outlines[0].get('layout')
        );
        Map<String, Object> options = FinalMappingRules.asMap(
            formLayout.get('options')
        );
        Assert.areEqual('splitHero', formLayout.get('type'));
        Assert.areEqual('oneAtATime', options.get('paneFlow'));
        Assert.areEqual(
            'forestMist',
            FinalMappingRules.asMap(outlines[0].get('theme')).get('name')
        );
        Assert.areEqual(
            'Case',
            FinalMappingRules.asMap(outlines[1].get('form')).get('targetObject')
        );
        Assert.areEqual(
            'oneAtATime',
            FinalMappingRules.asMap(outlines[1].get('layout')).get('type')
        );
        Assert.areEqual(
            'scroll',
            FinalMappingRules.asMap(outlines[2].get('layout')).get('type')
        );
        Form__c root = [
            SELECT Description__c
            FROM Form__c
            WHERE Id = :responses[0].formId
            WITH USER_MODE
        ];
        Assert.areEqual('Private builder note', root.Description__c);
        Assert.isFalse(
            responses[0].outlineJson.contains('Private builder note')
        );
        Assert.isNull(
            FinalMappingRules.asMap(outlines[2].get('form')).get('targetObject')
        );
    }

    @IsTest
    static void validatesInputsWithoutCreatingAPartialForm() {
        FinalAiCreateForm.Request hidden = request('survey', 'AI Hidden theme');
        hidden.theme = 'forest';
        FinalAiCreateForm.Request boundFreeform = request(
            'freeform',
            'AI Bound freeform'
        );
        boundFreeform.objectApiName = 'Account';
        FinalAiCreateForm.Request unknownTemplate = request(
            'survey',
            'AI Invalid template'
        );
        unknownTemplate.templateKey = 'missing';
        FinalAiCreateForm.Request longDescription = request(
            'form',
            'AI Long note'
        );
        longDescription.objectApiName = 'Account';
        longDescription.description = 'x'.repeat(1001);
        FinalAiCreateForm.Request blank = request('survey', 'AI Blank');

        Test.startTest();
        List<FinalAiCreateForm.Response> responses = FinalAiCreateForm.invoke(
            new List<FinalAiCreateForm.Request>{
                hidden,
                boundFreeform,
                unknownTemplate,
                longDescription,
                blank
            }
        );
        Test.stopTest();

        for (Integer i = 0; i < 4; i++) {
            Assert.isFalse(responses[i].ok);
            Assert.isNotNull(responses[i].message);
            Assert.isNull(responses[i].formId);
        }
        Assert.isTrue(
            responses[4].ok,
            responses[4].message ?? 'Expected the blank survey to be created.'
        );
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Form__c WHERE Name LIKE 'AI %' WITH USER_MODE]
        );
    }

    @IsTest
    static void staysPrivateUntilStudioPublishesTheSameVersion() {
        User respondent = new User(
            Alias = 'aiview',
            Email = 'ai-create-viewer@example.com',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            LastName = 'AI Create Viewer',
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
            Username = 'ai-create-viewer.' +
                Crypto.getRandomLong() +
                '@example.com'
        );
        insert as user respondent;
        PermissionSet viewerAccess = [
            SELECT Id
            FROM PermissionSet
            WHERE Name = 'Final_Form_Respondent'
            WITH USER_MODE
            LIMIT 1
        ];
        insert as user new PermissionSetAssignment(
            AssigneeId = respondent.Id,
            PermissionSetId = viewerAccess.Id
        );

        Test.startTest();
        Id formId;
        Id draftId;
        String stamp;
        String specJson;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            FinalAiCreateForm.Request survey = request(
                'survey',
                'AI Viewer Gate'
            );
            survey.templateKey = 'csat';
            FinalAiCreateForm.Response created = FinalAiCreateForm.invoke(
                new List<FinalAiCreateForm.Request>{ survey }
            )[0];
            Assert.isTrue(
                created.ok,
                created.message ?? 'Expected the survey draft.'
            );
            formId = created.formId;

            FinalAiEditStructure.Request edit = new FinalAiEditStructure.Request();
            edit.formId = formId;
            edit.stamp = created.stamp;
            edit.changesJson = '[{"op":"updateQuestion","question":"el_csat_why","label":"What should we improve?"}]';
            Id initialVersion = (Id) FinalStudioController.loadStudio(formId)
                .get('draftVersionId');
            FinalAiEditStructure.Response edited = FinalAiEditStructure.invoke(
                new List<FinalAiEditStructure.Request>{ edit }
            )[0];
            Assert.isTrue(
                edited.ok,
                edited.message ?? 'Expected the first edit to succeed.'
            );
            Map<String, Object> studio = FinalStudioController.loadStudio(
                formId
            );
            draftId = (Id) studio.get('draftVersionId');
            Assert.areEqual(
                initialVersion,
                draftId,
                'The first edit updates the original Draft v1.'
            );
            Assert.areEqual(1, studio.get('versionNumber'));
            specJson = (String) studio.get('specJson');
            stamp = edited.stamp;

            // Isolate the guest publication check from the separate Public toggle.
            update as user new Form__c(Id = formId, Is_Public__c = true);
            try {
                FinalGuestController.getGuestSpec(formId);
                Assert.fail(
                    'The guest route must refuse the unpublished survey.'
                );
            } catch (AuraHandledException e) {
                Assert.isNotNull(e.getMessage());
            }
        }
        System.runAs(respondent) {
            try {
                FinalRuntimeController.getSpecEnvelope(null, draftId);
                Assert.fail(
                    'A respondent with the draft version ID must be refused.'
                );
            } catch (AuraHandledException e) {
                Assert.areEqual(
                    'No published specification found for this form.',
                    e.getMessage()
                );
            }
        }
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Map<String, Object> authoringSpec = (Map<String, Object>) JSON.deserializeUntyped(
                specJson
            );
            authoringSpec.put(
                'resolved',
                new Map<String, Object>{
                    'tokens' => new Map<String, String>{
                        '--c-accent' => '#123456'
                    },
                    'engineVersion' => 1
                }
            );
            Id published = FinalSpecController.publishSpecChecked(
                formId,
                JSON.serialize(authoringSpec),
                stamp
            );
            Assert.areEqual(
                draftId,
                published,
                'Studio promotes Draft v1 in place.'
            );
            Assert.isNotNull(
                FinalGuestController.getGuestSpec(formId),
                'The public survey is available after Publish.'
            );
        }
        System.runAs(respondent) {
            Map<String, Object> opened = FinalRuntimeController.getSpecEnvelope(
                null,
                draftId
            );
            Assert.areEqual(draftId, opened.get('versionId'));
            Assert.isTrue(
                ((String) opened.get('spec'))
                    .contains('What should we improve?')
            );
        }
        Test.stopTest();
    }

    private static List<Map<String, Object>> assertDrafts(
        List<FinalAiCreateForm.Response> responses
    ) {
        List<Map<String, Object>> outlines = new List<Map<String, Object>>();
        for (FinalAiCreateForm.Response response : responses) {
            Assert.isTrue(
                response.ok,
                response.message ?? 'Expected a created form.'
            );
            Map<String, Object> studio = FinalStudioController.loadStudio(
                response.formId
            );
            Assert.areEqual(1, studio.get('versionNumber'));
            Assert.isNotNull(studio.get('draftVersionId'));
            Assert.isNull(studio.get('activeVersionId'));
            Assert.areEqual(studio.get('stamp'), response.stamp);
            outlines.add(
                (Map<String, Object>) JSON.deserializeUntyped(
                    response.outlineJson
                )
            );
        }
        return outlines;
    }

    private static FinalAiCreateForm.Request request(String kind, String name) {
        FinalAiCreateForm.Request result = new FinalAiCreateForm.Request();
        result.kind = kind;
        result.name = name;
        return result;
    }
}
