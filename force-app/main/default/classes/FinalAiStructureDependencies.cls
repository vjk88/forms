/** Identifies references changed by structure edits without rewriting stored rules. */
public with sharing class FinalAiStructureDependencies {
    private static final Pattern MERGE_FIELD = Pattern.compile(
        '\\{!(el_[A-Za-z0-9_]+)\\}'
    );

    public class Problem {
        public String key;
        public String ownerId;
        public String elementId;
        public String message;
    }

    private class Reference {
        String ownerId;
        String elementId;
        String scope;
        String use;
        Boolean rule;

        Reference(
            String ownerId,
            String elementId,
            String scope,
            String use,
            Boolean rule
        ) {
            this.ownerId = ownerId;
            this.elementId = elementId;
            this.scope = scope;
            this.use = use;
            this.rule = rule;
        }
    }

    public class Snapshot {
        private Set<String> elements = new Set<String>();
        private Map<String, String> nodeScopes = new Map<String, String>();
        private List<Reference> references = new List<Reference>();

        public void recordChanges(
            Snapshot previous,
            Map<String, Integer> indices,
            Integer index
        ) {
            for (String id : previous.nodeScopes.keySet()) {
                if (
                    !nodeScopes.containsKey(id) ||
                    nodeScopes.get(id) != previous.nodeScopes.get(id)
                ) {
                    indices.put(id, index);
                }
            }
        }

        public Set<String> problemKeys() {
            Set<String> keys = new Set<String>();
            for (Problem problem : problems()) {
                keys.add(problem.key);
            }
            return keys;
        }

        public List<Problem> problems() {
            List<Problem> found = new List<Problem>();
            for (Reference ref : references) {
                String reason;
                if (ref.rule) {
                    reason = FinalSpecTransferValidator.elementReferenceProblem(
                        ref.elementId,
                        elements,
                        nodeScopes,
                        ref.scope
                    );
                } else if (!elements.contains(ref.elementId)) {
                    reason = 'The referenced question is missing.';
                }
                if (reason == null) {
                    continue;
                }
                Problem problem = new Problem();
                problem.ownerId = ref.ownerId;
                problem.elementId = ref.elementId;
                problem.key =
                    ref.ownerId +
                    ':' +
                    ref.elementId +
                    ':' +
                    ref.use +
                    ':' +
                    reason;
                problem.message =
                    ref.use +
                    ' on "' +
                    ref.ownerId +
                    '" uses "' +
                    ref.elementId +
                    '". ' +
                    reason +
                    ' Repair the reference in Studio before moving or removing the question.';
                found.add(problem);
            }
            return found;
        }

        private void add(
            String owner,
            String element,
            String scope,
            String use,
            Boolean rule
        ) {
            if (
                String.isNotBlank(element) &&
                !element.startsWith('record:') &&
                !element.startsWith('user:') &&
                !element.startsWith('$link.')
            ) {
                references.add(new Reference(owner, element, scope, use, rule));
            }
        }
    }

    public static Snapshot inspect(Map<String, Object> spec) {
        Snapshot result = new Snapshot();
        for (Object rawPage : items(spec.get('pages'))) {
            Map<String, Object> page = FinalMappingRules.asMap(rawPage);
            if (page == null) {
                continue;
            }
            String pageId = str(page.get('id'));
            result.nodeScopes.put(pageId, null);
            inspectRule(
                result,
                page.get('visibility'),
                pageId,
                null,
                'Visibility'
            );
            for (Object rawSection : items(page.get('sections'))) {
                Map<String, Object> section = FinalMappingRules.asMap(
                    rawSection
                );
                if (section == null) {
                    continue;
                }
                String sectionId = str(section.get('id'));
                String scope = section.get('repeat') == null ? null : sectionId;
                result.nodeScopes.put(sectionId, scope);
                inspectRule(
                    result,
                    section.get('visibility'),
                    sectionId,
                    scope,
                    'Visibility'
                );
                for (Object rawElement : items(section.get('elements'))) {
                    inspectElement(
                        result,
                        FinalMappingRules.asMap(rawElement),
                        scope
                    );
                }
            }
        }
        for (Map<String, Object> action : FinalMappingRules.actionsOf(spec)) {
            inspectMapping(result, action, str(action.get('id')));
        }
        Map<String, Object> settings = FinalMappingRules.asMap(
            spec.get('settings')
        );
        Map<String, Object> prefill = FinalMappingRules.asMap(
            settings?.get('prefill')
        );
        inspectAutofill(result, items(prefill?.get('autofillRules')));
        for (Map<String, Object> outcome : FinalOutcomes.listOf(spec)) {
            inspectRule(
                result,
                outcome.get('when'),
                str(outcome.get('id')),
                null,
                'After-submit outcome'
            );
        }
        for (Map<String, Object> ending : FinalTextAnswers.endingsOf(spec)) {
            for (String read : FinalTextAnswers.endingReads(ending)) {
                result.add(
                    str(ending.get('id')) ?? 'everyone',
                    read,
                    null,
                    'Thank-you text',
                    false
                );
            }
        }
        return result;
    }

    private static void inspectElement(
        Snapshot result,
        Map<String, Object> element,
        String scope
    ) {
        String id = str(element?.get('id'));
        if (String.isBlank(id)) {
            return;
        }
        result.elements.add(id);
        result.nodeScopes.put(id, scope);
        inspectRule(result, element.get('visibility'), id, scope, 'Visibility');
        for (Object rawEntry : items(element.get('validation'))) {
            Map<String, Object> entry = FinalMappingRules.asMap(rawEntry);
            result.add(
                id,
                str(entry?.get('compareTo')),
                scope,
                'Validation',
                true
            );
            inspectRule(
                result,
                entry?.get('when'),
                id,
                scope,
                'Conditional validation'
            );
        }
        if (FinalTextAnswers.isAnswerText(element)) {
            Map<String, Object> config = FinalMappingRules.asMap(
                element.get('config')
            );
            for (
                String read : FinalTextAnswers.readsOf(str(config?.get('html')))
            ) {
                result.add(id, read, null, 'Text', false);
            }
        }
        Object lookup = element.get('lookupConfig');
        if (lookup != null) {
            inspectExpressions(result, lookup, id, 'Lookup filter');
        }
    }

    private static void inspectRule(
        Snapshot result,
        Object value,
        String id,
        String scope,
        String use
    ) {
        Map<String, Object> rule = FinalMappingRules.asMap(value);
        for (Object rawRow : items(rule?.get('rules'))) {
            Map<String, Object> row = FinalMappingRules.asMap(rawRow);
            result.add(id, str(row?.get('source')), scope, use, true);
        }
    }

    private static void inspectAutofill(Snapshot result, List<Object> rules) {
        for (Object rawRule : rules) {
            Map<String, Object> rule = FinalMappingRules.asMap(rawRule);
            String id = str(rule?.get('id'));
            Map<String, Object> source = FinalMappingRules.asMap(
                rule?.get('source')
            );
            if (source?.get('type') == 'lookup') {
                result.add(
                    id,
                    str(source.get('elementId')),
                    null,
                    'Autofill lookup',
                    false
                );
            }
            for (Object rawMapping : items(rule?.get('mappings'))) {
                Map<String, Object> mapping = FinalMappingRules.asMap(
                    rawMapping
                );
                result.add(
                    id,
                    str(mapping?.get('to')),
                    null,
                    'Autofill mapping',
                    false
                );
            }
        }
    }

    private static void inspectMapping(
        Snapshot result,
        Map<String, Object> action,
        String id
    ) {
        for (Object rawField : items(action.get('fields'))) {
            Map<String, Object> field = FinalMappingRules.asMap(rawField);
            inspectMappingSource(result, field?.get('source'), id);
        }
        Map<String, Object> match = FinalMappingRules.asMap(
            action.get('match')
        );
        if (match != null) {
            inspectMappingSource(result, match.get('source'), id);
            inspectExpressions(
                result,
                match.get('filter'),
                id,
                'Mapping match filter'
            );
            readMergeFields(
                result,
                str(match.get('soql')),
                id,
                'Mapping match filter'
            );
        }
    }

    private static void inspectMappingSource(
        Snapshot result,
        Object raw,
        String id
    ) {
        Map<String, Object> source = FinalMappingRules.asMap(raw);
        if (source?.get('kind') == 'answer') {
            result.add(
                id,
                str(source.get('elementKey')),
                null,
                'Mapping step',
                false
            );
        }
        String ref = str(source?.get('ref'));
        if (
            source?.get('kind') == 'recordRef' &&
            ref != null &&
            ref.startsWith('answer:')
        ) {
            result.add(id, ref.substring(7), null, 'Mapping step', false);
        }
    }

    private static void inspectExpressions(
        Snapshot result,
        Object value,
        String id,
        String use
    ) {
        if (value instanceof List<Object>) {
            for (Object item : (List<Object>) value) {
                inspectExpressions(result, item, id, use);
            }
            return;
        }
        Map<String, Object> node = FinalMappingRules.asMap(value);
        if (node == null) {
            return;
        }
        String rowValue = str(node.get('value'));
        if (rowValue != null && rowValue.startsWith('$field.el_')) {
            result.add(id, rowValue.substring(7), null, use, false);
        }
        readMergeFields(result, str(node.get('soql')), id, use);
        for (Object child : node.values()) {
            if (
                child instanceof Map<String, Object> ||
                child instanceof List<Object>
            ) {
                inspectExpressions(result, child, id, use);
            }
        }
    }

    private static void readMergeFields(
        Snapshot result,
        String soql,
        String id,
        String use
    ) {
        if (String.isNotBlank(soql)) {
            Matcher fields = MERGE_FIELD.matcher(soql);
            while (fields.find()) {
                result.add(id, fields.group(1), null, use, false);
            }
        }
    }

    private static String str(Object value) {
        return value instanceof String ? (String) value : null;
    }

    private static List<Object> items(Object value) {
        return FinalMappingRules.asList(value);
    }
}
