/** Reads the saved copy a Forms author can edit in Studio. */
global with sharing class FinalAiDescribeForm {
    global class Request {
        @InvocableVariable(label='Form ID' required=true)
        global Id formId;
        @InvocableVariable(label='Version to read')
        global String which;
        @InvocableVariable(label='Detail')
        global String detail;
        @InvocableVariable(label='Language')
        global String language;

        global Request() {
        }
    }

    global class Response {
        @InvocableVariable(label='OK')
        global Boolean ok;
        @InvocableVariable(label='Message')
        global String message;
        @InvocableVariable(label='Version ID')
        global Id versionId;
        @InvocableVariable(label='Version number')
        global Decimal versionNumber;
        @InvocableVariable(label='Draft stamp')
        global String stamp;
        @InvocableVariable(label='Kind')
        global String kind;
        @InvocableVariable(label='Form status')
        global String status;
        @InvocableVariable(label='Target object API name')
        global String objectApiName;
        @InvocableVariable(label='Studio link')
        global String studioUrl;
        @InvocableVariable(label='Form JSON')
        global String detailJson;

        global Response() {
        }
    }

    @InvocableMethod(
        label='Describe form'
        description='Read the working draft or published fallback and the stamp required for edits. Use outline for a summary.'
        category='Salesforce Forms'
    )
    global static List<Response> invoke(List<Request> requests) {
        List<Response> results = new List<Response>();
        if (requests == null || requests.isEmpty()) {
            return results;
        }

        Set<Id> formIds = new Set<Id>();
        for (Request request : requests) {
            if (request?.formId != null) {
                formIds.add(request.formId);
            }
        }

        Map<Id, Form__c> roots = new Map<Id, Form__c>();
        Map<Id, FinalStudioController.WorkingCopy> copies;
        try {
            if (!formIds.isEmpty()) {
                roots = new Map<Id, Form__c>(
                    [
                        SELECT
                            Id,
                            Form_Type__c,
                            Status__c,
                            Primary_Context_Object__c
                        FROM Form__c
                        WHERE Id IN :formIds
                        WITH USER_MODE
                    ]
                );
            }

            Set<Id> editableIds = new Set<Id>();
            for (Form__c root : roots.values()) {
                if (root.Status__c != 'Archived') {
                    editableIds.add(root.Id);
                }
            }
            copies = FinalStudioController.readWorkingCopies(editableIds);
        } catch (QueryException e) {
            for (Request request : requests) {
                results.add(
                    refuse(
                        'Forms could not be read. Check your Salesforce permissions.'
                    )
                );
            }
            return results;
        }

        for (Request request : requests) {
            Id formId = request?.formId;
            results.add(
                describe(request, roots.get(formId), copies.get(formId))
            );
        }
        return results;
    }

    private static Response describe(
        Request request,
        Form__c root,
        FinalStudioController.WorkingCopy copy
    ) {
        if (request?.formId == null) {
            return refuse('Enter a form ID from Find forms.');
        }
        if (root == null) {
            return refuse(
                'This form is unavailable. Check the ID and your Salesforce permissions.'
            );
        }
        if (root.Status__c == 'Archived') {
            return refuse(FinalStudioController.ARCHIVED_REFUSAL);
        }

        String which = request.which?.trim()?.toLowerCase();
        String detail = request.detail?.trim()?.toLowerCase();
        if (String.isNotBlank(which) && which != 'draft' && which != 'live') {
            return refuse('Choose draft or live.');
        }
        if (
            String.isNotBlank(detail) &&
            detail != 'full' &&
            detail != 'outline' &&
            detail != 'translations'
        ) {
            return refuse('Choose full, outline or translations.');
        }
        if (which == 'live' && copy?.draft != null) {
            return refuse(
                'A working draft exists. Choose draft to read the current edit source.'
            );
        }
        if (String.isBlank(copy?.specJson)) {
            return refuse('This form has no specification to edit.');
        }

        Map<String, Object> spec;
        try {
            spec = FinalMappingRules.asMap(
                JSON.deserializeUntyped(copy.specJson)
            );
            if (spec == null) {
                return refuse('This form has an invalid saved specification.');
            }
        } catch (JSONException e) {
            return refuse('This form has an invalid saved specification.');
        }
        Map<String, Object> form = FinalMappingRules.asMap(spec.get('form'));
        Response result = new Response();
        result.ok = true;
        result.versionId = copy.source.Id;
        result.versionNumber = copy.source.Version_Number__c;
        result.stamp = FinalStudioController.stampOf(copy.specJson);
        result.kind = FinalFormTypes.fromPicklist(root.Form_Type__c);
        result.status = root.Status__c;
        result.objectApiName = (String) form?.get('targetObject');
        if (
            String.isBlank(result.objectApiName) &&
            result.kind == FinalFormTypes.FORM
        ) {
            result.objectApiName = root.Primary_Context_Object__c;
        }
        result.studioUrl = FinalStudioController.studioUrl(root.Id);
        if (detail == 'translations') {
            try {
                result.detailJson = JSON.serialize(
                    FinalAiTranslationSpec.describe(spec, request.language)
                );
            } catch (FinalAiChangeCatalog.RefusalException e) {
                return refuse(e.getMessage());
            }
        } else {
            result.detailJson = detail == 'outline'
                ? JSON.serialize(outline(spec))
                : copy.specJson;
        }
        return result;
    }

    private static Response refuse(String message) {
        Response result = new Response();
        result.ok = false;
        result.message = message;
        return result;
    }

    /** Summarizes the saved structure without losing its stable IDs. */
    public static Map<String, Object> outline(Map<String, Object> spec) {
        Map<String, String> labels = new Map<String, String>();
        for (
            Map<String, Object> question : FinalMappingRules.questionsInOrder(
                spec
            )
        ) {
            labels.put(
                (String) question.get('id'),
                (String) question.get('label')
            );
        }
        List<Object> pages = new List<Object>();
        for (Object rawPage : FinalMappingRules.asList(spec.get('pages'))) {
            Map<String, Object> page = FinalMappingRules.asMap(rawPage);
            if (page == null) {
                continue;
            }
            Map<String, Object> pageSummary = summarize(
                page,
                new List<String>{ 'id', 'name', 'title' },
                labels
            );
            List<Object> sections = new List<Object>();
            for (
                Object rawSection : FinalMappingRules.asList(
                    page.get('sections')
                )
            ) {
                Map<String, Object> section = FinalMappingRules.asMap(
                    rawSection
                );
                if (section == null) {
                    continue;
                }
                Map<String, Object> sectionSummary = summarize(
                    section,
                    new List<String>{ 'id', 'title', 'block', 'repeat' },
                    labels
                );
                List<Object> elements = new List<Object>();
                for (
                    Object rawElement : FinalMappingRules.asList(
                        section.get('elements')
                    )
                ) {
                    Map<String, Object> element = FinalMappingRules.asMap(
                        rawElement
                    );
                    if (element == null) {
                        continue;
                    }
                    Map<String, Object> summary = summarize(
                        element,
                        new List<String>{ 'id', 'label', 'type', 'binding' },
                        labels
                    );
                    Map<String, Object> config = FinalMappingRules.asMap(
                        element.get('config')
                    );
                    summary.put('inputType', config?.get('inputType'));
                    summarizeValidation(element, summary);
                    elements.add(summary);
                }
                sectionSummary.put('elements', elements);
                sections.add(sectionSummary);
            }
            pageSummary.put('sections', sections);
            pages.add(pageSummary);
        }

        Map<String, Object> result = new Map<String, Object>{
            'pages' => pages
        };
        for (
            String key : new List<String>{
                'form',
                'mapping',
                'theme',
                'layout',
                'settings'
            }
        ) {
            if (spec.containsKey(key)) {
                result.put(key, spec.get(key));
            }
        }
        return result;
    }

    private static void summarizeValidation(
        Map<String, Object> element,
        Map<String, Object> summary
    ) {
        Boolean required = element.get('required') == true;
        List<Object> validation = FinalMappingRules.asList(
            element.get('validation')
        );
        for (Object rawRule : validation) {
            Map<String, Object> rule = FinalMappingRules.asMap(rawRule);
            if (rule?.get('type') == 'required' && rule.get('when') == null) {
                required = true;
            }
        }
        summary.put('required', required);
        if (!validation.isEmpty()) {
            summary.put('validation', validation);
        }
    }

    private static Map<String, Object> summarize(
        Map<String, Object> node,
        List<String> keys,
        Map<String, String> labels
    ) {
        Map<String, Object> summary = new Map<String, Object>();
        for (String key : keys) {
            if (node.containsKey(key)) {
                summary.put(key, node.get(key));
            }
        }

        Map<String, Object> visibility = FinalMappingRules.asMap(
            node.get('visibility')
        );
        if (visibility == null) {
            return summary;
        }
        List<String> terms = new List<String>();
        for (
            Object rawRule : FinalMappingRules.asList(visibility.get('rules'))
        ) {
            Map<String, Object> rule = FinalMappingRules.asMap(rawRule);
            if (rule == null) {
                continue;
            }
            String source = (String) rule.get('source');
            String label = labels.get(source);
            String term =
                (String.isBlank(label) ? source : label) +
                ' ' +
                operatorLabel((String) rule.get('operator'));
            if (rule.get('value') != null) {
                term += ' ' + String.valueOf(rule.get('value'));
            }
            terms.add(term);
        }
        summary.put('visibility', visibility);
        if (!terms.isEmpty()) {
            String logic = (String) visibility.get('logic');
            String text = String.join(terms, logic == 'any' ? ' or ' : ' and ');
            if (logic == 'custom') {
                text =
                    String.join(terms, '; ') +
                    ' (rule order: ' +
                    (String) visibility.get('customLogic') +
                    ')';
            }
            summary.put(
                'visibilitySummary',
                (visibility.get('action') == 'hide' ? 'Hide if ' : 'Show if ') +
                text
            );
        }
        return summary;
    }

    private static String operatorLabel(String operator) {
        Map<String, String> labels = new Map<String, String>{
            'notEquals' => 'does not equal',
            'greaterThan' => 'is greater than',
            'lessThan' => 'is less than',
            'isBlank' => 'is blank',
            'isNotBlank' => 'is filled in'
        };
        return labels.containsKey(operator) ? labels.get(operator) : operator;
    }
}
