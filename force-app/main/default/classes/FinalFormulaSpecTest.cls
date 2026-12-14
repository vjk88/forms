/**
 * #78 calculated answers: the form-wide checks Publish runs
 * (CALCULATED_ANSWERS_SPEC §6, §11), the Publish compile, and the serve
 * paths that keep the server formula on the server.
 */
@IsTest
private class FinalFormulaSpecTest {
    // ------------------------------------------------------------ builders

    private static Map<String, Object> field(
        String id,
        String label,
        String inputType,
        String name
    ) {
        Map<String, Object> el = new Map<String, Object>{
            'id' => id,
            'type' => 'field',
            'label' => label,
            'config' => new Map<String, Object>{ 'inputType' => inputType }
        };
        if (name != null) {
            el.put('formulaName', name);
        }
        return el;
    }

    private static Map<String, Object> formula(
        String id,
        String label,
        String formulaText,
        String resultType
    ) {
        return new Map<String, Object>{
            'id' => id,
            'type' => 'formula',
            'label' => label,
            'formulaName' => label.replace(' ', '_'),
            'config' => new Map<String, Object>{
                'resultType' => resultType,
                'decimals' => 2,
                'blanks' => 'zero',
                'formula' => formulaText,
                'showOnForm' => true
            }
        };
    }

    private static Map<String, Object> section(
        String id,
        List<Object> elements
    ) {
        return new Map<String, Object>{ 'id' => id, 'elements' => elements };
    }

    private static Map<String, Object> specOf(List<Object> sections) {
        return new Map<String, Object>{
            'specVersion' => 1,
            'form' => new Map<String, Object>{
                'name' => 'Calc test',
                'type' => 'freeform'
            },
            'layout' => new Map<String, Object>{ 'type' => 'scroll' },
            'settings' => new Map<String, Object>(),
            'resolved' => new Map<String, Object>{
                'tokens' => new Map<String, Object>{ 'accent' => '#000000' }
            },
            'pages' => new List<Object>{
                new Map<String, Object>{
                    'id' => 'pg_1',
                    'sections' => sections
                }
            }
        };
    }

    private static Map<String, Object> spec(List<Object> elements) {
        return specOf(new List<Object>{ section('sec_1', elements) });
    }

    private static Map<String, Object> rule(String source) {
        return new Map<String, Object>{
            'action' => 'show',
            'logic' => 'all',
            'rules' => new List<Object>{
                new Map<String, Object>{
                    'source' => source,
                    'operator' => 'isNotBlank',
                    'value' => ''
                }
            }
        };
    }

    private static Map<String, Object> config(Map<String, Object> el) {
        return (Map<String, Object>) el.get('config');
    }

    private static List<String> codes(List<FinalFormulaSpec.Problem> found) {
        List<String> out = new List<String>();
        for (FinalFormulaSpec.Problem p : found) {
            out.add(p.code);
        }
        return out;
    }

    // ------------------------------------------------------------- kinds

    @IsTest
    static void kindsFollowHowTheAnswerIsSaved() {
        Map<String, String> expected = new Map<String, String>{
            'text' => 'text',
            'email' => 'text',
            'number' => 'number',
            'slider' => 'number',
            'currency' => 'currency',
            'percent' => 'percent',
            'checkbox' => 'checkbox',
            'date' => 'date',
            'picklist' => 'picklist',
            'multipicklist' => 'multipicklist'
        };
        for (String input : expected.keySet()) {
            Assert.areEqual(
                expected.get(input),
                FinalFormulaSpec.kindOf(field('el_a', 'A', input, null)),
                input
            );
        }
        for (String input : new List<String>{ 'address', 'datetime', 'time' }) {
            Assert.isNull(
                FinalFormulaSpec.kindOf(field('el_a', 'A', input, null)),
                input + ' is not a single value'
            );
        }

        Map<String, Object> boxes = field('el_g', 'G', 'picklist', null);
        config(boxes).put('renderAs', 'Checkbox_Group');
        Assert.areEqual('multipicklist', FinalFormulaSpec.kindOf(boxes));

        Assert.areEqual(
            'number',
            FinalFormulaSpec.kindOf(
                new Map<String, Object>{ 'id' => 'el_n', 'type' => 'nps' }
            )
        );
        Assert.areEqual(
            'checkbox',
            FinalFormulaSpec.kindOf(
                new Map<String, Object>{ 'id' => 'el_y', 'type' => 'yesNo' }
            )
        );
        Assert.areEqual(
            'multipicklist',
            FinalFormulaSpec.kindOf(
                new Map<String, Object>{
                    'id' => 'el_i',
                    'type' => 'imageChoice',
                    'config' => new Map<String, Object>{ 'multiple' => true }
                }
            )
        );
        Assert.isNull(
            FinalFormulaSpec.kindOf(
                new Map<String, Object>{ 'id' => 'el_m', 'type' => 'matrix' }
            )
        );

        // a formula reads another formula's unrounded result (C6, C8)
        Assert.areEqual(
            'number',
            FinalFormulaSpec.kindOf(formula('el_f', 'F', '1', 'percent'))
        );
        Assert.areEqual(
            'date',
            FinalFormulaSpec.kindOf(formula('el_f', 'F', 'TODAY()', 'date'))
        );
    }

