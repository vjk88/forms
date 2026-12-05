/**
 * The mapping status panel and its Retry (FREEFORM_F2_MAPPING_SPEC 8.1,
 * test 11; IMPL_PLAN_SURVEY_MAPPING_STEPS PR 4). Every refusal is checked on
 * the server, so each one is proved by calling the method directly.
 */
@IsTest
private class FinalMappingRetryControllerTest {
    // ------------------------------------------------------------- fixtures

    /** A Freeform submission with one "create a Contact" step, then Failed. */
    private static Id failedSubmission() {
        FinalMappingTestData.publish(
            FinalMappingTestData.spec(
                FinalMappingTestData.standardQuestions(),
                new List<Object>{ FinalMappingTestData.createContact('act_a') }
            )
        );
        Id submissionId = FinalMappingTestData.submit(
            new Map<String, String>{
                'el_last' => 'Hopper',
                'el_email' => 'grace@example.com'
            }
        );
        setStatus(submissionId, FinalMappingRules.STATUS_FAILED);
        return submissionId;
    }

    /** Only Ready for Retry re-triggers a run, so a Failed update is inert. */
    private static void setStatus(Id submissionId, String status) {
        update new Form_Submission__c(
            Id = submissionId,
            Mapping_Status__c = status,
            Mapping_Message__c = status == FinalMappingRules.STATUS_FAILED
                ? 'Required fields are missing: [LastName]'
                : null
        );
    }

    /** Grants Freeform_Retry_Mapping to a user through a throwaway set. */
    private static void grantRetry(Id userId) {
        System.runAs(new User(Id = UserInfo.getUserId())) {
            PermissionSet ps = new PermissionSet(
                Name = 'RetryTest' +
                    Crypto.getRandomInteger().toString().replace('-', 'n'),
                Label = 'Retry test'
            );
            insert ps;
            insert new SetupEntityAccess(
                ParentId = ps.Id,
                SetupEntityId = [
                    SELECT Id
                    FROM CustomPermission
                    WHERE
                        DeveloperName = :FinalMappingRetryController.RETRY_PERMISSION
                    LIMIT 1
                ]
                .Id
            );
            insert new PermissionSetAssignment(
                AssigneeId = userId,
                PermissionSetId = ps.Id
            );
        }
    }

    /** Someone with no access to anything in the app. */
    private static User outsider() {
        User u = new User(
            Alias = 'noretry',
            Email = 'noretry@example.com',
            EmailEncodingKey = 'UTF-8',
            LastName = 'No retry',
            LanguageLocaleKey = 'en_US',
            LocaleSidKey = 'en_US',
            ProfileId = [
                SELECT Id
                FROM Profile
                WHERE Name = 'Minimum Access - Salesforce'
            ]
            .Id,
            TimeZoneSidKey = 'America/Los_Angeles',
            Username = 'noretry' + Crypto.getRandomInteger() + '@example.com'
        );
        System.runAs(new User(Id = UserInfo.getUserId())) {
            insert u;
        }
        return u;
    }

    private static String refusalOf(Id recordId) {
        try {
            FinalMappingRetryController.retry(recordId);
        } catch (AuraHandledException e) {
            return e.getMessage();
        }
        return null;
    }

    // ---------------------------------------------------------------- tests

    @IsTest
    static void retryRunsAFailedSubmissionAndListsWhatItMade() {
        Id submissionId = failedSubmission();
        grantRetry(UserInfo.getUserId());

        Map<String, Object> before = FinalMappingRetryController.getStatus(
            submissionId
        );
        Assert.areEqual(FinalMappingRules.STATUS_FAILED, before.get('status'));
        Assert.areEqual(
            'Required fields are missing: [LastName]',
            before.get('message'),
            'the operator sees why it failed'
        );
        Assert.areEqual(true, before.get('canRetry'));

        Test.startTest();
        Map<String, Object> after = FinalMappingRetryController.retry(
            submissionId
        );
        Test.stopTest();

        Assert.areEqual(FinalMappingRules.STATUS_DONE, after.get('status'));
        Assert.isNull(after.get('message'), 'a good run clears the reason');
        Assert.areEqual(false, after.get('canRetry'), 'Done is never retried');
        List<Object> records = (List<Object>) after.get('records');
        Assert.areEqual(1, records.size(), JSON.serialize(records));
        Map<String, Object> made = (Map<String, Object>) records[0];
        Assert.areEqual(1, made.get('step'));
        Assert.areEqual('Contact', made.get('objectLabel'));
        Contact c = [SELECT Id, Name FROM Contact WHERE LastName = 'Hopper'];
        Assert.areEqual(c.Id, made.get('recordId'));
        Assert.areEqual(c.Name, made.get('name'));
    }

    @IsTest
    static void retryNeedsThePermission() {
        Id submissionId = failedSubmission();
        User u = outsider();
        String refusal;
        System.runAs(u) {
            refusal = refusalOf(submissionId);
        }
        Assert.isTrue(
            refusal != null && refusal.contains('Retry mapping permission'),
            refusal
        );
        Assert.areEqual(
            FinalMappingRules.STATUS_FAILED,
            FinalMappingTestData.reload(submissionId).Mapping_Status__c,
            'nothing ran'
        );
    }

