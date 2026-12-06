@isTest
private class FinalAutofillControllerTest {
    @TestSetup
    static void setup() {
        PermissionSet ps = new PermissionSet(
            Name = 'AutofillCtrlTestPS',
            Label = 'AutofillCtrlTestPS'
        );
        insert ps;
        insert new ObjectPermissions(
            ParentId = ps.Id,
            SobjectType = 'Job_Application__c',
            PermissionsRead = true,
            PermissionsCreate = true,
            PermissionsEdit = true
        );
        insert new FieldPermissions(
            ParentId = ps.Id,
            SobjectType = 'Form__c',
            Field = 'Form__c.Links_Invalidated_On__c',
            PermissionsRead = true,
            PermissionsEdit = true
        );
        insert new ObjectPermissions(
            ParentId = ps.Id,
            SobjectType = 'Survey_Invitation__c',
            PermissionsRead = true,
            PermissionsCreate = true,
            PermissionsEdit = true
        );
        List<FieldPermissions> invitationFields = new List<FieldPermissions>();
        for (
            String fieldName : new List<String>{
                'Form__c',
                'Record_Id__c',
                'Record_Type__c',
                'Recipient__c',
                'Expires_On__c',
                'Single_Use__c',
                'Sent_On__c'
            }
        ) {
            invitationFields.add(
                new FieldPermissions(
                    ParentId = ps.Id,
                    SobjectType = 'Survey_Invitation__c',
                    Field = 'Survey_Invitation__c.' + fieldName,
                    PermissionsRead = true,
                    PermissionsEdit = true
                )
            );
        }
        insert invitationFields;
        insert new PermissionSetAssignment(
            AssigneeId = UserInfo.getUserId(),
            PermissionSetId = ps.Id
        );
    }