    @IsTest
    static void questionsInARepeatingGroupCantBeRead() {
        Map<String, Object> repeat = section(
            'sec_r',
            new List<Object>{ field('el_child', 'Child', 'number', null) }
        );
        repeat.put('repeat', new Map<String, Object>{ 'min' => 0 });
        Map<String, Object> s = specOf(
            new List<Object>{
                section(
                    'sec_1',
                    new List<Object>{ field('el_a', 'A', 'number', null) }
                ),
                repeat
            }
        );

        Map<String, String> kinds = FinalFormulaSpec.readKinds(s);

        Assert.areEqual('number', kinds.get('el_a'));
        Assert.isFalse(kinds.containsKey('el_child'), 'C12');
    }

    // ---------------------------------------------------------- problems

    @IsTest
    static void aGoodFormulaHasNoProblems() {
        Map<String, Object> total = formula(
            'el_tot',
            'Total',
            '{!el_qty} * 2',
            'number'
        );
        Map<String, Object> s = spec(
            new List<Object>{ field('el_qty', 'Qty', 'number', 'Qty'), total }
        );

        Assert.areEqual(0, FinalFormulaSpec.problems(s).size());
        Assert.isFalse(
            total.containsKey('compiled'),
            'checking writes nothing'
        );
    }

    @IsTest
    static void formulaProblemsAreNamedPlainly() {
        Map<String, Object> repeat = section(
            'sec_r',
            new List<Object>{
                field('el_child', 'Child', 'number', null),
                formula('el_inrep', 'In repeat', '1', 'number')
            }
        );
        repeat.put('repeat', new Map<String, Object>{ 'min' => 0 });
        Map<String, Object> multi = field(
            'el_m',
            'Toppings',
            'multipicklist',
            null
        );
        config(multi)
            .put(
                'options',
                new List<Object>{
                    new Map<String, Object>{ 'label' => 'A', 'value' => 'a;b' }
                }
            );
        Map<String, Object> s = specOf(
            new List<Object>{
                section(
                    'sec_1',
                    new List<Object>{
                        field('el_addr', 'Home', 'address', null),
                        multi,
                        formula('el_empty', 'Empty', '', 'number'),
                        formula(
                            'el_addrf',
                            'Reads address',
                            '{!el_addr}',
                            'text'
                        ),
                        formula(
                            'el_gone',
                            'Reads gone',
                            '{!el_nope} + 1',
                            'number'
                        ),
                        formula(
                            'el_rep',
                            'Reads repeat',
                            '{!el_child} + 1',
                            'number'
                        ),
                        formula(
                            'el_semi',
                            'Reads semicolons',
                            'INCLUDES({!el_m}, "a")',
                            'checkbox'
                        ),
                        formula(
                            'el_fn',
                            'Unknown function',
                            'FOO(1)',
                            'number'
                        ),
                        formula('el_type', 'Wrong type', '1 + "x"', 'number')
                    }
                ),
                repeat
            }
        );

        Map<String, FinalFormulaSpec.Problem> byId = new Map<String, FinalFormulaSpec.Problem>();
        for (FinalFormulaSpec.Problem p : FinalFormulaSpec.problems(s)) {
            byId.put(p.elementId, p);
        }

        Assert.areEqual('Write a formula first.', byId.get('el_empty').text);
        Assert.isTrue(
            byId.get('el_addrf').text.contains('address'),
            byId.get('el_addrf').text
        );
        Assert.isTrue(
            byId.get('el_gone').text.contains('no longer on the form'),
            byId.get('el_gone').text
        );
        Assert.isTrue(
            byId.get('el_rep').text.contains('repeating group'),
            byId.get('el_rep').text
        );
        Assert.isTrue(
            byId.get('el_semi').text.contains('“Toppings”'),
            byId.get('el_semi').text
        );
        Assert.areEqual('FORMULA', byId.get('el_fn').code);
        Assert.isTrue(
            byId.get('el_type').text.startsWith('Salesforce says: '),
            byId.get('el_type').text
        );
        Assert.areEqual('IN_REPEAT', byId.get('el_inrep').code);
        Assert.areEqual('Reads gone', byId.get('el_gone').label);
    }

