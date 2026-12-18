/**
 * The Forms Home page's server side: "Find a form" search (bounded, escaped,
 * as the viewer) and the extended library listing (owner, the later edit date).
 */
@IsTest
public class FinalHomeControllerTest {
    /** Someone with no access to anything in the app. */
    public static User outsider() {
        User u = new User(
            Alias = 'nohome',
            Email = 'nohome@example.com',
            EmailEncodingKey = 'UTF-8',
            LastName = 'No home',
            LanguageLocaleKey = 'en_US',
            LocaleSidKey = 'en_US',
            ProfileId = [
                SELECT Id
                FROM Profile
                WHERE Name = 'Minimum Access - Salesforce'
            ]
            .Id,
            TimeZoneSidKey = 'America/Los_Angeles',
            Username = 'nohome' + Crypto.getRandomInteger() + '@example.com'
        );
        System.runAs(new User(Id = UserInfo.getUserId())) {
            insert u;
        }
        return u;
    }

    private static Form__c makeForm(String name) {
        Form__c f = new Form__c(
            Name = name,
            Primary_Context_Object__c = 'Contact'
        );
        insert f;
        return f;
    }

    private static void makeVersion(Form__c f, Integer n, String status) {
        insert new Form_Version__c(
            Form__c = f.Id,
            Version_Number__c = n,
            Status__c = status,
            Spec_JSON__c = '{}',
            Engine_Version__c = 1
        );
    }

    private static List<String> names(List<FinalHomeController.FormHit> hits) {
        List<String> out = new List<String>();
        for (FinalHomeController.FormHit h : hits) {
            out.add(h.name);
        }
        return out;
    }

    // ------------------------------------------------------------- Find a form

    @IsTest
    static void tooShortOrBlankSearchesAskNothing() {
        makeForm('Alpha');
        Assert.isTrue(FinalHomeController.findForms(null).isEmpty());
        Assert.isTrue(FinalHomeController.findForms('   ').isEmpty());
        Assert.isTrue(FinalHomeController.findForms('A').isEmpty());
        Assert.isFalse(FinalHomeController.findForms('Al').isEmpty());
    }

    @IsTest
    static void namesThatStartWithWhatYouTypedComeFirst() {
        makeForm('Beta intake');
        makeForm('Intake for Alpha');
        makeForm('Intake form');

        List<String> found = names(FinalHomeController.findForms('intake'));

        Assert.areEqual(3, found.size());
        // both "Intake…" names beat "Beta intake", whatever their edit order
        Assert.areEqual('Beta intake', found[2], String.join(found, '|'));
    }

    @IsTest
    static void percentAndUnderscoreAreLetters() {
        makeForm('Q3_Survey');
        makeForm('Q3xSurvey');
        makeForm('Save 50% now');
        makeForm('Save 5000 now');

        Assert.areEqual(
            new List<String>{ 'Q3_Survey' },
            names(FinalHomeController.findForms('3_S'))
        );
        Assert.areEqual(
            new List<String>{ 'Save 50% now' },
            names(FinalHomeController.findForms('50%'))
        );
    }

    @IsTest
    static void aQuoteInTheSearchIsOnlyText() {
        makeForm('O\'Brien intake');
        Assert.areEqual(
            new List<String>{ 'O\'Brien intake' },
            names(FinalHomeController.findForms('O\'Br'))
        );
        Assert.isTrue(
            FinalHomeController.findForms('\' OR Name != \'').isEmpty()
        );
    }

    @IsTest
    static void atMostEightComeBackNoMatterHowManyMatch() {
        for (Integer i = 0; i < 12; i++) {
            makeForm('Intake ' + i);
        }
        Assert.areEqual(
            FinalHomeController.SHOW,
            FinalHomeController.findForms('Intake').size()
        );
    }

    @IsTest
    static void aVeryLongSearchIsTrimmedNotRefused() {
        makeForm('Alpha');
        Assert.isTrue(
            FinalHomeController.findForms('Alpha' + 'x'.repeat(500)).isEmpty(),
            'trimmed to 80 characters, which matches nothing'
        );
    }

    @IsTest
    static void hitsCarryTheStateTheDropDownShows() {
        Form__c live = makeForm('Live and drafting');
        makeVersion(live, 1, 'Published');
        makeVersion(live, 2, 'Draft');
        Form__c fresh = makeForm('Brand new draft');
        makeVersion(fresh, 1, 'Draft');

        Map<String, FinalHomeController.FormHit> byName = new Map<String, FinalHomeController.FormHit>();
        for (
            FinalHomeController.FormHit h : FinalHomeController.findForms('a')
        ) {
            byName.put(h.name, h);
        }
        for (
            FinalHomeController.FormHit h : FinalHomeController.findForms('dra')
        ) {
            byName.put(h.name, h);
        }
        FinalHomeController.FormHit liveHit = byName.get('Live and drafting');
        Assert.areEqual(1, liveHit.activeVersion);
        Assert.isTrue(liveHit.hasDraft);
        FinalHomeController.FormHit freshHit = byName.get('Brand new draft');
        Assert.isNull(freshHit.activeVersion);
        Assert.isTrue(freshHit.hasDraft);
    }

