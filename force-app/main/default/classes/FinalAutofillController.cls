/**
 * FinalAutofillController — Authenticated respondent and builder API for Autofill Rules (IMPL_PLAN_AUTOFILL_RULES §5).
 *
 * - describeSourceFields: Author-only read-only source field picker (accessible fields).
 * - getLookupPlan: Authenticated respondent metadata plan for lookups & lookup autofill rules.
 * - getLinkContext: Personalized-link values for a signed-in respondent.
 *
 * Enforces:
 * - Rejects guest callers on all methods (UserInfo.getUserType() == 'Guest').
 * - Active published version identity verification.
 * - SObject describe and FLS filtering.
 */
public with sharing class FinalAutofillController {
    private static final String UNAVAILABLE = 'This form is not available.';

    @AuraEnabled(cacheable=true)
    public static List<Map<String, Object>> describeSourceFields(
        Id formId,
        String objectApiName
    ) {
        gateNotGuest();
        return FinalStudioController.describeSourceFields(
            formId,
            objectApiName
        );
    }

    /**
     * The signed-in person's values for the PUBLISHED version's `user` rules
     * (IMPL_PLAN_F2_AUTOFILL 7.2): { ruleId: { elementId: value } }, keyed by
     * question like every other source. Read from their own User record in
     * USER_MODE, fields and one hop through Contact, Account or Manager.
     */
    @AuraEnabled
    public static Map<String, Object> getUserValues(Id formId, Id versionId) {
        gateNotGuest();
        if (formId == null || versionId == null) {
            throw new AuraHandledException(UNAVAILABLE);
        }
        Form_Version__c version = loadActivePublishedVersion(formId, versionId);
        return userValuesFor(
            (Map<String, Object>) JSON.deserializeUntyped(
                FinalSpecStore.read(version)
            )
        );
    }

    /**
     * The same for the Studio preview, from the DRAFT spec: an unpublished
     * rule has no published version to read. Only the running user's own
     * record, only the draft's `user` rules, so a draft grants nothing.
     */
    @AuraEnabled
    public static Map<String, Object> getUserPreviewValues(String specJson) {
        gateNotGuest();
        if (String.isBlank(specJson)) {
            return new Map<String, Object>();
        }
        Map<String, Object> spec;
        try {
            spec = (Map<String, Object>) JSON.deserializeUntyped(specJson);
        } catch (Exception e) {
            return new Map<String, Object>();
        }
        return userValuesFor(spec);
    }

    private static Map<String, Object> userValuesFor(Map<String, Object> spec) {
        Map<String, Object> out = new Map<String, Object>();
        Map<String, Object> settings = asMap(spec.get('settings'));
        Map<String, Object> prefill = settings == null
            ? null
            : asMap(settings.get('prefill'));
        List<Object> rules = prefill == null
            ? null
            : asList(prefill.get('autofillRules'));
        if (rules == null) {
            return out;
        }
        // rule id -> [ { to, path } ]
        Map<String, List<Map<String, String>>> plan = new Map<String, List<Map<String, String>>>();
        Set<String> paths = new Set<String>();
        for (Object rObj : rules) {
            Map<String, Object> rule = asMap(rObj);
            Map<String, Object> source = rule == null
                ? null
                : asMap(rule.get('source'));
            if (
                rule == null ||
                rule.get('enabled') != true ||
                source == null ||
                source.get('type') != 'user'
            ) {
                continue;
            }
            List<Map<String, String>> rows = new List<Map<String, String>>();
            for (Object mObj : asList(rule.get('mappings'))) {
                Map<String, Object> m = asMap(mObj);
                String fromField = m == null ? null : str(m.get('from'));
                String toEl = m == null ? null : str(m.get('to'));
                if (fromField == null || toEl == null) {
                    continue;
                }
                if (
                    fromField.contains('.') &&
                    !FinalAutofillRules.USER_HOPS.contains(
                        fromField.substringBefore('.').toLowerCase()
                    )
                ) {
                    continue;
                }
                FinalAutofillRules.ResolvedPath p = FinalAutofillRules.readablePath(
                    'User',
                    fromField
                );
                if (p == null) {
                    continue; // unreadable: left out, never blanked
                }
                paths.add(p.path);
                rows.add(
                    new Map<String, String>{ 'to' => toEl, 'path' => p.path }
                );
            }
            if (!rows.isEmpty()) {
                plan.put((String) rule.get('id'), rows);
            }
        }
        if (paths.isEmpty()) {
            return out;
        }
        Id me = UserInfo.getUserId();
        List<SObject> found = Database.query(
            'SELECT ' +
                String.join(new List<String>(paths), ', ') +
                ' FROM User WHERE Id = :me WITH USER_MODE LIMIT 1'
        );
        if (found.isEmpty()) {
            return out;
        }
        for (String ruleId : plan.keySet()) {
            Map<String, Object> values = new Map<String, Object>();
            for (Map<String, String> row : plan.get(ruleId)) {
                values.put(
                    row.get('to'),
                    FinalSurveyObjectController.valueAt(
                        found[0],
                        row.get('path')
                    )
                );
            }
            out.put(ruleId, values);
        }
        return out;
    }

    /** What fits where, for the Studio's Autofill dialog (FinalAutofillRules). */
    @AuraEnabled(cacheable=true)
    public static Map<String, List<String>> fitsTable() {
        gateNotGuest();
        return FinalAutofillRules.fitsTable();
    }

    @AuraEnabled
    public static Map<String, Object> getTestRecordValues(
        Id formId,
        String objectApiName,
        Id recordId,
        List<String> fieldApiNames
    ) {
        gateNotGuest();
        if (
            String.isBlank(objectApiName) ||
            recordId == null ||
            fieldApiNames == null ||
            fieldApiNames.isEmpty()
        ) {
            return new Map<String, Object>();
        }
        if (formId != null) {
            List<Form__c> forms = [
                SELECT Id
                FROM Form__c
                WHERE Id = :formId
                WITH USER_MODE
                LIMIT 1
            ];
            if (forms.isEmpty()) {
                throw new AuraHandledException('FORM_NOT_FOUND');
            }
        }
        Schema.SObjectType sType = Schema.getGlobalDescribe()
            .get(objectApiName.toLowerCase());
        if (sType == null || !sType.getDescribe().isAccessible()) {
            throw new AuraHandledException(
                'You do not have access to ' + objectApiName
            );
        }
        // Each asked-for field or one hop, as the author may read it; the
        // answer is keyed by what was asked for.
        Map<String, String> pathFor = new Map<String, String>();
        for (String fName : fieldApiNames) {
            FinalAutofillRules.ResolvedPath p = FinalAutofillRules.readablePath(
                objectApiName,
                fName
            );
            if (p != null) {
                pathFor.put(fName, p.path);
            }
        }
        if (pathFor.isEmpty()) {
            return new Map<String, Object>();
        }
        List<String> validFields = new List<String>(
            new Set<String>(pathFor.values())
        );
        String soql =
            'SELECT ' +
            String.join(validFields, ', ') +
            ' FROM ' +
            String.escapeSingleQuotes(sType.getDescribe().getName()) +
            ' WHERE Id = :recordId WITH USER_MODE LIMIT 1';
        List<SObject> records = Database.query(soql);
        if (records.isEmpty()) {
            return new Map<String, Object>();
        }
        SObject rec = records[0];
        Map<String, Object> result = new Map<String, Object>();
        for (String fName : pathFor.keySet()) {
            result.put(
                fName,
                FinalSurveyObjectController.valueAt(rec, pathFor.get(fName))
            );
        }
        return result;
    }

    @AuraEnabled
    public static Map<String, Object> getLookupPlan(Id formId, Id versionId) {
        gateNotGuest();
        if (formId == null || versionId == null) {
            throw new AuraHandledException(
                'Form Id and Version Id are required.'
            );
        }

        Form_Version__c version = loadActivePublishedVersion(formId, versionId);
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            FinalSpecStore.read(version)
        );

        String formTargetObject = getFormTargetObject(spec);
        Map<String, String> lookupObjectsByElementId = new Map<String, String>();
        List<Map<String, Object>> lookupDescriptors = new List<Map<String, Object>>();
        Map<String, Set<Schema.SObjectType>> polymorphicTargetsByElementId = new Map<String, Set<Schema.SObjectType>>();

        // Inspect elements to find reference/lookup fields
        inspectLookups(
            spec,
            formTargetObject,
            lookupObjectsByElementId,
            lookupDescriptors,
            polymorphicTargetsByElementId
        );

        // Inspect autofillRules for lookup rules
        List<Map<String, Object>> rulePlans = new List<Map<String, Object>>();
        Map<String, Object> settings = asMap(spec.get('settings'));
        Map<String, Object> prefill = settings != null
            ? asMap(settings.get('prefill'))
            : null;
        List<Object> rules = prefill != null
            ? asList(prefill.get('autofillRules'))
            : null;

        if (rules != null) {
            for (Object rObj : rules) {
                Map<String, Object> rule = asMap(rObj);
                if (rule == null || rule.get('enabled') != true)
                    continue;
                Map<String, Object> source = asMap(rule.get('source'));
                if (source != null && (String) source.get('type') == 'lookup') {
                    String elId = (String) source.get('elementId');
                    String sObj = lookupObjectsByElementId.get(elId);
                    Boolean polymorphic = false;
                    Set<Schema.SObjectType> targets = polymorphicTargetsByElementId.get(
                        elId
                    );
                    if (targets != null) {
                        // One object per rule (owner 2026-09-13). The rule names
                        // it; Describe decides whether it is really one of this
                        // lookup's targets. A rule naming anything else is
                        // dropped from the plan rather than trusted.
                        polymorphic = true;
                        sObj = null;
                        String chosen = (String) source.get('objectApiName');
                        Schema.SObjectType chosenType = String.isBlank(chosen)
                            ? null
                            : Schema.getGlobalDescribe().get(chosen);
                        if (
                            chosenType != null && targets.contains(chosenType)
                        ) {
                            Schema.DescribeSObjectResult chosenDescribe = chosenType.getDescribe();
                            if (chosenDescribe.isAccessible()) {
                                sObj = chosenDescribe.getName();
                            }
                        }
                    }
                    if (String.isNotBlank(sObj)) {
                        List<Map<String, Object>> mappings = extractAccessibleMappings(
                            rule,
                            sObj
                        );
                        rulePlans.add(
                            new Map<String, Object>{
                                'ruleId' => (String) rule.get('id'),
                                'sourceElementId' => elId,
                                'objectApiName' => sObj,
                                // The first three characters of every record id
                                // of this object. The runtime compares the chosen
                                // record against it, so a polymorphic rule only
                                // reads a record that is really its object.
                                'keyPrefix' => Schema.getGlobalDescribe()
                                    .get(sObj)
                                    .getDescribe()
                                    .getKeyPrefix(),
                                'polymorphic' => polymorphic,
                                'policy' => rule.get('policy') != null
                                    ? (String) rule.get('policy')
                                    : 'preserveEdits',
                                'mappings' => mappings
                            }
                        );
                    }
                }
            }
        }

        return new Map<String, Object>{
            'versionId' => version.Id,
            'lookups' => lookupDescriptors,
            'rules' => rulePlans
        };
    }

    /**
     * Authoring: the objects a polymorphic lookup can point at, so a lookup
     * Autofill rule can name the ONE it reads. Readable objects only, sorted by
     * label, each with the key prefix its record ids start with.
     */
    /**
     * Personalized link (?c__rt=) for a SIGNED-IN respondent: everything a
     * guest gets from FinalGuestController.getGuestAutofillContext (the rows
     * ticked "Show to people who aren't signed in", read by the server), without
     * the guest-only public-form gate (owner 2026-09-15 - links work for
     * everyone, including forms that are not public), PLUS the unticked rows
     * read with THIS user's own access (owner 2026-11-22). The token decides
     * which record.
     * Returns { versionId, status, prefill, ruleFacts, autofill }.
     */
    @AuraEnabled
    public static Map<String, Object> getLinkContext(Id formId, String token) {
        gateNotGuest();
        if (formId == null) {
            throw new AuraHandledException(UNAVAILABLE);
        }
        // The respondent must be able to open the form at all: the same
        // USER_MODE read FinalSpecController.getSpec renders it from.
        List<Form_Version__c> versions = [
            SELECT Id, Spec_JSON__c, Spec_JSON_2__c, Spec_JSON_3__c
            FROM Form_Version__c
            WHERE Form__c = :formId AND Is_Active__c = TRUE
            WITH USER_MODE
            ORDER BY Version_Number__c DESC
            LIMIT 1
        ];
        if (
            versions.isEmpty() ||
            String.isBlank(FinalSpecStore.read(versions[0]))
        ) {
            throw new AuraHandledException(UNAVAILABLE);
        }
        return FinalLinkService.contextFor(formId, versions[0], token, true);
    }

    @AuraEnabled(cacheable=true)
    public static List<Map<String, Object>> describeReferenceTargets(
        String objectApiName,
        String fieldApiName
    ) {
        gateNotGuest();
        Map<String, Schema.SObjectField> fieldMap = String.isBlank(
                objectApiName
            )
            ? null
            : fieldsOf(objectApiName);
        Schema.SObjectField field = (fieldMap == null ||
            String.isBlank(fieldApiName))
            ? null
            : fieldMap.get(fieldApiName.toLowerCase());
        if (
            field == null ||
            field.getDescribe().getType() != Schema.DisplayType.REFERENCE ||
            !field.getDescribe().isAccessible()
        ) {
            throw new AuraHandledException(
                'That field is not a lookup you can read.'
            );
        }
        Map<String, Map<String, Object>> byLabel = new Map<String, Map<String, Object>>();
        for (Schema.SObjectType target : field.getDescribe().getReferenceTo()) {
            Schema.DescribeSObjectResult d = target.getDescribe();
            if (!d.isAccessible()) {
                continue;
            }
            byLabel.put(
                d.getLabel() + '|' + d.getName(),
                new Map<String, Object>{
                    'value' => d.getName(),
                    'label' => d.getLabel(),
                    'keyPrefix' => d.getKeyPrefix()
                }
            );
        }
        List<String> keys = new List<String>(byLabel.keySet());
        keys.sort();
        List<Map<String, Object>> out = new List<Map<String, Object>>();
        for (String key : keys) {
            out.add(byLabel.get(key));
        }
        return out;
    }

    /**
     * DEFERRED 56: the members-only link plan (IMPL_PLAN_LINK_PREFILL §5.2, §8).
     *
     * A signed-in member on the public site gets the guest projection, which
     * strips field API names and the tags on lookup questions. Whether a link
     * may fill by field name or fill a lookup depends only on being signed in
     * (owner 2026-11-30), so this hands those two things back, read from the
     * PUBLISHED version — the same pattern as getLookupPlan. Guests are
     * refused whatever the browser claims.
     *
     * Shape: { versionId, fields: { lowerFieldApiName: elementId },
     *          lookupTags: { lowerTag: elementId } }.
     * Repeating sections are left out: a link can't say which entry it means.
     */
    @AuraEnabled
    public static Map<String, Object> getLinkPlan(Id formId, Id versionId) {
        gateNotGuest();
        if (formId == null || versionId == null) {
            throw new AuraHandledException(
                'Form Id and Version Id are required.'
            );
        }
        Form_Version__c version = loadActivePublishedVersion(formId, versionId);
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            FinalSpecStore.read(version)
        );
        // A spec from before the type was written into it is a Form.
        Boolean isForm =
            FinalFormTypes.fromSpecOrDefault(spec, FinalFormTypes.FORM) ==
            FinalFormTypes.FORM;
        Map<String, String> fields = new Map<String, String>();
        Map<String, String> lookupTags = new Map<String, String>();
        for (Object pageObj : asList(spec.get('pages'))) {
            Map<String, Object> page = asMap(pageObj);
            if (page == null)
                continue;
            for (Object secObj : asList(page.get('sections'))) {
                Map<String, Object> sec = asMap(secObj);
                if (sec == null || sec.get('repeat') != null)
                    continue;
                for (Object elObj : asList(sec.get('elements'))) {
                    Map<String, Object> el = asMap(elObj);
                    String elId = el == null ? null : (String) el.get('id');
                    if (String.isBlank(elId))
                        continue;
                    Map<String, Object> binding = asMap(el.get('binding'));
                    String field = binding == null
                        ? null
                        : (String) binding.get('field');
                    if (isForm && String.isNotBlank(field)) {
                        fields.put(field.toLowerCase(), elId);
                    }
                    Map<String, Object> cfg = asMap(el.get('config'));
                    String input = cfg == null
                        ? null
                        : (String) cfg.get('inputType');
                    Map<String, Object> lp = asMap(el.get('linkPrefill'));
                    Object tag = lp == null ? null : lp.get('tag');
                    if (
                        (input == 'reference' ||
                        input == 'lookup') &&
                        lp != null &&
                        lp.get('enabled') == true &&
                        tag instanceof String &&
                        ((String) tag).startsWithIgnoreCase('q-')
                    ) {
                        lookupTags.put(((String) tag).toLowerCase(), elId);
                    }
                }
            }
        }
        return new Map<String, Object>{
            'versionId' => versionId,
            'fields' => fields,
            'lookupTags' => lookupTags
        };
    }

    /**
     * Tests only: run the guest refusal without a site guest user, so it is
     * proven in every org (a scratch or packaging org has no site). Never set
     * outside a test.
     */
    @TestVisible
    private static Boolean treatAsGuest = false;

    private static void gateNotGuest() {
        if (UserInfo.getUserType() == 'Guest' || treatAsGuest) {
            throw new AuraHandledException('Unauthorized');
        }
    }

    private static Form_Version__c loadActivePublishedVersion(
        Id formId,
        Id versionId
    ) {
        List<Form__c> forms = [
            SELECT Id, Status__c, Is_Public__c
            FROM Form__c
            WHERE Id = :formId
            LIMIT 1
        ];
        if (forms.isEmpty() || forms[0].Status__c != 'Published') {
            throw new AuraHandledException(UNAVAILABLE);
        }

        List<Form_Version__c> versions = [
            SELECT
                Id,
                Spec_JSON__c,
                Spec_JSON_2__c,
                Spec_JSON_3__c,
                Is_Active__c
            FROM Form_Version__c
            WHERE Id = :versionId AND Form__c = :formId AND Is_Active__c = TRUE
            LIMIT 1
        ];
        if (
            versions.isEmpty() ||
            String.isBlank(FinalSpecStore.read(versions[0]))
        ) {
            throw new AuraHandledException(UNAVAILABLE);
        }
        return versions[0];
    }

    private static String getFormTargetObject(Map<String, Object> spec) {
        Map<String, Object> form = asMap(spec.get('form'));
        if (form == null)
            return null;
        String s = (String) form.get('targetObject');
        return String.isNotBlank(s) ? s : null;
    }

    private static void inspectLookups(
        Map<String, Object> spec,
        String formTargetObject,
        Map<String, String> lookupObjectsByElementId,
        List<Map<String, Object>> lookupDescriptors,
        Map<String, Set<Schema.SObjectType>> polymorphicTargetsByElementId
    ) {
        for (Object pageObj : asList(spec.get('pages'))) {
            Map<String, Object> page = asMap(pageObj);
            if (page == null)
                continue;
            for (Object secObj : asList(page.get('sections'))) {
                Map<String, Object> sec = asMap(secObj);
                if (sec == null)
                    continue;
                for (Object elObj : asList(sec.get('elements'))) {
                    Map<String, Object> el = asMap(elObj);
                    if (el == null)
                        continue;
                    String elId = (String) el.get('id');
                    Map<String, Object> config = asMap(el.get('config'));
                    String inputType = config != null
                        ? (String) config.get('inputType')
                        : null;
                    if (inputType != 'reference')
                        continue;

                    // R5 — a Final binding is an OBJECT ({object, field}), not a
                    // String. The previous `(String) el.get('binding')` cast threw
                    // TypeException on EVERY normally bound element, lookup or
                    // not, so getLookupPlan could not survive a real published
                    // spec. A bare String is still honoured for simple specs.
                    String bindObject = bindingObject(
                        el.get('binding'),
                        formTargetObject
                    );
                    String bindField = bindingField(el.get('binding'));
                    if (
                        String.isBlank(bindObject) || String.isBlank(bindField)
                    ) {
                        // A Freeform Record lookup question is unbound: its
                        // object is the one the author picked, from the
                        // PUBLISHED spec. Records are still read under the
                        // respondent's own access (LDS), so naming an object
                        // grants nothing (IMPL_PLAN_F2_AUTOFILL 6.6).
                        String picked = config == null
                            ? null
                            : str(config.get('referenceTo'));
                        Schema.SObjectType pickedType = picked == null
                            ? null
                            : Schema.getGlobalDescribe()
                                  .get(picked.toLowerCase());
                        if (
                            pickedType != null &&
                            pickedType.getDescribe().isAccessible()
                        ) {
                            String name = pickedType.getDescribe().getName();
                            lookupObjectsByElementId.put(elId, name);
                            lookupDescriptors.add(
                                new Map<String, Object>{
                                    'elementId' => elId,
                                    'objectApiName' => name
                                }
                            );
                        }
                        continue;
                    }

                    Map<String, Schema.SObjectField> fieldMap = fieldsOf(
                        bindObject
                    );
                    if (fieldMap == null)
                        continue;
                    Schema.SObjectField f = fieldMap.get(
                        bindField.toLowerCase()
                    );
                    if (f == null)
                        continue;

                    Schema.DescribeFieldResult fd = f.getDescribe();
                    if (
                        !fd.isAccessible() ||
                        fd.getType() != Schema.DisplayType.REFERENCE
                    ) {
                        continue;
                    }

                    // The target comes from Describe, never from a
                    // client-authored `referenceTo`.
                    List<Schema.SObjectType> refToList = fd.getReferenceTo();
                    if (refToList == null || refToList.isEmpty())
                        continue;
                    if (refToList.size() > 1) {
                        // Polymorphic (Task "Related To"). No single object is
                        // published for the picker, which renders natively
                        // anyway. The rules loop resolves each rule's chosen
                        // object against this set.
                        polymorphicTargetsByElementId.put(
                            elId,
                            new Set<Schema.SObjectType>(refToList)
                        );
                        continue;
                    }

                    String refName = refToList[0].getDescribe().getName();
                    lookupObjectsByElementId.put(elId, refName);
                    lookupDescriptors.add(
                        new Map<String, Object>{
                            'elementId' => elId,
                            'objectApiName' => refName
                        }
                    );
                }
            }
        }
    }

    private static List<Map<String, Object>> extractAccessibleMappings(
        Map<String, Object> rule,
        String objectApiName
    ) {
        List<Map<String, Object>> mappings = new List<Map<String, Object>>();

        for (Object mObj : asList(rule.get('mappings'))) {
            Map<String, Object> m = asMap(mObj);
            if (m == null)
                continue;
            String fromField = (String) m.get('from');
            String toEl = (String) m.get('to');
            if (String.isNotBlank(fromField) && String.isNotBlank(toEl)) {
                // A field or one hop the respondent may read (7.1); an
                // unreadable one is left out, never blanked.
                FinalAutofillRules.ResolvedPath p = FinalAutofillRules.readablePath(
                    objectApiName,
                    fromField
                );
                if (p != null) {
                    mappings.add(
                        new Map<String, Object>{
                            'from' => p.path,
                            'to' => toEl
                        }
                    );
                }
            }
        }
        return mappings;
    }

    private static Map<String, Object> asMap(Object obj) {
        return obj instanceof Map<String, Object>
            ? (Map<String, Object>) obj
            : null;
    }

    /**
     * Binding-shape helpers (R5). A Final element binding is
     * `{ object: 'Case', field: 'AccountId' }`. Some simple/older specs carry a
     * bare field-name String, which implicitly belongs to the form's target
     * object. Anything else yields null and the caller skips the element —
     * never a hard cast, which is what broke getLookupPlan.
     */
    private static String bindingObject(Object binding, String fallbackObject) {
        Map<String, Object> b = asMap(binding);
        if (b != null) {
            String o = (String) b.get('object');
            return String.isNotBlank(o) ? o : fallbackObject;
        }
        if (binding instanceof String && String.isNotBlank((String) binding)) {
            return fallbackObject;
        }
        return null;
    }

    private static String str(Object o) {
        return o instanceof String && String.isNotBlank((String) o)
            ? (String) o
            : null;
    }

    private static String bindingField(Object binding) {
        Map<String, Object> b = asMap(binding);
        if (b != null) {
            return (String) b.get('field');
        }
        return binding instanceof String ? (String) binding : null;
    }

    /** Describe field map for an object, memoised for the transaction. */
    private static Map<String, Map<String, Schema.SObjectField>> fieldMapCache = new Map<String, Map<String, Schema.SObjectField>>();

    private static Map<String, Schema.SObjectField> fieldsOf(
        String objectApiName
    ) {
        if (String.isBlank(objectApiName)) {
            return null;
        }
        String key = objectApiName.toLowerCase();
        if (fieldMapCache.containsKey(key)) {
            return fieldMapCache.get(key);
        }
        Map<String, Schema.SObjectField> result = null;
        Schema.SObjectType t = Schema.getGlobalDescribe().get(key);
        if (t != null && t.getDescribe().isAccessible()) {
            result = t.getDescribe().fields.getMap();
        }
        fieldMapCache.put(key, result);
        return result;
    }

    private static List<Object> asList(Object obj) {
        return obj instanceof List<Object>
            ? (List<Object>) obj
            : new List<Object>();
    }
}
