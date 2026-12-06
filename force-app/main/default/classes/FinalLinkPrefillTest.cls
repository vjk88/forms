/**
 * DEFERRED 56 (IMPL_PLAN_LINK_PREFILL §5.2, §5.6, §8): the server half of
 * "fill from a link" — the members-only link plan, the shared lookup config
 * (which also fixes searching a plain bound lookup on the site), and the
 * check a link-filled lookup goes through.
 *
 * Contact-only fixtures, for the reason FinalLookupServiceTest gives: Account
 * inserts fail in this org.
 */
@isTest
private class FinalLinkPrefillTest {
    private static Map<String, Id> contacts() {
        Contact boss = new Contact(LastName = 'Zimmerman');
        Contact other = new Contact(LastName = 'Okafor');
        insert new List<Contact>{ boss, other };
        Contact a = new Contact(
            LastName = 'Principalson',
            ReportsToId = boss.Id
        );
        Contact b = new Contact(
            LastName = 'Principalsen',
            ReportsToId = other.Id
        );
        insert new List<Contact>{ a, b };
        return new Map<String, Id>{
            'boss' => boss.Id,
            'other' => other.Id,
            'a' => a.Id,
            'b' => b.Id
        };
    }

    private static Map<String, Object> el(String id, String inputType) {
        return new Map<String, Object>{
            'id' => id,
            'type' => 'field',
            'config' => new Map<String, Object>{ 'inputType' => inputType }
        };
    }

    private static Map<String, Object> bound(
        String id,
        String inputType,
        String objectName,
        String field
    ) {
        Map<String, Object> e = el(id, inputType);
        e.put(
            'binding',
            new Map<String, Object>{ 'object' => objectName, 'field' => field }
        );
        return e;
    }

    private static Map<String, Object> tagged(
        Map<String, Object> e,
        String tag
    ) {
        e.put(
            'linkPrefill',
            new Map<String, Object>{ 'enabled' => true, 'tag' => tag }
        );
        return e;
    }

    private static Form_Version__c publish(
        String type,
        List<Object> elements,
        List<Object> repeatElements
    ) {
        Form__c f = new Form__c(
            Name = 'Link Form',
            Form_Type__c = type == 'freeform'
                ? 'Freeform'
                : (type == 'survey' ? 'Survey' : 'Form'),
            Status__c = 'Published',
            Is_Public__c = true,
            Primary_Context_Object__c = 'Job_Application__c'
        );
        insert f;
        List<Object> sections = new List<Object>{
            new Map<String, Object>{ 'id' => 'sec1', 'elements' => elements }
        };
        if (repeatElements != null) {
            sections.add(
                new Map<String, Object>{
                    'id' => 'sec_rep',
                    'repeat' => new Map<String, Object>{
                        'childObject' => 'Contact'
                    },
                    'elements' => repeatElements
                }
            );
        }
        Map<String, Object> form = new Map<String, Object>{
            'targetObject' => 'Contact'
        };
        if (type != null) {
            form.put('type', type);
        }
        Map<String, Object> spec = new Map<String, Object>{
            'form' => form,
            'pages' => new List<Object>{
                new Map<String, Object>{ 'id' => 'p1', 'sections' => sections }
            }
        };
        Form_Version__c v = new Form_Version__c(
            Form__c = f.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Spec_JSON__c = JSON.serialize(spec)
        );
        insert v;
        return v;
    }

    private static User guestOrNull() {
        List<User> guests = [
            SELECT Id
            FROM User
            WHERE UserType = 'Guest' AND IsActive = TRUE
            LIMIT 1
        ];
        return guests.isEmpty() ? null : guests[0];
    }

    // --------------------------------------------------------- getLinkPlan

    @isTest
    static void linkPlanListsFieldNamesAndLookupTagsButNotRepeats() {
        Form_Version__c v = publish(
            'form',
            new List<Object>{
                bound('el_email', 'email', 'Contact', 'Email'),
                tagged(
                    bound('el_boss', 'reference', 'Contact', 'ReportsToId'),
                    'q-Boss'
                ),
                tagged(el('el_note', 'text'), 'q-note')
            },
            new List<Object>{ bound('el_kid', 'text', 'Contact', 'LastName') }
        );
        Test.startTest();
        Map<String, Object> plan = FinalAutofillController.getLinkPlan(
            v.Form__c,
            v.Id
        );
        Test.stopTest();
        Map<String, String> fields = (Map<String, String>) plan.get('fields');
        Map<String, String> lookupTags = (Map<String, String>) plan.get(
            'lookupTags'
        );
        System.assertEquals(v.Id, plan.get('versionId'));
        System.assertEquals('el_email', fields.get('email'));
        System.assertEquals('el_boss', fields.get('reportstoid'));
        System.assert(!fields.containsKey('lastname'), 'repeats are skipped');
        // only LOOKUP tags: other tags already reach guests in the spec
        System.assertEquals(
            new Map<String, String>{ 'q-boss' => 'el_boss' },
            lookupTags
        );
    }

