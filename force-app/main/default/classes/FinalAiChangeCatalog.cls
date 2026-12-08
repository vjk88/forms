/** The edit vocabulary consumed by both the engine and Change guide. */
public with sharing class FinalAiChangeCatalog {
    public static final String STRUCTURE = 'structure';
    public static final String TRANSLATIONS = 'translations';
    public static final String RULES = 'rules';
    public static final String LOOK = 'look';
    public static final String MAPPING = 'mapping';
    public static final Integer MAX_CHANGES = 50;

    public class RefusalException extends Exception {
    }

    public class Operation {
        public String name;
        public String layer;
        public String label;
        public List<String> required;
        public List<String> optional;
        public Map<String, Object> example;

        Operation(
            String name,
            String label,
            String required,
            String optional,
            Map<String, Object> example
        ) {
            this(STRUCTURE, name, label, required, optional, example);
        }

        Operation(
            String layer,
            String name,
            String label,
            String required,
            String optional,
            Map<String, Object> example
        ) {
            this.name = name;
            this.label = label;
            this.layer = layer;
            this.required = splitFields(required);
            this.optional = splitFields(optional);
            this.example = example.clone();
            this.example.put('op', name);
        }

        public String apply(
            Map<String, Object> spec,
            String kind,
            String targetObject,
            Map<String, Object> change
        ) {
            Set<String> allowed = new Set<String>(required);
            allowed.addAll(optional);
            for (String key : change.keySet()) {
                if (key != 'op' && !allowed.contains(key)) {
                    throw new RefusalException(
                        '"' +
                            key +
                            '" is not accepted by ' +
                            name +
                            '. Check the Change guide.'
                    );
                }
            }
            for (String key : required) {
                Object value = change.get(key);
                if (
                    value == null ||
                    (value instanceof String && String.isBlank((String) value))
                ) {
                    throw new RefusalException(
                        name +
                            ' needs "' +
                            key +
                            '". Use the Change guide for an example.'
                    );
                }
            }
            if (layer == TRANSLATIONS) {
                return FinalAiTranslationSpec.apply(spec, name, change);
            }
            if (layer == RULES) {
                return FinalAiRules.apply(spec, targetObject, name, change);
            }
            if (layer == LOOK) {
                return FinalAiLook.apply(spec, kind, name, change);
            }
            if (layer == MAPPING) {
                return FinalAiMapping.apply(spec, kind, name, change);
            }
            return FinalAiStructure.apply(
                spec,
                kind,
                targetObject,
                name,
                change
            );
        }
    }

    private static final List<Operation> OPERATIONS = new List<Operation>{
        new Operation(
            'addPage',
            'Add page',
            'name',
            'before',
            new Map<String, Object>{ 'name' => 'Your details' }
        ),
        new Operation(
            'renamePage',
            'Rename page',
            'page name',
            '',
            new Map<String, Object>{
                'page' => 'pg_details',
                'name' => 'Contact details'
            }
        ),
        new Operation(
            'movePage',
            'Move page',
            'page',
            'before',
            new Map<String, Object>{
                'page' => 'pg_details',
                'before' => 'pg_review'
            }
        ),
        new Operation(
            'removePage',
            'Remove page',
            'page',
            '',
            new Map<String, Object>{ 'page' => 'pg_details' }
        ),
        new Operation(
            'addSection',
            'Add section',
            'page title',
            'description style columns collapsible before',
            new Map<String, Object>{
                'page' => 'pg_details',
                'title' => 'Contact'
            }
        ),
        new Operation(
            'updateSection',
            'Update section',
            'section',
            'title description style columns collapsible',
            new Map<String, Object>{
                'section' => 'sec_contact',
                'columns' => 2
            }
        ),
        new Operation(
            'moveSection',
            'Move section',
            'section toPage',
            'before',
            new Map<String, Object>{
                'section' => 'sec_contact',
                'toPage' => 'pg_details'
            }
        ),
        new Operation(
            'removeSection',
            'Remove section',
            'section',
            '',
            new Map<String, Object>{ 'section' => 'sec_contact' }
        ),
        new Operation(
            'addQuestion',
            'Add question',
            'section',
            'type label field required help placeholder default width choices config before',
            new Map<String, Object>{
                'section' => 'sec_contact',
                'type' => 'email',
                'label' => 'Email address'
            }
        ),
        new Operation(
            'updateQuestion',
            'Update question',
            'question',
            'label required help placeholder default width choices config',
            new Map<String, Object>{
                'question' => 'el_email',
                'required' => true
            }
        ),
        new Operation(
            'moveQuestion',
            'Move question',
            'question toSection',
            'before',
            new Map<String, Object>{
                'question' => 'el_email',
                'toSection' => 'sec_contact'
            }
        ),
        new Operation(
            'removeQuestion',
            'Remove question',
            'question',
            '',
            new Map<String, Object>{ 'question' => 'el_email' }
        ),
        new Operation(
            'addContent',
            'Add content',
            'type',
            'section page before label config required',
            new Map<String, Object>{
                'type' => 'richText',
                'page' => 'pg_details',
                'config' => new Map<String, Object>{
                    'html' => '<p>Your details</p>'
                }
            }
        ),
        new Operation(
            'updateContent',
            'Update content',
            'content',
            'label config required',
            new Map<String, Object>{
                'content' => 'el_details',
                'label' => 'More information'
            }
        ),
        new Operation(
            'removeContent',
            'Remove content',
            'content',
            '',
            new Map<String, Object>{ 'content' => 'el_details' }
        ),
        new Operation(
            TRANSLATIONS,
            'addLanguage',
            'Add a target language',
            'language',
            '',
            new Map<String, Object>{ 'language' => 'fr_CA' }
        ),
        new Operation(
            TRANSLATIONS,
            'removeLanguage',
            'Remove a target language and its translations',
            'language',
            '',
            new Map<String, Object>{ 'language' => 'fr_CA' }
        ),
        new Operation(
            TRANSLATIONS,
            'setLanguageOptions',
            'Show or hide the respondent language switcher',
            'showSwitcher',
            '',
            new Map<String, Object>{ 'showSwitcher' => true }
        ),
        new Operation(
            TRANSLATIONS,
            'setTranslations',
            'Write or clear translations for the supplied text keys',
            'language translations',
            '',
            new Map<String, Object>{
                'language' => 'fr',
                'translations' => new Map<String, String>{
                    'header.title' => 'Bienvenue'
                }
            }
        ),
        new Operation(
            TRANSLATIONS,
            'clearTranslations',
            'Clear selected keys or all text for one added language',
            'language',
            'keys',
            new Map<String, Object>{
                'language' => 'fr',
                'keys' => new List<String>{ 'header.title' }
            }
        ),
        new Operation(
            RULES,
            'setVisibility',
            'Set visibility on a page, section or question',
            'targetType target visibility',
            '',
            new Map<String, Object>{
                'targetType' => 'question',
                'target' => 'el_notes',
                'visibility' => new Map<String, Object>{
                    'action' => 'show',
                    'logic' => 'all',
                    'rules' => new List<Object>{
                        new Map<String, Object>{
                            'source' => 'el_ready',
                            'operator' => 'equals',
                            'value' => 'Yes'
                        }
                    }
                }
            }
        ),
        new Operation(
            RULES,
            'clearVisibility',
            'Clear visibility conditions',
            'targetType target',
            '',
            new Map<String, Object>{
                'targetType' => 'question',
                'target' => 'el_notes'
            }
        ),
        new Operation(
            RULES,
            'addValidation',
            'Add a validation rule',
            'question validation',
            '',
            new Map<String, Object>{
                'question' => 'el_email',
                'validation' => new Map<String, Object>{
                    'type' => 'pattern',
                    'preset' => 'email'
                }
            }
        ),
        new Operation(
            RULES,
            'removeValidation',
            'Remove a validation rule by ID',
            'question ruleId',
            '',
            new Map<String, Object>{
                'question' => 'el_email',
                'ruleId' => 'vr_email'
            }
        ),
        new Operation(
            RULES,
            'addAutofillRule',
            'Add an Autofill rule',
            'source mappings',
            'name enabled policy',
            new Map<String, Object>{
                'name' => 'Email from a link',
                'source' => new Map<String, Object>{
                    'type' => 'link',
                    'objectApiName' => 'Contact'
                },
                'mappings' => new List<Object>{
                    new Map<String, Object>{
                        'from' => 'Email',
                        'to' => 'el_email',
                        'guestAllowed' => false
                    }
                }
            }
        ),
        new Operation(
            RULES,
            'updateAutofillRule',
            'Update selected settings of an Autofill rule',
            'ruleId',
            'name enabled policy source mappings',
            new Map<String, Object>{
                'ruleId' => 'af_email',
                'enabled' => false
            }
        ),
        new Operation(
            RULES,
            'removeAutofillRule',
            'Remove an Autofill rule by ID',
            'ruleId',
            '',
            new Map<String, Object>{ 'ruleId' => 'af_email' }
        ),
        new Operation(
            LOOK,
            'setTheme',
            'Set a gallery or saved custom theme',
            '',
            'key customThemeId overrides',
            new Map<String, Object>{
                'key' => 'forestMist',
                'overrides' => new Map<String, Object>{ 'density' => 'compact' }
            }
        ),
        new Operation(
            LOOK,
            'setLayout',
            'Set layout and supported options',
            '',
            'type options maxWidth onePerScreen',
            new Map<String, Object>{
                'type' => 'stepper',
                'options' => new Map<String, Object>{ 'showStepCount' => true }
            }
        ),
        new Operation(
            LOOK,
            'setHeader',
            'Edit the header text or arrangement',
            '',
            'title description arrangement brandName highlight',
            new Map<String, Object>{ 'title' => 'Contact details' }
        ),
        new Operation(
            LOOK,
            'setSubmit',
            'Edit the form actions',
            '',
            'label nextLabel backLabel advanceLabel buttonArrangement alignment placement',
            new Map<String, Object>{ 'label' => 'Send request' }
        ),
        new Operation(
            LOOK,
            'setAfterSubmit',
            'Edit the completion experience',
            '',
            'mode title message autoRedirect redirectTo redirectUrl redirectDelay actionButton buttonLabel buttonGoesTo buttonUrl',
            new Map<String, Object>{
                'mode' => 'screen',
                'message' => 'Thank you.'
            }
        ),
        new Operation(
            LOOK,
            'setAvailability',
            'Set availability and response limits',
            '',
            'status opensAt closesAt responseCap closedMessage',
            new Map<String, Object>{
                'status' => 'closed',
                'closedMessage' => 'Registration is closed.'
            }
        ),
        new Operation(
            LOOK,
            'setSpamProtection',
            'Set the supported spam protection',
            'mode',
            '',
            new Map<String, Object>{ 'mode' => 'honeypot' }
        ),
        new Operation(
            MAPPING,
            'addMappingStep',
            'Add a step that creates or finds a record',
            'object operation fields',
            'match before',
            new Map<String, Object>{
                'object' => 'Contact',
                'operation' => 'create',
                'fields' => new List<Object>{
                    new Map<String, Object>{
                        'field' => 'LastName',
                        'source' => new Map<String, Object>{
                            'kind' => 'answer',
                            'elementKey' => 'el_last'
                        }
                    }
                }
            }
        ),
        new Operation(
            MAPPING,
            'updateMappingStep',
            'Edit an existing mapping step definition',
            'stepId',
            'object operation fields match',
            new Map<String, Object>{
                'stepId' => 'act_contact',
                'match' => new Map<String, Object>{ 'onMatch' => 'update' }
            }
        ),
        new Operation(
            MAPPING,
            'moveMappingStep',
            'Move a mapping step before another or to the end',
            'stepId',
            'before',
            new Map<String, Object>{
                'stepId' => 'act_contact',
                'before' => 'act_review'
            }
        ),
        new Operation(
            MAPPING,
            'removeMappingStep',
            'Remove an existing mapping step by ID',
            'stepId',
            '',
            new Map<String, Object>{ 'stepId' => 'act_contact' }
        )
    };

    public static Boolean supportsLayer(String layer) {
        return layer == STRUCTURE ||
            layer == TRANSLATIONS ||
            layer == RULES ||
            layer == LOOK ||
            layer == MAPPING;
    }

    private static List<String> splitFields(String fields) {
        return fields == '' ? new List<String>() : fields.split(' ');
    }

    public static Operation get(String name) {
        for (Operation operation : OPERATIONS) {
            if (operation.name.equals(name)) {
                return operation;
            }
        }
        return null;
    }

    /** Exports only operations shipped by this package version. */
    public static Map<String, Object> guide(String kind, String layer) {
        List<Object> entries = new List<Object>();
        for (Operation operation : OPERATIONS) {
            if (String.isBlank(layer) || operation.layer == layer) {
                entries.add(operation);
            }
        }
        Map<String, String> layouts = FinalAiThemeCatalog.layouts();
        layouts.put('splitHero:oneAtATime', 'Conversational');
        return new Map<String, Object>{
            'kind' => kind,
            'maxChanges' => MAX_CHANGES,
            'operations' => entries,
            'questionTypes' => FinalAiStructure.questionTypes(),
            'contentTypes' => FinalAiStructure.contentTypes(),
            'layouts' => layouts,
            'themes' => FinalAiThemeCatalog.galleryThemes(),
            'placement' => 'Use a stable ID or an exact, unique label. Leave before blank to place the item last.',
            'creation' => kind == FinalFormTypes.FORM
                ? 'A Form uses its Salesforce object as the starter. Use a field API name to add a question.'
                : 'Supply a name and choose a question type for unbound questions. The default starter template is blank.'
        };
    }
}
