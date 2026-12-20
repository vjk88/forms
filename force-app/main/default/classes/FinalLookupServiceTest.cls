/**
 * Contact-only fixtures, on purpose.
 *
 * Account inserts fail in this org (an always-true validation rule), and
 * Work_History__c looked like the alternative until the runtime describe said
 * otherwise: it carries only `Name` and `Job_Application__c`, its `Title__c`
 * lives in an untracked metadata file that was never deployed, and its `Name`
 * is auto-number, so a typed value never lands and every search misses.
 *
 * Contact has real writable fields and a self-relationship (ReportsTo), which
 * exercises traversal without needing a second object at all.
 */
@isTest
private class FinalLookupServiceTest {
    private static Map<String, Object> cfg(String obj, List<Object> rows) {
        return new Map<String, Object>{
            'targetObject' => obj,
            'displayFields' => new List<Object>{ 'LastName' },
            'searchFields' => new List<Object>{ 'LastName' },
            'filter' => new Map<String, Object>{
                'logic' => 'all',
                'rows' => rows
            }
        };
    }

    private static Map<String, Object> row(
        String path,
        String op,
        Object value
    ) {
        return new Map<String, Object>{
            'fieldPath' => path,
            'operator' => op,
            'value' => value
        };
    }

    private static Map<String, Object> setup() {
        Contact boss = new Contact(LastName = 'Zimmerman');
        Contact other = new Contact(LastName = 'Okafor');
        insert new List<Contact>{ boss, other };
        Contact underBoss = new Contact(
            LastName = 'Principalson',
            ReportsToId = boss.Id
        );
        Contact underOther = new Contact(
            LastName = 'Principalsen',
            ReportsToId = other.Id
        );
        insert new List<Contact>{ underBoss, underOther };
        return new Map<String, Object>{
            'boss' => boss.Id,
            'other' => other.Id,
            'a' => underBoss.Id,
            'b' => underOther.Id
        };
    }

    // ------------------------------------------------------------ filtering

    @isTest
    static void filtersByAnotherAnswer() {
        Map<String, Object> ids = setup();
        Map<String, Object> c = cfg(
            'Contact',
            new List<Object>{ row('ReportsToId', 'eq', '$field.el_mgr') }
        );
        Map<String, Object> answers = new Map<String, Object>{
            'el_mgr' => ids.get('boss')
        };
        Test.startTest();
        List<FinalLookupService.Row> found = FinalLookupService.search(
            c,
            'Principals',
            answers
        );
        Test.stopTest();
        System.assertEquals(1, found.size(), 'only that manager2 report');
        System.assertEquals('Principalson', found[0].title);
    }

    @isTest
    static void missingControllingAnswerReturnsNothingNotEverything() {
        setup();
        Map<String, Object> c = cfg(
            'Contact',
            new List<Object>{ row('ReportsToId', 'eq', '$field.el_mgr') }
        );
        Test.startTest();
        List<FinalLookupService.Row> found = FinalLookupService.search(
            c,
            'Principals',
            new Map<String, Object>()
        );
        FinalLookupService.Compiled comp = FinalLookupService.compile(
            c,
            new Map<String, Object>(),
            'Contact'
        );
        Test.stopTest();
        System.assertEquals(0, found.size(), 'a blocked filter finds nothing');
        System.assert(comp.blocked, 'and says so rather than widening');
    }

    @isTest
    static void traversesRelationshipsWrittenEitherWay() {
        setup();
        // The same hop, spelled as the relationship and as the field. Authors
        // disagree about which is natural, so both must resolve.
        for (
            String path : new List<String>{
                'ReportsTo.LastName',
                'ReportsToId.LastName'
            }
        ) {
            Map<String, Object> c = cfg(
                'Contact',
                new List<Object>{ row(path, 'eq', 'Zimmerman') }
            );
            List<FinalLookupService.Row> found = FinalLookupService.search(
                c,
                'Principals',
                new Map<String, Object>()
            );
            System.assertEquals(
                1,
                found.size(),
                'relationship filter via ' + path
            );
            System.assertEquals('Principalson', found[0].title);
        }
    }

    @isTest
    static void unknownFieldPathBlocksBeforeReachingSoql() {
        FinalLookupService.Compiled c = FinalLookupService.compile(
            cfg(
                'Contact',
                new List<Object>{ row('Definitely_Not__c', 'eq', 'x') }
            ),
            new Map<String, Object>(),
            'Contact'
        );
        System.assert(c.blocked, 'an unknown path must block');
        System.assert(
            c.blockedReason.contains('Definitely_Not__c'),
            'and name the offender: ' + c.blockedReason
        );
        System.assertEquals(null, c.whereClause);
    }

    @isTest
    static void booleanFalseIsAnAnswerNotAnAbsence() {
        FinalLookupService.Compiled c = FinalLookupService.compile(
            cfg(
                'Contact',
                new List<Object>{ row('IsEmailBounced', 'eq', false) }
            ),
            new Map<String, Object>(),
            'Contact'
        );
        System.assert(!c.blocked, 'false is a value: ' + c.blockedReason);
        System.assertEquals(false, c.binds.get('b0'));
    }

