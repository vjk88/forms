/**
 * Freeform submit (FREEFORM_SPEC F1, slice S5).
 *
 * The promises under test are the ones a report depends on: the SAME question
 * always stores the same way, a value that will not convert is kept and
 * flagged rather than dropped, a retried submit stores one submission, and a
 * response limit cannot be walked past.
 */
@IsTest
private class FinalFreeformSubmitTest {
    private static Id versionId;
    private static Id formId;

    /** A freeform version carrying one question of every storage shape. */
    private static Map<String, Object> makeForm(
        List<Object> elements,
        Map<String, Object> settings
    ) {
        Form__c form = new Form__c(
            Name = 'Freeform submit test',
            Form_Type__c = 'Freeform'
        );
        insert form;
        formId = form.Id;
        Map<String, Object> spec = new Map<String, Object>{
            'specVersion' => 1,
            'form' => new Map<String, Object>{
                'id' => form.Id,
                'name' => form.Name,
                'type' => 'freeform'
            },
            'layout' => new Map<String, Object>{ 'type' => 'scroll' },
            'settings' => settings == null
                ? new Map<String, Object>()
                : settings,
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'pg_1',
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 'sec_1',
                            'elements' => elements
                        }
                    }
                }
            }
        };
        Form_Version__c version = new Form_Version__c(
            Form__c = form.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Spec_JSON__c = JSON.serialize(spec),
            Engine_Version__c = 1
        );
        insert version;
        versionId = version.Id;
        return spec;
    }

    private static Map<String, Object> question(
        String elId,
        String elType,
        String label,
        Map<String, Object> config
    ) {
        return new Map<String, Object>{
            'id' => elId,
            'type' => elType,
            'label' => label,
            'config' => config == null ? new Map<String, Object>() : config
        };
    }

    private static Map<String, Object> payload(
        Map<String, Object> answers,
        String key
    ) {
        Map<String, Object> meta = new Map<String, Object>{
            'sessionId' => 'sess-1'
        };
        if (key != null) {
            meta.put('submissionKey', key);
        }
        return new Map<String, Object>{ 'answers' => answers, 'meta' => meta };
    }

    private static Map<String, Form_Submission_Answer__c> answersByKey(
        Id submissionId
    ) {
        Map<String, Form_Submission_Answer__c> out = new Map<String, Form_Submission_Answer__c>();
        for (Form_Submission_Answer__c a : [
            SELECT
                Element_Key__c,
                Label_Snapshot__c,
                Answer_Type__c,
                Value_Unparsed__c,
                Text_Value__c,
                Numeric_Value__c,
                Boolean_Value__c,
                Date_Value__c,
                Selected_Options_JSON__c
            FROM Form_Submission_Answer__c
            WHERE Form_Submission__c = :submissionId
        ]) {
            out.put(a.Element_Key__c, a);
        }
        return out;
    }

    private static List<Map<String, Object>> answerBudgetFixture() {
        Map<String, Object> spec = makeForm(
            new List<Object>{
                question('el_flat', 'field', 'Outside the groups', null),
                question(
                    'el_matrix',
                    'matrix',
                    'Two statements',
                    new Map<String, Object>{
                        'rows' => new List<Object>{
                            new Map<String, Object>{ 'value' => 'first' },
                            new Map<String, Object>{ 'value' => 'second' }
                        }
                    }
                )
            },
            null
        );
        Map<String, Object> page = (Map<String, Object>) ((List<Object>) spec.get(
            'pages'
        ))[0];
        List<Object> sections = (List<Object>) page.get('sections');
        Map<String, Object> repeats = new Map<String, Object>();
        for (Integer groupIndex = 0; groupIndex < 3; groupIndex++) {
            String sectionId = 'sec_repeat_' + groupIndex;
            String elementId = 'el_repeat_' + groupIndex;
            sections.add(
                new Map<String, Object>{
                    'id' => sectionId,
                    'repeat' => new Map<String, Object>{
                        'min' => 0,
                        'max' => 50
                    },
                    'elements' => new List<Object>{
                        question(elementId, 'field', 'In the group', null)
                    }
                }
            );
            List<Object> entries = new List<Object>();
            for (Integer entry = 0; entry < 50; entry++) {
                entries.add(new Map<String, Object>{ elementId => 'Present' });
            }
            repeats.put(sectionId, entries);
        }
        Map<String, Object> request = payload(
            new Map<String, Object>{
                'el_flat' => 'Present',
                'el_matrix' => new Map<String, Object>{
                    'first' => 1,
                    'second' => 2,
                    'not_a_statement' => 3
                }
            },
            'answer-budget'
        );
        request.put('repeats', repeats);
        return new List<Map<String, Object>>{ spec, request };
    }

    @IsTest
    static void countsOnlyRowsThatWillBeStoredAtTheBudget() {
        List<Map<String, Object>> fixture = answerBudgetFixture();
        Integer expectedRows = 3 * 50 + 1 + 2;
        FinalSubmitService.groupRowBudget = expectedRows;

        Test.startTest();
        FinalSubmitService.SubmitOutcome submitted = FinalSubmitService.run(
            fixture[0],
            fixture[1],
            versionId,
            FinalSubmitService.Posture.INTERNAL
        );
        Test.stopTest();

        Assert.areEqual(
            expectedRows,
            submitted.childCount,
            'Three groups, one flat answer, and two matrix rows should fit'
        );
    }

    @IsTest
    static void rollsBackWhenActualRowsExceedTheBudget() {
        List<Map<String, Object>> fixture = answerBudgetFixture();
        FinalSubmitService.groupRowBudget = 3 * 50 + 1;

        Test.startTest();
        try {
            FinalSubmitService.run(
                fixture[0],
                fixture[1],
                versionId,
                FinalSubmitService.Posture.INTERNAL
            );
            Assert.fail(
                'The second matrix row should put the total over budget'
            );
        } catch (AuraHandledException e) {
            Assert.areEqual(
                'This response has too many entries. Remove some and try again.',
                e.getMessage(),
                'The respondent should receive the entry budget message'
            );
        }
        Test.stopTest();

        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Form_Submission__c WHERE Form__c = :formId],
            'The parent submission should roll back with its answers'
        );
    }

    @IsTest
    static void storesVisibilitySnapshotForTheSubmissionReader() {
        Map<String, Object> spec = makeForm(
            new List<Object>{
                question('el_shown', 'field', 'Shown', null),
                question('el_hidden', 'field', 'Hidden', null)
            },
            null
        );
        Map<String, Object> request = payload(
            new Map<String, Object>(),
            'key-visibility'
        );
        Map<String, Object> snapshot = new Map<String, Object>{
            'shown' => new List<Object>{ 'el_shown' },
            'repeats' => new Map<String, Object>()
        };
        ((Map<String, Object>) request.get('meta'))
            .put('questionVisibility', snapshot);

        Test.startTest();
        FinalSubmitService.SubmitOutcome submitted = FinalSubmitService.run(
            spec,
            request,
            versionId,
            FinalSubmitService.Posture.INTERNAL
        );
        Test.stopTest();

        Map<String, Object> read = FinalSubmissionController.getSubmission(
            submitted.recordId
        );
        Map<String, Object> stored = (Map<String, Object>) JSON.deserializeUntyped(
            (String) read.get('questionVisibilityJson')
        );
        Assert.areEqual(
            snapshot,
            stored,
            'the reader gets visibility for questions without answers'
        );
    }

    @IsTest
    static void storesEachAnswerUnderItsPublishedType() {
        Map<String, Object> spec = makeForm(
            new List<Object>{
                question(
                    'el_email',
                    'field',
                    'Your email',
                    new Map<String, Object>{ 'inputType' => 'email' }
                ),
                question(
                    'el_phone',
                    'field',
                    'Phone',
                    new Map<String, Object>{ 'inputType' => 'phone' }
                ),
                question(
                    'el_when',
                    'field',
                    'When',
                    new Map<String, Object>{ 'inputType' => 'date' }
                ),
                question(
                    'el_many',
                    'field',
                    'Pick some',
                    new Map<String, Object>{
                        'inputType' => 'picklist',
                        'renderAs' => 'Checkbox_Group'
                    }
                ),
                question(
                    'el_one',
                    'field',
                    'Pick one',
                    new Map<String, Object>{
                        'inputType' => 'picklist',
                        'renderAs' => 'Dropdown'
                    }
                ),
                question('el_yes', 'yesNo', 'Subscribed?', null),
                question('el_score', 'nps', 'Recommend us?', null)
            },
            null
        );

        Test.startTest();
        FinalSubmitService.SubmitOutcome out = FinalSubmitService.run(
            spec,
            payload(
                new Map<String, Object>{
                    'el_email' => 'a@b.com',
                    'el_phone' => '+44 20 7946 0000',
                    'el_when' => '2026-09-19',
                    'el_many' => new List<Object>{ 'x', 'y' },
                    'el_one' => 'x',
                    'el_yes' => false,
                    'el_score' => 9
                },
                'key-types'
            ),
            versionId,
            FinalSubmitService.Posture.INTERNAL
        );
        Test.stopTest();

        Assert.isNotNull(out.recordId, 'submission stored');
        Map<String, Form_Submission_Answer__c> rows = answersByKey(
            out.recordId
        );
        Assert.areEqual(7, rows.size(), 'one row per answered question');

        Assert.areEqual('Email', rows.get('el_email').Answer_Type__c, 'email');
        Assert.areEqual(
            'a@b.com',
            rows.get('el_email').Text_Value__c,
            'email text'
        );
        Assert.areEqual('Phone', rows.get('el_phone').Answer_Type__c, 'phone');
        Assert.areEqual('Date', rows.get('el_when').Answer_Type__c, 'date');
        Assert.areEqual(
            Date.newInstance(2026, 9, 19),
            rows.get('el_when').Date_Value__c,
            'date column'
        );
        Assert.areEqual(
            'Options',
            rows.get('el_many').Answer_Type__c,
            'multi choice'
        );
        Assert.isTrue(
            rows.get('el_many').Selected_Options_JSON__c.contains('"y"'),
            'options json'
        );
        Assert.areEqual(
            'Choice',
            rows.get('el_one').Answer_Type__c,
            'single choice'
        );
        Assert.areEqual(
            'Number',
            rows.get('el_score').Answer_Type__c,
            'nps is a number'
        );
        Assert.areEqual(
            9,
            rows.get('el_score').Numeric_Value__c,
            'score column'
        );

        // Boolean false is an ANSWER, not an absence - and Answer_Type__c is
        // what makes the ticked/unticked column meaningful.
        Assert.areEqual('Boolean', rows.get('el_yes').Answer_Type__c, 'yes/no');
        Assert.areEqual(
            false,
            rows.get('el_yes').Boolean_Value__c,
            'false is stored'
        );

        // and the question wording as submitted
        Assert.areEqual(
            'Your email',
            rows.get('el_email').Label_Snapshot__c,
            'label snapshot'
        );
    }

    @IsTest
    static void storesTheSameWayWhateverShapeTheJsonUsed() {
        Map<String, Object> spec = makeForm(
            new List<Object>{
                question(
                    'el_n',
                    'field',
                    'How many',
                    new Map<String, Object>{ 'inputType' => 'number' }
                )
            },
            null
        );
        FinalSubmitService.SubmitOutcome asNumber = FinalSubmitService.run(
            spec,
            payload(new Map<String, Object>{ 'el_n' => 42 }, 'k-num'),
            versionId,
            FinalSubmitService.Posture.INTERNAL
        );
        FinalSubmitService.SubmitOutcome asString = FinalSubmitService.run(
            spec,
            payload(new Map<String, Object>{ 'el_n' => '42' }, 'k-str'),
            versionId,
            FinalSubmitService.Posture.INTERNAL
        );
        Assert.areEqual(
            42,
            answersByKey(asNumber.recordId).get('el_n').Numeric_Value__c,
            'number payload'
        );
        Assert.areEqual(
            42,
            answersByKey(asString.recordId).get('el_n').Numeric_Value__c,
            'string payload stores identically'
        );
    }

    @IsTest
    static void keepsAValueItCannotConvertAndSaysSo() {
        Map<String, Object> spec = makeForm(
            new List<Object>{
                question(
                    'el_n',
                    'field',
                    'How many',
                    new Map<String, Object>{ 'inputType' => 'number' }
                )
            },
            null
        );
        FinalSubmitService.SubmitOutcome out = FinalSubmitService.run(
            spec,
            payload(new Map<String, Object>{ 'el_n' => 'about ten' }, 'k-bad'),
            versionId,
            FinalSubmitService.Posture.INTERNAL
        );
        Form_Submission_Answer__c row = answersByKey(out.recordId).get('el_n');
        Assert.areEqual('Number', row.Answer_Type__c, 'declared type kept');
        Assert.isNull(row.Numeric_Value__c, 'no number stored');
        Assert.areEqual('about ten', row.Text_Value__c, 'raw value kept');
        Assert.isTrue(row.Value_Unparsed__c, 'and flagged as not converted');
    }

    @IsTest
    static void aRetriedSubmitStoresOneSubmission() {
        Map<String, Object> spec = makeForm(
            new List<Object>{ question('el_t', 'field', 'Anything', null) },
            null
        );
        Map<String, Object> same = payload(
            new Map<String, Object>{ 'el_t' => 'hello' },
            'key-retry'
        );

        Test.startTest();
        FinalSubmitService.SubmitOutcome first = FinalSubmitService.run(
            spec,
            same,
            versionId,
            FinalSubmitService.Posture.INTERNAL
        );
        // the browser never saw the first answer and sends it again
        FinalSubmitService.SubmitOutcome retry = FinalSubmitService.run(
            spec,
            same,
            versionId,
            FinalSubmitService.Posture.INTERNAL
        );
        Test.stopTest();

        Assert.areEqual(
            first.recordId,
            retry.recordId,
            'the retry returns the submission already stored'
        );
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Form_Submission__c WHERE Form__c = :formId],
            'exactly one submission'
        );
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM Form_Submission_Answer__c
                WHERE Form_Submission__c = :first.recordId
            ],
            'answers were not doubled'
        );
    }

    @IsTest
    static void signedInRetryAfterRepublishOnlyConfirmsOriginalAttempt() {
        Map<String, Object> spec = makeForm(
            new List<Object>{ question('el_t', 'field', 'Anything', null) },
            null
        );
        update new Form__c(Id = formId, Status__c = 'Published');
        String original = JSON.serialize(
            payload(new Map<String, Object>{ 'el_t' => 'March' }, 'retry')
        );
        Test.startTest();
        Id saved = FinalSubmitController.submitForm(formId, versionId, original)
            .recordId;
        update new Form_Version__c(Id = versionId, Status__c = 'Archived');
        insert new Form_Version__c(
            Form__c = formId,
            Version_Number__c = 2,
            Status__c = 'Published',
            Spec_JSON__c = JSON.serialize(spec),
            Engine_Version__c = 1
        );
        Id confirmed = FinalSubmitController.submitForm(
                formId,
                versionId,
                original
            )
            .recordId;
        Boolean refused = false;
        try {
            FinalSubmitController.submitForm(
                formId,
                versionId,
                original.replace('retry', 'fresh')
            );
        } catch (AuraHandledException e) {
            refused = true;
        }
        Test.stopTest();
        Assert.isNotNull(saved, 'The first submit saved a response');
        Assert.areEqual(saved, confirmed, 'Confirm the original after publish');
        Assert.isTrue(refused, 'A new attempt cannot use the archived version');
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Form_Submission__c WHERE Form__c = :formId],
            'Exactly one response'
        );
    }

    @IsTest
    static void editsAfterLostConfirmationAreNotAcknowledged() {
        Map<String, Object> spec = makeForm(
            new List<Object>{ question('el_t', 'field', 'Anything', null) },
            null
        );
        Test.startTest();
        FinalSubmitService.run(
            spec,
            payload(new Map<String, Object>{ 'el_t' => 'March' }, 'retry'),
            versionId,
            FinalSubmitService.Posture.INTERNAL
        );
        try {
            FinalSubmitService.run(
                spec,
                payload(new Map<String, Object>{ 'el_t' => 'April' }, 'retry'),
                versionId,
                FinalSubmitService.Posture.INTERNAL
            );
            Assert.fail('An edited retry cannot confirm April');
        } catch (AuraHandledException e) {
            Assert.isTrue(
                e.getMessage().contains('already saved'),
                'Explain the earlier save'
            );
        }
        Test.stopTest();
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Form_Submission__c WHERE Form__c = :formId],
            'No duplicate'
        );
    }

    @IsTest
    static void aFreshFormGetsItsOwnSubmission() {
        Map<String, Object> spec = makeForm(
            new List<Object>{ question('el_t', 'field', 'Anything', null) },
            null
        );
        FinalSubmitService.run(
            spec,
            payload(new Map<String, Object>{ 'el_t' => 'one' }, 'k-1'),
            versionId,
            FinalSubmitService.Posture.INTERNAL
        );
        FinalSubmitService.run(
            spec,
            payload(new Map<String, Object>{ 'el_t' => 'one' }, 'k-2'),
            versionId,
            FinalSubmitService.Posture.INTERNAL
        );
        Assert.areEqual(
            2,
            [SELECT COUNT() FROM Form_Submission__c WHERE Form__c = :formId],
            'Identical answers with different keys are independent submissions'
        );
    }

    @IsTest
    static void aGuestSubmitStampsNoUser() {
        Map<String, Object> spec = makeForm(
            new List<Object>{ question('el_t', 'field', 'Anything', null) },
            null
        );
        FinalSubmitService.SubmitOutcome out = FinalSubmitService.run(
            spec,
            payload(new Map<String, Object>{ 'el_t' => 'hi' }, 'k-guest'),
            versionId,
            FinalSubmitService.Posture.GUEST
        );
        Form_Submission__c stored = [
            SELECT Submitted_By__c, Form__c, Form_Version__c, Session_Id__c
            FROM Form_Submission__c
            WHERE Id = :out.recordId
        ];
        Assert.isNull(stored.Submitted_By__c, 'guests stamp no user');
        Assert.areEqual(formId, stored.Form__c, 'form stamped from the server');
        Assert.areEqual(
            versionId,
            stored.Form_Version__c,
            'version stamped from the server'
        );
    }

    @IsTest
    static void aResponseLimitCloses() {
        Map<String, Object> spec = makeForm(
            new List<Object>{ question('el_t', 'field', 'Anything', null) },
            new Map<String, Object>{
                'availability' => new Map<String, Object>{
                    'responseCap' => 1,
                    'closedMessage' => 'That is enough, thank you.'
                }
            }
        );
        FinalSubmitService.run(
            spec,
            payload(new Map<String, Object>{ 'el_t' => 'first' }, 'cap-1'),
            versionId,
            FinalSubmitService.Posture.INTERNAL
        );
        Boolean refused = false;
        try {
            FinalSubmitService.run(
                spec,
                payload(new Map<String, Object>{ 'el_t' => 'second' }, 'cap-2'),
                versionId,
                FinalSubmitService.Posture.INTERNAL
            );
        } catch (AuraHandledException e) {
            refused = true;
        }
        Assert.isTrue(refused, 'the limit holds');
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Form_Submission__c WHERE Form__c = :formId],
            'and nothing extra was stored'
        );
    }

    @IsTest
    static void skippedQuestionsStoreNoRowButFalseDoes() {
        Map<String, Object> spec = makeForm(
            new List<Object>{
                question('el_skipped', 'field', 'Skipped', null),
                question('el_blank', 'field', 'Blank', null),
                question('el_no', 'yesNo', 'No?', null)
            },
            null
        );
        FinalSubmitService.SubmitOutcome out = FinalSubmitService.run(
            spec,
            payload(
                new Map<String, Object>{ 'el_blank' => '', 'el_no' => false },
                'k-blank'
            ),
            versionId,
            FinalSubmitService.Posture.INTERNAL
        );
        Map<String, Form_Submission_Answer__c> rows = answersByKey(
            out.recordId
        );
        Assert.areEqual(1, rows.size(), 'only the false answer is a row');
        Assert.isTrue(rows.containsKey('el_no'), 'and it is the yes/no one');
    }

    /**
     * A key minted for one form must never answer another form's submit.
     *
     * The viewer is reused in place when it switches forms, and it used to
     * carry the key across. Matching on the key alone then handed form B's
     * submit form A's submission and called it success - B's answers were
     * never stored, and nothing anywhere said so. Failing loudly is the fix
     * the browser-side reset makes unreachable in practice.
     */
    @IsTest
    static void aKeyFromAnotherFormIsNotMistakenForARetry() {
        Map<String, Object> specA = makeForm(
            new List<Object>{ question('el_t', 'field', 'Anything', null) },
            null
        );
        Id formA = formId;
        FinalSubmitService.SubmitOutcome first = FinalSubmitService.run(
            specA,
            payload(new Map<String, Object>{ 'el_t' => 'for A' }, 'shared-key'),
            versionId,
            FinalSubmitService.Posture.INTERNAL
        );

        Map<String, Object> specB = makeForm(
            new List<Object>{ question('el_t', 'field', 'Anything', null) },
            null
        );
        Id formB = formId;
        Boolean refused = false;
        try {
            FinalSubmitService.run(
                specB,
                payload(
                    new Map<String, Object>{ 'el_t' => 'for B' },
                    'shared-key'
                ),
                versionId,
                FinalSubmitService.Posture.INTERNAL
            );
        } catch (AuraHandledException e) {
            refused = true;
        }

        Assert.isTrue(
            refused,
            'B is told its answers were not saved, rather than told they were'
        );
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Form_Submission__c WHERE Form__c = :formB],
            'and form B has no submission of its own'
        );
        Assert.areEqual(
            first.recordId,
            [SELECT Id FROM Form_Submission__c WHERE Form__c = :formA].Id,
            'while form A keeps the one it earned'
        );
    }

    // ----- response language (translations PR 4) -----

    private static String freeformLang(
        Map<String, Object> languages,
        String lang
    ) {
        Map<String, Object> spec = makeForm(
            new List<Object>{
                question(
                    'el_name',
                    'field',
                    'Name',
                    new Map<String, Object>{ 'inputType' => 'text' }
                )
            },
            null
        );
        if (languages != null) {
            spec.put('languages', languages);
        }
        Map<String, Object> p = payload(
            new Map<String, Object>{ 'el_name' => 'Ada' },
            'key-lang'
        );
        if (lang != null) {
            ((Map<String, Object>) p.get('meta')).put('lang', lang);
        }
        FinalSubmitService.SubmitOutcome out = FinalSubmitService.run(
            spec,
            p,
            versionId,
            FinalSubmitService.Posture.INTERNAL
        );
        return [
            SELECT Language__c
            FROM Form_Submission__c
            WHERE Id = :out.recordId
        ]
        .Language__c;
    }

    private static Map<String, Object> langs() {
        return new Map<String, Object>{
            'default' => 'en',
            'available' => new List<Object>{ 'en', 'fr', 'fr_CA' }
        };
    }

    @IsTest
    static void responseLanguageStoresOfferedCode() {
        Assert.areEqual('fr', freeformLang(langs(), 'fr'));
    }

    @IsTest
    static void responseLanguageNormalisesDashedCode() {
        Assert.areEqual('fr_CA', freeformLang(langs(), 'fr-CA'));
    }

    @IsTest
    static void responseLanguageUnofferedStoresDefault() {
        Assert.areEqual('en', freeformLang(langs(), 'de'));
    }

    @IsTest
    static void responseLanguageGarbageStoresDefault() {
        Assert.areEqual('en', freeformLang(langs(), '<script>x'));
    }

    @IsTest
    static void responseLanguageBlankWithoutLanguagesBlock() {
        Assert.isNull(freeformLang(null, 'fr'));
    }

    // ----- Address answers (IMPL_PLAN_ADDRESS_INPUT) -----

    @IsTest
    static void addressAnswerStoresAsAddressType() {
        Map<String, Object> spec = makeForm(
            new List<Object>{
                question(
                    'el_addr',
                    'field',
                    'Shipping address',
                    new Map<String, Object>{ 'inputType' => 'Address' }
                )
            },
            null
        );
        FinalSubmitService.SubmitOutcome out = FinalSubmitService.run(
            spec,
            payload(
                new Map<String, Object>{
                    'el_addr' => new Map<String, Object>{
                        'street' => '1 Main St',
                        'city' => 'Springfield',
                        'postalCode' => '62701',
                        'country' => 'United States',
                        'latitude' => 39.78,
                        'longitude' => '-89.65'
                    }
                },
                'key-addr'
            ),
            versionId,
            FinalSubmitService.Posture.INTERNAL
        );

        Assert.isNotNull(out.recordId, 'submission stored');
        Form_Submission_Answer__c row = answersByKey(out.recordId)
            .get('el_addr');
        Assert.isNotNull(row, 'address row');
        Assert.areEqual('Address', row.Answer_Type__c);
        Assert.areEqual(
            '1 Main St\nSpringfield 62701\nUnited States',
            row.Text_Value__c
        );
        Form_Submission_Answer__c full = [
            SELECT Value_JSON__c
            FROM Form_Submission_Answer__c
            WHERE Id = :row.Id
        ];
        Map<String, Object> stored = (Map<String, Object>) JSON.deserializeUntyped(
            full.Value_JSON__c
        );
        Assert.areEqual('Springfield', stored.get('city'));
        Assert.areEqual(
            Decimal.valueOf('39.78'),
            Decimal.valueOf(String.valueOf(stored.get('latitude')))
        );
        Assert.areEqual(
            Decimal.valueOf('-89.65'),
            Decimal.valueOf(String.valueOf(stored.get('longitude')))
        );
    }

    @IsTest
    static void emptyAddressWritesNoRowOnFreeform() {
        Map<String, Object> spec = makeForm(
            new List<Object>{
                question(
                    'el_addr',
                    'field',
                    'Shipping address',
                    new Map<String, Object>{ 'inputType' => 'address' }
                ),
                question(
                    'el_name',
                    'field',
                    'Name',
                    new Map<String, Object>{ 'inputType' => 'text' }
                )
            },
            null
        );
        FinalSubmitService.SubmitOutcome out = FinalSubmitService.run(
            spec,
            payload(
                new Map<String, Object>{
                    'el_addr' => new Map<String, Object>{
                        'street' => '',
                        'country' => ' '
                    },
                    'el_name' => 'Ada'
                },
                'key-addr-empty'
            ),
            versionId,
            FinalSubmitService.Posture.INTERNAL
        );

        Map<String, Form_Submission_Answer__c> rows = answersByKey(
            out.recordId
        );
        Assert.areEqual(1, rows.size(), 'only the name is stored');
        Assert.isTrue(rows.containsKey('el_name'));
    }
}
