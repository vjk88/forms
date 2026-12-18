@IsTest
private class FinalSubmitReceiptTest {
    private static final String ATTEMPT = '1234567890abcdef1234567890abcdef';
    private static final String ANSWER = 'Receipt original';
    private static final String CHANGED = 'Receipt changed';

    private static Form_Version__c publishFixture(Boolean survey) {
        Form__c form = new Form__c(
            Name = 'Receipt fixture',
            Form_Type__c = survey ? 'Survey' : 'Form',
            Primary_Context_Object__c = survey ? null : 'Contact',
            Layout_Config__c = '{}',
            Schema_Snapshot__c = '{}',
            Is_Public__c = true,
            Status__c = 'Published'
        );
        insert form;
        String details = survey
            ? '"type":"survey"'
            : '"type":"form","targetObject":"Contact"';
        String binding = survey
            ? ''
            : ',"binding":{"object":"Contact","field":"LastName"}';
        Form_Version__c version = new Form_Version__c(
            Form__c = form.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Spec_JSON__c = '{"form":{' +
                details +
                '},"pages":[{"id":"p",' +
                '"sections":[{"id":"s","elements":[{"id":"el_name","type":"field",' +
                '"label":"Name","config":{"inputType":"text"}' +
                binding +
                '}]}]}]}'
        );
        insert version;
        return version;
    }

    private static String payload(String answer, String language) {
        return JSON.serialize(
            new Map<String, Object>{
                'answers' => new Map<String, Object>{ 'el_name' => answer },
                'meta' => new Map<String, Object>{
                    'submissionKey' => ATTEMPT,
                    'lang' => language
                }
            }
        );
    }

    private static FinalSubmitController.SubmitResult submit(
        Form_Version__c version,
        String body
    ) {
        return FinalSubmitController.submitForm(
            version.Form__c,
            version.Id,
            body
        );
    }