    @isTest
    static void multiValueOperatorBindsAList() {
        FinalLookupService.Compiled c = FinalLookupService.compile(
            new Map<String, Object>{
                'targetObject' => 'Contact',
                'filter' => new Map<String, Object>{
                    'logic' => 'all',
                    'rows' => new List<Object>{
                        new Map<String, Object>{
                            'fieldPath' => 'LeadSource',
                            'operator' => 'in',
                            'values' => new List<Object>{ 'Web', 'Phone' }
                        }
                    }
                }
            },
            new Map<String, Object>(),
            'Contact'
        );
        System.assert(!c.blocked, c.blockedReason);
        System.assert(c.whereClause.contains('IN :b0'), c.whereClause);
        System.assertEquals(
            new List<String>{ 'Web', 'Phone' },
            (List<String>) c.binds.get('b0')
        );
    }

    @isTest
    static void blankOperatorsNeedNoValue() {
        FinalLookupService.Compiled c = FinalLookupService.compile(
            new Map<String, Object>{
                'targetObject' => 'Contact',
                'filter' => new Map<String, Object>{
                    'logic' => 'all',
                    'rows' => new List<Object>{
                        new Map<String, Object>{
                            'fieldPath' => 'Title',
                            'operator' => 'isNotBlank'
                        }
                    }
                }
            },
            new Map<String, Object>(),
            'Contact'
        );
        System.assert(!c.blocked, c.blockedReason);
        System.assertEquals('Title != NULL', c.whereClause);
    }

    @isTest
    static void searchIgnoresTermsBelowTheMinimum() {
        setup();
        System.assertEquals(
            0,
            FinalLookupService.search(
                    cfg('Contact', new List<Object>()),
                    'P',
                    new Map<String, Object>()
                )
                .size(),
            'one character is not a search'
        );
    }

    @isTest
    static void wildcardsTypedByAUserAreLiteral() {
        setup();
        // A typed '%' must not become "match everything".
        System.assertEquals(
            0,
            FinalLookupService.search(
                    cfg('Contact', new List<Object>()),
                    '%%',
                    new Map<String, Object>()
                )
                .size(),
            'a typed percent is a character, not a wildcard'
        );
    }

    // -------------------------------------------------------------- verify

    @isTest
    static void verifyAcceptsQualifyingAndRefusesTheRest() {
        Map<String, Object> ids = setup();
        Map<String, Object> c = cfg(
            'Contact',
            new List<Object>{ row('ReportsToId', 'eq', '$field.el_mgr') }
        );
        Map<String, Object> answers = new Map<String, Object>{
            'el_mgr' => ids.get('boss')
        };
        Test.startTest();
        Set<Id> ok = FinalLookupService.verify(
            c,
            new Set<Id>{ (Id) ids.get('a'), (Id) ids.get('b') },
            answers
        );
        Test.stopTest();
        System.assert(ok.contains((Id) ids.get('a')), 'qualifying row kept');
        System.assert(
            !ok.contains((Id) ids.get('b')),
            'the other manager report is refused'
        );
    }

    @isTest
    static void verifyRefusesAnIdOfTheWrongObject() {
        setup();
        Set<Id> ok = FinalLookupService.verify(
            cfg('Contact', new List<Object>()),
            new Set<Id>{ UserInfo.getUserId() }, // a User, not a Contact
            new Map<String, Object>()
        );
        System.assertEquals(0, ok.size(), 'wrong object can never qualify');
    }

    @isTest
    static void verifyRefusesEverythingWhenTheFilterCannotCompile() {
        Map<String, Object> ids = setup();
        Set<Id> ok = FinalLookupService.verify(
            cfg(
                'Contact',
                new List<Object>{
                    row('ReportsToId', 'eq', '$field.el_missing')
                }
            ),
            new Set<Id>{ (Id) ids.get('a') },
            new Map<String, Object>()
        );
        System.assertEquals(
            0,
            ok.size(),
            'an uncompilable filter disqualifies, it does not pass'
        );
    }

    // --------------------------------------------------------- custom logic

    @isTest
    static void customLogicCombinesWithCorrectPrecedence() {
        List<String> pieces = new List<String>{ 'A = 1', 'B = 2', 'C = 3' };
        System.assertEquals(
            '(A = 1 AND (B = 2 OR C = 3))',
            FinalLookupLogic.combine('1 AND (2 OR 3)', pieces)
        );
        // AND binds tighter than OR, same as the browser evaluator
        System.assertEquals(
            '(A = 1 OR (B = 2 AND C = 3))',
            FinalLookupLogic.combine('1 OR 2 AND 3', pieces)
        );
    }

    @isTest
    static void notIsAlwaysWrittenInItsOwnBrackets() {
        // Salesforce refuses "A AND NOT B" but accepts "A AND (NOT (B))"
        // (proven in revclouddev 2026-09-23), so every NOT is bracketed.
        List<String> pieces = new List<String>{ 'A = 1', 'B = 2', 'C = 3' };
        System.assertEquals(
            '(A = 1 AND (NOT (B = 2)))',
            FinalLookupLogic.combine('1 AND NOT 2', pieces)
        );
        System.assertEquals(
            '(NOT ((A = 1 OR B = 2)))',
            FinalLookupLogic.combine('NOT (1 OR 2)', pieces)
        );
        System.assertEquals(
            '(NOT ((NOT (A = 1))))',
            FinalLookupLogic.combine('not not 1', pieces)
        );
        // NOT binds tighter than AND: NOT 1 AND 2 is (NOT 1) AND 2
        System.assertEquals(
            '((NOT (A = 1)) AND B = 2)',
            FinalLookupLogic.combine('NOT 1 AND 2', pieces)
        );
    }

