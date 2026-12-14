@IsTest
private class FinalFormulaControllerTest {
    private static String specJson(String formulaText) {
        return JSON.serialize(
            new Map<String, Object>{
                'specVersion' => 1,
                'form' => new Map<String, Object>{ 'type' => 'freeform' },
                'pages' => new List<Object>{
                    new Map<String, Object>{
                        'id' => 'pg_1',
                        'sections' => new List<Object>{
                            new Map<String, Object>{
                                'id' => 'sec_1',
                                'elements' => new List<Object>{
                                    new Map<String, Object>{
                                        'id' => 'el_qty',
                                        'type' => 'field',
                                        'label' => 'Qty',
                                        'formulaName' => 'Qty',
                                        'config' => new Map<String, Object>{
                                            'inputType' => 'number'
                                        }
                                    },
                                    new Map<String, Object>{
                                        'id' => 'el_tot',
                                        'type' => 'formula',
                                        'label' => 'Total',
                                        'formulaName' => 'Total',
                                        'config' => new Map<String, Object>{
                                            'resultType' => 'number',
                                            'formula' => formulaText,
                                            'showOnForm' => true
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        );
    }

    @IsTest
    static void checksOneFormulaAgainstTheDraft() {
        Form__c form = new Form__c(Name = 'Check', Form_Type__c = 'Freeform');
        insert form;

        Assert.isNull(
            FinalFormulaController.checkFormula(
                form.Id,
                specJson('{!el_qty} * 2'),
                'el_tot'
            ),
            'a good formula passes'
        );

        FinalFormulaSpec.Problem typed = FinalFormulaController.checkFormula(
            form.Id,
            specJson('{!el_qty} + "x"'),
            'el_tot'
        );
        Assert.isTrue(typed.text.startsWith('Salesforce says: '), typed.text);

        FinalFormulaSpec.Problem self = FinalFormulaController.checkFormula(
            form.Id,
            specJson('{!el_tot} + 1'),
            'el_tot'
        );
        Assert.areEqual('LOOP', self.code);
        Assert.isTrue(self.text.contains('Total → Total'), self.text);
    }

    @IsTest
    static void refusesAGoneElementAndBadInput() {
        Form__c form = new Form__c(Name = 'Check', Form_Type__c = 'Freeform');
        insert form;

        List<String> messages = new List<String>();
        for (List<String> args : new List<List<String>>{
            new List<String>{ specJson('1'), 'el_nope' },
            new List<String>{ 'not json', 'el_tot' }
        }) {
            try {
                FinalFormulaController.checkFormula(form.Id, args[0], args[1]);
            } catch (AuraHandledException e) {
                messages.add(e.getMessage());
            }
        }

        Assert.areEqual(
            new List<String>{
                'That calculated answer is no longer on the form.',
                'The form couldn’t be read.'
            },
            messages
        );
    }

    @IsTest
    static void refusesSomeoneWhoCantEditTheForm() {
        Form__c form = new Form__c(Name = 'Check', Form_Type__c = 'Freeform');
        insert form;
        User reader = new User(
            Alias = 'calcrd',
            Email = 'calc-reader@example.com',
            EmailEncodingKey = 'UTF-8',
            LastName = 'Reader',
            LanguageLocaleKey = 'en_US',
            LocaleSidKey = 'en_US',
            ProfileId = [SELECT Id FROM Profile WHERE Name = 'Standard User'].Id,
            TimeZoneSidKey = 'America/Los_Angeles',
            Username = 'calc-reader-' + Crypto.getRandomInteger() + '@example.com'
        );
        insert reader;

        String message;
        System.runAs(reader) {
            try {
                FinalFormulaController.checkFormula(form.Id, specJson('1'), 'el_tot');
            } catch (AuraHandledException e) {
                message = e.getMessage();
            }
        }

        Assert.areEqual('You don’t have permission to edit this form.', message);
    }
}