    @IsTest
    static void confirmationOnlyCannotCreateARecordOnEitherHost() {
        // No staged upload gate here. Even after a transport change the
        // confirmation-only flag must independently prevent a new write.
        Form_Version__c version = publishFixture(false);
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(
            payload(ANSWER, 'en_US')
        );
        ((Map<String, Object>) body.get('meta')).put('confirmOnly', true);
        String confirmation = JSON.serialize(body);
        Test.startTest();
        try {
            submit(version, confirmation);
            Assert.fail('A lookup cannot create a signed-in response');
        } catch (AuraHandledException e) {
            Assert.areEqual(
                Label.Final_Run_SaveFailed,
                e.getMessage(),
                'Unconfirmed result'
            );
        }
        try {
            FinalGuestController.submitGuest(
                version.Form__c,
                FinalGuestTicketTestUtil.withTicket(
                    version.Form__c,
                    confirmation
                )
            );
            Assert.fail('A lookup cannot create a guest response');
        } catch (AuraHandledException e) {
            Assert.areEqual(
                Label.Final_Run_SaveFailed,
                e.getMessage(),
                'Unconfirmed result'
            );
        }
        Test.stopTest();
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Contact WHERE LastName = :ANSWER],
            'No business record'
        );
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Form_Submit_Receipt__c],
            'No receipt'
        );
    }

    @IsTest
    static void doesNotConfirmAttemptsSavedBeforeTheFingerprintExisted() {
        Test.startTest();
        try {
            FinalSubmitReceipt.requireMatch(null, 'current');
            Assert.fail(
                'A previous response without a hash cannot confirm the current edits'
            );
        } catch (AuraHandledException e) {
            Assert.isTrue(
                e.getMessage().contains('verify'),
                'Explain the uncertainty'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void fingerprintsIgnoreTransportChangesAndDetectChangedRepeatRows() {
        Form_Version__c version = publishFixture(false);
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(
            payload(ANSWER, 'en_US')
        );
        Map<String, Object> row = new Map<String, Object>{ 'amount' => 100 };
        body.put(
            'repeats',
            new Map<String, Object>{ 'expenses' => new List<Object>{ row } }
        );
        Test.startTest();
        String original = FinalSubmitReceipt.payloadHash(
            version.Id,
            body,
            true
        );
        Map<String, Object> meta = (Map<String, Object>) body.get('meta');
        meta.put('tk', 'refreshed');
        meta.put('submittedAt', 'later');
        meta.put('lang', 'fr');
        String same = FinalSubmitReceipt.payloadHash(version.Id, body, true);
        row.put('amount', 150);
        String changed = FinalSubmitReceipt.payloadHash(version.Id, body, true);
        Test.stopTest();
        Assert.areEqual(
            original,
            same,
            'Timing, language and refreshed tickets can change'
        );
        Assert.areNotEqual(original, changed, 'A changed amount is an edit');
    }

    @IsTest
    static void signedInClassicReturnsOriginalAfterLostReply() {
        Form_Version__c version = publishFixture(false);
        Test.startTest();
        FinalSubmitController.SubmitResult first = submit(
            version,
            payload(ANSWER, 'en_US')
        );
        FinalSubmitController.SubmitResult retry = submit(
            version,
            payload(ANSWER, 'fr')
        );
        Test.stopTest();
        Assert.areEqual(
            first.recordId,
            retry.recordId,
            'Original business record'
        );
        Assert.areEqual(
            first.childCount,
            retry.childCount,
            'Original child count'
        );
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Contact WHERE LastName = :ANSWER],
            'One business record'
        );
    }

    @IsTest
    static void signedInSurveyReturnsOriginalAfterLostReply() {
        Form_Version__c version = publishFixture(true);
        Test.startTest();
        FinalSubmitController.SubmitResult first = submit(
            version,
            payload(ANSWER, 'en_US')
        );
        FinalSubmitController.SubmitResult retry = submit(
            version,
            payload(ANSWER, 'fr')
        );
        Test.stopTest();
        Assert.areEqual(first.recordId, retry.recordId, 'Original response');
        Assert.areEqual(1, retry.childCount, 'One saved answer');
        assertOneResponse(version.Id);
    }

    @IsTest
    static void guestClassicReturnsOriginalWithoutExposingRecord() {
        Form_Version__c version = publishFixture(false);
        Test.startTest();
        FinalGuestController.GuestSubmitResult retry = retryGuest(version);
        Test.stopTest();
        Assert.isTrue(
            retry.success,
            'Return success for the completed attempt'
        );
        Assert.isFalse(
            JSON.serialize(retry).contains('recordId'),
            'Only public response fields'
        );
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Contact WHERE LastName = :ANSWER],
            'One business record'
        );
    }

    @IsTest
    static void guestSurveyReturnsOriginalAfterLostReply() {
        Form_Version__c version = publishFixture(true);
        Test.startTest();
        FinalGuestController.GuestSubmitResult retry = retryGuest(version);
        Test.stopTest();
        Assert.isTrue(
            retry.success,
            'Return success for the completed attempt'
        );
        Assert.areEqual(1, retry.childCount, 'Original answer count');
        assertOneResponse(version.Id);
    }

    private static FinalGuestController.GuestSubmitResult retryGuest(
        Form_Version__c version
    ) {
        String verified = FinalGuestTicketTestUtil.withTicket(
            version.Form__c,
            payload(ANSWER, 'en_US')
        );
        Assert.isTrue(
            FinalGuestController.submitGuest(version.Form__c, verified).success,
            'Original save'
        );
        return FinalGuestController.submitGuest(
            version.Form__c,
            payload(ANSWER, 'fr')
        );
    }

    private static void assertOneResponse(Id versionId) {
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM Form_Response__c
                WHERE Form_Version__c = :versionId
            ],
            'One response for this version'
        );
    }

    @IsTest
    static void changedAnswersAreRefused() {
        Form_Version__c version = publishFixture(false);
        Test.startTest();
        submit(version, payload(ANSWER, 'en_US'));
        try {
            submit(version, payload(CHANGED, 'en_US'));
            Assert.fail('Expected changed answers to be refused');
        } catch (AuraHandledException refusal) {
            Assert.isTrue(
                refusal.getMessage().contains('already saved'),
                'Clear retry refusal'
            );
        }
        Test.stopTest();

        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Contact WHERE LastName = :CHANGED],
            'Changed response did not save'
        );
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Contact WHERE LastName = :ANSWER],
            'Original response remains'
        );
    }

    @IsTest
    static void guestCannotChangeASavedAttempt() {
        Form_Version__c version = publishFixture(true);
        Test.startTest();
        retryGuest(version);
        try {
            FinalGuestController.submitGuest(
                version.Form__c,
                payload(CHANGED, 'en_US')
            );
            Assert.fail('Expected changed answers to be refused');
        } catch (AuraHandledException refusal) {
            Assert.isTrue(
                refusal.getMessage().contains('already saved'),
                'Clear retry refusal'
            );
        }
        Test.stopTest();
        assertOneResponse(version.Id);
    }

    @IsTest
    static void archivedParentRefusesNewWrite() {
        Form_Version__c version = publishFixture(false);
        FinalFormLifecycleService.archiveForm(version.Form__c);
        Test.startTest();
        assertRefused(version, payload(ANSWER, 'en_US'));
        Test.stopTest();
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Contact WHERE LastName = :ANSWER],
            'Archived form did not save'
        );
    }

    @IsTest
    static void supersededVersionRefusesNewWrite() {
        Form_Version__c version = publishFixture(false);
        insert new Form_Version__c(
            Form__c = version.Form__c,
            Version_Number__c = 2,
            Status__c = 'Published',
            Spec_JSON__c = version.Spec_JSON__c
        );
        Test.startTest();
        assertRefused(version, payload(ANSWER, 'en_US'));
        Test.stopTest();
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Contact WHERE LastName = :ANSWER],
            'Old version did not save'
        );
    }

    private static void assertRefused(Form_Version__c version, String body) {
        try {
            submit(version, body);
            Assert.fail('Expected submission refusal');
        } catch (AuraHandledException expected) {
            return;
        }
    }
}
