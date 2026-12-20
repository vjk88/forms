@IsTest
private with sharing class FinalFormActivityTest {
    private static Form_Version__c fixture(String kind) {
        FinalFormActivity.memory = new Map<Id, Long>();
        FinalFormActivity.fillingMemory = new Map<Id, Long>();
        FinalFormActivity.clockMs = Datetime.now().getTime();
        return FinalUploadTestData.published(false, kind);
    }

    private static Boolean warn(Form_Version__c version) {
        return FinalPublishWarnings.forPublish(
                version.Form__c,
                FinalSpecStore.read(version)
            )
            .recentActivity;
    }

    @IsTest
    static void guestLoadGivesFifteenMinutesWithoutPolling() {
        Form_Version__c version = fixture('Freeform');
        Test.startTest();
        Assert.isFalse(warn(version), 'No visitors yet');
        FinalGuestController.getGuestRuntimeSpecForLangs(version.Form__c, null);
        FinalFormActivity.clockMs += 899999;
        Assert.isTrue(
            warn(version),
            'A real guest load marks this published version'
        );
        FinalFormActivity.clockMs++;
        Assert.isFalse(
            warn(version),
            'Reading the warning cannot extend the window'
        );
        Test.stopTest();
    }

    @IsTest
    static void signedInFormAndVersionShareOneMarker() {
        Form_Version__c version = fixture('Survey');
        Test.startTest();
        FinalRuntimeController.getSpecEnvelope(version.Form__c, null);
        Assert.isTrue(warn(version), 'The respondent form route was served');
        FinalFormActivity.clockMs += 600000;
        FinalRuntimeController.getSpecEnvelope(null, version.Id);
        FinalFormActivity.clockMs += 600000;
        Assert.isTrue(warn(version), 'Second request extends the window');
        Assert.areEqual(
            1,
            FinalFormActivity.memory.size(),
            'One stamp per version'
        );
        Test.stopTest();
    }

    @IsTest
    static void studioDoesNotMarkItsOwnView() {
        Form_Version__c version = fixture('Form');
        Test.startTest();
        FinalSpecController.getSpecEnvelope(null, version.Id);
        Assert.isFalse(
            warn(version),
            'An author reading a version is not a respondent'
        );
        Test.stopTest();
    }

    @IsTest
    static void republishStartsANewWindow() {
        Form_Version__c version = fixture('Form');
        FinalFormActivity.recordActivity(version.Id);
        Form_Version__c nextVersion = version.clone(false, false, false, false);
        nextVersion.Version_Number__c = 2;
        Test.startTest();
        insert as user nextVersion;
        Assert.isFalse(
            warn(nextVersion),
            'The old version cannot warn for the new one'
        );
        Test.stopTest();
    }

    @IsTest
    static void uploadStatusRefreshesActivity() {
        Form_Version__c version = fixture('Form');
        String token = FinalUploadTestData.attempt(version);
        FinalFormActivity.clockMs += 900000;
        Test.startTest();
        FinalUploadTestData.call(
            new Map<String, Object>{
                'action' => 'status',
                'sessionToken' => token
            }
        );
        Assert.isTrue(
            warn(version),
            'A valid open upload session belongs to this version'
        );
        Test.stopTest();
    }

    @IsTest
    static void optionalPartitionCanBeUnavailable() {
        Form_Version__c version = fixture('Form');
        FinalFormActivity.memory = null;
        FinalFormActivity.partition = 'local.NoSuchActivityPartition';
        Test.startTest();
        Map<String, Object> served = FinalGuestController.getGuestRuntimeSpec(
            version.Form__c
        );
        Assert.areEqual(
            version.Id,
            served.get('versionId'),
            'Guest still receives the form'
        );
        Assert.isFalse(
            warn(version),
            'Keep the generic notice when the cache is unavailable'
        );
        Test.stopTest();
    }

    @IsTest
    static void cacheOperationsDoNotQueryOrWriteRecords() {
        Form_Version__c version = FinalUploadTestData.published(false);
        Test.startTest();
        FinalFormActivity.recordActivity(version.Id);
        Boolean marker = FinalFormActivity.isRecent(version.Id);
        Assert.isNotNull(
            marker,
            'A cache miss must also have a defined result'
        );
        Assert.areEqual(0, Limits.getQueries(), 'No new SOQL');
        Assert.areEqual(0, Limits.getDmlStatements(), 'No durable writes');
        Test.stopTest();
    }

    private static FinalPublishWarnings.PublishCheck check(
        Form_Version__c version
    ) {
        return FinalPublishWarnings.forPublish(
            version.Form__c,
            FinalSpecStore.read(version)
        );
    }

    @IsTest
    static void reportsMinutesSinceLastVisitWithoutFillingSignal() {
        Form_Version__c version = fixture('Freeform');
        Test.startTest();
        FinalGuestController.getGuestRuntimeSpecForLangs(version.Form__c, null);
        FinalFormActivity.clockMs += 3 * 60000 + 59999;
        FinalPublishWarnings.PublishCheck found = check(version);
        Assert.areEqual(3, found.lastActivityMinutes, 'Rounded down');
        Assert.isNull(found.fillingMinutes, 'Opening is not filling it out');
        Test.stopTest();
    }

    @IsTest
    static void uploadCountsAsFillingAndAsAVisit() {
        Form_Version__c version = fixture('Form');
        String token = FinalUploadTestData.attempt(version);
        FinalFormActivity.clockMs += 900000;
        Test.startTest();
        FinalUploadTestData.call(
            new Map<String, Object>{
                'action' => 'status',
                'sessionToken' => token
            }
        );
        FinalFormActivity.clockMs += 120000;
        FinalFormActivity.recordActivity(version.Id);
        FinalPublishWarnings.PublishCheck found = check(version);
        Assert.areEqual(0, found.lastActivityMinutes, 'A later visit');
        Assert.areEqual(2, found.fillingMinutes, 'The upload two minutes ago');
        Test.stopTest();
    }

    @IsTest
    static void staleFillingSignalIsDroppedButVisitStays() {
        Form_Version__c version = fixture('Form');
        FinalFormActivity.recordFilling(version.Id);
        FinalFormActivity.clockMs += 600000;
        FinalFormActivity.recordActivity(version.Id);
        FinalFormActivity.clockMs += 300000;
        Test.startTest();
        FinalPublishWarnings.PublishCheck found = check(version);
        Assert.areEqual(5, found.lastActivityMinutes, 'Visit is 5 minutes old');
        Assert.isNull(found.fillingMinutes, 'Filling signal is 15 minutes old');
        Test.stopTest();
    }

    @IsTest
    static void noActivityLeavesMinutesBlank() {
        Form_Version__c version = fixture('Form');
        Test.startTest();
        FinalPublishWarnings.PublishCheck found = check(version);
        Assert.isFalse(found.recentActivity, 'Nobody visited');
        Assert.isNull(found.lastActivityMinutes, 'No minutes to show');
        Test.stopTest();
    }
}