    @IsTest
    static void namesMustBeValidAndUnique() {
        Map<String, Object> unnamed = formula('el_u', 'Unnamed', '1', 'number');
        unnamed.remove('formulaName');
        Map<String, Object> s = spec(
            new List<Object>{
                field('el_a', 'A', 'number', 'Total'),
                field('el_b', 'B', 'number', 'total'),
                field('el_c', 'C', 'number', '1st'),
                field('el_d', 'D', 'number', 'Round'),
                unnamed
            }
        );

        Map<String, FinalFormulaSpec.Problem> byId = new Map<String, FinalFormulaSpec.Problem>();
        for (FinalFormulaSpec.Problem p : FinalFormulaSpec.problems(s)) {
            byId.put(p.elementId, p);
        }

        Assert.isFalse(
            byId.containsKey('el_a'),
            'the first use of a name is fine'
        );
        Assert.isTrue(
            byId.get('el_b').text.contains('“A”'),
            byId.get('el_b').text
        );
        Assert.isTrue(byId.get('el_c').text.contains('starting with a letter'));
        Assert.isTrue(byId.get('el_d').text.contains('function name'));
        Assert.areEqual('Give it a name in formulas.', byId.get('el_u').text);

        Assert.isNull(FinalFormulaSpec.nameProblem('Ticket_Type'));
        Assert.isNotNull(FinalFormulaSpec.nameProblem('a__b'));
        Assert.isNotNull(FinalFormulaSpec.nameProblem('Ends_'));
        Assert.isNotNull(FinalFormulaSpec.nameProblem('A'.repeat(41)));
        Assert.isNotNull(
            FinalFormulaSpec.nameProblem('NOW'),
            'refused functions too'
        );
    }

    @IsTest
    static void onAFormFieldsAreReadByTheirApiNameAndCantBeTaken() {
        Map<String, Object> amount = field(
            'el_amount',
            'Amount',
            'currency',
            null
        );
        amount.put(
            'binding',
            new Map<String, Object>{
                'object' => 'Opportunity',
                'field' => 'Amount'
            }
        );
        Map<String, Object> sameAsQuestion = formula(
            'el_a',
            'Amount',
            '1',
            'number'
        );
        Map<String, Object> sameAsField = formula(
            'el_b',
            'Description',
            '1',
            'number'
        );
        Map<String, Object> fine = formula(
            'el_c',
            'Expected Revenue',
            '{!el_amount} * 2',
            'currency'
        );
        Map<String, Object> s = spec(
            new List<Object>{ amount, sameAsQuestion, sameAsField, fine }
        );
        s.put(
            'form',
            new Map<String, Object>{
                'type' => 'form',
                'targetObject' => 'Opportunity'
            }
        );

        Map<String, FinalFormulaSpec.Problem> byId = new Map<String, FinalFormulaSpec.Problem>();
        for (FinalFormulaSpec.Problem p : FinalFormulaSpec.problems(s)) {
            byId.put(p.elementId, p);
        }

        Assert.isFalse(
            byId.containsKey('el_amount'),
            'a field question needs no formulaName on a Form'
        );
        Assert.isTrue(
            byId.get('el_a').text.contains('“Amount”'),
            byId.get('el_a').text
        );
        Assert.areEqual(
            'Its name in formulas, Description, is a field on ' +
                Opportunity.SObjectType.getDescribe().getLabel() +
                '. Give it another name.',
            byId.get('el_b').text
        );
        Assert.isFalse(
            byId.containsKey('el_c'),
            'a good formula on a Form: ' + byId.get('el_c')
        );

        // a Freeform form has no object: the same names are fine there
        s.put('form', new Map<String, Object>{ 'type' => 'freeform' });
        amount.remove('binding');
        amount.put('formulaName', 'Amount_Q');
        byId.clear();
        for (FinalFormulaSpec.Problem p : FinalFormulaSpec.problems(s)) {
            byId.put(p.elementId, p);
        }
        Assert.isFalse(
            byId.containsKey('el_b'),
            'Freeform has no object: ' + byId.get('el_b')
        );
    }

