/**
 * FinalSurveySubmitTest — S1 answer-store runtime (IMPL_PLAN_SURVEY_S1 §5).
 *
 * Covers the survey branch end-to-end through BOTH public entry points:
 * typed columns, label/topic snapshots, normalized score, repeat entry
 * indexes, the anonymous flag, savepoint atomicity, the availability gate
 * (7-1: closed flag + response cap), multi-topic snapshot text, and bulk.
 */
@isTest
private class FinalSurveySubmitTest {
    // ----- spec builders (hand-authored specs ARE the S1 test surface —
    // survey-repeat authoring in the builder is a tracked follow-up) -----

    private static Map<String, Object> element(
        String id,
        String elType,
        String label,
        Map<String, Object> config,
        Map<String, Object> analytics
    ) {
        Map<String, Object> el = new Map<String, Object>{
            'id' => id,
            'type' => elType,
            'label' => label,
            'binding' => null
        };
        if (config != null) {
            el.put('config', config);
        }
        if (analytics != null) {
            el.put('analytics', analytics);
        }
        return el;
    }

    private static String surveySpec(
        List<Object> elements,
        List<Object> repeatElements,
        Map<String, Object> settings
    ) {
        List<Object> sections = new List<Object>{
            new Map<String, Object>{
                'id' => 'sec_main',
                'elements' => elements
            }
        };
        if (repeatElements != null) {
            sections.add(
                new Map<String, Object>{
                    'id' => 'sec_rep',
                    'repeat' => new Map<String, Object>{ 'maxEntries' => 5 },
                    'elements' => repeatElements
                }
            );
        }
        Map<String, Object> spec = new Map<String, Object>{
            'form' => new Map<String, Object>{ 'type' => 'survey' },
            'pages' => new List<Object>{
                new Map<String, Object>{ 'id' => 'p1', 'sections' => sections }
            }
        };
        if (settings != null) {
            spec.put('settings', settings);
        }
        return JSON.serialize(spec);
    }

    /** Form + active version carrying the given spec; returns the version. */
    private static Form_Version__c makeSurvey(String specJson) {
        Form__c form = new Form__c(
            Name = 'Pulse',
            Form_Type__c = 'Survey',
            Status__c = 'Published',
            Is_Public__c = true
        );
        insert form;
        Form_Version__c version = new Form_Version__c(
            Form__c = form.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Spec_JSON__c = specJson
        );
        insert version;
        return version;
    }

    private static String payload(
        Map<String, Object> answers,
        Map<String, Object> repeats
    ) {
        return JSON.serialize(
            new Map<String, Object>{
                'answers' => answers,
                'repeats' => repeats == null
                    ? new Map<String, Object>()
                    : repeats,
                'meta' => new Map<String, Object>{
                    'startedAt' => '2026-07-27T10:00:00.000Z',
                    'submittedAt' => '2026-07-27T10:02:05.000Z'
                }
            }
        );
    }

    @IsTest
    static void publishAndSubmitWithYesNoVisibilitySource() {
        Form__c survey = new Form__c(
            Name = 'Callback preference',
            Form_Type__c = 'Survey'
        );
        insert survey;
        String spec =
            '{"specVersion":1,"form":{"type":"survey"},' +
            '"resolved":{"engineVersion":1,"tokens":{"--c-accent":"#123456"}},' +
            '"pages":[{"id":"pg_1","sections":[{"id":"sec_1","elements":[' +
            '{"id":"el_call","type":"yesNo","label":"Call me?",' +
            '"config":{"yesLabel":"Please call","noLabel":"No thanks"}},' +
            '{"id":"el_phone","type":"field","label":"Phone","config":{"inputType":"phone"},' +
            '"visibility":{"action":"show","logic":"all","rules":[' +
            '{"source":"el_call","operator":"equals","value":"true"}]}}]}]}]}';

        Test.startTest();
        Id versionId = FinalSpecController.publishSpec(survey.Id, spec);
        FinalSubmitController.SubmitResult result = FinalSubmitController.submitForm(
            null,
            versionId,
            payload(new Map<String, Object>{ 'el_call' => false }, null)
        );
        Test.stopTest();

        List<Form_Response_Answer__c> answers = [
            SELECT Element_Key__c, Boolean_Value__c
            FROM Form_Response_Answer__c
            WHERE Form_Response__c = :result.recordId
        ];
        Assert.areEqual(
            1,
            answers.size(),
            'Only the supplied answer is stored'
        );
        Assert.areEqual(
            'el_call',
            answers[0].Element_Key__c,
            'The Yes/No answer is present'
        );
        Assert.isFalse(
            answers[0].Boolean_Value__c,
            'No remains a Boolean false'
        );
    }

