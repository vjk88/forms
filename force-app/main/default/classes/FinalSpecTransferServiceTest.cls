@IsTest
private class FinalSpecTransferServiceTest {
    @IsTest
    static void shouldRejectMalformedJson_WhenCloneRequested() {
        Test.startTest();
        try {
            FinalSpecTransferService.prepareClone('{bad', 'form');
            Assert.fail('Malformed JSON must be rejected.');
        } catch (FinalSpecTransferService.TransferException e) {
            Assert.isTrue(
                e.getMessage().contains('valid JSON'),
                'Error should identify malformed JSON.'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void legacyClassicDesignClonesAndExportsWithExplicitType() {
        Map<String, Object> spec = baseSpec('form', 'Contact');
        ((Map<String, Object>) spec.get('form')).remove('type');
        String legacy = JSON.serialize(spec);
        for (
            FinalSpecTransferService.PreparedSpec result : new List<FinalSpecTransferService.PreparedSpec>{
                FinalSpecTransferService.prepareClone(legacy, 'form'),
                FinalSpecTransferService.prepareExport(legacy, 'form')
            }
        ) {
            Assert.areEqual(
                'form',
                ((Map<String, Object>) result.spec.get('form')).get('type')
            );
            Assert.areEqual('Contact', result.targetObject);
        }
    }

    @IsTest
    static void shouldRejectTypeMismatch_WhenExpectedTypeIsForm() {
        Map<String, Object> spec = baseSpec('survey', null);
        Test.startTest();
        try {
            FinalSpecTransferService.prepareClone(JSON.serialize(spec), 'form');
            Assert.fail('Root/spec type mismatch must be rejected.');
        } catch (FinalSpecTransferService.TransferException e) {
            Assert.isTrue(
                e.getMessage().contains('does not match'),
                'Error should identify type mismatch.'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void shouldRejectDuplicateIds_WhenSpecIsUntrusted() {
        Map<String, Object> spec = baseSpec('form', 'Contact');
        Map<String, Object> section = firstSection(spec);
        List<Object> elements = listAt(section, 'elements');
        Map<String, Object> duplicate = new Map<String, Object>();
        duplicate.putAll((Map<String, Object>) elements[0]);
        elements.add(duplicate);

        Test.startTest();
        try {
            FinalSpecTransferService.prepareClone(JSON.serialize(spec), 'form');
            Assert.fail('Duplicate ids must be rejected.');
        } catch (FinalSpecTransferService.TransferException e) {
            Assert.isTrue(
                e.getMessage().contains('unique'),
                'Error should identify duplicate structural ids.'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void shouldRejectDanglingRule_WhenSpecIsUntrusted() {
        Map<String, Object> spec = baseSpec('form', 'Contact');
        Map<String, Object> page = (Map<String, Object>) listAt(
            spec,
            'pages'
        )[0];
        page.put('visibility', visibility('el_missing'));

        Test.startTest();
        try {
            FinalSpecTransferService.prepareClone(JSON.serialize(spec), 'form');
            Assert.fail('Dangling references must be rejected.');
        } catch (FinalSpecTransferService.TransferException e) {
            Assert.isTrue(
                e.getMessage().contains('missing element'),
                'Error should identify the dangling element id.'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void shouldRejectInjectionShapedRecordField_WhenSpecIsUntrusted() {
        Map<String, Object> spec = baseSpec('form', 'Contact');
        Map<String, Object> page = (Map<String, Object>) listAt(
            spec,
            'pages'
        )[0];
        page.put('visibility', visibility('record:Name FROM User'));

        Test.startTest();
        try {
            FinalSpecTransferService.prepareClone(JSON.serialize(spec), 'form');
            Assert.fail('Injection-shaped field names must be rejected.');
        } catch (FinalSpecTransferService.TransferException e) {
            Assert.isTrue(
                e.getMessage().contains('invalid field name'),
                'Error should identify the invalid API name.'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void shouldRejectOversizedSpec_BeforeParsing() {
        String oversized =
            '{"padding":"' +
            ''.leftPad(FinalSpecStore.MAX + 1, 'x') +
            '"}';
        Test.startTest();
        try {
            FinalSpecTransferService.prepareClone(oversized, 'form');
            Assert.fail('Oversized specifications must be rejected.');
        } catch (FinalSpecTransferService.TransferException e) {
            Assert.isTrue(
                e.getMessage().contains(FinalSpecStore.MAX.format()),
                'Error should state the storage limit.'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void shouldRejectUnavailableMappedField_WhenSpecIsUntrusted() {
        Map<String, Object> spec = baseSpec('form', 'Contact');
        Map<String, Object> element = (Map<String, Object>) listAt(
            firstSection(spec),
            'elements'
        )[0];
        ((Map<String, Object>) element.get('binding'))
            .put('field', 'No_Such_Field__c');

        Test.startTest();
        try {
            FinalSpecTransferService.prepareClone(JSON.serialize(spec), 'form');
            Assert.fail('Unknown mapped fields must be rejected.');
        } catch (FinalSpecTransferService.TransferException e) {
            Assert.isTrue(
                e.getMessage().contains('does not exist'),
                'Error should identify the unavailable mapped field.'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void shouldAcceptAccessibleRecordRule_WhenFieldExists() {
        Map<String, Object> spec = baseSpec('form', 'Contact');
        Map<String, Object> page = (Map<String, Object>) listAt(
            spec,
            'pages'
        )[0];
        page.put('visibility', visibility('record:LastName'));

        Test.startTest();
        FinalSpecTransferService.PreparedSpec prepared = FinalSpecTransferService.prepareClone(
            JSON.serialize(spec),
            'form'
        );
        Test.stopTest();

        Assert.areEqual(
            'Contact',
            prepared.targetObject,
            'Accessible record-rule field should pass describe validation.'
        );
    }

    @IsTest
    static void shouldAcceptWritableRepeatRelationship_WhenLookupTargetsParent() {
        Map<String, Object> spec = baseSpec('form', 'Account');
        Map<String, Object> section = firstSection(spec);
        section.put(
            'repeat',
            new Map<String, Object>{
                'childObject' => 'Contact',
                'relationshipField' => 'AccountId'
            }
        );
        Map<String, Object> element = (Map<String, Object>) listAt(
            section,
            'elements'
        )[0];
        element.put(
            'binding',
            new Map<String, Object>{
                'object' => 'Contact',
                'field' => 'LastName'
            }
        );

        Test.startTest();
        FinalSpecTransferService.PreparedSpec prepared = FinalSpecTransferService.prepareClone(
            JSON.serialize(spec),
            'form'
        );
        Test.stopTest();

        Assert.areEqual(
            'Account',
            prepared.targetObject,
            'Parent object should remain canonical after repeat validation.'
        );
        Map<String, Object> repeat = (Map<String, Object>) firstSection(
                prepared.spec
            )
            .get('repeat');
        Assert.areEqual(
            'AccountId',
            repeat.get('relationshipField'),
            'Writable lookup back to Account should be accepted.'
        );
    }

    // #78 (spec §6): a copied calculated answer must read the copy's fresh ids.
    @IsTest
    static void shouldRemapFormulaReads_WhenCloned() {
        Map<String, Object> spec = baseSpec('form', 'Contact');
        listAt(firstSection(spec), 'elements')
            .add(
                new Map<String, Object>{
                    'id' => 'el_calc',
                    'type' => 'formula',
                    'binding' => null,
                    'config' => new Map<String, Object>{
                        'resultType' => 'text',
                        'formula' => '{!el_source} & "!" /* {!el_source} */ & "{!el_source}"'
                    },
                    'render' => new Map<String, Object>{
                        'formula' => 'forged'
                    },
                    'compiled' => new Map<String, Object>{
                        'formula' => 'forged'
                    }
                }
            );

        Test.startTest();
        FinalSpecTransferService.PreparedSpec prepared = FinalSpecTransferService.prepareClone(
            JSON.serialize(spec),
            'form'
        );
        Test.stopTest();

        List<Object> elements = listAt(firstSection(prepared.spec), 'elements');
        String sourceId = (String) ((Map<String, Object>) elements[0])
            .get('id');
        Map<String, Object> calc = (Map<String, Object>) elements[1];
        Assert.areNotEqual(
            'el_calc',
            calc.get('id'),
            'the copy has a fresh id'
        );
        Assert.areEqual(
            '{!' + sourceId + '} & "!" /* {!el_source} */ & "{!el_source}"',
            ((Map<String, Object>) calc.get('config')).get('formula'),
            'the read follows the fresh id; comments and quoted text are left alone'
        );
        Assert.isFalse(calc.containsKey('render'), 'publish rebuilds render');
        Assert.isFalse(
            calc.containsKey('compiled'),
            'publish rebuilds compiled'
        );
    }

    // #78 C12: no calculated answers inside a repeating group.
    @IsTest
    static void shouldRejectFormula_WhenInsideRepeatingGroup() {
        Map<String, Object> spec = baseSpec('form', 'Account');
        Map<String, Object> section = firstSection(spec);
        section.put(
            'repeat',
            new Map<String, Object>{
                'childObject' => 'Contact',
                'relationshipField' => 'AccountId'
            }
        );
        section.put(
            'elements',
            new List<Object>{
                new Map<String, Object>{
                    'id' => 'el_calc',
                    'type' => 'formula',
                    'binding' => null,
                    'config' => new Map<String, Object>{
                        'resultType' => 'number',
                        'formula' => '1'
                    }
                }
            }
        );

        Test.startTest();
        try {
            FinalSpecTransferService.prepareClone(JSON.serialize(spec), 'form');
            Assert.fail('A formula inside a repeating group must be refused.');
        } catch (FinalSpecTransferService.TransferException e) {
            Assert.isTrue(
                e.getMessage().contains('repeating group'),
                'The refusal names the repeating group: ' + e.getMessage()
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void shouldRejectUnknownConnectedObject_WhenSpecIsUntrusted() {
        Map<String, Object> spec = baseSpec('form', 'No_Such_Object__c');

        Test.startTest();
        try {
            FinalSpecTransferService.prepareClone(JSON.serialize(spec), 'form');
            Assert.fail('Unknown connected objects must be rejected.');
        } catch (FinalSpecTransferService.TransferException e) {
            Assert.isTrue(
                e.getMessage().contains('does not exist'),
                'Error should identify the missing connected object.'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void shouldRejectUnsupportedRuleAction_WhenSpecIsUntrusted() {
        Map<String, Object> spec = baseSpec('form', 'Contact');
        Map<String, Object> page = (Map<String, Object>) listAt(
            spec,
            'pages'
        )[0];
        Map<String, Object> rule = visibility('el_source');
        rule.put('action', 'execute');
        page.put('visibility', rule);

        Test.startTest();
        try {
            FinalSpecTransferService.prepareClone(JSON.serialize(spec), 'form');
            Assert.fail('Unsupported rule actions must be rejected.');
        } catch (FinalSpecTransferService.TransferException e) {
            Assert.isTrue(
                e.getMessage().contains('rule action'),
                'Error should identify the unsupported rule action.'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void shouldRejectUnsupportedValidationOperator_WhenSpecIsUntrusted() {
        Map<String, Object> spec = baseSpec('form', 'Contact');
        Map<String, Object> element = (Map<String, Object>) listAt(
            firstSection(spec),
            'elements'
        )[0];
        element.put(
            'validation',
            new List<Object>{
                new Map<String, Object>{
                    'type' => 'custom',
                    'compareTo' => 'el_source',
                    'operator' => 'runCode'
                }
            }
        );

        Test.startTest();
        try {
            FinalSpecTransferService.prepareClone(JSON.serialize(spec), 'form');
            Assert.fail('Unsupported validation operators must be rejected.');
        } catch (FinalSpecTransferService.TransferException e) {
            Assert.isTrue(
                e.getMessage().contains('validation operator'),
                'Error should identify the unsupported validation operator.'
            );
        }
        Test.stopTest();
    }

    // Review 7-4: a clone gives every page, section and question a fresh id;
    // the translation keys must follow, or the copy has no translations.
    @IsTest
    static void shouldRenameTranslationKeys_WhenCloned() {
        Map<String, Object> spec = baseSpec('form', 'Contact');
        Map<String, Object> fr = new Map<String, Object>{
            'page:pg_source.name' => 'Page un',
            'sec:sec_source.title' => 'Titre',
            'el:el_source.label' => 'Nom',
            'el:el_source.opt:yes' => 'Oui',
            'submit.label' => 'Envoyer'
        };
        spec.put('translations', new Map<String, Object>{ 'fr' => fr.clone() });
        spec.put(
            'translationSources',
            new Map<String, Object>{ 'fr' => fr.clone() }
        );

        Test.startTest();
        FinalSpecTransferService.PreparedSpec prepared = FinalSpecTransferService.prepareClone(
            JSON.serialize(spec),
            'form'
        );
        Test.stopTest();

        Map<String, Object> page = (Map<String, Object>) listAt(
            prepared.spec,
            'pages'
        )[0];
        Map<String, Object> section = firstSection(prepared.spec);
        Map<String, Object> element = (Map<String, Object>) listAt(
            section,
            'elements'
        )[0];
        String pageId = (String) page.get('id');
        String secId = (String) section.get('id');
        String elId = (String) element.get('id');
        Assert.areNotEqual('el_source', elId, 'the clone has fresh ids');
        for (
            String block : new List<String>{
                'translations',
                'translationSources'
            }
        ) {
            Map<String, Object> table = (Map<String, Object>) ((Map<String, Object>) prepared.spec.get(
                    block
                ))
                .get('fr');
            Assert.areEqual(5, table.size(), block + ' keeps every key');
            Assert.areEqual(
                'Page un',
                table.get('page:' + pageId + '.name'),
                block + ': page key follows the new id'
            );
            Assert.areEqual(
                'Titre',
                table.get('sec:' + secId + '.title'),
                block + ': section key follows the new id'
            );
            Assert.areEqual(
                'Nom',
                table.get('el:' + elId + '.label'),
                block + ': question key follows the new id'
            );
            Assert.areEqual(
                'Oui',
                table.get('el:' + elId + '.opt:yes'),
                block + ': option key follows the new id'
            );
            Assert.areEqual(
                'Envoyer',
                table.get('submit.label'),
                block + ': a key with no id is untouched'
            );
            Assert.isFalse(
                table.containsKey('el:el_source.label'),
                block + ': no key is left on the old id'
            );
        }
    }

    // DEFERRED 79: an after-submit outcome's conditions follow the fresh ids.
    @IsTest
    static void shouldRemapOutcomeConditions_WhenCloned() {
        Map<String, Object> spec = baseSpec('survey', null);
        Map<String, Object> outcome = new Map<String, Object>{
            'id' => 'out_1',
            'title' => 'Sorry',
            'when' => visibility('el_source')
        };
        spec.put(
            'settings',
            new Map<String, Object>{
                'completion' => new Map<String, Object>{
                    'outcomes' => new List<Object>{ outcome }
                }
            }
        );

        Test.startTest();
        FinalSpecTransferService.PreparedSpec prepared = FinalSpecTransferService.prepareClone(
            JSON.serialize(spec),
            'survey'
        );
        // half-done conditions are part of a draft; they copy, not refuse
        outcome.put('when', visibility(''));
        FinalSpecTransferService.PreparedSpec halfDone = FinalSpecTransferService.prepareClone(
            JSON.serialize(spec),
            'survey'
        );
        outcome.put('when', visibility('el_missing'));
        String refused;
        try {
            FinalSpecTransferService.prepareClone(
                JSON.serialize(spec),
                'survey'
            );
        } catch (FinalSpecTransferService.TransferException e) {
            refused = e.getMessage();
        }
        Test.stopTest();

        Map<String, Object> copy = FinalOutcomes.listOf(prepared.spec)[0];
        Map<String, Object> row = (Map<String, Object>) listAt(
            (Map<String, Object>) copy.get('when'),
            'rules'
        )[0];
        Map<String, Object> element = (Map<String, Object>) listAt(
            firstSection(prepared.spec),
            'elements'
        )[0];
        Assert.areNotEqual('el_source', element.get('id'), 'fresh ids');
        Assert.areEqual(element.get('id'), row.get('source'));
        Assert.areEqual('Sorry', copy.get('title'));
        Assert.isTrue(refused.contains('el_missing'), refused);
        Assert.areEqual(
            1,
            listAt(
                    (Map<String, Object>) FinalOutcomes.listOf(halfDone.spec)[0]
                        .get('when'),
                    'rules'
                )
                .size()
        );
    }

    // Review 7-3: clone used to refuse anything over 131,072 characters,
    // while save and publish allow FinalSpecStore.MAX.
    @IsTest
    static void shouldCloneASpecAboveTheOldCap() {
        Map<String, Object> spec = baseSpec('form', 'Contact');
        spec.put(
            'translations',
            new Map<String, Object>{
                'fr' => new Map<String, Object>{
                    'el:el_source.help' => ''.leftPad(200000, 'x')
                }
            }
        );
        String specJson = JSON.serialize(spec);
        Assert.isTrue(specJson.length() > 131072, 'fixture is above old cap');

        Test.startTest();
        FinalSpecTransferService.PreparedSpec prepared = FinalSpecTransferService.prepareClone(
            specJson,
            'form'
        );
        String stored = FinalSpecTransferService.bindIdentityAndSerialize(
            prepared,
            UserInfo.getUserId(),
            'Big copy'
        );
        Test.stopTest();

        Assert.isTrue(
            stored.length() > 131072,
            'a large form clones within the storage cap'
        );
    }

    private static Map<String, Object> baseSpec(
        String formType,
        String targetObject
    ) {
        return new Map<String, Object>{
            'specVersion' => 1,
            'form' => new Map<String, Object>{
                'id' => 'source',
                'name' => 'Transfer test',
                'type' => formType,
                'targetObject' => targetObject,
                'saveMode' => 'create'
            },
            'layout' => new Map<String, Object>{ 'type' => 'scroll' },
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'pg_source',
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 'sec_source',
                            'elements' => new List<Object>{
                                new Map<String, Object>{
                                    'id' => 'el_source',
                                    'type' => formType == 'survey'
                                        ? 'nps'
                                        : 'field',
                                    'binding' => targetObject == null
                                        ? null
                                        : new Map<String, Object>{
                                              'object' => targetObject,
                                              'field' => 'LastName'
                                          }
                                }
                            }
                        }
                    }
                }
            }
        };
    }

    private static Map<String, Object> visibility(String source) {
        return new Map<String, Object>{
            'rules' => new List<Object>{
                new Map<String, Object>{
                    'source' => source,
                    'operator' => 'equals',
                    'value' => 'Yes'
                }
            }
        };
    }

    private static Map<String, Object> firstSection(Map<String, Object> spec) {
        Map<String, Object> page = (Map<String, Object>) listAt(
            spec,
            'pages'
        )[0];
        return (Map<String, Object>) listAt(page, 'sections')[0];
    }

    private static List<Object> listAt(Map<String, Object> source, String key) {
        return (List<Object>) source.get(key);
    }
}
