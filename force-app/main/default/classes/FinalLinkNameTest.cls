@IsTest
private class FinalLinkNameTest {
    private static Form__c draft(String title) {
        return new Form__c(Name = title, Form_Type__c = 'Survey');
    }
    @IsTest
    static void makesSafeNames() {
        Test.startTest();
        Assert.areEqual(
            'service-feedback',
            FinalLinkName.slugify('Service feedback'),
            'Sentence case'
        );
        Assert.areEqual(
            'hi',
            FinalLinkName.slugify('  --Hi!!  '),
            'Trim punctuation'
        );
        Assert.areEqual(
            'form',
            FinalLinkName.slugify('!!!'),
            'Punctuation only'
        );
        Assert.areEqual(
            'form-2026-survey',
            FinalLinkName.slugify('2026 survey'),
            'Leading digit'
        );
        Assert.areEqual('caf', FinalLinkName.slugify('Café'), 'ASCII only');
        Assert.areEqual(
            'a'.repeat(70),
            FinalLinkName.slugify('A'.repeat(100)),
            'Suffix room'
        );
        Assert.isTrue(
            FinalLinkName.isAuto('hello-2', 'Hello'),
            'Collision suffix'
        );
        Assert.isFalse(
            FinalLinkName.isAuto('hello-custom', 'Hello'),
            'Manual suffix'
        );
        Test.stopTest();
    }
    @IsTest
    static void batchAndSubsequentChunk() {
        List<Form__c> forms = new List<Form__c>();
        for (Integer i = 0; i < 251; i++) {
            forms.add(draft('Survey'));
        }
        Test.startTest();
        insert forms;
        Test.stopTest();
        Set<String> names = new Set<String>();
        for (Form__c f : [SELECT Link_Name__c FROM Form__c])
            names.add(f.Link_Name__c);
        Assert.areEqual(
            251,
            names.size(),
            'No duplicates across trigger batches'
        );
        Assert.isTrue(names.contains('survey'), 'First name is unsuffixed');
        Assert.isTrue(names.contains('survey-200'), 'Last name of first batch');
        Assert.isTrue(
            names.contains('survey-251'),
            'Second trigger sees first batch'
        );
    }
    @IsTest
    static void reservesExplicitNamesAndRespectsAuthorEdits() {
        Form__c manual = draft('Title');
        manual.Link_Name__c = 'custom';
        Form__c automatic = draft('Custom');
        Test.startTest();
        insert new List<Form__c>{ automatic, manual };
        Form__c first = [
            SELECT Link_Name__c
            FROM Form__c
            WHERE Id = :automatic.Id
        ];
        Assert.areEqual(
            'custom-2',
            first.Link_Name__c,
            'Reserve explicit names ahead of allocation'
        );
        update new List<Form__c>{
            new Form__c(Id = automatic.Id, Name = 'Fresh name'),
            new Form__c(Id = manual.Id, Name = 'Fresh title')
        };
        Test.stopTest();
        Assert.areEqual(
            'fresh-name',
            [SELECT Link_Name__c FROM Form__c WHERE Id = :automatic.Id]
            .Link_Name__c,
            'Draft name follows title'
        );
        Assert.areEqual(
            'custom',
            [SELECT Link_Name__c FROM Form__c WHERE Id = :manual.Id]
            .Link_Name__c,
            'Preserve manual name'
        );
    }
    @IsTest
    static void manualNumericSuffixSurvivesRetitling() {
        Form__c f = draft('Survey');
        insert f;
        Test.startTest();
        FinalStudioController.saveLinkName(f.Id, 'survey-42', false);
        update new Form__c(Id = f.Id, Name = 'New title');
        Test.stopTest();
        Assert.areEqual(
            'survey-42',
            [SELECT Link_Name__c FROM Form__c WHERE Id = :f.Id].Link_Name__c,
            'A numeric suffix can be chosen manually'
        );
    }
    @IsTest
    static void stableAfterPublish() {
        Form__c form = draft('Public name');
        form.Published_Date__c = System.now();
        insert form;
        Test.startTest();
        update new Form__c(Id = form.Id, Name = 'New title');
        Test.stopTest();
        Assert.areEqual(
            'public-name',
            [SELECT Link_Name__c FROM Form__c WHERE Id = :form.Id].Link_Name__c,
            'Ever-published name remains stable'
        );
    }
    @IsTest
    static void fillsBlankOnUpdate() {
        Form__c form = draft('Missing');
        insert form;
        Test.startTest();
        update new Form__c(
            Id = form.Id,
            Name = 'Backfilled',
            Link_Name__c = null
        );
        Test.stopTest();
        Assert.areEqual(
            'backfilled',
            [SELECT Link_Name__c FROM Form__c WHERE Id = :form.Id].Link_Name__c,
            'New name assigned'
        );
    }
    @IsTest
    static void shortLinksFollowTheOrgSetting() {
        Assert.isFalse(FinalLinkName.shortLinks(), 'Off with no settings row');
        insert new Final_Settings__c(Name = 'org', Short_Links_Ready__c = true);
        Assert.isTrue(FinalLinkName.shortLinks(), 'On once the admin ticks it');
    }

    @IsTest
    static void urlContract() {
        Form__c f = draft('Feedback');
        insert f;
        Test.startTest();
        String page = 'https://customer.example/support/forms';
        String legacy = FinalLinkName.publicPath(page, new Form__c(Id = f.Id));
        Assert.areEqual(
            page + '?c__formId=' + f.Id + '&c__rt=token',
            FinalLinkName.appendToken(legacy, 'token'),
            'Unassigned forms keep ID links'
        );
        f.Link_Name__c = 'feedback';
        Assert.areEqual(
            page + '?f=feedback&c__rt=token',
            FinalLinkName.appendToken(
                FinalLinkName.publicPath(page + '/', f),
                'token'
            ),
            'Until short links are set up, the name rides in ?f='
        );
        FinalLinkName.shortLinksOverride = true;
        Assert.areEqual(
            page + '/feedback?c__rt=token',
            FinalLinkName.appendToken(
                FinalLinkName.publicPath(page + '/', f),
                'token'
            ),
            'Named path including token'
        );
        Test.stopTest();
    }
}
