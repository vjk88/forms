@IsTest
private class FinalSpecControllerTest {
    private static final String SPEC_OLD = '{"specVersion":1,"marker":"old"}';
    private static final String SPEC_ACTIVE = '{"specVersion":1,"marker":"active"}';

    @TestSetup
    static void setup() {
        Form__c form = new Form__c(
            Name = 'Spec Test Form',
            Primary_Context_Object__c = 'Contact'
        );
        insert form;
        insert new List<Form_Version__c>{
            new Form_Version__c(
                Name = 'v1',
                Form__c = form.Id,
                Version_Number__c = 1,
                Status__c = 'Archived',
                Spec_JSON__c = SPEC_OLD,
                Engine_Version__c = 1
            ),
            new Form_Version__c(
                Name = 'v2',
                Form__c = form.Id,
                Version_Number__c = 2,
                Status__c = 'Published',
                Spec_JSON__c = SPEC_ACTIVE,
                Engine_Version__c = 1
            )
        };
    }

    private static User makeViewerUser() {
        Profile p = [
            SELECT Id
            FROM Profile
            WHERE Name IN ('Standard User', 'Standard Platform User')
            ORDER BY Name
            LIMIT 1
        ];
        User u = new User(
            Alias = 'fspec',
            Email = 'finalspec@example.com',
            EmailEncodingKey = 'UTF-8',
            LastName = 'SpecViewer',
            LanguageLocaleKey = 'en_US',
            LocaleSidKey = 'en_US',
            ProfileId = p.Id,
            TimeZoneSidKey = 'America/Los_Angeles',
            UserName = 'finalspec.' +
                System.currentTimeMillis() +
                '@example.com'
        );
        insert u;
        PermissionSet ps = [
            SELECT Id
            FROM PermissionSet
            WHERE Name = 'Form_Builder_Admin'
            LIMIT 1
        ];
        insert new PermissionSetAssignment(
            AssigneeId = u.Id,
            PermissionSetId = ps.Id
        );
        return u;
    }

    private static User minimumAccessUser(Id profileId, String roleName) {
        return new User(
            Alias = roleName,
            Email = roleName + '@example.com',
            EmailEncodingKey = 'UTF-8',
            LastName = roleName,
            LanguageLocaleKey = 'en_US',
            LocaleSidKey = 'en_US',
            ProfileId = profileId,
            TimeZoneSidKey = 'America/Los_Angeles',
            Username = roleName + '.' + Crypto.getRandomLong() + '@example.com'
        );
    }

    @IsTest
    static void delegatedBuilderPublishesAndRespondentSubmitsCsat() {
        Id profileId = [
            SELECT Id
            FROM Profile
            WHERE Name = 'Minimum Access - Salesforce'
            LIMIT 1
        ]
        .Id;
        User builder = minimumAccessUser(profileId, 'builder');
        User respondent = minimumAccessUser(profileId, 'respond');
        Map<String, Id> sets = new Map<String, Id>();
        for (PermissionSet entry : [
            SELECT Id, Name
            FROM PermissionSet
            WHERE Name IN ('Form_Builder_Admin', 'Final_Form_Respondent')
        ]) {
            sets.put(entry.Name, entry.Id);
        }
        Id builderSet = sets.get('Form_Builder_Admin');
        Id respondentSet = sets.get('Final_Form_Respondent');
        insert new List<User>{ builder, respondent };
        insert new List<PermissionSetAssignment>{
            new PermissionSetAssignment(
                AssigneeId = builder.Id,
                PermissionSetId = builderSet
            ),
            new PermissionSetAssignment(
                AssigneeId = respondent.Id,
                PermissionSetId = respondentSet
            )
        };
        assertRoleClassAccess(builderSet, respondentSet);

        Id formId;
        Id publishedVersionId;
        FinalSubmitController.SubmitResult submitted;
        Test.startTest();
        System.runAs(builder) {
            Map<String, Object> draft = FinalFormCreateController.createSurveyFromTemplate(
                'csat',
                null,
                null,
                null,
                null,
                null
            );
            formId = (Id) draft.get('formId');
            String jsonSpec = FinalSpecController.getSpec(
                formId,
                (Id) draft.get('versionId')
            );
            Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
                jsonSpec
            );
            Map<String, Object> resolved = (Map<String, Object>) JSON.deserializeUntyped(
                resolvedSpec('role test')
            );
            spec.put('resolved', resolved.get('resolved'));
            publishedVersionId = FinalSpecController.publishSpec(
                formId,
                JSON.serialize(spec)
            );
        }
        System.runAs(respondent) {
            Assert.areEqual(
                FinalGuestController.runtimeLabels('fr'),
                FinalRuntimeController.runtimeLabels('fr'),
                'Signed-in respondents receive the same translated runtime labels'
            );
            Map<String, Object> opened = FinalRuntimeController.getSpecEnvelope(
                formId,
                null
            );
            Assert.areEqual(
                publishedVersionId,
                opened.get('versionId'),
                'Respondent receives the published survey'
            );
            submitted = FinalSubmitController.submitForm(
                formId,
                (Id) opened.get('versionId'),
                '{"answers":{"el_csat_score":5,"el_csat_why":"Fast support"}}'
            );
        }
        Test.stopTest();