    @isTest
    static void aSpecWithNoTypeIsReadAsAForm() {
        Form_Version__c v = publish(
            null,
            new List<Object>{ bound('el_email', 'email', 'Contact', 'Email') },
            null
        );
        Map<String, Object> plan = FinalAutofillController.getLinkPlan(
            v.Form__c,
            v.Id
        );
        System.assertEquals(
            'el_email',
            ((Map<String, String>) plan.get('fields')).get('email')
        );
    }

    @isTest
    static void aFreeformHasNoFieldNames() {
        Form_Version__c v = publish(
            'freeform',
            new List<Object>{
                tagged(el('el_acc', 'reference'), 'q-a8tv'),
                bound('el_x', 'text', 'Contact', 'Email')
            },
            null
        );
        Map<String, Object> plan = FinalAutofillController.getLinkPlan(
            v.Form__c,
            v.Id
        );
        System.assert(((Map<String, String>) plan.get('fields')).isEmpty());
        System.assertEquals(
            'el_acc',
            ((Map<String, String>) plan.get('lookupTags')).get('q-a8tv')
        );
    }

    /** Runs in every org (no site guest user needed): the refusal itself. */
    @isTest
    static void theGuestRefusalAlwaysRuns() {
        Map<String, Id> ids = contacts();
        Form_Version__c plan = publish(
            'form',
            new List<Object>{ bound('el_email', 'email', 'Contact', 'Email') },
            null
        );
        Form_Version__c lookup = filteredLookup();
        FinalAutofillController.treatAsGuest = true;
        FinalLookupController.treatAsGuest = true;
        Boolean refused = false;
        try {
            FinalAutofillController.getLinkPlan(plan.Form__c, plan.Id);
        } catch (AuraHandledException e) {
            refused = true;
        }
        System.assert(refused, 'a guest never gets the link plan');
        System.assertEquals(
            null,
            FinalLookupController.resolveLinked(
                lookup.Form__c,
                lookup.Id,
                'el_contact',
                ids.get('a'),
                JSON.serialize(
                    new Map<String, Object>{ 'el_mgr' => ids.get('boss') }
                )
            ),
            'a guest never resolves a linked lookup'
        );
    }

    @isTest
    static void aGuestNeverGetsTheLinkPlan() {
        User guest = guestOrNull();
        if (guest == null) {
            return; // no site in this org: nothing to prove
        }
        Form_Version__c v = publish(
            'form',
            new List<Object>{ bound('el_email', 'email', 'Contact', 'Email') },
            null
        );
        Boolean refused = false;
        System.runAs(guest) {
            try {
                FinalAutofillController.getLinkPlan(v.Form__c, v.Id);
            } catch (AuraHandledException e) {
                refused = true;
            }
        }
        System.assert(refused, 'a guest must be refused');
    }

    // ----------------------------------------------------------- configFor

    @isTest
    static void configForKeepsALookupConfigThatNamesAnObject() {
        Map<String, Object> e = el('el_c', 'reference');
        e.put(
            'lookupConfig',
            new Map<String, Object>{
                'targetObject' => 'Contact',
                'allowGuest' => true
            }
        );
        Map<String, Object> spec = specOf(e);
        Map<String, Object> cfg = FinalLookupController.configFor(
            spec,
            'el_c',
            null
        );
        System.assertEquals('Contact', cfg.get('targetObject'));
        System.assertEquals(true, cfg.get('allowGuest'));
    }

    @isTest
    static void configForBuildsAPlainBoundLookupFromItsField() {
        Map<String, Object> cfg = FinalLookupController.configFor(
            specOf(bound('el_b', 'reference', 'Contact', 'ReportsToId')),
            'el_b',
            null
        );
        System.assertEquals('Contact', cfg.get('targetObject'));
        System.assertEquals(null, cfg.get('allowGuest'), 'guests stay out');
    }

    @isTest
    static void configForRefusesWhatIsNotALookup() {
        System.assertEquals(
            null,
            FinalLookupController.configFor(
                specOf(bound('el_t', 'text', 'Contact', 'LastName')),
                'el_t',
                null
            )
        );
        System.assertEquals(
            null,
            FinalLookupController.configFor(
                specOf(el('el_t', 'text')),
                'missing',
                null
            )
        );
    }

    @isTest
    static void configForPicksAPolymorphicTargetOnlyFromARecord() {
        Map<String, Id> ids = contacts();
        Map<String, Object> spec = specOf(
            bound('el_who', 'reference', 'Task', 'WhoId')
        );
        System.assertEquals(
            null,
            FinalLookupController.configFor(spec, 'el_who', null),
            'no single object without a record'
        );
        System.assertEquals(
            'Contact',
            FinalLookupController.configFor(spec, 'el_who', ids.get('a'))
                .get('targetObject')
        );
    }

