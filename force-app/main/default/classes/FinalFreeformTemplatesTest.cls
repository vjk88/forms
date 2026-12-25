/** Curated unbound Freeform templates and their creation contracts. */
@isTest
private class FinalFreeformTemplatesTest {
    private static final Map<String, String> NAME_BY_KEY = new Map<String, String>{
        'contact' => 'Contact Request',
        'eventRegistration' => 'Event Registration',
        'support' => 'Support Request',
        'demo' => 'Demo Request',
        'partner' => 'Partner Application',
        'employee' => 'Employee Request',
        'incident' => 'Incident Report',
        'volunteer' => 'Volunteer Application',
        'job' => 'Job Application'
    };
    /** Object and operation of each step, in order. No entry = no steps. */
    private static final Map<String, List<String>> STEPS_BY_KEY = new Map<String, List<String>>{
        'support' => new List<String>{ 'Contact:findOrCreate', 'Case:create' },
        'demo' => new List<String>{ 'Lead:create' },
        'partner' => new List<String>{ 'Account:create', 'Contact:create' },
        'employee' => new List<String>{ 'Case:create' },
        'incident' => new List<String>{ 'Case:create' },
        'volunteer' => new List<String>{ 'Contact:findOrCreate' }
    };

    private static Map<String, Object> newSpec(String key) {
        Id versionId = (Id) FinalFormCreateController.createFreeformFromTemplate(
                key,
                null,
                null,
                null,
                null
            )
            .get('versionId');
        return (Map<String, Object>) JSON.deserializeUntyped(
            [SELECT Spec_JSON__c FROM Form_Version__c WHERE Id = :versionId]
            .Spec_JSON__c
        );
    }

