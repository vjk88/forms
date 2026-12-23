/** One submission as readable text: what people see in the emails. */
@IsTest
private class FinalAnswerTextTest {
    private static Map<String, Object> parse(String jsonText) {
        return (Map<String, Object>) JSON.deserializeUntyped(jsonText);
    }

    private static Map<String, Object> specWith(
        String elements,
        String sectionExtra
    ) {
        return parse(
            '{"pages":[{"id":"p","sections":[{"id":"s","title":"T"' +
                sectionExtra +
                ',"elements":[' +
                elements +
                ']}]}]}'
        );
    }

    private static String only(String element, String answer) {
        List<FinalAnswerText.Block> blocks = FinalAnswerText.build(
            specWith(element, ''),
            null,
            parse('{"answers":{"q":' + answer + '}}'),
            null,
            null,
            true
        );
        return blocks.isEmpty()
            ? null
            : String.join(blocks[0].lines[0].answers, '|');
    }

    private static String field(String config) {
        return '{"id":"q","type":"field","label":"Q","config":{' +
            config +
            '}}';
    }

    @IsTest
    static void answersReadAsThePersonSawThem() {
        Assert.areEqual('Hi', only(field('"inputType":"text"'), '" Hi "'));
        Assert.areEqual(
            'Red apple',
            only(
                field(
                    '"inputType":"picklist","options":[{"value":"r","label":"Red apple"}]'
                ),
                '"r"'
            )
        );
        Assert.areEqual(
            'One, two',
            only(
                field(
                    '"inputType":"multipicklist","options":[{"value":"1","label":"One"},{"value":"two"}]'
                ),
                '"1;two"'
            )
        );
        Assert.areEqual(
            '22 Dec 2026',
            only(field('"inputType":"date"'), '"2026-12-22"')
        );
        Assert.areEqual('40%', only(field('"inputType":"percent"'), '40'));
        Assert.areEqual(
            '$5 each',
            only(
                field(
                    '"inputType":"number","valuePrefix":"$","valueSuffix":" each"'
                ),
                '5'
            )
        );
        Assert.isTrue(
            only(field('"inputType":"datetime"'), '"2026-12-22T10:00:00.000Z"')
                .contains('2026')
        );
    }

    @IsTest
    static void scalesAndGridsNameTheirPoints() {
        Assert.areEqual(
            System.Label.Final_Run_StronglyAgree + ' (5)',
            only('{"id":"q","type":"likert","label":"Q"}', '5')
        );
        Assert.areEqual(
            'Great (2)',
            only(
                '{"id":"q","type":"emojiScale","label":"Q","config":{"points":[{"value":"2","label":"Great"}]}}',
                '"2"'
            )
        );
        Assert.areEqual(
            'Speed: ' +
                System.Label.Final_Run_Disagree +
                ' (1)|r2: ' +
                System.Label.Final_Run_StronglyAgree +
                ' (4)',
            only(
                '{"id":"q","type":"matrix","label":"Q","config":{"rows":[{"value":"r1","label":"Speed"},{"value":"r2"},{"value":"r3"}]}}',
                '{"r1":"1","r2":"4"}'
            )
        );
    }

    @IsTest
    static void blankHiddenAndUnreadableThingsAreLeftOut() {
        Assert.isNull(only(field('"inputType":"text"'), '""'));
        Assert.isNull(only(field('"inputType":"text"'), 'null'));
        Assert.isNull(only('{"id":"q","type":"richText","label":"Q"}', '"x"'));
        // A record they can't open: an Id would mean nothing in an email.
        Assert.isNull(
            only(
                field('"inputType":"reference","referenceTo":"Contact"'),
                '"not an id"'
            )
        );
    }