    @isTest
    static void notClausesRunAsSoql() {
        insert new List<Contact>{
            new Contact(LastName = 'Keep', Title = 'Manager'),
            new Contact(LastName = 'Drop', Title = 'Intern'),
            new Contact(LastName = 'Blank')
        };
        List<String> pieces = new List<String>{
            'LastName != null',
            'Title = \'Intern\''
        };
        for (
            String expr : new List<String>{
                '1 AND NOT 2',
                'NOT (2)',
                'NOT NOT 1',
                '1 AND (NOT 2 OR NOT 1)'
            }
        ) {
            String whereClause = FinalLookupLogic.combine(expr, pieces);
            Assert.isNotNull(whereClause, expr);
            List<Contact> rows = Database.query(
                'SELECT LastName FROM Contact WHERE ' + whereClause
            );
            Assert.isFalse(rows.isEmpty(), expr + ' ran and matched');
        }
        // NOT includes blanks: the Contact with no Title is not an Intern
        List<Contact> notIntern = Database.query(
            'SELECT LastName FROM Contact WHERE ' +
                FinalLookupLogic.combine('NOT 2', pieces) +
                ' ORDER BY LastName'
        );
        Assert.areEqual(2, notIntern.size());
    }

    @isTest
    static void malformedLogicReturnsNullSoTheCallerCanBlock() {
        List<String> pieces = new List<String>{ 'A = 1', 'B = 2' };
        for (
            String bad : new List<String>{
                '1 AND (2',
                '1 AND 9',
                '1 AND DELETE',
                '',
                '1 2',
                'AND 1',
                'NOT',
                '1 NOT 2',
                '1 AND NOT'
            }
        ) {
            System.assertEquals(
                null,
                FinalLookupLogic.combine(bad, pieces),
                'must reject: ' + bad
            );
        }
    }

    // ------------------------------------------------ current user (D55)

    @isTest
    static void comparesWithTheCurrentUsersProfileAndFields() {
        User me = [
            SELECT Alias, Profile.Name
            FROM User
            WHERE Id = :UserInfo.getUserId()
        ];
        insert new List<Contact>{
            new Contact(LastName = 'Principal A', Title = me.Profile.Name),
            new Contact(LastName = 'Principal B', Title = me.Alias),
            new Contact(LastName = 'Principal C', Title = 'Someone else')
        };
        for (
            String token : new List<String>{
                '$User.Profile.Name',
                '$User.Alias'
            }
        ) {
            List<FinalLookupService.Row> found = FinalLookupService.search(
                cfg('Contact', new List<Object>{ row('Title', 'eq', token) }),
                'Principal',
                new Map<String, Object>()
            );
            System.assertEquals(1, found.size(), token);
        }
    }

    @isTest
    static void aUserPathThatIsNotAUserFieldBlocksWithoutAQuery() {
        Integer before = Limits.getQueries();
        FinalLookupService.Compiled c = FinalLookupService.compile(
            cfg(
                'Contact',
                new List<Object>{ row('Title', 'eq', '$User.No_Such_Field__c') }
            ),
            new Map<String, Object>(),
            'Contact'
        );
        System.assert(c.blocked, 'no value → the filter blocks');
        System.assertEquals(
            before,
            Limits.getQueries(),
            'and User was never read'
        );
    }

    @isTest
    static void aGuestNeverSearchesWithTheSiteGuestsDetails() {
        List<User> guests = [
            SELECT Id
            FROM User
            WHERE UserType = 'Guest' AND IsActive = TRUE
            LIMIT 1
        ];
        if (guests.isEmpty()) {
            return; // no site in this org: nothing to prove
        }
        FinalLookupService.Compiled c;
        System.runAs(guests[0]) {
            c = FinalLookupService.compile(
                cfg(
                    'Contact',
                    new List<Object>{ row('Title', 'eq', '$User.Name') }
                ),
                new Map<String, Object>(),
                'Contact'
            );
        }
        System.assert(c.blocked);
        System.assertEquals(
            'This filter needs a signed-in person.',
            c.blockedReason
        );
    }

    @isTest
    static void malformedLogicBlocksTheWholeFilter() {
        FinalLookupService.Compiled c = FinalLookupService.compile(
            new Map<String, Object>{
                'targetObject' => 'Contact',
                'filter' => new Map<String, Object>{
                    'logic' => 'custom',
                    'customLogic' => '1 AND (2',
                    'rows' => new List<Object>{
                        row('LastName', 'eq', 'x'),
                        row('FirstName', 'eq', 'y')
                    }
                }
            },
            new Map<String, Object>(),
            'Contact'
        );
        System.assert(c.blocked, 'malformed logic must block');
        System.assertEquals(null, c.whereClause);
    }