    @IsTest
    static void aFormWithoutFormulasSkipsNameChecks() {
        Map<String, Object> s = spec(
            new List<Object>{ field('el_a', 'A', 'number', '1 bad name') }
        );

        Assert.areEqual(0, FinalFormulaSpec.problems(s).size());
        Assert.isFalse(FinalFormulaSpec.hasFormulas(s));
    }

    @IsTest
    static void atMostFiftyCalculatedAnswers() {
        List<Object> elements = new List<Object>();
        for (Integer i = 0; i <= FinalFormulaSpec.MAX_FORMULAS; i++) {
            elements.add(formula('el_f' + i, 'F' + i, '1', 'number'));
        }

        List<String> found = codes(FinalFormulaSpec.problems(spec(elements)));

        Assert.isTrue(found.contains('TOO_MANY'), String.valueOf(found));
    }

    @IsTest
    static void aScoreNeedsANumberAndARange() {
        Map<String, Object> text = formula('el_t', 'Text score', '"a"', 'text');
        text.put('analytics', new Map<String, Object>{ 'role' => 'score' });
        Map<String, Object> noRange = formula(
            'el_n',
            'No range',
            '1',
            'number'
        );
        noRange.put('analytics', new Map<String, Object>{ 'role' => 'score' });
        Map<String, Object> upsideDown = formula(
            'el_u',
            'Upside down',
            '1',
            'number'
        );
        upsideDown.put(
            'analytics',
            new Map<String, Object>{
                'role' => 'score',
                'scaleMin' => 5,
                'scaleMax' => 1
            }
        );
        Map<String, Object> good = formula('el_g', 'Good', '1', 'number');
        good.put(
            'analytics',
            new Map<String, Object>{
                'role' => 'score',
                'scaleMin' => 0,
                'scaleMax' => 10
            }
        );

        Map<String, String> textById = new Map<String, String>();
        for (
            FinalFormulaSpec.Problem p : FinalFormulaSpec.problems(
                spec(new List<Object>{ text, noRange, upsideDown, good })
            )
        ) {
            textById.put(p.elementId, p.text);
        }

        Assert.isTrue(
            textById.get('el_t').contains('Number, Currency or Percent')
        );
        Assert.isTrue(textById.get('el_n').contains('Lowest and Highest'));
        Assert.isTrue(textById.get('el_u').contains('more than its Lowest'));
        Assert.isFalse(textById.containsKey('el_g'));
    }

    // ------------------------------------------------------------- loops

    @IsTest
    static void formulasReadingEachOtherAreALoop() {
        Map<String, Object> s = spec(
            new List<Object>{
                formula('el_a', 'A', '{!el_b} + 1', 'number'),
                formula('el_b', 'B', '{!el_a} + 1', 'number')
            }
        );

        List<FinalFormulaSpec.Problem> found = FinalFormulaSpec.problems(s);

        Assert.areEqual(1, found.size(), String.valueOf(found));
        Assert.areEqual('LOOP', found[0].code);
        Assert.isTrue(found[0].text.contains('A → B → A'), found[0].text);
    }

    @IsTest
    static void aShowHideRuleCanCloseALoop() {
        // Total reads Qty; Qty only shows when Total has a value (R3).
        Map<String, Object> qty = field('el_qty', 'Qty', 'number', 'Qty');
        qty.put('visibility', rule('el_tot'));
        Map<String, Object> s = spec(
            new List<Object>{
                qty,
                formula('el_tot', 'Total', '{!el_qty} * 2', 'number')
            }
        );

        Assert.isNotNull(FinalFormulaSpec.findLoop(s));
        Assert.isTrue(codes(FinalFormulaSpec.problems(s)).contains('LOOP'));
    }

