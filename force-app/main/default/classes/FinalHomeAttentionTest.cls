/**
 * "Needs attention" on the Forms Home page. Two things matter equally: a
 * real problem on a LIVE form is named in plain words, and nothing is said
 * about forms that are drafts, archived or fine. A card that cries wolf
 * gets ignored.
 */
@IsTest
private class FinalHomeAttentionTest {
    private static Map<String, Object> question(
        String id,
        String label,
        String field
    ) {
        return new Map<String, Object>{
            'id' => id,
            'type' => 'field',
            'label' => label,
            'binding' => new Map<String, Object>{
                'object' => 'Contact',
                'field' => field
            },
            'config' => new Map<String, Object>{ 'inputType' => 'text' }
        };
    }

    private static String specLinking(List<String> fields) {
        List<Object> elements = new List<Object>();
        Integer n = 0;
        for (String field : fields) {
            n++;
            elements.add(question('el_' + n, 'Question ' + n, field));
        }
        return JSON.serialize(
            new Map<String, Object>{
                'specVersion' => 1,
                'form' => new Map<String, Object>{
                    'type' => 'form',
                    'targetObject' => 'Contact'
                },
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
            }
        );
    }

    private static Form__c makeForm(
        String name,
        String type,
        Boolean isPublic
    ) {
        Form__c f = new Form__c(
            Name = name,
            Form_Type__c = type,
            Is_Public__c = isPublic,
            // an org validation rule asks plain forms for an object
            Primary_Context_Object__c = 'Contact'
        );
        insert f;
        return f;
    }

    private static Form_Version__c makeVersion(
        Form__c form,
        Integer versionNumber,
        String status,
        String spec
    ) {
        Form_Version__c v = new Form_Version__c(
            Form__c = form.Id,
            Version_Number__c = versionNumber,
            Status__c = status,
            Spec_JSON__c = spec,
            Engine_Version__c = 1
        );
        insert v;
        return v;
    }

    private static Form__c liveForm(
        String name,
        String type,
        Boolean isPublic,
        String spec
    ) {
        Form__c f = makeForm(name, type, isPublic);
        makeVersion(f, 1, 'Published', spec);
        return f;
    }

    private static void publicPageIs(String page) {
        insert new Final_Settings__c(Name = 'org', Public_Form_Page__c = page);
    }

    private static FinalHomeAttention.Item only(
        FinalHomeAttention.Result result
    ) {
        Assert.areEqual(1, result.items.size(), JSON.serialize(result.items));
        return result.items[0];
    }

    // ------------------------------------------------------------- deleted fields

    @IsTest
    static void aLiveFormLinkedToADeletedFieldIsNamedWithHowMany() {
        Form__c f = liveForm(
            'Patient intake',
            'Form',
            false,
            specLinking(
                new List<String>{ 'LastName', 'Gone_One__c', 'Gone_Two__c' }
            )
        );

        FinalHomeAttention.Item item = only(FinalHomeAttention.check());

        Assert.areEqual(f.Id, item.formId);
        Assert.areEqual('Patient intake', item.formName);
        Assert.areEqual(FinalHomeAttention.KIND_FIELDS, item.kind);
        Assert.areEqual('error', item.severity, 'answers are being lost');
        Assert.areEqual(2, item.count);
        Assert.areEqual(
            '2 questions are linked to fields someone deleted. Their answers aren’t being saved.',
            item.reason
        );
        Assert.areEqual('Fix in Studio', item.actionLabel);
        Assert.areEqual(FinalHomeAttention.GO_STUDIO, item.go);
    }

    @IsTest
    static void oneDeletedFieldReadsInTheSingular() {
        liveForm(
            'Single',
            'Form',
            false,
            specLinking(new List<String>{ 'Gone_One__c' })
        );
        Assert.areEqual(
            '1 question is linked to a field someone deleted. Its answers aren’t being saved.',
            only(FinalHomeAttention.check()).reason
        );
    }

    @IsTest
    static void aFieldThePersonCannotEditIsNotCalledDeleted() {
        // CreatedDate exists but is read-only: that is "you can't edit it",
        // which is the viewer's problem, not a form that is losing answers.
        liveForm(
            'Read only link',
            'Form',
            false,
            specLinking(new List<String>{ 'CreatedDate' })
        );
        Assert.isTrue(FinalHomeAttention.check().items.isEmpty());
    }

    @IsTest
    static void draftsArchivedFormsAndHealthyFormsAreLeftAlone() {
        String broken = specLinking(new List<String>{ 'Gone_One__c' });
        // never published: the publish dialog will say it
        makeVersion(
            makeForm('Only a draft', 'Form', false),
            1,
            'Draft',
            broken
        );
        // archived
        Form__c archived = liveForm('Archived one', 'Form', false, broken);
        archived.Status__c = 'Archived';
        update archived;
        // fine
        liveForm(
            'Healthy',
            'Form',
            false,
            specLinking(new List<String>{ 'LastName', 'Email' })
        );

        Assert.isTrue(
            FinalHomeAttention.check().items.isEmpty(),
            'nothing needs anyone'
        );
    }

