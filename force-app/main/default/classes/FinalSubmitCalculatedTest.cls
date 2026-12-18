/**
 * #78 calculated answers at submit (CALCULATED_ANSWERS_SPEC §5, §10).
 *
 * The promises under test: the server works every formula out from the
 * PUBLISHED element, the browser's values are never read, a formula the
 * browser did not list as in play saves nothing, an error is saved as an
 * error row (and spreads to formulas that read it), and each result type
 * lands in the right typed column.
 */
@IsTest
private class FinalSubmitCalculatedTest {
    private static Id versionId;

    // ------------------------------------------------------------ builders

    private static Map<String, Object> field(
        String id,
        String label,
        String inputType,
        String name
    ) {
        return new Map<String, Object>{
            'id' => id,
            'type' => 'field',
            'label' => label,
            'formulaName' => name,
            'config' => new Map<String, Object>{ 'inputType' => inputType }
        };
    }

    private static Map<String, Object> formula(
        String id,
        String label,
        String text,
        String resultType,
        Boolean shown
    ) {
        return new Map<String, Object>{
            'id' => id,
            'type' => 'formula',
            'label' => label,
            'formulaName' => label.replace(' ', '_'),
            'config' => new Map<String, Object>{
                'resultType' => resultType,
                'decimals' => 2,
                'blanks' => 'zero',
                'formula' => text,
                'showOnForm' => shown
            }
        };
    }

    /** Compiles at "publish" and stores a Published version; returns the spec. */
    private static Map<String, Object> makeForm(
        String formType,
        List<Object> elements
    ) {
        Form__c form = new Form__c(
            Name = 'Calc submit test',
            Form_Type__c = formType,
            Status__c = 'Published',
            Is_Public__c = true
        );
        insert form;
        Map<String, Object> spec = new Map<String, Object>{
            'specVersion' => 1,
            'form' => new Map<String, Object>{
                'id' => form.Id,
                'name' => form.Name,
                'type' => formType.toLowerCase()
            },
            'layout' => new Map<String, Object>{ 'type' => 'scroll' },
            'settings' => new Map<String, Object>(),
            'resolved' => new Map<String, Object>{
                'tokens' => new Map<String, Object>{ 'accent' => '#000000' }
            },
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
        FinalFormulaSpec.compileForPublish(spec);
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

    private static List<Object> orderFormElements() {
        return new List<Object>{
            field('el_qty', 'Qty', 'number', 'Qty'),
            field('el_type', 'Ticket type', 'picklist', 'Ticket_type'),
            formula(
                'el_price',
                'Price',
                'IF(ISPICKVAL({!el_type}, "VIP"), 120, 45)',
                'currency',
                false
            ),
            formula(
                'el_total',
                'Total',
                '{!el_qty} * {!el_price}',
                'currency',
                true
            )
        };
    }

    private static Map<String, Object> payloadOf(
        Map<String, Object> answers,
        Map<String, Object> calculated
    ) {
        return new Map<String, Object>{
            'answers' => answers,
            'calculated' => calculated,
            'meta' => new Map<String, Object>{ 'sessionId' => 'sess-1' }
        };
    }

    private static Map<String, Object> inPlay(List<String> ids) {
        Map<String, Object> out = new Map<String, Object>();
        for (String id : ids) {
            out.put(id, 1); // the browser's value: wrong on purpose
        }
        return out;
    }

    private static Id submitFreeform(
        Map<String, Object> spec,
        Map<String, Object> answers,
        List<String> calculated
    ) {
        FinalSubmitService.SubmitOutcome out = FinalSubmitService.run(
            spec,
            payloadOf(answers, inPlay(calculated)),
            versionId,
            FinalSubmitService.Posture.INTERNAL
        );
        Assert.isNotNull(out.recordId, 'submission stored');
        return out.recordId;
    }

    private static Map<String, Form_Submission_Answer__c> rowsOf(
        Id submissionId
    ) {
        Map<String, Form_Submission_Answer__c> out = new Map<String, Form_Submission_Answer__c>();
        for (Form_Submission_Answer__c a : [
            SELECT
                Element_Key__c,
                Label_Snapshot__c,
                Answer_Type__c,
                Text_Value__c,
                Numeric_Value__c,
                Boolean_Value__c,
                Date_Value__c,
                Value_JSON__c,
                Value_Unparsed__c
            FROM Form_Submission_Answer__c
            WHERE Form_Submission__c = :submissionId
        ]) {
            out.put(a.Element_Key__c, a);
        }
        return out;
    }

    private static Map<String, Object> orderAnswers() {
        return new Map<String, Object>{ 'el_qty' => 3, 'el_type' => 'VIP' };
    }

    // ------------------------------------------------------------ freeform

    @IsTest
    static void freeformSavesServerValuesNotTheBrowsers() {
        Map<String, Object> spec = makeForm('Freeform', orderFormElements());

        Test.startTest();
        Id sub = submitFreeform(
            spec,
            orderAnswers(),
            new List<String>{ 'el_price', 'el_total' }
        );
        Test.stopTest();

        Map<String, Form_Submission_Answer__c> rows = rowsOf(sub);
        Assert.areEqual(4, rows.size(), 'qty, type, price, total');
        Assert.areEqual(
            120,
            rows.get('el_price').Numeric_Value__c,
            'helper formula worked out by the server'
        );
        Assert.areEqual(
            360,
            rows.get('el_total').Numeric_Value__c,
            'total reads the helper (compiled order)'
        );
        Assert.areEqual('Number', rows.get('el_total').Answer_Type__c, 'type');
        Assert.areEqual('Number', rows.get('el_price').Answer_Type__c, 'type');
        Assert.areEqual(
            'Total',
            rows.get('el_total').Label_Snapshot__c,
            'label snapshot'
        );
        Assert.areEqual(
            'Price',
            rows.get('el_price').Label_Snapshot__c,
            'label snapshot'
        );
    }

    @IsTest
    static void freeformRetryRejectsRemovedCalculatedQuestion() {
        makeForm('Freeform', orderFormElements());
        Map<String, Object> calculations = inPlay(
            new List<String>{ 'el_price', 'el_total' }
        );
        Test.startTest();
        Id saved = sendAttempt(calculations);
        Assert.areEqual(
            saved,
            sendAttempt(
                new Map<String, Object>{ 'el_total' => null, 'el_price' => 999 }
            ),
            'Reordering IDs and changing browser-computed values must still match'
        );
        calculations.remove('el_total');
        assertChangedAttempt(calculations);
        Test.stopTest();
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM Form_Submission__c
                WHERE Form_Version__c = :versionId
            ],
            'One submission'
        );
        Assert.areEqual(
            360,
            rowsOf(saved).get('el_total').Numeric_Value__c,
            'Original server total is preserved'
        );
    }

