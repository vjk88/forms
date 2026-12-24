/**
 * FinalLookupController — the only door the browser gets.
 *
 * The client sends a search term, the current answers and ids. It never sends
 * filter criteria, a target object, or a field list; all of that is read from
 * the PUBLISHED spec here. A tampered payload therefore buys nothing: the worst
 * it can do is search what the author already published.
 *
 * Guests reach `search` only when the author opted that element in
 * (`lookupConfig.allowGuest`). The default is off.
 *
 * The one exception is `searchPreview`, for the Studio preview, which has no
 * published version yet. It takes the draft's config from the browser, so it
 * is for internal users only and runs in USER_MODE like every search: the config
 * can only ask for what the signed-in author could query anyway.
 */
public with sharing class FinalLookupController {
    private static final String UNAVAILABLE = 'This form is not available.';

    /**
     * Tests only: run resolveLinked's guest refusal without a site guest
     * user, so it is proven in every org (a scratch or packaging org has no
     * site). Never set outside a test.
     */
    @TestVisible
    private static Boolean treatAsGuest = false;

    @AuraEnabled
    public static List<FinalLookupService.Row> search(
        Id formId,
        Id versionId,
        String elementId,
        String term,
        String answersJson
    ) {
        Map<String, Object> cfg = publishedConfig(formId, versionId, elementId);
        if (
            UserInfo.getUserType() == 'Guest' &&
            cfg.get('allowGuest') != true
        ) {
            // Say nothing about why. A guest learns only that there is nothing
            // to see, never that a lookup exists and is restricted.
            return new List<FinalLookupService.Row>();
        }
        try {
            List<FinalLookupService.Row> rows = FinalLookupService.search(
                cfg,
                term,
                answersOf(answersJson)
            );
            FinalFormActivity.recordFilling(versionId);
            return rows;
        } catch (FinalLookupService.LookupException e) {
            throw new AuraHandledException(e.getMessage());
        }
    }

    /**
     * A site guest's search, for FinalGuestController.lookupSearch: the
     * caller has already gated the form (published AND public) and read its
     * active spec in system mode, because a guest cannot read form versions
     * itself. Same rule as `search`: nothing unless the author switched
     * "Allow guests" on, and never a reason why. The records themselves are
     * still read as the guest (USER_MODE, FinalLookupService).
     */
    public static List<FinalLookupService.Row> guestSearch(
        Id versionId,
        Map<String, Object> spec,
        String elementId,
        String term,
        String answersJson
    ) {
        Map<String, Object> cfg = String.isBlank(elementId)
            ? null
            : configFor(spec, elementId, null);
        if (cfg == null || cfg.get('allowGuest') != true) {
            return new List<FinalLookupService.Row>();
        }
        try {
            List<FinalLookupService.Row> rows = FinalLookupService.search(
                cfg,
                term,
                answersOf(answersJson)
            );
            FinalFormActivity.recordFilling(versionId);
            return rows;
        } catch (Exception e) {
            // Any failure, including a guest who can't read the object (the
            // platform's message would name it): nothing, never a reason.
            return new List<FinalLookupService.Row>();
        }
    }

    /**
     * DEFERRED 56: a lookup filled from a link (`?_a8tv=001…`, or a Form's
     * `?c__AccountId=001…`). Signed-in people only: a guest gets null, so a
     * public link can never reveal a record's name. The record must be of the
     * lookup's object, readable by this person (USER_MODE), and pass the
     * published filter judged on the answers the same link filled. Returns
     * the row a search would show, or null when it doesn't qualify.
     */
    @AuraEnabled
    public static FinalLookupService.Row resolveLinked(
        Id formId,
        Id versionId,
        String elementId,
        String recordId,
        String answersJson
    ) {
        if (UserInfo.getUserType() == 'Guest' || treatAsGuest) {
            return null;
        }
        Id rid;
        try {
            rid = Id.valueOf(recordId);
        } catch (Exception e) {
            return null;
        }
        Map<String, Object> cfg = configFor(
            publishedSpec(formId, versionId),
            elementId,
            rid
        );
        if (cfg == null) {
            return null;
        }
        try {
            return FinalLookupService.row(cfg, rid, answersOf(answersJson));
        } catch (FinalLookupService.LookupException e) {
            return null;
        }
    }

    /** More lookups than any one form's text shows; also the query budget. */
    private static final Integer MAX_NAMES = 20;

    /**
     * Answers inside text (DEFERRED 80): the names of picked records, for the
     * text that shows them. Signed-in people only, and only records they can
     * read (USER_MODE), so it says no more than opening the record would. A
     * record with no readable name is left out.
     */
    @AuraEnabled
    public static Map<String, String> recordNames(List<String> recordIds) {
        Map<String, String> names = new Map<String, String>();
        if (
            recordIds == null ||
            UserInfo.getUserType() == 'Guest' ||
            treatAsGuest
        ) {
            return names;
        }
        Integer left = MAX_NAMES;
        for (String recordId : new Set<String>(recordIds)) {
            if (left-- == 0) {
                break;
            }
            try {
                Id rid = Id.valueOf(recordId);
                FinalLookupService.Row found = FinalLookupService.row(
                    new Map<String, Object>{
                        'targetObject' => rid.getSobjectType()
                            .getDescribe()
                            .getName()
                    },
                    rid,
                    new Map<String, Object>()
                );
                if (found != null && String.isNotBlank(found.title)) {
                    names.put(recordId, found.title);
                }
            } catch (Exception e) {
                continue; // not a record this person can name
            }
        }
        return names;
    }

    /**
     * The Studio preview: search with the draft's own lookup config. Fields
     * are still checked against describe and every value is bound
     * (FinalLookupService), and the query runs as the signed-in user.
     */
    @AuraEnabled
    public static List<FinalLookupService.Row> searchPreview(
        String configJson,
        String term,
        String answersJson
    ) {
        // Studio authors only: never a guest, and never a portal user, for
        // whom a free-form config would be a general record browser.
        if (UserInfo.getUserType() != 'Standard') {
            throw new AuraHandledException(UNAVAILABLE);
        }
        Map<String, Object> cfg = null;
        try {
            cfg = asMap(JSON.deserializeUntyped(configJson));
        } catch (Exception e) {
            cfg = null;
        }
        if (cfg == null) {
            throw new AuraHandledException('This lookup is not configured.');
        }
        try {
            return FinalLookupService.search(cfg, term, answersOf(answersJson));
        } catch (FinalLookupService.LookupException e) {
            throw new AuraHandledException(e.getMessage());
        }
    }

    /**
     * Authoring: the objects a lookup question can search (IMPL_PLAN_F2_AUTOFILL
     * 6.0). A lookup only READS existing records, so this is every object the
     * author can see and query, setup objects like User included — unlike the
     * mapping screen's list, which needs create permission.
     */
    @AuraEnabled(cacheable=true)
    public static List<Map<String, String>> listLookupObjects() {
        if (UserInfo.getUserType() == 'Guest') {
            throw new AuraHandledException('Unauthorized');
        }
        List<Map<String, String>> out = new List<Map<String, String>>();
        for (Schema.SObjectType st : Schema.getGlobalDescribe().values()) {
            try {
                Schema.DescribeSObjectResult d = st.getDescribe();
                if (
                    d.isAccessible() &&
                    d.isQueryable() &&
                    !d.isDeprecatedAndHidden() &&
                    !d.isCustomSetting() &&
                    !FinalFormCreateController.isSystemTable(d.getName()) &&
                    !unsearchable(d.getName())
                ) {
                    out.add(
                        new Map<String, String>{
                            'label' => d.getLabel(),
                            'value' => d.getName()
                        }
                    );
                }
            } catch (Exception ignored) {
                // Some describes throw for restricted types — skip them.
            }
        }
        out.sort(new ByLabel());
        return out;
    }

    /**
     * Objects a lookup search can't run against: custom metadata, big and
     * external objects, and system tables Salesforce only lets you query
     * with particular filters. Offering one would let an author set up a
     * lookup whose every search fails.
     */
    private static final Set<String> RESTRICTED = new Set<String>{
        'contentdocumentlink',
        'fielddefinition',
        'entitydefinition',
        'entityparticle',
        'userrecordaccess',
        'recordactionhistory',
        'flowrecordrelation',
        'datatype',
        'publisher',
        'relationshipdomain',
        'relationshipinfo',
        'searchlayout',
        'userentityaccess',
        'userfieldaccess',
        'ownerchangeoptioninfo',
        'picklistvalueinfo',
        'userapproutenamelist'
    };

    private static Boolean unsearchable(String name) {
        String n = name.toLowerCase();
        return n.endsWith('__mdt') ||
            n.endsWith('__b') ||
            n.endsWith('__x') ||
            n.endsWith('__e') ||
            RESTRICTED.contains(n);
    }

    private class ByLabel implements System.Comparator<Map<String, String>> {
        public Integer compare(Map<String, String> a, Map<String, String> b) {
            return a.get('label').compareTo(b.get('label'));
        }
    }

    /**
     * Authoring: the fields an author may filter, display or search on, for one
     * object, plus one level of relationship for the picker to drill into.
     * Never reachable by a guest — this is Studio only.
     */
    @AuraEnabled(cacheable=true)
    public static Map<String, Object> describeLookupFields(
        String objectApiName,
        String relationshipName
    ) {
        return describeFor(objectApiName, relationshipName, true);
    }

    /**
     * Authoring: the fields Autofill may READ, filterable or not — long text
     * can't be used in a WHERE clause but can fill an answer
     * (IMPL_PLAN_F2_AUTOFILL 6.3). Same shape as describeLookupFields.
     */
    @AuraEnabled(cacheable=true)
    public static Map<String, Object> describeReadableFields(
        String objectApiName,
        String relationshipName
    ) {
        return describeFor(objectApiName, relationshipName, false);
    }

    private static Map<String, Object> describeFor(
        String objectApiName,
        String relationshipName,
        Boolean filterableOnly
    ) {
        if (UserInfo.getUserType() == 'Guest') {
            throw new AuraHandledException('Unauthorized');
        }
        Schema.SObjectType tp = Schema.getGlobalDescribe().get(objectApiName);
        if (tp == null) {
            throw new AuraHandledException('Unknown object.');
        }
        Schema.SObjectType target = tp;
        String prefix = '';
        if (String.isNotBlank(relationshipName)) {
            target = hop(tp, relationshipName);
            if (target == null) {
                throw new AuraHandledException('Unknown relationship.');
            }
            prefix = relationshipName + '.';
        }

        List<Map<String, Object>> fields = new List<Map<String, Object>>();
        List<Map<String, Object>> rels = new List<Map<String, Object>>();
        for (
            Schema.SObjectField f : target.getDescribe()
                .fields.getMap()
                .values()
        ) {
            Schema.DescribeFieldResult d = f.getDescribe();
            if (!d.isAccessible()) {
                continue;
            }
            if (!filterableOnly || d.isFilterable()) {
                fields.add(
                    new Map<String, Object>{
                        'path' => prefix + d.getName(),
                        'label' => d.getLabel(),
                        'type' => String.valueOf(d.getType()).toLowerCase(),
                        'picklistValues' => picklistOf(d, true),
                        'inactivePicklistValues' => picklistOf(d, false)
                    }
                );
            }
            // Only offer a further hop when we are still at the root; deeper
            // drilling is allowed by the compiler but would bury the author.
            if (
                String.isBlank(prefix) &&
                d.getType() == Schema.DisplayType.REFERENCE &&
                String.isNotBlank(d.getRelationshipName()) &&
                d.getReferenceTo() != null &&
                d.getReferenceTo().size() == 1
            ) {
                rels.add(
                    new Map<String, Object>{
                        'name' => d.getRelationshipName(),
                        'label' => d.getLabel(),
                        'object' => String.valueOf(d.getReferenceTo()[0])
                    }
                );
            }
        }
        return new Map<String, Object>{
            'fields' => fields,
            'relationships' => rels
        };
    }

    // ------------------------------------------------------------- internals

    private static Schema.SObjectType hop(
        Schema.SObjectType source,
        String relationshipName
    ) {
        for (
            Schema.SObjectField f : source.getDescribe()
                .fields.getMap()
                .values()
        ) {
            Schema.DescribeFieldResult d = f.getDescribe();
            if (
                d.getType() == Schema.DisplayType.REFERENCE &&
                relationshipName.equalsIgnoreCase(d.getRelationshipName()) &&
                d.getReferenceTo() != null &&
                d.getReferenceTo().size() == 1
            ) {
                return d.getReferenceTo()[0];
            }
        }
        return null;
    }

    /**
     * A picklist's values: the active ones (`active` true) or the inactive
     * ones (false). Inactive values are listed apart so the condition editor
     * can offer them, marked, for a rule on a record field - old records can
     * still hold them - and never mixes them in with the live choices.
     */
    @TestVisible
    private static List<String> picklistOf(
        Schema.DescribeFieldResult d,
        Boolean active
    ) {
        List<String> out = new List<String>();
        if (
            d.getType() == Schema.DisplayType.PICKLIST ||
            d.getType() == Schema.DisplayType.MULTIPICKLIST
        ) {
            for (Schema.PicklistEntry e : d.getPicklistValues()) {
                if (e.isActive() == active) {
                    out.add(e.getValue());
                }
            }
        }
        return out;
    }

    /** The element's config, straight from the active published version. */
    @TestVisible
    private static Map<String, Object> publishedConfig(
        Id formId,
        Id versionId,
        String elementId
    ) {
        if (String.isBlank(elementId)) {
            throw new AuraHandledException(UNAVAILABLE);
        }
        Map<String, Object> cfg = configFor(
            publishedSpec(formId, versionId),
            elementId,
            null
        );
        if (cfg == null) {
            throw new AuraHandledException(UNAVAILABLE);
        }
        return cfg;
    }

    /** The active published version's spec, or UNAVAILABLE. */
    private static Map<String, Object> publishedSpec(Id formId, Id versionId) {
        if (formId == null || versionId == null) {
            throw new AuraHandledException(UNAVAILABLE);
        }
        List<Form_Version__c> versions = [
            SELECT Id, Spec_JSON__c, Spec_JSON_2__c, Spec_JSON_3__c
            FROM Form_Version__c
            WHERE
                Id = :versionId
                AND Form__c = :formId
                AND Status__c = 'Published'
                AND Form__r.Status__c = 'Published'
            WITH USER_MODE
            LIMIT 1
        ];
        if (
            versions.isEmpty() ||
            String.isBlank(FinalSpecStore.read(versions[0]))
        ) {
            throw new AuraHandledException(UNAVAILABLE);
        }
        return (Map<String, Object>) JSON.deserializeUntyped(
            FinalSpecStore.read(versions[0])
        );
    }

    /**
     * The lookup config for one published element (DEFERRED 56, plan §5.6).
     *
     * `lookupConfig` when it names an object. Otherwise a minimal config built
     * from the element itself: the bound field's reference target (a plain
     * bound Form lookup has no `lookupConfig` at all), or an unbound lookup's
     * `config.referenceTo`. That minimal config searches the object's name
     * field with no extra filter. Before this, a plain bound lookup on the
     * site — drawn as our own search box because the guest spec strips the
     * binding — threw "This form is not available." on every search.
     *
     * A polymorphic field has several targets: `recordId` picks the one it
     * belongs to; without one there is no single object, so null.
     * Salesforce's own lookup filters on the field stay enforced at save.
     */
    @TestVisible
    private static Map<String, Object> configFor(
        Map<String, Object> spec,
        String elementId,
        Id recordId
    ) {
        Map<String, Object> el = findElement(spec, elementId);
        if (el == null) {
            return null;
        }
        Map<String, Object> cfg = asMap(el.get('lookupConfig'));
        if (
            cfg != null && String.isNotBlank((String) cfg.get('targetObject'))
        ) {
            return cfg;
        }
        Map<String, Object> elCfg = asMap(el.get('config'));
        String input = elCfg == null ? null : (String) elCfg.get('inputType');
        if (cfg == null && input != 'reference' && input != 'lookup') {
            return null; // not a lookup
        }
        String target = boundTarget(asMap(el.get('binding')), recordId);
        if (target == null && elCfg != null) {
            Object ref = elCfg.get('referenceTo');
            target = ref instanceof String ? (String) ref : null;
        }
        if (String.isBlank(target)) {
            return null;
        }
        Map<String, Object> out = cfg == null
            ? new Map<String, Object>()
            : cfg.clone();
        out.put('targetObject', target);
        return out;
    }

    /** The object a bound reference field points at (one, or the record's). */
    private static String boundTarget(
        Map<String, Object> binding,
        Id recordId
    ) {
        if (binding == null) {
            return null;
        }
        String objectName = (String) binding.get('object');
        String fieldName = (String) binding.get('field');
        Schema.SObjectType tp = String.isBlank(objectName)
            ? null
            : Schema.getGlobalDescribe().get(objectName);
        Schema.SObjectField f = tp == null || String.isBlank(fieldName)
            ? null
            : tp.getDescribe().fields.getMap().get(fieldName);
        if (f == null) {
            return null;
        }
        List<Schema.SObjectType> targets = f.getDescribe().getReferenceTo();
        if (targets.size() == 1) {
            return targets[0].getDescribe().getName();
        }
        if (recordId != null && targets.contains(recordId.getSobjectType())) {
            return recordId.getSobjectType().getDescribe().getName();
        }
        return null;
    }

    private static Map<String, Object> findElement(
        Map<String, Object> spec,
        String elementId
    ) {
        for (Object pageObj : asList(spec.get('pages'))) {
            Map<String, Object> page = asMap(pageObj);
            if (page == null) {
                continue;
            }
            for (Object secObj : asList(page.get('sections'))) {
                Map<String, Object> sec = asMap(secObj);
                if (sec == null) {
                    continue;
                }
                for (Object elObj : asList(sec.get('elements'))) {
                    Map<String, Object> el = asMap(elObj);
                    if (el == null || elementId != (String) el.get('id')) {
                        continue;
                    }
                    return el;
                }
            }
        }
        return null;
    }

    private static Map<String, Object> answersOf(String payload) {
        if (String.isBlank(payload)) {
            return new Map<String, Object>();
        }
        try {
            Object parsed = JSON.deserializeUntyped(payload);
            Map<String, Object> m = asMap(parsed);
            return m == null ? new Map<String, Object>() : m;
        } catch (Exception e) {
            return new Map<String, Object>();
        }
    }

    private static Map<String, Object> asMap(Object o) {
        return o instanceof Map<String, Object>
            ? (Map<String, Object>) o
            : null;
    }

    private static List<Object> asList(Object o) {
        return o instanceof List<Object>
            ? (List<Object>) o
            : new List<Object>();
    }
}