    // ----- 1: every typed column lands typed -----

    @isTest
    static void typedColumnsLandTyped() {
        Form_Version__c version = makeSurvey(
            surveySpec(
                new List<Object>{
                    element(
                        'el_text',
                        'field',
                        'Your name',
                        new Map<String, Object>{ 'inputType' => 'text' },
                        null
                    ),
                    element(
                        'el_num',
                        'field',
                        'How many?',
                        new Map<String, Object>{ 'inputType' => 'number' },
                        null
                    ),
                    element(
                        'el_date',
                        'field',
                        'Which day?',
                        new Map<String, Object>{ 'inputType' => 'date' },
                        null
                    ),
                    element(
                        'el_dt',
                        'field',
                        'Exact moment?',
                        new Map<String, Object>{ 'inputType' => 'datetime' },
                        null
                    ),
                    element('el_bool', 'consent', 'I agree', null, null),
                    element(
                        'el_multi',
                        'field',
                        'Pick many',
                        new Map<String, Object>{ 'inputType' => 'text' },
                        null
                    )
                },
                null,
                null
            )
        );
        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            version.Id,
            payload(
                new Map<String, Object>{
                    'el_text' => 'Ada Lovelace',
                    'el_num' => 42,
                    'el_date' => '2026-07-01',
                    'el_dt' => '2026-07-01T09:30:00.000Z',
                    'el_bool' => true,
                    'el_multi' => new List<Object>{ 'A', 'C' }
                },
                null
            )
        );
        Test.stopTest();

        Form_Response__c resp = [
            SELECT
                Status__c,
                Form_Version__c,
                Submitted_By__c,
                Completion_Time_Seconds__c
            FROM Form_Response__c
            WHERE Id = :res.recordId
        ];
        System.assertEquals('Completed', resp.Status__c, 'status');
        System.assertEquals(
            version.Id,
            resp.Form_Version__c,
            'server-anchored version'
        );
        System.assertEquals(
            UserInfo.getUserId(),
            resp.Submitted_By__c,
            'internal identity'
        );
        System.assertEquals(
            125,
            resp.Completion_Time_Seconds__c,
            'meta-derived seconds'
        );

