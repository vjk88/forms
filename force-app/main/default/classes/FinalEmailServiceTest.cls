/**
 * The emails a submission causes. What matters most is what must NOT happen:
 * a lost answer, an email nobody asked for, or the same email twice.
 */
@IsTest
private class FinalEmailServiceTest {
    private static final String TYPED = 'typed@formmail.example.com';
    private static Form_Version__c version;

    private static Map<String, Object> copy(String destination, Boolean ours) {
        return new Map<String, Object>{
            'enabled' => true,
            'elementId' => 'el_mail',
            'destination' => destination,
            'useDefault' => ours
        };
    }

    private static void publish(
        List<Object> team,
        Map<String, Object> copy,
        Boolean anonymous
    ) {
        Map<String, Object> spec = new Map<String, Object>{
            'specVersion' => 1,
            'form' => new Map<String, Object>{ 'type' => 'survey' },
            'settings' => new Map<String, Object>{
                'anonymous' => anonymous,
                'emails' => new Map<String, Object>{
                    'team' => team,
                    'copy' => copy
                }
            },
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'p1',
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 's1',
                            'title' => 'About you',
                            'elements' => new List<Object>{
                                field('el_name', 'Your name', 'text'),
                                field('el_mail', 'Email address', 'email')
                            }
                        }
                    }
                }
            }
        };
        Form__c form = new Form__c(
            Name = 'Email fixture',
            Form_Type__c = 'Survey',
            Layout_Config__c = '{}',
            Schema_Snapshot__c = '{}',
            Status__c = 'Published'
        );
        insert form;
        version = new Form_Version__c(
            Form__c = form.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Spec_JSON__c = JSON.serialize(spec)
        );
        insert version;
    }

    private static Map<String, Object> field(
        String id,
        String label,
        String inputType
    ) {
        return new Map<String, Object>{
            'id' => id,
            'type' => 'field',
            'label' => label,
            'config' => new Map<String, Object>{ 'inputType' => inputType }
        };
    }

    private static FinalSubmitController.SubmitResult submit(
        String email,
        Boolean ticked,
        String key
    ) {
        Map<String, Object> answers = new Map<String, Object>{
            'el_name' => 'Ada <b>Lovelace</b>'
        };
        if (email != null) {
            answers.put('el_mail', email);
        }
        Map<String, Object> meta = new Map<String, Object>{
            'submissionKey' => key
        };
        if (ticked) {
            meta.put('emailCopy', true);
        }
        return FinalSubmitController.submitForm(
            version.Form__c,
            version.Id,
            JSON.serialize(
                new Map<String, Object>{ 'answers' => answers, 'meta' => meta }
            )
        );
    }

    private static final String KEY = '1234567890abcdef1234567890abcdef';

    private static List<Form_Recipient__c> rows() {
        return [
            SELECT
                Type__c,
                Status__c,
                Detail__c,
                Recipient_User__c,
                Recipient_Contact__c,
                Recipient_Email__c,
                Destination_Email__c,
                Related_Record_Id__c,
                Subject__c,
                Body__c,
                Use_Default__c
            FROM Form_Recipient__c
            ORDER BY Type__c, CreatedDate, Id
        ];
    }

    private static void room(Integer used) {
        FinalEmailService.testUsed = used;
        FinalEmailService.testMax = 100;
    }

    private static Contact person(String email) {
        Contact c = new Contact(LastName = 'Match', Email = email);
        insert c;
        return c;
    }

    @IsTest
    static void teamIsToldAndAnUntickedBoxSendsNoCopy() {
        publish(
            new List<Object>{ UserInfo.getUserId() },
            copy('answer', true),
            false
        );
        Test.startTest();
        FinalSubmitController.SubmitResult saved = submit(TYPED, false, KEY);
        Test.stopTest();
        List<Form_Recipient__c> made = rows();
        Assert.areEqual(1, made.size(), 'Only the team email');
        Assert.areEqual('Team', made[0].Type__c);
        Assert.areEqual(UserInfo.getUserId(), made[0].Recipient_User__c);
        Assert.areEqual(
            String.valueOf(saved.recordId),
            made[0].Related_Record_Id__c
        );
        Assert.isTrue(made[0].Body__c.contains('Your name'), 'The question');
        Assert.isTrue(
            made[0].Body__c.contains('Ada &lt;b&gt;Lovelace&lt;/b&gt;'),
            'An answer is text, never markup: ' + made[0].Body__c
        );
    }

    @IsTest
    static void aPlainAddressIsSentFromApex() {
        publish(new List<Object>(), copy('answer', true), false);
        room(0);
        Test.startTest();
        submit(TYPED, true, KEY);
        Test.stopTest();
        work(0);
        List<Form_Recipient__c> made = rows();
        Assert.areEqual(1, made.size());
        Assert.areEqual('Sent', made[0].Status__c, '' + made[0].Detail__c);
        Assert.areEqual(TYPED, made[0].Destination_Email__c);
        Assert.isNull(made[0].Recipient_Contact__c);
        Assert.isNull(made[0].Recipient_User__c);
    }

    @IsTest
    static void theOldestMatchingContactIsStampedAndGetsTheCopy() {
        Contact first = person(TYPED);
        Test.setCreatedDate(first.Id, Datetime.now().addDays(-3));
        person(TYPED);
        publish(new List<Object>(), copy('answer', true), false);
        Test.startTest();
        FinalSubmitController.SubmitResult saved = submit(TYPED, true, KEY);
        Test.stopTest();
        Assert.areEqual(first.Id, rows()[0].Recipient_Contact__c);
        Assert.areEqual(TYPED, rows()[0].Recipient_Email__c, 'As typed');
        Assert.areEqual(
            first.Id,
            [
                SELECT Respondent_Contact__c
                FROM Form_Response__c
                WHERE Id = :saved.recordId
            ]
            .Respondent_Contact__c
        );
    }

    @IsTest
    static void salesforceEmailFirstUsesTheirUserEmail() {
        publish(new List<Object>(), copy('salesforce', true), false);
        Test.startTest();
        submit(TYPED, true, KEY);
        Test.stopTest();
        Form_Recipient__c row = rows()[0];
        Assert.areEqual(UserInfo.getUserId(), row.Recipient_User__c);
        Assert.areEqual(UserInfo.getUserEmail(), row.Destination_Email__c);
        Assert.areEqual(TYPED, row.Recipient_Email__c);
    }

    @IsTest
    static void aBlankAnswerFallsBackToTheSignedInEmail() {
        publish(new List<Object>(), copy('answer', true), false);
        Test.startTest();
        submit(null, true, KEY);
        Test.stopTest();
        Assert.areEqual(UserInfo.getUserId(), rows()[0].Recipient_User__c);
    }

    @IsTest
    static void aPersonalLinkDecidesTheContact() {
        Contact linked = person('linked@formmail.example.com');
        person(TYPED);
        publish(new List<Object>(), copy('answer', true), false);
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            version.Spec_JSON__c
        );
        Map<String, Object> body = new Map<String, Object>{
            'answers' => new Map<String, Object>{ 'el_mail' => TYPED }
        };
        FinalEmailService.Match m = FinalEmailService.matchRespondent(
            spec,
            body,
            linked.Id
        );
        Assert.areEqual(linked.Id, m.contactId);
        Assert.isTrue(m.fromLink);
        // A link to something that isn't a Contact decides nothing.
        m = FinalEmailService.matchRespondent(spec, body, version.Form__c);
        Assert.areNotEqual(linked.Id, m.contactId);
        Assert.isFalse(m.fromLink);
    }

    @IsTest
    static void aFailedLookupStillSendsTheCopy() {
        person(TYPED);
        publish(new List<Object>(), copy('answer', true), false);
        room(0);
        FinalEmailService.testFailLookup = true;
        Test.startTest();
        FinalSubmitController.SubmitResult saved = submit(TYPED, true, KEY);
        Test.stopTest();
        work(0);
        Assert.isNotNull(saved.recordId, 'The answers are saved');
        Assert.areEqual('Sent', rows()[0].Status__c);
        Assert.isTrue(rows()[0].Detail__c.contains('lookup failed'));
    }

    @IsTest
    static void aRefusedSendIsFailedAndNeverTriedAgain() {
        Form_Recipient__c row = plain('Pending');
        insert row;
        FinalEmailService.testSendError = 'Refused';
        work(0);
        Assert.areEqual('Failed', rows()[0].Status__c);
        Assert.areEqual('Refused', rows()[0].Detail__c);
        FinalEmailService.testSendError = null;
        work(0);
        Assert.areEqual('Failed', rows()[0].Status__c, 'No second try');
    }

    @IsTest
    static void atNinetyFivePercentTheCopyWaitsAndPeopleAreToldOnce() {
        upsert new Final_Settings__c(
            Id = Final_Settings__c.getInstance('org')?.Id,
            Name = 'org',
            Email_Notice_Users__c = UserInfo.getUserId()
        );
        publish(new List<Object>(), copy('answer', true), false);
        room(95);
        Test.startTest();
        submit(TYPED, true, KEY);
        submit(TYPED, true, 'abcdef1234567890abcdef1234567890');
        Test.stopTest();
        List<Form_Recipient__c> made = rows();
        Assert.areEqual(3, made.size(), 'Two copies, one notice');
        Assert.areEqual('Waiting', made[0].Status__c);
        Assert.areEqual('Waiting', made[1].Status__c);
        Assert.areEqual('Notice', made[2].Type__c);
        Assert.areEqual(2, FinalEmailService.waitingCount());

        // Delivering the notice's event resets the seams.
        room(95);
        new FinalEmailWorker().sendHeld();
        Assert.areEqual(2, FinalEmailService.waitingCount(), 'Still no room');
        // Room for exactly one: the older one goes.
        room(94);
        new FinalEmailWorker().sendHeld();
        Assert.areEqual(1, FinalEmailService.waitingCount());
        room(0);
        new FinalEmailWorker().sendHeld();
        Assert.areEqual(0, FinalEmailService.waitingCount());
        Assert.areEqual(0, new FinalEmailWorker().sendHeld(), 'Nothing left');
    }

    @IsTest
    static void aFormThatSendsItsOwnOnlyGetsTheRow() {
        publish(new List<Object>(), copy('answer', false), false);
        room(100);
        Test.startTest();
        submit(TYPED, true, KEY);
        Test.stopTest();
        Assert.areEqual(1, rows().size());
        Assert.areEqual('Pending', rows()[0].Status__c);
        Assert.isFalse(rows()[0].Use_Default__c);
    }

    @IsTest
    static void aRepeatedAttemptSendsNothingMore() {
        publish(
            new List<Object>{ UserInfo.getUserId() },
            copy('answer', true),
            false
        );
        Test.startTest();
        submit(TYPED, true, KEY);
        submit(TYPED, true, KEY);
        Test.stopTest();
        Assert.areEqual(2, rows().size(), 'One team email, one copy');
    }

    @IsTest
    static void anAnonymousResponseCannotBeTracedToItsCopy() {
        person(TYPED);
        publish(new List<Object>(), copy('answer', true), true);
        Test.startTest();
        FinalSubmitController.SubmitResult saved = submit(TYPED, true, KEY);
        Test.stopTest();
        Assert.isNull(rows()[0].Related_Record_Id__c);
        Assert.isNull(
            [
                SELECT Respondent_Contact__c
                FROM Form_Response__c
                WHERE Id = :saved.recordId
            ]
            .Respondent_Contact__c
        );
    }

    @IsTest
    static void anInactiveTeammateIsSkippedWithTheReason() {
        User gone = new User(
            Username = 'gone.' +
                Crypto.getRandomLong() +
                '@formmail.example.com',
            LastName = 'Gone',
            Email = 'gone@formmail.example.com',
            Alias = 'gone',
            TimeZoneSidKey = 'America/Los_Angeles',
            LocaleSidKey = 'en_US',
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            IsActive = false,
            ProfileId = UserInfo.getProfileId()
        );
        System.runAs(new User(Id = UserInfo.getUserId())) {
            insert gone;
        }
        publish(new List<Object>{ gone.Id, 'not an id' }, null, false);
        Test.startTest();
        submit(TYPED, true, KEY);
        Test.stopTest();
        Assert.areEqual(1, rows().size());
        Assert.areEqual('Skipped', rows()[0].Status__c);
        Assert.isTrue(rows()[0].Detail__c.contains('not an active user'));
    }

    @IsTest
    static void aSelectionThatIsGoneIsNotSwapped() {
        publish(
            new List<Object>(),
            new Map<String, Object>{
                'enabled' => true,
                'elementId' => 'el_deleted'
            },
            false
        );
        FinalEmailService.Settings s = FinalEmailService.settingsOf(
            (Map<String, Object>) JSON.deserializeUntyped(version.Spec_JSON__c)
        );
        Assert.isTrue(s.copy);
        Assert.isNull(s.question);
    }

    private static Form_Recipient__c plain(String status) {
        return new Form_Recipient__c(
            Type__c = 'Copy',
            Status__c = status,
            Use_Default__c = true,
            Destination_Email__c = TYPED,
            Subject__c = 'S',
            Body__c = '<p>B</p>'
        );
    }

    /** One round of the sender, with this much of a 100-email limit used. */
    private static Integer work(Integer used) {
        room(used);
        return new FinalEmailWorker().sendHeld();
    }

    private static Integer count(String status) {
        return [
            SELECT COUNT()
            FROM Form_Recipient__c
            WHERE Status__c = :status
        ];
    }

    @IsTest
    static void aRushIsSentInRoundsThatFitTheLimits() {
        List<Form_Recipient__c> all = new List<Form_Recipient__c>();
        for (Integer i = 0; i < 200; i++) {
            all.add(plain('Pending'));
        }
        insert all;
        Test.startTest();
        Assert.areEqual(25, work(0));
        Assert.isTrue(Limits.getQueries() < 60, 'Room to spare in a round');
        Test.stopTest();
        Assert.areEqual(25, count('Sent'));
        Assert.areEqual(175, count('Pending'));
        // Room runs out part way: the rest wait, none fail.
        work(95);
        Assert.areEqual(175, count('Waiting'));
        Assert.areEqual(0, count('Failed'));
    }

    @IsTest
    static void onlyUnsentPlainAddressesAreSent() {
        Form_Recipient__c own = plain('Pending');
        own.Use_Default__c = false;
        Form_Recipient__c alert = plain('Pending');
        alert.Recipient_User__c = UserInfo.getUserId();
        insert new List<Form_Recipient__c>{ own, alert, plain('Failed') };
        Assert.areEqual(0, work(0));
        Assert.areEqual(2, count('Pending'));
        Test.startTest();
        FinalEmailSendAction.send(new List<Id>{ own.Id });
        Assert.areEqual(1, Limits.getQueueableJobs());
        Test.stopTest();
        Assert.areEqual(0, count('Sent'));
    }

    @IsTest
    static void anAlertThatNeverWentOutIsReported() {
        Form_Recipient__c alert = plain('Pending');
        alert.Recipient_User__c = UserInfo.getUserId();
        Form_Recipient__c own = plain('Pending');
        own.Use_Default__c = false;
        insert new List<Form_Recipient__c>{ alert, own };
        Test.setCreatedDate(alert.Id, Datetime.now().addHours(-1));
        Test.setCreatedDate(own.Id, Datetime.now().addHours(-1));
        new FinalEmailWorker().clean();
        Assert.areEqual(1, count('Failed'));
        Assert.areEqual(1, count('Pending'), 'A customer Flow may be slower');
        Boolean said = false;
        for (FinalHomeAttention.Item i : FinalHomeAttention.check().items) {
            said =
                said ||
                (i.kind == FinalHomeAttention.KIND_FAILED_EMAILS &&
                i.reason.contains('never sent it'));
        }
        Assert.isTrue(said, 'Forms Home says so');
    }

    @IsTest
    static void aRowSalesforceRefusesIsNotedAsFailed() {
        Form_Recipient__c bad = plain('Pending');
        bad.Subject__c = 'x'.repeat(300);
        FinalEmailService.save(new List<Form_Recipient__c>{ bad });
        Assert.areEqual(1, count('Failed'));
        Assert.isTrue(rows()[0].Detail__c.startsWith('Couldn’t be saved'));
    }

    @IsTest
    static void theTenMinuteJobStartsTheSender() {
        insert plain('Waiting');
        for (CronTrigger t : [
            SELECT Id
            FROM CronTrigger
            WHERE CronJobDetail.Name = :FinalEmailRetryJob.NAME
        ]) {
            System.abortJob(t.Id);
        }
        room(0);
        Test.startTest();
        new FinalEmailRetryJob().execute(null);
        Test.stopTest();
        Assert.areEqual(1, count('Sent'));
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM CronTrigger
                WHERE CronJobDetail.Name = :FinalEmailRetryJob.NAME
            ],
            'And books its next run'
        );
    }

    @IsTest
    static void aLongBodySplitsWithoutBreakingAnything() {
        Integer part = FinalSpecStore.PART;
        String emoji = String.fromCharArray(new List<Integer>{ 55357, 56832 });
        for (
            String html : new List<String>{
                'a'.repeat(part - 1),
                'a'.repeat(part),
                'a'.repeat(part + 1),
                'a'.repeat(part - 1) +
                emoji +
                'b',
                'a'.repeat(part - 1) + ' b',
                'a'.repeat(part) + ' b'
            }
        ) {
            Form_Recipient__c row = new Form_Recipient__c();
            Assert.isTrue(FinalEmailService.writeBody(row, html));
            String back =
                row.Body__c +
                (row.Body_2__c == null ? '' : row.Body_2__c) +
                (row.Body_3__c == null ? '' : row.Body_3__c);
            Assert.areEqual(html, back);
            Assert.areEqual(row.Body__c.trim(), row.Body__c, 'No edge space');
            Assert.isFalse(
                row.Body__c.endsWith(emoji.substring(0, 1)),
                'No half emoji'
            );
        }
        Form_Recipient__c tooLong = new Form_Recipient__c();
        Assert.isFalse(
            FinalEmailService.writeBody(tooLong, 'a'.repeat(part * 3 + 1))
        );
        Assert.areEqual('Failed', tooLong.Status__c);
        Assert.isNull(tooLong.Body__c, 'Never a partial copy');
    }

    @IsTest
    static void oldRowsAreClearedAndOldHeldCopiesFail() {
        List<Form_Recipient__c> all = new List<Form_Recipient__c>();
        for (
            String status : new List<String>{ 'Waiting', 'Waiting', 'Pending' }
        ) {
            all.add(
                new Form_Recipient__c(
                    Type__c = 'Copy',
                    Status__c = status,
                    Use_Default__c = false
                )
            );
        }
        insert all;
        Test.setCreatedDate(all[0].Id, Datetime.now().addDays(-8));
        new FinalEmailWorker().clean();
        Map<Id, Form_Recipient__c> left = new Map<Id, Form_Recipient__c>(
            rows()
        );
        Assert.areEqual('Failed', left.get(all[0].Id).Status__c);
        Assert.areEqual('Waiting', left.get(all[1].Id).Status__c);
        Assert.isTrue(left.containsKey(all[2].Id), 'A fresh one stays');
    }

    @IsTest
    static void theTenMinuteJobIsBookedOnce() {
        for (CronTrigger t : [
            SELECT Id
            FROM CronTrigger
            WHERE CronJobDetail.Name = :FinalEmailRetryJob.NAME
        ]) {
            System.abortJob(t.Id);
        }
        Test.startTest();
        FinalEmailRetryJob.start();
        FinalEmailRetryJob.start();
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM CronTrigger
                WHERE CronJobDetail.Name = :FinalEmailRetryJob.NAME
            ]
        );
        Test.stopTest();
    }

    // ------------------------------------------------------------ admin side

    @IsTest
    static void guestsNeverReceiveTheTeam() {
        publish(
            new List<Object>{ UserInfo.getUserId() },
            copy('answer', true),
            false
        );
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            version.Spec_JSON__c
        );
        FinalGuestController.projectForGuest(spec);
        String seen = JSON.serialize(spec);
        Assert.isFalse(seen.contains(UserInfo.getUserId()), seen);
        Assert.isTrue(seen.contains('el_mail'));
    }

    @IsTest
    static void homeSaysHowManyCopiesWait() {
        insert new List<Form_Recipient__c>{
            new Form_Recipient__c(Type__c = 'Copy', Status__c = 'Waiting'),
            new Form_Recipient__c(Type__c = 'Copy', Status__c = 'Waiting')
        };
        Integer found = 0;
        for (FinalHomeAttention.Item i : FinalHomeAttention.check().items) {
            if (i.kind == FinalHomeAttention.KIND_EMAILS) {
                found++;
                Assert.isTrue(i.reason.startsWith('2 response copies'));
            }
        }
        Assert.areEqual(1, found);
    }

    @IsTest
    static void usersAreFoundByNameAndInactiveOnesExplained() {
        String mine = UserInfo.getUserEmail();
        Boolean found = false;
        for (
            FinalUserPickerController.Person p : FinalUserPickerController.searchUsers(
                mine
            )
        ) {
            found = found || p.id == UserInfo.getUserId();
        }
        Assert.isTrue(found);
        Assert.isTrue(
            FinalUserPickerController.usersById(
                    new List<Id>{ UserInfo.getUserId() }
                )[0]
                .canReceive
        );
        Assert.isTrue(FinalUserPickerController.usersById(null).isEmpty());
        // A wildcard is text, not "everyone".
        Assert.isTrue(
            FinalUserPickerController.searchUsers('zz%zz_no').isEmpty()
        );
    }
}