    @IsTest
    static void repeatsAreNumberedAndFilesAreNamed() {
        List<FinalAnswerText.Block> blocks = FinalAnswerText.build(
            specWith(
                field('"inputType":"text"'),
                ',"repeat":{"entryLabel":"Guest"}'
            ),
            null,
            parse(
                '{"answers":{},"repeats":{"s":[{"q":"A"},{"q":""},{"q":"C"}]}}'
            ),
            null,
            null,
            true
        );
        Assert.areEqual(2, blocks.size(), 'An empty entry says nothing');
        Assert.areEqual('T · Guest 1', blocks[0].title);
        Assert.areEqual('T · Guest 3', blocks[1].title);

        blocks = FinalAnswerText.build(
            specWith('{"id":"q","type":"file","label":"Q"}', ''),
            null,
            parse('{}'),
            new List<Object>{
                parse('{"elementId":"q","name":"a.pdf"}'),
                parse('{"elementId":"q","name":"b.pdf"}'),
                parse('{"name":"lost.pdf"}')
            },
            null,
            true
        );
        Assert.areEqual(
            new List<String>{ 'a.pdf', 'b.pdf' },
            blocks[0].lines[0].answers
        );
    }

    @IsTest
    static void aCalculatedAnswerIsTheServersAndMayBeForTheTeamOnly() {
        String el = '{"id":"q","type":"formula","label":"Total","config":{"resultType":"number","decimals":1,"showOnForm":false}}';
        Map<String, Object> spec = specWith(el, '');
        if (
            !FinalFormulaSpec.isFormula(
                (Map<String, Object>) JSON.deserializeUntyped(el)
            )
        ) {
            el = '{"id":"q","type":"field","label":"Total","config":{"inputType":"formula","resultType":"number","decimals":1,"showOnForm":false}}';
            spec = specWith(el, '');
        }
        FinalFormulaService.Result r = new FinalFormulaService.Result();
        r.status = 'ok';
        r.value = 12.34;
        Map<String, Object> results = new Map<String, Object>{ 'q' => r };
        Map<String, Object> sent = parse('{"answers":{"q":999}}');
        Assert.areEqual(
            '12.3',
            FinalAnswerText.build(spec, null, sent, null, results, false)[0]
                .lines[0]
                .answers[0]
        );
        Assert.isTrue(
            FinalAnswerText.build(spec, null, sent, null, results, true)
                .isEmpty(),
            'Kept off the page, kept out of the copy'
        );
        r.status = 'error';
        Assert.areEqual(
            '#Error!',
            FinalAnswerText.build(spec, null, sent, null, results, false)[0]
                .lines[0]
                .answers[0]
        );
    }

    @IsTest
    static void htmlIsEscaped() {
        String html = FinalAnswerText.html(
            FinalAnswerText.build(
                specWith(field('"inputType":"textarea"'), ''),
                null,
                parse('{"answers":{"q":"<img src=x>\\nnext"}}'),
                null,
                null,
                true
            )
        );
        Assert.isTrue(html.contains('&lt;img src=x&gt;<br/>next'), html);
        Assert.areEqual('', FinalAnswerText.esc(null));
    }

    @IsTest
    static void manyLookupsAreReadOnceAndNeverRunOutOfQueries() {
        List<Contact> people = new List<Contact>();
        for (Integer i = 0; i < 60; i++) {
            people.add(new Contact(LastName = 'P' + i));
        }
        insert people;
        List<Object> entries = new List<Object>();
        for (Contact p : people) {
            entries.add(new Map<String, Object>{ 'q' => (String) p.Id });
        }
        Map<String, Object> spec = specWith(
            field('"inputType":"reference","referenceTo":"Contact"'),
            ',"repeat":{}'
        );
        Map<String, Object> sent = new Map<String, Object>{
            'answers' => new Map<String, Object>(),
            'repeats' => new Map<String, Object>{ 's' => entries }
        };
        Test.startTest();
        List<FinalAnswerText.Block> team = FinalAnswerText.build(
            spec,
            null,
            sent,
            null,
            null,
            false
        );
        Integer used = Limits.getQueries();
        FinalAnswerText.build(spec, null, sent, null, null, true);
        Assert.areEqual(60, team.size());
        Assert.areEqual('P0', team[0].lines[0].answers[0]);
        Assert.isTrue(used <= 65, 'Stops early: ' + used);
        Assert.isTrue(Limits.getQueries() <= 65, 'Shared by both emails');
        Test.stopTest();
    }
}
