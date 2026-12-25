/** Public-host controller journey. Actual anonymous native transport remains a browser QA check. */
@IsTest
private with sharing class FinalUploadGuestTest {
    @IsTest
    static void publicControllerLinksFilesAndReturnsNoRecordIds() {
        Form_Version__c v = FinalUploadTestData.published(false);
        String payload = guestUpload(v);
        Test.startTest();
        FinalGuestController.GuestSubmitResult result = FinalGuestController.submitGuest(
            v.Form__c,
            payload
        );
        FinalGuestController.GuestSubmitResult replay = FinalGuestController.submitGuest(
            v.Form__c,
            payload
        );
        Test.stopTest();
        assertLinked(result, replay);
    }

    @IsTest
    static void stagedGuestRetryKeepsSelectedFileAfterReconnect() {
        Form_Version__c v = FinalUploadTestData.published(false);
        String original = guestUpload(v)
            .replace('stable-upload-key', 'abcde12345abcde12345abcde12345ab');
        Map<String, Object> retryBody = (Map<String, Object>) JSON.deserializeUntyped(
            original
        );
        Map<String, Object> meta = (Map<String, Object>) retryBody.get('meta');
        Test.startTest();
        FinalGuestController.GuestSubmitResult first = FinalGuestController.submitGuest(
            v.Form__c,
            original
        );
        meta.put('uploadSessionToken', openGuestUpload(v));
        FinalGuestController.GuestSubmitResult retry = FinalGuestController.submitGuest(
            v.Form__c,
            JSON.serialize(retryBody)
        );
        // A real guest may be unable to create that second session because
        // the successful submission already consumed the ticket.
        meta.remove('uploadSessionToken');
        meta.put('confirmOnly', true);
        FinalGuestController.GuestSubmitResult confirmed = FinalGuestController.submitGuest(
            v.Form__c,
            JSON.serialize(retryBody)
        );
        Assert.isTrue(
            confirmed.success,
            'No replacement token required to confirm'
        );
        Assert.isFalse(
            JSON.serialize(confirmed).contains('recordId'),
            'No record IDs on a confirmation'
        );
        retryBody.put('fileRefs', new List<Object>());
        try {
            FinalGuestController.submitGuest(
                v.Form__c,
                JSON.serialize(retryBody)
            );
            Assert.fail('A confirmation cannot drop the original file');
        } catch (AuraHandledException e) {
            Assert.isTrue(
                e.getMessage().contains('already saved'),
                'Explain the original save'
            );
        }
        Test.stopTest();
        assertLinked(first, retry);
        Assert.isFalse(
            JSON.serialize(retry).contains('recordId'),
            'No record ID on replay'
        );
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Contact WHERE LastName = 'Upload respondent'],
            'One business record'
        );
    }

    @IsTest
    static void emptyGuestUploadCanConfirmFreeformAfterRepublish() {
        Form_Version__c v = FinalUploadTestData.published(false, 'Freeform');
        String token = openGuestUpload(v);
        Map<String, Object> body = FinalUploadTestData.payload(
            v,
            token,
            new List<Map<String, Object>>(),
            true
        );
        String key = '0123456789abcdef0123456789abcdef';
        ((Map<String, Object>) body.get('meta')).put('submissionKey', key);
        String original = JSON.serialize(body);
        Test.startTest();
        Assert.isTrue(
            FinalGuestController.submitGuest(
                    v.Form__c,
                    FinalGuestTicketTestUtil.withTicket(v.Form__c, original)
                )
                .success,
            'The original submission committed'
        );
        republish(v);
        FinalGuestController.GuestSubmitResult retry = FinalGuestController.submitGuest(
            v.Form__c,
            original
        );
        Assert.isTrue(
            retry.success,
            'The empty upload session belongs to the original version'
        );
        Assert.isFalse(
            JSON.serialize(retry).contains('recordId'),
            'Guest confirmation stays anonymous'
        );
        try {
            FinalGuestController.submitGuest(
                v.Form__c,
                original.replace('Upload respondent', 'Edited name')
            );
            Assert.fail('An edited response must not be confirmed');
        } catch (AuraHandledException e) {
            Assert.isTrue(
                e.getMessage().contains('already saved'),
                'Explain the original save'
            );
        }
        try {
            FinalGuestController.submitGuest(
                v.Form__c,
                FinalGuestTicketTestUtil.withTicket(
                    v.Form__c,
                    original.replace(key, 'f123456789abcdef0123456789abcdef')
                )
            );
            Assert.fail('A fresh attempt cannot use the old version');
        } catch (AuraHandledException e) {
            Assert.areEqual(
                'This form changed. Reload it before submitting.',
                e.getMessage(),
                'An empty optional upload must not hide a version change'
            );
        }
        Test.stopTest();
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Form_Submission__c WHERE Form__c = :v.Form__c],
            'One Freeform submission'
        );
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Form_Upload__c],
            'No file arrived'
        );
    }

    @IsTest
    static void openingUploadForArchivedVersionRequestsReload() {
        Form_Version__c v = FinalUploadTestData.published(false, 'Freeform');
        republish(v);
        Test.startTest();
        try {
            openGuestUpload(v);
            Assert.fail('Cannot open an upload on an archived version');
        } catch (AuraHandledException e) {
            Assert.areEqual(
                'This form changed. Reload it before submitting.',
                e.getMessage(),
                'The first submit can open an upload session after republish'
            );
        }
        Test.stopTest();
        Assert.areEqual(0, [SELECT COUNT() FROM Form_Upload__c], 'No upload');
    }

    @IsTest
    static void stagedFileOnOldVersionRequestsReload() {
        Form_Version__c v = FinalUploadTestData.published(false);
        String payload = guestUpload(v)
            .replace('stable-upload-key', '0123456789abcdef0123456789abcdef');
        republish(v);
        Test.startTest();
        try {
            FinalGuestController.submitGuest(v.Form__c, payload);
            Assert.fail('Cannot submit an old version with a staged file');
        } catch (AuraHandledException e) {
            Assert.areEqual(
                'This form changed. Reload it before submitting.',
                e.getMessage(),
                'A valid attachment is not a file verification error'
            );
        }
        Test.stopTest();
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Contact WHERE LastName = 'Upload respondent'],
            'No business record for a stale form'
        );
    }

    @IsTest
    static void removingUploadsOnRepublishStillRequestsReload() {
        Form_Version__c v = FinalUploadTestData.published(false, 'Freeform');
        Map<String, Object> body = FinalUploadTestData.payload(
            v,
            openGuestUpload(v),
            new List<Map<String, Object>>(),
            true
        );
        String payload = FinalGuestTicketTestUtil.withTicket(
            v.Form__c,
            JSON.serialize(body)
                .replace(
                    'stable-upload-key',
                    '123456789abcdef0123456789abcdef0'
                )
        );
        v.Spec_JSON__c = v.Spec_JSON__c.replace('stagedV1', 'inline');
        republish(v);
        Test.startTest();
        try {
            FinalGuestController.submitGuest(v.Form__c, payload);
            Assert.fail('Old upload session cannot submit to the new version');
        } catch (AuraHandledException e) {
            Assert.areEqual(
                'This form changed. Reload it before submitting.',
                e.getMessage(),
                'The previous version had staged uploads enabled'
            );
        }
        Test.stopTest();
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Form_Submission__c WHERE Form__c = :v.Form__c],
            'No submission against the replacement version'
        );
    }

    private static void republish(Form_Version__c v) {
        update new Form_Version__c(Id = v.Id, Status__c = 'Archived');
        insert new Form_Version__c(
            Form__c = v.Form__c,
            Version_Number__c = 2,
            Status__c = 'Published',
            Engine_Version__c = 1,
            Spec_JSON__c = v.Spec_JSON__c
        );
    }

    @IsTest
    static void changedAnswersWithSameGuestFileAreRefused() {
        Form_Version__c v = FinalUploadTestData.published(false);
        String payload = guestUpload(v);
        Test.startTest();
        FinalGuestController.submitGuest(v.Form__c, payload);
        try {
            FinalGuestController.submitGuest(
                v.Form__c,
                payload.replace('Upload respondent', 'Corrected name')
            );
            Assert.fail('Consumed files do not confirm edited answers');
        } catch (AuraHandledException e) {
            Assert.isTrue(
                e.getMessage().contains('already saved'),
                'Explain the earlier save'
            );
        }
        Test.stopTest();
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Contact WHERE LastName = 'Upload respondent'],
            'Original preserved'
        );
    }

    private static String openGuestUpload(Form_Version__c v) {
        Map<String, Object> opened = FinalGuestController.uploadRequest(
            JSON.serialize(
                new Map<String, Object>{
                    'action' => 'create',
                    'formId' => v.Form__c,
                    'versionId' => v.Id
                }
            )
        );
        return (String) opened.get('sessionToken');
    }

    private static String guestUpload(Form_Version__c v) {
        String token = openGuestUpload(v);
        Map<String, Object> slot = FinalGuestController.uploadRequest(
            JSON.serialize(
                new Map<String, Object>{
                    'action' => 'reserve',
                    'sessionToken' => token,
                    'elementId' => 'docs'
                }
            )
        );
        FinalUploadTestData.upload((String) slot.get('tag'), 'public.txt');
        return FinalGuestTicketTestUtil.withTicket(
            v.Form__c,
            JSON.serialize(
                FinalUploadTestData.payload(
                    v,
                    token,
                    new List<Map<String, Object>>{ slot },
                    true
                )
            )
        );
    }

    private static void assertLinked(
        FinalGuestController.GuestSubmitResult result,
        FinalGuestController.GuestSubmitResult replay
    ) {
        Assert.isTrue(result.success, 'Public-host submission succeeds');
        Assert.isTrue(
            replay.success,
            'Consumed attempt answers retry before used-ticket refusal'
        );
        Assert.isFalse(
            JSON.serialize(result).contains('recordId'),
            'Guest result discloses no record IDs'
        );
        Form_Upload__c a = [
            SELECT Result_Record_Id__c, Status__c
            FROM Form_Upload__c
            LIMIT 1
        ];
        Id target = (Id) a.Result_Record_Id__c;
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM ContentDocumentLink
                WHERE LinkedEntityId = :target
            ],
            'File linked to server-created record'
        );
        Assert.areEqual(
            'AllUsers',
            [
                SELECT Visibility
                FROM ContentDocumentLink
                WHERE LinkedEntityId = :target
                LIMIT 1
            ]
            .Visibility,
            'Guests cannot create InternalUsers links'
        );
    }
    @IsTest
    static void publicEndpointCannotUploadToPrivateForm() {
        Form_Version__c v = FinalUploadTestData.published(false);
        update new Form__c(Id = v.Form__c, Is_Public__c = false);
        Test.startTest();
        try {
            FinalGuestController.uploadRequest(
                JSON.serialize(
                    new Map<String, Object>{
                        'action' => 'create',
                        'formId' => v.Form__c,
                        'versionId' => v.Id
                    }
                )
            );
            Assert.fail('Private form accepted by public upload endpoint');
        } catch (AuraHandledException e) {
            Assert.areEqual(
                Label.Final_Run_UploadUnavailable,
                e.getMessage(),
                'Safe public gate refusal'
            );
        }
        republish(v);
        try {
            openGuestUpload(v);
            Assert.fail('An archived private version must remain unavailable');
        } catch (AuraHandledException e) {
            Assert.areEqual(
                Label.Final_Run_UploadUnavailable,
                e.getMessage(),
                'Private forms must not disclose a version change'
            );
        }
        Test.stopTest();
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Form_Upload__c],
            'No upload attempt created'
        );
    }
    @IsTest
    static void publicUploadRefusesDraftVersion() {
        Form_Version__c v = FinalUploadTestData.published(false);
        // Keep the parent eligible to isolate the version check.
        update new Form_Version__c(Id = v.Id, Status__c = 'Draft');

        Test.startTest();
        try {
            FinalGuestController.uploadRequest(
                JSON.serialize(
                    new Map<String, Object>{
                        'action' => 'create',
                        'formId' => v.Form__c,
                        'versionId' => v.Id
                    }
                )
            );
            Assert.fail('A Draft version must not receive an upload session');
        } catch (AuraHandledException e) {
            Assert.areEqual(
                Label.Final_Run_UploadUnavailable,
                e.getMessage(),
                'A draft is not a previously published version'
            );
        }
        Test.stopTest();

        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Form_Upload__c],
            'no upload attempt was created'
        );
    }

    @IsTest
    static void guestBase64CannotBeMixedWithReceipts() {
        Form_Version__c v = FinalUploadTestData.published(false);
        String token = (String) FinalGuestController.uploadRequest(
                JSON.serialize(
                    new Map<String, Object>{
                        'action' => 'create',
                        'formId' => v.Form__c,
                        'versionId' => v.Id
                    }
                )
            )
            .get('sessionToken');
        Map<String, Object> payload = FinalUploadTestData.payload(
            v,
            token,
            new List<Map<String, Object>>()
        );
        payload.put(
            'files',
            new List<Object>{
                new Map<String, Object>{
                    'elementId' => 'docs',
                    'base64' => 'c2FtcGxl',
                    'name' => 'sample.txt'
                }
            }
        );
        Test.startTest();
        try {
            FinalGuestController.submitGuest(
                v.Form__c,
                FinalGuestTicketTestUtil.withTicket(
                    v.Form__c,
                    JSON.serialize(payload)
                )
            );
            Assert.fail('Mixed transport accepted');
        } catch (AuraHandledException e) {
            Assert.areEqual(
                Label.Final_Run_UploadUnavailable,
                e.getMessage(),
                'Mixed transport refused'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void aPublicFormStillSendsWithNothingAttachedWhereUploadsAreOff() {
        Form_Version__c v = FinalUploadTestData.published(false);
        update new Final_Settings__c(
            Id = Final_Settings__c.getInstance('org').Id,
            Uploads_Enabled__c = false
        );
        String payload = FinalGuestTicketTestUtil.withTicket(
            v.Form__c,
            JSON.serialize(
                FinalUploadTestData.payload(
                    v,
                    null,
                    new List<Map<String, Object>>(),
                    true
                )
            )
        );
        Test.startTest();
        Assert.isTrue(
            FinalGuestController.submitGuest(v.Form__c, payload).success,
            'sent'
        );
        Test.stopTest();
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Contact WHERE LastName = 'Upload respondent'],
            'saved once'
        );
    }
}
