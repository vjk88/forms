/**
 * Security boundary for untrusted FinalDesign specifications. It validates
 * schema vocabulary, structural references, and describe-based bindings.
 */
public with sharing class FinalSpecTransferValidator {
    /** The allow-list IS the type table - a literal here would go stale the
     *  next time a type is added (it did, for Freeform). */
    private static final Set<String> FORM_TYPES = FinalFormTypes.specValues();
    private static final Set<String> SAVE_MODES = new Set<String>{
        'create',
        'update'
    };
    private static final Set<String> LAYOUT_TYPES = new Set<String>{
        'scroll',
        'stepper',
        'tabs',
        'accordion',
        'rail',
        'splitHero',
        'oneAtATime'
    };
    private static final Set<String> ELEMENT_TYPES = new Set<String>{
        'field',
        'lookup',
        'file',
        'signature',
        'map',
        'video',
        'image',
        'richText',
        'divider',
        'spacer',
        'callout',
        'consent',
        'emptySpace',
        'nps',
        'rating',
        'scale',
        'emojiScale',
        'likert',
        'yesNo',
        'imageChoice',
        'ranking',
        'matrix',
        'formula'
    };
    private static final Set<String> RULE_OPERATORS = new Set<String>{
        'equals',
        'notEquals',
        'contains',
        'greaterThan',
        'lessThan',
        'isBlank',
        'isNotBlank'
    };
    private static final Set<String> RULE_ACTIONS = new Set<String>{
        'show',
        'hide'
    };
    private static final Set<String> RULE_LOGIC = new Set<String>{
        'all',
        'any',
        'custom'
    };
    private static final Set<String> VALIDATION_TYPES = new Set<String>{
        'required',
        'pattern',
        'range',
        'custom'
    };
    /** Validated target and the complete structural remap. */
    public class Result {
        public String targetObject;
        public String saveMode;
        public Map<String, String> freshIdByOld = new Map<String, String>();
        public Set<String> elementIds = new Set<String>();
        public Map<String, String> repeatSectionByElement = new Map<String, String>();
    }

    /**
     * Validates a parsed v1 specification without mutating storage.
     * @param spec Parsed specification object.
     * @param expectedType Source root type, lowercase.
     * @return Validated target and fresh structural-id mapping.
     * @throws ValidationException when any schema or describe gate fails.
     */
    public static Result validate(
        Map<String, Object> spec,
        String expectedType
    ) {
        FinalUploadPolicy.validateSpec(spec);
        if (!FORM_TYPES.contains(expectedType)) {
            throw new ValidationException(
                'The source form type is unsupported.'
            );
        }
        if (String.valueOf(spec.get('specVersion')) != '1') {
            throw new ValidationException(
                'Only form specification version 1 is supported.'
            );
        }
        Map<String, Object> formBlock = requireMap(
            spec.get('form'),
            'The form block'
        );
        // The oldest classic forms predate form.type. Give their portable
        // copies an explicit type while still checking the source record.
        if (formBlock.get('type') == null) {
            formBlock.put(
                'type',
                FinalFormTypes.fromSpecOrDefault(spec, FinalFormTypes.FORM)
            );
        }
        String formType = requireString(formBlock.get('type'), 'The form type');
        if (!FORM_TYPES.contains(formType) || formType != expectedType) {
            throw new ValidationException(
                'The form type does not match the source record.'
            );
        }
        String saveMode = nullableString(formBlock.get('saveMode'));
        saveMode = String.isBlank(saveMode) ? 'create' : saveMode;
        if (!SAVE_MODES.contains(saveMode)) {
            throw new ValidationException('The form save mode is unsupported.');
        }

        String targetObject = nullableString(formBlock.get('targetObject'));
        if (
            FinalFormTypes.needsObject(formType) && String.isBlank(targetObject)
        ) {
            throw new ValidationException(
                'A Form requires a connected Salesforce object.'
            );
        }
        if (String.isNotBlank(targetObject)) {
            targetObject = validateObject(
                targetObject,
                saveMode,
                !FinalFormTypes.needsObject(formType)
            );
            formBlock.put('targetObject', targetObject);
        }

        Map<String, Object> layout = requireMap(
            spec.get('layout'),
            'The layout block'
        );
        String layoutType = requireString(
            layout.get('type'),
            'The layout type'
        );
        if (!LAYOUT_TYPES.contains(layoutType)) {
            throw new ValidationException(
                'The layout type is unsupported: ' + layoutType + '.'
            );
        }

        Result result = new Result();
        result.targetObject = targetObject;
        result.saveMode = saveMode;
        List<Object> pages = requireList(
            spec.get('pages'),
            'The pages collection'
        );
        if (pages.isEmpty()) {
            throw new ValidationException('A form needs at least one page.');
        }
        collectNodes(pages, result);
        validateRules(pages, result);
        // After-submit outcomes read answers, never from a repeating section
        for (Map<String, Object> outcome : FinalOutcomes.listOf(spec)) {
            validateRule(finishedRules(outcome.get('when')), result, null);
        }
        validateAutofill(spec, result);
        return result;
    }

    private static void validateAutofill(
        Map<String, Object> spec,
        Result result
    ) {
        Map<String, Object> settings = optionalMap(
            spec.get('settings'),
            'The settings block'
        );
        if (settings == null) {
            return;
        }
        Map<String, Object> prefill = optionalMap(
            settings.get('prefill'),
            'The prefill block'
        );
        if (prefill == null) {
            return;
        }
        Object rulesObj = prefill.get('autofillRules');
        if (rulesObj == null) {
            return;
        }
        List<Object> rules = requireList(
            rulesObj,
            'The autofillRules collection'
        );
        for (Object rObj : rules) {
            Map<String, Object> rule = requireMap(rObj, 'Each autofill rule');
            String ruleId = nullableString(rule.get('id'));
            if (String.isNotBlank(ruleId)) {
                result.freshIdByOld.put(ruleId, freshId('af_'));
            }
            Map<String, Object> source = optionalMap(
                rule.get('source'),
                'The autofill rule source'
            );
            if (
                source != null &&
                nullableString(source.get('type')) == 'lookup'
            ) {
                String elId = nullableString(source.get('elementId'));
                if (
                    String.isNotBlank(elId) && !result.elementIds.contains(elId)
                ) {
                    throw new ValidationException(
                        'Autofill rule references missing lookup element: ' +
                        elId
                    );
                }
            }
            Object mappingsObj = rule.get('mappings');
            if (mappingsObj != null) {
                List<Object> mappings = requireList(
                    mappingsObj,
                    'The autofill mappings collection'
                );
                for (Object mObj : mappings) {
                    Map<String, Object> m = requireMap(
                        mObj,
                        'Each autofill mapping'
                    );
                    String mapId = nullableString(m.get('id'));
                    if (String.isNotBlank(mapId)) {
                        result.freshIdByOld.put(mapId, freshId('afm_'));
                    }
                    String toEl = nullableString(m.get('to'));
                    if (
                        String.isNotBlank(toEl) &&
                        !result.elementIds.contains(toEl)
                    ) {
                        throw new ValidationException(
                            'Autofill rule references missing destination element: ' +
                            toEl
                        );
                    }
                }
            }
        }
    }

    private static void collectNodes(List<Object> pages, Result result) {
        for (Object pageValue : pages) {
            Map<String, Object> page = requireMap(pageValue, 'Each page');
            registerId(page, 'pg_', result, null);
            for (
                Object sectionValue : requireList(
                    page.get('sections'),
                    'Each page sections collection'
                )
            ) {
                Map<String, Object> section = requireMap(
                    sectionValue,
                    'Each section'
                );
                String sectionId = registerId(section, 'sec_', result, null);
                Map<String, Object> repeat = optionalMap(
                    section.get('repeat'),
                    'The repeat block'
                );
                String bindingObject = result.targetObject;
                if (repeat != null) {
                    bindingObject = validateRepeat(repeat, result.targetObject);
                }
                for (
                    Object elementValue : requireList(
                        section.get('elements'),
                        'Each section elements collection'
                    )
                ) {
                    Map<String, Object> element = requireMap(
                        elementValue,
                        'Each element'
                    );
                    String elementId = registerId(
                        element,
                        'el_',
                        result,
                        repeat == null ? null : sectionId
                    );
                    String elementType = requireString(
                        element.get('type'),
                        'The element type'
                    );
                    if (!ELEMENT_TYPES.contains(elementType)) {
                        throw new ValidationException(
                            'Unsupported element type: ' + elementType + '.'
                        );
                    }
                    // #78 C12: which entry would a formula in a repeating group read?
                    if (elementType == 'formula' && repeat != null) {
                        throw new ValidationException(
                            'Calculated answers can\'t be inside a repeating group.'
                        );
                    }
                    validateBinding(
                        element,
                        bindingObject,
                        repeat == null ? result.saveMode : 'create'
                    );
                    result.elementIds.add(elementId);
                }
            }
        }
    }

    private static String validateRepeat(
        Map<String, Object> repeat,
        String parentObject
    ) {
        try {
            return FinalSpecDescribeValidator.validateRepeat(
                repeat,
                parentObject
            );
        } catch (FinalSpecDescribeValidator.DescribeException e) {
            throw new ValidationException(e.getMessage());
        } catch (FinalSpecDescribeValidator.LimitException e) {
            throw new ValidationException(e.getMessage());
        }
    }

    private static void validateBinding(
        Map<String, Object> element,
        String expectedObject,
        String saveMode
    ) {
        try {
            FinalSpecDescribeValidator.validateBinding(
                element,
                expectedObject,
                saveMode
            );
        } catch (FinalSpecDescribeValidator.DescribeException e) {
            throw new ValidationException(e.getMessage());
        }
    }

    private static void validateRules(List<Object> pages, Result result) {
        for (Object pageValue : pages) {
            Map<String, Object> page = requireMap(pageValue, 'Each page');
            validateRule(page.get('visibility'), result, null);
            for (
                Object sectionValue : requireList(
                    page.get('sections'),
                    'Each page sections collection'
                )
            ) {
                Map<String, Object> section = requireMap(
                    sectionValue,
                    'Each section'
                );
                String sectionId = requireString(
                    section.get('id'),
                    'The section id'
                );
                String repeatScope = section.get('repeat') == null
                    ? null
                    : sectionId;
                validateRule(section.get('visibility'), result, repeatScope);
                for (
                    Object elementValue : requireList(
                        section.get('elements'),
                        'Each section elements collection'
                    )
                ) {
                    Map<String, Object> element = requireMap(
                        elementValue,
                        'Each element'
                    );
                    validateRule(
                        element.get('visibility'),
                        result,
                        repeatScope
                    );
                    Object entries = element.get('validation');
                    if (entries == null) {
                        continue;
                    }
                    for (
                        Object entryValue : requireList(
                            entries,
                            'The validation collection'
                        )
                    ) {
                        Map<String, Object> entry = requireMap(
                            entryValue,
                            'Each validation entry'
                        );
                        String validationType = requireString(
                            entry.get('type'),
                            'The validation type'
                        );
                        if (!VALIDATION_TYPES.contains(validationType)) {
                            throw new ValidationException(
                                'Unsupported validation type: ' +
                                    validationType +
                                    '.'
                            );
                        }
                        String validationOperator = nullableString(
                            entry.get('operator')
                        );
                        if (
                            String.isNotBlank(validationOperator) &&
                            !RULE_OPERATORS.contains(validationOperator)
                        ) {
                            throw new ValidationException(
                                'Unsupported validation operator: ' +
                                    validationOperator +
                                    '.'
                            );
                        }
                        String compareTo = nullableString(
                            entry.get('compareTo')
                        );
                        if (String.isNotBlank(compareTo)) {
                            validateElementReference(
                                compareTo,
                                result,
                                repeatScope
                            );
                        }
                        validateRule(entry.get('when'), result, repeatScope);
                    }
                }
            }
        }
    }

    /**
     * An outcome's conditions are saved as they are typed, so a draft can hold
     * one with no question yet. It copies as it is; Publish asks for it.
     */
    private static Object finishedRules(Object whenValue) {
        Map<String, Object> block = FinalMappingRules.asMap(whenValue)?.clone();
        if (!(block?.get('rules') instanceof List<Object>)) {
            return whenValue;
        }
        List<Object> finished = new List<Object>();
        for (Object row : (List<Object>) block.get('rules')) {
            if (FinalMappingRules.asMap(row)?.get('source') != '') {
                finished.add(row);
            }
        }
        block.put('rules', finished);
        return block;
    }

    private static void validateRule(
        Object ruleValue,
        Result result,
        String repeatScope
    ) {
        if (ruleValue == null) {
            return;
        }
        Map<String, Object> rule = requireMap(ruleValue, 'Each rule block');
        String action = nullableString(rule.get('action'));
        if (String.isNotBlank(action) && !RULE_ACTIONS.contains(action)) {
            throw new ValidationException(
                'Unsupported rule action: ' + action + '.'
            );
        }
        String logic = nullableString(rule.get('logic'));
        if (String.isNotBlank(logic) && !RULE_LOGIC.contains(logic)) {
            throw new ValidationException(
                'Unsupported rule logic: ' + logic + '.'
            );
        }
        Object rows = rule.get('rules');
        if (rows == null) {
            return;
        }
        for (Object rowValue : requireList(rows, 'The rule rows')) {
            Map<String, Object> row = requireMap(rowValue, 'Each rule row');
            String source = requireString(row.get('source'), 'The rule source');
            String operator = requireString(
                row.get('operator'),
                'The rule operator'
            );
            if (!RULE_OPERATORS.contains(operator)) {
                throw new ValidationException(
                    'Unsupported rule operator: ' + operator + '.'
                );
            }
            if (source.startsWith('record:')) {
                validateRecordSource(source, result.targetObject);
            } else {
                validateElementReference(source, result, repeatScope);
            }
        }
    }

    private static void validateElementReference(
        String source,
        Result result,
        String repeatScope
    ) {
        String problem = elementReferenceProblem(
            source,
            result.elementIds,
            result.repeatSectionByElement,
            repeatScope
        );
        if (problem != null) {
            throw new ValidationException(problem);
        }
    }

    /** Validates one reference without importing or remapping IDs. */
    public static String elementReferenceProblem(
        String source,
        Set<String> elementIds,
        Map<String, String> repeatSectionByElement,
        String repeatScope
    ) {
        if (!elementIds.contains(source)) {
            return 'A rule references a missing element: ' + source + '.';
        }
        String sourceRepeat = repeatSectionByElement.get(source);
        if (
            sourceRepeat != null &&
            (repeatScope == null ||
            sourceRepeat != repeatScope)
        ) {
            return 'A rule crosses a repeatable-section boundary.';
        }
        return null;
    }

    private static void validateRecordSource(
        String source,
        String targetObject
    ) {
        try {
            FinalSpecDescribeValidator.validateRecordSource(
                source,
                targetObject
            );
        } catch (FinalSpecDescribeValidator.DescribeException e) {
            throw new ValidationException(e.getMessage());
        }
    }

    private static String registerId(
        Map<String, Object> node,
        String prefix,
        Result result,
        String repeatSectionId
    ) {
        String oldId = requireString(node.get('id'), 'A structural id');
        if (
            !oldId.startsWith(prefix) || result.freshIdByOld.containsKey(oldId)
        ) {
            throw new ValidationException(
                'Structural ids must be unique and use the correct prefix.'
            );
        }
        result.freshIdByOld.put(oldId, freshId(prefix));
        if (prefix == 'el_' && repeatSectionId != null) {
            result.repeatSectionByElement.put(oldId, repeatSectionId);
        }
        return oldId;
    }

    /**
     * A new random structural id: the prefix plus 16 hex characters. Clone,
     * import and the new-form starter all use it, so an id never carries a
     * field or object name (guests see question ids).
     */
    public static String freshId(String prefix) {
        return prefix +
            EncodingUtil.convertToHex(Crypto.generateAesKey(128))
                .substring(0, 16);
    }

    private static String validateObject(
        String objectApi,
        String saveMode,
        Boolean surveyContext
    ) {
        try {
            return FinalSpecDescribeValidator.validateObject(
                objectApi,
                saveMode,
                surveyContext
            );
        } catch (FinalSpecDescribeValidator.DescribeException e) {
            throw new ValidationException(e.getMessage());
        }
    }

    private static Map<String, Object> requireMap(Object value, String label) {
        if (!(value instanceof Map<String, Object>)) {
            throw new ValidationException(label + ' must be a JSON object.');
        }
        return (Map<String, Object>) value;
    }

    private static Map<String, Object> optionalMap(Object value, String label) {
        return value == null ? null : requireMap(value, label);
    }

    private static List<Object> requireList(Object value, String label) {
        if (!(value instanceof List<Object>)) {
            throw new ValidationException(label + ' must be a JSON array.');
        }
        return (List<Object>) value;
    }

    private static String requireString(Object value, String label) {
        String result = nullableString(value);
        if (String.isBlank(result)) {
            throw new ValidationException(label + ' is required.');
        }
        return result;
    }

    private static String nullableString(Object value) {
        return value instanceof String ? ((String) value).trim() : null;
    }

    /** Error raised when untrusted specification validation fails. */
    public class ValidationException extends Exception {
    }
}
