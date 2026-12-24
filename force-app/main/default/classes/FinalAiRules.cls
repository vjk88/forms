/** Narrow authoring patches for visibility, validation and Autofill. */
public with sharing class FinalAiRules {
    private static final Set<String> OPERATORS = new Set<String>{
        'equals',
        'notEquals',
        'contains',
        'greaterThan',
        'lessThan',
        'isBlank',
        'isNotBlank'
    };
    private static final Set<String> ACTIONS = new Set<String>{
        'show',
        'hide'
    };
    private static final Set<String> LOGIC = new Set<String>{
        'all',
        'any',
        'custom'
    };
    private static final Set<String> TARGETS = new Set<String>{
        'page',
        'section',
        'question'
    };
    private static final Set<String> VALIDATION_TYPES = new Set<String>{
        'required',
        'pattern',
        'range',
        'custom'
    };
    private static final Set<String> NUMBER_TYPES = new Set<String>{
        'number',
        'currency',
        'percent',
        'rating',
        'nps',
        'scale'
    };
    private static final Pattern CONDITION_TOKEN = Pattern.compile(
        '[0-9]+|AND|OR|NOT|[()]'
    );
    private static final Map<String, String> PATTERNS = new Map<String, String>{
        'email' => '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$',
        'phone' => '^[+()\\-.\\s\\d]{7,20}$',
        'url' => '^(https?://)?[\\w.-]+\\.[A-Za-z]{2,}([/?#].*)?$'
    };

    public static String apply(
        Map<String, Object> spec,
        String contextObject,
        String operation,
        Map<String, Object> change
    ) {
        if (operation.endsWith('AutofillRule')) {
            return editAutofill(spec, operation, change);
        }
        if (operation.endsWith('Visibility')) {
            String targetKind = choice(
                change.get('targetType'),
                TARGETS,
                'targetType'
            );
            Map<String, Object> node = FinalAiStructure.selectTarget(
                spec,
                targetKind,
                requiredText(change.get('target'), 'target')
            );
            if (operation == 'clearVisibility') {
                node.remove('visibility');
                return 'Cleared visibility for ' + node.get('id') + '.';
            }
            Map<String, Object> visibility = requiredMap(
                change.get('visibility'),
                'visibility'
            );
            validateVisibility(
                visibility,
                new RuleContext(spec, contextObject),
                (String) node.get('id')
            );
            node.put('visibility', visibility);
            return 'Set visibility for ' + node.get('id') + '.';
        }

        Map<String, Object> question = FinalAiStructure.selectTarget(
            spec,
            'question',
            requiredText(change.get('question'), 'question')
        );
        List<Object> entries = FinalMappingRules.asList(
            question.get('validation')
        );
        if (operation == 'removeValidation') {
            String id = requiredText(change.get('ruleId'), 'ruleId');
            entries.remove(indexOf(entries, id, 'validation rule'));
            syncRequired(question, entries);
            return 'Removed validation rule ' + id + '.';
        }

        Map<String, Object> entry = requiredMap(
            change.get('validation'),
            'validation'
        );
        validateEntry(entry, new RuleContext(spec, contextObject), question);
        if (
            entry.get('type') == 'required' &&
            entry.get('when') == null &&
            hasRequired(entries)
        ) {
            throw refusal(
                'This question already has an unconditional required rule. Remove it before replacing it.'
            );
        }
        String newId = FinalAiTranslationSpec.mintRuleId();
        entry.put('id', newId);
        entries.add(entry);
        syncRequired(question, entries);
        return 'Added validation rule ' +
            newId +
            ' to ' +
            question.get('id') +
            '.';
    }

    private class RuleContext {
        private Map<String, Map<String, Object>> elements = new Map<String, Map<String, Object>>();
        private Map<String, String> scope = new Map<String, String>();
        private String recordObject;

        RuleContext(Map<String, Object> spec, String formObject) {
            Map<String, Object> form = FinalMappingRules.asMap(
                spec.get('form')
            );
            recordObject = (String) form?.get('targetObject');
            if (String.isBlank(recordObject) && form?.get('type') == 'form') {
                recordObject = formObject;
            }
            for (Object item : FinalMappingRules.asList(spec.get('pages'))) {
                Map<String, Object> page = FinalMappingRules.asMap(item);
                for (
                    Object raw : FinalMappingRules.asList(page?.get('sections'))
                ) {
                    Map<String, Object> section = FinalMappingRules.asMap(raw);
                    String sectionId = (String) section?.get('id');
                    String repeat = section?.get('repeat') == null ||
                        section.get('repeat') == false
                        ? null
                        : sectionId;
                    if (repeat != null) {
                        scope.put(sectionId, repeat);
                    }
                    for (
                        Object rawElement : FinalMappingRules.asList(
                            section?.get('elements')
                        )
                    ) {
                        Map<String, Object> element = FinalMappingRules.asMap(
                            rawElement
                        );
                        String id = (String) element?.get('id');
                        if (String.isNotBlank(id)) {
                            elements.put(id, element);
                            if (repeat != null) {
                                scope.put(id, repeat);
                            }
                        }
                    }
                }
            }
        }

        String sourceType(String source, String host, Boolean contextAllowed) {
            if (
                contextAllowed &&
                (source.startsWith('record:') || source.startsWith('user:'))
            ) {
                Boolean record = source.startsWith('record:');
                String path = source.substringAfter(':');
                String objectName = record ? recordObject : 'User';
                if (record) {
                    FinalSpecDescribeValidator.validateRecordSource(
                        source,
                        recordObject
                    );
                } else if (
                    path.contains('.') &&
                    !new Set<String>{ 'Profile.Name', 'UserRole.Name' }
                        .contains(path)
                ) {
                    throw refusal(
                        'Choose a User field or one of Studio’s profile and role fields.'
                    );
                }
                Schema.DescribeFieldResult field = FinalLookupService.fieldAt(
                    objectName,
                    path
                );
                if (field == null || !field.isAccessible()) {
                    throw refusal(
                        'This condition references an unavailable field: ' +
                            path +
                            '.'
                    );
                }
                return FinalStudioController.inputTypeOf(field.getType()) ??
                    'text';
            }
            String problem = FinalSpecTransferValidator.elementReferenceProblem(
                source,
                elements.keySet(),
                scope,
                scope.get(host)
            );
            if (problem != null) {
                throw refusal(problem);
            }
            return elementType(elements.get(source));
        }
    }

    private static String elementType(Map<String, Object> element) {
        Map<String, Object> config = FinalMappingRules.asMap(
            element.get('config')
        );
        return (String) (config?.get('inputType') ?? element.get('type'));
    }

    private static void validateVisibility(
        Map<String, Object> value,
        RuleContext context,
        String host
    ) {
        allowOnly(
            value,
            new Set<String>{ 'action', 'logic', 'customLogic', 'rules' }
        );
        choice(value.get('action'), ACTIONS, 'visibility.action');
        String logic = choice(value.get('logic'), LOGIC, 'visibility.logic');
        List<Object> rows = requiredList(
            value.get('rules'),
            'visibility.rules'
        );
        if (rows.isEmpty()) {
            throw refusal('Add at least one visibility condition.');
        }
        for (Object raw : rows) {
            Map<String, Object> row = requiredMap(raw, 'visibility condition');
            allowOnly(row, new Set<String>{ 'source', 'operator', 'value' });
            String source = requiredText(row.get('source'), 'condition source');
            String operator = choice(
                row.get('operator'),
                OPERATORS,
                'condition operator'
            );
            String inputType = context.sourceType(source, host, true);
            if (operator != 'isBlank' && operator != 'isNotBlank') {
                validateOperand(row.get('value'), inputType, operator);
            }
        }
        if (logic == 'custom') {
            validateCustomLogic(
                requiredText(value.get('customLogic'), 'customLogic'),
                rows.size()
            );
        }
    }

    private static void validateOperand(
        Object value,
        String inputType,
        String operator
    ) {
        if (
            value == null ||
            value instanceof Map<String, Object> ||
            value instanceof List<Object>
        ) {
            throw refusal('Supply a single value for ' + operator + '.');
        }
        if (inputType == 'date' || inputType == 'datetime') {
            try {
                String isoDate = requiredText(value, 'date condition value');
                if (
                    !Pattern.matches(
                        '[0-9]{4}-[0-9]{2}-[0-9]{2}([T ].+)?',
                        isoDate
                    )
                ) {
                    throw refusal('Use an ISO date for this condition.');
                }
                if (isoDate.length() == 10) {
                    Date.valueOf(isoDate);
                } else {
                    JSON.deserialize(
                        JSON.serialize(isoDate.replace(' ', 'T')),
                        Datetime.class
                    );
                }
            } catch (TypeException e) {
                throw refusal('Use a valid ISO date for this condition.');
            } catch (JSONException e) {
                throw refusal(
                    'Use a valid ISO date and time for this condition.'
                );
            }
        } else if (
            NUMBER_TYPES.contains(inputType) ||
            operator == 'greaterThan' ||
            operator == 'lessThan'
        ) {
            numeric(value, 'condition value');
        } else if (inputType == 'checkbox' && !(value instanceof Boolean)) {
            throw refusal('Use true or false when comparing a checkbox.');
        }
    }

    /** Whether logic like "1 AND (2 OR 3)" works with this many conditions. */
    public static Boolean isCustomLogic(String expression, Integer count) {
        if (String.isBlank(expression)) {
            return false;
        }
        try {
            validateCustomLogic(expression, count);
            return true;
        } catch (FinalAiChangeCatalog.RefusalException e) {
            return false;
        }
    }

    private static void validateCustomLogic(String expression, Integer count) {
        String source = expression.toUpperCase();
        Matcher tokens = CONDITION_TOKEN.matcher(source);
        Boolean needsOperand = true;
        Integer balance = 0;
        Integer previousEnd = 0;
        while (tokens.find()) {
            if (
                String.isNotBlank(source.substring(previousEnd, tokens.start()))
            ) {
                throw refusal(
                    'Custom logic uses only condition numbers, AND, OR, NOT and parentheses.'
                );
            }
            previousEnd = tokens.end();
            String token = tokens.group();
            if (needsOperand) {
                if (token == '(') {
                    balance++;
                } else if (token != 'NOT') {
                    if (
                        !Pattern.matches('[0-9]+', token) || token.length() > 6
                    ) {
                        throw refusal(
                            'A condition number is missing in custom logic.'
                        );
                    }
                    Integer index = Integer.valueOf(token);
                    if (index < 1 || index > count) {
                        throw refusal(
                            'Condition ' +
                                index +
                                ' does not exist in this rule.'
                        );
                    }
                    needsOperand = false;
                }
            } else if (token == ')') {
                balance--;
                if (balance < 0) {
                    throw refusal(
                        'Close only parentheses already opened in custom logic.'
                    );
                }
            } else if (token == 'AND' || token == 'OR') {
                needsOperand = true;
            } else {
                throw refusal(
                    'Put AND or OR between conditions in custom logic.'
                );
            }
        }
        if (
            needsOperand ||
            balance != 0 ||
            String.isNotBlank(source.substring(previousEnd))
        ) {
            throw refusal(
                'Finish the custom logic using complete conditions and matching parentheses.'
            );
        }
    }

    private static void validateEntry(
        Map<String, Object> entry,
        RuleContext context,
        Map<String, Object> question
    ) {
        allowOnly(
            entry,
            new Set<String>{
                'type',
                'message',
                'when',
                'preset',
                'pattern',
                'minLen',
                'maxLen',
                'min',
                'max',
                'compareTo',
                'operator'
            }
        );
        String type = choice(
            entry.get('type'),
            VALIDATION_TYPES,
            'validation.type'
        );
        String host = (String) question.get('id');
        if (entry.get('when') != null) {
            validateVisibility(
                requiredMap(entry.get('when'), 'validation.when'),
                context,
                host
            );
        }
        if (
            entry.containsKey('message') &&
            entry.get('message') != null &&
            !(entry.get('message') instanceof String)
        ) {
            throw refusal('Validation message must be text.');
        }
        if (type == 'pattern') {
            setPattern(entry);
        } else if (type == 'range') {
            Decimal lower = entry.get('min') == null
                ? null
                : numeric(entry.get('min'), 'min');
            Decimal upper = entry.get('max') == null
                ? null
                : numeric(entry.get('max'), 'max');
            if (
                (lower == null && upper == null) ||
                (lower != null &&
                upper != null &&
                lower > upper)
            ) {
                throw refusal(
                    'Supply at least one range boundary and keep min at or below max.'
                );
            }
        } else if (type == 'custom') {
            String other = requiredText(entry.get('compareTo'), 'compareTo');
            if (other.equals(host)) {
                throw refusal('Choose another answer for this comparison.');
            }
            context.sourceType(other, host, false);
            if (entry.containsKey('operator')) {
                choice(entry.get('operator'), OPERATORS, 'validation operator');
            }
        }
    }

    private static void setPattern(Map<String, Object> entry) {
        String regexText;
        String preset = (String) entry.get('preset');
        if (preset == 'length') {
            Integer low = entry.get('minLen') == null
                ? 0
                : FinalPublishWarnings.wholeOrNull(entry.get('minLen'));
            Integer high = entry.get('maxLen') == null
                ? 255
                : FinalPublishWarnings.wholeOrNull(entry.get('maxLen'));
            if (
                low == null ||
                high == null ||
                low < 0 ||
                high < low ||
                high > 10000
            ) {
                throw refusal('Enter a valid minimum and maximum text length.');
            }
            regexText = '^[\\s\\S]{' + low + ',' + high + '}$';
            entry.put('minLen', low);
            entry.put('maxLen', high);
        } else if (String.isNotBlank(preset)) {
            regexText = PATTERNS.get(preset);
            if (regexText == null) {
                throw refusal(
                    'Choose the email, phone, URL or length pattern preset.'
                );
            }
        } else {
            regexText = requiredText(
                entry.get('pattern'),
                'validation.pattern'
            );
        }
        try {
            Pattern.compile(regexText);
        } catch (Exception e) {
            throw refusal('The validation pattern is malformed.');
        }
        entry.put('pattern', regexText);
    }

    private static Boolean hasRequired(List<Object> entries) {
        for (Object value : entries) {
            Map<String, Object> entry = FinalMappingRules.asMap(value);
            if (entry?.get('type') == 'required' && entry.get('when') == null) {
                return true;
            }
        }
        return false;
    }

    private static void syncRequired(
        Map<String, Object> question,
        List<Object> entries
    ) {
        question.put('validation', entries);
        question.put('required', hasRequired(entries));
    }

    private static String editAutofill(
        Map<String, Object> spec,
        String operation,
        Map<String, Object> change
    ) {
        Map<String, Object> prefill = autofillSettings(
            spec,
            operation == 'addAutofillRule'
        );
        if (prefill == null) {
            throw refusal('There are no Autofill rules on this form.');
        }
        List<Object> rules = FinalMappingRules.asList(
            prefill.get('autofillRules')
        );
        if (operation == 'removeAutofillRule') {
            String id = requiredText(change.get('ruleId'), 'ruleId');
            rules.remove(indexOf(rules, id, 'Autofill rule'));
            return 'Removed Autofill rule ' + id + '.';
        }
        Boolean adding = operation == 'addAutofillRule';
        Map<String, Object> rule;
        if (adding) {
            rule = new Map<String, Object>{
                'id' => FinalSpecTransferValidator.freshId('af_'),
                'name' => '',
                'enabled' => true,
                'policy' => 'preserveEdits',
                'mappings' => new List<Object>()
            };
            rules.add(rule);
        } else {
            String id = requiredText(change.get('ruleId'), 'ruleId');
            rule = FinalMappingRules.asMap(
                rules[indexOf(rules, id, 'Autofill rule')]
            );
        }
        if (change.containsKey('name')) {
            Object name = change.get('name');
            if (!(name instanceof String)) {
                throw refusal('Autofill rule name must be text.');
            }
            rule.put('name', name);
        }
        if (change.containsKey('enabled')) {
            rule.put('enabled', flag(change.get('enabled'), 'enabled'));
        }
        if (change.containsKey('policy')) {
            rule.put(
                'policy',
                choice(
                    change.get('policy'),
                    new Set<String>{ 'preserveEdits', 'alwaysReplace' },
                    'Autofill policy'
                )
            );
        }
        if (change.containsKey('source')) {
            Map<String, Object> patch = requiredMap(
                change.get('source'),
                'Autofill source'
            );
            Map<String, Object> old = FinalMappingRules.asMap(
                rule.get('source')
            );
            String type = choice(
                patch.get('type') ?? old?.get('type'),
                new Set<String>{ 'link', 'lookup', 'user' },
                'Autofill source type'
            );
            Set<String> fields = new Set<String>{ 'type' };
            if (type == 'link') {
                fields.add('objectApiName');
            } else if (type == 'lookup') {
                fields.add('elementId');
            }
            allowOnly(patch, fields);
            Map<String, Object> updated = old?.get('type') == type
                ? old
                : new Map<String, Object>();
            updated.putAll(patch);
            updated.put('type', type);
            if (type == 'link') {
                requiredText(
                    updated.get('objectApiName'),
                    'Autofill link object'
                );
            } else if (type == 'lookup') {
                requiredText(
                    updated.get('elementId'),
                    'Autofill lookup element ID'
                );
            }
            rule.put('source', updated);
        }
        if (change.containsKey('mappings')) {
            List<Object> prior = FinalMappingRules.asList(rule.get('mappings'));
            rule.put(
                'mappings',
                editMappings(
                    prior,
                    requiredList(change.get('mappings'), 'mappings')
                )
            );
        }
        if (!prefill.containsKey('rulesVersion')) {
            prefill.put('rulesVersion', 1);
        }
        prefill.put('autofillRules', rules);
        return (adding ? 'Added' : 'Updated') +
            ' Autofill rule ' +
            rule.get('id') +
            '.';
    }

    private static List<Object> editMappings(
        List<Object> known,
        List<Object> requested
    ) {
        List<Object> updated = new List<Object>();
        Set<String> usedIds = new Set<String>();
        for (Object raw : requested) {
            Map<String, Object> patch = requiredMap(raw, 'Autofill mapping');
            allowOnly(
                patch,
                new Set<String>{ 'id', 'from', 'to', 'guestAllowed' }
            );
            Map<String, Object> row;
            if (patch.containsKey('id')) {
                String id = requiredText(
                    patch.get('id'),
                    'Autofill mapping ID'
                );
                row = FinalMappingRules.asMap(
                        known[indexOf(known, id, 'Autofill mapping')]
                    )
                    .clone();
            } else {
                row = new Map<String, Object>{
                    'id' => FinalSpecTransferValidator.freshId('afm_'),
                    'guestAllowed' => false
                };
            }
            row.putAll(patch);
            String id = (String) row.get('id');
            if (usedIds.contains(id)) {
                throw refusal(
                    'Autofill mapping ' + id + ' appears more than once.'
                );
            }
            usedIds.add(id);
            requiredText(row.get('from'), 'Autofill source field');
            requiredText(row.get('to'), 'Autofill destination element ID');
            if (row.containsKey('guestAllowed')) {
                flag(row.get('guestAllowed'), 'guestAllowed');
            }
            updated.add(row);
        }
        return updated;
    }

    private static Map<String, Object> autofillSettings(
        Map<String, Object> spec,
        Boolean create
    ) {
        Map<String, Object> settings = FinalMappingRules.asMap(
            spec.get('settings')
        );
        if (settings == null && create) {
            settings = new Map<String, Object>();
            spec.put('settings', settings);
        }
        Map<String, Object> prefill = FinalMappingRules.asMap(
            settings?.get('prefill')
        );
        if (prefill == null && create) {
            prefill = new Map<String, Object>();
            settings.put('prefill', prefill);
        }
        return prefill;
    }

    public static Set<String> autofillIds(Map<String, Object> spec) {
        Set<String> ids = new Set<String>();
        Map<String, Object> prefill = autofillSettings(spec, false);
        for (
            Object raw : FinalMappingRules.asList(prefill?.get('autofillRules'))
        ) {
            Map<String, Object> row = FinalMappingRules.asMap(raw);
            if (row?.get('id') instanceof String) {
                ids.add((String) row.get('id'));
            }
        }
        return ids;
    }

    public static String diagnosticKey(
        FinalAutofillValidator.Diagnostic diagnostic
    ) {
        return JSON.serialize(
            new List<String>{
                diagnostic.code,
                diagnostic.ruleId,
                diagnostic.mappingId,
                diagnostic.message
            }
        );
    }

    private static Integer indexOf(
        List<Object> entries,
        String id,
        String item
    ) {
        for (Integer i = 0; i < entries.size(); i++) {
            Map<String, Object> candidate = FinalMappingRules.asMap(entries[i]);
            if (id.equals((String) candidate?.get('id'))) {
                return i;
            }
        }
        throw refusal(
            'The ' +
                item +
                ' "' +
                id +
                '" was not found. Read the current form in Describe form.'
        );
    }

    private static String requiredText(Object value, String field) {
        if (!(value instanceof String) || String.isBlank((String) value)) {
            throw refusal('Supply text for ' + field + '.');
        }
        return (String) value;
    }

    private static Map<String, Object> requiredMap(Object value, String field) {
        Map<String, Object> result = FinalMappingRules.asMap(value);
        if (result == null) {
            throw refusal('Supply a JSON object for ' + field + '.');
        }
        return result;
    }

    private static List<Object> requiredList(Object value, String field) {
        if (!(value instanceof List<Object>)) {
            throw refusal('Supply a JSON list for ' + field + '.');
        }
        return (List<Object>) value;
    }

    private static Decimal numeric(Object value, String field) {
        try {
            return Decimal.valueOf(String.valueOf(value).trim());
        } catch (TypeException e) {
            throw refusal('Supply a number for ' + field + '.');
        }
    }

    private static String choice(
        Object raw,
        Set<String> options,
        String field
    ) {
        String value = requiredText(raw, field);
        if (!options.contains(value)) {
            throw refusal(
                'Choose a supported value for ' +
                    field +
                    ': ' +
                    String.join(new List<String>(options), ', ') +
                    '.'
            );
        }
        return value;
    }

    private static Boolean flag(Object value, String field) {
        if (!(value instanceof Boolean)) {
            throw refusal(field + ' must be true or false.');
        }
        return (Boolean) value;
    }

    private static void allowOnly(Map<String, Object> value, Set<String> keys) {
        for (String name : value.keySet()) {
            if (!keys.contains(name)) {
                throw refusal('"' + name + '" is not supported in this rule.');
            }
        }
    }

    private static FinalAiChangeCatalog.RefusalException refusal(
        String message
    ) {
        return new FinalAiChangeCatalog.RefusalException(message);
    }
}
