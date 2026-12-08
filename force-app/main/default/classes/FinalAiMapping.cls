/** Applies the four Mapping changes to the draft spec without running a mapping. */
public with sharing class FinalAiMapping {
    private static final Set<String> OPERATIONS = new Set<String>{
        FinalMappingRules.OP_CREATE,
        FinalMappingRules.OP_FIND_OR_CREATE
    };
    private static final Set<String> ON_MATCH = new Set<String>{
        FinalMappingRules.ON_MATCH_REUSE,
        FinalMappingRules.ON_MATCH_UPDATE
    };
    private static final Set<String> MATCH_KEYS = new Set<String>{
        'onMatch',
        'filter',
        'filterMode',
        'soql'
    };
    private static final Set<String> FILTER_KEYS = new Set<String>{
        'logic',
        'rows',
        'customLogic'
    };
    private static final Set<String> ROW_KEYS = new Set<String>{
        'fieldPath',
        'operator',
        'value',
        'values'
    };
    private static final Set<String> FIELD_KEYS = new Set<String>{
        'field',
        'source',
        'writeOnMatch'
    };
    private static final Pattern CONDITION_NUMBER = Pattern.compile('[0-9]+');
    private static final String SOQL_LITERAL = '\\x27(?:\\\\.|[^\\x27\\\\])*\\x27';
    private static final Pattern SOQL_FIELD = Pattern.compile(
        '(?i)(?:^|[\\s(])([a-z_][a-z0-9_.]*)\\s*(?:!=|<>|<=|>=|=|<|>|\\b(?:LIKE|IN|NOT\\s+IN|INCLUDES|EXCLUDES)\\b)'
    );

    /**
     * Changes the mapping definition. The engine separately runs the same mapping checks as Publish.
     * @param spec Current form draft
     * @param kind Form kind returned by Describe form
     * @param operation Mapping change from the Change guide
     * @param change Arguments for this change
     * @return A plain-language summary including the stable mapping step ID
     */
    public static String apply(
        Map<String, Object> spec,
        String kind,
        String operation,
        Map<String, Object> change
    ) {
        if (
            !FinalFormTypes.SURVEY.equals(kind) &&
            !FinalFormTypes.FREEFORM.equals(kind)
        ) {
            throw refusal(
                'Mapping steps are available for Surveys and Freeforms. In a Form, bind each question to its Salesforce field.'
            );
        }
        List<Object> actions = writableActions(spec);
        if ('addMappingStep'.equals(operation)) {
            if (actions.size() >= FinalMappingRules.MAX_STEPS) {
                throw refusal(
                    'A form can have up to ' +
                        FinalMappingRules.MAX_STEPS +
                        ' mapping steps. Remove one before adding another.'
                );
            }
            String id = FinalSpecTransferValidator.freshId('act_');
            Map<String, Object> step = new Map<String, Object>{ 'id' => id };
            patchStep(step, change, true);
            place(actions, step, optionalBefore(change));
            return 'Added the ' +
                (String) step.get('object') +
                ' mapping step (' +
                id +
                ').';
        }

        String stepId = requiredText(change.get('stepId'), 'stepId');
        Integer index = findStep(actions, stepId);
        Map<String, Object> existing = FinalMappingRules.asMap(actions[index]);
        if ('updateMappingStep'.equals(operation)) {
            patchStep(existing, change, false);
            return 'Updated mapping step ' + stepId + '.';
        }
        if ('removeMappingStep'.equals(operation)) {
            actions.remove(index);
            return 'Removed mapping step ' + stepId + '.';
        }
        if ('moveMappingStep'.equals(operation)) {
            String before = optionalBefore(change);
            if (stepId.equals(before)) {
                return 'Mapping step ' + stepId + ' stayed in place.';
            }
            // Verify the anchor is present before taking the step out of the list.
            if (before != null) {
                findStep(actions, before);
            }
            actions.remove(index);
            place(actions, existing, before);
            return 'Moved mapping step ' + stepId + '.';
        }
        throw refusal('Choose a mapping operation from the Change guide.');
    }

    /** Stable IDs used by the engine to associate diagnostics with edits. */
    public static Set<String> stepIds(Map<String, Object> spec) {
        Set<String> ids = new Set<String>();
        for (Map<String, Object> step : FinalMappingRules.actionsOf(spec)) {
            String id = text(step.get('id'));
            if (String.isNotBlank(id)) {
                ids.add(id);
            }
        }
        return ids;
    }

    /** The displayed step number changes on reordering, so leave it out of comparisons. */
    public static String diagnosticKey(
        FinalMappingValidator.Diagnostic diagnostic
    ) {
        return JSON.serialize(
            new List<String>{
                diagnostic.severity,
                diagnostic.actionId,
                diagnostic.field,
                diagnostic.section,
                diagnostic.questionKey,
                diagnostic.text
            }
        );
    }

    /** Attribute an invalid step reference to the edit of either affected step. */
    public static Integer diagnosticChange(
        Map<String, Object> spec,
        FinalMappingValidator.Diagnostic problem,
        Map<String, Integer> changedSteps
    ) {
        Integer change = changedSteps.get(problem.actionId);
        if (problem.actionId == null || problem.field == null) {
            return change;
        }
        for (Map<String, Object> step : FinalMappingRules.actionsOf(spec)) {
            if (!problem.actionId.equals(text(step.get('id')))) {
                continue;
            }
            for (
                Object rawField : FinalMappingRules.asList(step.get('fields'))
            ) {
                Map<String, Object> field = FinalMappingRules.asMap(rawField);
                if (
                    !problem.field.equalsIgnoreCase(text(field?.get('field')))
                ) {
                    continue;
                }
                Map<String, Object> source = FinalMappingRules.asMap(
                    field.get('source')
                );
                String reference = text(source?.get('ref'));
                if (reference?.startsWith('action:') == true) {
                    Integer referencedChange = changedSteps.get(
                        reference.substring(7)
                    );
                    if (
                        referencedChange != null &&
                        (change == null ||
                        referencedChange > change)
                    ) {
                        change = referencedChange;
                    }
                }
            }
            break;
        }
        return change;
    }

    private static List<Object> writableActions(Map<String, Object> spec) {
        Object raw = spec.get('mapping');
        Map<String, Object> mapping;
        if (raw == null) {
            mapping = new Map<String, Object>();
            spec.put('mapping', mapping);
        } else {
            mapping = objectValue(raw, 'mapping');
        }
        if (mapping.get('actions') == null) {
            mapping.put('actions', new List<Object>());
        }
        return arrayValue(mapping.get('actions'), 'mapping.actions');
    }

    private static Integer findStep(List<Object> actions, String id) {
        for (Integer i = 0; i < actions.size(); i++) {
            Map<String, Object> step = FinalMappingRules.asMap(actions[i]);
            if (step != null && id.equals(text(step.get('id')))) {
                return i;
            }
        }
        throw refusal(
            'Mapping step ' +
                id +
                ' no longer exists. Use a step ID from Describe form.'
        );
    }

    private static String optionalBefore(Map<String, Object> change) {
        Object before = change.get('before');
        return before == null ? null : requiredText(before, 'before');
    }

    private static void place(
        List<Object> actions,
        Map<String, Object> step,
        String before
    ) {
        if (before == null) {
            actions.add(step);
        } else {
            actions.add(findStep(actions, before), step);
        }
    }

    private static void patchStep(
        Map<String, Object> step,
        Map<String, Object> change,
        Boolean adding
    ) {
        if (
            !adding &&
            !change.containsKey('object') &&
            !change.containsKey('operation') &&
            !change.containsKey('fields') &&
            !change.containsKey('match')
        ) {
            throw refusal('Supply at least one mapping property to change.');
        }
        if (adding || change.containsKey('object')) {
            step.put('object', requiredText(change.get('object'), 'object'));
        }
        String priorOperation = text(step.get('operation'));
        String operation = adding || change.containsKey('operation')
            ? requiredText(change.get('operation'), 'operation')
            : priorOperation;
        if (String.valueOf(operation).equalsIgnoreCase('update')) {
            throw refusal(
                'Standalone update is unavailable. Choose Create or Find or create only if creating a record is acceptable.'
            );
        }
        if (!OPERATIONS.contains(operation)) {
            throw refusal('Choose create or findOrCreate for operation.');
        }
        step.put('operation', operation);

        List<Object> fields = FinalMappingRules.asList(step.get('fields'));
        if (adding || change.containsKey('fields')) {
            fields = patchFields(
                fields,
                arrayValue(change.get('fields'), 'fields')
            );
        }
        if (FinalMappingRules.OP_CREATE.equals(operation)) {
            if (change.get('match') != null) {
                throw refusal(
                    'Search conditions apply to Find or create. Leave match out of a Create step.'
                );
            }
            if (change.containsKey('fields')) {
                rejectUpdateFlags(arrayValue(change.get('fields'), 'fields'));
                fields = clearUpdateFlags(fields);
            } else if (
                FinalMappingRules.OP_FIND_OR_CREATE.equals(priorOperation)
            ) {
                fields = clearUpdateFlags(fields);
            }
            step.remove('match');
        } else {
            Map<String, Object> matchInfo = foldMatch(
                FinalMappingRules.asMap(step.get('match'))
            );
            if (change.containsKey('match')) {
                patchMatch(
                    matchInfo,
                    objectValue(change.get('match'), 'match')
                );
            }
            String onMatch = text(matchInfo.get('onMatch'));
            if (!ON_MATCH.contains(onMatch)) {
                throw refusal(
                    'Choose reuse or update under match.onMatch to say what happens when a record is found.'
                );
            }
            if (FinalMappingRules.ON_MATCH_UPDATE.equals(onMatch)) {
                rejectMatchingFieldWrites(fields, matchInfo);
            } else if (change.containsKey('fields')) {
                rejectUpdateFlags(arrayValue(change.get('fields'), 'fields'));
                fields = clearUpdateFlags(fields);
            } else if (
                change.containsKey('match') &&
                FinalMappingRules.asMap(change.get('match'))
                    .containsKey('onMatch')
            ) {
                fields = clearUpdateFlags(fields);
            }
            step.put('match', matchInfo);
        }
        step.put('fields', fields);
    }

    private static List<Object> patchFields(
        List<Object> prior,
        List<Object> input
    ) {
        Map<String, Map<String, Object>> byApiName = new Map<String, Map<String, Object>>();
        for (Object raw : prior) {
            Map<String, Object> row = FinalMappingRules.asMap(raw);
            String fieldApi = row == null ? null : text(row.get('field'));
            if (String.isNotBlank(fieldApi)) {
                byApiName.put(fieldApi.toLowerCase(), row);
            }
        }
        List<Object> fields = new List<Object>();
        Set<String> seen = new Set<String>();
        for (Object raw : input) {
            Map<String, Object> patch = objectValue(raw, 'field assignment');
            allowOnly(patch, FIELD_KEYS, 'field assignment');
            String fieldApi = requiredText(patch.get('field'), 'field');
            String lookupKey = fieldApi.toLowerCase();
            if (!seen.add(lookupKey)) {
                throw refusal(
                    'Assign ' + fieldApi + ' only once in a mapping step.'
                );
            }
            Map<String, Object> existing = byApiName.get(lookupKey);
            Map<String, Object> field = existing == null
                ? new Map<String, Object>()
                : existing.clone();
            field.put('field', fieldApi);
            if (existing == null || patch.containsKey('source')) {
                Map<String, Object> source = objectValue(
                    patch.get('source'),
                    'source for ' + fieldApi
                );
                validateSource(source);
                field.put('source', source);
                field.remove('prefilled');
            }
            if (patch.containsKey('writeOnMatch')) {
                if (!(patch.get('writeOnMatch') instanceof Boolean)) {
                    throw refusal(
                        'Set writeOnMatch to true or false for ' +
                            fieldApi +
                            '.'
                    );
                }
                if (patch.get('writeOnMatch') == true) {
                    field.put('writeOnMatch', true);
                } else {
                    field.remove('writeOnMatch');
                }
            }
            fields.add(field);
        }
        return fields;
    }

    private static void validateSource(Map<String, Object> source) {
        String kind = requiredText(source.get('kind'), 'source.kind');
        if ('answer'.equals(kind)) {
            allowOnly(
                source,
                new Set<String>{ 'kind', 'elementKey', 'part' },
                'answer source'
            );
            requiredText(source.get('elementKey'), 'answer question ID');
            if (source.get('part') != null) {
                requiredText(source.get('part'), 'address part');
            }
        } else if ('literal'.equals(kind)) {
            allowOnly(
                source,
                new Set<String>{ 'kind', 'value' },
                'fixed source'
            );
            if (
                !source.containsKey('value') ||
                source.get('value') instanceof Map<String, Object>
            ) {
                throw refusal('Supply the fixed value for a literal source.');
            }
        } else if ('recordRef'.equals(kind)) {
            allowOnly(
                source,
                new Set<String>{ 'kind', 'ref' },
                'record reference'
            );
            String ref = requiredText(source.get('ref'), 'record reference');
            if ('link'.equals(ref)) {
                throw refusal(
                    'A personalized link can be used in a search condition, but it can’t be written as a record reference.'
                );
            }
            if (
                (!ref.startsWith('action:') && !ref.startsWith('answer:')) ||
                String.isBlank(ref.substringAfter(':'))
            ) {
                throw refusal(
                    'Point a record reference at an earlier step with action:<step ID> or a lookup question with answer:<question ID>.'
                );
            }
        } else {
            throw refusal(
                'Choose answer, literal or recordRef for source.kind.'
            );
        }
    }

    private static void patchMatch(
        Map<String, Object> matchInfo,
        Map<String, Object> patch
    ) {
        allowOnly(patch, MATCH_KEYS, 'match');
        if (patch.containsKey('onMatch')) {
            matchInfo.put(
                'onMatch',
                requiredText(patch.get('onMatch'), 'match.onMatch')
            );
        }
        if (patch.containsKey('filterMode')) {
            String mode = text(patch.get('filterMode'));
            if (patch.get('filterMode') == null || 'rows'.equals(mode)) {
                matchInfo.remove('filterMode');
            } else if ('soql'.equals(mode)) {
                matchInfo.put('filterMode', mode);
            } else {
                throw refusal('Choose rows or soql for match.filterMode.');
            }
        }
        if (patch.containsKey('soql')) {
            if (patch.get('soql') == null) {
                matchInfo.remove('soql');
            } else {
                if (!(patch.get('soql') instanceof String)) {
                    throw refusal(
                        'Enter typed conditions as text in match.soql.'
                    );
                }
                matchInfo.put('soql', patch.get('soql'));
            }
        }
        if (patch.containsKey('filter')) {
            if (patch.get('filter') == null) {
                matchInfo.remove('filter');
            } else {
                Map<String, Object> filter = objectValue(
                    patch.get('filter'),
                    'match.filter'
                );
                validateFilter(filter);
                matchInfo.put('filter', filter);
            }
        }
    }

    private static void validateFilter(Map<String, Object> filter) {
        allowOnly(filter, FILTER_KEYS, 'condition builder');
        String logic = requiredText(filter.get('logic'), 'filter.logic');
        if (!new Set<String>{ 'all', 'any', 'custom' }.contains(logic)) {
            throw refusal('Choose all, any or custom for filter.logic.');
        }
        if ('custom'.equals(logic)) {
            requiredText(filter.get('customLogic'), 'filter.customLogic');
        }
        for (Object raw : arrayValue(filter.get('rows'), 'filter.rows')) {
            Map<String, Object> row = objectValue(raw, 'condition');
            allowOnly(row, ROW_KEYS, 'condition');
            requiredText(row.get('fieldPath'), 'condition fieldPath');
            requiredText(row.get('operator'), 'condition operator');
            if (row.get('values') != null) {
                arrayValue(row.get('values'), 'condition values');
            }
        }
    }

    /** Mirrors the Studio migration when this step is edited. Move and remove never call it. */
    @TestVisible
    private static Map<String, Object> foldMatch(Map<String, Object> previous) {
        Map<String, Object> matchInfo = previous == null
            ? new Map<String, Object>()
            : previous.clone();
        Map<String, Object> source = FinalMappingRules.asMap(
            matchInfo.remove('source')
        );
        String field = text(matchInfo.remove('field'));
        matchInfo.remove('prefillDeclined');
        String answer = source != null &&
            'answer'.equals(text(source.get('kind')))
            ? text(source.get('elementKey'))
            : null;
        if (String.isBlank(field) || String.isBlank(answer)) {
            return matchInfo;
        }
        if ('soql'.equals(text(matchInfo.get('filterMode')))) {
            String oldClause = text(matchInfo.get('soql'));
            String equality = field + ' = {!' + answer + '}';
            matchInfo.put(
                'soql',
                String.isBlank(oldClause)
                    ? equality
                    : equality + ' AND (' + oldClause.trim() + ')'
            );
            return matchInfo;
        }
        Map<String, Object> priorFilter = FinalMappingRules.asMap(
            matchInfo.get('filter')
        );
        Map<String, Object> filter = priorFilter == null
            ? new Map<String, Object>()
            : priorFilter.clone();
        List<Object> oldRows = FinalMappingRules.asList(filter.get('rows'));
        String logic = text(filter.get('logic'));
        String customLogic = text(filter.get('customLogic'));
        if ('custom'.equals(logic) && String.isNotBlank(customLogic)) {
            customLogic = '1 AND (' + bumpConditionNumbers(customLogic) + ')';
        } else if ('any'.equals(logic) && !oldRows.isEmpty()) {
            List<String> numbers = new List<String>();
            for (Integer i = 0; i < oldRows.size(); i++) {
                numbers.add(String.valueOf(i + 2));
            }
            logic = 'custom';
            customLogic = '1 AND (' + String.join(numbers, ' OR ') + ')';
        }
        List<Object> rows = new List<Object>{
            new Map<String, Object>{
                'fieldPath' => field,
                'operator' => 'eq',
                'value' => '$field.' + answer
            }
        };
        rows.addAll(oldRows);
        filter.put('logic', String.isBlank(logic) ? 'all' : logic);
        filter.put(
            'customLogic',
            String.isBlank(customLogic) ? null : customLogic
        );
        filter.put('rows', rows);
        matchInfo.put('filter', filter);
        return matchInfo;
    }

    private static String bumpConditionNumbers(String logic) {
        Matcher numbers = CONDITION_NUMBER.matcher(logic);
        Integer previousEnd = 0;
        List<String> parts = new List<String>();
        while (numbers.find()) {
            String token = numbers.group();
            if (token.length() > 8) {
                throw refusal(
                    'Fix the invalid condition number in the mapping search before editing this step.'
                );
            }
            parts.add(logic.substring(previousEnd, numbers.start()));
            parts.add(String.valueOf(Integer.valueOf(token) + 1));
            previousEnd = numbers.end();
        }
        parts.add(logic.substring(previousEnd));
        return String.join(parts, '');
    }

    private static void rejectUpdateFlags(List<Object> fields) {
        for (Object raw : fields) {
            Map<String, Object> field = FinalMappingRules.asMap(raw);
            if (field != null && field.get('writeOnMatch') == true) {
                throw refusal(
                    'Choose match.onMatch update before setting writeOnMatch on ' +
                        text(field.get('field')) +
                        '.'
                );
            }
        }
    }

    private static List<Object> clearUpdateFlags(List<Object> fields) {
        List<Object> copied = new List<Object>();
        for (Object raw : fields) {
            Map<String, Object> field = FinalMappingRules.asMap(raw);
            if (field != null && field.containsKey('writeOnMatch')) {
                field = field.clone();
                field.remove('writeOnMatch');
                copied.add(field);
            } else {
                copied.add(raw);
            }
        }
        return copied;
    }

    private static void rejectMatchingFieldWrites(
        List<Object> fields,
        Map<String, Object> matchInfo
    ) {
        Set<String> updateTargets = new Set<String>();
        for (Object raw : fields) {
            Map<String, Object> field = FinalMappingRules.asMap(raw);
            if (
                field != null &&
                field.get('writeOnMatch') == true &&
                String.isNotBlank(text(field.get('field')))
            ) {
                updateTargets.add(text(field.get('field')).toLowerCase());
            }
        }
        if (updateTargets.isEmpty()) {
            return;
        }
        if ('soql'.equals(text(matchInfo.get('filterMode')))) {
            String typed = text(matchInfo.get('soql'));
            if (String.isNotBlank(typed)) {
                // Inspect field names without executing the typed search or reading any records.
                Matcher terms = SOQL_FIELD.matcher(
                    typed.replaceAll(SOQL_LITERAL, ' ')
                );
                while (terms.find()) {
                    blockMatchingField(terms.group(1), updateTargets);
                }
            }
        } else {
            Map<String, Object> filter = FinalMappingRules.asMap(
                matchInfo.get('filter')
            );
            for (
                Object raw : FinalMappingRules.asList(
                    filter == null ? null : filter.get('rows')
                )
            ) {
                Map<String, Object> row = FinalMappingRules.asMap(raw);
                if (row != null) {
                    blockMatchingField(
                        text(row.get('fieldPath')),
                        updateTargets
                    );
                }
            }
        }
    }

    private static void blockMatchingField(
        String api,
        Set<String> updateTargets
    ) {
        if (
            String.isNotBlank(api) && updateTargets.contains(api.toLowerCase())
        ) {
            throw refusal(
                'Remove writeOnMatch from ' +
                    api +
                    '. A field used to find a record can’t be overwritten when it is found.'
            );
        }
    }

    private static void allowOnly(
        Map<String, Object> values,
        Set<String> allowed,
        String name
    ) {
        for (String key : values.keySet()) {
            if (!allowed.contains(key)) {
                throw refusal(
                    '“' + key + '” is not a supported ' + name + ' field.'
                );
            }
        }
    }

    private static Map<String, Object> objectValue(Object value, String key) {
        Map<String, Object> result = FinalMappingRules.asMap(value);
        if (result == null) {
            throw refusal('Supply a JSON object for ' + key + '.');
        }
        return result;
    }

    private static List<Object> arrayValue(Object value, String key) {
        if (!(value instanceof List<Object>)) {
            throw refusal('Supply a JSON array for ' + key + '.');
        }
        return (List<Object>) value;
    }

    private static String requiredText(Object value, String key) {
        String result = text(value);
        if (String.isBlank(result)) {
            throw refusal('Supply text for ' + key + '.');
        }
        return result.trim();
    }

    private static String text(Object value) {
        return value instanceof String ? (String) value : null;
    }

    private static FinalAiChangeCatalog.RefusalException refusal(
        String message
    ) {
        return new FinalAiChangeCatalog.RefusalException(message);
    }
}