    private static Form__c createTestForm() {
        Form__c f = new Form__c(
            Name = 'Autofill Form',
            Form_Type__c = 'Form',
            Status__c = 'Published',
            Is_Public__c = true,
            // VR_Primary_Object_Required (ACTIVE): a Form-typed record must
            // carry its primary object or the insert is rejected.
            Primary_Context_Object__c = 'Job_Application__c'
        );
        insert f;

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
                            'id' => 'sec1',
                            'elements' => new List<Object>{
                                new Map<String, Object>{
                                    'id' => 'el_name',
                                    'type' => 'field',
                                    'binding' => 'Applicant_Name__c',
                                    'config' => new Map<String, Object>{
                                        'inputType' => 'text'
                                    }
                                }
                            }
                        }
                    }
                }
            },
            'settings' => new Map<String, Object>{
                'prefill' => new Map<String, Object>{
                    'rulesVersion' => 1,
                    'autofillRules' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 'af_link1',
                            'name' => 'Link Rule 1',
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
                                }
                            }
                        }
                    }
                }
            }
        };

        insert new Form_Version__c(
            Form__c = f.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Spec_JSON__c = JSON.serialize(spec)
        );
        return f;
    }

    @isTest
    static void testDescribeSourceFields() {
        Form__c f = createTestForm();
        Test.startTest();
        List<Map<String, Object>> fields = FinalAutofillController.describeSourceFields(
            f.Id,
            'Job_Application__c'
        );
        Test.stopTest();
        System.assertNotEquals(null, fields);
        System.assert(fields.size() > 0, 'should return readable fields');
    }

    @isTest
    static void testGetLookupPlan() {
        Form__c f = createTestForm();
        Form_Version__c v = [
            SELECT Id
            FROM Form_Version__c
            WHERE Form__c = :f.Id AND Status__c = 'Published'
            LIMIT 1
        ];

        Test.startTest();
        Map<String, Object> plan = FinalAutofillController.getLookupPlan(
            f.Id,
            v.Id
        );
        Test.stopTest();

        System.assertEquals(v.Id, (Id) plan.get('versionId'));
        System.assertNotEquals(null, plan.get('lookups'));
        System.assertNotEquals(null, plan.get('rules'));
    }

    @isTest
    static void testGetTestRecordValues() {
        Form__c f = createTestForm();
        Job_Application__c ja = new Job_Application__c(
            Applicant_Name__c = 'Ada Lovelace'
        );
        insert ja;

        Test.startTest();
        Map<String, Object> vals = FinalAutofillController.getTestRecordValues(
            f.Id,
            'Job_Application__c',
            ja.Id,
            new List<String>{ 'Applicant_Name__c' }
        );
        Test.stopTest();

        System.assertEquals('Ada Lovelace', vals.get('Applicant_Name__c'));
    }

    /**
     * R5 — a Final element binding is an OBJECT ({object, field}), which is what
     * the builder actually writes. inspectLookups used to hard-cast it to String,
     * so getLookupPlan threw System.TypeException on EVERY normally bound form.
     * The old fixture hid this by using a bare String binding.
     */
    private static Form__c createObjectBoundForm() {
        Form__c f = new Form__c(
            Name = 'Object Bound Form',
            Form_Type__c = 'Form',
            Status__c = 'Published',
            Is_Public__c = true,
            // VR_Primary_Object_Required (ACTIVE): a Form-typed record must
            // carry its primary object or the insert is rejected.
            Primary_Context_Object__c = 'Job_Application__c'
        );
        insert f;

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
                            'id' => 'sec1',
                            'elements' => new List<Object>{
                                new Map<String, Object>{
                                    'id' => 'el_name',
                                    'type' => 'field',
                                    // the REAL shape the builder persists
                                    'binding' => new Map<String, Object>{
                                        'object' => 'Job_Application__c',
                                        'field' => 'Applicant_Name__c'
                                    },
                                    'config' => new Map<String, Object>{
                                        'inputType' => 'text'
                                    }
                                }
                            }
                        }
                    }
                }
            },
            'settings' => new Map<String, Object>{
                'prefill' => new Map<String, Object>{
                    'rulesVersion' => 1,
                    'autofillRules' => new List<Object>()
                }
            }
        };

        insert new Form_Version__c(
            Form__c = f.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Spec_JSON__c = JSON.serialize(spec)
        );
        return f;
    }

    @isTest
    static void lookupPlanSurvivesObjectShapedBindings() {
        Form__c f = createObjectBoundForm();
        Form_Version__c v = [
            SELECT Id
            FROM Form_Version__c
            WHERE Form__c = :f.Id AND Status__c = 'Published'
            LIMIT 1
        ];

        Test.startTest();
        Map<String, Object> plan = FinalAutofillController.getLookupPlan(
            f.Id,
            v.Id
        );
        Test.stopTest();

        // Before the fix this line was never reached: the hard (String) cast
        // threw TypeException while walking the element.
        System.assertNotEquals(null, plan, 'plan should resolve');
        System.assertNotEquals(null, plan.get('lookups'));
    }

    @isTest
    static void disclosureGateRejectsUnreadableFields() {
        // R8 — the gate must refuse when a disclosed field cannot be read.
        // A field that does not exist stands in for one the minter lacks FLS on;
        // both take the same branch in canDiscloseFields.
        FinalAutofillService.LinkSourceContract bad = new FinalAutofillService.LinkSourceContract(
            'Job_Application__c',
            'af_link1',
            new List<Map<String, Object>>{
                new Map<String, Object>{
                    'from' => 'No_Such_Field__c',
                    'to' => 'el_name',
                    'guestAllowed' => true
                }
            },
            false
        );
        System.assertEquals(
            false,
            FinalAutofillService.canDiscloseFields(bad),
            'a field the minter cannot read must block minting'
        );

        FinalAutofillService.LinkSourceContract ok = new FinalAutofillService.LinkSourceContract(
            'Job_Application__c',
            'af_link1',
            new List<Map<String, Object>>{
                new Map<String, Object>{
                    'from' => 'Applicant_Name__c',
                    'to' => 'el_name',
                    'guestAllowed' => true
                }
            },
            false
        );
        System.assertEquals(
            true,
            FinalAutofillService.canDiscloseFields(ok),
            'a readable disclosed field must be allowed'
        );
    }

    @isTest
    static void flowLinkMintingStaysBulkSafeAcrossDistinctForms() {
        // R12 — the invocable used to resolve each distinct form with its own
        // pair of SOQL statements, so ~50 forms in one Flow batch blew the
        // synchronous query limit. Resolution is now set-based.
        List<FinalSurveyLinkInvocable.Request> reqs = new List<FinalSurveyLinkInvocable.Request>();
        for (Integer i = 0; i < 10; i++) {
            Form__c f = createTestForm();
            Job_Application__c ja = new Job_Application__c(
                Applicant_Name__c = 'Bulk ' + i
            );
            insert ja;
            FinalSurveyLinkInvocable.Request r = new FinalSurveyLinkInvocable.Request();
            r.formId = f.Id;
            r.recordId = ja.Id;
            reqs.add(r);
        }

        Test.startTest();
        Integer before = Limits.getQueries();
        List<FinalSurveyLinkInvocable.Result> res = FinalSurveyLinkInvocable.createLinks(
            reqs
        );
        Integer used = Limits.getQueries() - before;
        Test.stopTest();

        System.assertEquals(10, res.size(), 'one result per request');
        // Per-form resolution would be ~20 for 10 forms and would scale with the
        // batch; set-based resolution stays flat.
        System.assert(
            used <= 8,
            'resolution must not scale with distinct form count (used ' +
                used +
                ' queries)'
        );
    }
    @isTest
    static void describeFieldsOffersSingleTargetLookupsWithTheirTarget() {
        // R5a — inputTypeOf had no REFERENCE branch, so describeFields dropped
        // every lookup field. The palette could not create the lookup element
        // that lookup Autofill needs as its source, which is why the authoring
        // path dead-ended at 'Add a lookup field first'.
        // A permission set assigned inside a test only takes effect for a FRESH
        // runAs context — without this the FLS granted in @TestSetup is invisible
        // here and describeFields silently omits the lookup.
        List<Map<String, Object>> fields;
        Test.startTest();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            fields = FinalStudioController.describeFields('Contact');
        }
        Test.stopTest();

        Map<String, Object> lookupRow = null;
        List<String> refRows = new List<String>();
        for (Map<String, Object> f : fields) {
            if (f.get('inputType') == 'reference') {
                refRows.add(
                    (String) f.get('apiName') + '->' + f.get('referenceTo')
                );
            }
            if (f.get('apiName') == 'AccountId') {
                lookupRow = f;
            }
        }
        System.assertNotEquals(
            null,
            lookupRow,
            'a single-target lookup must be offerable as a destination; reference rows returned=' +
                refRows +
                '; total fields=' +
                fields.size()
        );
        System.assertEquals('reference', lookupRow.get('inputType'));
        // The target comes from Describe — the element stamps it as
        // config.referenceTo purely as an authoring convenience.
        System.assertEquals('Account', lookupRow.get('referenceTo'));
    }

    @isTest
    static void describeFieldsOffersPolymorphicLookupsFlagged() {
        // Owner ruling 2026-09-13: polymorphic lookups such as Task "Related
        // To" are offered again. They carry no single referenceTo, because
        // there is no one object to stamp, and a flag the Studio uses to
        // render them only as the platform's own field.
        List<Map<String, Object>> fields;
        Test.startTest();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            fields = FinalStudioController.describeFields('Task');
        }
        Test.stopTest();

        Map<String, Object> whatRow = null;
        for (Map<String, Object> f : fields) {
            if (f.get('apiName') == 'WhatId') {
                whatRow = f;
            }
        }
        System.assertNotEquals(null, whatRow, 'Task.WhatId must be offerable');
        System.assertEquals('reference', whatRow.get('inputType'));
        System.assertEquals(true, whatRow.get('polymorphic'));
        System.assertEquals(
            null,
            whatRow.get('referenceTo'),
            'a polymorphic lookup has no single target to stamp'
        );
    }

    @isTest
    static void describeReferenceTargetsListsEachObjectWithItsKeyPrefix() {
        List<Map<String, Object>> targets;
        Test.startTest();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            targets = FinalAutofillController.describeReferenceTargets(
                'Task',
                'WhatId'
            );
        }
        Test.stopTest();
        Map<String, Object> account = null;
        for (Map<String, Object> t : targets) {
            if (t.get('value') == 'Account') {
                account = t;
            }
        }
        System.assert(
            targets.size() > 1,
            'Related To points at several objects'
        );
        System.assertNotEquals(null, account, 'Account is a Related To target');
        System.assertEquals('001', account.get('keyPrefix'));
    }

    @isTest
    static void describeReferenceTargetsRefusesAFieldThatIsNotALookup() {
        Boolean refused = false;
        try {
            FinalAutofillController.describeReferenceTargets('Task', 'Subject');
        } catch (AuraHandledException e) {
            refused = true;
        }
        System.assert(refused, 'Subject is not a lookup');
    }

    @isTest
    static void lookupPlanResolvesAPolymorphicRuleToItsChosenObject() {
        Form__c f = new Form__c(
            Name = 'Poly Form',
            Form_Type__c = 'Form',
            Status__c = 'Published',
            Is_Public__c = true,
            Primary_Context_Object__c = 'Job_Application__c'
        );
        insert f;
        Map<String, Object> ruleAccount = new Map<String, Object>{
            'id' => 'r_acc',
            'enabled' => true,
            'source' => new Map<String, Object>{
                'type' => 'lookup',
                'elementId' => 'el_what',
                'objectApiName' => 'Account'
            },
            'mappings' => new List<Object>{
                new Map<String, Object>{ 'from' => 'Phone', 'to' => 'el_phone' }
            }
        };
        Map<String, Object> ruleUser = new Map<String, Object>{
            'id' => 'r_user',
            'enabled' => true,
            'source' => new Map<String, Object>{
                'type' => 'lookup',
                'elementId' => 'el_what',
                'objectApiName' => 'User'
            },
            'mappings' => new List<Object>{
                new Map<String, Object>{ 'from' => 'Phone', 'to' => 'el_phone' }
            }
        };
        Map<String, Object> spec = new Map<String, Object>{
            'form' => new Map<String, Object>{
                'type' => 'form',
                'targetObject' => 'Task'
            },
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'p1',
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 'sec1',
                            'elements' => new List<Object>{
                                new Map<String, Object>{
                                    'id' => 'el_what',
                                    'type' => 'field',
                                    'binding' => new Map<String, Object>{
                                        'object' => 'Task',
                                        'field' => 'WhatId'
                                    },
                                    'config' => new Map<String, Object>{
                                        'inputType' => 'reference',
                                        'polymorphic' => true
                                    }
                                },
                                new Map<String, Object>{
                                    'id' => 'el_phone',
                                    'type' => 'field',
                                    'config' => new Map<String, Object>{
                                        'inputType' => 'phone'
                                    }
                                }
                            }
                        }
                    }
                }
            },
            'settings' => new Map<String, Object>{
                'prefill' => new Map<String, Object>{
                    'autofillRules' => new List<Object>{ ruleAccount, ruleUser }
                }
            }
        };
        Form_Version__c v = new Form_Version__c(
            Form__c = f.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Spec_JSON__c = JSON.serialize(spec)
        );
        insert v;

        Map<String, Object> plan;
        Test.startTest();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            plan = FinalAutofillController.getLookupPlan(f.Id, v.Id);
        }
        Test.stopTest();

        List<Map<String, Object>> rules = (List<Map<String, Object>>) plan.get(
            'rules'
        );
        // The User rule names an object Related To cannot point at: dropped.
        System.assertEquals(1, rules.size(), rules);
        System.assertEquals('r_acc', rules[0].get('ruleId'));
        System.assertEquals('Account', rules[0].get('objectApiName'));
        System.assertEquals('001', rules[0].get('keyPrefix'));
        System.assertEquals(true, rules[0].get('polymorphic'));
    }

    // ---- 7.1 / 7.2

    private static String userRuleSpec() {
        return JSON.serialize(
            new Map<String, Object>{
                'pages' => new List<Object>(),
                'settings' => new Map<String, Object>{
                    'prefill' => new Map<String, Object>{
                        'rulesVersion' => 1,
                        'autofillRules' => new List<Object>{
                            new Map<String, Object>{
                                'id' => 'af_me',
                                'enabled' => true,
                                'source' => new Map<String, Object>{
                                    'type' => 'user'
                                },
                                'mappings' => new List<Object>{
                                    new Map<String, Object>{
                                        'from' => 'Email',
                                        'to' => 'el_email'
                                    },
                                    new Map<String, Object>{
                                        'from' => 'Manager.Name',
                                        'to' => 'el_boss'
                                    },
                                    // outside the three hops: never read
                                    new Map<String, Object>{
                                        'from' => 'Profile.Name',
                                        'to' => 'el_profile'
                                    }
                                }
                            }
                        }
                    }
                }
            }
        );
    }

    @IsTest
    static void thePreviewReadsTheRunningUsersOwnRecord() {
        Map<String, Object> out = FinalAutofillController.getUserPreviewValues(
            userRuleSpec()
        );
        Map<String, Object> values = (Map<String, Object>) out.get('af_me');
        User me = [SELECT Email FROM User WHERE Id = :UserInfo.getUserId()];
        Assert.areEqual(me.Email, values.get('el_email'));
        // no manager: present and empty
        Assert.isTrue(values.containsKey('el_boss'));
        Assert.isFalse(
            values.containsKey('el_profile'),
            'a fourth hop is never read'
        );
    }

    @IsTest
    static void aHopReadsForTheTryItToo() {
        Contact c = new Contact(LastName = 'NoAccount');
        insert c;
        Map<String, Object> out = FinalAutofillController.getTestRecordValues(
            null,
            'Contact',
            c.Id,
            new List<String>{ 'Account.Name', 'LastName', 'Account.Owner.Name' }
        );
        Assert.areEqual('NoAccount', out.get('LastName'));
        // an empty lookup: present and null
        Assert.isTrue(out.containsKey('Account.Name'));
        Assert.isNull(out.get('Account.Name'));
        // two hops: never read, so left out
        Assert.isFalse(out.containsKey('Account.Owner.Name'));
    }

    @isTest
    static void flowMixedBatchRequiresPublishedVersionForTrackedAndUntrackedLinks() {
        Form__c draftOnly = new Form__c(
            Name = 'Flow draft-only survey',
            Form_Type__c = 'Survey',
            Status__c = 'Draft',
            Is_Public__c = true,
            Primary_Context_Object__c = 'Job_Application__c'
        );
        Form__c withPublishedVersion = draftOnly.clone(false);
        withPublishedVersion.Name = 'Flow published version survey';
        List<Form__c> surveys = new List<Form__c>{
            draftOnly,
            withPublishedVersion
        };
        insert surveys;
        insert new List<Form_Version__c>{
            new Form_Version__c(
                Form__c = draftOnly.Id,
                Version_Number__c = 1,
                Status__c = 'Draft',
                Spec_JSON__c = '{}'
            ),
            new Form_Version__c(
                Form__c = withPublishedVersion.Id,
                Version_Number__c = 1,
                Status__c = 'Published',
                Spec_JSON__c = '{}'
            )
        };
        Job_Application__c record = new Job_Application__c(
            Applicant_Name__c = 'Flow personal links'
        );
        insert record;
        List<FinalSurveyLinkInvocable.Request> requests = new List<FinalSurveyLinkInvocable.Request>();
        for (Boolean tracked : new List<Boolean>{ false, true }) {
            for (Form__c survey : surveys) {
                FinalSurveyLinkInvocable.Request request = new FinalSurveyLinkInvocable.Request();
                request.formId = survey.Id;
                request.recordId = record.Id;
                request.tracked = tracked;
                requests.add(request);
            }
        }

        List<FinalSurveyLinkInvocable.Result> results;
        Test.startTest();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            results = FinalSurveyLinkInvocable.createLinks(requests);
        }
        Test.stopTest();

        Assert.areEqual(
            requests.size(),
            results.size(),
            'Flow preserves request order.'
        );
        for (Integer i = 0; i < requests.size(); i++) {
            FinalSurveyLinkInvocable.Result result = results[i];
            if (requests[i].formId == draftOnly.Id) {
                Assert.areEqual(
                    'Publish this form before creating a personal link.',
                    result.error,
                    'A Draft-only Survey must be refused for either tracking mode.'
                );
                Assert.isNull(
                    result.token,
                    'A refused request must not receive a token.'
                );
                Assert.isNull(
                    result.query,
                    'A refused request must not receive a link.'
                );
            } else {
                Assert.isNull(
                    result.error,
                    'A connected Survey with a Published version needs no Autofill rule.'
                );
                Assert.isNotNull(
                    result.token,
                    'The eligible request must succeed.'
                );
                Assert.isNull(
                    result.url,
                    'A Draft parent has no public invitation URL.'
                );
            }
        }
        Assert.areEqual(
            0,
            [
                SELECT COUNT()
                FROM Survey_Invitation__c
                WHERE Form__c = :draftOnly.Id
            ],
            'A refused tracked request must leave no invitation.'
        );
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM Survey_Invitation__c
                WHERE Form__c = :withPublishedVersion.Id
            ],
            'Only the eligible tracked request creates an invitation.'
        );
    }
}
