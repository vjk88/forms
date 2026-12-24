@IsTest
private with sharing class FinalAiEditLookTest {
    private static final String PUBLISHED =
        '{"specVersion":1,"form":{"type":"survey"},' +
        '"header":{"title":"Intake","logo":{"src":"https://example.test/logo.png","alt":"Sample"}},"unknown":{"preserve":true},' +
        '"theme":{"source":"builtin","name":"slate","overrides":{"palette":{"text":"#111111"}}},' +
        '"layout":{"type":"oneAtATime","maxWidth":"medium","options":{"showProgressBar":false},"extra":true},' +
        '"pages":[{"id":"pg_main","name":"Start","sections":[{"id":"sec_main","title":"Questions","elements":[' +
        '{"id":"el_note","type":"field","label":"Note","config":{"inputType":"text"}},' +
        '{"id":"el_file","type":"file","label":"Upload","config":{"maxFiles":2}}]}]}],' +
        '"languages":{"default":"en_US","available":["en_US","es"]},"translations":{"es":{"header.title":"Solicitud"}},' +
        '"translationSources":{"es":{"header.title":"original"}},"resolved":{"tokens":{"--c-accent":"#112233"}}}';

    @IsTest
    static void themeOnlyPreservesPublishedVersionAndUnrelatedDraftValues() {
        Form_Version__c live = published();
        Test.startTest();
        FinalAiEditLook.Response response = edit(
            live.Form__c,
            '[{"op":"setTheme","key":"forestMist","overrides":{"palette":{"accent":"#807060"},"density":"compact"}}]'
        );
        Test.stopTest();

        Assert.isTrue(
            response.ok,
            response.message ?? 'Expected the theme change.'
        );
        Map<String, Object> original = FinalMappingRules.asMap(
            JSON.deserializeUntyped(PUBLISHED)
        );
        Map<String, Object> draft = read(live.Form__c);
        for (
            String key : new List<String>{
                'header',
                'pages',
                'translations',
                'translationSources',
                'layout',
                'unknown'
            }
        ) {
            Assert.areEqual(original.get(key), draft.get(key), key);
        }
        Assert.isFalse(draft.containsKey('resolved'));
        Map<String, Object> theme = propertyMap(draft, 'theme');
        Assert.areEqual('forestMist', theme.get('name'));
        Map<String, Object> overrides = propertyMap(theme, 'overrides');
        Assert.areEqual(
            '#111111',
            propertyMap(overrides, 'palette').get('text')
        );
        Assert.areEqual(
            '#807060',
            propertyMap(overrides, 'palette').get('accent')
        );
        Assert.areEqual('compact', overrides.get('density'));
        Form_Version__c saved = [
            SELECT Status__c, Spec_JSON__c, Spec_JSON_2__c, Spec_JSON_3__c
            FROM Form_Version__c
            WHERE Id = :live.Id
            WITH USER_MODE
        ];
        Assert.areEqual('Published', saved.Status__c);
        Assert.areEqual(PUBLISHED, FinalSpecStore.read(saved));
    }

    @IsTest
    static void appliesStudioLayoutAndSettingsWithoutReplacingOtherContent() {
        Form_Version__c live = published();
        Test.startTest();
        FinalAiEditLook.Response result = edit(
            live.Form__c,
            '[' +
                '{"op":"setLayout","type":"splitHero","options":{"paneFlow":"oneAtATime","side":"right"}},' +
                '{"op":"setHeader","title":"Contact information","highlight":{"text":"Please review","placement":"aboveTitle"}},' +
                '{"op":"setSubmit","label":"Send","advanceLabel":"Next answer","buttonArrangement":"split"},' +
                '{"op":"setAfterSubmit","mode":"screen","message":"Thank you","actionButton":true,"buttonGoesTo":"url","buttonUrl":"https://example.test/done"},' +
                '{"op":"setAvailability","status":"active","opensAt":"2025-01-01T00:00:00Z","closesAt":"2099-01-01T00:00:00Z","responseCap":25},' +
                '{"op":"setSpamProtection","mode":"honeypot"}]'
        );
        Test.stopTest();

        Assert.isTrue(
            result.ok,
            result.message ?? 'Expected the full settings batch to save.'
        );
        Map<String, Object> draft = read(live.Form__c);
        Map<String, Object> layout = propertyMap(draft, 'layout');
        Map<String, Object> options = propertyMap(layout, 'options');
        Assert.areEqual('splitHero', layout.get('type'));
        Assert.areEqual('wide', layout.get('maxWidth'));
        Assert.areEqual(true, layout.get('extra'));
        Assert.areEqual(false, options.get('fullBleed'));
        Assert.areEqual('oneAtATime', options.get('paneFlow'));
        Assert.areEqual('Next answer', options.get('advanceLabel'));
        Assert.isFalse(options.containsKey('showProgressBar'));
        Map<String, Object> header = propertyMap(draft, 'header');
        Assert.areEqual('Contact information', header.get('title'));
        Assert.areEqual(
            'https://example.test/logo.png',
            propertyMap(header, 'logo').get('src')
        );
        Assert.areEqual(
            'aboveTitle',
            propertyMap(header, 'highlight').get('placement')
        );
        Assert.areEqual(
            'split',
            propertyMap(draft, 'submit').get('buttonArrangement')
        );
        Map<String, Object> settings = propertyMap(draft, 'settings');
        Assert.areEqual(
            'https://example.test/done',
            propertyMap(settings, 'completion').get('buttonUrl')
        );
        Assert.areEqual(
            25,
            propertyMap(settings, 'availability').get('responseCap')
        );
        Assert.isTrue(result.warningsJson.contains('es'));
    }

    @IsTest
    static void refusesUnsupportedAndUnsafeSettingsAtomically() {
        Form_Version__c live = published();
        Test.startTest();
        FinalAiEditLook.Response unsafe = edit(
            live.Form__c,
            '[{"op":"setHeader","title":"Discard this change"},{"op":"setAfterSubmit","buttonUrl":"javascript:alert(1)"}]'
        );
        FinalAiEditLook.Response countdown = edit(
            live.Form__c,
            '[{"op":"setAfterSubmit","autoRedirect":true}]'
        );
        FinalAiEditLook.Response hidden = edit(
            live.Form__c,
            '[{"op":"setTheme","key":"slate"}]'
        );
        FinalAiEditLook.Response wrongOptions = edit(
            live.Form__c,
            '[{"op":"setLayout","type":"tabs","options":{"advanceLabel":"Wrong layout"}}]'
        );
        FinalAiEditLook.Response dates = edit(
            live.Form__c,
            '[{"op":"setAvailability","opensAt":"2080-01-01T00:00:00Z","closesAt":"2070-01-01T00:00:00Z"}]'
        );
        FinalAiEditLook.Response spam = edit(
            live.Form__c,
            '[{"op":"setSpamProtection","mode":"captcha"}]'
        );
        Test.stopTest();

        Assert.isFalse(unsafe.ok);
        Assert.areEqual(2, unsafe.failedChange);
        Assert.isFalse(countdown.ok, 'thank-you pages have no countdown');
        Assert.isFalse(hidden.ok);
        Assert.isFalse(wrongOptions.ok);
        Assert.isFalse(dates.ok);
        Assert.isFalse(spam.ok);
        Assert.areEqual(
            PUBLISHED,
            FinalStudioController.loadStudio(live.Form__c).get('specJson')
        );
    }

    private static Form_Version__c published() {
        Form__c form = new Form__c(
            Name = 'Look fixture',
            Form_Type__c = 'Survey',
            Primary_Context_Object__c = 'Contact',
            Status__c = 'Published'
        );
        insert as user form;
        Form_Version__c version = new Form_Version__c(
            Form__c = form.Id,
            Version_Number__c = 1,
            Engine_Version__c = 1,
            Status__c = 'Published'
        );
        FinalSpecStore.write(version, PUBLISHED);
        insert as user version;
        return version;
    }

    private static FinalAiEditLook.Response edit(Id id, String changes) {
        FinalAiEditLook.Request request = new FinalAiEditLook.Request();
        request.formId = id;
        request.stamp = (String) FinalStudioController.loadStudio(id)
            .get('stamp');
        request.changesJson = changes;
        return FinalAiEditLook.invoke(
            new List<FinalAiEditLook.Request>{ request }
        )[0];
    }

    private static Map<String, Object> read(Id id) {
        return FinalMappingRules.asMap(
            JSON.deserializeUntyped(
                (String) FinalStudioController.loadStudio(id).get('specJson')
            )
        );
    }

    private static Map<String, Object> propertyMap(
        Map<String, Object> node,
        String key
    ) {
        return FinalMappingRules.asMap(node.get(key));
    }
}