    @isTest
    static void eachStarterCreatesAnUnboundDraftWithItsName() {
        Test.startTest();
        for (String key : NAME_BY_KEY.keySet()) {
            Map<String, Object> form = (Map<String, Object>) newSpec(key)
                .get('form');
            Assert.areEqual(NAME_BY_KEY.get(key), form.get('name'), key);
            Assert.areEqual('freeform', form.get('type'), key);
            Assert.isFalse(form.containsKey('targetObject'), key);
        }
        Test.stopTest();
        List<Form__c> forms = [
            SELECT Form_Type__c, Primary_Context_Object__c, Status__c
            FROM Form__c
        ];
        Assert.areEqual(NAME_BY_KEY.size(), forms.size(), 'one form each');
        for (Form__c form : forms) {
            Assert.areEqual('Freeform', form.Form_Type__c, 'record type');
            Assert.areEqual('Draft', form.Status__c, 'new Freeform is Draft');
            Assert.isTrue(
                String.isBlank(form.Primary_Context_Object__c),
                'no object placeholder'
            );
        }
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Survey_Topic__c],
            'freeform starters do not create topics'
        );
    }

    @isTest
    static void everyQuestionIsWellFormed() {
        for (String key : NAME_BY_KEY.keySet()) {
            FinalFreeformStarters.Starter starter = FinalFreeformStarters.forKey(
                key
            );
            Set<String> seen = new Set<String>();
            Boolean hasRequired = false;
            for (
                Map<String, Object> question : FinalMappingRules.questionsInOrder(
                    new Map<String, Object>{ 'pages' => starter.pages }
                )
            ) {
                String id = (String) question.get('id');
                Assert.isTrue(id.startsWith('el_'), id);
                Assert.isNull(question.get('binding'), id);
                Assert.isFalse(question.containsKey('analytics'), id);
                Boolean required = question.get('required') == true;
                hasRequired = hasRequired || required;
                Assert.areEqual(
                    required,
                    check(question, 'required') != null,
                    id + ': required is what the runtime checks'
                );
                Map<String, Object> rule = (Map<String, Object>) question.get(
                    'visibility'
                );
                if (rule != null) {
                    Map<String, Object> condition = (Map<String, Object>) ((List<Object>) rule.get(
                        'rules'
                    ))[0];
                    Assert.isTrue(
                        seen.contains((String) condition.get('source')),
                        id + ' depends on an earlier question'
                    );
                    Assert.isFalse(required, id + ' can be hidden');
                }
                Assert.isTrue(seen.add(id), id + ' is unique');
            }
            Assert.isTrue(hasRequired, key + ' asks for the essentials');
        }
    }

    @isTest
    static void startersOpenWithTheirSalesforceSteps() {
        for (String key : NAME_BY_KEY.keySet()) {
            Map<String, Object> spec = newSpec(key);
            List<String> steps = new List<String>();
            for (Map<String, Object> step : FinalMappingRules.actionsOf(spec)) {
                steps.add(step.get('object') + ':' + step.get('operation'));
            }
            Assert.areEqual(
                STEPS_BY_KEY.containsKey(key)
                    ? STEPS_BY_KEY.get(key)
                    : new List<String>(),
                steps,
                key
            );
            Assert.areEqual(
                !steps.isEmpty(),
                spec.containsKey('mapping'),
                key + ' has a mapping block only when it has steps'
            );
        }
    }

    private static Map<String, Object> check(
        Map<String, Object> question,
        String type
    ) {
        for (Object o : FinalMappingRules.asList(question.get('validation'))) {
            Map<String, Object> entry = (Map<String, Object>) o;
            if (entry.get('type') == type) {
                return entry;
            }
        }
        return null;
    }

    /** One answer too long for its field would stop every record being made. */
    @isTest
    static void typedAnswersFitTheFieldTheyFill() {
        Integer checked = 0;
        for (String key : STEPS_BY_KEY.keySet()) {
            Map<String, Object> spec = newSpec(key);
            Map<String, Map<String, Object>> questions = FinalMappingRules.questionMap(
                spec
            );
            for (Map<String, Object> step : FinalMappingRules.actionsOf(spec)) {
                Map<String, Schema.SObjectField> fields = Schema.getGlobalDescribe()
                    .get((String) step.get('object'))
                    .getDescribe()
                    .fields.getMap();
                for (Object r : (List<Object>) step.get('fields')) {
                    Map<String, Object> row = (Map<String, Object>) r;
                    Map<String, Object> question = questions.get(
                        (String) ((Map<String, Object>) row.get('source'))
                            .get('elementKey')
                    );
                    if (question == null) {
                        continue;
                    }
                    String input = (String) ((Map<String, Object>) question.get(
                            'config'
                        ))
                        .get('inputType');
                    if (input != 'text' && input != 'url') {
                        continue;
                    }
                    Map<String, Object> cap = check(question, 'pattern');
                    Assert.isNotNull(cap, question.get('id') + ' has a limit');
                    Assert.isTrue(
                        (Integer) cap.get('maxLen') <=
                        fields.get((String) row.get('field'))
                            .getDescribe()
                            .getLength(),
                        question.get('id') + ' fits ' + row.get('field')
                    );
                    checked++;
                }
            }
        }
        Assert.isTrue(checked > 10, 'the starters type into short fields');
    }

    /** The calculated Case subjects compile, name the team, and always fit. */
    @isTest
    static void caseSubjectsSayWhatTheCaseIsAbout() {
        Map<String, Map<String, Object>> answersByKey = new Map<String, Map<String, Object>>{
            'employee' => new Map<String, Object>{
                'el_employee_kind' => 'Facilities',
                'el_employee_subject' => 'x'.repeat(200)
            },
            'incident' => new Map<String, Object>{
                'el_incident_hurt' => true,
                'el_incident_place' => 'p'.repeat(100),
                'el_incident_date' => '2026-12-30',
                'el_incident_subject' => 'x'.repeat(120)
            }
        };
        Map<String, String> startByKey = new Map<String, String>{
            'employee' => 'Facilities: xxx',
            'incident' => 'Injury at ppp'
        };
        for (String key : answersByKey.keySet()) {
            Map<String, Object> spec = newSpec(key);
            Id formId = (Id) ((Map<String, Object>) spec.get('form')).get('id');
            spec.put(
                'resolved',
                new Map<String, Object>{
                    'tokens' => new Map<String, Object>{
                        '--c-accent' => '#000'
                    }
                }
            );
            Id versionId = FinalSpecController.publishSpec(
                formId,
                JSON.serialize(spec)
            );
            Map<String, Object> answers = answersByKey.get(key);
            answers.put('el_' + key + '_name', 'Jo Bloggs');
            answers.put('el_' + key + '_email', 'jo@example.com');
            answers.put('el_employee_urgency', 'Low');
            answers.put('el_incident_details', 'Details');
            FinalSubmitController.submitForm(
                formId,
                versionId,
                JSON.serialize(
                    new Map<String, Object>{
                        'formVersionId' => versionId,
                        'answers' => answers,
                        'meta' => new Map<String, Object>{
                            'sessionId' => 'starter-' + key
                        },
                        'calculated' => new Map<String, Object>{
                            'el_' +
                            key +
                            '_case_subject' => ''
                        }
                    }
                )
            );
            String subject = [
                SELECT Text_Value__c
                FROM Form_Submission_Answer__c
                WHERE
                    Form_Submission__r.Form__c = :formId
                    AND Element_Key__c = :'el_' + key + '_case_subject'
            ]
            .Text_Value__c;
            Assert.isTrue(subject.startsWith(startByKey.get(key)), subject);
            Assert.isTrue(
                subject.length() <= Case.Subject.getDescribe().getLength(),
                key + ' fits: ' + subject.length()
            );
        }
    }

    /** Publish asks one thing of a find-or-create starter: reuse or update. */
    @isTest
    static void theOnlyThingPublishAsksIsReuseOrUpdate() {
        for (String key : NAME_BY_KEY.keySet()) {
            Integer searches = 0;
            if (STEPS_BY_KEY.containsKey(key)) {
                for (String step : STEPS_BY_KEY.get(key)) {
                    searches += step.endsWith('findOrCreate') ? 1 : 0;
                }
            }
            Map<String, Object> spec = newSpec(key);
            List<String> blockers = FinalPublishWarnings.forPublish(
                    (Id) ((Map<String, Object>) spec.get('form')).get('id'),
                    JSON.serialize(spec)
                )
                .blockers;
            Assert.areEqual(searches, blockers.size(), key + ': ' + blockers);
            for (String blocker : blockers) {
                Assert.isTrue(
                    blocker.contains('Choose what happens to it'),
                    blocker
                );
            }
        }
    }

    @isTest
    static void rowsAndStepsTheOrgCannotTakeAreLeftOut() {
        List<Object> pages = FinalFreeformStarters.forKey('support').pages;
        List<Object> steps = (List<Object>) JSON.deserializeUntyped(
            '[{"id":"act_gone","object":"Nope__c","operation":"create","fields":[]},' +
                '{"id":"act_search","object":"Contact","operation":"findOrCreate",' +
                '"match":{"filter":{"rows":[{"fieldPath":"Nope__c"}]}},' +
                '"fields":[{"field":"LastName","source":{"kind":"answer","elementKey":"el_support_last"}}]},' +
                '{"id":"act_empty","object":"Case","operation":"create",' +
                '"fields":[{"field":"Nope__c","source":{"kind":"literal","value":"x"}}]},' +
                '{"id":"act_case","object":"Case","operation":"create","fields":[' +
                '{"field":"Subject","source":{"kind":"answer","elementKey":"el_support_subject"}},' +
                '{"field":"Origin","source":{"kind":"literal","value":"Carrier pigeon"}},' +
                '{"field":"ContactId","source":{"kind":"recordRef","ref":"action:act_search"}},' +
                '{"field":"OwnerId","source":{"kind":"literal","value":"x"}},' +
                '{"field":"IsEscalated","source":{"kind":"answer","elementKey":"el_support_subject"}},' +
                '{"field":"Description","source":{"kind":"answer","elementKey":"el_missing"}}]}]'
        );

        Test.startTest();
        List<Object> fitted = FinalStarterMapping.fit(steps, pages);
        Test.stopTest();

        Assert.areEqual(1, fitted.size(), 'only the Case step works');
        Map<String, Object> step = (Map<String, Object>) fitted[0];
        Assert.areEqual('act_case', step.get('id'), 'the Case step');
        List<Object> rows = (List<Object>) step.get('fields');
        Assert.areEqual(1, rows.size(), 'only Subject fits: ' + rows);
        Assert.areEqual(
            'Subject',
            ((Map<String, Object>) rows[0]).get('field'),
            'Subject'
        );
    }

    @isTest
    static void blankTemplateRemainsEmptyAndCustomNameWins() {
        Test.startTest();
        Map<String, Object> result = FinalFormCreateController.createFreeformFromTemplate(
            'blank',
            '  My Blank Form  ',
            null,
            null,
            null
        );
        Test.stopTest();
        Form__c form = [
            SELECT Name
            FROM Form__c
            WHERE Id = :(Id) result.get('formId')
        ];
        Assert.areEqual(
            'My Blank Form',
            form.Name,
            'trimmed name overrides default'
        );
        Form_Version__c version = [
            SELECT Spec_JSON__c
            FROM Form_Version__c
            WHERE Id = :(Id) result.get('versionId')
        ];
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            version.Spec_JSON__c
        );
        List<Object> pages = (List<Object>) spec.get('pages');
        Map<String, Object> page = (Map<String, Object>) pages[0];
        Map<String, Object> section = (Map<String, Object>) ((List<Object>) page.get(
            'sections'
        ))[0];
        Assert.areEqual(
            'My Blank Form',
            section.get('title'),
            'blank section title follows form name'
        );
        Assert.areEqual(
            0,
            ((List<Object>) section.get('elements')).size(),
            'blank remains empty'
        );
    }

    @isTest
    static void honorsLayoutThemePaneFlowAndCustomName() {
        Test.startTest();
        Map<String, Object> result = FinalFormCreateController.createFreeformFromTemplate(
            'support',
            '  Help Desk  ',
            'editorialIvory',
            'splitHero',
            'oneAtATime'
        );
        Test.stopTest();
        Form__c form = [
            SELECT Name
            FROM Form__c
            WHERE Id = :(Id) result.get('formId')
        ];
        Assert.areEqual('Help Desk', form.Name, 'trimmed custom name');
        Form_Version__c version = [
            SELECT Spec_JSON__c
            FROM Form_Version__c
            WHERE Id = :(Id) result.get('versionId')
        ];
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            version.Spec_JSON__c
        );
        Map<String, Object> layout = (Map<String, Object>) spec.get('layout');
        Assert.areEqual('splitHero', layout.get('type'), 'layout override');
        Assert.areEqual(
            'oneAtATime',
            ((Map<String, Object>) layout.get('options')).get('paneFlow'),
            'pane flow override'
        );
        Assert.areEqual(
            'editorialIvory',
            ((Map<String, Object>) spec.get('theme')).get('name'),
            'theme override'
        );
    }

    @isTest
    static void unknownTemplateIsRejected() {
        Boolean rejected = false;
        try {
            FinalFormCreateController.createFreeformFromTemplate(
                'unknown',
                null,
                null,
                null,
                null
            );
        } catch (AuraHandledException exceptionValue) {
            rejected = true;
        }
        Assert.isTrue(rejected, 'unknown template key rejected');
    }

    /** A public applicant could not attach the required résumé (2026-12-24). */
    @IsTest
    static void aStarterTakesFilesFromThePublicWithNothingToSwitchOn() {
        insert new Final_Settings__c(Name = 'org', Uploads_Enabled__c = true);
        Map<String, Object> made = FinalFormCreateController.createFreeformFromTemplate(
            'job',
            'Apply here',
            'nordic',
            null,
            null
        );
        Id formId = (Id) made.get('formId');

        Test.startTest();
        Map<String, Object> opened = FinalStudioController.loadStudio(formId);
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            (String) opened.get('specJson')
        );
        Assert.isTrue(
            FinalUploadPolicy.staged(spec),
            'Studio previews the uploader people will get'
        );

        // a caller that never opened Studio gets it too
        spec.put('settings', new Map<String, Object>());
        spec.put(
            'resolved',
            new Map<String, Object>{
                'tokens' => new Map<String, Object>{ '--c-accent' => '#1e3a8a' }
            }
        );
        Id versionId = FinalSpecController.publishSpec(
            formId,
            JSON.serialize(spec)
        );
        Test.stopTest();

        Map<String, Object> live = (Map<String, Object>) JSON.deserializeUntyped(
            FinalSpecController.getSpec(formId, versionId)
        );
        Assert.isTrue(FinalUploadPolicy.staged(live), 'live takes files');
    }

    @IsTest
    static void aStarterWithNoFileQuestionPublishesWithoutUploads() {
        insert new Final_Settings__c(Name = 'org', Uploads_Enabled__c = true);
        Id formId = (Id) FinalFormCreateController.createFreeformFromTemplate(
                'employee',
                'Join us',
                'nordic',
                null,
                null
            )
            .get('formId');
        Test.startTest();
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            (String) FinalStudioController.loadStudio(formId).get('specJson')
        );
        spec.put(
            'resolved',
            new Map<String, Object>{
                'tokens' => new Map<String, Object>{ '--c-accent' => '#1e3a8a' }
            }
        );
        Id versionId = FinalSpecController.publishSpec(
            formId,
            JSON.serialize(spec)
        );
        Test.stopTest();
        Assert.isFalse(
            FinalUploadPolicy.staged(
                (Map<String, Object>) JSON.deserializeUntyped(
                    FinalSpecController.getSpec(formId, versionId)
                )
            ),
            'submitting never waits on upload setup'
        );
    }
}
