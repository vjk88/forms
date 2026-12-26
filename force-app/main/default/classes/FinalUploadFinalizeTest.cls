@IsTest
private with sharing class FinalUploadFinalizeTest {
    @IsTest
    static void changedFileSelectionCannotConfirmConsumedUpload() {
        Form_Version__c v = FinalUploadTestData.published(false);
        String token = FinalUploadTestData.attempt(v);
        Map<String, Object> slot = FinalUploadTestData.reserve(token);
        FinalUploadTestData.upload((String) slot.get('tag'), 'original.txt');
        Map<String, Object> body = FinalUploadTestData.payload(
            v,
            token,
            new List<Map<String, Object>>{ slot }
        );
        Test.startTest();
        Id target = FinalSubmitController.submitForm(
                v.Form__c,
                v.Id,
                JSON.serialize(body)
            )
            .recordId;
        body.put('fileRefs', new List<Object>());
        try {
            FinalSubmitController.submitForm(
                v.Form__c,
                v.Id,
                JSON.serialize(body)
            );
            Assert.fail('Removing a submitted file must not return success');
        } catch (AuraHandledException e) {
            Assert.isTrue(
                e.getMessage().contains('already saved'),
                'Explain the earlier save'
            );
        }
        Test.stopTest();
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM ContentDocumentLink
                WHERE LinkedEntityId = :target
            ],
            'Original link remains'
        );
    }

    @IsTest
    static void linksMultipleFilesAndRetriesWithoutDuplicateRecord() {
        Form_Version__c v = FinalUploadTestData.published(false);
        String token = FinalUploadTestData.attempt(v);
        Map<String, Object> first = FinalUploadTestData.reserve(token);
        FinalUploadTestData.upload((String) first.get('tag'), 'one.txt');
        Map<String, Object> second = FinalUploadTestData.reserve(token);
        FinalUploadTestData.upload((String) second.get('tag'), 'two.txt');
        Map<String, Object> payload = FinalUploadTestData.payload(
            v,
            token,
            new List<Map<String, Object>>{ first, second }
        );
        Test.startTest();
        FinalSubmitController.SubmitResult result = FinalSubmitController.submitForm(
            v.Form__c,
            v.Id,
            JSON.serialize(payload)
        );
        FinalSubmitController.SubmitResult replay = FinalSubmitController.submitForm(
            v.Form__c,
            v.Id,
            JSON.serialize(payload)
        );
        Test.stopTest();
        Assert.isTrue(
            result.errors == null || result.errors.isEmpty(),
            'Submission errors: ' + JSON.serialize(result.errors)
        );
        Assert.areEqual(
            result.recordId,
            replay.recordId,
            'Same result on retry'
        );
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Contact WHERE LastName = 'Upload respondent'],
            'One business record'
        );
        Assert.areEqual(
            2,
            [
                SELECT COUNT()
                FROM ContentDocumentLink
                WHERE LinkedEntityId = :result.recordId
            ],
            'Both files linked to the created record'
        );
        Assert.areEqual(
            2,
            [
                SELECT COUNT()
                FROM ContentDocumentLink
                WHERE
                    LinkedEntityId = :result.recordId
                    AND Visibility = 'InternalUsers'
            ],
            'Signed-in links stay internal'
        );
        Assert.areEqual(
            'CONSUMED',
            [SELECT Status__c FROM Form_Upload__c LIMIT 1].Status__c,
            'Attempt consumed'
        );
    }
    @IsTest
    static void untouchedOptionalFileSubmitsWithoutAnUploadRecord() {
        Form_Version__c v = FinalUploadTestData.published(false);
        String token = FinalUploadTestData.attempt(v);
        String payload = JSON.serialize(
            FinalUploadTestData.payload(
                v,
                token,
                new List<Map<String, Object>>()
            )
        );
        Test.startTest();
        FinalSubmitController.SubmitResult result = FinalSubmitController.submitForm(
            v.Form__c,
            v.Id,
            payload
        );
        Test.stopTest();
        Assert.isTrue(
            result.errors == null || result.errors.isEmpty(),
            'Submission errors: ' + JSON.serialize(result.errors)
        );
        Assert.isNotNull(result.recordId, 'Business record created');
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Form_Upload__c],
            'No upload record when no file ever arrived'
        );
    }
    @IsTest
    static void newSessionWithFreshKeyCanSubmitIdenticalAnswers() {
        Form_Version__c v = FinalUploadTestData.published(false);
        String token = FinalUploadTestData.attempt(v);
        Map<String, Object> slot = FinalUploadTestData.reserve(token);
        FinalUploadTestData.upload((String) slot.get('tag'), 'removed.txt');
        FinalUploadTestData.removeFirst(token);
        Map<String, Object> body = FinalUploadTestData.payload(
            v,
            token,
            new List<Map<String, Object>>()
        );
        Map<String, Object> meta = (Map<String, Object>) body.get('meta');
        Test.startTest();
        Id first = FinalSubmitController.submitForm(
                v.Form__c,
                v.Id,
                JSON.serialize(body)
            )
            .recordId;
        meta.put('submissionKey', 'intentionally-new');
        meta.put('uploadSessionToken', FinalUploadTestData.attempt(v));
        Id second = FinalSubmitController.submitForm(
                v.Form__c,
                v.Id,
                JSON.serialize(body)
            )
            .recordId;
        Test.stopTest();
        Assert.isNotNull(first, 'First contact saved');
        Assert.isNotNull(second, 'Second contact saved');
        Assert.areNotEqual(
            first,
            second,
            'A fresh key is a different response'
        );
        Assert.areEqual(
            2,
            [SELECT COUNT() FROM Contact WHERE LastName = 'Upload respondent'],
            'Two intentional responses'
        );
    }

    @IsTest
    static void reconnectAfterRemovingOptionalFileConfirmsOriginalForm() {
        Form_Version__c v = FinalUploadTestData.published(false);
        retryWithNewUploadSession(v);
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM Contact
                WHERE LastName IN ('Upload respondent', 'Edited name')
            ],
            'Reconnecting must not create another Contact'
        );
    }

    @IsTest
    static void reconnectAfterRemovingOptionalFileConfirmsOriginalSurvey() {
        Form_Version__c v = FinalUploadTestData.published(false, 'Survey');
        retryWithNewUploadSession(v);
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM Form_Response__c
                WHERE Form_Version__c = :v.Id
            ],
            'Reconnecting must not create another response'
        );
    }

    private static void retryWithNewUploadSession(Form_Version__c v) {
        String token = FinalUploadTestData.attempt(v);
        Map<String, Object> slot = FinalUploadTestData.reserve(token);
        FinalUploadTestData.upload((String) slot.get('tag'), 'removed.txt');
        FinalUploadTestData.removeFirst(token);
        String original = JSON.serialize(
            FinalUploadTestData.payload(
                v,
                token,
                new List<Map<String, Object>>()
            )
        );
        Test.startTest();
        FinalSubmitController.SubmitResult first = FinalSubmitController.submitForm(
            v.Form__c,
            v.Id,
            original
        );
        // The cached viewer kept its answers and key, but discarded the session.
        String replacement = FinalUploadTestData.attempt(v);
        Assert.areNotEqual(token, replacement, 'A new upload session');
        String same = original.replace(token, replacement);
        FinalSubmitController.SubmitResult retry = FinalSubmitController.submitForm(
            v.Form__c,
            v.Id,
            same
        );
        Assert.isNotNull(first.recordId, 'First attempt saved');
        Assert.areEqual(
            first.recordId,
            retry.recordId,
            'Return the first record'
        );
        Assert.areEqual(
            first.childCount,
            retry.childCount,
            'Return the original count'
        );
        try {
            FinalSubmitController.submitForm(
                v.Form__c,
                v.Id,
                same.replace('Upload respondent', 'Edited name')
            );
            Assert.fail('A replacement token cannot confirm an edit');
        } catch (AuraHandledException e) {
            Assert.isTrue(
                e.getMessage().contains('already saved'),
                'Explain the original save'
            );
        }
        Test.stopTest();
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Form_Upload__c],
            'Only the original upload exists'
        );
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Form_Submit_Receipt__c],
            'Reuse the upload row'
        );
        Assert.areEqual(
            0,
            [
                SELECT COUNT()
                FROM ContentDocumentLink
                WHERE LinkedEntityId = :first.recordId
            ],
            'No extra file links'
        );
    }

    @IsTest
    static void removingTheOnlyOptionalFileStillSubmits() {
        Form_Version__c v = FinalUploadTestData.published(false);
        String token = FinalUploadTestData.attempt(v);
        Map<String, Object> slot = FinalUploadTestData.reserve(token);
        FinalUploadTestData.upload((String) slot.get('tag'), 'one.txt');
        FinalUploadTestData.removeFirst(token);
        String payload = JSON.serialize(
            FinalUploadTestData.payload(
                v,
                token,
                new List<Map<String, Object>>()
            )
        );
        Test.startTest();
        FinalSubmitController.SubmitResult result = FinalSubmitController.submitForm(
            v.Form__c,
            v.Id,
            payload
        );
        Test.stopTest();
        Assert.isTrue(
            result.errors == null || result.errors.isEmpty(),
            'Submission errors: ' + JSON.serialize(result.errors)
        );
        Form_Upload__c a = [
            SELECT Status__c, Files_JSON__c
            FROM Form_Upload__c
            LIMIT 1
        ];
        Assert.areEqual('CONSUMED', a.Status__c, 'Existing attempt finished');
        Assert.areEqual(
            'REMOVED',
            FinalUploadPolicy.mapOf(FinalUploadService.files(a)[0])
                .get('state'),
            'Removed file keeps its cleanup state'
        );
        Assert.areEqual(
            0,
            [
                SELECT COUNT()
                FROM ContentDocumentLink
                WHERE LinkedEntityId = :result.recordId
            ],
            'Nothing linked'
        );
    }
    @IsTest
    static void requiredFileRefusedAfterItsOnlyFileWasRemoved() {
        Form_Version__c v = FinalUploadTestData.published(true);
        String token = FinalUploadTestData.attempt(v);
        Map<String, Object> slot = FinalUploadTestData.reserve(token);
        FinalUploadTestData.upload((String) slot.get('tag'), 'one.txt');
        FinalUploadTestData.removeFirst(token);
        Test.startTest();
        try {
            FinalSubmitController.submitForm(
                v.Form__c,
                v.Id,
                JSON.serialize(
                    FinalUploadTestData.payload(
                        v,
                        token,
                        new List<Map<String, Object>>()
                    )
                )
            );
            Assert.fail('Required file question submitted empty');
        } catch (AuraHandledException e) {
            Assert.isTrue(e.getMessage().length() > 0, 'Required file refused');
        }
        Test.stopTest();
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Contact WHERE LastName = 'Upload respondent'],
            'No business DML'
        );
    }
    @IsTest
    static void requiredFileCannotBeForgedInAnswers() {
        Form_Version__c v = FinalUploadTestData.published(true);
        String token = FinalUploadTestData.attempt(v);
        Map<String, Object> payload = FinalUploadTestData.payload(
            v,
            token,
            new List<Map<String, Object>>()
        );
        FinalUploadPolicy.mapOf(payload.get('answers'))
            .put(
                'docs',
                new List<Object>{
                    new Map<String, Object>{ 'name' => 'fake.pdf' }
                }
            );
        Test.startTest();
        try {
            FinalSubmitController.submitForm(
                v.Form__c,
                v.Id,
                JSON.serialize(payload)
            );
            Assert.fail('Forged answer bypassed required receipt');
        } catch (AuraHandledException e) {
            Assert.isTrue(e.getMessage().length() > 0, 'Required file refused');
        }
        Test.stopTest();
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Contact WHERE LastName = 'Upload respondent'],
            'No business DML'
        );
    }
    @IsTest
    static void failedBusinessSaveLeavesReadyFileRetryable() {
        Form_Version__c v = FinalUploadTestData.published(false);
        String token = FinalUploadTestData.attempt(v);
        Map<String, Object> slot = FinalUploadTestData.reserve(token);
        FinalUploadTestData.upload((String) slot.get('tag'), 'one.txt');
        Map<String, Object> payload = FinalUploadTestData.payload(
            v,
            token,
            new List<Map<String, Object>>{ slot }
        );
        payload.put('answers', new Map<String, Object>());
        Test.startTest();
        FinalSubmitController.SubmitResult refused = FinalSubmitController.submitForm(
            v.Form__c,
            v.Id,
            JSON.serialize(payload)
        );
        Test.stopTest();
        Assert.isNotNull(
            refused.errors,
            'Missing required business field is returned as field errors'
        );
        Assert.isFalse(refused.errors.isEmpty(), 'Business save was refused');

        Form_Upload__c a = [
            SELECT Status__c, Files_JSON__c
            FROM Form_Upload__c
            LIMIT 1
        ];
        Assert.areEqual('OPEN', a.Status__c, 'Attempt remains open');
        Assert.areEqual(
            'READY',
            FinalUploadPolicy.mapOf(FinalUploadService.files(a)[0])
                .get('state'),
            'File remains ready'
        );
    }
    @IsTest
    static void removingFileDeletesImmediatelyAndIsRepeatable() {
        Form_Version__c v = FinalUploadTestData.published(false);
        String token = FinalUploadTestData.attempt(v);
        Map<String, Object> slot = FinalUploadTestData.reserve(token);
        FinalUploadTestData.upload((String) slot.get('tag'), 'one.txt');
        Map<String, Object> operation = new Map<String, Object>{
            'action' => 'remove',
            'sessionToken' => token,
            'fileKey' => FinalUploadTestData.keys(token)[0]
        };
        Test.startTest();
        FinalUploadTestData.call(operation);
        FinalUploadTestData.call(operation);
        Test.stopTest();
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM ContentDocument],
            'Removed file deleted immediately'
        );
    }
    @IsTest
    static void cleanupPreservesFileSharedElsewhere() {
        Form_Version__c v = FinalUploadTestData.published(false);
        String token = FinalUploadTestData.attempt(v);
        Map<String, Object> slot = FinalUploadTestData.reserve(token);
        ContentVersion uploaded = FinalUploadTestData.upload(
            (String) slot.get('tag'),
            'shared.txt'
        );
        ContentVersion file = [
            SELECT ContentDocumentId
            FROM ContentVersion
            WHERE Id = :uploaded.Id
        ];
        Contact target = new Contact(LastName = 'Other');
        insert target;
        try {
            insert new ContentDocumentLink(
                ContentDocumentId = file.ContentDocumentId,
                LinkedEntityId = target.Id,
                ShareType = 'V'
            );
        } catch (DmlException failure) {
            Assert.fail(
                'Sharing insert: ' +
                    failure.getMessage() +
                    '; guard: ' +
                    FinalUploadGuard.testDiagnostic
            );
        }
        Test.startTest();
        FinalUploadTestData.call(
            new Map<String, Object>{
                'action' => 'remove',
                'sessionToken' => token,
                'fileKey' => FinalUploadTestData.keys(token)[0]
            }
        );
        Test.stopTest();
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM ContentDocument],
            'Shared file preserved'
        );
        Form_Upload__c a = [SELECT Files_JSON__c FROM Form_Upload__c LIMIT 1];
        Assert.areEqual(
            'REVIEW',
            FinalUploadPolicy.mapOf(FinalUploadService.files(a)[0])
                .get('cleanupStatus'),
            'Review recorded'
        );
    }
    @IsTest
    static void fileAttachedHoursBeforeSubmitIsStillAccepted() {
        Form_Version__c v = FinalUploadTestData.published(false);
        String token = FinalUploadTestData.attempt(v);
        Map<String, Object> slot = FinalUploadTestData.reserve(token);
        FinalUploadTestData.upload((String) slot.get('tag'), 'early.txt');
        // Three hours pass: everything the attempt was given is that much older.
        Form_Upload__c a = [
            SELECT Expires_At__c, Cleanup_After__c
            FROM Form_Upload__c
            LIMIT 1
        ];
        a.Expires_At__c = a.Expires_At__c.addHours(-3);
        a.Cleanup_After__c = a.Cleanup_After__c.addHours(-3);
        update a;
        String payload = JSON.serialize(
            FinalUploadTestData.payload(
                v,
                token,
                new List<Map<String, Object>>{ slot }
            )
        );
        Test.startTest();
        new FinalUploadCleanupScheduler().execute(null);
        Test.stopTest();
        Id target = FinalSubmitController.submitForm(v.Form__c, v.Id, payload)
            .recordId;
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM ContentDocumentLink
                WHERE LinkedEntityId = :target
            ],
            'The early file is on the saved record'
        );
    }
    @IsTest
    static void schedulerCleansExpiredAttempts() {
        Form_Version__c v = FinalUploadTestData.published(false);
        String token = FinalUploadTestData.attempt(v);
        Map<String, Object> slot = FinalUploadTestData.reserve(token);
        FinalUploadTestData.upload((String) slot.get('tag'), 'expired.txt');
        Form_Upload__c a = [SELECT Id FROM Form_Upload__c LIMIT 1];
        a.Expires_At__c = System.now().addHours(-1);
        a.Cleanup_After__c = System.now().addHours(-1);
        update a;
        Test.startTest();
        new FinalUploadCleanupScheduler().execute(null);
        Test.stopTest();
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM ContentDocument],
            'Expired abandoned file deleted'
        );
        Assert.areEqual(
            'EXPIRED',
            [SELECT Status__c FROM Form_Upload__c LIMIT 1].Status__c,
            'Attempt expired'
        );
    }

    private static void switchUploadsOff() {
        update new Final_Settings__c(
            Id = Final_Settings__c.getInstance('org').Id,
            Uploads_Enabled__c = false
        );
    }

    private static String nothingAttached(Form_Version__c v) {
        return JSON.serialize(
            FinalUploadTestData.payload(
                v,
                null,
                new List<Map<String, Object>>()
            )
        );
    }

    /** Nothing attached: no upload session, on a site that can't have one. */
    @IsTest
    static void nothingAttachedSubmitsWhereUploadsAreOff() {
        Form_Version__c v = FinalUploadTestData.published(false);
        switchUploadsOff();
        String payload = nothingAttached(v);
        Test.startTest();
        FinalSubmitController.SubmitResult saved = FinalSubmitController.submitForm(
            v.Form__c,
            v.Id,
            payload
        );
        FinalSubmitController.SubmitResult again = FinalSubmitController.submitForm(
            v.Form__c,
            v.Id,
            payload
        );
        Test.stopTest();
        Assert.isNotNull(saved.recordId, 'saved');
        Assert.areEqual(
            saved.recordId,
            again.recordId,
            'a retry saves nothing'
        );
        Assert.areEqual(0, [SELECT COUNT() FROM Form_Upload__c], 'no session');
    }

    @IsTest
    static void aRequiredFileIsStillRequiredWithNoSession() {
        Form_Version__c v = FinalUploadTestData.published(true);
        String payload = nothingAttached(v);
        Test.startTest();
        try {
            FinalSubmitController.submitForm(v.Form__c, v.Id, payload);
            Assert.fail('The required file was missing');
        } catch (AuraHandledException e) {
            Assert.areEqual(0, [SELECT COUNT() FROM Contact], 'nothing saved');
        }
        Test.stopTest();
    }
}