        Assert.isNotNull(
            submitted.recordId,
            'Respondent receives a saved response ID'
        );
        Form_Response__c saved = [
            SELECT Form_Version__c, Submitted_By__c
            FROM Form_Response__c
            WHERE Id = :submitted.recordId
        ];
        Assert.areEqual(
            publishedVersionId,
            saved.Form_Version__c,
            'Response belongs to the version served'
        );
        Assert.areEqual(
            respondent.Id,
            saved.Submitted_By__c,
            'Response belongs to the signed-in respondent'
        );
        Map<String, Form_Response_Answer__c> answers = new Map<String, Form_Response_Answer__c>();
        for (Form_Response_Answer__c answer : [
            SELECT Element_Key__c, Numeric_Value__c, Text_Value__c
            FROM Form_Response_Answer__c
            WHERE Form_Response__c = :saved.Id
        ]) {
            answers.put(answer.Element_Key__c, answer);
        }
        Assert.areEqual(2, answers.size(), 'Both CSAT answers were saved');
        Assert.areEqual(
            5,
            answers.get('el_csat_score').Numeric_Value__c,
            'Score was saved'
        );
        Assert.areEqual(
            'Fast support',
            answers.get('el_csat_why').Text_Value__c,
            'Comment was saved'
        );
    }

    /** Direct Apex calls bypass Lightning's Apex class access checks. */
    private static void assertRoleClassAccess(Id builderSet, Id respondentSet) {
        Set<String> authoring = new Set<String>{
            'FinalFormCreateController',
            'FinalSpecController'
        };
        Set<String> runtime = new Set<String>{
            'FinalRuntimeController',
            'FinalSubmitController'
        };
        Set<String> controllerNames = new Set<String>();
        controllerNames.addAll(authoring);
        controllerNames.addAll(runtime);
        Map<Id, ApexClass> controllers = new Map<Id, ApexClass>(
            [SELECT Id, Name FROM ApexClass WHERE Name IN :controllerNames]
        );
        Set<Id> controllerIds = controllers.keySet();
        Set<Id> roleSets = new Set<Id>{ builderSet, respondentSet };
        Set<String> builderAccess = new Set<String>();
        Set<String> respondentAccess = new Set<String>();
        for (SetupEntityAccess grant : [
            SELECT ParentId, SetupEntityId
            FROM SetupEntityAccess
            WHERE ParentId IN :roleSets AND SetupEntityId IN :controllerIds
        ]) {
            String name = controllers.get(grant.SetupEntityId).Name;
            if (grant.ParentId == builderSet) {
                builderAccess.add(name);
            } else {
                respondentAccess.add(name);
            }
        }
        Assert.areEqual(
            controllerNames,
            builderAccess,
            'Builder can author and run forms'
        );
        Assert.areEqual(
            runtime,
            respondentAccess,
            'Respondent has runtime Apex access only'
        );
    }

    @IsTest
    static void returnsActiveVersionByFormId() {
        Form__c form = [SELECT Id FROM Form__c LIMIT 1];
        String spec;
        System.runAs(makeViewerUser()) {
            Test.startTest();
            spec = FinalSpecController.getSpec(form.Id, null);
            Test.stopTest();
        }
        Assert.isTrue(
            spec.contains('"marker":"active"'),
            'Expected the active version spec, got: ' + spec
        );
    }

    @IsTest
    static void envelopeNamesTheVersionItServed() {
        Form__c form = [SELECT Id FROM Form__c LIMIT 1];
        Form_Version__c active = [
            SELECT Id
            FROM Form_Version__c
            WHERE Form__c = :form.Id AND Status__c = 'Published'
            LIMIT 1
        ];
        Map<String, Object> out;
        System.runAs(makeViewerUser()) {
            Test.startTest();
            out = FinalSpecController.getSpecEnvelope(form.Id, null);
            Test.stopTest();
        }
        Assert.areEqual(active.Id, out.get('versionId'));
        Assert.isTrue(((String) out.get('spec')).contains('"marker":"active"'));
    }

    @IsTest
    static void envelopeNeedsAnId() {
        try {
            FinalSpecController.getSpecEnvelope(null, null);
            Assert.fail('expected a refusal');
        } catch (AuraHandledException e) {
            Assert.isNotNull(e.getMessage());
        }
    }

    @IsTest
    static void returnsSpecificVersionById() {
        Form_Version__c v1 = [
            SELECT Id
            FROM Form_Version__c
            WHERE Version_Number__c = 1
            LIMIT 1
        ];
        String spec;
        System.runAs(makeViewerUser()) {
            Test.startTest();
            spec = FinalSpecController.getSpec(null, v1.Id);
            Test.stopTest();
        }
        Assert.isTrue(
            spec.contains('"marker":"old"'),
            'Expected version 1 spec, got: ' + spec
        );
    }

    @IsTest
    static void throwsWhenNoIdsGiven() {
        try {
            FinalSpecController.getSpec(null, null);
            Assert.fail('Expected AuraHandledException');
        } catch (AuraHandledException e) {
            Assert.isNotNull(e.getMessage());
        }
    }

    @IsTest
    static void throwsWhenNoActiveVersion() {
        Form__c bare = new Form__c(
            Name = 'No Versions',
            Primary_Context_Object__c = 'Contact'
        );
        insert bare;
        try {
            FinalSpecController.getSpec(bare.Id, null);
            Assert.fail('Expected AuraHandledException');
        } catch (AuraHandledException e) {
            Assert.isNotNull(e.getMessage());
        }
    }

    private static String resolvedSpec(String marker) {
        return '{"specVersion":1,"marker":"' +
            marker +
            '",' +
            '"resolved":{"tokens":{"--c-accent":"#123456"},"engineVersion":1,' +
            '"resolvedAt":"2026-07-06T00:00:00Z"}}';
    }

    @IsTest
    static void publishRefusesAConsentWithoutALabelButTheDraftSaves() {
        Form__c form = [SELECT Id FROM Form__c LIMIT 1];
        String spec =
            '{"specVersion":1,"form":{"type":"form","targetObject":"Contact"},' +
            '"pages":[{"id":"pg_1","sections":[{"id":"sec_1","elements":[' +
            '{"id":"el_ok","type":"field","label":"Last name",' +
            '"binding":{"object":"Contact","field":"LastName"},"config":{"inputType":"text"}},' +
            '{"id":"el_terms","type":"consent","label":" ","config":{"html":"<p>Terms</p>"}}' +
            ']}]}],' +
            '"resolved":{"tokens":{"--c-accent":"#123456"},"engineVersion":1}}';

        String message;
        try {
            FinalSpecController.publishSpec(form.Id, spec);
        } catch (AuraHandledException e) {
            message = e.getMessage();
        }
        Assert.areEqual(
            'Enter a checkbox label for this consent question.',
            message,
            'publish is refused even without the dialog'
        );
        Assert.isNotNull(
            FinalStudioController.saveDraft(form.Id, spec),
            'the unfinished draft still saves'
        );
        Assert.isNotNull(
            FinalSpecController.publishSpec(
                form.Id,
                spec.replace('"label":" "', '"label":"I agree"')
            ),
            'with a label it publishes'
        );
    }

    @IsTest
    static void publishRefusesAnArchivedForm() {
        // review 7-5: Publish used to flip Archived back to Published
        Form__c form = [SELECT Id FROM Form__c LIMIT 1];
        form.Status__c = 'Archived';
        update form;

        String message;
        try {
            FinalSpecController.publishSpec(form.Id, resolvedSpec('nope'));
        } catch (AuraHandledException e) {
            message = e.getMessage();
        }
        Assert.areEqual(
            FinalStudioController.ARCHIVED_REFUSAL,
            message,
            'publish is refused with the archived message'
        );
        Assert.areEqual(
            'Archived',
            [SELECT Status__c FROM Form__c WHERE Id = :form.Id].Status__c,
            'the form stays archived'
        );
        Assert.areEqual(
            2,
            [SELECT COUNT() FROM Form_Version__c WHERE Form__c = :form.Id],
            'no version was created'
        );
    }

    @IsTest
    static void publishRefusesAQuestionLinkedToAMissingField() {
        // review 7-6: submit silently dropped answers to a deleted field
        Form__c form = [SELECT Id FROM Form__c LIMIT 1];
        String spec =
            '{"specVersion":1,"form":{"type":"form","targetObject":"Contact"},' +
            '"pages":[{"id":"pg_1","sections":[{"id":"sec_1","elements":[' +
            '{"id":"el_ok","type":"field","label":"Last name",' +
            '"binding":{"object":"Contact","field":"LastName"},"config":{"inputType":"text"}},' +
            '{"id":"el_gone","type":"field","label":"Shoe size",' +
            '"binding":{"object":"Contact","field":"Shoe_Size_Gone__c"},"config":{"inputType":"text"}}' +
            ']}]}],' +
            '"resolved":{"tokens":{"--c-accent":"#123456"},"engineVersion":1}}';

        String message;
        try {
            FinalSpecController.publishSpec(form.Id, spec);
        } catch (AuraHandledException e) {
            message = e.getMessage();
        }
        Assert.areEqual(
            '“Shoe size” is linked to Contact.Shoe_Size_Gone__c, but that field no longer exists. Link it to another field or remove the link.',
            message,
            'refused, naming the question by its label'
        );
        Assert.areEqual(
            2,
            [SELECT COUNT() FROM Form_Version__c WHERE Form__c = :form.Id],
            'no version was created'
        );

        // the same form with the link fixed publishes
        Id ok = FinalSpecController.publishSpec(
            form.Id,
            spec.replace('Shoe_Size_Gone__c', 'Email')
        );
        Assert.isNotNull(ok, 'a working link publishes');
    }

    @IsTest
    static void publishActivatesNewVersionAndDeactivatesPrior() {
        Form__c form = [SELECT Id FROM Form__c LIMIT 1];

        Test.startTest();
        Id publishedId = FinalSpecController.publishSpec(
            form.Id,
            resolvedSpec('published')
        );
        Test.stopTest();

        Form_Version__c published = [
            SELECT Status__c, Version_Number__c, Spec_JSON__c
            FROM Form_Version__c
            WHERE Id = :publishedId
        ];
        Assert.areEqual(
            'Published',
            published.Status__c,
            'new version is Published'
        );
        Assert.areEqual(
            3,
            published.Version_Number__c.intValue(),
            'no draft: the next number'
        );
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM Form_Version__c
                WHERE Form__c = :form.Id AND Status__c = 'Published'
            ],
            'Exactly ONE active version after publish'
        );
        // and the runtime fetch serves the new spec
        Assert.isTrue(
            FinalSpecController.getSpec(form.Id, null)
                .contains('"marker":"published"')
        );
    }

    @IsTest
    static void firstPublishPromotesV1AndRepublishArchivesIt() {
        Map<String, Object> created = FinalFormCreateController.createForm(
            'New form',
            'Contact',
            'stepper',
            'nordic',
            null
        );
        Id formId = (Id) created.get('formId');
        Id initialVersionId = (Id) created.get('versionId');

        Test.startTest();
        Id first = FinalSpecController.publishSpec(
            formId,
            resolvedSpec('first')
        );
        Form__c live = [
            SELECT Status__c, Published_Date__c
            FROM Form__c
            WHERE Id = :formId
        ];
        Form_Version__c v1 = [
            SELECT Name, Version_Number__c, Status__c
            FROM Form_Version__c
            WHERE Id = :first
        ];
        Id nextDraft = FinalStudioController.saveDraft(
            formId,
            resolvedSpec('second')
        );
        Id second = FinalSpecController.publishSpec(
            formId,
            resolvedSpec('second')
        );
        Test.stopTest();

        Assert.areEqual(
            initialVersionId,
            first,
            'first publish promotes the existing v1'
        );
        Assert.areEqual('v1', v1.Name, 'first version is named v1');
        Assert.areEqual(
            1,
            v1.Version_Number__c,
            'first publish keeps the version number'
        );
        Assert.areEqual(
            'Published',
            v1.Status__c,
            'v1 goes live on first publish'
        );
        Assert.areEqual(
            'Published',
            live.Status__c,
            'form is open after first publish'
        );
        Assert.isNotNull(live.Published_Date__c, 'first publish is dated');
        Assert.areEqual(
            nextDraft,
            second,
            'second publish promotes the next draft'
        );
        Assert.areEqual(
            'Archived',
            [SELECT Status__c FROM Form_Version__c WHERE Id = :first].Status__c,
            'second publish archives v1'
        );
    }

    @IsTest
    static void envelopeByFormIdRefusesDraftOnlyForm() {
        Map<String, Object> created = FinalFormCreateController.createForm(
            'Draft viewer',
            'Contact',
            'stepper',
            'nordic',
            null
        );
        Id formId = (Id) created.get('formId');

        Test.startTest();
        try {
            FinalSpecController.getSpecEnvelope(formId, null);
            Assert.fail('Form-ID viewer should refuse a draft-only form');
        } catch (AuraHandledException e) {
            Assert.isNotNull(
                e.getMessage(),
                'viewer returns a handled refusal'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void publishPromotesTheDraftAndKeepsItsNumber() {
        // review 7-1: publish used to insert a NEW row (max + 1) and delete
        // the draft, so with v2 live and draft v3 the result was v4
        Form__c form = [SELECT Id FROM Form__c LIMIT 1];
        Id draftId = FinalStudioController.saveDraft(
            form.Id,
            '{"specVersion":1,"marker":"draft"}'
        );

        Test.startTest();
        Id publishedId = FinalSpecController.publishSpec(
            form.Id,
            resolvedSpec('published')
        );
        Test.stopTest();

        Assert.areEqual(draftId, publishedId, 'the draft row itself goes live');
        Form_Version__c published = [
            SELECT Name, Version_Number__c, Status__c
            FROM Form_Version__c
            WHERE Id = :publishedId
        ];
        Assert.areEqual(3, published.Version_Number__c.intValue(), 'kept v3');
        Assert.areEqual('v3', published.Name);
        Assert.areEqual('Published', published.Status__c);
        Form_Version__c previous = [
            SELECT Status__c
            FROM Form_Version__c
            WHERE Form__c = :form.Id AND Version_Number__c = 2
        ];
        Assert.areEqual('Archived', previous.Status__c, 'old live archived');
        Assert.areEqual(
            3,
            [SELECT COUNT() FROM Form_Version__c WHERE Form__c = :form.Id],
            'no extra row, no skipped number'
        );
        Assert.isTrue(
            FinalSpecController.getSpec(form.Id, null)
                .contains('"marker":"published"'),
            'the promoted row carries the published spec'
        );
    }

    @IsTest
    static void checkedPublishPromotesTheAcknowledgedDraft() {
        Form__c form = [SELECT Id FROM Form__c LIMIT 1];
        Map<String, Object> saved = FinalStudioController.saveDraftChecked(
            form.Id,
            '{"specVersion":1,"marker":"reviewed draft"}',
            FinalStudioController.stampOf(SPEC_ACTIVE)
        );

        Test.startTest();
        Id published = FinalSpecController.publishSpecChecked(
            form.Id,
            resolvedSpec('reviewed draft'),
            (String) saved.get('stamp')
        );
        Test.stopTest();

        Assert.areEqual(saved.get('draftVersionId'), published);
        Assert.areEqual(
            resolvedSpec('reviewed draft'),
            FinalSpecController.getSpec(form.Id, null)
        );
    }

    @IsTest
    static void checkedPublishKeepsTheLiveVersionAndNewerDraft() {
        Form__c form = [SELECT Id, Status__c FROM Form__c LIMIT 1];
        form.Status__c = 'Published';
        form.Links_Invalidated_On__c = Datetime.newInstanceGmt(
            2026,
            7,
            6,
            0,
            0,
            0
        );
        update form;
        Id liveId = (Id) FinalSpecController.getSpecEnvelope(form.Id, null)
            .get('versionId');

        Map<String, Object> reviewed = FinalStudioController.saveDraftChecked(
            form.Id,
            '{"specVersion":1,"marker":"reviewed draft"}',
            FinalStudioController.stampOf(SPEC_ACTIVE)
        );
        String newerDraftJson = '{"specVersion":1,"marker":"AI edit"}';
        FinalStudioController.saveDraftChecked(
            form.Id,
            newerDraftJson,
            (String) reviewed.get('stamp')
        );

        Test.startTest();
        assertCheckedPublishRefusal(
            form.Id,
            (String) reviewed.get('stamp'),
            FinalStudioController.STALE_REFUSAL
        );
        Test.stopTest();

        Map<String, Object> stillLive = FinalSpecController.getSpecEnvelope(
            form.Id,
            null
        );
        Assert.areEqual(liveId, stillLive.get('versionId'));
        Assert.areEqual(SPEC_ACTIVE, stillLive.get('spec'));
        Map<String, Object> draft = FinalStudioController.loadStudio(form.Id);
        Assert.areEqual(
            reviewed.get('draftVersionId'),
            draft.get('draftVersionId')
        );
        Assert.areEqual(newerDraftJson, draft.get('specJson'));
        Assert.areEqual(
            form.Links_Invalidated_On__c,
            [SELECT Links_Invalidated_On__c FROM Form__c WHERE Id = :form.Id]
            .Links_Invalidated_On__c
        );
    }

    @IsTest
    static void checkedPublishRequiresAStamp() {
        Form__c form = [SELECT Id FROM Form__c LIMIT 1];

        Test.startTest();
        assertCheckedPublishRefusal(form.Id, null, 'A stamp is required.');
        Test.stopTest();

        Assert.areEqual(
            SPEC_ACTIVE,
            FinalSpecController.getSpec(form.Id, null)
        );
    }

    @IsTest
    static void checkedPublishRequiresAnExistingDraft() {
        Form__c form = [SELECT Id FROM Form__c LIMIT 1];

        Test.startTest();
        assertCheckedPublishRefusal(
            form.Id,
            FinalStudioController.stampOf(SPEC_ACTIVE),
            FinalStudioController.STALE_REFUSAL
        );
        Test.stopTest();

        Assert.areEqual(
            SPEC_ACTIVE,
            FinalSpecController.getSpec(form.Id, null)
        );
    }

    @IsTest
    static void checkedPublishRefusesAnArchivedForm() {
        Form__c form = [SELECT Id FROM Form__c LIMIT 1];
        Id draftId = FinalStudioController.saveDraft(
            form.Id,
            '{"specVersion":1,"marker":"draft before archive"}'
        );
        String stamp = (String) FinalStudioController.loadStudio(form.Id)
            .get('stamp');
        form.Status__c = 'Archived';
        update form;

        Test.startTest();
        assertCheckedPublishRefusal(
            form.Id,
            stamp,
            FinalStudioController.ARCHIVED_REFUSAL
        );
        Test.stopTest();

        Assert.areEqual(
            'Draft',
            [SELECT Status__c FROM Form_Version__c WHERE Id = :draftId]
            .Status__c
        );
    }

    private static void assertCheckedPublishRefusal(
        Id formId,
        String stamp,
        String expectedMessage
    ) {
        try {
            FinalSpecController.publishSpecChecked(
                formId,
                resolvedSpec('reviewed draft'),
                stamp
            );
            Assert.fail('Expected checked Publish to refuse the request.');
        } catch (AuraHandledException refusal) {
            Assert.areEqual(expectedMessage, refusal.getMessage());
        }
    }

    @IsTest
    static void publishKeepsLanguagesAndTranslationsInTheSnapshot() {
        Form__c form = [SELECT Id FROM Form__c LIMIT 1];
        String spec =
            '{"specVersion":1,' +
            '"languages":{"default":"en_US","available":["en_US","fr"],"showSwitcher":true},' +
            '"translations":{"fr":{"el:q_1.label":"Votre nom","el:q_1.opt:yes":"Oui"}},' +
            '"resolved":{"tokens":{"--c-accent":"#123456"},"engineVersion":1,' +
            '"resolvedAt":"2026-07-06T00:00:00Z"}}';

        Test.startTest();
        FinalSpecController.publishSpec(form.Id, spec);
        Test.stopTest();

        Map<String, Object> served = (Map<String, Object>) JSON.deserializeUntyped(
            (String) FinalSpecController.getSpecEnvelope(form.Id, null)
                .get('spec')
        );
        Map<String, Object> languages = (Map<String, Object>) served.get(
            'languages'
        );
        Assert.areEqual('en_US', languages.get('default'));
        Map<String, Object> fr = (Map<String, Object>) ((Map<String, Object>) served.get(
                'translations'
            ))
            .get('fr');
        Assert.areEqual('Votre nom', fr.get('el:q_1.label'));
        Assert.areEqual('Oui', fr.get('el:q_1.opt:yes'));
    }

    @IsTest
    static void publishStampsFormPublished() {
        Form__c form = [SELECT Id FROM Form__c LIMIT 1];

        Test.startTest();
        FinalSpecController.publishSpec(form.Id, resolvedSpec('pub'));
        Test.stopTest();

        Form__c after = [
            SELECT Status__c, Published_Date__c
            FROM Form__c
            WHERE Id = :form.Id
        ];
        Assert.areEqual(
            'Published',
            after.Status__c,
            'publish marks the form Published (guest gate condition 1)'
        );
        Assert.isNotNull(
            after.Published_Date__c,
            'publish stamps the timestamp'
        );
    }

    @IsTest
    static void publishRefusesUnresolvedSpec() {
        Form__c form = [SELECT Id FROM Form__c LIMIT 1];
        try {
            FinalSpecController.publishSpec(
                form.Id,
                '{"specVersion":1,"marker":"draft"}'
            );
            Assert.fail('Expected AuraHandledException');
        } catch (AuraHandledException e) {
            Assert.isNotNull(e.getMessage(), 'Unresolved spec rejected');
        }
    }

    @IsTest
    static void publishRefusesGarbage() {
        Form__c form = [SELECT Id FROM Form__c LIMIT 1];
        for (
            String bad : new List<String>{
                null,
                'not json',
                '{"specVersion":2,"resolved":{"tokens":{"x":"y"}}}',
                '{"specVersion":1,"resolved":{"tokens":{}}}'
            }
        ) {
            try {
                FinalSpecController.publishSpec(form.Id, bad);
                Assert.fail('Expected exception for: ' + bad);
            } catch (AuraHandledException e) {
                Assert.isNotNull(e.getMessage());
            }
        }
    }

    @IsTest
    static void publishSpecRefusesAnUnfinishedMappingCalledDirectly() {
        // Spec test 9: no dialog involved, and publish still refuses.
        Map<String, Object> spec = FinalMappingTestData.spec(
            FinalMappingTestData.standardQuestions(),
            new List<Object>{
                FinalMappingTestData.findOrCreateContact('act_a', null)
            }
        );
        Form__c form = new Form__c(
            Name = 'Gate test',
            Form_Type__c = 'Freeform'
        );
        insert form;

        Boolean refused = false;
        try {
            FinalSpecController.publishSpec(form.Id, JSON.serialize(spec));
        } catch (AuraHandledException e) {
            refused = true;
            Assert.isTrue(
                e.getMessage().contains('Choose what happens to it'),
                e.getMessage()
            );
        }

        Assert.isTrue(
            refused,
            'no dialog was involved, and publish still refused'
        );
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Form_Version__c WHERE Form__c = :form.Id],
            'nothing was published'
        );
    }

    @IsTest
    static void publishSpecRefusesALookupWithNoObject() {
        Map<String, Object> pick = new Map<String, Object>{
            'id' => 'el_pick',
            'type' => 'field',
            'label' => 'Your company',
            'binding' => null,
            'config' => new Map<String, Object>{
                'inputType' => 'reference',
                'referenceTo' => null,
                'renderAs' => 'Filtered_Search'
            },
            'lookupConfig' => new Map<String, Object>{ 'targetObject' => null }
        };
        Map<String, Object> spec = FinalMappingTestData.spec(
            new List<Object>{ pick },
            null
        );
        Form__c form = new Form__c(
            Name = 'Lookup gate',
            Form_Type__c = 'Freeform'
        );
        insert form;
        try {
            FinalSpecController.publishSpec(form.Id, JSON.serialize(spec));
            Assert.fail('a lookup that searches nothing must not publish');
        } catch (AuraHandledException e) {
            Assert.isTrue(
                e.getMessage().contains('“Your company” searches'),
                e.getMessage()
            );
        }

        // named, it publishes
        ((Map<String, Object>) pick.get('config'))
            .put('referenceTo', 'Account');
        ((Map<String, Object>) pick.get('lookupConfig'))
            .put('targetObject', 'Account');
        Assert.isNotNull(
            FinalSpecController.publishSpec(form.Id, JSON.serialize(spec))
        );
    }

    @IsTest
    static void publishSpecRefusesElevenSteps() {
        // Spec test 17.
        List<Object> actions = new List<Object>();
        for (Integer i = 0; i < 11; i++) {
            actions.add(FinalMappingTestData.createContact('act_' + i));
        }
        Form__c form = new Form__c(
            Name = 'Cap test',
            Form_Type__c = 'Freeform'
        );
        insert form;
        String message = '';
        try {
            FinalSpecController.publishSpec(
                form.Id,
                JSON.serialize(
                    FinalMappingTestData.spec(
                        FinalMappingTestData.standardQuestions(),
                        actions
                    )
                )
            );
        } catch (AuraHandledException e) {
            message = e.getMessage();
        }
        Assert.isTrue(message.contains('at most 10'), message);
    }
}
