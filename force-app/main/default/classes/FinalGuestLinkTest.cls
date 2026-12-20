/**
 * FinalGuestLinkTest — SO-4 Tier 1 end-to-end: a minted record link resolves
 * to rule verdicts + the link Autofill rule's guest-ticked values (and
 * NOTHING else; the survey's own "Map to field" retired 2026-12-04), the kill switch
 * and expiry cut links off, a guest submit stamps the record ref from the
 * TOKEN, and the studio + invocable minters gate on read access.
 *
 * Runs on Job_Application__c (the org's Account has joke validation rules).
 */
@isTest
private class FinalGuestLinkTest {
    // The link Autofill rule fills el_name for guests (ticked) and el_salary
    // for signed-in people only (unticked); the gated element shows only when
    // the record's Applicant_Name is 'Ada'.
    private static String specJson() {
        Map<String, Object> elName = new Map<String, Object>{
            'id' => 'el_name',
            'type' => 'field',
            'label' => 'Name',
            'binding' => null,
            'config' => new Map<String, Object>{ 'inputType' => 'text' }
        };
        Map<String, Object> elSalary = new Map<String, Object>{
            'id' => 'el_salary',
            'type' => 'field',
            'label' => 'Salary',
            'binding' => null,
            'config' => new Map<String, Object>{ 'inputType' => 'number' }
        };
        Map<String, Object> elGated = new Map<String, Object>{
            'id' => 'el_gated',
            'type' => 'field',
            'label' => 'Gated',
            'binding' => null,
            'config' => new Map<String, Object>{ 'inputType' => 'text' },
            'visibility' => new Map<String, Object>{
                'action' => 'show',
                'logic' => 'all',
                'rules' => new List<Object>{
                    new Map<String, Object>{
                        'source' => 'record:Applicant_Name__c',
                        'operator' => 'equals',
                        'value' => 'Ada Lovelace'
                    }
                }
            }
        };
        Map<String, Object> spec = new Map<String, Object>{
            'form' => new Map<String, Object>{
                'type' => 'survey',
                'targetObject' => 'Job_Application__c'
            },
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'p1',
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 'sec_main',
                            'elements' => new List<Object>{
                                elName,
                                elSalary,
                                elGated
                            }
                        }
                    }
                }
            },
            'settings' => new Map<String, Object>{
                'prefill' => new Map<String, Object>{
                    'autofillRules' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 'af_survey_record',
                            'name' => 'The record this survey is about',
                            'enabled' => true,
                            'policy' => 'preserveEdits',
                            'source' => new Map<String, Object>{
                                'type' => 'link',
                                'objectApiName' => 'Job_Application__c'
                            },
                            'mappings' => new List<Object>{
                                new Map<String, Object>{
                                    'id' => 'm1',
                                    'from' => 'Applicant_Name__c',
                                    'to' => 'el_name',
                                    'guestAllowed' => true
                                },
                                new Map<String, Object>{
                                    'id' => 'm2',
                                    'from' => 'Desired_Salary__c',
                                    'to' => 'el_salary',
                                    'guestAllowed' => false
                                }
                            }
                        }
                    }
                }
            }
        };
        return JSON.serialize(spec);
    }

    private static Form__c makeGuestSurvey(String name) {
        Form__c form = new Form__c(
            Name = name,
            Form_Type__c = 'Survey',
            Status__c = 'Published',
            Is_Public__c = true,
            Primary_Context_Object__c = 'Job_Application__c'
        );
        insert form;
        insert new Form_Version__c(
            Form__c = form.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Spec_JSON__c = specJson()
        );
        return form;
    }

    /** The live version: guest submit needs it whenever Autofill is on
     *  (the specs here carry a link Autofill rule). */
    private static Id liveVersionId(Id formId) {
        return [
            SELECT Id
            FROM Form_Version__c
            WHERE Form__c = :formId AND Status__c = 'Published'
            LIMIT 1
        ]
        .Id;
    }

    private static Job_Application__c makeRecord() {
        Job_Application__c ja = new Job_Application__c(
            Applicant_Name__c = 'Ada Lovelace',
            Desired_Salary__c = 250
        );
        insert ja;
        return ja;
    }

    /** Object read so the studio/invocable USER_MODE + access checks pass. */
    private static void grantJobAppAccess() {
        PermissionSet ps = new PermissionSet(
            Name = 'SO4LinkTestPS',
            Label = 'SO4LinkTestPS'
        );
        System.runAs(new User(Id = UserInfo.getUserId())) {
            insert ps;
            insert new ObjectPermissions(
                ParentId = ps.Id,
                SobjectType = 'Job_Application__c',
                PermissionsRead = true,
                PermissionsCreate = true,
                PermissionsEdit = true
            );
            // the studio's invalidateLinks writes this field WITH USER_MODE
            insert new FieldPermissions(
                ParentId = ps.Id,
                SobjectType = 'Form__c',
                Field = 'Form__c.Links_Invalidated_On__c',
                PermissionsRead = true,
                PermissionsEdit = true
            );
            // Tier 2: the tracked mint does `insert as user` on the invitation
            insert new ObjectPermissions(
                ParentId = ps.Id,
                SobjectType = 'Survey_Invitation__c',
                PermissionsRead = true,
                PermissionsCreate = true,
                PermissionsEdit = true
            );
            List<FieldPermissions> invFls = new List<FieldPermissions>();
            for (
                String f : new List<String>{
                    'Form__c',
                    'Record_Id__c',
                    'Record_Type__c',
                    'Recipient__c',
                    'Expires_On__c',
                    'Single_Use__c',
                    'Revoked__c',
                    'Responded_On__c',
                    'Sent_On__c'
                }
            ) {
                invFls.add(
                    new FieldPermissions(
                        ParentId = ps.Id,
                        SobjectType = 'Survey_Invitation__c',
                        Field = 'Survey_Invitation__c.' + f,
                        PermissionsRead = true,
                        PermissionsEdit = true
                    )
                );
            }
            insert invFls;
            insert new PermissionSetAssignment(
                AssigneeId = UserInfo.getUserId(),
                PermissionSetId = ps.Id
            );
        }
    }

    @isTest
    static void guestContextReturnsVerdictsAndOptedPrefillOnly() {
        Form__c form = makeGuestSurvey('Ctx');
        Job_Application__c ja = makeRecord();
        Test.startTest();
        String token = FinalSurveyTokenService.mint(
            form.Id,
            ja.Id,
            'Job_Application__c'
        );
        Map<String, Object> ctx = FinalGuestController.getGuestRecordContext(
            form.Id,
            token
        );
        Test.stopTest();
        Map<String, Object> facts = (Map<String, Object>) ctx.get('ruleFacts');
        Map<String, Object> filled = (Map<String, Object>) ((Map<String, Object>) ((List<Object>) ctx.get(
                'autofill'
            ))[0])
            .get('values');
        // Guests see the rule's source as an alias, never the field name
        // (review 1-2); the verdict rides under the same alias.
        System.assertEquals(
            true,
            facts.get('record:r1|equals|Ada Lovelace'),
            'record rule froze to a TRUE verdict'
        );
        System.assert(
            !JSON.serialize(facts).contains('Applicant_Name__c'),
            'no field API name in the fact keys'
        );
        System.assertEquals(
            'Ada Lovelace',
            filled.get('el_name'),
            'a guest-ticked link mapping fills'
        );
        System.assert(
            !filled.containsKey('el_salary'),
            'an unticked link mapping never fills for a guest'
        );
        System.assertEquals(
            0,
            ((Map<String, Object>) ctx.get('prefill')).size(),
            'the survey’s per-question prefill is gone'
        );
    }

    @isTest
    static void killSwitchInvalidatesOutstandingLinks() {
        Form__c form = makeGuestSurvey('Kill');
        Job_Application__c ja = makeRecord();
        String token = FinalSurveyTokenService.mint(
            form.Id,
            ja.Id,
            'Job_Application__c'
        );
        // stamp the cutoff AFTER the token's issue instant
        form.Links_Invalidated_On__c = Datetime.now().addDays(1);
        update form;
        Test.startTest();
        Map<String, Object> ctx = FinalGuestController.getGuestRecordContext(
            form.Id,
            token
        );
        Test.stopTest();
        Map<String, Object> facts = (Map<String, Object>) ctx.get('ruleFacts');
        System.assert(
            facts.isEmpty(),
            'a link older than the kill-switch cutoff yields no context'
        );
    }

    @isTest
    static void expiredTokenYieldsNoContext() {
        Form__c form = makeGuestSurvey('Exp');
        Job_Application__c ja = makeRecord();
        Long past = Datetime.now().addDays(-40).getTime();
        Long expired = Datetime.now().addDays(-10).getTime();
        String token = FinalSurveyTokenService.buildToken(
            form.Id,
            ja.Id,
            'Job_Application__c',
            past,
            expired
        );
        Test.startTest();
        Map<String, Object> ctx = FinalGuestController.getGuestRecordContext(
            form.Id,
            token
        );
        Test.stopTest();
        System.assert(
            ((Map<String, Object>) ctx.get('ruleFacts')).isEmpty(),
            'an expired token yields no context'
        );
    }

    @isTest
    static void tokenForAnotherFormIsIgnored() {
        Form__c formA = makeGuestSurvey('A');
        Form__c formB = makeGuestSurvey('B');
        Job_Application__c ja = makeRecord();
        String tokenA = FinalSurveyTokenService.mint(
            formA.Id,
            ja.Id,
            'Job_Application__c'
        );
        Test.startTest();
        Map<String, Object> ctx = FinalGuestController.getGuestRecordContext(
            formB.Id,
            tokenA
        );
        Test.stopTest();
        System.assert(
            ((Map<String, Object>) ctx.get('ruleFacts')).isEmpty(),
            'a token minted for form A never resolves against form B'
        );
    }

    @isTest
    static void guestSubmitStampsRecordRefFromToken() {
        Form__c form = makeGuestSurvey('Stamp');
        Job_Application__c ja = makeRecord();
        String token = FinalSurveyTokenService.mint(
            form.Id,
            ja.Id,
            'Job_Application__c'
        );
        String payload = JSON.serialize(
            new Map<String, Object>{
                'answers' => new Map<String, Object>{ 'el_name' => 'Ada' },
                'repeats' => new Map<String, Object>(),
                'meta' => new Map<String, Object>{
                    'rt' => token,
                    'specVersionId' => liveVersionId(form.Id)
                }
            }
        );
        Test.startTest();
        FinalGuestController.submitGuest(
            form.Id,
            FinalGuestTicketTestUtil.withTicket(form.Id, payload)
        );
        Test.stopTest();
        Form_Response__c resp = [
            SELECT Related_Record_Id__c, Related_Record_Type__c
            FROM Form_Response__c
            ORDER BY CreatedDate DESC
            LIMIT 1
        ];
        System.assertEquals(
            String.valueOf(ja.Id),
            resp.Related_Record_Id__c,
            'response stamped with the token-sourced record Id'
        );
        System.assertEquals(
            'Job_Application__c',
            resp.Related_Record_Type__c,
            'and the object type'
        );
    }

    @isTest
    static void deletedRecordIsUnavailableAndStatelessResponseHasNoReference() {
        Form__c form = makeGuestSurvey('Deleted link target');
        Id versionId = liveVersionId(form.Id);
        Job_Application__c target = makeRecord();
        String token = FinalSurveyTokenService.mint(
            form.Id,
            target.Id,
            'Job_Application__c'
        );
        Assert.areEqual(
            'applied',
            FinalGuestController.getGuestAutofillContext(
                    form.Id,
                    versionId,
                    token
                )
                .get('status')
        );

        // This respondent already has the form open when the record disappears.
        delete target;
        Assert.areEqual(
            'unavailable',
            FinalGuestController.getGuestAutofillContext(
                    form.Id,
                    versionId,
                    token
                )
                .get('status')
        );
        FinalGuestController.GuestSubmitResult result = FinalGuestController.submitGuest(
            form.Id,
            FinalGuestTicketTestUtil.withTicket(
                form.Id,
                subPayloadWithVersion(token, versionId)
            )
        );
        Assert.isTrue(result.success);
        Form_Response__c response = [
            SELECT Related_Record_Id__c, Related_Record_Type__c
            FROM Form_Response__c
            WHERE Form_Version__c = :versionId
        ];
        Assert.isNull(response.Related_Record_Id__c);
        Assert.isNull(response.Related_Record_Type__c);
    }

    @isTest
    static void deletedTargetSavesTrackedSubmitWithoutRecordAndUsesInvitation() {
        grantJobAppAccess();
        Form__c form = makeGuestSurvey('Deleted invitation target');
        Job_Application__c target = makeRecord();
        String token;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            token = (String) FinalStudioController.mintTrackedLink(
                    form.Id,
                    target.Id,
                    null,
                    true
                )
                .get('token');
        }
        Id versionId = liveVersionId(form.Id);
        Assert.areEqual(
            'applied',
            FinalGuestController.getGuestAutofillContext(
                    form.Id,
                    versionId,
                    token
                )
                .get('status')
        );
        delete target;
        // Owner ruling (4-2): save the answers without the record, and the
        // invitation still counts as used.
        FinalGuestController.GuestSubmitResult result = FinalGuestController.submitGuest(
            form.Id,
            FinalGuestTicketTestUtil.withTicket(
                form.Id,
                subPayloadWithVersion(token, versionId)
            )
        );
        Assert.isTrue(result.success);
        Form_Response__c response = [
            SELECT Related_Record_Id__c, Related_Record_Type__c
            FROM Form_Response__c
            WHERE Form_Version__c = :versionId
        ];
        Assert.isNull(response.Related_Record_Id__c);
        Assert.isNull(response.Related_Record_Type__c);
        Assert.isNotNull(
            [
                SELECT Responded_On__c
                FROM Survey_Invitation__c
                WHERE Form__c = :form.Id
            ]
            .Responded_On__c,
            'A single-use invitation is used even when its record is gone.'
        );
    }

    @isTest
    static void guestSubmitWithoutTokenLeavesRefBlank() {
        Form__c form = makeGuestSurvey('NoTok');
        String payload = JSON.serialize(
            new Map<String, Object>{
                'answers' => new Map<String, Object>{ 'el_name' => 'x' },
                'repeats' => new Map<String, Object>(),
                'meta' => new Map<String, Object>{
                    'specVersionId' => liveVersionId(form.Id)
                }
            }
        );
        Test.startTest();
        FinalGuestController.submitGuest(
            form.Id,
            FinalGuestTicketTestUtil.withTicket(form.Id, payload)
        );
        Test.stopTest();
        Form_Response__c resp = [
            SELECT Related_Record_Id__c
            FROM Form_Response__c
            ORDER BY CreatedDate DESC
            LIMIT 1
        ];
        System.assertEquals(
            null,
            resp.Related_Record_Id__c,
            'a tokenless submit is byte-identical to today — no stamp'
        );
    }

    @isTest
    static void studioMintAndInvalidate() {
        grantJobAppAccess();
        Form__c form = makeGuestSurvey('Studio');
        Map<String, Object> res;
        Datetime cutoff;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Job_Application__c ja = makeRecord();
            Test.startTest();
            res = FinalStudioController.mintRecordLink(form.Id, ja.Id);
            cutoff = FinalStudioController.invalidateLinks(form.Id);
            Test.stopTest();
        }
        System.assert(
            ((String) res.get('query')).contains('c__rt='),
            'mint returns a ready-to-append link query'
        );
        System.assert(
            ((String) res.get('query')).contains('c__formId='),
            'query carries the form id for the guest host'
        );
        Assert.isNull(
            res.get('url'),
            'An unconfigured public page still returns the link query alone.'
        );
        System.assertNotEquals(null, cutoff, 'invalidate returns the cutoff');
        Form__c after = [
            SELECT Links_Invalidated_On__c
            FROM Form__c
            WHERE Id = :form.Id
        ];
        System.assertNotEquals(
            null,
            after.Links_Invalidated_On__c,
            'the kill-switch timestamp is stamped'
        );
    }

    @isTest
    static void invocableMintsAndReportsErrors() {
        grantJobAppAccess();
        Form__c form = makeGuestSurvey('Invoke');
        String publicPage = 'https://example.com/site/forms';
        List<FinalSurveyLinkInvocable.Result> results;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            insert new Final_Settings__c(
                Name = 'org',
                Public_Form_Page__c = publicPage
            );
            Job_Application__c ja = makeRecord();
            FinalSurveyLinkInvocable.Request ok = new FinalSurveyLinkInvocable.Request();
            ok.formId = form.Id;
            ok.recordId = ja.Id;
            // wrong-object request → a per-row error, never a batch failure
            Contact c = new Contact(LastName = 'Wrong');
            insert c;
            FinalSurveyLinkInvocable.Request bad = new FinalSurveyLinkInvocable.Request();
            bad.formId = form.Id;
            bad.recordId = c.Id;
            Test.startTest();
            results = FinalSurveyLinkInvocable.createLinks(
                new List<FinalSurveyLinkInvocable.Request>{ ok, bad }
            );
            Test.stopTest();
        }
        System.assertEquals(2, results.size(), 'one result per request');
        System.assert(
            String.isNotBlank(results[0].token),
            'valid request mints a token'
        );
        String query = '?c__formId=' + form.Id + '&c__rt=' + results[0].token;
        Assert.areEqual(
            query,
            results[0].query,
            'Existing Flow callers still receive the same query format.'
        );
        Assert.areEqual(
            publicPage + '?f=invoke&c__rt=' + results[0].token,
            results[0].url,
            'Public survey invitations also have a complete URL.'
        );
        Assert.isNull(results[1].url, 'A refused request has no public URL.');
        System.assert(
            String.isNotBlank(results[1].error),
            'wrong-object request reports an error, no token'
        );
        System.assertEquals(
            null,
            results[1].token,
            'no token for the bad request'
        );
    }

    @IsTest
    static void studioMintReturnsCompletePublicInvitation() {
        grantJobAppAccess();
        Form__c form = makeGuestSurvey('Complete public invitation');
        String publicPage = 'https://example.com/site/forms';
        Map<String, Object> result;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            insert new Final_Settings__c(
                Name = 'org',
                Public_Form_Page__c = publicPage,
                Short_Links_Ready__c = true
            );
            Job_Application__c record = makeRecord();

            Test.startTest();
            result = FinalStudioController.mintRecordLink(form.Id, record.Id);
            Test.stopTest();
        }

        String query =
            '?c__formId=' +
            form.Id +
            '&c__rt=' +
            (String) result.get('token');
        Assert.areEqual(
            query,
            result.get('query'),
            'Studio still returns the link query.'
        );
        Assert.areEqual(
            publicPage +
                '/complete-public-invitation?c__rt=' +
                (String) result.get('token'),
            result.get('url'),
            'An active public survey receives a complete invitation.'
        );
    }

    @isTest
    static void invocableEdgeCasesAndTrackedLinks() {
        grantJobAppAccess();
        Form__c form = makeGuestSurvey('Invoke edges');
        Form__c gone = new Form__c(
            Name = 'Deleted',
            Primary_Context_Object__c = 'Contact'
        );
        insert gone;
        Id goneId = gone.Id;
        delete gone;
        List<FinalSurveyLinkInvocable.Result> results;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Job_Application__c ja = makeRecord();
            FinalSurveyLinkInvocable.Request noForm = new FinalSurveyLinkInvocable.Request();
            noForm.recordId = ja.Id;
            FinalSurveyLinkInvocable.Request missing = new FinalSurveyLinkInvocable.Request();
            missing.formId = goneId;
            missing.recordId = ja.Id;
            FinalSurveyLinkInvocable.Request tracked = new FinalSurveyLinkInvocable.Request();
            tracked.formId = form.Id;
            tracked.recordId = ja.Id;
            tracked.tracked = true;
            tracked.singleUse = true;
            tracked.ttlDays = 3;
            Test.startTest();
            Assert.isTrue(
                FinalSurveyLinkInvocable.createLinks(null).isEmpty(),
                'no requests, no results'
            );
            results = FinalSurveyLinkInvocable.createLinks(
                new List<FinalSurveyLinkInvocable.Request>{
                    noForm,
                    missing,
                    tracked
                }
            );
            Test.stopTest();
        }
        Assert.areEqual('Form Id is required.', results[0].error);
        Assert.areEqual('FORM_NOT_FOUND', results[1].error);
        Assert.isTrue(
            String.isNotBlank(results[2].token),
            'a tracked link still mints a token'
        );
        Assert.isTrue(results[2].query.contains('c__rt='), 'query is ready');
    }

    // Review 9-1: a Flow batch of 200 tracked links used to die at about 75
    // rows (one insert + one event publish per row → 150 DML statements).
    @isTest
    static void invocableMintsTwoHundredTrackedLinksInOneInsert() {
        grantJobAppAccess();
        Form__c form = makeGuestSurvey('Invoke 200');
        List<FinalSurveyLinkInvocable.Result> results;
        Integer dmlUsed;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Job_Application__c ja = makeRecord();
            List<FinalSurveyLinkInvocable.Request> reqs = new List<FinalSurveyLinkInvocable.Request>();
            for (Integer i = 0; i < 200; i++) {
                FinalSurveyLinkInvocable.Request r = new FinalSurveyLinkInvocable.Request();
                r.formId = form.Id;
                r.recordId = ja.Id;
                r.tracked = true;
                r.recipient = 'person' + i + '@example.com';
                reqs.add(r);
            }
            Test.startTest();
            results = FinalSurveyLinkInvocable.createLinks(reqs);
            dmlUsed = Limits.getDmlStatements();
            Test.stopTest();
        }
        Assert.areEqual(200, results.size(), 'one result per request');
        for (FinalSurveyLinkInvocable.Result r : results) {
            Assert.isNull(r.error, 'no row fails: ' + r.error);
            Assert.isTrue(String.isNotBlank(r.token), 'every row mints');
        }
        Assert.areEqual(
            200,
            [SELECT COUNT() FROM Survey_Invitation__c WHERE Form__c = :form.Id],
            'every tracked row saved its invitation'
        );
        // one insert + one event publish, whatever the batch size, plus the
        // link key's one-time setup (FinalLinkKeys inserts it on first use)
        Assert.isTrue(dmlUsed <= 3, 'DML statements used: ' + dmlUsed);
    }

    @isTest
    static void invocableRefusesAnOverlongLifetimePerRow() {
        grantJobAppAccess();
        Form__c form = makeGuestSurvey('Invoke ttl');
        List<FinalSurveyLinkInvocable.Result> results;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Job_Application__c ja = makeRecord();
            FinalSurveyLinkInvocable.Request huge = new FinalSurveyLinkInvocable.Request();
            huge.formId = form.Id;
            huge.recordId = ja.Id;
            huge.tracked = true;
            huge.ttlDays = 2000000000;
            FinalSurveyLinkInvocable.Request longest = new FinalSurveyLinkInvocable.Request();
            longest.formId = form.Id;
            longest.recordId = ja.Id;
            longest.tracked = true;
            longest.ttlDays = FinalSurveyLinkInvocable.MAX_TTL_DAYS;
            FinalSurveyLinkInvocable.Request plain = new FinalSurveyLinkInvocable.Request();
            plain.formId = form.Id;
            plain.recordId = ja.Id;
            Test.startTest();
            results = FinalSurveyLinkInvocable.createLinks(
                new List<FinalSurveyLinkInvocable.Request>{
                    huge,
                    longest,
                    plain
                }
            );
            Test.stopTest();
        }
        Assert.areEqual(
            'Link lifetime can be at most 3650 days.',
            results[0].error
        );
        Assert.isNull(results[0].token, 'no token for the refused row');
        Assert.isNull(results[1].error, 'the cap itself is allowed');
        Assert.isTrue(String.isNotBlank(results[1].token), 'cap row mints');
        Assert.isTrue(String.isNotBlank(results[2].token), 'untracked mints');
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Survey_Invitation__c WHERE Form__c = :form.Id],
            'only the accepted tracked row saved an invitation'
        );
    }

    // Review 1-1 / 1-2: the guest's survey spec names no object or field:
    // no "Map to field" mapping and no record: field in a rule source.
    @isTest
    static void guestSurveySpecCarriesNoObjectOrFieldNames() {
        // the survey fixture's spec (mapping + a record: rule), projected
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            specJson()
        );
        System.assert(
            JSON.serialize(spec).contains('Applicant_Name__c'),
            'fixture really carries the field names'
        );
        Test.startTest();
        FinalGuestController.projectForGuest(spec);
        Test.stopTest();
        String json = JSON.serialize(spec);
        for (
            String name : new List<String>{
                'Job_Application__c',
                'Applicant_Name__c',
                'Desired_Salary__c'
            }
        ) {
            System.assert(!json.contains(name), 'guest spec leaks ' + name);
        }
        System.assert(
            json.contains('"source":"record:r1"'),
            'the record rule keeps an aliased source: ' + json
        );
    }

    // Review 1-2 on the version-aware endpoint the public site calls: the
    // verdict for a record rule arrives under the projected spec's alias.
    @isTest
    static void guestAutofillContextUsesTheAliasedRecordSource() {
        grantJobAppAccess();
        Form__c form = makeGuestClassicFormWithAutofill('Alias ctx');
        Form_Version__c v = [
            SELECT Id, Spec_JSON__c
            FROM Form_Version__c
            WHERE Form__c = :form.Id AND Status__c = 'Published'
            LIMIT 1
        ];
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            v.Spec_JSON__c
        );
        Map<String, Object> page = (Map<String, Object>) ((List<Object>) spec.get(
            'pages'
        ))[0];
        Map<String, Object> sec = (Map<String, Object>) ((List<Object>) page.get(
            'sections'
        ))[0];
        Map<String, Object> elSalary = (Map<String, Object>) ((List<Object>) sec.get(
            'elements'
        ))[1];
        elSalary.put(
            'visibility',
            new Map<String, Object>{
                'action' => 'show',
                'logic' => 'all',
                'rules' => new List<Object>{
                    new Map<String, Object>{
                        'source' => 'record:Applicant_Name__c',
                        'operator' => 'equals',
                        'value' => 'Ada Lovelace'
                    }
                }
            }
        );
        v.Spec_JSON__c = JSON.serialize(spec);
        update v;
        String token;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Job_Application__c ja = makeRecord();
            token = (String) FinalStudioController.mintRecordLink(
                    form.Id,
                    ja.Id
                )
                .get('token');
        }

        Test.startTest();
        Map<String, Object> runtime = FinalGuestController.getGuestRuntimeSpecForLangs(
            form.Id,
            null
        );
        Map<String, Object> ctx = FinalGuestController.getGuestAutofillContext(
            form.Id,
            v.Id,
            token
        );
        Test.stopTest();

        String specJson = JSON.serialize(runtime.get('spec'));
        System.assert(
            !specJson.contains('Applicant_Name__c'),
            'projected spec names no field: ' + specJson
        );
        System.assert(specJson.contains('"source":"record:r1"'), specJson);
        System.assertEquals('applied', (String) ctx.get('status'));
        Map<String, Object> facts = (Map<String, Object>) ctx.get('ruleFacts');
        System.assertEquals(
            true,
            facts.get('record:r1|equals|Ada Lovelace'),
            'verdict under the alias: ' + JSON.serialize(facts)
        );
        System.assert(
            !JSON.serialize(facts).contains('Applicant_Name__c'),
            'no field API name in the fact keys'
        );
    }

    // Round 2, gap 3: a rule on the signed-in person (`user:Title`) reaches a
    // guest as `user:uN` (first-seen order) on pages, sections, questions and
    // validation gates; record rows keep their own aliases.
    @isTest
    static void guestUserRuleSourcesAreAliased() {
        Map<String, Object> pageRule = userRow('user:Title', 'Boss');
        Map<String, Object> secRule = userRow('user:Profile.Name', 'Admin');
        Map<String, Object> elRule = userRow('user:Title', 'CEO');
        Map<String, Object> whenRule = userRow('user:Department', 'Ops');
        Map<String, Object> recordRule = new Map<String, Object>{
            'source' => 'record:Applicant_Name__c',
            'operator' => 'equals',
            'value' => 'Ada'
        };
        Map<String, Object> spec = new Map<String, Object>{
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'p1',
                    'visibility' => rulesOf(pageRule),
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 's1',
                            'visibility' => rulesOf(secRule),
                            'elements' => new List<Object>{
                                new Map<String, Object>{
                                    'id' => 'el_a',
                                    'type' => 'field',
                                    'visibility' => new Map<String, Object>{
                                        'rules' => new List<Object>{
                                            elRule,
                                            recordRule
                                        }
                                    },
                                    'validation' => new List<Object>{
                                        new Map<String, Object>{
                                            'when' => rulesOf(whenRule)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        };
        Test.startTest();
        FinalGuestController.projectForGuest(spec);
        Test.stopTest();
        System.assertEquals('user:u1', pageRule.get('source'));
        System.assertEquals('user:u2', secRule.get('source'));
        System.assertEquals('user:u1', elRule.get('source'), 'same field');
        System.assertEquals('user:u3', whenRule.get('source'));
        System.assertEquals('record:r1', recordRule.get('source'));
        String json = JSON.serialize(spec);
        for (
            String name : new List<String>{
                'Title',
                'Profile',
                'Department',
                'Applicant'
            }
        ) {
            System.assert(!json.contains(name), 'guest spec leaks ' + name);
        }
    }

    private static Map<String, Object> userRow(String source, String value) {
        return new Map<String, Object>{
            'source' => source,
            'operator' => 'equals',
            'value' => value
        };
    }

    private static Map<String, Object> rulesOf(Map<String, Object> row) {
        return new Map<String, Object>{ 'rules' => new List<Object>{ row } };
    }

    // Review 1-2: with several fields, places and operators, every rule row
    // the guest's spec carries finds its verdict under the same alias, and a
    // verdict that matches no row is dropped rather than sent by field name.
    @isTest
    static void aliasesAgreeAcrossFieldsPlacesAndOperators() {
        Map<String, Object> el = new Map<String, Object>{
            'id' => 'el_a',
            'type' => 'field',
            'visibility' => new Map<String, Object>{
                'rules' => new List<Object>{
                    new Map<String, Object>{
                        'source' => 'record:Desired_Salary__c',
                        'operator' => 'greaterThan',
                        'value' => 100
                    }
                }
            },
            'validation' => new List<Object>{
                new Map<String, Object>{
                    'when' => new Map<String, Object>{
                        'rules' => new List<Object>{
                            new Map<String, Object>{
                                'source' => 'record:Applicant_Name__c',
                                'operator' => 'notEquals',
                                'value' => null
                            }
                        }
                    }
                }
            }
        };
        Map<String, Object> spec = new Map<String, Object>{
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'p1',
                    'visibility' => new Map<String, Object>{
                        'rules' => new List<Object>{
                            new Map<String, Object>{
                                'source' => 'record:Applicant_Name__c',
                                'operator' => 'equals',
                                'value' => 'Ada'
                            }
                        }
                    },
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 's1',
                            'elements' => new List<Object>{ el }
                        }
                    }
                }
            }
        };
        Map<String, Object> ctx = new Map<String, Object>{
            'ruleFacts' => new Map<String, Boolean>{
                'record:Applicant_Name__c|equals|Ada' => true,
                'record:Desired_Salary__c|greaterThan|100' => false,
                'record:Applicant_Name__c|notEquals|' => true,
                'record:Stray__c|equals|x' => true
            }
        };
        Test.startTest();
        FinalGuestController.aliasRuleFacts(spec, ctx);
        FinalGuestController.projectForGuest(spec);
        Test.stopTest();

        Map<String, Object> facts = (Map<String, Object>) ctx.get('ruleFacts');
        // first-seen numbering; the stray verdict is dropped
        System.assertEquals(3, facts.size(), JSON.serialize(facts));
        System.assertEquals(true, facts.get('record:r1|equals|Ada'));
        System.assertEquals(false, facts.get('record:r2|greaterThan|100'));
        System.assertEquals(true, facts.get('record:r1|notEquals|'));
        // every projected row's own key (as the browser builds it) resolves
        Integer rows = 0;
        for (
            Map<String, Object> row : FinalSurveyObjectController.recordRuleRows(
                spec
            )
        ) {
            rows++;
            String key = FinalSurveyObjectController.factKey(
                (String) row.get('source'),
                (String) row.get('operator'),
                row.get('value')
            );
            System.assert(facts.containsKey(key), 'no verdict for ' + key);
        }
        System.assertEquals(3, rows, 'all three rows are record rows');
        System.assert(
            !JSON.serialize(spec).contains('__c'),
            'no field name left in the spec: ' + JSON.serialize(spec)
        );
    }

    // Review 1-3: a guest's lookup question keeps only the filter rows'
    // $field. answers; object, display, search and filter fields stay home.
    @isTest
    static void guestLookupConfigIsAStub() {
        Map<String, Object> lookupEl = new Map<String, Object>{
            'id' => 'el_lookup',
            'type' => 'field',
            'config' => new Map<String, Object>{
                'inputType' => 'lookup',
                // the older shape kept inside config
                'searchField' => 'Email',
                'lookupConfig' => new Map<String, Object>{
                    'targetObject' => 'Contact',
                    'searchField' => 'Email'
                }
            },
            'lookupConfig' => new Map<String, Object>{
                'targetObject' => 'Contact',
                'displayFields' => new List<Object>{ 'Name', 'Email' },
                'searchFields' => new List<Object>{ 'Name', 'Title' },
                'allowGuest' => true,
                'filter' => new Map<String, Object>{
                    'logic' => 'all',
                    'rows' => new List<Object>{
                        new Map<String, Object>{
                            'field' => 'AccountId',
                            'operator' => 'equals',
                            'value' => '$field.el_account'
                        },
                        new Map<String, Object>{
                            'field' => 'Department',
                            'operator' => 'equals',
                            'value' => 'Sales'
                        }
                    }
                }
            }
        };
        Map<String, Object> spec = new Map<String, Object>{
            'form' => new Map<String, Object>{ 'type' => 'form' },
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'p1',
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 's1',
                            'elements' => new List<Object>{ lookupEl }
                        }
                    }
                }
            }
        };
        Test.startTest();
        FinalGuestController.projectForGuest(spec);
        Test.stopTest();
        System.assertEquals(
            JSON.serialize(
                new Map<String, Object>{
                    'allowGuest' => true,
                    'filter' => new Map<String, Object>{
                        'rows' => new List<Object>{
                            new Map<String, Object>{
                                'value' => '$field.el_account'
                            }
                        }
                    }
                }
            ),
            JSON.serialize(lookupEl.get('lookupConfig')),
            'only the guest switch and the $field. values remain'
        );
        String json = JSON.serialize(spec);
        for (
            String name : new List<String>{
                'Contact',
                'Email',
                'Title',
                'AccountId',
                'Department'
            }
        ) {
            System.assert(!json.contains(name), 'guest spec leaks ' + name);
        }
    }

    // Round 2, gap 2: the object a lookup searches (`config.referenceTo`,
    // or `config.targetObject`) never reaches a guest. The guest search runs
    // on the server, which re-reads the published config by question id.
    @isTest
    static void guestLookupConfigCarriesNoObjectName() {
        Map<String, Object> cfg = new Map<String, Object>{
            'inputType' => 'reference',
            'referenceTo' => 'Account',
            'targetObject' => 'Account',
            'polymorphic' => false
        };
        Map<String, Object> spec = new Map<String, Object>{
            'form' => new Map<String, Object>{ 'type' => 'form' },
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'p1',
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 's1',
                            'elements' => new List<Object>{
                                new Map<String, Object>{
                                    'id' => 'el_acct',
                                    'type' => 'field',
                                    'config' => cfg
                                }
                            }
                        }
                    }
                }
            }
        };
        Test.startTest();
        FinalGuestController.projectForGuest(spec);
        Test.stopTest();
        System.assert(!cfg.containsKey('referenceTo'), 'referenceTo removed');
        System.assert(!cfg.containsKey('targetObject'), 'targetObject removed');
        System.assertEquals(
            'reference',
            cfg.get('inputType'),
            'the question still renders as a lookup'
        );
        System.assertEquals(false, cfg.get('polymorphic'), 'flag kept');
        System.assert(
            !JSON.serialize(spec).contains('Account'),
            'guest spec leaks the object name'
        );
    }

    // ---------------------------------------------------------- Tier 2

    private static String subPayload(String token) {
        return JSON.serialize(
            new Map<String, Object>{
                'answers' => new Map<String, Object>{ 'el_name' => 'Ada' },
                'repeats' => new Map<String, Object>(),
                'meta' => new Map<String, Object>{ 'rt' => token }
            }
        );
    }

    @isTest
    static void trackedMintCreatesInvitationAndNonce() {
        grantJobAppAccess();
        Form__c form = makeGuestSurvey('Tracked');
        String token;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Job_Application__c ja = makeRecord();
            Test.startTest();
            Map<String, Object> res = FinalStudioController.mintTrackedLink(
                form.Id,
                ja.Id,
                'ada@example.com',
                true
            );
            Test.stopTest();
            token = (String) res.get('token');
        }
        Survey_Invitation__c inv = [
            SELECT Id, Single_Use__c, Recipient__c, Revoked__c
            FROM Survey_Invitation__c
            WHERE Form__c = :form.Id
            LIMIT 1
        ];
        System.assertEquals(true, inv.Single_Use__c, 'single-use stored');
        System.assertEquals('ada@example.com', inv.Recipient__c, 'recipient');
        System.assertEquals(
            inv.Id,
            FinalSurveyTokenService.resolve(token).invitationId,
            'the token carries the invitation Id as its nonce'
        );
    }

    @isTest
    static void revokedInvitationYieldsNoContext() {
        grantJobAppAccess();
        Form__c form = makeGuestSurvey('Revoke');
        String token;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Job_Application__c ja = makeRecord();
            Map<String, Object> res = FinalStudioController.mintTrackedLink(
                form.Id,
                ja.Id,
                null,
                false
            );
            token = (String) res.get('token');
        }
        Survey_Invitation__c inv = [
            SELECT Id
            FROM Survey_Invitation__c
            WHERE Form__c = :form.Id
            LIMIT 1
        ];
        inv.Revoked__c = true;
        update inv;
        Test.startTest();
        Map<String, Object> ctx = FinalGuestController.getGuestRecordContext(
            form.Id,
            token
        );
        Test.stopTest();
        System.assert(
            ((Map<String, Object>) ctx.get('ruleFacts')).isEmpty(),
            'a revoked invitation yields no context'
        );
    }

    @isTest
    static void singleUseBurnsAtSubmitNotLoad() {
        grantJobAppAccess();
        Form__c form = makeGuestSurvey('Burn');
        String token;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Job_Application__c ja = makeRecord();
            Map<String, Object> res = FinalStudioController.mintTrackedLink(
                form.Id,
                ja.Id,
                null,
                true
            );
            token = (String) res.get('token');
        }
        Test.startTest();
        // TWO loads must NOT burn it (email scanners prefetch)
        FinalGuestController.getGuestRecordContext(form.Id, token);
        FinalGuestController.getGuestRecordContext(form.Id, token);
        Survey_Invitation__c beforeSubmit = [
            SELECT Responded_On__c
            FROM Survey_Invitation__c
            LIMIT 1
        ];
        System.assertEquals(
            null,
            beforeSubmit.Responded_On__c,
            'loads never burn the invitation'
        );
        // first submit burns it
        FinalGuestController.submitGuest(
            form.Id,
            FinalGuestTicketTestUtil.withTicket(
                form.Id,
                subPayloadWithVersion(token, liveVersionId(form.Id))
            )
        );
        Survey_Invitation__c afterSubmit = [
            SELECT Responded_On__c
            FROM Survey_Invitation__c
            LIMIT 1
        ];
        System.assertNotEquals(
            null,
            afterSubmit.Responded_On__c,
            'submit stamps Responded_On (the single-use burn)'
        );
        // second submit is refused
        Boolean refused = false;
        try {
            FinalGuestController.submitGuest(
                form.Id,
                FinalGuestTicketTestUtil.withTicket(form.Id, subPayload(token))
            );
        } catch (Exception e) {
            refused = true;
        }
        Test.stopTest();
        System.assert(refused, 'a used single-use link cannot submit again');
    }

    @isTest
    static void midSessionRevokeBlocksSubmit() {
        grantJobAppAccess();
        Form__c form = makeGuestSurvey('MidRevoke');
        String token;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Job_Application__c ja = makeRecord();
            Map<String, Object> res = FinalStudioController.mintTrackedLink(
                form.Id,
                ja.Id,
                null,
                false
            );
            token = (String) res.get('token');
        }
        // revoked AFTER the link resolved once, BEFORE submit
        Survey_Invitation__c inv = [
            SELECT Id
            FROM Survey_Invitation__c
            WHERE Form__c = :form.Id
            LIMIT 1
        ];
        inv.Revoked__c = true;
        update inv;
        Boolean refused = false;
        Test.startTest();
        try {
            FinalGuestController.submitGuest(
                form.Id,
                FinalGuestTicketTestUtil.withTicket(form.Id, subPayload(token))
            );
        } catch (Exception e) {
            refused = true;
        }
        Test.stopTest();
        System.assert(refused, 'a revoked link cannot submit even mid-session');
    }

    private static String subPayloadWithVersion(
        String token,
        String versionId
    ) {
        return JSON.serialize(
            new Map<String, Object>{
                'answers' => new Map<String, Object>{ 'el_name' => 'Ada' },
                'repeats' => new Map<String, Object>(),
                'meta' => new Map<String, Object>{
                    'rt' => token,
                    'specVersionId' => versionId
                }
            }
        );
    }

    private static Form__c makeGuestClassicFormWithAutofill(String name) {
        return makeClassicFormWithAutofill(name, true);
    }

    private static Form__c makeClassicFormWithAutofill(
        String name,
        Boolean isPublic
    ) {
        Form__c form = new Form__c(
            Name = name,
            Form_Type__c = 'Form',
            Status__c = 'Published',
            Is_Public__c = isPublic,
            // VR_Primary_Object_Required (ACTIVE): a Form-typed record must
            // carry its primary object or the insert is rejected.
            Primary_Context_Object__c = 'Job_Application__c'
        );
        insert form;

        Map<String, Object> elName = new Map<String, Object>{
            'id' => 'el_name',
            'type' => 'field',
            'label' => 'Name',
            'binding' => 'Applicant_Name__c',
            'config' => new Map<String, Object>{ 'inputType' => 'text' }
        };
        Map<String, Object> elSalary = new Map<String, Object>{
            'id' => 'el_salary',
            'type' => 'field',
            'label' => 'Salary',
            'binding' => 'Desired_Salary__c',
            'config' => new Map<String, Object>{ 'inputType' => 'text' }
        };

        Map<String, Object> spec = new Map<String, Object>{
            'form' => new Map<String, Object>{
                'type' => 'form',
                'targetObject' => 'Job_Application__c'
            },
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'p1',
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 'sec_main',
                            'elements' => new List<Object>{ elName, elSalary }
                        }
                    }
                }
            },
            'settings' => new Map<String, Object>{
                'prefill' => new Map<String, Object>{
                    'rulesVersion' => 1,
                    'autofillRules' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 'af_contact_link',
                            'name' => 'Link Rule',
                            'enabled' => true,
                            'policy' => 'preserveEdits',
                            'source' => new Map<String, Object>{
                                'type' => 'link',
                                'objectApiName' => 'Job_Application__c'
                            },
                            'mappings' => new List<Object>{
                                new Map<String, Object>{
                                    'id' => 'm1',
                                    'from' => 'Applicant_Name__c',
                                    'to' => 'el_name',
                                    'guestAllowed' => true
                                },
                                new Map<String, Object>{
                                    'id' => 'm2',
                                    'from' => 'Desired_Salary__c',
                                    'to' => 'el_salary',
                                    'guestAllowed' => false
                                }
                            }
                        }
                    }
                }
            }
        };

        insert new Form_Version__c(
            Form__c = form.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Spec_JSON__c = JSON.serialize(spec)
        );
        return form;
    }

    @isTest
    static void classicFormPersonalizedLinkAutofillContext() {
        grantJobAppAccess();
        Form__c form = makeGuestClassicFormWithAutofill('ClassicAutofill');
        Form_Version__c activeVer = [
            SELECT Id
            FROM Form_Version__c
            WHERE Form__c = :form.Id AND Status__c = 'Published'
            LIMIT 1
        ];
        String token;
        Job_Application__c ja;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            ja = makeRecord();
            Map<String, Object> res = FinalStudioController.mintRecordLink(
                form.Id,
                ja.Id
            );
            token = (String) res.get('token');
        }

        Test.startTest();
        // Check runtime spec projection
        Map<String, Object> runtimeSpec = FinalGuestController.getGuestRuntimeSpec(
            form.Id
        );
        System.assertEquals(
            activeVer.Id,
            (Id) runtimeSpec.get('versionId'),
            'versionId matches'
        );
        Map<String, Object> specObj = (Map<String, Object>) runtimeSpec.get(
            'spec'
        );
        System.assert(specObj != null, 'spec returned');
        Map<String, Object> runtime = (Map<String, Object>) specObj.get(
            'runtime'
        );
        System.assert(
            runtime != null && runtime.containsKey('autofill'),
            'sanitized autofill runtime descriptor present'
        );

        // Check autofill context
        Map<String, Object> ctx = FinalGuestController.getGuestAutofillContext(
            form.Id,
            activeVer.Id,
            token
        );
        Test.stopTest();

        System.assertEquals(
            'applied',
            (String) ctx.get('status'),
            'status is applied'
        );
        List<Object> afList = (List<Object>) ctx.get('autofill');
        System.assertEquals(1, afList.size(), 'one rule autofill returned');
        Map<String, Object> rule0 = (Map<String, Object>) afList[0];
        System.assertEquals(
            'af_contact_link',
            (String) rule0.get('ruleId'),
            'ruleId matches'
        );
        Map<String, Object> vals = (Map<String, Object>) rule0.get('values');
        System.assertEquals(
            'Ada Lovelace',
            vals.get('el_name'),
            'guest-allowed field populated'
        );
        System.assertEquals(
            false,
            vals.containsKey('el_salary'),
            'non-guest field omitted'
        );
    }

    @isTest
    static void classicFormSingleUseTrackedSubmitBurnsAndEnforces() {
        grantJobAppAccess();
        Form__c form = makeGuestClassicFormWithAutofill('ClassicSingleUse');
        Form_Version__c activeVer = [
            SELECT Id
            FROM Form_Version__c
            WHERE Form__c = :form.Id AND Status__c = 'Published'
            LIMIT 1
        ];
        String token;
        Job_Application__c ja;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            ja = makeRecord();
            Map<String, Object> res = FinalStudioController.mintTrackedLink(
                form.Id,
                ja.Id,
                'guest@example.com',
                true
            );
            token = (String) res.get('token');
        }

        Test.startTest();
        // Prefetching doesn't burn
        FinalGuestController.getGuestAutofillContext(
            form.Id,
            activeVer.Id,
            token
        );
        Survey_Invitation__c invBefore = [
            SELECT Responded_On__c
            FROM Survey_Invitation__c
            WHERE Form__c = :form.Id
            LIMIT 1
        ];
        System.assertEquals(
            null,
            invBefore.Responded_On__c,
            'context fetch does not burn single-use invitation'
        );

        // First submit burns and succeeds
        String p1 = subPayloadWithVersion(token, activeVer.Id);
        FinalGuestController.GuestSubmitResult r1 = FinalGuestController.submitGuest(
            form.Id,
            FinalGuestTicketTestUtil.withTicket(form.Id, p1)
        );
        System.assertEquals(true, r1.success, 'first submit succeeds');

        Survey_Invitation__c invAfter = [
            SELECT Responded_On__c
            FROM Survey_Invitation__c
            WHERE Form__c = :form.Id
            LIMIT 1
        ];
        System.assertNotEquals(
            null,
            invAfter.Responded_On__c,
            'invitation marked responded'
        );

        // Second submit with burned token is refused
        Boolean refused = false;
        try {
            FinalGuestController.submitGuest(
                form.Id,
                FinalGuestTicketTestUtil.withTicket(form.Id, p1)
            );
        } catch (Exception e) {
            refused = true;
        }
        Test.stopTest();
        System.assert(
            refused,
            'second submit is refused because invitation is burned'
        );
    }

    @isTest
    static void guestAutofillContextVersionChanged() {
        grantJobAppAccess();
        Form__c form = makeGuestClassicFormWithAutofill('VersionChanged');
        Job_Application__c ja = makeRecord();
        String token;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Map<String, Object> res = FinalStudioController.mintRecordLink(
                form.Id,
                ja.Id
            );
            token = (String) res.get('token');
        }

        Test.startTest();
        Id fakeStaleVersionId = form.Id; // different Id
        Map<String, Object> ctx = FinalGuestController.getGuestAutofillContext(
            form.Id,
            fakeStaleVersionId,
            token
        );
        Test.stopTest();

        System.assertEquals(
            'versionChanged',
            (String) ctx.get('status'),
            'reports versionChanged on stale version'
        );
    }

    @isTest
    static void classicFormSubmitRejectsStaleSpecVersionId() {
        grantJobAppAccess();
        Form__c form = makeGuestClassicFormWithAutofill('StaleSpecVersion');
        String p = subPayloadWithVersion('dummyToken', 'a01000000000000AAA'); // stale version Id

        Test.startTest();
        Boolean caught = false;
        try {
            FinalGuestController.submitGuest(
                form.Id,
                FinalGuestTicketTestUtil.withTicket(form.Id, p)
            );
        } catch (AuraHandledException e) {
            caught = true;
            // NOTE: do NOT assert the message text here. An
            // AuraHandledException thrown out of an @AuraEnabled method
            // surfaces to Apex as "Script-thrown exception" — org-verified
            // 2026-09-07, the actual value this assertion received. The
            // user-facing wording is delivered to the CLIENT, not to
            // getMessage(), so the assertable contract is the rejection itself.
        }
        Test.stopTest();
        System.assert(caught, 'mismatched specVersionId is rejected');
    }

    // ---------------------------------- signed-in respondents (2026-09-15)
    // Owner ruling: a personalized link works for everyone, guest or not,
    // and on forms that are not public. The token is the permission.

    @isTest
    static void signedInLinkFillsANonPublicForm() {
        grantJobAppAccess();
        Form__c form = makeClassicFormWithAutofill('SignedInLink', false);
        String token;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Job_Application__c ja = makeRecord();
            token = (String) FinalStudioController.mintRecordLink(
                    form.Id,
                    ja.Id
                )
                .get('token');
        }

        Test.startTest();
        Map<String, Object> ctx = FinalAutofillController.getLinkContext(
            form.Id,
            token
        );
        Map<String, Object> guestCtx = FinalGuestController.getGuestAutofillContext(
            form.Id,
            null,
            token
        );
        Test.stopTest();

        System.assertEquals('applied', ctx.get('status'), 'link applies');
        Map<String, Object> rule0 = (Map<String, Object>) ((List<Object>) ctx.get(
            'autofill'
        ))[0];
        Map<String, Object> vals = (Map<String, Object>) rule0.get('values');
        System.assertEquals(
            'Ada Lovelace',
            vals.get('el_name'),
            'the link fills the form for a signed-in user'
        );
        // owner 2026-11-22: a signed-in user also gets the UNTICKED rows,
        // read with their own access (the test user is an admin).
        System.assertEquals(
            true,
            vals.containsKey('el_salary'),
            'a signed-in user also gets the unticked row'
        );
        System.assertEquals(
            true,
            ((Decimal) vals.get('el_salary')) == 250,
            'the unticked row carries the record value'
        );
        System.assertEquals(
            'unavailable',
            guestCtx.get('status'),
            'the public site still refuses a form that is not public'
        );
    }

    @isTest
    static void signedInLinkWithBadTokenFillsNothing() {
        Form__c form = makeClassicFormWithAutofill('SignedInBadLink', false);
        Test.startTest();
        Map<String, Object> ctx = FinalAutofillController.getLinkContext(
            form.Id,
            'not-a-real-token'
        );
        Map<String, Object> none = FinalAutofillController.getLinkContext(
            form.Id,
            null
        );
        Test.stopTest();
        System.assertEquals('unavailable', ctx.get('status'), 'forged link');
        System.assertEquals('empty', none.get('status'), 'no link at all');
    }

    @isTest
    static void signedInSubmitBurnsASingleUseLink() {
        grantJobAppAccess();
        Form__c form = makeClassicFormWithAutofill('SignedInSingleUse', false);
        String token;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Job_Application__c ja = makeRecord();
            token = (String) FinalStudioController.mintTrackedLink(
                    form.Id,
                    ja.Id,
                    'staff@example.com',
                    true
                )
                .get('token');
        }
        String payload = subPayload(token);

        Test.startTest();
        FinalSubmitController.SubmitResult first = FinalSubmitController.submitForm(
            form.Id,
            null,
            payload
        );
        Boolean refused = false;
        try {
            FinalSubmitController.submitForm(form.Id, null, payload);
        } catch (AuraHandledException e) {
            refused = true;
        }
        Test.stopTest();

        System.assertEquals(null, first.errors, 'first submit has no errors');
        System.assertNotEquals(null, first.recordId, 'first submit saves');
        Survey_Invitation__c inv = [
            SELECT Responded_On__c
            FROM Survey_Invitation__c
            WHERE Form__c = :form.Id
            LIMIT 1
        ];
        System.assertNotEquals(
            null,
            inv.Responded_On__c,
            'a signed-in submit marks the invitation used'
        );
        System.assert(
            refused,
            'a used single-use link is refused inside Salesforce too'
        );
    }

    @isTest
    static void studioPersonalLinksRequirePublishedVersion() {
        grantJobAppAccess();
        Form__c form = new Form__c(
            Name = 'Studio personal links',
            Form_Type__c = 'Survey',
            Status__c = 'Draft',
            Is_Public__c = true,
            Primary_Context_Object__c = 'Job_Application__c'
        );
        insert form;
        Form_Version__c version = new Form_Version__c(
            Form__c = form.Id,
            Version_Number__c = 1,
            Status__c = 'Draft',
            Spec_JSON__c = specJson()
        );
        insert version;
        Job_Application__c record = makeRecord();

        Test.startTest();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            try {
                FinalStudioController.mintRecordLink(form.Id, record.Id);
                Assert.fail('An untracked link requires a Published version.');
            } catch (AuraHandledException e) {
                Assert.areEqual(
                    'Publish this form before creating a personal link.',
                    e.getMessage(),
                    'Untracked minting should explain how to enable links.'
                );
            }
            try {
                FinalStudioController.mintTrackedLink(
                    form.Id,
                    record.Id,
                    null,
                    false
                );
                Assert.fail('A tracked link requires a Published version.');
            } catch (AuraHandledException e) {
                Assert.areEqual(
                    'Publish this form before creating a personal link.',
                    e.getMessage(),
                    'Tracked minting should explain how to enable links.'
                );
            }
            Assert.areEqual(
                0,
                [
                    SELECT COUNT()
                    FROM Survey_Invitation__c
                    WHERE Form__c = :form.Id
                ],
                'Refused requests must leave no invitations.'
            );

            // A Draft parent can already have a Published version on older forms.
            version.Status__c = 'Published';
            update version;
            Map<String, Object> untracked = FinalStudioController.mintRecordLink(
                form.Id,
                record.Id
            );
            Map<String, Object> tracked = FinalStudioController.mintTrackedLink(
                form.Id,
                record.Id,
                null,
                false
            );
            Assert.isNotNull(
                untracked.get('token'),
                'The Published version enables untracked minting.'
            );
            Assert.isNotNull(
                tracked.get('token'),
                'The Published version enables tracked minting.'
            );
            Assert.isNull(
                untracked.get('url'),
                'A Draft parent has no public invitation URL.'
            );
            Assert.isNull(
                tracked.get('url'),
                'A Draft parent has no public invitation URL.'
            );

            form.Status__c = 'Published';
            update form;
            Assert.isNotNull(
                FinalStudioController.mintRecordLink(form.Id, record.Id)
                    .get('token'),
                'A Published form supports untracked minting.'
            );
            Assert.isNotNull(
                FinalStudioController.mintTrackedLink(
                        form.Id,
                        record.Id,
                        null,
                        false
                    )
                    .get('token'),
                'A Published form supports tracked minting.'
            );
        }
        Test.stopTest();
    }

    @isTest
    static void guestRuntimeRequiresPublishedVersion() {
        Form__c form = new Form__c(
            Name = 'Draft-only guest spec',
            Form_Type__c = 'Survey',
            Status__c = 'Published',
            Is_Public__c = true
        );
        insert form;
        insert new Form_Version__c(
            Form__c = form.Id,
            Version_Number__c = 1,
            Status__c = 'Draft',
            Spec_JSON__c = specJson()
        );

        Test.startTest();
        try {
            FinalGuestController.getGuestRuntimeSpec(form.Id);
            Assert.fail(
                'A public form with only a Draft version has no guest spec.'
            );
        } catch (AuraHandledException e) {
            Assert.areEqual(
                'This form is not available.',
                e.getMessage(),
                'The guest read must refuse the Draft spec.'
            );
        }
        Test.stopTest();
    }
}
