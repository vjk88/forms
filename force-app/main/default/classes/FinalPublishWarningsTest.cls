/**
 * Publish warnings (FREEFORM_SPEC §6.3).
 *
 * Two things are being tested in equal measure: that a real consequence is
 * named, and that nothing is said when there is nothing to say. A warning
 * that fires on every publish is noise, and noise gets clicked through.
 */
@IsTest
private class FinalPublishWarningsTest {
    private static Form__c form;

    private static Map<String, Object> specOf(List<Object> elements) {
        return new Map<String, Object>{
            'specVersion' => 1,
            'form' => new Map<String, Object>{ 'type' => 'freeform' },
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

    private static Map<String, Object> q(
        String elId,
        String label,
        String inputType
    ) {
        return new Map<String, Object>{
            'id' => elId,
            'type' => 'field',
            'label' => label,
            'config' => new Map<String, Object>{ 'inputType' => inputType }
        };
    }

    /** A live form with one stored answer for `answeredKey`. */
    private static Id publishLive(
        List<Object> elements,
        String answeredKey,
        Boolean isPublic
    ) {
        form = new Form__c(
            Name = 'Warnings test',
            Form_Type__c = 'Freeform',
            Is_Public__c = isPublic
        );
        insert form;
        Form_Version__c live = new Form_Version__c(
            Form__c = form.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Spec_JSON__c = JSON.serialize(specOf(elements)),
            Engine_Version__c = 1
        );
        insert live;
        if (answeredKey != null) {
            Form_Submission__c sub = new Form_Submission__c(
                Form__c = form.Id,
                Form_Version__c = live.Id,
                Submitted_Date__c = Datetime.now()
            );
            insert sub;
            insert new Form_Submission_Answer__c(
                Form_Submission__c = sub.Id,
                Element_Key__c = answeredKey,
                Answer_Type__c = 'Text',
                Text_Value__c = 'an answer'
            );
        }
        return form.Id;
    }

    @IsTest
    static void warnsWhenAQuestionWithAnswersChangesType() {
        Id formId = publishLive(
            new List<Object>{ q('el_1', 'How many', 'text') },
            'el_1',
            false
        );
        List<String> found = FinalPublishWarnings.forPublish(
                formId,
                JSON.serialize(
                    specOf(new List<Object>{ q('el_1', 'How many', 'number') })
                )
            )
            .warnings;
        Assert.areEqual(1, found.size(), 'one warning');
        Assert.isTrue(found[0].contains('How many'), 'names the question');
        Assert.isTrue(found[0].contains('text'), 'says what it was');
        Assert.isTrue(found[0].contains('number'), 'and what it becomes');
    }

    @IsTest
    static void saysNothingWhenTheTypeChangesButNothingWasCollected() {
        Id formId = publishLive(
            new List<Object>{ q('el_1', 'How many', 'text') },
            null,
            false
        );
        List<String> found = FinalPublishWarnings.forPublish(
                formId,
                JSON.serialize(
                    specOf(new List<Object>{ q('el_1', 'How many', 'number') })
                )
            )
            .warnings;
        Assert.areEqual(
            0,
            found.size(),
            'no answers means no consequence to warn about'
        );
    }

    @IsTest
    static void warnsWhenRemovingAQuestionThatHasAnswers() {
        Id formId = publishLive(
            new List<Object>{
                q('el_1', 'Keep me', 'text'),
                q('el_2', 'Delete me', 'text')
            },
            'el_2',
            false
        );
        List<String> found = FinalPublishWarnings.forPublish(
                formId,
                JSON.serialize(
                    specOf(new List<Object>{ q('el_1', 'Keep me', 'text') })
                )
            )
            .warnings;
        Assert.areEqual(1, found.size(), 'one warning');
        Assert.isTrue(found[0].contains('Delete me'), 'names the question');
        Assert.isTrue(
            found[0].contains('different question'),
            'explains that re-adding it does not reunite the answers'
        );
    }

    @IsTest
    static void saysNothingWhenRemovingAnUnansweredQuestion() {
        Id formId = publishLive(
            new List<Object>{
                q('el_1', 'Keep me', 'text'),
                q('el_2', 'Never answered', 'text')
            },
            'el_1',
            false
        );
        List<String> found = FinalPublishWarnings.forPublish(
                formId,
                JSON.serialize(
                    specOf(new List<Object>{ q('el_1', 'Keep me', 'text') })
                )
            )
            .warnings;
        Assert.areEqual(0, found.size(), 'nothing was lost');
    }

    /** Publish warnings for a public form that has one file question. */
    private static List<String> publicFileFormWarnings() {
        Id formId = publishLive(
            new List<Object>{ q('el_1', 'Anything', 'text') },
            null,
            true
        );
        return FinalPublishWarnings.forPublish(
                formId,
                JSON.serialize(
                    specOf(
                        new List<Object>{
                            q('el_1', 'Anything', 'text'),
                            new Map<String, Object>{
                                'id' => 'el_cv',
                                'type' => 'file',
                                'label' => 'Attach your CV'
                            }
                        }
                    )
                )
            )
            .warnings;
    }

    private static void uploadsSwitchedOn() {
        insert new Final_Settings__c(Name = 'org', Uploads_Enabled__c = true);
    }

    @IsTest
    static void saysNothingAboutFileQuestionsWhenGuestUploadsAreSetUp() {
        uploadsSwitchedOn();
        FinalPublishWarnings.guestAdmittedForTest = true;
        Assert.areEqual(
            0,
            publicFileFormWarnings().size(),
            'guests can upload (#53), so there is nothing to say (#75)'
        );
    }

    @IsTest
    static void warnsAboutFileQuestionsWhenUploadsAreSwitchedOff() {
        FinalPublishWarnings.guestAdmittedForTest = true;
        List<String> found = publicFileFormWarnings();
        Assert.areEqual(1, found.size(), 'one warning');
        Assert.isTrue(found[0].contains('Attach your CV'), 'names it');
        Assert.isTrue(
            found[0].contains('not signed in'),
            'says who it fails for'
        );
        Assert.isTrue(
            found[0].contains('Enable native form uploads'),
            'names the switch to turn on'
        );
    }

    @IsTest
    static void warnsAboutFileQuestionsWhenNoGuestIsAdmitted() {
        uploadsSwitchedOn();
        FinalPublishWarnings.guestAdmittedForTest = false;
        List<String> found = publicFileFormWarnings();
        Assert.areEqual(1, found.size(), 'one warning');
        Assert.isTrue(found[0].contains('Attach your CV'), 'names it');
        Assert.isTrue(
            found[0].contains('Final Upload Policy'),
            'names where the guest is enrolled'
        );
    }

    private static Map<String, Object> pictureQuestion(
        String elId,
        List<Object> options
    ) {
        return new Map<String, Object>{
            'id' => elId,
            'type' => 'imageChoice',
            'label' => 'Pick a place',
            'config' => new Map<String, Object>{ 'options' => options }
        };
    }

    private static Map<String, Object> picture(
        String value,
        String label,
        String alt
    ) {
        return new Map<String, Object>{
            'value' => value,
            'label' => label,
            'alt' => alt,
            'url' => '/sfc/servlet.shepherd/version/download/068000000000001'
        };
    }

    @IsTest
    static void warnsOnceAboutNamelessPictures() {
        Id formId = publishLive(new List<Object>(), null, false);
        FinalPublishWarnings.PublishCheck check = FinalPublishWarnings.forPublish(
            formId,
            JSON.serialize(
                specOf(
                    new List<Object>{
                        pictureQuestion(
                            'el_pic',
                            new List<Object>{
                                picture('a', '', null),
                                picture('b', '  ', ''),
                                picture('c', 'Coast', null)
                            }
                        )
                    }
                )
            )
        );
        Assert.areEqual(1, check.warnings.size(), 'one per question');
        Assert.isTrue(
            check.warnings[0].contains('Pick a place'),
            'names the question'
        );
        Assert.isTrue(check.blockers.isEmpty(), 'a warning, not a blocker');
        Boolean pointed = false;
        for (FinalPublishWarnings.Item i : check.items) {
            pointed = pointed || i.elementId == 'el_pic';
        }
        Assert.isTrue(pointed, 'takes the author to the question');
    }

    @IsTest
    static void saysNothingWhenEveryPictureIsNamedOrDescribed() {
        Id formId = publishLive(new List<Object>(), null, false);
        List<String> found = FinalPublishWarnings.forPublish(
                formId,
                JSON.serialize(
                    specOf(
                        new List<Object>{
                            pictureQuestion(
                                'el_pic',
                                new List<Object>{
                                    picture('a', 'Coast', null),
                                    picture('b', '', 'Sandy beach'),
                                    // no picture yet: the option shows
                                    // "Untitled" text, nothing to describe
                                    new Map<String, Object>{ 'value' => 'c' }
                                }
                            )
                        }
                    )
                )
            )
            .warnings;
        Assert.areEqual(0, found.size(), 'nothing to say: ' + found);
    }

    @IsTest
    static void saysNothingAboutFileQuestionsOnAPrivateForm() {
        Id formId = publishLive(
            new List<Object>{ q('el_1', 'Anything', 'text') },
            null,
            false
        );
        List<String> found = FinalPublishWarnings.forPublish(
                formId,
                JSON.serialize(
                    specOf(
                        new List<Object>{
                            q('el_1', 'Anything', 'text'),
                            new Map<String, Object>{
                                'id' => 'el_cv',
                                'type' => 'file',
                                'label' => 'Attach your CV'
                            }
                        }
                    )
                )
            )
            .warnings;
        Assert.areEqual(
            0,
            found.size(),
            'signed-in respondents can upload, so there is nothing to say'
        );
    }

    @IsTest
    static void saysNothingOnAFirstPublish() {
        form = new Form__c(
            Name = 'Brand new',
            Form_Type__c = 'Freeform',
            Status__c = 'Draft'
        );
        insert form;
        insert new Form_Version__c(
            Form__c = form.Id,
            Version_Number__c = 1,
            Status__c = 'Draft',
            Engine_Version__c = 1,
            Spec_JSON__c = JSON.serialize(
                specOf(
                    new List<Object>{ q('el_1', 'Original label', 'number') }
                )
            )
        );

        Test.startTest();
        List<String> found = FinalPublishWarnings.forPublish(
                form.Id,
                JSON.serialize(
                    new List<Object>{ q('el_1', 'Anything', 'text') }
                )
            )
            .warnings;
        Test.stopTest();

        Assert.areEqual(0, found.size(), 'nothing is live to compare against');
    }

    @IsTest
    static void survivesRubbishInputInsteadOfBlockingPublish() {
        Id formId = publishLive(
            new List<Object>{ q('el_1', 'Anything', 'text') },
            'el_1',
            false
        );
        Assert.areEqual(
            0,
            FinalPublishWarnings.forPublish(formId, 'not json').warnings.size(),
            'publish itself refuses bad specs, and says why'
        );
        Assert.areEqual(
            0,
            FinalPublishWarnings.forPublish(null, '{}').warnings.size(),
            'no form, no warnings'
        );
    }

    @IsTest
    static void mappingBlockersComeBackSeparately() {
        Form__c form = new Form__c(
            Name = 'Dialog test',
            Form_Type__c = 'Freeform'
        );
        insert form;
        FinalPublishWarnings.PublishCheck check = FinalPublishWarnings.forPublish(
            form.Id,
            JSON.serialize(
                FinalMappingTestData.spec(
                    FinalMappingTestData.standardQuestions(),
                    new List<Object>{
                        FinalMappingTestData.findOrCreateContact('act_a', null)
                    }
                )
            )
        );
        Assert.areEqual(
            1,
            check.blockers.size(),
            String.join(check.blockers, ' | ')
        );
        Assert.isTrue(check.blockers[0].contains('Choose what happens to it'));
    }

    @IsTest
    static void eachFindingSaysWhereItIsFixed() {
        Form__c form = new Form__c(Name = 'Placed', Form_Type__c = 'Freeform');
        insert form;
        FinalPublishWarnings.PublishCheck check = FinalPublishWarnings.forPublish(
            form.Id,
            JSON.serialize(
                FinalMappingTestData.spec(
                    FinalMappingTestData.standardQuestions(),
                    new List<Object>{
                        FinalMappingTestData.findOrCreateContact('act_a', null)
                    }
                )
            )
        );
        Assert.areEqual(1, check.items.size(), JSON.serialize(check.items));
        FinalPublishWarnings.Item i = check.items[0];
        Assert.areEqual('blocker', i.severity);
        Assert.areEqual('data', i.area);
        Assert.areEqual('act_a', i.actionId);
        Assert.areEqual('Step 1 · Contact', i.step);
        Assert.areEqual('If one is found', i.section);
        // the sentence alone: the dialog shows the step above it
        Assert.isTrue(i.text.startsWith('Choose what happens to it'), i.text);
    }

    @IsTest
    static void aLookupThatSearchesNothingIsABlockerOnTheBuildTab() {
        Form__c form = new Form__c(
            Name = 'Lookup warn',
            Form_Type__c = 'Freeform'
        );
        insert form;
        Map<String, Object> spec = FinalMappingTestData.spec(
            new List<Object>{
                new Map<String, Object>{
                    'id' => 'el_pick',
                    'type' => 'field',
                    'label' => 'Your company',
                    'config' => new Map<String, Object>{
                        'inputType' => 'reference'
                    }
                },
                // a bound lookup takes its object from the field: fine
                new Map<String, Object>{
                    'id' => 'el_bound',
                    'type' => 'field',
                    'label' => 'Account',
                    'binding' => new Map<String, Object>{
                        'object' => 'Contact',
                        'field' => 'AccountId'
                    },
                    'config' => new Map<String, Object>{
                        'inputType' => 'reference'
                    }
                }
            },
            null
        );
        FinalPublishWarnings.PublishCheck check = FinalPublishWarnings.forPublish(
            form.Id,
            JSON.serialize(spec)
        );
        Assert.areEqual(
            1,
            check.blockers.size(),
            String.join(check.blockers, ' | ')
        );
        FinalPublishWarnings.Item i = check.items[0];
        Assert.areEqual('blocker', i.severity);
        Assert.areEqual('build', i.area);
        Assert.areEqual('el_pick', i.elementId);
        Assert.areEqual('Choose which object “Your company” searches.', i.text);
    }

    // ---- choice options: a label and a unique value each (2026-09-27) ----

    private static Map<String, Object> choiceSpec(List<Object> options) {
        return new Map<String, Object>{
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'elements' => new List<Object>{
                                new Map<String, Object>{
                                    'id' => 'el_tier',
                                    'type' => 'field',
                                    'label' => 'Tier',
                                    'config' => new Map<String, Object>{
                                        'inputType' => 'picklist',
                                        'renderAs' => 'Radio_Buttons',
                                        'options' => options
                                    }
                                }
                            }
                        }
                    }
                }
            }
        };
    }

    private static Map<String, Object> opt(String label, String value) {
        return new Map<String, Object>{ 'label' => label, 'value' => value };
    }

    @IsTest
    static void everyOptionNeedsALabelAndAValue() {
        List<FinalPublishWarnings.ChoiceProblem> found = FinalPublishWarnings.choiceOptionProblems(
            choiceSpec(
                new List<Object>{ opt('Gold', 'Gold'), opt('Silver', '') }
            )
        );
        Assert.areEqual(1, found.size());
        Assert.areEqual('el_tier', found[0].elementId);
        Assert.areEqual(
            'Give every option in “Tier” a label and a value.',
            found[0].text
        );
    }

    @IsTest
    static void noTwoOptionsShareAValueExactly() {
        List<FinalPublishWarnings.ChoiceProblem> found = FinalPublishWarnings.choiceOptionProblems(
            choiceSpec(
                new List<Object>{ opt('Gold', 'Gold'), opt('Platinum', 'Gold') }
            )
        );
        Assert.areEqual(1, found.size());
        Assert.isTrue(
            found[0].text.contains('have the value “Gold”'),
            found[0].text
        );
        // exact match: a different case is a different value
        Assert.isTrue(
            FinalPublishWarnings.choiceOptionProblems(
                    choiceSpec(
                        new List<Object>{
                            opt('Gold', 'Gold'),
                            opt('gold', 'gold')
                        }
                    )
                )
                .isEmpty()
        );
    }

    @IsTest
    static void otherIsKeptAndSeveralPicksCannotHoldASemicolon() {
        Assert.isTrue(
            FinalPublishWarnings.choiceOptionProblems(
                    choiceSpec(new List<Object>{ opt('Other', '__other__') })
                )[0]
                .text.contains('kept for “Other”')
        );
        Map<String, Object> spec = choiceSpec(
            new List<Object>{ opt('Yes; definitely', 'Yes; definitely') }
        );
        // a single choice stores one value: a ';' is fine there
        Assert.isTrue(
            FinalPublishWarnings.choiceOptionProblems(spec).isEmpty()
        );
        Map<String, Object> el = (Map<String, Object>) ((List<Object>) ((Map<String, Object>) ((List<Object>) ((Map<String, Object>) ((List<Object>) spec.get(
                    'pages'
                ))[0])
                .get('sections'))[0])
            .get('elements'))[0];
        ((Map<String, Object>) el.get('config'))
            .put('renderAs', 'Checkbox_Group');
        Assert.isTrue(
            FinalPublishWarnings.choiceOptionProblems(spec)[0]
                .text.contains('can’t contain “;”')
        );
    }

    // ----- consent checkbox label (accessibility R3) -----

    private static Map<String, Object> consentSpec(
        Object label,
        Boolean nested
    ) {
        Map<String, Object> consent = new Map<String, Object>{
            'id' => 'el_terms',
            'type' => 'consent',
            'label' => label,
            'config' => new Map<String, Object>{ 'html' => '<p>Terms</p>' }
        };
        Map<String, Object> holder = nested
            ? new Map<String, Object>{
                  'id' => 'el_group',
                  'type' => 'group',
                  'elements' => new List<Object>{ consent }
              }
            : consent;
        return new Map<String, Object>{
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'elements' => new List<Object>{ holder }
                        }
                    }
                }
            }
        };
    }

    @IsTest
    static void aConsentCheckboxNeedsALabel() {
        for (Object blank : new List<Object>{ null, '', '   ' }) {
            for (Boolean nested : new List<Boolean>{ false, true }) {
                List<FinalPublishWarnings.ChoiceProblem> found = FinalPublishWarnings.consentLabelProblems(
                    consentSpec(blank, nested)
                );
                Assert.areEqual(1, found.size(), 'label "' + blank + '"');
                Assert.areEqual('el_terms', found[0].elementId);
                Assert.areEqual(
                    'Enter a checkbox label for this consent question.',
                    found[0].text
                );
            }
        }
        Assert.isTrue(
            FinalPublishWarnings.consentLabelProblems(
                    consentSpec('I agree', false)
                )
                .isEmpty()
        );
        Assert.isTrue(
            FinalPublishWarnings.consentLabelProblems(null).isEmpty()
        );
    }

    @IsTest
    static void thePublishDialogLinksToTheBlankConsent() {
        Form__c form = new Form__c(
            Name = 'Consent label',
            Form_Type__c = 'Freeform'
        );
        insert form;
        FinalPublishWarnings.PublishCheck check = FinalPublishWarnings.forPublish(
            form.Id,
            JSON.serialize(consentSpec('', false))
        );
        FinalPublishWarnings.Item found;
        for (FinalPublishWarnings.Item i : check.items) {
            if (i.elementId == 'el_terms') {
                found = i;
            }
        }
        Assert.isNotNull(found, 'the dialog lists it');
        Assert.areEqual('blocker', found.severity);
        Assert.areEqual('build', found.area);
        Assert.isTrue(check.blockers.contains(found.text));
    }

    // ----- field links re-checked at publish (review 2026-12-01, 7-6) -----

    private static Map<String, Object> linked(
        String elId,
        String label,
        String key,
        String objectApi,
        String fieldApi,
        String mode
    ) {
        Map<String, Object> link = new Map<String, Object>{
            'object' => objectApi,
            'field' => fieldApi
        };
        if (mode != null) {
            link.put('mode', mode);
        }
        return new Map<String, Object>{
            'id' => elId,
            'type' => 'field',
            'label' => label,
            key => link,
            'config' => new Map<String, Object>{ 'inputType' => 'text' }
        };
    }

    private static Map<String, Object> typedSpec(
        String type,
        String target,
        List<Map<String, Object>> sections
    ) {
        return new Map<String, Object>{
            'specVersion' => 1,
            'form' => new Map<String, Object>{
                'type' => type,
                'targetObject' => target
            },
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'pg_1',
                    'sections' => sections
                }
            }
        };
    }

    private static Map<String, Object> section(List<Object> elements) {
        return new Map<String, Object>{
            'id' => 'sec_1',
            'elements' => elements
        };
    }

    @IsTest
    static void aFormQuestionLinkedToAMissingFieldIsNamedByItsLabel() {
        Map<String, Object> spec = typedSpec(
            'form',
            'Contact',
            new List<Map<String, Object>>{
                section(
                    new List<Object>{
                        linked(
                            'el_ok',
                            'Last name',
                            'binding',
                            'Contact',
                            'LastName',
                            null
                        ),
                        linked(
                            'el_gone',
                            'Shoe size',
                            'binding',
                            'Contact',
                            'Shoe_Size_Gone__c',
                            null
                        ),
                        linked(
                            'el_ro',
                            'Created',
                            'binding',
                            'Contact',
                            'CreatedDate',
                            null
                        )
                    }
                )
            }
        );
        List<FinalPublishWarnings.ChoiceProblem> found = FinalPublishWarnings.bindingProblems(
            spec
        );
        Assert.areEqual(2, found.size(), 'the gone and the read-only field');
        Assert.areEqual(
            'el_gone',
            found[0].elementId,
            'placed on the question'
        );
        Assert.areEqual(
            '“Shoe size” is linked to Contact.Shoe_Size_Gone__c, but that field no longer exists. Link it to another field or remove the link.',
            found[0].text,
            'names the question, the field and the fix'
        );
        Assert.isTrue(
            found[1].text.contains('you can’t edit that field'),
            'a field the author cannot write: ' + found[1].text
        );
    }

    @IsTest
    static void workingLinksSayNothingAndTheSpecIsLeftAsSent() {
        Map<String, Object> spec = typedSpec(
            'form',
            'Contact',
            new List<Map<String, Object>>{
                section(
                    new List<Object>{
                        linked(
                            'el_a',
                            'Last name',
                            'binding',
                            'contact',
                            'lastname',
                            null
                        ),
                        linked(
                            'el_b',
                            'Email',
                            'binding',
                            'Contact',
                            'Email',
                            null
                        )
                    }
                )
            }
        );
        String before = JSON.serialize(spec);
        Assert.areEqual(
            0,
            FinalPublishWarnings.bindingProblems(spec).size(),
            'nothing to say about working links'
        );
        Assert.areEqual(
            before,
            JSON.serialize(spec),
            'publish stores the spec exactly as sent (no canonicalizing)'
        );
    }

    @IsTest
    static void aRepeatingGroupChecksItsQuestionsAgainstTheChildObject() {
        Map<String, Object> grp = section(
            new List<Object>{
                linked(
                    'el_c1',
                    'Child name',
                    'binding',
                    'Contact',
                    'LastName',
                    null
                ),
                linked(
                    'el_c2',
                    'Old note',
                    'binding',
                    'Contact',
                    'Old_Note_Gone__c',
                    null
                ),
                linked(
                    'el_c3',
                    'Wrong object',
                    'binding',
                    'Account',
                    'Name',
                    null
                )
            }
        );
        grp.put(
            'repeat',
            new Map<String, Object>{
                'childObject' => 'Contact',
                'relationshipField' => 'AccountId'
            }
        );
        List<FinalPublishWarnings.ChoiceProblem> found = FinalPublishWarnings.bindingProblems(
            typedSpec('form', 'Account', new List<Map<String, Object>>{ grp })
        );
        Assert.areEqual(2, found.size(), 'gone field + wrong object');
        Assert.isTrue(
            found[0].text.contains('Old_Note_Gone__c'),
            found[0].text
        );
        Assert.isTrue(
            found[1]
                .text.contains('isn’t the one this repeating group saves to'),
            found[1].text
        );
    }

    @IsTest
    static void aGoneObjectIsSaidOnceNotOncePerQuestion() {
        List<FinalPublishWarnings.ChoiceProblem> found = FinalPublishWarnings.bindingProblems(
            typedSpec(
                'form',
                'Gone_Object_Xyz__c',
                new List<Map<String, Object>>{
                    section(
                        new List<Object>{
                            linked(
                                'el_1',
                                'One',
                                'binding',
                                'Gone_Object_Xyz__c',
                                'A__c',
                                null
                            ),
                            linked(
                                'el_2',
                                'Two',
                                'binding',
                                'Gone_Object_Xyz__c',
                                'B__c',
                                null
                            )
                        }
                    )
                }
            )
        );
        Assert.areEqual(1, found.size(), 'one sentence for the object');
        Assert.isTrue(
            found[0]
                .text.contains(
                    'its object Gone_Object_Xyz__c no longer exists'
                ),
            found[0].text
        );
    }

    /**
     * The survey's per-question "Map to field" retired (owner 2026-12-04):
     * a survey writes through mapping steps, which FinalMappingValidator
     * checks. A leftover `mapping` on an old question is ignored everywhere,
     * so it never raises a publish problem either.
     */
    @IsTest
    static void leftoverSurveyMappingsAreIgnored() {
        List<FinalPublishWarnings.ChoiceProblem> found = FinalPublishWarnings.bindingProblems(
            typedSpec(
                'survey',
                'Contact',
                new List<Map<String, Object>>{
                    section(
                        new List<Object>{
                            linked(
                                'el_w',
                                'Rating',
                                'mapping',
                                'Contact',
                                'Rating_Gone__c',
                                'both'
                            ),
                            linked(
                                'el_x',
                                'Created',
                                'mapping',
                                'Contact',
                                'CreatedDate',
                                'write'
                            )
                        }
                    )
                }
            )
        );
        Assert.areEqual(0, found.size(), 'surveys link no fields');
    }

    @IsTest
    static void freeformQuestionsAreLeftToTheMappingValidator() {
        Assert.areEqual(
            0,
            FinalPublishWarnings.bindingProblems(
                    typedSpec(
                        'freeform',
                        null,
                        new List<Map<String, Object>>{
                            section(
                                new List<Object>{
                                    linked(
                                        'el_f',
                                        'Any',
                                        'binding',
                                        'Contact',
                                        'Gone__c',
                                        null
                                    )
                                }
                            )
                        }
                    )
                )
                .size(),
            'Freeform links no fields to questions'
        );
    }

    @IsTest
    static void aMissingFieldIsABlockerInThePublishDialog() {
        Form__c f = new Form__c(
            Name = 'Field link dialog',
            Form_Type__c = 'Form',
            Primary_Context_Object__c = 'Contact'
        );
        insert f;
        FinalPublishWarnings.PublishCheck check = FinalPublishWarnings.forPublish(
            f.Id,
            JSON.serialize(
                typedSpec(
                    'form',
                    'Contact',
                    new List<Map<String, Object>>{
                        section(
                            new List<Object>{
                                linked(
                                    'el_gone',
                                    'Shoe size',
                                    'binding',
                                    'Contact',
                                    'Shoe_Size_Gone__c',
                                    null
                                )
                            }
                        )
                    }
                )
            )
        );
        Assert.areEqual(1, check.blockers.size(), 'blocks: ' + check.blockers);
        FinalPublishWarnings.Item item;
        for (FinalPublishWarnings.Item i : check.items) {
            if (i.elementId == 'el_gone') {
                item = i;
            }
        }
        Assert.isNotNull(item, 'placed on the question for Go there');
        Assert.areEqual('build', item.area, 'fixed on Build');
        Assert.areEqual('Shoe size', item.elementLabel, 'named by its label');
    }

    private static List<String> copyNotes(
        List<Object> elements,
        Map<String, Object> copy
    ) {
        Map<String, Object> spec = specOf(elements);
        copy.put('enabled', true);
        spec.put(
            'settings',
            new Map<String, Object>{
                'emails' => new Map<String, Object>{ 'copy' => copy }
            }
        );
        List<String> out = new List<String>();
        for (
            FinalPublishWarnings.ChoiceProblem p : FinalPublishWarnings.copyEmailNotes(
                spec
            )
        ) {
            out.add(p.text);
        }
        return out;
    }

    @IsTest
    static void copyEmailIsSilentWhenEveryoneCanUseIt() {
        List<Object> one = new List<Object>{ q('el_m', 'Email', 'email') };
        Assert.isTrue(
            copyNotes(one, new Map<String, Object>{ 'elementId' => 'el_m' })
                .isEmpty()
        );
        Assert.isTrue(
            FinalPublishWarnings.copyEmailNotes(specOf(one)).isEmpty(),
            'Copies off'
        );
    }

    @IsTest
    static void copyEmailSaysWhoCannotUseIt() {
        Assert.isTrue(
            copyNotes(
                    new List<Object>{ q('el_t', 'Name', 'text') },
                    new Map<String, Object>()
                )[0]
                .contains('Add an email question')
        );
        Assert.isTrue(
            copyNotes(
                    new List<Object>{
                        q('el_a', 'Work', 'email'),
                        q('el_b', 'Home', 'email')
                    },
                    new Map<String, Object>{ 'elementId' => 'el_deleted' }
                )[0]
                .contains('Choose an email question')
        );
        Map<String, Object> hidden = q('el_m', 'Email', 'email');
        hidden.put(
            'visibility',
            new Map<String, Object>{
                'rules' => new List<Object>{
                    new Map<String, Object>{ 'source' => 'el_t' }
                }
            }
        );
        List<String> found = copyNotes(
            new List<Object>{ hidden },
            new Map<String, Object>{
                'elementId' => 'el_m',
                'destination' => 'salesforce'
            }
        );
        Assert.areEqual(2, found.size(), String.valueOf(found));
        Assert.isTrue(found[0].contains('A rule can hide'));
        Assert.isTrue(found[1].contains('different address'));
    }
}