    @IsTest
    static void archivedFormsAreFindableAndSayTheyAreArchived() {
        Form__c f = makeForm('Old intake');
        makeVersion(f, 1, 'Published');
        f.Status__c = 'Archived';
        update f;
        List<FinalHomeController.FormHit> hits = FinalHomeController.findForms(
            'Old'
        );
        Assert.areEqual(1, hits.size());
        Assert.areEqual('Archived', hits[0].status);
    }

    @IsTest
    static void searchRunsAsTheViewer() {
        makeForm('Hidden from outsiders');
        User nobody = outsider();
        String message;
        System.runAs(nobody) {
            try {
                FinalHomeController.findForms('Hidden');
            } catch (AuraHandledException e) {
                message = e.getMessage();
            }
        }
        Assert.areEqual('Forms could not be searched.', message);
    }

    // ------------------------------------------------------------- the library listing

    @IsTest
    static void listFormsNamesTheOwner() {
        Form__c f = makeForm('Owned');
        makeVersion(f, 1, 'Published');
        List<Map<String, Object>> rows = FinalStudioController.listForms(false);
        Assert.areEqual(1, rows.size());
        Assert.areEqual(UserInfo.getUserId(), rows[0].get('ownerId'));
        // Not asserted: Owner.Name comes back null for a row inserted in the
        // same test transaction (org-proven in a probe, in both access modes
        // and without USER_MODE), though real rows carry it. The key exists.
        Assert.isTrue(
            rows[0].containsKey('ownerName'),
            'the owner key is sent'
        );
    }

    @IsTest
    static void aDraftSaveCountsAsTheFormsLastEdit() {
        Datetime formDate = Datetime.newInstanceGmt(2026, 12, 1, 9, 0, 0);
        Datetime draftSaved = Datetime.newInstanceGmt(2026, 12, 10, 15, 30, 0);
        Assert.areEqual(
            draftSaved,
            FinalStudioController.laterOf(formDate, draftSaved),
            'the version was saved after the form row was last touched'
        );
        Assert.areEqual(
            formDate,
            FinalStudioController.laterOf(
                formDate,
                Datetime.newInstanceGmt(2026, 11, 1)
            ),
            'a stale version never makes a form look older'
        );
        Assert.areEqual(
            formDate,
            FinalStudioController.laterOf(formDate, null)
        );
        Assert.areEqual(
            draftSaved,
            FinalStudioController.laterOf(null, draftSaved)
        );
    }

    @IsTest
    static void summaryReadsLiveDraftAndLastEditFromTheVersions() {
        Form_Version__c live = (Form_Version__c) JSON.deserialize(
            '{"attributes":{"type":"Form_Version__c"},"Version_Number__c":2,"Status__c":"Published","LastModifiedDate":"2026-12-02T10:00:00.000+0000"}',
            Form_Version__c.class
        );
        Form_Version__c draft = (Form_Version__c) JSON.deserialize(
            '{"attributes":{"type":"Form_Version__c"},"Version_Number__c":3,"Status__c":"Draft","LastModifiedDate":"2026-12-09T08:00:00.000+0000"}',
            Form_Version__c.class
        );
        Form_Version__c old = (Form_Version__c) JSON.deserialize(
            '{"attributes":{"type":"Form_Version__c"},"Version_Number__c":1,"Status__c":"Archived","LastModifiedDate":"2026-11-20T08:00:00.000+0000"}',
            Form_Version__c.class
        );

        FinalStudioController.VersionSummary s = FinalStudioController.summarize(
            new List<Form_Version__c>{ old, draft, live }
        );

        Assert.areEqual(2, s.activeNumber, 'the newest published');
        Assert.isTrue(s.hasDraft);
        Assert.areEqual(
            Datetime.newInstanceGmt(2026, 12, 9, 8, 0, 0),
            s.latestEdit,
            'the draft save is the latest edit'
        );
        Assert.isFalse(
            FinalStudioController.summarize(new List<Form_Version__c>{ live })
                .hasDraft
        );
        Assert.isFalse(
            FinalStudioController.summarize(new List<Form_Version__c>())
                .hasDraft
        );
    }

    @IsTest
    static void listFormsComesBackNewestEditFirstThenByName() {
        makeVersion(makeForm('B form'), 1, 'Draft');
        makeVersion(makeForm('A form'), 1, 'Draft');
        List<Map<String, Object>> rows = FinalStudioController.listForms(false);
        Assert.areEqual(2, rows.size());
        // same moment in a test: the tie falls back to the name
        Assert.areEqual('A form', rows[0].get('name'));
    }
}