    @IsTest
    static void aHelperIsNeverHiddenSoItsSectionRuleIsNoLoop() {
        Map<String, Object> f = formula(
            'el_h',
            'Helper',
            '{!el_qty} * 2',
            'number'
        );
        Map<String, Object> sec = section('sec_1', new List<Object>{ f });
        sec.put('visibility', rule('el_h'));
        Map<String, Object> s = specOf(
            new List<Object>{
                section(
                    'sec_0',
                    new List<Object>{ field('el_qty', 'Qty', 'number', 'Qty') }
                ),
                sec
            }
        );

        Assert.isNotNull(FinalFormulaSpec.findLoop(s), 'shown: hides itself');

        config(f).put('showOnForm', false);
        Assert.isNull(FinalFormulaSpec.findLoop(s), 'a helper: never hidden');
    }

    @IsTest
    static void aLoopWithoutAFormulaIsNotOurs() {
        Map<String, Object> a = field('el_a', 'A', 'number', 'A');
        Map<String, Object> b = field('el_b', 'B', 'number', 'B');
        a.put('visibility', rule('el_b'));
        b.put('visibility', rule('el_a'));
        Map<String, Object> s = spec(
            new List<Object>{ a, b, formula('el_f', 'F', '1', 'number') }
        );

        Assert.isNull(
            FinalFormulaSpec.findLoop(s),
            'rules alone: the runtime handles it'
        );
    }

    @IsTest
    static void aRuleLoopAFormulaReadsIsNotRefused() {
        // A and B hide each other (the runtime settles that); Total reads A.
        Map<String, Object> a = field('el_a', 'A', 'number', 'A');
        Map<String, Object> b = field('el_b', 'B', 'number', 'B');
        a.put('visibility', rule('el_b'));
        b.put('visibility', rule('el_a'));
        Map<String, Object> s = spec(
            new List<Object>{
                a,
                b,
                formula('el_f', 'F', '{!el_a} + 1', 'number')
            }
        );

        Assert.isNull(FinalFormulaSpec.findLoop(s));
        Assert.isNull(FinalFormulaSpec.checkOne(s, 'el_f'));
    }

    @IsTest
    static void aLoopIsNamedTheShortestWayRound() {
        // Total -> Qty (rule) -> Total, and also Total -> Sub -> Qty -> Total
        Map<String, Object> qty = field('el_qty', 'Qty', 'number', 'Qty');
        qty.put('visibility', rule('el_tot'));
        Map<String, Object> s = spec(
            new List<Object>{
                qty,
                formula('el_sub', 'Sub', '{!el_qty}', 'number'),
                formula('el_tot', 'Total', '{!el_qty} + {!el_sub}', 'number')
            }
        );

        FinalFormulaSpec.Problem p = FinalFormulaSpec.checkOne(s, 'el_tot');

        Assert.areEqual('LOOP', p.code);
        Assert.isTrue(p.text.contains(': Total → Qty → Total.'), p.text);
    }

    @IsTest
    static void theCalculationOrderPutsWhatIsReadFirst() {
        Map<String, Object> s = spec(
            new List<Object>{
                formula('el_total', 'Total', '{!el_sub} * 1.1', 'number'),
                field('el_qty', 'Qty', 'number', 'Qty'),
                formula('el_sub', 'Sub', '{!el_qty} * 5', 'number')
            }
        );

        Assert.areEqual(
            new List<String>{ 'el_sub', 'el_total' },
            FinalFormulaSpec.calculationOrder(s)
        );
    }

    // ----------------------------------------------------------- publish

    @IsTest
    static void compileForPublishWritesRenderCompiledOrderAndCurrency() {
        Map<String, Object> total = formula(
            'el_total',
            'Total',
            '{!el_sub} * 1.1',
            'currency'
        );
        Map<String, Object> sub = formula(
            'el_sub',
            'Sub',
            '{!el_qty} * 5',
            'number'
        );
        // whatever the browser sent is replaced
        sub.put('compiled', new Map<String, Object>{ 'formula' => 'evil' });
        Map<String, Object> s = spec(
            new List<Object>{
                total,
                field('el_qty', 'Qty', 'number', 'Qty'),
                sub
            }
        );

        FinalFormulaSpec.compileForPublish(s);

        Map<String, Object> subCompiled = (Map<String, Object>) sub.get(
            'compiled'
        );
        Map<String, Object> totalRender = (Map<String, Object>) total.get(
            'render'
        );
        Assert.areEqual(1, subCompiled.get('order'));
        Assert.areEqual('n1 * 5', subCompiled.get('formula'));
        Assert.areEqual(
            2,
            ((Map<String, Object>) total.get('compiled')).get('order')
        );
        Assert.areEqual('el_sub * 1.1', totalRender.get('formula'));
        Assert.areEqual(
            FinalFormulaSpec.corporateCurrency(),
            totalRender.get('currencyCode'),
            'C7'
        );
        Assert.isFalse(
            ((Map<String, Object>) sub.get('render'))
                .containsKey('currencyCode'),
            'only currency results carry a code'
        );
    }