    @IsTest
    static void aLiveVersionIsCheckedNotTheNewerDraftAboveIt() {
        Form__c f = liveForm(
            'Live and drafting',
            'Form',
            false,
            specLinking(new List<String>{ 'LastName' })
        );
        // the draft is broken, the live version is not
        makeVersion(
            f,
            2,
            'Draft',
            specLinking(new List<String>{ 'Gone_One__c' })
        );
        Assert.isTrue(FinalHomeAttention.check().items.isEmpty());
    }

    @IsTest
    static void aSpecThatDoesNotParseIsSkippedNotFatal() {
        liveForm('Bad json', 'Form', false, '{not json');
        liveForm(
            'Real problem',
            'Form',
            false,
            specLinking(new List<String>{ 'Gone_One__c' })
        );
        Assert.areEqual(
            'Real problem',
            only(FinalHomeAttention.check()).formName
        );
    }

    @IsTest
    static void whenTheSpecLimitStopsTheCheckTheCardSaysSo() {
        FinalHomeAttention.maxSpecs = 1;
        liveForm(
            'First',
            'Form',
            false,
            specLinking(new List<String>{ 'LastName' })
        );
        liveForm(
            'Second',
            'Form',
            false,
            specLinking(new List<String>{ 'LastName' })
        );

        FinalHomeAttention.Result result = FinalHomeAttention.check();

        Assert.areEqual(1, result.notes.size(), String.join(result.notes, '|'));
        Assert.isTrue(
            result.notes[0].contains('1 most recently published'),
            result.notes[0]
        );
    }

    // ------------------------------------------------------------- failed updates

    @IsTest
    static void failedSubmissionsAreCountedPerFormAndSayTheAnswersAreSafe() {
        Form__c f = liveForm('Volunteer', 'Freeform', false, '{}');
        Form_Version__c v = [
            SELECT Id
            FROM Form_Version__c
            WHERE Form__c = :f.Id
        ];
        List<Form_Submission__c> subs = new List<Form_Submission__c>();
        for (Integer i = 0; i < 3; i++) {
            subs.add(
                new Form_Submission__c(
                    Form__c = f.Id,
                    Form_Version__c = v.Id,
                    Submitted_Date__c = Datetime.now()
                )
            );
        }
        insert subs;
        // one stays as the trigger left it; three-and-one proves only Failed counts
        for (Form_Submission__c s : subs) {
            s.Mapping_Status__c = FinalMappingRules.STATUS_FAILED;
        }
        subs[2].Mapping_Status__c = FinalMappingRules.STATUS_DONE;
        update subs;

        FinalHomeAttention.Item item = only(FinalHomeAttention.check());

        Assert.areEqual(FinalHomeAttention.KIND_MAPPING, item.kind);
        Assert.areEqual('warning', item.severity);
        Assert.areEqual(2, item.count);
        Assert.areEqual(
            '2 submissions couldn’t update their Contact. The answers themselves are safe.',
            item.reason
        );
        Assert.areEqual('Review 2', item.actionLabel);
        Assert.areEqual(FinalHomeAttention.GO_LIST, item.go);
        Assert.areEqual('Form_Submission__c', item.listObject);
        Assert.areEqual('Failed_Mapping', item.listView);
    }

    @IsTest
    static void aFailedSurveyResponseUsesTheSingularAndItsOwnList() {
        Form__c f = liveForm('Customer pulse', 'Survey', false, '{}');
        Form_Version__c v = [
            SELECT Id
            FROM Form_Version__c
            WHERE Form__c = :f.Id
        ];
        Form_Response__c r = new Form_Response__c(Form_Version__c = v.Id);
        insert r;
        r.Mapping_Status__c = FinalMappingRules.STATUS_FAILED;
        update r;

        FinalHomeAttention.Item item = only(FinalHomeAttention.check());

        Assert.areEqual(
            '1 response couldn’t update its Contact. The answers themselves are safe.',
            item.reason
        );
        Assert.areEqual('Form_Response__c', item.listObject);
    }

    @IsTest
    static void failuresOnADraftOnlyFormAreNotShown() {
        Form__c f = makeForm('Never published', 'Freeform', false);
        Form_Version__c v = makeVersion(f, 1, 'Draft', '{}');
        Form_Submission__c s = new Form_Submission__c(
            Form__c = f.Id,
            Form_Version__c = v.Id,
            Submitted_Date__c = Datetime.now()
        );
        insert s;
        s.Mapping_Status__c = FinalMappingRules.STATUS_FAILED;
        update s;
        Assert.isTrue(FinalHomeAttention.check().items.isEmpty());
    }

