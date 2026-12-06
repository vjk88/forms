/**
 * FinalSurveyObjectTest — a survey's connected object, after "Map to field"
 * retired (IMPL_PLAN_SURVEY_MAPPING_STEPS, owner 2026-12-04):
 *  - the record page fills questions through the survey's link Autofill
 *    rule, exactly as a personal link does for a signed-in person;
 *  - submit stores "the record this survey is about" on the response (a
 *    verified link, or a record page the person can see) and never writes
 *    the record itself;
 *  - the survey's mapping steps update that record in the background, as
 *    the app; a failure keeps the answers, says why, and Retry runs it again.
 * Runs on the app's own Job_Application__c test object (the org's Account
 * carries joke validation rules that block inserts — the famous booby-trap).
 */
@isTest
private class FinalSurveyObjectTest {
    /**
     * USER_MODE reads mean the runner needs real FLS on the demo object.
     * Granted here IN the test (runAs dodges mixed-DML) so the packaged
     * permsets stay free of demo-object noise.
     */
    private static void grantFls() {
        PermissionSet ps = new PermissionSet(
            Name = 'FinalSurveyObjectTestPS',
            Label = 'FinalSurveyObjectTestPS'
        );
        System.runAs(new User(Id = UserInfo.getUserId())) {
            insert ps;
            insert new ObjectPermissions(
                ParentId = ps.Id,
                SobjectType = 'Job_Application__c',
                PermissionsRead = true,
                PermissionsCreate = true,
                PermissionsEdit = true
            );
            insert new List<FieldPermissions>{
                new FieldPermissions(
                    ParentId = ps.Id,
                    SobjectType = 'Job_Application__c',
                    Field = 'Job_Application__c.Desired_Salary__c',
                    PermissionsRead = true,
                    PermissionsEdit = true
                ),
                new FieldPermissions(
                    ParentId = ps.Id,
                    SobjectType = 'Job_Application__c',
                    Field = 'Job_Application__c.Applicant_Name__c',
                    PermissionsRead = true,
                    PermissionsEdit = true
                )
            };
            insert new PermissionSetAssignment(
                AssigneeId = UserInfo.getUserId(),
                PermissionSetId = ps.Id
            );
        }
    }

    private static Map<String, Object> question(String id, String inputType) {
        return new Map<String, Object>{
            'id' => id,
            'type' => 'field',
            'label' => id,
            'binding' => null,
            'config' => new Map<String, Object>{ 'inputType' => inputType }
        };
    }

    /** The survey's link Autofill rule: fields of its record → questions. */
    private static Map<String, Object> linkRule(Map<String, String> toByFrom) {
        List<Object> mappings = new List<Object>();
        Integer i = 0;
        for (String fromField : toByFrom.keySet()) {
            mappings.add(
                new Map<String, Object>{
                    'id' => 'm' + (i++),
                    'from' => fromField,
                    'to' => toByFrom.get(fromField),
                    'guestAllowed' => false
                }
            );
        }
        return new Map<String, Object>{
            'id' => 'rule_link',
            'name' => 'The record this survey is about',
            'enabled' => true,
            'policy' => 'preserveEdits',
            'source' => new Map<String, Object>{
                'type' => 'link',
                'objectApiName' => 'Job_Application__c'
            },
            'mappings' => mappings
        };
    }

    /** A step that updates the record this survey is about. */
    private static Map<String, Object> updateTheSurveysRecord(
        String scoreField
    ) {
        Map<String, Object> score = FinalMappingTestData.field(
            scoreField,
            FinalMappingTestData.answer('el_score')
        );
        score.put('writeOnMatch', true);
        Map<String, Object> name = FinalMappingTestData.field(
            'Applicant_Name__c',
            FinalMappingTestData.answer('el_name')
        );
        name.put('writeOnMatch', true);
        return new Map<String, Object>{
            'id' => 'act_a',
            'object' => 'Job_Application__c',
            'operation' => 'findOrCreate',
            'match' => new Map<String, Object>{
                'onMatch' => 'update',
                'filter' => new Map<String, Object>{
                    'logic' => 'all',
                    'rows' => new List<Object>{
                        new Map<String, Object>{
                            'fieldPath' => 'Id',
                            'operator' => 'eq',
                            'value' => '$link.Id'
                        }
                    }
                }
            },
            'fields' => new List<Object>{ score, name }
        };
    }