    @isTest
    static void customLogicActuallyWidensTheSearch() {
        Map<String, Object> ids = setup();
        // "reports to the boss OR is named Principalsen" must find both.
        Map<String, Object> c = new Map<String, Object>{
            'targetObject' => 'Contact',
            'displayFields' => new List<Object>{ 'LastName' },
            'searchFields' => new List<Object>{ 'LastName' },
            'filter' => new Map<String, Object>{
                'logic' => 'custom',
                'customLogic' => '1 OR 2',
                'rows' => new List<Object>{
                    row('ReportsToId', 'eq', '$field.el_mgr'),
                    row('LastName', 'eq', 'Principalsen')
                }
            }
        };
        Test.startTest();
        List<FinalLookupService.Row> found = FinalLookupService.search(
            c,
            'Principals',
            new Map<String, Object>{ 'el_mgr' => ids.get('boss') }
        );
        Test.stopTest();
        System.assertEquals(2, found.size(), 'OR must reach both rows');
    }

    @isTest
    static void anyLogicJoinsWithOr() {
        FinalLookupService.Compiled c = FinalLookupService.compile(
            new Map<String, Object>{
                'targetObject' => 'Contact',
                'filter' => new Map<String, Object>{
                    'logic' => 'any',
                    'rows' => new List<Object>{
                        row('LastName', 'eq', 'x'),
                        row('FirstName', 'eq', 'y')
                    }
                }
            },
            new Map<String, Object>(),
            'Contact'
        );
        System.assertEquals('LastName = :b0 OR FirstName = :b1', c.whereClause);
    }

    // ----------------------------------------------------------- authoring

    @isTest
    static void describeOffersFilterableFieldsAndOneHop() {
        Map<String, Object> out = FinalLookupController.describeLookupFields(
            'Contact',
            null
        );
        List<Map<String, Object>> fields = (List<Map<String, Object>>) out.get(
            'fields'
        );
        List<Map<String, Object>> rels = (List<Map<String, Object>>) out.get(
            'relationships'
        );
        System.assert(!fields.isEmpty(), 'Contact has filterable fields');
        System.assert(!rels.isEmpty(), 'and at least one lookup to drill into');
        Boolean sawPicklistValues = false;
        for (Map<String, Object> f : fields) {
            List<String> vals = (List<String>) f.get('picklistValues');
            if (!vals.isEmpty()) {
                sawPicklistValues = true;
            }
        }
        System.assert(
            sawPicklistValues,
            'picklist fields carry their values so the editor can offer a dropdown'
        );
    }

    @isTest
    static void describeListsInactivePicklistValuesApart() {
        // Both describes: every field answers with BOTH lists, a value is
        // never in both, and only picklist fields have either.
        List<Map<String, Object>> filterable = (List<Map<String, Object>>) FinalLookupController.describeLookupFields(
                'Contact',
                null
            )
            .get('fields');
        List<Map<String, Object>> readable = (List<Map<String, Object>>) FinalLookupController.describeReadableFields(
                'Contact',
                null
            )
            .get('fields');
        for (
            List<Map<String, Object>> fields : new List<List<Map<String, Object>>>{
                filterable,
                readable
            }
        ) {
            Boolean sawPicklist = false;
            for (Map<String, Object> f : fields) {
                System.assert(
                    f.containsKey('inactivePicklistValues'),
                    'inactive values are always listed, even when empty'
                );
                List<String> active = (List<String>) f.get('picklistValues');
                List<String> inactive = (List<String>) f.get(
                    'inactivePicklistValues'
                );
                String type = (String) f.get('type');
                if (type != 'picklist' && type != 'multipicklist') {
                    System.assert(
                        active.isEmpty() && inactive.isEmpty(),
                        'only picklists carry values: ' + f.get('path')
                    );
                } else if (!active.isEmpty()) {
                    sawPicklist = true;
                }
                Set<String> live = new Set<String>(active);
                for (String v : inactive) {
                    System.assert(
                        !live.contains(v),
                        'an inactive value is never also active: ' + v
                    );
                }
            }
            System.assert(sawPicklist, 'Contact has a picklist with values');
        }
    }

    @isTest
    static void picklistOfSplitsActiveFromInactive() {
        Schema.DescribeFieldResult d = Contact.LeadSource.getDescribe();
        Set<String> active = new Set<String>(
            FinalLookupController.picklistOf(d, true)
        );
        Set<String> inactive = new Set<String>(
            FinalLookupController.picklistOf(d, false)
        );
        Integer all = d.getPicklistValues().size();
        System.assertEquals(
            all,
            active.size() + inactive.size(),
            'every value is in exactly one list'
        );
        // a non-picklist has neither
        Schema.DescribeFieldResult name = Contact.LastName.getDescribe();
        System.assert(FinalLookupController.picklistOf(name, true).isEmpty());
        System.assert(FinalLookupController.picklistOf(name, false).isEmpty());
    }

