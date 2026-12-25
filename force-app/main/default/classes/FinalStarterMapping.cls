/**
 * Fits a starter's suggested Salesforce steps to this org and this person
 * (FREEFORM_SPEC F3). A step or row the org can't take is left out, so a new
 * draft never opens with a broken one. Describe only: no queries, no DML.
 * Publish still checks everything (FinalMappingValidator).
 */
public with sharing class FinalStarterMapping {
    /**
     * @param steps suggested mapping steps, in the order they run
     * @param pages the starter's pages, for the questions the steps read
     * @return the steps and rows that work here; may be empty
     */
    public static List<Object> fit(List<Object> steps, List<Object> pages) {
        Map<String, Map<String, Object>> questions = questionsById(pages);
        Set<String> kept = new Set<String>();
        List<Object> out = new List<Object>();
        for (Object item : steps) {
            Map<String, Object> step = FinalMappingRules.asMap(item);
            Map<String, Schema.SObjectField> fields = writableFields(step);
            if (fields == null || !canSearch(step, fields)) {
                continue;
            }
            List<Object> rows = new List<Object>();
            for (Object r : FinalMappingRules.asList(step.get('fields'))) {
                Map<String, Object> row = FinalMappingRules.asMap(r);
                Schema.SObjectField field = fields.get(
                    ((String) row.get('field')).toLowerCase()
                );
                if (
                    field != null &&
                    fits(
                        FinalMappingRules.asMap(row.get('source')),
                        field.getDescribe(),
                        questions,
                        kept
                    )
                ) {
                    rows.add(row);
                }
            }
            if (!rows.isEmpty()) {
                step.put('fields', rows);
                out.add(step);
                kept.add('action:' + step.get('id'));
            }
        }
        return out;
    }

    /** Null when the object is missing or this person can't create one. */
    private static Map<String, Schema.SObjectField> writableFields(
        Map<String, Object> step
    ) {
        Schema.SObjectType t = Schema.getGlobalDescribe()
            .get((String) step.get('object'));
        if (t == null || !t.getDescribe().isCreateable()) {
            return null;
        }
        return t.getDescribe().fields.getMap();
    }

    /** A search on a missing field would match nobody: drop the step. */
    private static Boolean canSearch(
        Map<String, Object> step,
        Map<String, Schema.SObjectField> fields
    ) {
        Map<String, Object> match = FinalMappingRules.asMap(step.get('match'));
        if (match == null) {
            return true;
        }
        Map<String, Object> filter = FinalMappingRules.asMap(
            match.get('filter')
        );
        for (Object r : FinalMappingRules.asList(filter.get('rows'))) {
            String path = (String) FinalMappingRules.asMap(r).get('fieldPath');
            Schema.SObjectField field = fields.get(path.toLowerCase());
            if (
                field == null ||
                !field.getDescribe().isAccessible() ||
                !field.getDescribe().isFilterable()
            ) {
                return false;
            }
        }
        return true;
    }

    private static Boolean fits(
        Map<String, Object> source,
        Schema.DescribeFieldResult field,
        Map<String, Map<String, Object>> questions,
        Set<String> kept
    ) {
        if (!field.isCreateable() || FinalMappingRules.isMultiTarget(field)) {
            return false;
        }
        String kind = (String) source.get('kind');
        if (kind == 'recordRef') {
            return kept.contains((String) source.get('ref'));
        }
        if (kind == 'literal') {
            return accepts(field, new List<Object>{ source.get('value') });
        }
        Map<String, Object> question = questions.get(
            (String) source.get('elementKey')
        );
        if (
            question == null ||
            !FinalMappingRules.isCompatible(
                FinalSubmitService.answerTypeOf(question),
                field.getType()
            )
        ) {
            return false;
        }
        List<Object> values = new List<Object>();
        Map<String, Object> config = FinalMappingRules.asMap(
            question.get('config')
        );
        for (Object o : FinalMappingRules.asList(config.get('options'))) {
            values.add(FinalMappingRules.asMap(o).get('value'));
        }
        return accepts(field, values);
    }

    /** A picklist must hold every value the starter could send it. */
    private static Boolean accepts(
        Schema.DescribeFieldResult field,
        List<Object> values
    ) {
        if (field.getType() != Schema.DisplayType.PICKLIST) {
            return true;
        }
        Set<String> active = FinalMappingRules.activeValues(field);
        for (Object value : values) {
            if (!active.contains(String.valueOf(value))) {
                return false;
            }
        }
        return true;
    }

    private static Map<String, Map<String, Object>> questionsById(
        List<Object> pages
    ) {
        Map<String, Map<String, Object>> out = new Map<String, Map<String, Object>>();
        for (
            Map<String, Object> question : FinalMappingRules.questionsInOrder(
                new Map<String, Object>{ 'pages' => pages }
            )
        ) {
            out.put((String) question.get('id'), question);
        }
        return out;
    }
}