        Map<String, Form_Response_Answer__c> byKey = new Map<String, Form_Response_Answer__c>();
        for (Form_Response_Answer__c a : [
            SELECT
                Element_Key__c,
                Text_Value__c,
                Numeric_Value__c,
                Date_Value__c,
                DateTime_Value__c,
                Boolean_Value__c,
                Selected_Options_JSON__c,
                Label_Snapshot__c
            FROM Form_Response_Answer__c
            WHERE Form_Response__c = :res.recordId
        ]) {
            byKey.put(a.Element_Key__c, a);
        }
        System.assertEquals(6, byKey.size(), 'one row per answered element');
        System.assertEquals(
            'Ada Lovelace',
            byKey.get('el_text').Text_Value__c,
            'text column'
        );
        System.assertEquals(
            'Your name',
            byKey.get('el_text').Label_Snapshot__c,
            'label photocopy'
        );
        System.assertEquals(
            42,
            byKey.get('el_num').Numeric_Value__c,
            'number column'
        );
        System.assertEquals(
            Date.newInstance(2026, 7, 1),
            byKey.get('el_date').Date_Value__c,
            'date column'
        );
        System.assertNotEquals(
            null,
            byKey.get('el_dt').DateTime_Value__c,
            'datetime column'
        );
        System.assertEquals(
            true,
            byKey.get('el_bool').Boolean_Value__c,
            'boolean column'
        );
        System.assert(
            byKey.get('el_multi').Selected_Options_JSON__c.contains('"A"'),
            'multi-select stored as JSON list'
        );
    }

    // ----- 2: normalized score math -----

    @isTest
    static void normalizedScoreLinearMap() {
        Form_Version__c version = makeSurvey(
            surveySpec(
                new List<Object>{
                    element(
                        'el_rate',
                        'rating',
                        'Rate onboarding',
                        null,
                        new Map<String, Object>{
                            'role' => 'score',
                            'scaleMin' => 1,
                            'scaleMax' => 5
                        }
                    ),
                    element(
                        'el_nps',
                        'nps',
                        'Recommend us?',
                        null,
                        new Map<String, Object>{
                            'role' => 'score',
                            'scaleMin' => 0,
                            'scaleMax' => 10
                        }
                    ),
                    element(
                        'el_plain',
                        'field',
                        'Anything else?',
                        new Map<String, Object>{ 'inputType' => 'text' },
                        null
                    )
                },
                null,
                null
            )
        );
        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            version.Id,
            payload(
                new Map<String, Object>{
                    'el_rate' => 4,
                    'el_nps' => 8,
                    'el_plain' => 'nope'
                },
                null
            )
        );
        Test.stopTest();

        Map<String, Form_Response_Answer__c> byKey = new Map<String, Form_Response_Answer__c>();
        for (Form_Response_Answer__c a : [
            SELECT Element_Key__c, Normalized_Score__c
            FROM Form_Response_Answer__c
            WHERE Form_Response__c = :res.recordId
        ]) {
            byKey.put(a.Element_Key__c, a);
        }
        System.assertEquals(
            75.00,
            byKey.get('el_rate').Normalized_Score__c,
            '4 on 1-5 = 75'
        );
        System.assertEquals(
            80.00,
            byKey.get('el_nps').Normalized_Score__c,
            '8 on 0-10 = 80'
        );
        System.assertEquals(
            null,
            byKey.get('el_plain').Normalized_Score__c,
            'no score role = null'
        );
    }

    // ----- 2b: NPS points -----

    @isTest
    static void npsPointsFollowTheThreeGroups() {
        for (Integer answer = 0; answer <= 10; answer++) {
            Decimal expected = answer >= 9 ? 100 : answer >= 7 ? 0 : -100;
            Assert.areEqual(
                expected,
                FinalSubmitService.npsPoints(answer),
                answer + ' out of 10'
            );
        }
        Assert.isNull(FinalSubmitService.npsPoints(null), 'no answer');
        Assert.isNull(FinalSubmitService.npsPoints(-1), 'below the scale');
        Assert.isNull(FinalSubmitService.npsPoints(11), 'above the scale');
    }

    @isTest
    static void npsPointsSavedForNpsQuestionsOnly() {
        Map<String, Object> score = new Map<String, Object>{
            'role' => 'score',
            'scaleMin' => 0,
            'scaleMax' => 10
        };
        Form_Version__c version = makeSurvey(
            surveySpec(
                new List<Object>{
                    element('el_fan', 'nps', 'Recommend us?', null, score),
                    element('el_ok', 'nps', 'Recommend the app?', null, score),
                    // No score settings at all: still an NPS question.
                    element(
                        'el_bare',
                        'nps',
                        'Recommend a job here?',
                        null,
                        null
                    ),
                    element(
                        'el_scale',
                        'scale',
                        'How easy was it?',
                        null,
                        score
                    )
                },
                null,
                null
            )
        );
        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            version.Id,
            payload(
                new Map<String, Object>{
                    'el_fan' => 9,
                    'el_ok' => 7,
                    'el_bare' => 6,
                    'el_scale' => 10
                },
                null
            )
        );
        Test.stopTest();

        Map<String, Decimal> points = new Map<String, Decimal>();
        for (Form_Response_Answer__c a : [
            SELECT Element_Key__c, NPS_Points__c
            FROM Form_Response_Answer__c
            WHERE Form_Response__c = :res.recordId
        ]) {
            points.put(a.Element_Key__c, a.NPS_Points__c);
        }
        Assert.areEqual(4, points.size(), 'one row per answer');
        Assert.areEqual(100, points.get('el_fan'), '9 is a promoter');
        Assert.areEqual(0, points.get('el_ok'), '7 is passive, not blank');
        Assert.areEqual(-100, points.get('el_bare'), '6 is a detractor');
        Assert.isNull(points.get('el_scale'), 'a 0-10 scale is not NPS');
    }

    // ----- 3: repeat answers carry Entry # -----

    @isTest
    static void repeatAnswersCarryEntryIndex() {
        Form_Version__c version = makeSurvey(
            surveySpec(
                new List<Object>{
                    element(
                        'el_one',
                        'field',
                        'Solo',
                        new Map<String, Object>{ 'inputType' => 'text' },
                        null
                    )
                },
                new List<Object>{
                    element(
                        'el_job',
                        'field',
                        'Job title',
                        new Map<String, Object>{ 'inputType' => 'text' },
                        null
                    )
                },
                null
            )
        );
        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            version.Id,
            payload(
                new Map<String, Object>{ 'el_one' => 'hi' },
                new Map<String, Object>{
                    'sec_rep' => new List<Object>{
                        new Map<String, Object>{ 'el_job' => 'Baker' },
                        new Map<String, Object>{ 'el_job' => 'Astronaut' }
                    }
                }
            )
        );
        Test.stopTest();

        List<Form_Response_Answer__c> jobs = [
            SELECT Text_Value__c, Entry_Index__c
            FROM Form_Response_Answer__c
            WHERE Form_Response__c = :res.recordId AND Element_Key__c = 'el_job'
            ORDER BY Entry_Index__c
        ];
        System.assertEquals(2, jobs.size(), 'two entries, two rows');
        System.assertEquals(0, jobs[0].Entry_Index__c, 'first entry index 0');
        System.assertEquals('Baker', jobs[0].Text_Value__c, 'entry 0 value');
        System.assertEquals(1, jobs[1].Entry_Index__c, 'second entry index 1');
        System.assertEquals(
            'Astronaut',
            jobs[1].Text_Value__c,
            'entry 1 value'
        );
        List<Form_Response_Answer__c> solo = [
            SELECT Entry_Index__c
            FROM Form_Response_Answer__c
            WHERE Form_Response__c = :res.recordId AND Element_Key__c = 'el_one'
        ];
        System.assertEquals(
            null,
            solo[0].Entry_Index__c,
            'non-repeat rows carry no index'
        );
    }

    // ----- 4: anonymous flag skips identity -----

    @isTest
    static void anonymousSkipsIdentity() {
        Form_Version__c version = makeSurvey(
            surveySpec(
                new List<Object>{
                    element(
                        'el_rate',
                        'rating',
                        'Rate',
                        null,
                        new Map<String, Object>{
                            'role' => 'score',
                            'scaleMin' => 1,
                            'scaleMax' => 5
                        }
                    )
                },
                null,
                new Map<String, Object>{ 'anonymous' => true }
            )
        );
        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            version.Id,
            payload(new Map<String, Object>{ 'el_rate' => 5 }, null)
        );
        Test.stopTest();

        Form_Response__c resp = [
            SELECT Submitted_By__c, IP_Address__c
            FROM Form_Response__c
            WHERE Id = :res.recordId
        ];
        System.assertEquals(
            null,
            resp.Submitted_By__c,
            'anonymous: no user link'
        );
        System.assertEquals(null, resp.IP_Address__c, 'anonymous: no IP');
    }

    // ----- 5: savepoint atomicity -----

    @isTest
    static void rollbackLeavesNothing() {
        Form_Version__c version = makeSurvey(
            surveySpec(
                new List<Object>{
                    element(
                        'el_text',
                        'field',
                        'Name',
                        new Map<String, Object>{ 'inputType' => 'text' },
                        null
                    )
                },
                null,
                null
            )
        );
        FinalSubmitService.testFailAnswerInsert = true;
        Boolean threw = false;
        Test.startTest();
        try {
            FinalSubmitController.submitForm(
                null,
                version.Id,
                payload(new Map<String, Object>{ 'el_text' => 'x' }, null)
            );
        } catch (Exception e) {
            threw = true;
        }
        Test.stopTest();
        FinalSubmitService.testFailAnswerInsert = false;

        System.assert(threw, 'injected failure surfaces');
        System.assertEquals(
            0,
            [SELECT COUNT() FROM Form_Response__c],
            'NOTHING persists — response rolled back with its answers'
        );
    }

    // ----- 6: guest posture through FinalGuestController -----

    @isTest
    static void guestSubmitStoresAnswersWithoutIdentity() {
        Form_Version__c version = makeSurvey(
            surveySpec(
                new List<Object>{
                    element(
                        'el_rate',
                        'rating',
                        'Rate',
                        null,
                        new Map<String, Object>{
                            'role' => 'score',
                            'scaleMin' => 1,
                            'scaleMax' => 5
                        }
                    )
                },
                null,
                null
            )
        );
        Id formId = [SELECT Form__c FROM Form_Version__c WHERE Id = :version.Id]
        .Form__c;
        Test.startTest();
        FinalGuestController.GuestSubmitResult res = FinalGuestController.submitGuest(
            formId,
            FinalGuestTicketTestUtil.withTicket(
                formId,
                payload(new Map<String, Object>{ 'el_rate' => 3 }, null)
            )
        );
        Test.stopTest();

        System.assertEquals(true, res.success, 'guest submit succeeds');
        System.assertEquals(1, res.childCount, 'one answer row');
        Form_Response__c resp = [
            SELECT Submitted_By__c
            FROM Form_Response__c
            LIMIT 1
        ];
        System.assertEquals(
            null,
            resp.Submitted_By__c,
            'guest: no user identity'
        );
    }

    // ----- 7: availability — closed flag gates INTERNAL submits (7-1) -----

    @isTest
    static void closedFlagBlocksInternalSubmit() {
        Form_Version__c version = makeSurvey(
            surveySpec(
                new List<Object>{
                    element(
                        'el_text',
                        'field',
                        'Name',
                        new Map<String, Object>{ 'inputType' => 'text' },
                        null
                    )
                },
                null,
                new Map<String, Object>{
                    'availability' => new Map<String, Object>{
                        'status' => 'closed',
                        'closedMessage' => 'Pencils down.'
                    }
                }
            )
        );
        Boolean threw = false;
        String message;
        Test.startTest();
        try {
            FinalSubmitController.submitForm(
                null,
                version.Id,
                payload(new Map<String, Object>{ 'el_text' => 'late' }, null)
            );
        } catch (Exception e) {
            threw = true;
            message = e.getMessage();
        }
        Test.stopTest();
        System.assert(threw, 'closed survey rejects internal submit');
        System.assertEquals(
            0,
            [SELECT COUNT() FROM Form_Response__c],
            'nothing stored'
        );
    }

    // ----- 8: availability — response cap closes guest survey (7-1) -----

    @isTest
    static void responseCapClosesGuestSurvey() {
        Form_Version__c version = makeSurvey(
            surveySpec(
                new List<Object>{
                    element(
                        'el_rate',
                        'rating',
                        'Rate',
                        null,
                        new Map<String, Object>{
                            'role' => 'score',
                            'scaleMin' => 1,
                            'scaleMax' => 5
                        }
                    )
                },
                null,
                new Map<String, Object>{
                    'availability' => new Map<String, Object>{
                        'responseCap' => 1
                    }
                }
            )
        );
        Id formId = [SELECT Form__c FROM Form_Version__c WHERE Id = :version.Id]
        .Form__c;
        Test.startTest();
        FinalGuestController.submitGuest(
            formId,
            FinalGuestTicketTestUtil.withTicket(
                formId,
                payload(new Map<String, Object>{ 'el_rate' => 4 }, null)
            )
        );
        Boolean threw = false;
        try {
            FinalGuestController.submitGuest(
                formId,
                FinalGuestTicketTestUtil.withTicket(
                    formId,
                    payload(new Map<String, Object>{ 'el_rate' => 2 }, null)
                )
            );
        } catch (Exception e) {
            threw = true;
        }
        String closedJson = FinalGuestController.getGuestSpec(formId);
        Test.stopTest();

        System.assert(threw, 'cap reached: second submit rejected');
        System.assertEquals(
            1,
            [SELECT COUNT() FROM Form_Response__c],
            'exactly cap responses'
        );
        System.assert(
            closedJson.contains('"closed":true'),
            'capped survey serves the closed screen, not the form'
        );
    }

    // ----- 9: multi-topic tags → snapshot text -----

    @isTest
    static void multiTopicWritesSnapshotText() {
        Survey_Topic__c support = new Survey_Topic__c(Name = 'Support');
        Survey_Topic__c pricing = new Survey_Topic__c(Name = 'Pricing');
        insert new List<Survey_Topic__c>{ support, pricing };

        Form_Version__c version = makeSurvey(
            surveySpec(
                new List<Object>{
                    element(
                        'el_rate',
                        'rating',
                        'Rate support pricing',
                        null,
                        new Map<String, Object>{
                            'role' => 'score',
                            'scaleMin' => 1,
                            'scaleMax' => 5,
                            'topics' => new List<Object>{
                                new Map<String, Object>{
                                    'id' => support.Id,
                                    'name' => 'Support'
                                },
                                new Map<String, Object>{
                                    'id' => pricing.Id,
                                    'name' => 'Pricing'
                                },
                                new Map<String, Object>{
                                    'id' => 'a00000000000000AAA',
                                    'name' => 'Ghost'
                                }
                            }
                        }
                    )
                },
                null,
                null
            )
        );
        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            version.Id,
            payload(new Map<String, Object>{ 'el_rate' => 4 }, null)
        );
        Test.stopTest();

        Form_Response_Answer__c ans = [
            SELECT Id, Topic_Snapshot__c
            FROM Form_Response_Answer__c
            WHERE Form_Response__c = :res.recordId
        ];
        System.assertEquals(
            'Support; Pricing; Ghost',
            ans.Topic_Snapshot__c,
            'snapshot keeps every name in order, even the unknown one; submit not failed'
        );
    }

    // ----- 9b: topics are text only; no record type beyond response + answers -----

    @isTest
    static void twoTopicsWriteSnapshotAndNothingElse() {
        Survey_Topic__c a = new Survey_Topic__c(Name = 'A');
        Survey_Topic__c b = new Survey_Topic__c(Name = 'B');
        insert new List<Survey_Topic__c>{ a, b };

        Form_Version__c version = makeSurvey(
            surveySpec(
                new List<Object>{
                    element(
                        'el_rate',
                        'rating',
                        'Rate it',
                        null,
                        new Map<String, Object>{
                            'role' => 'score',
                            'scaleMin' => 1,
                            'scaleMax' => 5,
                            'topics' => new List<Object>{
                                new Map<String, Object>{
                                    'id' => a.Id,
                                    'name' => 'A'
                                },
                                new Map<String, Object>{
                                    'id' => b.Id,
                                    'name' => 'B'
                                }
                            }
                        }
                    )
                },
                null,
                null
            )
        );
        Integer topicsBefore = [SELECT COUNT() FROM Survey_Topic__c];
        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            version.Id,
            payload(new Map<String, Object>{ 'el_rate' => 4 }, null)
        );
        Test.stopTest();

        List<Form_Response_Answer__c> answers = [
            SELECT Topic_Snapshot__c
            FROM Form_Response_Answer__c
            WHERE Form_Response__c = :res.recordId
        ];
        System.assertEquals(1, answers.size(), 'one answer row');
        System.assertEquals('A; B', answers[0].Topic_Snapshot__c);
        System.assertEquals(
            1,
            [SELECT COUNT() FROM Form_Response__c],
            'one response'
        );
        System.assertEquals(
            topicsBefore,
            [SELECT COUNT() FROM Survey_Topic__c],
            'no topic records created or changed by a submit'
        );
    }

    // ----- 10: bulk — 200 answers, one transaction -----

    @isTest
    static void bulkTwoHundredAnswers() {
        List<Object> elements = new List<Object>();
        Map<String, Object> answers = new Map<String, Object>();
        for (Integer i = 0; i < 200; i++) {
            String elId = 'el_' + i;
            elements.add(
                element(
                    elId,
                    'field',
                    'Q' + i,
                    new Map<String, Object>{ 'inputType' => 'text' },
                    null
                )
            );
            answers.put(elId, 'answer ' + i);
        }
        Form_Version__c version = makeSurvey(surveySpec(elements, null, null));
        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            version.Id,
            payload(answers, null)
        );
        Test.stopTest();
        System.assertEquals(
            200,
            res.childCount,
            'all 200 rows in one transaction'
        );
        System.assertEquals(
            200,
            [
                SELECT COUNT()
                FROM Form_Response_Answer__c
                WHERE Form_Response__c = :res.recordId
            ],
            'persisted'
        );
    }

    // ----- 11: matrix expands one row per statement (S4) -----

    @isTest
    static void matrixWritesOneRowPerStatement() {
        Form_Version__c version = makeSurvey(
            surveySpec(
                new List<Object>{
                    element(
                        'el_mx',
                        'matrix',
                        'Rate these',
                        new Map<String, Object>{
                            'rows' => new List<Object>{
                                new Map<String, Object>{
                                    'value' => 'ease',
                                    'label' => 'Easy to use'
                                },
                                new Map<String, Object>{
                                    'value' => 'speed',
                                    'label' => 'Fast support'
                                }
                            }
                        },
                        new Map<String, Object>{
                            'role' => 'score',
                            'scaleMin' => 1,
                            'scaleMax' => 4
                        }
                    )
                },
                null,
                null
            )
        );
        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            version.Id,
            JSON.serialize(
                new Map<String, Object>{
                    'answers' => new Map<String, Object>{
                        'el_mx' => new Map<String, Object>{
                            'ease' => 4,
                            'speed' => 2
                        }
                    },
                    'repeats' => new Map<String, Object>(),
                    'meta' => new Map<String, Object>()
                }
            )
        );
        Test.stopTest();
        Map<String, Form_Response_Answer__c> byKey = new Map<String, Form_Response_Answer__c>();
        for (Form_Response_Answer__c a : [
            SELECT
                Element_Key__c,
                Numeric_Value__c,
                Normalized_Score__c,
                Label_Snapshot__c
            FROM Form_Response_Answer__c
            WHERE Form_Response__c = :res.recordId
        ]) {
            byKey.put(a.Element_Key__c, a);
        }
        System.assertEquals(2, byKey.size(), 'one row per statement');
        System.assertEquals(
            4,
            byKey.get('el_mx:ease').Numeric_Value__c,
            'ease pick'
        );
        System.assertEquals(
            100.0,
            byKey.get('el_mx:ease').Normalized_Score__c,
            '4 on 1-4 = 100'
        );
        System.assertEquals(
            'Rate these — Easy to use',
            byKey.get('el_mx:ease').Label_Snapshot__c,
            'combined photocopy'
        );
        System.assertEquals(
            33.33,
            byKey.get('el_mx:speed').Normalized_Score__c,
            '2 on 1-4 = 33.33'
        );
    }

    // ----- review 2026-12-01, 9-4: only the question's own rows and scale -----

    private static Map<String, Form_Response_Answer__c> submitMatrix(
        Map<String, Object> config,
        Map<String, Object> picks
    ) {
        Form_Version__c version = makeSurvey(
            surveySpec(
                new List<Object>{
                    element('el_mx', 'matrix', 'Rate these', config, null)
                },
                null,
                null
            )
        );
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            version.Id,
            JSON.serialize(
                new Map<String, Object>{
                    'answers' => new Map<String, Object>{ 'el_mx' => picks },
                    'repeats' => new Map<String, Object>(),
                    'meta' => new Map<String, Object>()
                }
            )
        );
        Map<String, Form_Response_Answer__c> byKey = new Map<String, Form_Response_Answer__c>();
        for (Form_Response_Answer__c a : [
            SELECT Element_Key__c, Numeric_Value__c, Text_Value__c
            FROM Form_Response_Answer__c
            WHERE Form_Response__c = :res.recordId
        ]) {
            byKey.put(a.Element_Key__c, a);
        }
        return byKey;
    }

    private static List<Object> twoStatements() {
        return new List<Object>{
            new Map<String, Object>{ 'value' => 'ease', 'label' => 'Easy' },
            new Map<String, Object>{ 'value' => 'speed', 'label' => 'Fast' }
        };
    }

    @isTest
    static void matrixDropsMadeUpStatementsAndOffScalePicks() {
        Map<String, Object> picks = new Map<String, Object>{
            'ease' => 4,
            'speed' => 9999
        };
        for (Integer i = 0; i < 500; i++) {
            picks.put('junk' + i, 1);
        }
        Test.startTest();
        Map<String, Form_Response_Answer__c> byKey = submitMatrix(
            new Map<String, Object>{ 'rows' => twoStatements() },
            picks
        );
        Test.stopTest();
        System.assertEquals(
            new Set<String>{ 'el_mx:ease' },
            byKey.keySet(),
            'only a real statement on the 1-4 fallback scale is saved'
        );
        System.assertEquals(4, byKey.get('el_mx:ease').Numeric_Value__c);
    }

    @isTest
    static void matrixKeepsPicksOnItsAuthoredScale() {
        Test.startTest();
        Map<String, Form_Response_Answer__c> byKey = submitMatrix(
            new Map<String, Object>{
                'rows' => twoStatements(),
                'points' => new List<Object>{
                    new Map<String, Object>{
                        'value' => 'low',
                        'label' => 'Low'
                    },
                    new Map<String, Object>{
                        'value' => 'high',
                        'label' => 'High'
                    }
                }
            },
            new Map<String, Object>{ 'ease' => 'high', 'speed' => 'banana' }
        );
        Test.stopTest();
        System.assertEquals(
            new Set<String>{ 'el_mx:ease' },
            byKey.keySet(),
            'a pick off the authored choices is dropped'
        );
        System.assertEquals('high', byKey.get('el_mx:ease').Text_Value__c);
    }

    // ----- response language (translations PR 4) -----

    private static String surveyLang(
        Map<String, Object> languages,
        String lang
    ) {
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            surveySpec(
                new List<Object>{
                    element(
                        'el_rate',
                        'rating',
                        'Rate',
                        null,
                        new Map<String, Object>{
                            'role' => 'score',
                            'scaleMin' => 1,
                            'scaleMax' => 5
                        }
                    )
                },
                null,
                null
            )
        );
        if (languages != null) {
            spec.put('languages', languages);
        }
        Form_Version__c version = makeSurvey(JSON.serialize(spec));
        Map<String, Object> meta = new Map<String, Object>();
        if (lang != null) {
            meta.put('lang', lang);
        }
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            version.Id,
            JSON.serialize(
                new Map<String, Object>{
                    'answers' => new Map<String, Object>{ 'el_rate' => 4 },
                    'repeats' => new Map<String, Object>(),
                    'meta' => meta
                }
            )
        );
        return [
            SELECT Language__c
            FROM Form_Response__c
            WHERE Id = :res.recordId
        ]
        .Language__c;
    }

    private static Map<String, Object> langs() {
        return new Map<String, Object>{
            'default' => 'en',
            'available' => new List<Object>{ 'en', 'fr', 'fr_CA' }
        };
    }

    @isTest
    static void responseLanguageStoresOfferedCode() {
        System.assertEquals('fr', surveyLang(langs(), 'fr'));
    }

    @isTest
    static void responseLanguageNormalisesDashedCode() {
        System.assertEquals('fr_CA', surveyLang(langs(), 'fr-CA'));
    }

    @isTest
    static void responseLanguageUnofferedStoresDefault() {
        System.assertEquals('en', surveyLang(langs(), 'de'));
    }

    @isTest
    static void responseLanguageGarbageStoresDefault() {
        System.assertEquals('en', surveyLang(langs(), '<script>x'));
    }

    @isTest
    static void responseLanguageBlankWithoutLanguagesBlock() {
        System.assertEquals(null, surveyLang(null, 'fr'));
    }

    // ----- Address answers (IMPL_PLAN_ADDRESS_INPUT) -----

    private static Map<String, Object> addressElement(String id) {
        return element(
            id,
            'field',
            'Where are you?',
            new Map<String, Object>{ 'inputType' => 'address' },
            null
        );
    }

    @isTest
    static void addressAnswerStoresJsonAndReadableText() {
        Form_Version__c version = makeSurvey(
            surveySpec(
                new List<Object>{ addressElement('el_addr') },
                null,
                null
            )
        );
        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            version.Id,
            payload(
                new Map<String, Object>{
                    'el_addr' => new Map<String, Object>{
                        'street' => ' 1 Main St<b>!</b>',
                        'city' => 'Springfield',
                        'province' => 'IL',
                        'postalCode' => '62701',
                        'country' => 'United States',
                        'bogus' => 'dropped'
                    }
                },
                null
            )
        );
        Test.stopTest();

        List<Form_Response_Answer__c> rows = [
            SELECT Text_Value__c, Value_JSON__c, Selected_Options_JSON__c
            FROM Form_Response_Answer__c
            WHERE Form_Response__c = :res.recordId
        ];
        Assert.areEqual(1, rows.size(), 'one row for the address');
        Assert.areEqual(
            '1 Main St!\nSpringfield, IL 62701\nUnited States',
            rows[0].Text_Value__c
        );
        Assert.isNull(rows[0].Selected_Options_JSON__c);
        Map<String, Object> stored = (Map<String, Object>) JSON.deserializeUntyped(
            rows[0].Value_JSON__c
        );
        Assert.areEqual('1 Main St!', stored.get('street'));
        Assert.areEqual('Springfield', stored.get('city'));
        Assert.isFalse(stored.containsKey('bogus'));
    }

    @isTest
    static void emptyAddressWritesNoRow() {
        Form_Version__c version = makeSurvey(
            surveySpec(
                new List<Object>{
                    addressElement('el_addr'),
                    element(
                        'el_text',
                        'field',
                        'Name',
                        new Map<String, Object>{ 'inputType' => 'text' },
                        null
                    )
                },
                null,
                null
            )
        );
        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            version.Id,
            payload(
                new Map<String, Object>{
                    'el_addr' => new Map<String, Object>{
                        'street' => '  ',
                        'city' => ''
                    },
                    'el_text' => 'Ada'
                },
                null
            )
        );
        Test.stopTest();

        List<Form_Response_Answer__c> rows = [
            SELECT Element_Key__c
            FROM Form_Response_Answer__c
            WHERE Form_Response__c = :res.recordId
        ];
        Assert.areEqual(1, rows.size(), 'only the text answer is stored');
        Assert.areEqual('el_text', rows[0].Element_Key__c);
    }

    @isTest
    static void addressInsideARepeatStoresPerEntry() {
        Form_Version__c version = makeSurvey(
            surveySpec(
                new List<Object>{
                    element(
                        'el_text',
                        'field',
                        'Name',
                        new Map<String, Object>{ 'inputType' => 'text' },
                        null
                    )
                },
                new List<Object>{ addressElement('el_addr') },
                null
            )
        );
        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            version.Id,
            payload(
                new Map<String, Object>{ 'el_text' => 'Ada' },
                new Map<String, Object>{
                    'sec_rep' => new List<Object>{
                        new Map<String, Object>{
                            'el_addr' => new Map<String, Object>{
                                'street' => '1 A St',
                                'city' => 'Alpha',
                                'country' => 'Canada'
                            }
                        },
                        new Map<String, Object>{
                            'el_addr' => new Map<String, Object>{
                                'street' => '2 B St',
                                'city' => 'Beta',
                                'country' => 'Canada'
                            }
                        }
                    }
                }
            )
        );
        Test.stopTest();

        List<Form_Response_Answer__c> rows = [
            SELECT Entry_Index__c, Value_JSON__c, Text_Value__c
            FROM Form_Response_Answer__c
            WHERE
                Form_Response__c = :res.recordId
                AND Element_Key__c = 'el_addr'
            ORDER BY Entry_Index__c
        ];
        Assert.areEqual(2, rows.size(), 'one row per entry');
        Assert.areEqual(0, rows[0].Entry_Index__c);
        Assert.areEqual(1, rows[1].Entry_Index__c);
        Assert.isTrue(rows[1].Text_Value__c.startsWith('2 B St'));
        Assert.isTrue(rows[1].Value_JSON__c.contains('Beta'));
    }
}
