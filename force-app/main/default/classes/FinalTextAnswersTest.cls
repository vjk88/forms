@IsTest
private class FinalTextAnswersTest {
    private static Map<String, Object> el(
        String id,
        String type,
        String label,
        String html
    ) {
        Map<String, Object> config = new Map<String, Object>();
        if (html != null) {
            config.put('html', html);
        }
        if (type == 'field') {
            config.put('inputType', 'text');
        }
        return new Map<String, Object>{
            'id' => id,
            'type' => type,
            'label' => label,
            'config' => config
        };
    }

    private static Map<String, Object> section(
        String id,
        List<Object> elements
    ) {
        return new Map<String, Object>{
            'id' => id,
            'title' => id,
            'columns' => 1,
            'elements' => elements
        };
    }

    private static Map<String, Object> specOf(List<Object> sections) {
        return new Map<String, Object>{
            'specVersion' => 1,
            'engineVersion' => 1,
            'form' => new Map<String, Object>{
                'id' => 'a00000000000000AAA',
                'name' => 'Texts',
                'type' => 'freeform'
            },
            'layout' => new Map<String, Object>{ 'type' => 'scroll' },
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'pg_1',
                    'name' => 'One',
                    'sections' => sections
                }
            }
        };
    }

    @IsTest
    static void readsAndRenamesPlaceholders() {
        String text = 'Hi {!el_a|there}, {!el_b} {First name} {!el_a}';
        Assert.areEqual(
            new Set<String>{ 'el_a', 'el_b' },
            FinalTextAnswers.readsOf(text)
        );
        Assert.isTrue(FinalTextAnswers.readsOf(null).isEmpty());
        Assert.areEqual(
            'Hi {!el_new|there}, {!el_b} {First name} {!el_new}',
            FinalTextAnswers.renameReads(
                text,
                new Map<String, String>{ 'el_a' => 'el_new' }
            ),
            'the backup words and unknown ids stay as they are'
        );
        Assert.isNull(
            FinalTextAnswers.renameReads(null, new Map<String, String>())
        );
    }

    @IsTest
    static void warnsAboutAnswersTextCanNotShow() {
        Map<String, Object> repeating = section(
            'sec_r',
            new List<Object>{ el('el_child', 'field', 'Child', null) }
        );
        repeating.put('repeat', new Map<String, Object>());
        Map<String, Object> spec = specOf(
            new List<Object>{
                section(
                    'sec_1',
                    new List<Object>{
                        el('el_a', 'field', 'First name', null),
                        el('el_ok', 'richText', 'Fine', '<p>{!el_a}</p>'),
                        el('el_t', 'richText', 'Summary', '{!el_gone} {!el_x}'),
                        el('el_c', 'callout', '', '<p>{!el_child|x}</p>'),
                        el('el_s', 'consent', 'Agree', '{!el_gone}')
                    }
                ),
                repeating
            }
        );

        List<FinalPublishWarnings.ChoiceProblem> found = FinalTextAnswers.problems(
            spec
        );
        Assert.areEqual(2, found.size(), 'one per text and reason');
        Assert.areEqual('el_t', found[0].elementId);
        Assert.areEqual(
            '“Summary” shows the answer to a question that’s no longer on the form. Take out the part that starts with {! or insert another answer. Until then, people see the backup words, or nothing.',
            found[0].text
        );
        Assert.areEqual('Callout', found[1].label);
        Assert.isTrue(
            found[1].text.contains('“Child”, which is in a repeating section'),
            found[1].text
        );
        Assert.isTrue(FinalTextAnswers.problems(null).isEmpty());

        Form__c form = new Form__c(
            Name = 'Texts',
            Form_Type__c = FinalFormTypes.toPicklist(FinalFormTypes.FREEFORM)
        );
        insert form;
        FinalPublishWarnings.PublishCheck check = FinalPublishWarnings.forPublish(
            form.Id,
            JSON.serialize(spec)
        );
        Assert.isTrue(check.warnings.contains(found[0].text));
        Assert.isFalse(
            check.blockers.contains(found[0].text),
            'text never stops a publish'
        );
    }

    private static Map<String, Object> endings(String id) {
        return new Map<String, Object>{
            'completion' => new Map<String, Object>{
                'title' => 'Thanks, {!' +
                id +
                '|there}',
                'message' => '<p>{!' +
                id +
                '}</p>',
                'outcomes' => new List<Object>{
                    new Map<String, Object>{
                        'id' => 'out_1',
                        'name' => 'Unhappy',
                        'title' => 'Fine',
                        'message' => '<p>{!' +
                        id +
                        '}</p>'
                    },
                    new Map<String, Object>{
                        'id' => 'out_2',
                        'mode' => 'toast',
                        'title' => '{!' +
                        id +
                        '}'
                    }
                }
            }
        };
    }

    @IsTest
    static void warnsAboutThankYouTexts() {
        Map<String, Object> spec = specOf(
            new List<Object>{ section('sec_1', new List<Object>()) }
        );
        spec.put('settings', endings('el_gone'));
        List<FinalPublishWarnings.ChoiceProblem> found = FinalTextAnswers.problems(
            spec
        );
        Assert.areEqual(3, found.size(), 'Toast & go shows neither text');
        Assert.isTrue(
            found[0]
                .text.startsWith(
                    'Design › Advanced design › Finish: the thank-you title shows'
                ),
            found[0].text
        );
        Assert.isTrue(
            found[2]
                .text.startsWith(
                    'Design › Advanced design › Finish, outcome “Unhappy”: the thank-you message shows'
                ),
            found[2].text
        );
        Assert.isNull(found[2].elementId);
        Assert.areEqual(
            2,
            FinalAiStructureDependencies.inspect(spec).problems().size(),
            'the AI sees one per ending'
        );
    }

    @IsTest
    static void aCopysThankYouReadsItsOwnQuestions() {
        Map<String, Object> spec = specOf(
            new List<Object>{
                section(
                    'sec_1',
                    new List<Object>{ el('el_a', 'field', 'Name', null) }
                )
            }
        );
        Map<String, Object> settings = endings('el_a');
        ((Map<String, Object>) settings.get('completion')).remove('outcomes');
        spec.put('settings', settings);
        Map<String, Object> copy = FinalSpecTransferService.prepareClone(
                JSON.serialize(spec),
                'freeform'
            )
            .spec;
        String asText = JSON.serialize(copy.get('settings'));
        // the whole id: a fresh one is random and can start with "a" too
        Assert.isFalse(asText.contains('el_a|'), asText);
        Assert.isFalse(asText.contains('el_a}'), asText);
        Assert.isTrue(asText.contains('|there}'), asText);
    }

    @IsTest
    static void aCopyReadsItsOwnQuestions() {
        Map<String, Object> spec = specOf(
            new List<Object>{
                section(
                    'sec_1',
                    new List<Object>{
                        el('el_a', 'field', 'First name', null),
                        el('el_t', 'richText', 'Summary', '<p>{!el_a|you}</p>')
                    }
                )
            }
        );
        spec.put(
            'translations',
            new Map<String, Object>{
                'fr' => new Map<String, Object>{
                    'el:el_t.html' => '<p>{!el_a|vous}</p>'
                }
            }
        );

        FinalSpecTransferService.PreparedSpec copy = FinalSpecTransferService.prepareClone(
            JSON.serialize(spec),
            'freeform'
        );

        Map<String, Object> page = (Map<String, Object>) ((List<Object>) copy.spec.get(
            'pages'
        ))[0];
        Map<String, Object> sec = (Map<String, Object>) ((List<Object>) page.get(
            'sections'
        ))[0];
        List<Object> elements = (List<Object>) sec.get('elements');
        String freshId = (String) ((Map<String, Object>) elements[0]).get('id');
        Map<String, Object> text = (Map<String, Object>) elements[1];
        Assert.areNotEqual('el_a', freshId);
        String html = (String) ((Map<String, Object>) text.get('config'))
            .get('html');
        Assert.areEqual('<p>{!' + freshId + '|you}</p>', html);
        Map<String, Object> fr = (Map<String, Object>) ((Map<String, Object>) copy.spec.get(
                'translations'
            ))
            .get('fr');
        Assert.areEqual(
            '<p>{!' + freshId + '|vous}</p>',
            fr.get('el:' + text.get('id') + '.html')
        );
        Assert.areEqual(
            FinalAiTranslationSpec.textFingerprint('<p>{!el_a|you}</p>'),
            FinalAiTranslationSpec.textFingerprint(html),
            'a copy’s translations still match its text'
        );
    }

    @IsTest
    static void theFingerprintMatchesTheStudio() {
        // the same pair as translateGroundwork.test.js
        Assert.areEqual(
            FinalAiTranslationSpec.textFingerprint('Hi {!|there}'),
            FinalAiTranslationSpec.textFingerprint('Hi {!el_a|there}')
        );
        Assert.areNotEqual(
            FinalAiTranslationSpec.textFingerprint('Hi {!el_a|there}'),
            FinalAiTranslationSpec.textFingerprint('Hi {!el_a|you}'),
            'new backup words are a change to translate'
        );
    }

    @IsTest
    static void theAiSeesTextThatReadsAQuestion() {
        Map<String, Object> spec = specOf(
            new List<Object>{
                section(
                    'sec_1',
                    new List<Object>{
                        el('el_t', 'richText', 'Summary', '{!el_gone|x}')
                    }
                )
            }
        );
        List<FinalAiStructureDependencies.Problem> found = FinalAiStructureDependencies.inspect(
                spec
            )
            .problems();
        Assert.areEqual(1, found.size());
        Assert.areEqual('el_gone', found[0].elementId);
    }

    @IsTest
    static void namesOnlyRecordsASignedInPersonCanRead() {
        Contact c = new Contact(FirstName = 'Sarah', LastName = 'Lee');
        insert c;
        List<String> asked = new List<String>{ c.Id, 'nonsense' };
        Assert.areEqual(
            new Map<String, String>{ c.Id => 'Sarah Lee' },
            FinalLookupController.recordNames(asked)
        );
        Assert.isTrue(FinalLookupController.recordNames(null).isEmpty());
        FinalLookupController.treatAsGuest = true;
        Assert.isTrue(
            FinalLookupController.recordNames(asked).isEmpty(),
            'a guest gets no record names'
        );
    }
}
