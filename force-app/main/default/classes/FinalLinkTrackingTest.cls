/**
 * DEFERRED 56 slice 2 (IMPL_PLAN_LINK_PREFILL §8, §7.3): where the click came
 * from is saved on submit, the guest never sees which fields hold it, and
 * publish refuses what a link can't use.
 *
 * Contact is the Form target on purpose (Account inserts fail in this org):
 * it carries a short text field, AssistantName (40), to prove a long value is
 * cut instead of failing the insert.
 */
@IsTest
private class FinalLinkTrackingTest {
    private static final String LONG_CAMPAIGN = 'spring-'.repeat(20); // 140

    private static Map<String, Object> el(
        String id,
        String type,
        Map<String, Object> config
    ) {
        return new Map<String, Object>{
            'id' => id,
            'type' => type,
            'label' => id,
            'config' => config == null ? new Map<String, Object>() : config
        };
    }

    private static Map<String, Object> spec(
        String type,
        List<Object> elements,
        Map<String, Object> settings
    ) {
        Map<String, Object> form = new Map<String, Object>{ 'type' => type };
        if (type == 'form') {
            form.put('targetObject', 'Contact');
        }
        return new Map<String, Object>{
            'specVersion' => 1,
            'form' => form,
            'layout' => new Map<String, Object>{ 'type' => 'scroll' },
            'settings' => settings == null
                ? new Map<String, Object>()
                : settings,
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'pg_1',
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 'sec_1',
                            'elements' => elements
                        }
                    }
                }
            }
        };
    }

    private static Id version(String formType, Map<String, Object> s) {
        Form__c f = new Form__c(
            Name = 'Link tracking test',
            Form_Type__c = formType,
            Primary_Context_Object__c = formType == 'Form'
                ? 'Job_Application__c'
                : null
        );
        insert f;
        Form_Version__c v = new Form_Version__c(
            Form__c = f.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Spec_JSON__c = JSON.serialize(s),
            Engine_Version__c = 1
        );
        insert v;
        return v.Id;
    }

    private static Map<String, Object> payload(
        Map<String, Object> answers,
        Map<String, Object> utm
    ) {
        Map<String, Object> meta = new Map<String, Object>();
        if (utm != null) {
            meta.put('utm', utm);
        }
        return new Map<String, Object>{ 'answers' => answers, 'meta' => meta };
    }

    private static Map<String, Object> utm() {
        return new Map<String, Object>{
            'source' => '  chatgpt.com  ',
            'medium' => 'referral',
            'campaign' => LONG_CAMPAIGN
        };
    }

    // ------------------------------------------------------ survey / freeform

    @IsTest
    static void aSurveyResponseKeepsWhereTheClickCameFrom() {
        Map<String, Object> s = spec(
            'survey',
            new List<Object>{ el('el_q', 'field', null) },
            null
        );
        Id v = version('Survey', s);
        Test.startTest();
        FinalSubmitService.SubmitOutcome out = FinalSubmitService.run(
            s,
            payload(new Map<String, Object>{ 'el_q' => 'hi' }, utm()),
            v,
            FinalSubmitService.Posture.INTERNAL
        );
        Test.stopTest();
        Form_Response__c r = [
            SELECT UTM_Source__c, UTM_Medium__c, UTM_Campaign__c
            FROM Form_Response__c
            WHERE Id = :out.recordId
        ];
        Assert.areEqual('chatgpt.com', r.UTM_Source__c, 'trimmed');
        Assert.areEqual('referral', r.UTM_Medium__c);
        Assert.areEqual(LONG_CAMPAIGN, r.UTM_Campaign__c, '140 fits in 255');
    }

    @IsTest
    static void aFreeformSubmissionKeepsItAndCutsALongValue() {
        Map<String, Object> s = spec(
            'freeform',
            new List<Object>{ el('el_q', 'field', null) },
            null
        );
        Id v = version('Freeform', s);
        Map<String, Object> u = utm();
        u.put('campaign', 'x'.repeat(300));
        Test.startTest();
        FinalSubmitService.SubmitOutcome out = FinalSubmitService.run(
            s,
            payload(new Map<String, Object>{ 'el_q' => 'hi' }, u),
            v,
            FinalSubmitService.Posture.INTERNAL
        );
        Test.stopTest();
        Form_Submission__c sub = [
            SELECT UTM_Source__c, UTM_Campaign__c
            FROM Form_Submission__c
            WHERE Id = :out.recordId
        ];
        Assert.areEqual('chatgpt.com', sub.UTM_Source__c);
        Assert.areEqual(255, sub.UTM_Campaign__c.length(), 'cut to 255');
    }

    @IsTest
    static void noUtmMeansNothingIsWritten() {
        Map<String, Object> s = spec(
            'freeform',
            new List<Object>{ el('el_q', 'field', null) },
            null
        );
        Id v = version('Freeform', s);
        FinalSubmitService.SubmitOutcome out = FinalSubmitService.run(
            s,
            payload(new Map<String, Object>{ 'el_q' => 'hi' }, null),
            v,
            FinalSubmitService.Posture.INTERNAL
        );
        Form_Submission__c sub = [
            SELECT UTM_Source__c
            FROM Form_Submission__c
            WHERE Id = :out.recordId
        ];
        Assert.isNull(sub.UTM_Source__c);
    }

    // ------------------------------------------------------------------ form

    private static Map<String, Object> contactForm() {
        Map<String, Object> ln = el(
            'el_ln',
            'field',
            new Map<String, Object>{ 'inputType' => 'text' }
        );
        ln.put(
            'binding',
            new Map<String, Object>{
                'object' => 'Contact',
                'field' => 'LastName'
            }
        );
        return spec(
            'form',
            new List<Object>{ ln },
            new Map<String, Object>{
                'linkTracking' => new Map<String, Object>{
                    'source' => 'Department',
                    // bound by a question: the answer wins
                    'medium' => 'LastName',
                    // Text(40): a 140-character campaign is cut, not refused
                    'campaign' => 'AssistantName'
                }
            }
        );
    }

    @IsTest
    static void aFormWritesTrackingIntoTheFieldsTheAuthorPicked() {
        Map<String, Object> s = contactForm();
        Id v = version('Form', s);
        Test.startTest();
        FinalSubmitService.SubmitOutcome out = FinalSubmitService.run(
            s,
            payload(new Map<String, Object>{ 'el_ln' => 'Doe' }, utm()),
            v,
            FinalSubmitService.Posture.INTERNAL
        );
        Test.stopTest();
        Assert.isNull(out.errors, JSON.serialize(out.errors));
        Contact c = [
            SELECT LastName, Department, AssistantName
            FROM Contact
            WHERE Id = :out.recordId
        ];
        Assert.areEqual('chatgpt.com', c.Department);
        Assert.areEqual('Doe', c.LastName, 'the question keeps its field');
        Assert.areEqual(40, c.AssistantName.length(), 'cut to the field');
    }

    @IsTest
    static void aGuestFormWritesTrackingThroughThePublishedSpec() {
        Map<String, Object> s = contactForm();
        Id v = version('Form', s);
        Test.startTest();
        FinalSubmitService.SubmitOutcome out = FinalSubmitService.run(
            s,
            payload(new Map<String, Object>{ 'el_ln' => 'Guest' }, utm()),
            v,
            FinalSubmitService.Posture.GUEST
        );
        Test.stopTest();
        Contact c = [
            SELECT Department
            FROM Contact
            WHERE Id = :out.recordId
        ];
        Assert.areEqual('chatgpt.com', c.Department);
    }

    @IsTest
    static void editingARecordNeverOverwritesWhereItCameFrom() {
        Contact existing = new Contact(
            LastName = 'Kept',
            Department = 'original'
        );
        insert existing;
        Map<String, Object> s = contactForm();
        Id v = version('Form', s);
        Map<String, Object> p = payload(
            new Map<String, Object>{ 'el_ln' => 'Kept' },
            utm()
        );
        ((Map<String, Object>) p.get('meta'))
            .put('existingRecordId', existing.Id);
        Test.startTest();
        FinalSubmitService.run(s, p, v, FinalSubmitService.Posture.INTERNAL);
        Test.stopTest();
        Assert.areEqual(
            'original',
            [SELECT Department FROM Contact WHERE Id = :existing.Id].Department
        );
    }

    @IsTest
    static void cutToTrimsAndCuts() {
        Assert.areEqual('abc', FinalSubmitService.cutTo('  abc ', 10));
        Assert.areEqual('ab', FinalSubmitService.cutTo('abc', 2));
        Assert.isNull(FinalSubmitService.cutTo('   ', 10));
        Assert.isNull(FinalSubmitService.cutTo(null, 10));
    }

    // ------------------------------------------------------- guest projection

    @IsTest
    static void theGuestSpecHidesTrackingFieldsAndLookupTags() {
        Map<String, Object> look = el(
            'el_acc',
            'field',
            new Map<String, Object>{ 'inputType' => 'reference' }
        );
        look.put(
            'linkPrefill',
            new Map<String, Object>{ 'enabled' => true, 'tag' => 'q-acc' }
        );
        Map<String, Object> text = el(
            'el_t',
            'field',
            new Map<String, Object>{ 'inputType' => 'text' }
        );
        text.put(
            'linkPrefill',
            new Map<String, Object>{ 'enabled' => true, 'tag' => 'q-t' }
        );
        Map<String, Object> s = spec(
            'form',
            new List<Object>{ look, text },
            new Map<String, Object>{
                'linkTracking' => new Map<String, Object>{
                    'source' => 'Department'
                }
            }
        );
        FinalGuestController.projectForGuest(s); // mutates in place
        Map<String, Object> projected = s;
        Map<String, Object> settings = (Map<String, Object>) projected.get(
            'settings'
        );
        Assert.isFalse(settings.containsKey('linkTracking'));
        List<Object> els = (List<Object>) ((Map<String, Object>) ((List<Object>) ((Map<String, Object>) ((List<Object>) projected.get(
                    'pages'
                ))[0])
                .get('sections'))[0])
            .get('elements');
        Assert.isFalse(
            ((Map<String, Object>) els[0]).containsKey('linkPrefill'),
            'a lookup tag never reaches a guest'
        );
        Assert.isTrue(
            ((Map<String, Object>) els[1]).containsKey('linkPrefill'),
            'other tags stay'
        );
    }

    // ----------------------------------------------------------- publish gate

    private static List<String> problems(Map<String, Object> s) {
        List<String> out = new List<String>();
        for (
            FinalPublishWarnings.ChoiceProblem p : FinalPublishWarnings.linkProblems(
                s
            )
        ) {
            out.add(p.text);
        }
        return out;
    }

    private static Map<String, Object> tagged(
        String id,
        String type,
        Map<String, Object> config,
        String tag
    ) {
        Map<String, Object> e = el(id, type, config);
        e.put(
            'linkPrefill',
            new Map<String, Object>{ 'enabled' => true, 'tag' => tag }
        );
        return e;
    }

    @IsTest
    static void goodTagsPass() {
        Map<String, Object> s = spec(
            'freeform',
            new List<Object>{
                tagged('a', 'field', null, 'q-k7q2'),
                tagged('b', 'field', null, 'q-my_team-2')
            },
            null
        );
        Assert.areEqual(new List<String>(), problems(s));
    }

    @IsTest
    static void badTagShapesAreRefused() {
        for (
            String bad : new List<String>{
                '_k7q2',
                'k7q2',
                'q-',
                'q-a__b',
                'q-a b',
                'q-' + 'x'.repeat(29)
            }
        ) {
            Map<String, Object> s = spec(
                'freeform',
                new List<Object>{ tagged('a', 'field', null, bad) },
                null
            );
            Assert.areEqual(1, problems(s).size(), 'refuses ' + bad);
        }
    }

    @IsTest
    static void aRepeatedTagIsRefusedIgnoringCase() {
        Map<String, Object> s = spec(
            'freeform',
            new List<Object>{
                tagged('a', 'field', null, 'q-team'),
                tagged('b', 'field', null, 'Q-TEAM')
            },
            null
        );
        List<String> p = problems(s);
        Assert.areEqual(1, p.size(), String.valueOf(p));
        Assert.isTrue(p[0].contains('same link tag'), p[0]);
    }

    @IsTest
    static void tagsWhereNoLinkMayFillAreRefused() {
        Map<String, Object> file = tagged('f', 'file', null, 'q-f');
        Map<String, Object> addr = tagged(
            'ad',
            'field',
            new Map<String, Object>{ 'inputType' => 'address' },
            'q-ad'
        );
        Map<String, Object> look = tagged(
            'lk',
            'field',
            new Map<String, Object>{ 'inputType' => 'reference' },
            'q-lk'
        );
        Assert.areEqual(
            3,
            problems(spec('form', new List<Object>{ file, addr, look }, null))
                .size(),
            'file, address and a Form lookup'
        );
        // a Freeform lookup may carry a tag (signed-in people fill it)
        Assert.areEqual(
            0,
            problems(
                    spec(
                        'freeform',
                        new List<Object>{
                            tagged(
                                'lk',
                                'field',
                                new Map<String, Object>{
                                    'inputType' => 'reference'
                                },
                                'q-lk'
                            )
                        },
                        null
                    )
                )
                .size()
        );
    }

    @IsTest
    static void aTagInsideARepeatingGroupIsRefused() {
        Map<String, Object> s = spec('freeform', new List<Object>(), null);
        Map<String, Object> page = (Map<String, Object>) ((List<Object>) s.get(
            'pages'
        ))[0];
        ((List<Object>) page.get('sections'))
            .add(
                new Map<String, Object>{
                    'id' => 'sec_r',
                    'repeat' => new Map<String, Object>(),
                    'elements' => new List<Object>{
                        tagged('r', 'field', null, 'q-r')
                    }
                }
            );
        Assert.areEqual(1, problems(s).size());
    }

    @IsTest
    static void aChoiceDefaultMustStillBeAnOption() {
        Map<String, Object> cfg = new Map<String, Object>{
            'inputType' => 'picklist',
            'options' => new List<Object>{
                new Map<String, Object>{ 'label' => 'Gold', 'value' => 'gold' }
            }
        };
        Map<String, Object> ok = el('ok', 'field', cfg);
        ok.put('defaultValue', 'gold');
        Map<String, Object> multiOk = el('m', 'field', cfg);
        multiOk.put('defaultValue', new List<Object>{ 'gold' });
        Map<String, Object> gone = el('gone', 'field', cfg);
        gone.put('defaultValue', 'silver');
        List<String> p = problems(
            spec('freeform', new List<Object>{ ok, multiOk, gone }, null)
        );
        Assert.areEqual(1, p.size(), String.valueOf(p));
        Assert.isTrue(p[0].contains('silver'), p[0]);
    }

    @IsTest
    static void unusableTrackingFieldsAreRefused() {
        Map<String, Object> s = contactForm();
        Map<String, Object> tracking = (Map<String, Object>) ((Map<String, Object>) s.get(
                'settings'
            ))
            .get('linkTracking');
        // medium → LastName is bound by a question
        Assert.areEqual(1, problems(s).size(), String.valueOf(problems(s)));
        tracking.put('medium', 'No_Such_Field__c');
        tracking.put('campaign', 'Department'); // same field as source
        List<String> p = problems(s);
        Assert.areEqual(2, p.size(), String.valueOf(p));
        tracking.put('medium', 'Birthdate'); // not text
        tracking.put('campaign', 'Name'); // a compound, not creatable as text
        Assert.areEqual(2, problems(s).size(), String.valueOf(problems(s)));
        tracking.put('medium', null);
        tracking.put('campaign', 'AssistantName');
        Assert.areEqual(0, problems(s).size(), String.valueOf(problems(s)));
    }

    @IsTest
    static void aFieldInARepeatingGroupDoesNotBlockTracking() {
        // A repeating group saves to its own records: a child field named
        // like the tracking field (source → Department) never competes with
        // it (submit agrees). Here the group is Contacts reporting to this one.
        Map<String, Object> s = contactForm();
        ((Map<String, Object>) ((Map<String, Object>) s.get('settings'))
                .get('linkTracking'))
            .remove('medium');
        Map<String, Object> child = el(
            'el_child',
            'field',
            new Map<String, Object>{ 'inputType' => 'text' }
        );
        child.put(
            'binding',
            new Map<String, Object>{
                'object' => 'Contact',
                'field' => 'Department'
            }
        );
        List<Object> sections = (List<Object>) ((Map<String, Object>) ((List<Object>) s.get(
                'pages'
            ))[0])
            .get('sections');
        sections.add(
            new Map<String, Object>{
                'id' => 'sec_rep',
                'repeat' => new Map<String, Object>{
                    'childObject' => 'Contact',
                    'relationshipField' => 'ReportsToId'
                },
                'elements' => new List<Object>{ child }
            }
        );
        Assert.areEqual(0, problems(s).size(), String.valueOf(problems(s)));
        // the same field on the form's own record still counts
        Map<String, Object> own = child.clone();
        own.put('id', 'el_own');
        ((List<Object>) ((Map<String, Object>) sections[0]).get('elements'))
            .add(own);
        List<String> p = problems(s);
        Assert.areEqual(1, p.size(), String.valueOf(p));
        Assert.isTrue(p[0].contains('already used by a question'), p[0]);
    }

    // ------------------------------------- guests and lookups (review 2026-12-02)

    private static Map<String, Object> lookupEl(
        String id,
        Map<String, Object> cfg,
        Map<String, Object> lookupConfig,
        Boolean required
    ) {
        Map<String, Object> e = el(id, 'field', cfg);
        e.put('label', 'Lookup ' + id);
        if (lookupConfig != null) {
            e.put('lookupConfig', lookupConfig);
        }
        if (required) {
            e.put('required', true);
        }
        return e;
    }

    @IsTest
    static void lookupsGuestsCannotSearchAreNamedWithTheirFix() {
        Map<String, Object> plain = lookupEl(
            'plain',
            new Map<String, Object>{ 'inputType' => 'reference' },
            null,
            true
        );
        Map<String, Object> filtered = lookupEl(
            'filtered',
            new Map<String, Object>{
                'inputType' => 'reference',
                'renderAs' => 'Filtered_Search'
            },
            new Map<String, Object>{ 'targetObject' => 'Account' },
            false
        );
        Map<String, Object> poly = lookupEl(
            'poly',
            new Map<String, Object>{
                'inputType' => 'reference',
                'polymorphic' => true
            },
            null,
            false
        );
        Map<String, Object> allowed = lookupEl(
            'allowed',
            new Map<String, Object>{
                'inputType' => 'reference',
                'renderAs' => 'Filtered_Search'
            },
            new Map<String, Object>{
                'targetObject' => 'Account',
                'allowGuest' => true
            },
            false
        );
        Map<String, Object> text = el(
            'text',
            'field',
            new Map<String, Object>{ 'inputType' => 'text' }
        );
        List<FinalPublishWarnings.ChoiceProblem> p = FinalPublishWarnings.guestUnsearchableLookups(
            spec(
                'form',
                new List<Object>{ plain, filtered, poly, allowed, text },
                null
            )
        );
        Assert.areEqual(3, p.size(), JSON.serialize(p));
        Assert.areEqual('plain', p[0].elementId);
        Assert.isTrue(p[0].text.contains('can’t submit'), p[0].text);
        Assert.isTrue(p[0].text.contains('Search with filters'), p[0].text);
        Assert.areEqual('filtered', p[1].elementId);
        Assert.isTrue(p[1].text.contains('can’t answer it'), p[1].text);
        Assert.isFalse(p[1].text.contains('Appearance'), p[1].text);
        Assert.areEqual('poly', p[2].elementId);
        Assert.isTrue(p[2].text.contains('several kinds'), p[2].text);
    }

    @IsTest
    static void publicFormWarnsAboutAnUnsearchableLookupPrivateDoesNot() {
        Map<String, Object> s = spec(
            'form',
            new List<Object>{
                lookupEl(
                    'plain',
                    new Map<String, Object>{ 'inputType' => 'reference' },
                    null,
                    false
                )
            },
            null
        );
        Form__c f = new Form__c(
            Name = 'Guest lookup warning',
            Form_Type__c = 'Form',
            Primary_Context_Object__c = 'Job_Application__c'
        );
        insert f;
        String marker = 'can’t search “Lookup plain”';
        Assert.isFalse(
            String.join(
                    FinalPublishWarnings.forPublish(f.Id, JSON.serialize(s))
                        .warnings,
                    '|'
                )
                .contains(marker),
            'a private form needs no warning'
        );
        f.Is_Public__c = true;
        update f;
        FinalPublishWarnings.PublishCheck check = FinalPublishWarnings.forPublish(
            f.Id,
            JSON.serialize(s)
        );
        Assert.isTrue(
            String.join(check.warnings, '|').contains(marker),
            String.join(check.warnings, '|')
        );
        Assert.isFalse(
            String.join(check.blockers, '|').contains(marker),
            'a warning, never a blocker'
        );
    }
}
