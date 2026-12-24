/** After-submit outcomes (DEFERRED 79): what Publish and AI edits refuse. */
@IsTest
private class FinalOutcomesTest {
    private static Map<String, Object> outcome(String source) {
        return new Map<String, Object>{
            'id' => 'out_1',
            'name' => 'Unhappy',
            'when' => new Map<String, Object>{
                'logic' => 'all',
                'rules' => new List<Object>{
                    new Map<String, Object>{
                        'source' => source,
                        'operator' => 'lessThan',
                        'value' => '7'
                    }
                }
            }
        };
    }

    private static Map<String, Object> spec(List<Object> outcomes) {
        return new Map<String, Object>{
            'specVersion' => 1,
            'engineVersion' => 1,
            'form' => new Map<String, Object>{ 'type' => 'survey' },
            'resolved' => new Map<String, Object>{
                'tokens' => new Map<String, Object>{ '--c-accent' => '#000000' }
            },
            'settings' => new Map<String, Object>{
                'completion' => new Map<String, Object>{
                    'outcomes' => outcomes
                }
            },
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'pg_1',
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 'sec_1',
                            'elements' => new List<Object>{
                                new Map<String, Object>{
                                    'id' => 'el_nps',
                                    'type' => 'nps',
                                    'label' => 'How likely?'
                                },
                                new Map<String, Object>{
                                    'id' => 'el_rank',
                                    'type' => 'ranking',
                                    'label' => 'Order'
                                }
                            }
                        },
                        new Map<String, Object>{
                            'id' => 'sec_2',
                            'repeat' => new Map<String, Object>{ 'min' => 0 },
                            'elements' => new List<Object>{
                                new Map<String, Object>{
                                    'id' => 'el_rep',
                                    'type' => 'nps',
                                    'label' => 'Each'
                                }
                            }
                        }
                    }
                }
            }
        };
    }

    /** The problem with one outcome, or null. */
    private static String problemOf(Map<String, Object> outcome) {
        List<FinalPublishWarnings.ChoiceProblem> found = FinalOutcomes.problems(
            spec(new List<Object>{ outcome })
        );
        return found.isEmpty() ? null : found[0].text;
    }

    @IsTest
    static void finishedOutcomesAndOldFormsAreFine() {
        Assert.isNull(problemOf(outcome('el_nps')));
        Assert.areEqual(0, FinalOutcomes.problems(spec(null)).size());
        Assert.areEqual(0, FinalOutcomes.problems(null).size());
        Assert.areEqual(
            0,
            FinalOutcomes.problems(new Map<String, Object>()).size()
        );
    }

    @IsTest
    static void conditionsMustReadAQuestionOnTheForm() {
        for (
            String source : new List<String>{
                'el_gone',
                'el_rep',
                'el_rank',
                'record:Name',
                'user:Email'
            }
        ) {
            String text = problemOf(outcome(source));
            Assert.isTrue(text.contains('removed'), source + ': ' + text);
            Assert.isTrue(text.contains('outcome “Unhappy”'), text);
        }
        Map<String, Object> noRules = outcome('el_nps');
        noRules.remove('when');
        noRules.remove('name');
        Assert.areEqual(
            'Design › Advanced design › Finish, outcome “Outcome 1”: Add a condition, or this outcome is never used.',
            problemOf(noRules)
        );
    }

    /** Conditions are saved as they are typed; publishing needs whole ones. */
    @IsTest
    static void halfDoneConditionsAreRefused() {
        Map<String, Object> outcome = outcome('el_nps');
        Map<String, Object> whenBlock = (Map<String, Object>) outcome.get(
            'when'
        );
        Map<String, Object> rule = (Map<String, Object>) ((List<Object>) whenBlock.get(
            'rules'
        ))[0];
        for (Object value : new List<Object>{ '', ' ', null }) {
            rule.put('value', value);
            Assert.isTrue(problemOf(outcome).contains('Finish the condition.'));
        }
        rule.put('operator', 'isBlank');
        Assert.isNull(problemOf(outcome), 'Is blank needs no value');
        rule.put('operator', null);
        Assert.isTrue(problemOf(outcome).contains('Finish the condition.'));
        rule.put('operator', 'isBlank');

        whenBlock.put('logic', 'custom');
        for (String logic : new List<String>{ null, '1 AND', '1 AND 2' }) {
            whenBlock.put('customLogic', logic);
            Assert.isTrue(
                problemOf(outcome).contains('custom logic'),
                'logic: ' + logic
            );
        }
        whenBlock.put('customLogic', 'NOT 1');
        Assert.isNull(problemOf(outcome));

        rule.put('source', '');
        Assert.isTrue(problemOf(outcome).contains('Finish the condition.'));
        ((List<Object>) whenBlock.get('rules'))
            .add(
                0,
                new Map<String, Object>{
                    'source' => 'el_nps',
                    'operator' => 'isBlank'
                }
            );
        Assert.isTrue(
            problemOf(outcome).contains('Finish condition 2, or remove it.')
        );
    }

    @IsTest
    static void onlyAnAddressInUseIsChecked() {
        Map<String, Boolean> addresses = new Map<String, Boolean>{
            'https://example.com/review?x=1' => true,
            'HTTP://example.com' => true,
            '/thanks' => true,
            'example.com' => false,
            '//example.com' => false,
            'https://' => false,
            'javascript:alert(1)' => false,
            '' => false
        };
        for (String url : addresses.keySet()) {
            Map<String, Object> toast = outcome('el_nps');
            toast.put('mode', 'toast');
            toast.put('redirectTo', 'url');
            toast.put('redirectUrl', url);
            Assert.areEqual(addresses.get(url), problemOf(toast) == null, url);
        }
        Map<String, Object> oldCountdown = outcome('el_nps');
        oldCountdown.put('autoRedirect', true);
        oldCountdown.put('redirectTo', 'url');
        Assert.isNull(
            problemOf(oldCountdown),
            'only Toast & go leaves by itself'
        );
        Map<String, Object> button = outcome('el_nps');
        button.put('buttonGoesTo', 'url');
        Assert.isTrue(problemOf(button).contains('the button opens'));
        button.put('actionButton', false);
        Assert.isNull(problemOf(button), 'no button, nothing to check');
    }

    @IsTest
    static void publishRefusesAndTheDialogSaysWhy() {
        Form__c form = new Form__c(Name = 'Outcomes', Form_Type__c = 'Survey');
        insert form;
        String specJson = JSON.serialize(
            spec(new List<Object>{ outcome('el_gone') })
        );
        Test.startTest();
        FinalPublishWarnings.PublishCheck check = FinalPublishWarnings.forPublish(
            form.Id,
            specJson
        );
        String message;
        try {
            FinalSpecController.publishSpec(form.Id, specJson);
        } catch (AuraHandledException e) {
            message = e.getMessage();
        }
        Test.stopTest();
        Assert.isTrue(message.contains('outcome “Unhappy”'), message);
        Boolean listed = false;
        for (String blocker : check.blockers) {
            listed = listed || blocker == message;
        }
        Assert.isTrue(listed, 'the dialog shows what publish refuses');
    }

    @IsTest
    static void aiEditsSeeTheQuestionsOutcomesRead() {
        Map<String, Object> form = spec(new List<Object>{ outcome('el_nps') });
        Assert.areEqual(
            0,
            FinalAiStructureDependencies.inspect(form).problems().size()
        );
        form = spec(new List<Object>{ outcome('el_gone') });
        List<FinalAiStructureDependencies.Problem> found = FinalAiStructureDependencies.inspect(
                form
            )
            .problems();
        Assert.areEqual(1, found.size());
        Assert.isTrue(found[0].message.contains('After-submit outcome'));
    }
}