    @IsTest
    static void compileForPublishRefusesTheFirstProblem() {
        Map<String, Object> s = spec(
            new List<Object>{ formula('el_e', 'Empty one', '', 'number') }
        );

        String message;
        try {
            FinalFormulaSpec.compileForPublish(s);
        } catch (AuraHandledException e) {
            message = e.getMessage();
        }

        Assert.areEqual('“Empty one”: Write a formula first.', message);
    }

    @IsTest
    static void publishCompilesAndTheViewerNeverSeesTheServerFormula() {
        Form__c form = new Form__c(
            Name = 'Calc test',
            Form_Type__c = 'Freeform'
        );
        insert form;
        Map<String, Object> s = spec(
            new List<Object>{
                field('el_qty', 'Qty', 'number', 'Qty'),
                formula('el_tot', 'Total', '{!el_qty} * 2', 'number')
            }
        );

        Test.startTest();
        Id versionId = FinalSpecController.publishSpec(
            form.Id,
            JSON.serialize(s)
        );
        Map<String, Object> served = FinalRuntimeController.getSpecEnvelope(
            form.Id,
            versionId
        );
        Map<String, Object> latest = FinalSpecController.getSpecEnvelope(
            form.Id,
            null
        );
        Test.stopTest();

        String stored = FinalSpecStore.read(
            [
                SELECT Spec_JSON__c, Spec_JSON_2__c, Spec_JSON_3__c
                FROM Form_Version__c
                WHERE Id = :versionId
            ]
        );
        Assert.isTrue(stored.contains('"compiled"'), 'the server keeps it');
        Assert.isTrue(stored.contains('"order":1'), stored);
        for (
            Map<String, Object> envelope : new List<Map<String, Object>>{
                served,
                latest
            }
        ) {
            String spec = (String) envelope.get('spec');
            Assert.isFalse(spec.contains('"compiled"'), spec);
            Assert.isTrue(
                spec.contains('"el_qty * 2"'),
                'render stays: ' + spec
            );
            Assert.areEqual(
                UserInfo.getTimeZone().getID(),
                envelope.get('timeZone'),
                'C4'
            );
        }
    }

    @IsTest
    static void publishRefusesALoopAndTheDialogNamesIt() {
        Form__c form = new Form__c(
            Name = 'Calc loop',
            Form_Type__c = 'Freeform'
        );
        insert form;
        String specJson = JSON.serialize(
            spec(
                new List<Object>{
                    formula('el_a', 'A', '{!el_b}', 'number'),
                    formula('el_b', 'B', '{!el_a}', 'number')
                }
            )
        );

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

        Assert.isTrue(message.contains('in a loop'), message);
        Boolean named = false;
        for (FinalPublishWarnings.Item i : check.items) {
            if (
                i.elementId == 'el_a' &&
                i.severity == FinalMappingValidator.BLOCKER
            ) {
                named = i.text.contains('in a loop');
            }
        }
        Assert.isTrue(named, 'the publish dialog lists it on the formula');
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Form_Version__c WHERE Form__c = :form.Id],
            'nothing published'
        );
    }

    // ------------------------------------------------------------- serve

    @IsTest
    static void forBrowserOnlyTouchesSpecsWithCalculatedAnswers() {
        String plain = '{"specVersion":1,"compiled":{"kept":true},"pages":[]}';
        Assert.areEqual(
            plain,
            FinalFormulaSpec.forBrowser(plain),
            'no formulas'
        );
        Assert.areEqual(
            'not json "compiled"',
            FinalFormulaSpec.forBrowser('not json "compiled"')
        );
        Assert.isNull(FinalFormulaSpec.forBrowser(null));

        Map<String, Object> f = formula('el_f', 'F', '1', 'number');
        f.put('compiled', new Map<String, Object>{ 'formula' => '1' });
        String out = FinalFormulaSpec.forBrowser(
            JSON.serialize(spec(new List<Object>{ f }))
        );
        Assert.isFalse(out.contains('"compiled"'), out);
    }
}