    @IsTest
    static void retryNeedsToSeeTheRecord() {
        Id submissionId = failedSubmission();
        User u = outsider();
        grantRetry(u.Id);
        String refusal;
        String readRefusal;
        System.runAs(u) {
            refusal = refusalOf(submissionId);
            try {
                FinalMappingRetryController.getStatus(submissionId);
            } catch (AuraHandledException e) {
                readRefusal = e.getMessage();
            }
        }
        Assert.isTrue(
            refusal != null && refusal.contains('can’t see this record'),
            refusal
        );
        Assert.isTrue(
            readRefusal != null &&
            readRefusal.contains('can’t see this record'),
            'the panel refuses to show it too: ' + readRefusal
        );
        Assert.areEqual(
            FinalMappingRules.STATUS_FAILED,
            FinalMappingTestData.reload(submissionId).Mapping_Status__c
        );
    }

    @IsTest
    static void doneAndLiveQueuedJobsCannotBeRetried() {
        Id submissionId = failedSubmission();
        grantRetry(UserInfo.getUserId());
        for (
            String status : new List<String>{
                FinalMappingRules.STATUS_DONE,
                FinalMappingRules.STATUS_QUEUED
            }
        ) {
            setStatus(submissionId, status);
            String refusal = refusalOf(submissionId);
            Assert.isTrue(
                refusal != null && refusal.contains('Only a run that failed'),
                status + ': ' + refusal
            );
            Assert.areEqual(
                false,
                FinalMappingRetryController.getStatus(submissionId)
                    .get('canRetry'),
                status
            );
        }
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Contact WHERE LastName = 'Hopper'],
            'no step ran'
        );
    }

    @IsTest
    static void liveBackgroundRetryCannotBeRetriedByHand() {
        Id submissionId = failedSubmission();
        grantRetry(UserInfo.getUserId());
        Test.startTest();
        update new Form_Submission__c(
            Id = submissionId,
            Mapping_Status__c = FinalMappingRules.STATUS_READY_FOR_RETRY
        );
        Assert.areEqual(
            false,
            FinalMappingRetryController.getStatus(submissionId).get('canRetry'),
            'a queued background retry already owns this run'
        );
        Assert.isNotNull(
            refusalOf(submissionId),
            'the server also refuses a manual retry before the background job starts'
        );
        Test.stopTest();
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Contact WHERE LastName = 'Hopper'],
            'only the background retry ran'
        );
    }

    @IsTest
    static void abortedBackgroundJobCanBeRecovered() {
        Id submissionId = failedSubmission();
        grantRetry(UserInfo.getUserId());
        setStatus(submissionId, FinalMappingRules.STATUS_QUEUED);
        Id jobId = FinalMappingService.recordedJobId(submissionId);
        Assert.isNotNull(jobId, 'new submissions retain their job ID');
        System.abortJob(jobId);

        Test.startTest();
        Map<String, Object> status = FinalMappingRetryController.getStatus(
            submissionId
        );
        Assert.areEqual(
            'Stopped',
            status.get('status'),
            'Salesforce confirmed the job was aborted'
        );
        Assert.areEqual(
            true,
            status.get('canRetry'),
            'the operator can recover the stopped job'
        );
        Map<String, Object> after = FinalMappingRetryController.retry(
            submissionId
        );
        Test.stopTest();

        Assert.areEqual(
            FinalMappingRules.STATUS_DONE,
            after.get('status'),
            'mapping finished'
        );
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Contact WHERE LastName = 'Hopper'],
            'the aborted job did not create a second record'
        );
    }

    @IsTest
    static void legacyQueuedRecordHasUnknownStatusAndCannotBeRetried() {
        Id submissionId = failedSubmission();
        grantRetry(UserInfo.getUserId());
        update new Form_Submission__c(
            Id = submissionId,
            Mapping_Status__c = FinalMappingRules.STATUS_QUEUED,
            Mapping_Job_Id__c = null
        );
        Test.startTest();
        Map<String, Object> status = FinalMappingRetryController.getStatus(
            submissionId
        );
        Assert.areEqual(
            'Job status unknown',
            status.get('status'),
            'no job was recorded'
        );
        Assert.areEqual(
            false,
            status.get('canRetry'),
            'unknown jobs cannot be retried'
        );
        Assert.isNotNull(
            refusalOf(submissionId),
            'the server refuses the retry'
        );
        update new Form_Submission__c(
            Id = submissionId,
            Mapping_Status__c = FinalMappingRules.STATUS_DONE
        );
        Test.stopTest();
    }

    @IsTest
    static void withoutThePermissionThePanelStillShowsWhy() {
        Id submissionId = failedSubmission();
        Map<String, Object> status = FinalMappingRetryController.getStatus(
            submissionId
        );
        // The running user may hold the permission in a real org (Form
        // Builder Admin grants it), so only the pairing is asserted.
        Assert.areEqual(
            status.get('hasRetryPermission'),
            status.get('canRetry')
        );
        Assert.areEqual(true, status.get('retryable'));
        Assert.isNotNull(status.get('message'));
    }

    @IsTest
    static void otherObjectsAreRefused() {
        // Any real Id that isn't a submission or response; no DML, so no
        // org validation rule can get in the way.
        Id notASubmission = UserInfo.getUserId();
        String refusal;
        try {
            FinalMappingRetryController.getStatus(notASubmission);
        } catch (AuraHandledException e) {
            refusal = e.getMessage();
        }
        Assert.isTrue(
            refusal != null &&
            refusal.contains('Freeform submission or a survey response'),
            refusal
        );
    }
}