    @isTest
    static void describeCanFollowOneRelationship() {
        Map<String, Object> out = FinalLookupController.describeLookupFields(
            'Contact',
            'ReportsTo'
        );
        List<Map<String, Object>> fields = (List<Map<String, Object>>) out.get(
            'fields'
        );
        Boolean prefixed = false;
        for (Map<String, Object> f : fields) {
            if (((String) f.get('path')).startsWith('ReportsTo.')) {
                prefixed = true;
            }
        }
        System.assert(prefixed, 'hopped fields carry their full path');
    }

    @isTest
    static void describeRefusesAnUnknownObject() {
        try {
            FinalLookupController.describeLookupFields('Not_A_Thing__c', null);
            System.assert(false, 'should have thrown');
        } catch (Exception e) {
            System.assert(
                e instanceof AuraHandledException,
                'got ' + e.getTypeName()
            );
        }
    }

    @isTest
    static void searchRefusesAFormThatIsNotPublished() {
        try {
            FinalLookupController.search(null, null, 'el_x', 'abc', '{}');
            System.assert(false, 'should have thrown');
        } catch (Exception e) {
            System.assert(
                e instanceof AuraHandledException,
                'got ' + e.getTypeName()
            );
        }
    }

    // ------------------------------------------ the published-spec boundary