    private static Form_Version__c makeSurvey(
        List<Object> elements,
        List<Object> autofillRules,
        List<Object> actions
    ) {
        Map<String, Object> spec = new Map<String, Object>{
            'form' => new Map<String, Object>{
                'type' => 'survey',
                'targetObject' => 'Job_Application__c'
            },
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'p1',
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 'sec_main',
                            'elements' => elements
                        }
                    }
                }
            }
        };
        if (autofillRules != null) {
            spec.put(
                'settings',
                new Map<String, Object>{
                    'prefill' => new Map<String, Object>{
                        'autofillRules' => autofillRules
                    }
                }
            );
        }
        if (actions != null) {
            spec.put(
                'mapping',
                new Map<String, Object>{ 'actions' => actions }
            );
        }
        Form__c form = new Form__c(
            Name = 'Survey Object Pulse',
            Form_Type__c = 'Survey',
            Status__c = 'Published',
            Primary_Context_Object__c = 'Job_Application__c'
        );
        insert form;
        Form_Version__c version = new Form_Version__c(
            Form__c = form.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Spec_JSON__c = JSON.serialize(spec)
        );
        insert version;
        return version;
    }

    /** An NPS score and a name, plus a question nothing reads. */
    private static List<Object> standardQuestions() {
        return new List<Object>{
            new Map<String, Object>{
                'id' => 'el_score',
                'type' => 'nps',
                'label' => 'How likely are you to recommend us?'
            },
            question('el_name', 'text'),
            question('el_free', 'text')
        };
    }

    private static String payload(Map<String, Object> answers, Id recordId) {
        Map<String, Object> meta = new Map<String, Object>{
            'startedAt' => '2026-07-31T10:00:00.000Z',
            'submittedAt' => '2026-07-31T10:02:05.000Z'
        };
        if (recordId != null) {
            meta.put('recordId', String.valueOf(recordId));
        }
        return JSON.serialize(
            new Map<String, Object>{
                'answers' => answers,
                'repeats' => new Map<String, Object>(),
                'meta' => meta
            }
        );
    }

    private static Map<String, Object> standardAnswers() {
        return new Map<String, Object>{
            'el_score' => 9,
            'el_name' => 'Grace Hopper',
            'el_free' => 'read by nothing'
        };
    }

    private static Form_Response__c responseOf(Id responseId) {
        return [
            SELECT
                Related_Record_Id__c,
                Related_Record_Type__c,
                Mapping_Status__c,
                Mapping_Message__c,
                Mapping_Attempts__c,
                Created_Records__c
            FROM Form_Response__c
            WHERE Id = :responseId
        ];
    }

    // ------------------------------------------------------ record page fill

    @isTest
    static void aRecordPageFillsThroughTheLinkRule() {
        grantFls();
        Form_Version__c version = makeSurvey(
            standardQuestions(),
            new List<Object>{
                linkRule(
                    new Map<String, String>{
                        'Desired_Salary__c' => 'el_score',
                        'Applicant_Name__c' => 'el_name'
                    }
                )
            },
            null
        );
        Map<String, Object> res;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Job_Application__c ja = new Job_Application__c(
                Desired_Salary__c = 7,
                Applicant_Name__c = 'Ada Lovelace'
            );
            insert ja;
            Test.startTest();
            res = FinalSurveyObjectController.getRecordContext(
                version.Id,
                null,
                ja.Id
            );
            Test.stopTest();
        }
        List<Object> autofill = (List<Object>) res.get('autofill');
        Assert.areEqual(1, autofill.size(), 'one link rule, one fill');
        Map<String, Object> item = (Map<String, Object>) autofill[0];
        Assert.areEqual('rule_link', item.get('ruleId'));
        Map<String, Object> values = (Map<String, Object>) item.get('values');
        Assert.areEqual(7, (Decimal) values.get('el_score'));
        Assert.areEqual('Ada Lovelace', values.get('el_name'));
        Assert.isFalse(values.containsKey('el_free'), 'unmapped question');
        Assert.areEqual(
            0,
            ((Map<String, Object>) res.get('prefill')).size(),
            'the per-question prefill is gone'
        );
    }

    @isTest
    static void aRecordOfAnotherObjectIsRefusedOnOpen() {
        grantFls();
        Form_Version__c version = makeSurvey(standardQuestions(), null, null);
        Contact c = new Contact(LastName = 'Wrong');
        insert c;
        Boolean threw = false;
        try {
            FinalSurveyObjectController.getRecordContext(
                version.Id,
                null,
                c.Id
            );
        } catch (Exception e) {
            threw = true;
        }
        Assert.isTrue(threw, 'record of another object rejected');
    }

    // ---------------------------------------------- the survey's own record

    @isTest
    static void submitStoresTheRecordButNeverWritesIt() {
        grantFls();
        Form_Version__c version = makeSurvey(standardQuestions(), null, null);
        Job_Application__c ja;
        FinalSubmitController.SubmitResult res;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            ja = new Job_Application__c(
                Desired_Salary__c = 1,
                Applicant_Name__c = 'Keep me'
            );
            insert ja;
            Test.startTest();
            res = FinalSubmitController.submitForm(
                null,
                version.Id,
                payload(standardAnswers(), ja.Id)
            );
            Test.stopTest();
        }
        Form_Response__c r = responseOf(res.recordId);
        Assert.areEqual(String.valueOf(ja.Id), r.Related_Record_Id__c);
        Assert.areEqual('Job_Application__c', r.Related_Record_Type__c);
        Assert.areEqual(
            FinalMappingRules.STATUS_NOT_NEEDED,
            r.Mapping_Status__c,
            'no steps, nothing queued'
        );
        Job_Application__c after = [
            SELECT Desired_Salary__c, Applicant_Name__c
            FROM Job_Application__c
            WHERE Id = :ja.Id
        ];
        Assert.areEqual(1, after.Desired_Salary__c, 'submit never writes');
        Assert.areEqual('Keep me', after.Applicant_Name__c);
        Assert.areEqual(
            3,
            [
                SELECT COUNT()
                FROM Form_Response_Answer__c
                WHERE Form_Response__c = :res.recordId
            ]
        );
    }

    @isTest
    static void aRecordOfAnotherObjectIsNotTheSurveysRecord() {
        grantFls();
        Form_Version__c version = makeSurvey(standardQuestions(), null, null);
        Contact c = new Contact(LastName = 'Wrong');
        insert c;
        FinalSubmitController.SubmitResult res;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            res = FinalSubmitController.submitForm(
                null,
                version.Id,
                payload(standardAnswers(), c.Id)
            );
        }
        Assert.isNotNull(res.recordId, 'the answers still save');
        Assert.isNull(responseOf(res.recordId).Related_Record_Id__c);
    }

    @isTest
    static void aVerifiedLinkWinsAndGuestsNeverSendAnId() {
        Form_Version__c version = makeSurvey(standardQuestions(), null, null);
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            version.Spec_JSON__c
        );
        Job_Application__c linked = new Job_Application__c(
            Applicant_Name__c = 'Linked'
        );
        Job_Application__c page = new Job_Application__c(
            Applicant_Name__c = 'Page'
        );
        insert new List<Job_Application__c>{ linked, page };
        Map<String, Object> meta = new Map<String, Object>{
            'recordId' => String.valueOf(page.Id)
        };
        Assert.areEqual(
            linked.Id,
            FinalSubmitService.surveyRecordOf(
                spec,
                meta,
                FinalSubmitService.Posture.INTERNAL,
                linked.Id
            ),
            'a verified link beats the browser'
        );
        Assert.isNull(
            FinalSubmitService.surveyRecordOf(
                spec,
                meta,
                FinalSubmitService.Posture.GUEST,
                null
            ),
            'a guest’s browser never names the record'
        );
        Assert.areEqual(
            page.Id,
            FinalSubmitService.surveyRecordOf(
                spec,
                meta,
                FinalSubmitService.Posture.INTERNAL,
                null
            ),
            'a signed-in person’s record page, when they can see it'
        );
    }

    // ------------------------------------------------------- mapping steps

    @isTest
    static void aStepUpdatesTheSurveysRecordInTheBackground() {
        grantFls();
        Form_Version__c version = makeSurvey(
            standardQuestions(),
            null,
            new List<Object>{ updateTheSurveysRecord('Desired_Salary__c') }
        );
        Job_Application__c ja;
        FinalSubmitController.SubmitResult res;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            ja = new Job_Application__c(
                Desired_Salary__c = 1,
                Applicant_Name__c = 'Old'
            );
            insert ja;
            Test.startTest();
            res = FinalSubmitController.submitForm(
                null,
                version.Id,
                payload(standardAnswers(), ja.Id)
            );
            Test.stopTest(); // the queued mapping run happens here
        }
        Form_Response__c r = responseOf(res.recordId);
        Assert.areEqual(
            FinalMappingRules.STATUS_DONE,
            r.Mapping_Status__c,
            '' + r.Mapping_Message__c
        );
        Job_Application__c after = [
            SELECT Desired_Salary__c, Applicant_Name__c
            FROM Job_Application__c
            WHERE Id = :ja.Id
        ];
        Assert.areEqual(
            9,
            after.Desired_Salary__c,
            'an NPS score, as a number'
        );
        Assert.areEqual('Grace Hopper', after.Applicant_Name__c);
        Map<String, Object> made = (Map<String, Object>) JSON.deserializeUntyped(
            r.Created_Records__c
        );
        Assert.areEqual(String.valueOf(ja.Id), made.get('act_a'));
    }

    @isTest
    static void noRecordSkipsTheStep() {
        grantFls();
        Form_Version__c version = makeSurvey(
            standardQuestions(),
            null,
            new List<Object>{ updateTheSurveysRecord('Desired_Salary__c') }
        );
        FinalSubmitController.SubmitResult res;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Test.startTest();
            res = FinalSubmitController.submitForm(
                null,
                version.Id,
                payload(standardAnswers(), null)
            );
            Test.stopTest();
        }
        Assert.areEqual(
            FinalMappingRules.STATUS_DONE,
            responseOf(res.recordId).Mapping_Status__c,
            'an update-only step with no record is skipped, never created'
        );
        Assert.areEqual(0, [SELECT COUNT() FROM Job_Application__c]);
    }

    /**
     * The operator's loop: the run fails and says why, the answers stay,
     * the cause is fixed, Ready for Retry runs it again.
     */
    @isTest
    static void aFailedRunKeepsTheAnswersSaysWhyAndRetries() {
        grantFls();
        Form_Version__c version = makeSurvey(
            standardQuestions(),
            null,
            new List<Object>{ updateTheSurveysRecord('No_Such_Field__c') }
        );
        Job_Application__c ja;
        FinalSubmitController.SubmitResult res;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            ja = new Job_Application__c(Desired_Salary__c = 1);
            insert ja;
            res = FinalSubmitController.submitForm(
                null,
                version.Id,
                payload(standardAnswers(), ja.Id)
            );
        }
        Assert.areEqual(
            FinalMappingRules.STATUS_QUEUED,
            responseOf(res.recordId).Mapping_Status__c
        );
        FinalMappingService.Result first = FinalMappingService.run(
            res.recordId
        );
        Assert.areEqual(FinalMappingRules.STATUS_FAILED, first.status);
        Form_Response__c failed = responseOf(res.recordId);
        Assert.isTrue(
            failed.Mapping_Message__c.contains('No_Such_Field__c'),
            failed.Mapping_Message__c
        );
        Assert.areEqual(
            3,
            [
                SELECT COUNT()
                FROM Form_Response_Answer__c
                WHERE Form_Response__c = :res.recordId
            ],
            'a failed step never costs the answers'
        );

        // the cause is fixed (the step points at a real field again)
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            version.Spec_JSON__c
        );
        spec.put(
            'mapping',
            new Map<String, Object>{
                'actions' => new List<Object>{
                    updateTheSurveysRecord('Desired_Salary__c')
                }
            }
        );
        update new Form_Version__c(
            Id = version.Id,
            Spec_JSON__c = JSON.serialize(spec)
        );

        Test.startTest();
        update new Form_Response__c(
            Id = res.recordId,
            Mapping_Status__c = FinalMappingRules.STATUS_READY_FOR_RETRY
        );
        Test.stopTest();

        Form_Response__c after = responseOf(res.recordId);
        Assert.areEqual(
            FinalMappingRules.STATUS_DONE,
            after.Mapping_Status__c,
            '' + after.Mapping_Message__c
        );
        Assert.isNull(after.Mapping_Message__c);
        Assert.areEqual(
            9,
            [SELECT Desired_Salary__c FROM Job_Application__c WHERE Id = :ja.Id]
            .Desired_Salary__c
        );
    }

    /**
     * The same loop from the response's record page (PR 4): the panel says
     * why it failed, the cause is fixed, Retry mapping runs it now.
     */
    @isTest
    static void theOperatorRetriesASurveyResponseFromThePanel() {
        grantFls();
        Form_Version__c version = makeSurvey(
            standardQuestions(),
            null,
            new List<Object>{ updateTheSurveysRecord('No_Such_Field__c') }
        );
        Job_Application__c ja;
        FinalSubmitController.SubmitResult res;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            ja = new Job_Application__c(Desired_Salary__c = 1);
            insert ja;
            res = FinalSubmitController.submitForm(
                null,
                version.Id,
                payload(standardAnswers(), ja.Id)
            );
        }
        FinalMappingService.run(res.recordId);

        Map<String, Object> panel = FinalMappingRetryController.getStatus(
            res.recordId
        );
        Assert.areEqual(FinalMappingRules.STATUS_FAILED, panel.get('status'));
        Assert.isTrue(
            String.valueOf(panel.get('message')).contains('No_Such_Field__c'),
            'the panel says why: ' + panel.get('message')
        );

        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            version.Spec_JSON__c
        );
        spec.put(
            'mapping',
            new Map<String, Object>{
                'actions' => new List<Object>{
                    updateTheSurveysRecord('Desired_Salary__c')
                }
            }
        );
        update new Form_Version__c(
            Id = version.Id,
            Spec_JSON__c = JSON.serialize(spec)
        );
        grantRetryPermission();

        Test.startTest();
        Map<String, Object> after = FinalMappingRetryController.retry(
            res.recordId
        );
        Test.stopTest();

        Assert.areEqual(FinalMappingRules.STATUS_DONE, after.get('status'));
        Assert.areEqual(
            9,
            [SELECT Desired_Salary__c FROM Job_Application__c WHERE Id = :ja.Id]
            .Desired_Salary__c
        );
        List<Object> records = (List<Object>) after.get('records');
        Assert.areEqual(1, records.size(), JSON.serialize(records));
        Assert.areEqual(
            ja.Id,
            ((Map<String, Object>) records[0]).get('recordId'),
            'the panel links the record the step updated'
        );
    }

    private static void grantRetryPermission() {
        System.runAs(new User(Id = UserInfo.getUserId())) {
            PermissionSet ps = new PermissionSet(
                Name = 'SurveyRetryTest',
                Label = 'Survey retry test'
            );
            insert ps;
            insert new SetupEntityAccess(
                ParentId = ps.Id,
                SetupEntityId = [
                    SELECT Id
                    FROM CustomPermission
                    WHERE DeveloperName = 'Freeform_Retry_Mapping'
                    LIMIT 1
                ]
                .Id
            );
            insert new PermissionSetAssignment(
                AssigneeId = UserInfo.getUserId(),
                PermissionSetId = ps.Id
            );
        }
    }

    /** Publish: for a survey, "the record in the link" is its connected
     *  object, with or without a link Autofill rule. */
    @isTest
    static void publishKnowsTheSurveysRecord() {
        Map<String, Object> spec = new Map<String, Object>{
            'form' => new Map<String, Object>{
                'type' => 'survey',
                'targetObject' => 'Job_Application__c'
            },
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'p1',
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 'sec_main',
                            'elements' => standardQuestions()
                        }
                    }
                }
            },
            'mapping' => new Map<String, Object>{
                'actions' => new List<Object>{
                    updateTheSurveysRecord('Desired_Salary__c')
                }
            }
        };
        for (
            FinalMappingValidator.Diagnostic d : FinalMappingValidator.validate(
                spec,
                null
            )
        ) {
            Assert.areNotEqual(
                FinalMappingValidator.BLOCKER,
                d.severity,
                d.message
            );
        }

        ((Map<String, Object>) spec.get('form')).remove('targetObject');
        Boolean blocked = false;
        for (
            FinalMappingValidator.Diagnostic d : FinalMappingValidator.validate(
                spec,
                null
            )
        ) {
            if (
                d.severity == FinalMappingValidator.BLOCKER &&
                d.message.contains('Connect this survey to an object first')
            ) {
                blocked = true;
            }
        }
        Assert.isTrue(blocked, 'a disconnected survey has no record to update');
    }

    // --------------------------------------------------- record rule facts

    /**
     * SO-3: getRecordContext freezes record-sourced rule rows to verdicts.
     * Available_Start_Date__c is deliberately NOT in the grantFls permset —
     * its facts computing anyway proves SYSTEM-mode evaluation (author's
     * logic, owner ruling 2026-08-02).
     */
    @isTest
    static void recordContextFreezesRuleFacts() {
        grantFls();
        Map<String, Object> visibility = new Map<String, Object>{
            'action' => 'show',
            'logic' => 'all',
            'rules' => new List<Object>{
                new Map<String, Object>{
                    'source' => 'record:Applicant_Name__c',
                    'operator' => 'equals',
                    'value' => 'Ada Lovelace'
                },
                new Map<String, Object>{
                    'source' => 'record:Desired_Salary__c',
                    'operator' => 'greaterThan',
                    'value' => '100'
                },
                new Map<String, Object>{
                    'source' => 'record:Desired_Salary__c',
                    'operator' => 'lessThan',
                    'value' => '100'
                },
                new Map<String, Object>{
                    'source' => 'record:Available_Start_Date__c',
                    'operator' => 'lessThan',
                    'value' => '2027-01-01'
                },
                new Map<String, Object>{
                    'source' => 'record:No_Such_Field__c',
                    'operator' => 'equals',
                    'value' => 'x'
                },
                // D54: one hop through a lookup, spelled either way
                new Map<String, Object>{
                    'source' => 'record:CreatedBy.Name',
                    'operator' => 'equals',
                    'value' => UserInfo.getName()
                },
                new Map<String, Object>{
                    'source' => 'record:CreatedById.IsActive',
                    'operator' => 'equals',
                    'value' => 'true'
                },
                new Map<String, Object>{
                    'source' => 'record:CreatedBy.No_Such_Field__c',
                    'operator' => 'isBlank',
                    'value' => null
                }
            }
        };
        Map<String, Object> gated = question('el_gated', 'text');
        gated.put('visibility', visibility);
        Form_Version__c version = makeSurvey(
            new List<Object>{ question('el_salary', 'number'), gated },
            null,
            null
        );

        Map<String, Object> res;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Job_Application__c ja = new Job_Application__c(
                Applicant_Name__c = 'Ada Lovelace',
                Desired_Salary__c = 250,
                Available_Start_Date__c = Date.newInstance(2026, 9, 1)
            );
            insert ja;
            Test.startTest();
            res = FinalSurveyObjectController.getRecordContext(
                version.Id,
                null,
                ja.Id
            );
            Test.stopTest();
        }
        Map<String, Object> facts = (Map<String, Object>) res.get('ruleFacts');
        Assert.areEqual(
            true,
            facts.get('record:Applicant_Name__c|equals|Ada Lovelace'),
            'text equals'
        );
        Assert.areEqual(
            true,
            facts.get('record:Desired_Salary__c|greaterThan|100'),
            'numeric greaterThan'
        );
        Assert.areEqual(
            false,
            facts.get('record:Desired_Salary__c|lessThan|100'),
            'numeric lessThan is false'
        );
        Assert.areEqual(
            true,
            facts.get('record:Available_Start_Date__c|lessThan|2027-01-01'),
            'date compare on an UN-granted field = system mode proven'
        );
        Assert.areEqual(
            false,
            facts.get('record:No_Such_Field__c|equals|x'),
            'vanished field fails safe'
        );
        Assert.areEqual(
            true,
            facts.get('record:CreatedBy.Name|equals|' + UserInfo.getName()),
            'a related field is read through its lookup'
        );
        Assert.areEqual(
            true,
            facts.get('record:CreatedById.IsActive|equals|true'),
            'the hop may be written as the field'
        );
        Assert.areEqual(
            false,
            facts.get('record:CreatedBy.No_Such_Field__c|isBlank|'),
            'a related field that doesn’t exist fails safe'
        );
    }

    /**
     * Schema drift: a link-rule field deleted in Setup after authoring must
     * cost only its own fill — never throw, never take rule facts down.
     */
    @isTest
    static void aDeadLinkRuleFieldNeverBreaksTheRoundTrip() {
        grantFls();
        Map<String, Object> gated = question('el_gated', 'text');
        gated.put(
            'visibility',
            new Map<String, Object>{
                'action' => 'show',
                'logic' => 'all',
                'rules' => new List<Object>{
                    new Map<String, Object>{
                        'source' => 'record:Desired_Salary__c',
                        'operator' => 'greaterThan',
                        'value' => '100'
                    }
                }
            }
        );
        Form_Version__c version = makeSurvey(
            new List<Object>{
                question('el_salary', 'number'),
                question('el_dead', 'text'),
                gated
            },
            new List<Object>{
                linkRule(
                    new Map<String, String>{
                        'Desired_Salary__c' => 'el_salary',
                        'Deleted_Since__c' => 'el_dead'
                    }
                )
            },
            null
        );

        Map<String, Object> res;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Job_Application__c ja = new Job_Application__c(
                Desired_Salary__c = 250
            );
            insert ja;
            Test.startTest();
            res = FinalSurveyObjectController.getRecordContext(
                version.Id,
                null,
                ja.Id
            );
            Test.stopTest();
        }
        Map<String, Object> item = (Map<String, Object>) ((List<Object>) res.get(
            'autofill'
        ))[0];
        Map<String, Object> values = (Map<String, Object>) item.get('values');
        Assert.areEqual(250, (Decimal) values.get('el_salary'));
        Assert.isFalse(values.containsKey('el_dead'), 'costs only itself');
        Map<String, Object> facts = (Map<String, Object>) res.get('ruleFacts');
        Assert.areEqual(
            true,
            facts.get('record:Desired_Salary__c|greaterThan|100'),
            'rule facts survive a dead field'
        );
    }

    /** A spec of the given type, one element gated on record:Title. */
    private static Form_Version__c versionOfType(String type, String target) {
        Map<String, Object> spec = new Map<String, Object>{
            'form' => new Map<String, Object>{
                'type' => type,
                'targetObject' => target
            },
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'p1',
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 'sec_main',
                            'elements' => new List<Object>{
                                new Map<String, Object>{
                                    'id' => 'el_gated',
                                    'type' => 'field',
                                    'label' => 'Gated',
                                    'visibility' => new Map<String, Object>{
                                        'action' => 'show',
                                        'logic' => 'all',
                                        'rules' => new List<Object>{
                                            new Map<String, Object>{
                                                'source' => 'record:Title',
                                                'operator' => 'equals',
                                                'value' => 'Manager'
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        };
        Form__c form = type == 'freeform'
            ? new Form__c(Name = 'Edit ' + type, Form_Type__c = 'Freeform')
            : new Form__c(
                  Name = 'Edit ' + type,
                  Form_Type__c = 'Form',
                  Primary_Context_Object__c = target
              );
        insert form;
        Form_Version__c v = new Form_Version__c(
            Form__c = form.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Spec_JSON__c = JSON.serialize(spec)
        );
        insert v;
        return v;
    }

    /** D56: a Form's linked record is the record it edits — verdicts only. */
    @isTest
    static void aFormEditingARecordGetsVerdictsNotPrefill() {
        Form_Version__c v = versionOfType('form', 'Contact');
        Contact manager = new Contact(LastName = 'Edited', Title = 'Manager');
        insert manager;
        Map<String, Object> res = FinalSurveyObjectController.getRecordContext(
            v.Id,
            null,
            manager.Id
        );
        Map<String, Object> facts = (Map<String, Object>) res.get('ruleFacts');
        System.assertEquals(true, facts.get('record:Title|equals|Manager'));
        System.assertEquals(
            0,
            ((Map<String, Object>) res.get('prefill')).size(),
            'a Form loads its values through its own edit path'
        );
    }

    @isTest
    static void aFormRefusesARecordOfAnotherObject() {
        Form_Version__c v = versionOfType('form', 'Contact');
        Job_Application__c other = new Job_Application__c(
            Applicant_Name__c = 'Not a Contact'
        );
        insert other;
        try {
            FinalSurveyObjectController.getRecordContext(v.Id, null, other.Id);
            System.assert(false, 'expected a refusal');
        } catch (AuraHandledException e) {
            // refused (its text is only readable in tests after setMessage)
            System.assertNotEquals(null, e);
        }
    }

    @isTest
    static void freeformHasNoLinkedRecord() {
        Form_Version__c v = versionOfType('freeform', null);
        Contact c = new Contact(LastName = 'Anyone');
        insert c;
        try {
            FinalSurveyObjectController.getRecordContext(v.Id, null, c.Id);
            System.assert(false, 'expected a refusal');
        } catch (AuraHandledException e) {
            System.assertNotEquals(null, e);
        }
    }
}