    private static Map<String, Object> specOf(Map<String, Object> e) {
        return new Map<String, Object>{
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'elements' => new List<Object>{ e }
                        }
                    }
                }
            }
        };
    }

    // --------------------------------------------------- search (the fix)

    @isTest
    static void aPlainBoundLookupCanNowBeSearched() {
        contacts();
        Form_Version__c v = publish(
            'form',
            new List<Object>{
                bound('el_boss', 'reference', 'Contact', 'ReportsToId')
            },
            null
        );
        Test.startTest();
        List<FinalLookupService.Row> found = FinalLookupController.search(
            v.Form__c,
            v.Id,
            'el_boss',
            'Principals',
            '{}'
        );
        Test.stopTest();
        System.assertEquals(2, found.size(), 'it used to throw');
    }

    // --------------------------------------------------------- resolveLinked

    private static Form_Version__c filteredLookup() {
        Map<String, Object> look = tagged(el('el_contact', 'reference'), 'q-c');
        look.put(
            'lookupConfig',
            new Map<String, Object>{
                'targetObject' => 'Contact',
                'displayFields' => new List<Object>{ 'LastName' },
                'searchFields' => new List<Object>{ 'LastName' },
                'filter' => new Map<String, Object>{
                    'logic' => 'all',
                    'rows' => new List<Object>{
                        new Map<String, Object>{
                            'fieldPath' => 'ReportsToId',
                            'operator' => 'eq',
                            'value' => '$field.el_mgr'
                        }
                    }
                }
            }
        );
        return publish(
            'freeform',
            new List<Object>{ el('el_mgr', 'reference'), look },
            null
        );
    }

    @isTest
    static void resolveLinkedReturnsTheRowWhenTheFilterMatches() {
        Map<String, Id> ids = contacts();
        Form_Version__c v = filteredLookup();
        Test.startTest();
        FinalLookupService.Row row = FinalLookupController.resolveLinked(
            v.Form__c,
            v.Id,
            'el_contact',
            ids.get('a'),
            JSON.serialize(
                new Map<String, Object>{ 'el_mgr' => ids.get('boss') }
            )
        );
        Test.stopTest();
        System.assertEquals(String.valueOf(ids.get('a')), row.id);
        System.assertEquals('Principalson', row.title);
    }

    @isTest
    static void resolveLinkedRefusesARecordTheFilterRules() {
        Map<String, Id> ids = contacts();
        Form_Version__c v = filteredLookup();
        // b reports to `other`, not to the manager the link filled
        System.assertEquals(
            null,
            FinalLookupController.resolveLinked(
                v.Form__c,
                v.Id,
                'el_contact',
                ids.get('b'),
                JSON.serialize(
                    new Map<String, Object>{ 'el_mgr' => ids.get('boss') }
                )
            )
        );
        // a missing controlling answer blocks the filter: nothing qualifies
        System.assertEquals(
            null,
            FinalLookupController.resolveLinked(
                v.Form__c,
                v.Id,
                'el_contact',
                ids.get('a'),
                '{}'
            )
        );
    }

    @isTest
    static void resolveLinkedRefusesGarbageAndTheWrongObject() {
        contacts();
        Form_Version__c v = filteredLookup();
        System.assertEquals(
            null,
            FinalLookupController.resolveLinked(
                v.Form__c,
                v.Id,
                'el_contact',
                'not-an-id',
                '{}'
            )
        );
        System.assertEquals(
            null,
            FinalLookupController.resolveLinked(
                v.Form__c,
                v.Id,
                'el_contact',
                UserInfo.getUserId(),
                '{}'
            )
        );
    }

    @isTest
    static void resolveLinkedChecksAPlainBoundLookupToo() {
        Map<String, Id> ids = contacts();
        Form_Version__c v = publish(
            'form',
            new List<Object>{
                bound('el_boss', 'reference', 'Contact', 'ReportsToId')
            },
            null
        );
        FinalLookupService.Row row = FinalLookupController.resolveLinked(
            v.Form__c,
            v.Id,
            'el_boss',
            ids.get('boss'),
            '{}'
        );
        System.assertEquals(String.valueOf(ids.get('boss')), row.id);
        System.assertEquals('Zimmerman', row.title);
    }

    @isTest
    static void aGuestNeverResolvesALinkedLookup() {
        User guest = guestOrNull();
        if (guest == null) {
            return; // no site in this org: nothing to prove
        }
        Map<String, Id> ids = contacts();
        Form_Version__c v = filteredLookup();
        FinalLookupService.Row row;
        System.runAs(guest) {
            row = FinalLookupController.resolveLinked(
                v.Form__c,
                v.Id,
                'el_contact',
                ids.get('a'),
                JSON.serialize(
                    new Map<String, Object>{ 'el_mgr' => ids.get('boss') }
                )
            );
        }
        System.assertEquals(null, row);
    }
}