    // ------------------------------------------------------------- public, no page

    @IsTest
    static void aPublicFormWithNoPublicPageIsFlaggedUntilSettingsHasOne() {
        liveForm(
            'Event signup',
            'Form',
            true,
            specLinking(new List<String>{ 'LastName' })
        );
        liveForm(
            'Private one',
            'Form',
            false,
            specLinking(new List<String>{ 'LastName' })
        );

        FinalHomeAttention.Item item = only(FinalHomeAttention.check());
        Assert.areEqual('Event signup', item.formName);
        Assert.areEqual(FinalHomeAttention.KIND_PUBLIC, item.kind);
        Assert.areEqual(
            'It’s set to public, but there’s no public form page yet, so its link won’t open.',
            item.reason
        );
        Assert.areEqual('Set up link', item.actionLabel);
        Assert.areEqual(FinalHomeAttention.GO_SETTINGS, item.go);

        publicPageIs('https://example.my.site.com/forms');
        Assert.isTrue(
            FinalHomeAttention.check().items.isEmpty(),
            'a public page is set: nothing to say'
        );
    }

    @IsTest
    static void manyPublicFormsAreOneProblemNotOneRowEach() {
        // One missing setting is one thing to fix: not a row (and a count) per form.
        for (Integer i = 1; i <= 5; i++) {
            liveForm(
                'Public ' + i,
                'Form',
                true,
                specLinking(new List<String>{ 'LastName' })
            );
        }
        FinalHomeAttention.Item item = only(FinalHomeAttention.check());
        Assert.areEqual(FinalHomeAttention.KIND_PUBLIC, item.kind);
        Assert.areEqual(5, item.count);
        Assert.areEqual('Public 1 and 4 other public forms', item.formName);
        Assert.areEqual(
            'They’re set to public, but there’s no public form page yet, so their links won’t open.',
            item.reason
        );
    }

    @IsTest
    static void twoPublicFormsReadAsOneOther() {
        liveForm(
            'Alpha',
            'Form',
            true,
            specLinking(new List<String>{ 'LastName' })
        );
        liveForm(
            'Beta',
            'Form',
            true,
            specLinking(new List<String>{ 'LastName' })
        );
        Assert.areEqual(
            'Alpha and 1 other public form',
            only(FinalHomeAttention.check()).formName
        );
    }

    // ------------------------------------------------------------- the whole card

    @IsTest
    static void nothingToReportIsAnEmptyCardWithNoNotes() {
        liveForm(
            'All good',
            'Form',
            false,
            specLinking(new List<String>{ 'LastName' })
        );
        FinalHomeAttention.Result result = FinalHomeAttention.check();
        Assert.isTrue(result.items.isEmpty());
        Assert.isTrue(result.notes.isEmpty());
    }

    @IsTest
    static void noLiveFormsAtAllIsAlsoEmpty() {
        Assert.isTrue(FinalHomeAttention.check().items.isEmpty());
    }

    @IsTest
    static void worstComesFirstThenBiggerThenByName() {
        liveForm(
            'Z public',
            'Form',
            true,
            specLinking(new List<String>{ 'LastName' })
        );
        Form__c freeform = liveForm('M freeform', 'Freeform', false, '{}');
        Form_Version__c v = [
            SELECT Id
            FROM Form_Version__c
            WHERE Form__c = :freeform.Id
        ];
        Form_Submission__c s = new Form_Submission__c(
            Form__c = freeform.Id,
            Form_Version__c = v.Id,
            Submitted_Date__c = Datetime.now()
        );
        insert s;
        s.Mapping_Status__c = FinalMappingRules.STATUS_FAILED;
        update s;
        liveForm(
            'A broken',
            'Form',
            false,
            specLinking(new List<String>{ 'Gone_One__c' })
        );

        List<FinalHomeAttention.Item> items = FinalHomeAttention.check().items;

        Assert.areEqual(3, items.size());
        Assert.areEqual(FinalHomeAttention.KIND_FIELDS, items[0].kind);
        Assert.areEqual(FinalHomeAttention.KIND_MAPPING, items[1].kind);
        Assert.areEqual(FinalHomeAttention.KIND_PUBLIC, items[2].kind);
    }

    @IsTest
    static void aPersonWhoCannotSeeFormsGetsARefusalNotAnEmptyCard() {
        User nobody = FinalHomeControllerTest.outsider();
        String message;
        System.runAs(nobody) {
            try {
                FinalHomeController.needsAttention();
            } catch (AuraHandledException e) {
                message = e.getMessage();
            }
        }
        Assert.areEqual('Needs attention could not be loaded.', message);
    }
}
