/**
 * Prepares validated authoring specifications for a new Form__c root. This
 * pure service performs no SOQL or DML.
 */
public with sharing class FinalSpecTransferService {
    /** Same cap as save and publish (FinalSpecStore): a form that can be
     *  saved can also be cloned, exported and imported. */
    private static final Integer MAX_SPEC_CHARS = FinalSpecStore.MAX;

    /** Prepared, validated authoring state used by the action transaction. */
    public class PreparedSpec {
        public Map<String, Object> spec;
        public String targetObject;
        public Set<Id> assetVersionIds = new Set<Id>();
    }

    /**
     * Parses, validates, cleans, and remaps a client-provided clone spec.
     * @param specJson Current in-memory authoring JSON.
     * @param expectedType Type from the source Form__c, lowercase.
     * @return Prepared specification with fresh structural ids.
     * @throws TransferException when the untrusted specification is invalid.
     */
    public static PreparedSpec prepareClone(
        String specJson,
        String expectedType
    ) {
        return prepareSpec(specJson, expectedType, true);
    }

    /**
     * Validates and cleans an authoring spec for a portable export while
     * retaining structural ids so rule references remain intact.
     * @param specJson Current in-memory authoring JSON.
     * @param expectedType Type from the source Form__c, lowercase.
     * @return Cleaned export specification and referenced asset ids.
     * @throws TransferException when the untrusted specification is invalid.
     */
    public static PreparedSpec prepareExport(
        String specJson,
        String expectedType
    ) {
        return prepareSpec(specJson, expectedType, false);
    }

    private static PreparedSpec prepareSpec(
        String specJson,
        String expectedType,
        Boolean remapStructure
    ) {
        if (String.isBlank(specJson)) {
            throw new TransferException('The current form design is empty.');
        }
        if (specJson.length() > MAX_SPEC_CHARS) {
            throw new TransferException(
                'The form design exceeds ' +
                    MAX_SPEC_CHARS.format() +
                    ' characters.'
            );
        }

        Map<String, Object> spec;
        try {
            spec = requireMap(
                JSON.deserializeUntyped(specJson),
                'The form design'
            );
        } catch (JSONException e) {
            throw new TransferException(
                'The current form design is not valid JSON.'
            );
        }

        FinalSpecTransferValidator.Result validation;
        try {
            validation = FinalSpecTransferValidator.validate(
                spec,
                expectedType
            );
        } catch (FinalSpecTransferValidator.ValidationException e) {
            throw new TransferException(e.getMessage());
        }

        if (remapStructure) {
            rewriteStructure(spec, validation);
        }
        cleanTransferredState(spec);

        PreparedSpec prepared = new PreparedSpec();
        prepared.spec = spec;
        prepared.targetObject = validation.targetObject;
        collectAssetVersionIds(spec, prepared.assetVersionIds);
        return prepared;
    }

    /**
     * Applies the new root identity and returns storage-ready JSON.
     * @param prepared Previously validated prepared specification.
     * @param newFormId Newly inserted Form__c identifier.
     * @param requestedName User-confirmed clone name.
     * @return Serialized authoring specification.
     * @throws TransferException when required identity data is missing or too large.
     */
    public static String bindIdentityAndSerialize(
        PreparedSpec prepared,
        Id newFormId,
        String requestedName
    ) {
        if (
            prepared == null ||
            prepared.spec == null ||
            newFormId == null ||
            String.isBlank(requestedName)
        ) {
            throw new TransferException('The new form identity is incomplete.');
        }
        Map<String, Object> formBlock = requireMap(
            prepared.spec.get('form'),
            'The form block'
        );
        formBlock.put('id', String.valueOf(newFormId));
        formBlock.put('name', requestedName.trim());

        String specJson = JSON.serialize(prepared.spec);
        if (specJson.length() > MAX_SPEC_CHARS) {
            throw new TransferException(
                'The new form design exceeds ' +
                    MAX_SPEC_CHARS.format() +
                    ' characters.'
            );
        }
        return specJson;
    }

    private static void rewriteStructure(
        Map<String, Object> spec,
        FinalSpecTransferValidator.Result validation
    ) {
        for (Object pageValue : requireList(spec.get('pages'), 'The pages')) {
            Map<String, Object> page = requireMap(pageValue, 'Each page');
            rewriteRule(page.get('visibility'), validation.freshIdByOld);
            page.put(
                'id',
                validation.freshIdByOld.get(String.valueOf(page.get('id')))
            );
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
                rewriteRule(section.get('visibility'), validation.freshIdByOld);
                section.put(
                    'id',
                    validation.freshIdByOld.get(
                        String.valueOf(section.get('id'))
                    )
                );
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
                    rewriteRule(
                        element.get('visibility'),
                        validation.freshIdByOld
                    );
                    Object validationValue = element.get('validation');
                    if (validationValue != null) {
                        for (
                            Object entryValue : requireList(
                                validationValue,
                                'The validation collection'
                            )
                        ) {
                            Map<String, Object> entry = requireMap(
                                entryValue,
                                'Each validation entry'
                            );
                            Object compareTo = entry.get('compareTo');
                            if (
                                compareTo instanceof String &&
                                validation.freshIdByOld.containsKey(
                                    (String) compareTo
                                )
                            ) {
                                entry.put(
                                    'compareTo',
                                    validation.freshIdByOld.get(
                                        (String) compareTo
                                    )
                                );
                            }
                            rewriteRule(
                                entry.get('when'),
                                validation.freshIdByOld
                            );
                        }
                    }
                    if (element.get('type') == 'formula') {
                        rewriteFormula(element, validation.freshIdByOld);
                    }
                    if (FinalTextAnswers.isAnswerText(element)) {
                        rewriteText(
                            element.get('config'),
                            'html',
                            validation.freshIdByOld
                        );
                    }
                    element.put(
                        'id',
                        validation.freshIdByOld.get(
                            String.valueOf(element.get('id'))
                        )
                    );
                }
            }
        }
        for (Map<String, Object> outcome : FinalOutcomes.listOf(spec)) {
            rewriteRule(outcome.get('when'), validation.freshIdByOld);
        }
        for (Map<String, Object> ending : FinalTextAnswers.endingsOf(spec)) {
            rewriteText(ending, 'title', validation.freshIdByOld);
            rewriteText(ending, 'message', validation.freshIdByOld);
        }
        rewriteAutofill(spec, validation);
        rewriteTranslationKeys(spec, validation.freshIdByOld);
    }

    /**
     * #78 (spec §6): a calculated answer reads questions by id, so the copy's
     * formula must read the copy's fresh ids. render and compiled are dropped;
     * publish rebuilds both from config.formula.
     */
    private static void rewriteFormula(
        Map<String, Object> element,
        Map<String, String> freshIdByOld
    ) {
        element.remove('render');
        element.remove('compiled');
        Object configValue = element.get('config');
        if (!(configValue instanceof Map<String, Object>)) {
            return;
        }
        Map<String, Object> config = (Map<String, Object>) configValue;
        if (config.get('formula') instanceof String) {
            config.put(
                'formula',
                FinalFormulaService.renameReads(
                    (String) config.get('formula'),
                    freshIdByOld
                )
            );
        }
    }

    /** DEFERRED 80: answers inside text are read by question id too. */
    private static void rewriteText(
        Object holder,
        String key,
        Map<String, String> freshIdByOld
    ) {
        if (
            holder instanceof Map<String, Object> &&
            ((Map<String, Object>) holder).get(key) instanceof String
        ) {
            Map<String, Object> texts = (Map<String, Object>) holder;
            texts.put(
                key,
                FinalTextAnswers.renameReads(
                    (String) texts.get(key),
                    freshIdByOld
                )
            );
        }
    }

    /** The structural parts a translation key can name (finalTranslate). */
    private static final Set<String> TRANSLATED_PARTS = new Set<String>{
        'page',
        'sec',
        'el'
    };

    /**
     * Translations are keyed by structural id (`page:<id>.name`,
     * `sec:<id>.title`, `el:<id>.label`, `el:<id>.opt:<value>`). Every page,
     * section and question gets a fresh id above, so without this a clone or
     * import kept every translation under ids that no longer exist and the
     * copy showed none. Renames the keys in every language of `translations`
     * and `translationSources`; keys that name no structural id (header,
     * buttons, closed message) are left as they are.
     */
    private static void rewriteTranslationKeys(
        Map<String, Object> spec,
        Map<String, String> freshIdByOld
    ) {
        for (
            String block : new List<String>{
                'translations',
                'translationSources'
            }
        ) {
            Object byLangObj = spec.get(block);
            if (!(byLangObj instanceof Map<String, Object>)) {
                continue;
            }
            Map<String, Object> byLang = (Map<String, Object>) byLangObj;
            for (String lang : byLang.keySet()) {
                Object tableObj = byLang.get(lang);
                if (!(tableObj instanceof Map<String, Object>)) {
                    continue;
                }
                Map<String, Object> table = (Map<String, Object>) tableObj;
                Map<String, Object> renamed = new Map<String, Object>();
                for (String key : table.keySet()) {
                    rewriteText(table, key, freshIdByOld);
                    renamed.put(
                        renameTranslationKey(key, freshIdByOld),
                        table.get(key)
                    );
                }
                byLang.put(lang, renamed);
            }
        }
    }

    private static String renameTranslationKey(
        String key,
        Map<String, String> freshIdByOld
    ) {
        Integer colon = key.indexOf(':');
        if (colon <= 0 || !TRANSLATED_PARTS.contains(key.left(colon))) {
            return key;
        }
        String rest = key.substring(colon + 1);
        Integer dot = rest.indexOf('.');
        String oldId = dot < 0 ? rest : rest.left(dot);
        String freshId = freshIdByOld.get(oldId);
        if (freshId == null) {
            return key;
        }
        return key.left(colon + 1) +
            freshId +
            (dot < 0 ? '' : rest.substring(dot));
    }

    private static void rewriteAutofill(
        Map<String, Object> spec,
        FinalSpecTransferValidator.Result validation
    ) {
        Object settingsObj = spec.get('settings');
        if (!(settingsObj instanceof Map<String, Object>)) {
            return;
        }
        Map<String, Object> settings = (Map<String, Object>) settingsObj;
        Object prefillObj = settings.get('prefill');
        if (!(prefillObj instanceof Map<String, Object>)) {
            return;
        }
        Map<String, Object> prefill = (Map<String, Object>) prefillObj;
        Object rulesObj = prefill.get('autofillRules');
        if (!(rulesObj instanceof List<Object>)) {
            return;
        }
        for (Object rObj : (List<Object>) rulesObj) {
            if (!(rObj instanceof Map<String, Object>)) {
                continue;
            }
            Map<String, Object> rule = (Map<String, Object>) rObj;
            String oldRuleId = (String) rule.get('id');
            if (
                String.isNotBlank(oldRuleId) &&
                validation.freshIdByOld.containsKey(oldRuleId)
            ) {
                rule.put('id', validation.freshIdByOld.get(oldRuleId));
            }
            Object srcObj = rule.get('source');
            if (srcObj instanceof Map<String, Object>) {
                Map<String, Object> src = (Map<String, Object>) srcObj;
                String oldEl = (String) src.get('elementId');
                if (
                    String.isNotBlank(oldEl) &&
                    validation.freshIdByOld.containsKey(oldEl)
                ) {
                    src.put('elementId', validation.freshIdByOld.get(oldEl));
                }
            }
            Object mapObj = rule.get('mappings');
            if (mapObj instanceof List<Object>) {
                for (Object mObj : (List<Object>) mapObj) {
                    if (!(mObj instanceof Map<String, Object>)) {
                        continue;
                    }
                    Map<String, Object> m = (Map<String, Object>) mObj;
                    String oldMapId = (String) m.get('id');
                    if (
                        String.isNotBlank(oldMapId) &&
                        validation.freshIdByOld.containsKey(oldMapId)
                    ) {
                        m.put('id', validation.freshIdByOld.get(oldMapId));
                    }
                    String oldTo = (String) m.get('to');
                    if (
                        String.isNotBlank(oldTo) &&
                        validation.freshIdByOld.containsKey(oldTo)
                    ) {
                        m.put('to', validation.freshIdByOld.get(oldTo));
                    }
                }
            }
        }
    }

    private static void rewriteRule(
        Object ruleValue,
        Map<String, String> freshIdByOld
    ) {
        if (!(ruleValue instanceof Map<String, Object>)) {
            return;
        }
        Map<String, Object> rule = (Map<String, Object>) ruleValue;
        if (!(rule.get('rules') instanceof List<Object>)) {
            return;
        }
        for (Object rowValue : (List<Object>) rule.get('rules')) {
            Map<String, Object> row = requireMap(rowValue, 'Each rule row');
            Object source = row.get('source');
            if (
                source instanceof String &&
                freshIdByOld.containsKey((String) source)
            ) {
                row.put('source', freshIdByOld.get((String) source));
            }
        }
    }

    private static void cleanTransferredState(Map<String, Object> spec) {
        spec.remove('resolved');
        spec.remove('publication');
        spec.remove('responses');
        spec.remove('invitations');
        Map<String, Object> formBlock = requireMap(
            spec.get('form'),
            'The form block'
        );
        formBlock.remove('id');
        formBlock.remove('status');
        formBlock.remove('isPublic');
        formBlock.remove('publicUrl');
        formBlock.remove('publishedAt');
        formBlock.remove('publishedDate');
        formBlock.remove('versionId');
    }

    private static void collectAssetVersionIds(Object value, Set<Id> ids) {
        if (value instanceof Map<String, Object>) {
            Map<String, Object> row = (Map<String, Object>) value;
            for (String key : row.keySet()) {
                Object child = row.get(key);
                if (
                    (key == 'versionId' || key == 'contentVersionId') &&
                    child instanceof String
                ) {
                    try {
                        ids.add(Id.valueOf((String) child));
                    } catch (Exception ignored) {
                        // Foreign or stale asset ids do not block a same-org clone.
                    }
                } else {
                    collectAssetVersionIds(child, ids);
                }
            }
        } else if (value instanceof List<Object>) {
            for (Object child : (List<Object>) value) {
                collectAssetVersionIds(child, ids);
            }
        }
    }

    private static Map<String, Object> requireMap(Object value, String label) {
        if (!(value instanceof Map<String, Object>)) {
            throw new TransferException(label + ' must be a JSON object.');
        }
        return (Map<String, Object>) value;
    }

    private static List<Object> requireList(Object value, String label) {
        if (!(value instanceof List<Object>)) {
            throw new TransferException(label + ' must be a JSON array.');
        }
        return (List<Object>) value;
    }

    /** Domain error returned to the action service. */
    public class TransferException extends Exception {
    }
}
