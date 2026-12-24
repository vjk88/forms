/**
 * Fields from the record in the link, inside text (DEFERRED 80): who gets
 * which value, and that a guest's copy of the form never names a field.
 * Runs on Job_Application__c, like the other link tests.
 */
@IsTest
private class FinalRecordTextTest {
    private static final String OBJ = 'Job_Application__c';

    /** The name is ticked for guests, the salary isn't, and a third field is
     *  ticked but no longer in any text. */
    private static Map<String, Object> specOf(String type) {
        Map<String, Object> form = new Map<String, Object>{ 'type' => type };
        if (type != 'freeform') {
            form.put('targetObject', OBJ);
        }
        return new Map<String, Object>{
            'form' => form,
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'pg_1',
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 'sec_1',
                            'elements' => new List<Object>{
                                new Map<String, Object>{
                                    'id' => 'el_t',
                                    'type' => 'richText',
                                    'label' => 'Summary',
                                    'config' => new Map<String, Object>{
                                        'html' => '<p>Hi {!$link.Applicant_Name__c|there}, you asked for {!$link.Desired_Salary__c}</p>'
                                    }
                                }
                            }
                        }
                    }
                }
            },
            'settings' => new Map<String, Object>{
                'completion' => new Map<String, Object>{
                    'mode' => 'inline',
                    'title' => 'Thanks {!$link.Applicant_Name__c}',
                    'message' => '<p>Start: {!$link.Available_Start_Date__c|soon}</p>'
                },
                'linkRecord' => new Map<String, Object>{
                    'objectApiName' => OBJ,
                    'guestFields' => new List<Object>{
                        'Applicant_Name__c',
                        'Available_Start_Date__c',
                        'CreatedDate'
                    }
                }
            },
            'translations' => new Map<String, Object>{
                'fr' => new Map<String, Object>{
                    'el:el_t.html' => '<p>Bonjour {!$link.Applicant_Name__c|vous} {!$link.Desired_Salary__c}</p>'
                }
            }
        };
    }

    private static Form_Version__c publish(String type) {
        Form__c form = new Form__c(
            Name = 'Record text ' + type,
            Form_Type__c = type == 'survey' ? 'Survey' : 'Freeform',
            Status__c = 'Published',
            Is_Public__c = true,
            Primary_Context_Object__c = type == 'survey' ? OBJ : null
        );
        insert form;
        Form_Version__c version = new Form_Version__c(
            Form__c = form.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Spec_JSON__c = JSON.serialize(specOf(type))
        );
        insert version;
        return version;
    }

    private static Job_Application__c record() {
        Job_Application__c ja = new Job_Application__c(
            Applicant_Name__c = 'Ada Lovelace',
            Desired_Salary__c = 250,
            Available_Start_Date__c = Date.newInstance(2027, 1, 15)
        );
        insert ja;
        return ja;
    }

    private static Object valueOf(Map<String, Object> texts, String key) {
        return ((Map<String, Object>) texts.get(key))?.get('value');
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

    private static void assertNamesNothing(String sent) {
        for (
            String secret : new List<String>{
                'Applicant_Name__c',
                'Desired_Salary__c',
                'Available_Start_Date__c',
                'CreatedDate',
                'Job_Application',
                'linkRecord',
                'guestFields'
            }
        ) {
            Assert.isFalse(
                sent.containsIgnoreCase(secret),
                secret + ' reached a guest: ' + sent
            );
        }
    }

    // ----- guests -----

    @IsTest
    static void aGuestsFormNamesNoFields() {
        Form_Version__c version = publish('freeform');
        FinalLinkKeys.load(true); // publishing makes these; guests only read
        Map<String, Object> runtime;
        String cached;
        User guest = guestOrNull();
        System.runAs(guest ?? new User(Id = UserInfo.getUserId())) {
            runtime = FinalGuestController.getGuestRuntimeSpec(version.Form__c);
            cached = FinalGuestController.getGuestSpec(version.Form__c);
        }
        String sent = JSON.serialize(runtime.get('spec'));
        assertNamesNothing(sent);
        assertNamesNothing(cached);
        Assert.isTrue(sent.contains('Hi {!$link.f1|there}'), sent);
        Assert.isTrue(sent.contains('Thanks {!$link.f1}'), sent);
        Assert.isTrue(sent.contains('Start: {!$link.f3|soon}'), sent);
        Assert.isTrue(sent.contains('Bonjour {!$link.f1|vous}'), sent);
    }

    @IsTest
    static void aGuestGetsOnlyTickedFieldsBehindCodes() {
        for (String type : new List<String>{ 'freeform', 'survey' }) {
            Form_Version__c version = publish(type);
            Job_Application__c ja = record();
            String token = FinalSurveyTokenService.mint(
                version.Form__c,
                ja.Id,
                OBJ
            );
            Map<String, Object> ctx;
            User guest = guestOrNull();
            System.runAs(guest ?? new User(Id = UserInfo.getUserId())) {
                ctx = FinalGuestController.getGuestAutofillContext(
                    version.Form__c,
                    version.Id,
                    token
                );
            }
            Assert.areEqual('applied', ctx.get('status'), type);
            Map<String, Object> texts = (Map<String, Object>) ctx.get(
                'recordText'
            );
            Assert.areEqual(
                new Set<String>{ 'f1', 'f3' },
                texts.keySet(),
                type +
                ': the unticked salary isn’t sent, nor is a tick no text uses'
            );
            Assert.areEqual('Ada Lovelace', valueOf(texts, 'f1'));
            Assert.areEqual('2027-01-15', valueOf(texts, 'f3'));
            String sent = JSON.serialize(ctx);
            assertNamesNothing(sent);
            Assert.isFalse(sent.contains('250'), sent);
            Assert.isFalse(sent.contains(ja.Id), sent);
        }
    }

    @IsTest
    static void aLinkThatDoesntCheckOutGivesNothing() {
        Form_Version__c version = publish('freeform');
        Form_Version__c other = publish('freeform');
        Job_Application__c ja = record();
        String token = FinalSurveyTokenService.mint(other.Form__c, ja.Id, OBJ);
        for (
            String bad : new List<String>{
                null,
                ja.Id, // a plain record id is not a link
                token, // another form's link
                token.left(token.length() - 2)
            }
        ) {
            Map<String, Object> ctx = FinalGuestController.getGuestAutofillContext(
                version.Form__c,
                version.Id,
                bad
            );
            Assert.areNotEqual('applied', ctx.get('status'));
            Assert.isFalse(ctx.containsKey('recordText'));
        }
        delete ja;
        Map<String, Object> gone = FinalGuestController.getGuestAutofillContext(
            other.Form__c,
            other.Id,
            token
        );
        Assert.isFalse(JSON.serialize(gone).contains('Ada'));
    }

    @IsTest
    static void aGuestNeverReadsAsASignedInPerson() {
        User guest = guestOrNull();
        if (guest == null) {
            return;
        }
        Job_Application__c ja = record();
        String specJson = JSON.serialize(specOf('freeform'));
        System.runAs(guest) {
            Assert.isTrue(
                FinalRecordText.forSignedIn(specJson, OBJ, ja.Id).isEmpty()
            );
        }
    }

    // ----- signed in -----

    @IsTest
    static void aSignedInPersonsLinkIsKeyedByField() {
        Form_Version__c version = publish('freeform');
        Job_Application__c ja = record();
        Map<String, Object> ctx = FinalAutofillController.getLinkContext(
            version.Form__c,
            FinalSurveyTokenService.mint(version.Form__c, ja.Id, OBJ)
        );
        Map<String, Object> texts = (Map<String, Object>) ctx.get('recordText');
        Assert.areEqual('Ada Lovelace', valueOf(texts, 'Applicant_Name__c'));
        Assert.areEqual(
            250,
            valueOf(texts, 'Desired_Salary__c'),
            'a tick is for guests only'
        );
        Assert.areEqual(
            'currency',
            ((Map<String, Object>) texts.get('Desired_Salary__c')).get('type')
        );
    }

    @IsTest
    static void aSignedInPersonGetsOnlyWhatTheyCanRead() {
        Job_Application__c ja = record();
        User u;
        System.runAs(new User(Id = UserInfo.getUserId())) {
            u = new User(
                ProfileId = [
                    SELECT Id
                    FROM Profile
                    WHERE Name = 'Minimum Access - Salesforce'
                ]
                .Id,
                Username = 'rec.text.' +
                    Math.abs(Crypto.getRandomInteger()) +
                    '@freeform.test.invalid',
                Email = 'noreply@freeform.test.invalid',
                LastName = 'RecText',
                Alias = 'rectext',
                TimeZoneSidKey = 'America/Los_Angeles',
                LocaleSidKey = 'en_US',
                EmailEncodingKey = 'UTF-8',
                LanguageLocaleKey = 'en_US'
            );
            insert u;
            PermissionSet ps = new PermissionSet(
                Name = 'RecTextPS',
                Label = 'RecTextPS'
            );
            insert ps;
            insert new ObjectPermissions(
                ParentId = ps.Id,
                SobjectType = OBJ,
                PermissionsRead = true
            );
            insert new FieldPermissions(
                ParentId = ps.Id,
                SobjectType = OBJ,
                Field = OBJ + '.Applicant_Name__c',
                PermissionsRead = true
            );
            insert new PermissionSetAssignment(
                AssigneeId = u.Id,
                PermissionSetId = ps.Id
            );
        }
        Map<String, Object> spec = specOf('freeform');
        String specJson = JSON.serialize(spec);
        FinalAutofillService.LinkSourceContract contract = FinalAutofillService.resolveLinkSourceFromSpec(
            spec,
            'Freeform',
            null
        );
        Boolean mayMint;
        Map<String, Object> texts;
        System.runAs(u) {
            texts = FinalRecordText.forSignedIn(specJson, OBJ, ja.Id);
            mayMint = FinalAutofillService.canDiscloseFields(contract);
        }
        Assert.isFalse(
            texts.containsKey('Available_Start_Date__c'),
            'ticked for guests, but this person has no access to the field'
        );
        Assert.isFalse(texts.containsKey('Desired_Salary__c'));
        Assert.isFalse(
            mayMint,
            'nobody can make a link that shows guests a field they can’t read'
        );
        Assert.isTrue(FinalAutofillService.canDiscloseFields(contract));
    }

    @IsTest
    static void aRecordPageFillsSurveysAndTheFormThatEditsIt() {
        Job_Application__c ja = record();
        for (String type : new List<String>{ 'survey', 'form' }) {
            Form_Version__c version = publish(type);
            Map<String, Object> ctx = FinalSurveyObjectController.getRecordContext(
                version.Id,
                version.Form__c,
                ja.Id
            );
            Assert.areEqual(
                'Ada Lovelace',
                valueOf(
                    (Map<String, Object>) ctx.get('recordText'),
                    'Applicant_Name__c'
                ),
                type
            );
        }
        // its links carry a Contact: the edited record isn't the one it means
        Form_Version__c version = publish('form');
        Map<String, Object> spec = specOf('form');
        ((Map<String, Object>) ((Map<String, Object>) spec.get('settings'))
                .get('linkRecord'))
            .put('objectApiName', 'Contact');
        version.Spec_JSON__c = JSON.serialize(spec);
        update version;
        Map<String, Object> ctx = FinalSurveyObjectController.getRecordContext(
            version.Id,
            version.Form__c,
            ja.Id
        );
        Assert.isTrue(((Map<String, Object>) ctx.get('recordText')).isEmpty());
    }

    // ----- the values -----

    @IsTest
    static void valuesComeAsTheBrowserWritesThem() {
        Contact c = new Contact(
            FirstName = 'Zoë',
            LastName = 'Rivera',
            LeadSource = 'Web'
        );
        insert c;
        String specJson = '{"t":"{!$link.FirstName} {!$link.IsEmailBounced} {!$link.LeadSource} {!$link.CreatedDate} {!$link.Account.Name|none} {!$link.OwnerId} {!$link.Id} {!$link.Nope__c} {!$link.Account.Owner.Name} {!$link.unclosed"}';
        Map<String, Object> texts = FinalRecordText.forSignedIn(
            specJson,
            'Contact',
            c.Id
        );
        Assert.areEqual(
            new Set<String>{
                'FirstName',
                'IsEmailBounced',
                'LeadSource',
                'CreatedDate'
            },
            texts.keySet(),
            'ids, lookups, unknown fields, two hops and blanks are left out'
        );
        Assert.areEqual('Zoë', valueOf(texts, 'FirstName'));
        Assert.areEqual(false, valueOf(texts, 'IsEmailBounced'));
        Assert.areEqual('Web', valueOf(texts, 'LeadSource'));
        Assert.isTrue(
            Pattern.matches(
                '\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\d\\.\\d{3}(Z|\\+0000)',
                (String) valueOf(texts, 'CreatedDate')
            ),
            String.valueOf(valueOf(texts, 'CreatedDate'))
        );
        String guests = FinalRecordText.forGuest(specJson);
        Assert.isTrue(guests.contains('{!$link.f10"'), guests);
        Assert.isFalse(guests.contains('unclosed'), guests);
        Assert.areEqual('{"a":1}', FinalRecordText.forGuest('{"a":1}'));
        Assert.isNull(FinalRecordText.forGuest(null));
    }

    @IsTest
    static void aNewTickEndsOldLinks() {
        Map<String, Object> before = specOf('freeform');
        Map<String, Object> after = specOf('freeform');
        Assert.isFalse(
            FinalAutofillService.hasGuestDisclosureChanged(before, after)
        );
        ((List<Object>) ((Map<String, Object>) ((Map<String, Object>) after.get(
                        'settings'
                    ))
                    .get('linkRecord'))
                .get('guestFields'))
            .add('Desired_Salary__c');
        Assert.isTrue(
            FinalAutofillService.hasGuestDisclosureChanged(before, after),
            'people holding a link would see more than they were sent'
        );
    }

    // ----- publishing -----

    @IsTest
    static void publishWarnsAboutAFieldThatCantShow() {
        Map<String, Object> spec = specOf('freeform');
        Assert.areEqual(0, FinalTextAnswers.problems(spec).size());
        Map<String, Object> settings = (Map<String, Object>) spec.get(
            'settings'
        );
        ((Map<String, Object>) settings.get('completion'))
            .put('title', 'Thanks {!$link.Nickname__c}');
        List<FinalPublishWarnings.ChoiceProblem> found = FinalTextAnswers.problems(
            spec
        );
        Assert.areEqual(1, found.size());
        Assert.isTrue(
            found[0]
                .text.contains(
                    'shows the field Nickname__c, which isn’t on Job_Application__c'
                ),
            found[0].text
        );
        settings.remove('linkRecord');
        Assert.isTrue(
            FinalTextAnswers.problems(spec)[0]
                .text.contains('isn’t connected to an object')
        );
    }
}