    /** A published form whose one element carries a lookupConfig. */
    private static Form_Version__c publishedForm(Boolean allowGuest) {
        Form__c f = new Form__c(
            Name = 'Lookup Form',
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
                                    'id' => 'el_contact',
                                    'type' => 'field',
                                    'lookupConfig' => new Map<String, Object>{
                                        'targetObject' => 'Contact',
                                        'displayFields' => new List<Object>{
                                            'LastName'
                                        },
                                        'searchFields' => new List<Object>{
                                            'LastName'
                                        },
                                        'allowGuest' => allowGuest,
                                        'filter' => new Map<String, Object>{
                                            'logic' => 'all',
                                            'rows' => new List<Object>()
                                        }
                                    }
                                }
                            }
                        }
                    }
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
        return v;
    }

    // ---- the guest route: FinalGuestController.lookupSearch (the guest
    // profile can only call that class; it reads the spec after its gate)

    @isTest
    static void guestRouteAnswersWhenTheAuthorAllowsGuests() {
        setup();
        FinalFormActivity.memory = new Map<Id, Long>();
        Form_Version__c v = publishedForm(true);
        Test.startTest();
        List<FinalLookupService.Row> found = FinalGuestController.lookupSearch(
            v.Form__c,
            v.Id,
            'el_contact',
            'Principals',
            '{}'
        );
        Test.stopTest();
        Assert.isTrue(
            FinalFormActivity.isRecent(v.Id),
            'A permitted lookup refreshed activity'
        );
        System.assertEquals(2, found.size(), 'both Principals contacts');
    }

    @isTest
    static void guestRouteSaysNothingWithoutAllowGuests() {
        setup();
        FinalFormActivity.memory = new Map<Id, Long>();
        Form_Version__c v = publishedForm(false);
        Test.startTest();
        List<FinalLookupService.Row> found = FinalGuestController.lookupSearch(
            v.Form__c,
            v.Id,
            'el_contact',
            'Principals',
            '{}'
        );
        Test.stopTest();
        Assert.isFalse(
            FinalFormActivity.isRecent(v.Id),
            'Refused lookups must not record activity'
        );
        System.assert(found.isEmpty(), 'no rows and no reason');
    }

    // A visitor who can't read the searched object gets nothing - never the
    // platform's error, which would name the object.
    @isTest
    static void guestRouteHidesAnObjectTheVisitorCannotRead() {
        setup();
        Form_Version__c v = publishedForm(true);
        Profile minimum = [
            SELECT Id
            FROM Profile
            WHERE Name = 'Minimum Access - Salesforce'
            LIMIT 1
        ];
        User noAccess = new User(
            Alias = 'noacc',
            Email = 'noaccess@example.com',
            EmailEncodingKey = 'UTF-8',
            LastName = 'NoAccess',
            LanguageLocaleKey = 'en_US',
            LocaleSidKey = 'en_US',
            ProfileId = minimum.Id,
            TimeZoneSidKey = 'America/Los_Angeles',
            Username = 'noaccess' + DateTime.now().getTime() + '@example.com'
        );
        insert noAccess;
        List<FinalLookupService.Row> found;
        Test.startTest();
        System.runAs(noAccess) {
            found = FinalGuestController.lookupSearch(
                v.Form__c,
                v.Id,
                'el_contact',
                'Principals',
                '{}'
            );
        }
        Test.stopTest();
        System.assert(found.isEmpty(), 'empty, and no error escaped');
    }

    @isTest
    static void guestRouteIsEmptyForAPageFromAnOlderVersion() {
        setup();
        Form_Version__c v = publishedForm(true);
        Test.startTest();
        List<FinalLookupService.Row> found = FinalGuestController.lookupSearch(
            v.Form__c,
            null,
            'el_contact',
            'Principals',
            '{}'
        );
        Test.stopTest();
        System.assert(found.isEmpty(), 'the page must name the live version');
    }

    @isTest
    static void guestRouteRefusesAFormThatIsNotPublic() {
        setup();
        Form_Version__c v = publishedForm(true);
        update new Form__c(Id = v.Form__c, Is_Public__c = false);
        Boolean refused = false;
        List<FinalLookupService.Row> found = null;
        Test.startTest();
        try {
            found = FinalGuestController.lookupSearch(
                v.Form__c,
                v.Id,
                'el_contact',
                'Principals',
                '{}'
            );
        } catch (AuraHandledException e) {
            refused = true;
        }
        Test.stopTest();
        System.assert(refused, 'the public-form gate runs first');
        System.assertEquals(null, found, 'nothing came back');
    }

    @isTest
    static void searchReadsItsConfigFromThePublishedSpec() {
        setup();
        Form_Version__c v = publishedForm(false);
        Test.startTest();
        List<FinalLookupService.Row> found = FinalLookupController.search(
            v.Form__c,
            v.Id,
            'el_contact',
            'Principals',
            '{}'
        );
        Test.stopTest();
        System.assertEquals(2, found.size(), 'both Principals contacts');
    }

    @isTest
    static void searchRefusesAnElementWithNoLookupConfig() {
        Form_Version__c v = publishedForm(false);
        try {
            FinalLookupController.search(
                v.Form__c,
                v.Id,
                'el_not_a_lookup',
                'abc',
                '{}'
            );
            System.assert(false, 'should have thrown');
        } catch (Exception e) {
            System.assert(
                e instanceof AuraHandledException,
                'got ' + e.getTypeName()
            );
        }
    }

    @IsTest
    static void searchRefusesDraftVersion() {
        Form_Version__c v = publishedForm(false);
        // Keep the parent eligible to isolate the version check.
        update new Form_Version__c(Id = v.Id, Status__c = 'Draft');

        Test.startTest();
        try {
            FinalLookupController.search(
                v.Form__c,
                v.Id,
                'el_contact',
                'abc',
                '{}'
            );
            Assert.fail('Lookup search must refuse a Draft version');
        } catch (AuraHandledException e) {
            Assert.isNotNull(
                e.getMessage(),
                'lookup returns a handled refusal'
            );
        }
        Test.stopTest();
    }

    @isTest
    static void searchRefusesAVersionThatIsNoLongerActive() {
        Form_Version__c v = publishedForm(false);
        v.Status__c = 'Archived';
        update v;
        try {
            FinalLookupController.search(
                v.Form__c,
                v.Id,
                'el_contact',
                'abc',
                '{}'
            );
            System.assert(false, 'should have thrown');
        } catch (Exception e) {
            System.assert(
                e instanceof AuraHandledException,
                'got ' + e.getTypeName()
            );
        }
    }

    @isTest
    static void malformedAnswersJsonIsIgnoredRatherThanFatal() {
        setup();
        Form_Version__c v = publishedForm(false);
        // A broken payload must not take the form down. It resolves no tokens,
        // and any filter that needed one would block on its own.
        List<FinalLookupService.Row> found = FinalLookupController.search(
            v.Form__c,
            v.Id,
            'el_contact',
            'Principals',
            'not json at all'
        );
        System.assertEquals(2, found.size());
    }

    @isTest
    static void fixedValuesBindAsTheFieldsType() {
        FinalLookupService.Compiled c = FinalLookupService.compile(
            cfg(
                'Account',
                new List<Object>{
                    row('NumberOfEmployees', 'eq', '5'),
                    row('IsDeleted', 'eq', 'false')
                }
            ),
            new Map<String, Object>(),
            'Account'
        );
        Assert.isFalse(c.blocked, 'reason: ' + c.blockedReason);
        Assert.areEqual(5, c.binds.get('b0'));
        Assert.areEqual(false, c.binds.get('b1'));
        // and the query actually runs with them
        Database.queryWithBinds(
            'SELECT Id FROM Account WHERE ' + c.whereClause + ' LIMIT 1',
            c.binds,
            AccessLevel.SYSTEM_MODE
        );
    }

    @isTest
    static void aFixedValueOfTheWrongTypeSaysSo() {
        FinalLookupService.Compiled c = FinalLookupService.compile(
            cfg(
                'Account',
                new List<Object>{ row('NumberOfEmployees', 'eq', 'lots') }
            ),
            new Map<String, Object>(),
            'Account'
        );
        Assert.isTrue(c.blocked);
        Assert.isTrue(
            c.blockedReason.contains('isn’t a valid value for Employees'),
            c.blockedReason
        );
    }

    @isTest
    static void respondentDateFiltersPublishedSearchAndSubmit() {
        Date cutoff = Date.newInstance(2000, 12, 5);
        Contact beforeDate = new Contact(
            LastName = 'DateCheck before',
            Birthdate = cutoff.addDays(-1)
        );
        Contact onDate = new Contact(
            LastName = 'DateCheck on',
            Birthdate = cutoff
        );
        Contact afterDate = new Contact(
            LastName = 'DateCheck after',
            Birthdate = cutoff.addDays(1)
        );
        insert new List<Contact>{ beforeDate, onDate, afterDate };

        Map<String, Object> lookup = FinalMappingTestData.question(
            'el_contact',
            'reference',
            'Contact'
        );
        lookup.put(
            'lookupConfig',
            cfg(
                'Contact',
                new List<Object>{ row('Birthdate', 'gte', '$field.el_date') }
            )
        );
        Id versionId = FinalMappingTestData.publish(
            FinalMappingTestData.spec(
                new List<Object>{
                    FinalMappingTestData.question(
                        'el_date',
                        'date',
                        'Birthdate cutoff'
                    ),
                    lookup
                },
                null
            )
        );
        Id formId = FinalMappingTestData.formId;
        update new Form__c(Id = formId, Status__c = 'Published');
        Map<String, Object> answers = new Map<String, Object>{
            'el_date' => '2000-12-05'
        };
        Test.startTest();
        Set<Id> found = new Set<Id>();
        for (
            FinalLookupService.Row result : FinalLookupController.search(
                formId,
                versionId,
                'el_contact',
                'DateCheck',
                JSON.serialize(answers)
            )
        ) {
            found.add((Id) result.id);
        }
        Assert.areEqual(new Set<Id>{ onDate.Id, afterDate.Id }, found);
        answers.put('el_contact', onDate.Id);
        FinalSubmitController.SubmitResult accepted = FinalSubmitController.submitForm(
            formId,
            versionId,
            JSON.serialize(
                new Map<String, Object>{
                    'answers' => answers,
                    'meta' => new Map<String, Object>{
                        'submissionKey' => 'on-date'
                    }
                }
            )
        );
        Assert.isNotNull(
            accepted.recordId,
            'A contact born on the cutoff must be accepted.'
        );
        answers.put('el_contact', beforeDate.Id);
        FinalSubmitController.SubmitResult rejected = FinalSubmitController.submitForm(
            formId,
            versionId,
            JSON.serialize(
                new Map<String, Object>{
                    'answers' => answers,
                    'meta' => new Map<String, Object>{
                        'submissionKey' => 'before-date'
                    }
                }
            )
        );
        Test.stopTest();
        Assert.isNull(rejected.recordId);
        Assert.areEqual('el_contact', rejected.errors[0].elementId);
    }

    @isTest
    static void malformedDateAnswerBlocksTheFilter() {
        FinalLookupService.Compiled result = FinalLookupService.compile(
            cfg(
                'Contact',
                new List<Object>{ row('Birthdate', 'gte', '$field.el_date') }
            ),
            new Map<String, Object>{ 'el_date' => 'not a date' },
            'Contact'
        );
        Assert.isTrue(result.blocked);
        Assert.isTrue(
            result.blockedReason.contains(
                Contact.Birthdate.getDescribe().getLabel()
            )
        );
    }

    @isTest
    static void datesAndDatetimesFromTheEditorBind() {
        Assert.areEqual(
            Date.newInstance(2026, 1, 31),
            FinalLookupService.asFieldType(
                '2026-01-31',
                Contact.Birthdate.getDescribe()
            )
        );
        Assert.areEqual(
            Datetime.newInstance(2026, 1, 31, 9, 30, 0),
            FinalLookupService.asFieldType(
                '2026-01-31T09:30',
                Contact.EmailBouncedDate.getDescribe()
            )
        );
    }

    @IsTest
    static void respondentNumberAndDatetimeAnswersBindTyped() {
        // The browser sends every typed answer as text: "5", not 5, and a
        // date/time as ISO with its zone. Both must bind as the field's type
        // or SOQL refuses the query (review 4-1, widened).
        Map<String, Object> config = new Map<String, Object>{
            'targetObject' => 'Account',
            'displayFields' => new List<Object>{ 'Name' },
            'searchFields' => new List<Object>{ 'Name' },
            'filter' => new Map<String, Object>{
                'logic' => 'all',
                'rows' => new List<Object>{
                    row('NumberOfEmployees', 'gte', '$field.el_n'),
                    row('AnnualRevenue', 'lte', '$field.el_money'),
                    row('CreatedDate', 'lte', '$field.el_dt')
                }
            }
        };
        FinalLookupService.Compiled c = FinalLookupService.compile(
            config,
            new Map<String, Object>{
                'el_n' => '5',
                'el_money' => '2500.50',
                'el_dt' => '2099-01-31T10:00:00.000Z'
            },
            'Account'
        );
        Assert.isFalse(c.blocked, 'blocked: ' + c.blockedReason);
        Boolean sawInteger = false;
        Boolean sawDecimal = false;
        Boolean sawDatetime = false;
        for (Object v : c.binds.values()) {
            sawInteger |= v instanceof Integer;
            sawDecimal |= v instanceof Decimal;
            if (v instanceof Datetime) {
                sawDatetime = true;
                Assert.areEqual(
                    Datetime.newInstanceGmt(2099, 1, 31, 10, 0, 0),
                    (Datetime) v
                );
            }
        }
        Assert.isTrue(
            sawInteger && sawDecimal && sawDatetime,
            String.valueOf(c.binds)
        );

        // Text binds here threw "Invalid bind expression type of String for
        // column of type Decimal/Datetime". The typed binds must run.
        // (No insert: org validation rules on Account vary.)
        List<SObject> found = Database.queryWithBinds(
            'SELECT Id FROM Account WHERE (' + c.whereClause + ') LIMIT 1',
            c.binds,
            AccessLevel.USER_MODE
        );
        Assert.isNotNull(found);
    }

    @IsTest
    static void lookupObjectsIncludeWhatCanOnlyBeRead() {
        List<Map<String, String>> objects = FinalLookupController.listLookupObjects();
        Set<String> names = new Set<String>();
        for (Map<String, String> o : objects) {
            names.add(o.get('value'));
        }
        // a setup object the mapping screen's list leaves out
        Assert.isTrue(names.contains('User'), 'User is searchable');
        // at least one object nobody can create, but anyone may read
        Boolean readOnly = false;
        for (String n : names) {
            Schema.DescribeSObjectResult d = Schema.getGlobalDescribe()
                .get(n)
                .getDescribe();
            if (!d.isCreateable()) {
                readOnly = true;
                break;
            }
        }
        Assert.isTrue(readOnly, 'objects that can only be read are offered');
        // and never one a search can't run against
        Assert.isFalse(names.contains('ContentDocumentLink'));
        Assert.isFalse(names.contains('FieldDefinition'));
        for (String n : names) {
            Assert.isFalse(n.endsWith('__mdt'), n);
        }
        // sorted by label for the picker
        Assert.isTrue(
            objects[0].get('label') <= objects[objects.size() - 1].get('label')
        );
    }

    @IsTest
    static void readableFieldsIncludeLongTextFilterableOnesDoNot() {
        Set<String> readable = new Set<String>();
        for (
            Object o : (List<Object>) FinalLookupController.describeReadableFields(
                    'Account',
                    null
                )
                .get('fields')
        ) {
            readable.add((String) ((Map<String, Object>) o).get('path'));
        }
        Set<String> filterable = new Set<String>();
        for (
            Object o : (List<Object>) FinalLookupController.describeLookupFields(
                    'Account',
                    null
                )
                .get('fields')
        ) {
            filterable.add((String) ((Map<String, Object>) o).get('path'));
        }
        // Description is long text: readable, never filterable
        Assert.isTrue(readable.contains('Description'));
        Assert.isFalse(filterable.contains('Description'));
        Assert.isTrue(readable.containsAll(filterable));
    }

    // ---- objects without a Name, and the Studio preview (2026-09-27) ----

    @isTest
    static void theNameFieldIsWhateverSalesforceMarks() {
        Assert.areEqual('CaseNumber', FinalLookupService.nameFieldOf('Case'));
        Assert.areEqual('Subject', FinalLookupService.nameFieldOf('Task'));
        Assert.areEqual('Name', FinalLookupService.nameFieldOf('Contact'));
        Assert.isNull(FinalLookupService.nameFieldOf('No_Such_Object__c'));
    }

    @isTest
    static void aCaseIsFoundByItsSubjectAndShownByItsNumber() {
        Case c = new Case(Subject = 'Printer on fire qqz');
        insert c;
        Map<String, Object> caseCfg = new Map<String, Object>{
            'targetObject' => 'Case'
        };
        List<FinalLookupService.Row> rows = FinalLookupService.search(
            caseCfg,
            'on fire qqz',
            new Map<String, Object>()
        );
        Assert.areEqual(1, rows.size(), 'searched by Subject, never by Id');
        Case saved = [SELECT CaseNumber FROM Case WHERE Id = :c.Id];
        Assert.areEqual(saved.CaseNumber, rows[0].title);
        Assert.areEqual('Printer on fire qqz', rows[0].subtitle);
    }

    @isTest
    static void aFieldThatTakesNoTextSearchIsNeverSearched() {
        // an author who picked only a date to search gets nothing, not an error
        Map<String, Object> c = new Map<String, Object>{
            'targetObject' => 'Contact',
            'displayFields' => new List<Object>{ 'LastName' },
            'searchFields' => new List<Object>{ 'Birthdate' }
        };
        Assert.areEqual(
            0,
            FinalLookupService.search(c, 'zz', new Map<String, Object>()).size()
        );
    }

    @isTest
    static void thePreviewSearchesTheDraftConfig() {
        insert new Contact(LastName = 'Previewqqz');
        String draft = JSON.serialize(
            new Map<String, Object>{
                'targetObject' => 'Contact',
                'displayFields' => new List<Object>{ 'LastName' },
                'searchFields' => new List<Object>{ 'LastName' }
            }
        );
        List<FinalLookupService.Row> rows = FinalLookupController.searchPreview(
            draft,
            'Previewqqz',
            '{}'
        );
        Assert.areEqual(1, rows.size());
        Assert.areEqual('Previewqqz', rows[0].title);
        try {
            FinalLookupController.searchPreview('not json', 'ab', '{}');
            Assert.fail('a broken config is refused');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }
    }

    @isTest
    static void aShortTextAreaIsStillSearched() {
        insert new Contact(
            LastName = 'Streetqqz',
            MailingStreet = '12 Elm Road qqz'
        );
        Map<String, Object> c = new Map<String, Object>{
            'targetObject' => 'Contact',
            'displayFields' => new List<Object>{ 'LastName' },
            'searchFields' => new List<Object>{ 'MailingStreet' }
        };
        Assert.areEqual(
            1,
            FinalLookupService.search(
                    c,
                    'Elm Road qqz',
                    new Map<String, Object>()
                )
                .size()
        );
    }
}