    @IsTest
    static void surveyRetryRejectsAddedCalculatedQuestion() {
        makeForm('Survey', orderFormElements());
        Map<String, Object> calculations = inPlay(
            new List<String>{ 'el_price' }
        );
        Test.startTest();
        Id saved = sendAttempt(calculations);
        calculations.put('el_total', null);
        assertChangedAttempt(calculations);
        Test.stopTest();
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM Form_Response__c
                WHERE Form_Version__c = :versionId
            ],
            'One survey response'
        );
        Assert.areEqual(
            0,
            [
                SELECT COUNT()
                FROM Form_Response_Answer__c
                WHERE Form_Response__c = :saved AND Element_Key__c = 'el_total'
            ],
            'No new calculated row'
        );
    }

    private static Id sendAttempt(Map<String, Object> calculations) {
        Map<String, Object> body = payloadOf(orderAnswers(), calculations);
        ((Map<String, Object>) body.get('meta'))
            .put('submissionKey', 'calc-retry');
        return FinalSubmitController.submitForm(
                null,
                versionId,
                JSON.serialize(body)
            )
            .recordId;
    }

    private static void assertChangedAttempt(Map<String, Object> calculations) {
        try {
            sendAttempt(calculations);
            Assert.fail(
                'A changed set of calculated questions cannot be confirmed'
            );
        } catch (AuraHandledException e) {
            Assert.isTrue(
                e.getMessage().contains('already saved'),
                'Explain the first save'
            );
        }
    }

    @IsTest
    static void aClaimedAnswerForAFormulaIsIgnored() {
        Map<String, Object> spec = makeForm('Freeform', orderFormElements());
        Map<String, Object> answers = orderAnswers();
        answers.put('el_total', 999);
        answers.put('el_price', 1);

        Test.startTest();
        Id sub = submitFreeform(
            spec,
            answers,
            new List<String>{ 'el_price', 'el_total' }
        );
        Test.stopTest();

        Map<String, Form_Submission_Answer__c> rows = rowsOf(sub);
        Assert.areEqual(4, rows.size(), 'no duplicate rows');
        Assert.areEqual(
            360,
            rows.get('el_total').Numeric_Value__c,
            'claimed 999 ignored'
        );
        Assert.areEqual(
            120,
            rows.get('el_price').Numeric_Value__c,
            'claimed 1 for the helper ignored by its reader too'
        );
    }

    @IsTest
    static void aFormulaNotInPlaySavesNoRow() {
        Map<String, Object> spec = makeForm('Freeform', orderFormElements());

        Test.startTest();
        Id sub = submitFreeform(
            spec,
            orderAnswers(),
            new List<String>{ 'el_price' }
        );
        Test.stopTest();

        Map<String, Form_Submission_Answer__c> rows = rowsOf(sub);
        Assert.isFalse(rows.containsKey('el_total'), 'hidden total: no row');
        Assert.isTrue(rows.containsKey('el_price'), 'price still saved');
        Assert.areEqual(120, rows.get('el_price').Numeric_Value__c, 'price');
    }

    @IsTest
    static void noCalculatedMapSavesNoFormulaRows() {
        Map<String, Object> spec = makeForm('Freeform', orderFormElements());

        Test.startTest();
        Id sub = submitFreeform(spec, orderAnswers(), new List<String>());
        Test.stopTest();

        Map<String, Form_Submission_Answer__c> rows = rowsOf(sub);
        Assert.isFalse(rows.containsKey('el_total'), 'no total');
        Assert.isFalse(rows.containsKey('el_price'), 'no price');
    }

    @IsTest
    static void anErrorIsSavedAsAnErrorRowAndSpreads() {
        Map<String, Object> spec = makeForm(
            'Freeform',
            new List<Object>{
                field('el_qty', 'Qty', 'number', 'Qty'),
                formula('el_bad', 'Bad', '{!el_qty} / 0', 'number', true),
                formula('el_next', 'Next', '{!el_bad} + 1', 'number', true)
            }
        );

        Test.startTest();
        Id sub = submitFreeform(
            spec,
            new Map<String, Object>{ 'el_qty' => 3 },
            new List<String>{ 'el_bad', 'el_next' }
        );
        Test.stopTest();

        Map<String, Form_Submission_Answer__c> rows = rowsOf(sub);
        Form_Submission_Answer__c bad = rows.get('el_bad');
        Assert.isNotNull(bad, 'error row saved');
        Assert.areEqual(
            '{"error":"DIVIDE_BY_ZERO"}',
            bad.Value_JSON__c,
            'reason kept'
        );
        Assert.isNull(bad.Numeric_Value__c, 'no value on an error');
        Assert.isTrue(
            FinalSubmitService.isCalculatedError(bad.Value_JSON__c),
            'recognised'
        );
        Form_Submission_Answer__c next = rows.get('el_next');
        Assert.isNotNull(next, 'reader of an error is an error row too');
        Assert.areEqual(
            '{"error":"BAD_INPUT"}',
            next.Value_JSON__c,
            'spreads as BAD_INPUT'
        );
        Assert.isNull(next.Numeric_Value__c, 'no value');
    }

    @IsTest
    static void everyResultTypeLandsInItsOwnColumn() {
        Map<String, Object> spec = makeForm(
            'Freeform',
            new List<Object>{
                field('el_qty', 'Qty', 'number', 'Qty'),
                formula('el_pct', 'Share', '{!el_qty} / 4', 'percent', true),
                formula('el_big', 'Big', '{!el_qty} > 2', 'checkbox', true),
                formula('el_day', 'Due date', 'DATE(2026,1,5)', 'date', true),
                formula('el_txt', 'Words', '"Hi " & "there"', 'text', true)
            }
        );

        Test.startTest();
        Id sub = submitFreeform(
            spec,
            new Map<String, Object>{ 'el_qty' => 3 },
            new List<String>{ 'el_pct', 'el_big', 'el_day', 'el_txt' }
        );
        Test.stopTest();

        Map<String, Form_Submission_Answer__c> rows = rowsOf(sub);
        Assert.areEqual(
            75,
            rows.get('el_pct').Numeric_Value__c,
            'percent saves value x 100'
        );
        Assert.areEqual('Number', rows.get('el_pct').Answer_Type__c, 'percent');
        Assert.areEqual(
            true,
            rows.get('el_big').Boolean_Value__c,
            'checkbox true'
        );
        Assert.areEqual(
            'Boolean',
            rows.get('el_big').Answer_Type__c,
            'checkbox'
        );
        Assert.areEqual(
            Date.newInstance(2026, 1, 5),
            rows.get('el_day').Date_Value__c,
            'date'
        );
        Assert.areEqual('Date', rows.get('el_day').Answer_Type__c, 'date type');
        Assert.areEqual('Hi there', rows.get('el_txt').Text_Value__c, 'text');
        Assert.areEqual('Text', rows.get('el_txt').Answer_Type__c, 'text type');
    }

    // ------------------------------------------------------------- survey

    @IsTest
    static void surveyDateAndScoreFormulas() {
        Map<String, Object> score = formula(
            'el_score',
            'Score',
            '{!el_qty} + 2',
            'number',
            true
        );
        score.put(
            'analytics',
            new Map<String, Object>{
                'role' => 'score',
                'scaleMin' => 0,
                'scaleMax' => 10
            }
        );
        makeForm(
            'Survey',
            new List<Object>{
                field('el_qty', 'Qty', 'number', 'Qty'),
                formula('el_day', 'Due date', 'DATE(2026,1,5)', 'date', true),
                score
            }
        );

        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            versionId,
            JSON.serialize(
                payloadOf(
                    new Map<String, Object>{ 'el_qty' => 3 },
                    inPlay(new List<String>{ 'el_day', 'el_score' })
                )
            )
        );
        Test.stopTest();

        Map<String, Form_Response_Answer__c> byKey = new Map<String, Form_Response_Answer__c>();
        for (Form_Response_Answer__c a : [
            SELECT
                Element_Key__c,
                Date_Value__c,
                Numeric_Value__c,
                Normalized_Score__c
            FROM Form_Response_Answer__c
            WHERE Form_Response__c = :res.recordId
        ]) {
            byKey.put(a.Element_Key__c, a);
        }
        Assert.areEqual(
            Date.newInstance(2026, 1, 5),
            byKey.get('el_day').Date_Value__c,
            'date lands in Date_Value__c'
        );
        Assert.areEqual(
            5,
            byKey.get('el_score').Numeric_Value__c,
            'score value'
        );
        Assert.areEqual(
            50,
            byKey.get('el_score').Normalized_Score__c,
            'normalized 5 on 0..10'
        );
    }

    // -------------------------------------------------- readers and mapping

    @IsTest
    static void isCalculatedErrorCases() {
        Assert.isTrue(
            FinalSubmitService.isCalculatedError('{"error":"DIVIDE_BY_ZERO"}'),
            'error json'
        );
        Assert.isFalse(FinalSubmitService.isCalculatedError(null), 'null');
        Assert.isFalse(FinalSubmitService.isCalculatedError(''), 'empty');
        Assert.isFalse(
            FinalSubmitService.isCalculatedError('{"street":"1 Main"}'),
            'address json'
        );
    }

    @IsTest
    static void mappingReadsAnErrorRowAsBlank() {
        Form_Submission_Answer__c err = new Form_Submission_Answer__c(
            Element_Key__c = 'el_big',
            Answer_Type__c = 'Boolean',
            Boolean_Value__c = false,
            Value_JSON__c = '{"error":"BAD_INPUT"}'
        );
        Assert.isNull(
            FinalMappingRules.valueOf(err),
            'an error is blank, not false'
        );
        Form_Submission_Answer__c ok = new Form_Submission_Answer__c(
            Element_Key__c = 'el_big',
            Answer_Type__c = 'Boolean',
            Boolean_Value__c = true
        );
        Assert.areEqual(true, FinalMappingRules.valueOf(ok), 'normal row');
    }

    @IsTest
    static void readerFlagsErrorRowsAndHidesTheCompiledFormula() {
        Map<String, Object> spec = makeForm(
            'Freeform',
            new List<Object>{
                field('el_qty', 'Qty', 'number', 'Qty'),
                formula('el_bad', 'Bad', '{!el_qty} / 0', 'number', true),
                formula('el_ok', 'Fine', '{!el_qty} * 2', 'number', true)
            }
        );
        Id sub = submitFreeform(
            spec,
            new Map<String, Object>{ 'el_qty' => 3 },
            new List<String>{ 'el_bad', 'el_ok' }
        );
        Assert.isTrue(
            [SELECT Spec_JSON__c FROM Form_Version__c WHERE Id = :versionId]
                .Spec_JSON__c.contains('"compiled"'),
            'the stored version keeps the compiled formula'
        );

        Test.startTest();
        Map<String, Object> data = FinalSubmissionController.getSubmission(sub);
        Test.stopTest();

        Assert.isFalse(
            ((String) data.get('specJson')).contains('"compiled"'),
            'the browser never gets the compiled formula'
        );
        Map<String, Object> bad;
        Map<String, Object> fine;
        for (Object o : (List<Object>) data.get('answers')) {
            Map<String, Object> row = (Map<String, Object>) o;
            if (row.get('elementKey') == 'el_bad') {
                bad = row;
            }
            if (row.get('elementKey') == 'el_ok') {
                fine = row;
            }
        }
        Assert.isNotNull(bad, 'error row served');
        Assert.areEqual(true, bad.get('error'), 'flagged as an error');
        Assert.isNotNull(fine, 'good row served');
        Assert.areNotEqual(true, fine.get('error'), 'not flagged');
    }
}
