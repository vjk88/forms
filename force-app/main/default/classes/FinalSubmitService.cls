/**
 * FinalSubmitService — the shared form-submission engine (Phase A, slice A1).
 *
 * ONE mapping/savepoint engine, TWO postures. Extracted from
 * FinalSubmitController so the internal and guest submit paths run identical
 * spec→record mapping, type coercion, and atomic parent+repeat-children DML —
 * differing ONLY in how the write is authorized:
 *
 *   INTERNAL — the running user's own CRUD/FLS: Security.stripInaccessible
 *              (CREATABLE) then `insert as user`. Byte-for-byte the
 *              pre-refactor FinalSubmitController behavior.
 *   GUEST    — the PUBLISHED SPEC is the allow-list. The field walk only ever
 *              maps fields the spec binds, so a guest can never name an object
 *              or field by crafting a payload. DML runs
 *              Database.insert(records, true, AccessLevel.SYSTEM_MODE) —
 *              system mode stated EXPLICITLY (guests own nothing; user-mode DML
 *              would fail, and v67 flips the default to user mode). The hard
 *              gate + spec allow-list are the trust boundary, not sharing.
 *              Callers (FinalGuestController) own the gating and the
 *              guests-never-update rule.
 *
 * `inherited sharing`: runs with-sharing under FinalSubmitController and
 * without-sharing under FinalGuestController; the guest DML is SYSTEM_MODE so
 * the sharing keyword is moot on that path.
 */
public inherited sharing class FinalSubmitService {
    public static final String VERSION_CHANGED = 'This form changed. Reload it before submitting.';

    public enum Posture {
        INTERNAL,
        GUEST
    }

    /**
     * WHERE a set of answers is stored.
     *
     * Survey and Freeform run the same walk over the same spec and build the
     * same rows; they differ only in which two objects receive them and
     * whether survey analytics apply. One descriptor instead of a second copy
     * of 200 lines - the value columns share their API names precisely so
     * this can work.
     */
    private class AnswerSink {
        SObjectType answerType;
        String parentField;
        Boolean writesAnswerType;
        Boolean appliesAnalytics;
        Integer rowLimit;

        AnswerSink(
            SObjectType answerType,
            String parentField,
            Boolean writesAnswerType,
            Boolean appliesAnalytics
        ) {
            this.answerType = answerType;
            this.parentField = parentField;
            this.writesAnswerType = writesAnswerType;
            this.appliesAnalytics = appliesAnalytics;
        }

        SObject newRow(Id parentId) {
            SObject row = answerType.newSObject();
            row.put(parentField, parentId);
            return row;
        }

        void addRow(List<SObject> rows, SObject row) {
            if (rowLimit != null && rows.size() >= rowLimit) {
                throw tooManyEntries();
            }
            rows.add(row);
        }
    }

    private static AnswerSink surveySink() {
        return new AnswerSink(
            Form_Response_Answer__c.SObjectType,
            'Form_Response__c',
            false,
            true
        );
    }

    private static AnswerSink freeformSink() {
        return new AnswerSink(
            Form_Submission_Answer__c.SObjectType,
            'Form_Submission__c',
            true,
            false
        );
    }

    public class SubmitOutcome {
        public Id recordId;
        public Integer childCount;
        /** Populated INSTEAD of recordId when the save was rejected and the
         *  caller is entitled to field-level detail (never a guest). */
        public List<FieldError> errors;
        /** This attempt was already saved earlier: nothing new happened. */
        public Boolean replayed = false;
        /** Who sent it, as matched before the save (null = not looked up). */
        public FinalEmailService.Match respondent;
    }

    /**
     * One rejected write, carrying the fields it blames.
     *
     * The old build returned this shape and the respondent landed on the exact
     * field that failed; the rebuild collapsed every failure into a single
     * sentence, so a validation rule on one field told the respondent nothing
     * about which. `fields` may be empty — object-level and cross-field rules
     * name nothing, and those become a form-level message.
     */
    public class FieldError {
        @AuraEnabled
        public String message;
        @AuraEnabled
        public List<String> fields;
        /** The question a refusal is about, when our own checks know it (answer
         *  validation, lookups). The browser routes on it directly; a guest
         *  gets ONLY this, never `fields` (field API names are withheld from
         *  guests, FinalGuestController.projectForGuest). */
        @AuraEnabled
        public String elementId;
        /** The repeating group a refused related record came from; blank
         *  for the main record (IMPL_PLAN_RELATED_RECORDS §4). */
        @AuraEnabled
        public String sectionId;
        /** Zero-based position of that entry in the list AS SENT, blank
         *  entries included. Null for the main record. */
        @AuraEnabled
        public Integer entryIndex;
        /** The existing related record a refusal is about, when it has no
         *  entry in the list as sent (a row marked for delete). */
        @AuraEnabled
        public Id recordId;
    }

    // ------------------------------------------------- lookup enforcement

    /**
     * The submit-time half of the lookup contract.
     *
     * The browser filtered a dropdown; that is UX, not security. Every lookup
     * answer is re-checked here against the SAME compiled filter the search
     * used, under the submitting user's own permissions. A record that no
     * longer qualifies is refused before anything is written, so a form can
     * never half-save around a bad reference.
     *
     * A guest is told a field is not acceptable and nothing else — naming the
     * filter would describe data they cannot see.
     */
    private static List<FieldError> lookupErrors(
        Map<String, Object> spec,
        Map<String, Object> answers,
        Posture mode
    ) {
        List<FieldError> out = new List<FieldError>();
        if (answers == null || answers.isEmpty()) {
            return out;
        }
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
                    if (el == null) {
                        continue;
                    }
                    Map<String, Object> cfg = asMap(el.get('lookupConfig'));
                    if (cfg == null) {
                        continue;
                    }
                    String elId = (String) el.get('id');
                    Object raw = answers.get(elId);
                    if (
                        !(raw instanceof String) || String.isBlank((String) raw)
                    ) {
                        continue; // nothing chosen is not a violation
                    }
                    Id chosen;
                    try {
                        chosen = Id.valueOf((String) raw);
                    } catch (Exception e) {
                        out.add(
                            lookupError(el, mode, 'is not a valid selection.')
                        );
                        continue;
                    }
                    Set<Id> ok = FinalLookupService.verify(
                        cfg,
                        new Set<Id>{ chosen },
                        answers
                    );
                    if (!ok.contains(chosen)) {
                        out.add(
                            lookupError(
                                el,
                                mode,
                                'is no longer available for the answers on this form.'
                            )
                        );
                    }
                }
            }
        }
        return out;
    }

    private static FieldError lookupError(
        Map<String, Object> el,
        Posture mode,
        String reason
    ) {
        FieldError fe = new FieldError();
        fe.elementId = (String) el.get('id');
        String label = (String) el.get('label');
        if (mode == Posture.GUEST) {
            fe.message = 'One of your answers could not be accepted.';
        } else {
            fe.message =
                (String.isBlank(label) ? 'That selection' : label) +
                ' ' +
                reason;
        }
        // The client routes by bound field name; an unbound question has none
        // and becomes a form-level message rather than a mis-aimed one.
        fe.fields = new List<String>();
        Map<String, Object> binding = asMap(el.get('binding'));
        String field = binding == null ? null : (String) binding.get('field');
        if (String.isNotBlank(field)) {
            fe.fields.add(field);
        }
        return fe;
    }

    /**
     * DmlException → per-field errors.
     *
     * `getDmlFieldNames` (NOT `getDmlFields`, which returns SObjectField
     * tokens) gives the API names the spec already binds, so the client maps
     * them straight to elements with no describe call.
     */
    private static List<FieldError> dmlErrors(DmlException e) {
        List<FieldError> out = new List<FieldError>();
        for (Integer i = 0; i < e.getNumDml(); i++) {
            FieldError fe = new FieldError();
            fe.message = e.getDmlMessage(i);
            fe.fields = e.getDmlFieldNames(i) == null
                ? new List<String>()
                : e.getDmlFieldNames(i);
            out.add(fe);
        }
        if (out.isEmpty()) {
            FieldError fe = new FieldError();
            fe.message = e.getMessage();
            fe.fields = new List<String>();
            out.add(fe);
        }
        return out;
    }

    /**
     * Maps an already-parsed payload onto the spec's bound target object and
     * repeat children, inserting everything inside ONE savepoint. The caller
     * owns loading/gating the spec and parsing both JSON blobs.
     */
    public static SubmitOutcome run(
        Map<String, Object> spec,
        Map<String, Object> payload,
        Posture mode
    ) {
        return run(spec, payload, null, mode);
    }

    /**
     * 4-arg entry: versionId is the SERVER-loaded version identity — never
     * client-claimed (IMPL_PLAN_SURVEY_S1 rev-2 trust fix). The form path
     * ignores it; the survey path anchors the response row to it.
     */
    public static SubmitOutcome run(
        Map<String, Object> spec,
        Map<String, Object> payload,
        Id versionId,
        Posture mode
    ) {
        return run(spec, payload, versionId, mode, null);
    }

    /**
     * 5-arg entry: `linkRecordId` is the record a personalized link carried,
     * as FinalLinkService verified it (LinkSubmit.verifiedRecordId) - null
     * when there was no usable link. Never read from the payload. A Freeform
     * stores it for its mapping steps; a Survey stores it as "the record this
     * survey is about" (owner 2026-12-04).
     */
    public static SubmitOutcome run(
        Map<String, Object> spec,
        Map<String, Object> payload,
        Id versionId,
        Posture mode,
        Id linkRecordId
    ) {
        // Three types, three paths, and NO fallback: an unrecognized type
        // used to land in the object path below and fail complaining about a
        // missing target object, which described the wrong problem.
        String formType = FinalFormTypes.fromSpecOrDefault(
            spec,
            FinalFormTypes.FORM
        );
        if (formType == FinalFormTypes.SURVEY) {
            return runSurvey(spec, payload, versionId, mode, linkRecordId);
        }
        if (formType == FinalFormTypes.FREEFORM) {
            return runFreeform(spec, payload, versionId, mode, linkRecordId);
        }
        Map<String, Object> answers = asMap(payload.get('answers'));
        Map<String, Object> repeats = asMap(payload.get('repeats'));
        // rows marked for delete on a record page (slice 3): sectionId → ids
        Map<String, Object> repeatDeletes = asMap(payload.get('repeatDeletes'));

        Map<String, Object> form = asMap(spec.get('form'));
        String targetObject = form == null
            ? null
            : (String) form.get('targetObject');
        if (String.isBlank(targetObject)) {
            throw new AuraHandledException(
                'This form has no target object to save to.'
            );
        }
        Schema.SObjectType parentType = Schema.getGlobalDescribe()
            .get(targetObject);
        if (parentType == null) {
            throw new AuraHandledException('Unknown object: ' + targetObject);
        }

        // one walk splits parent-scope bindings from repeat sections. Only
        // fields the SPEC binds are ever collected — this is the guest
        // allow-list, by construction (a client-named field is impossible).
        Map<String, Object> parentBindings = new Map<String, Object>();
        // every field a question binds, answered or not (lower-cased): a
        // tracking value never competes with a question's own field
        Set<String> boundFields = new Set<String>();
        List<RepeatPlan> repeatPlans = new List<RepeatPlan>();
        for (Object pageObj : asList(spec.get('pages'))) {
            for (Object secObj : asList(asMap(pageObj).get('sections'))) {
                Map<String, Object> sec = asMap(secObj);
                Map<String, Object> repeatCfg = asMap(sec.get('repeat'));
                if (repeatCfg != null) {
                    RepeatPlan plan = repeatPlan(asMap(pageObj), sec);
                    plan.recordFields = boundFields(plan);
                    plan.show = asMap(repeatCfg.get('show'));
                    plan.fills = FinalRepeatFill.parse(repeatCfg);
                    plan.allowDelete = repeatCfg.get('allowDelete') == true;
                    plan.childObject = (String) repeatCfg.get('childObject');
                    plan.relationshipField = (String) repeatCfg.get(
                        'relationshipField'
                    );
                    repeatPlans.add(plan);
                    continue;
                }
                for (Object elObj : asList(sec.get('elements'))) {
                    Map<String, Object> el = asMap(elObj);
                    Map<String, Object> binding = asMap(el.get('binding'));
                    String elId = (String) el.get('id');
                    if (
                        binding != null &&
                        String.isNotBlank((String) binding.get('field'))
                    ) {
                        boundFields.add(
                            ((String) binding.get('field')).toLowerCase()
                        );
                    }
                    if (
                        binding == null ||
                        String.isBlank((String) binding.get('field')) ||
                        !answers.containsKey(elId)
                    ) {
                        continue;
                    }
                    parentBindings.put(
                        (String) binding.get('field'),
                        answers.get(elId)
                    );
                }
            }
        }

        // Runtime intent comes from the explicit edit target, never the
        // authoring saveMode hint. Client IDs still grant no permissions.
        Map<String, Object> meta = asMap(payload.get('meta'));
        Object requestedId = meta == null ? null : meta.get('existingRecordId');
        Boolean isUpdate =
            requestedId != null &&
            (!(requestedId instanceof String) ||
            !String.isBlank((String) requestedId));
        if (!String.isBlank(getStr(meta, 'recordId'))) {
            throw new AuraHandledException(
                'Use existingRecordId to select the record to edit.'
            );
        }
        Id existingId = null;
        ListSave listSave = null;
        if (isUpdate) {
            // Belt to FinalGuestController's brace (it refuses an update spec
            // before reaching here). A guest must never update anything.
            if (mode == Posture.GUEST) {
                throw new AuraHandledException('This form is not available.');
            }
            existingId = idOrNull(requestedId);
            if (existingId == null) {
                throw new AuraHandledException(
                    'The existing record ID is invalid.'
                );
            }
            // A client-supplied id cannot be trusted to be the right SHAPE.
            // (It needs no trust to be the right PERMISSION: `update as user`
            // below means the caller can only touch what they already could.)
            if (existingId.getSObjectType() != parentType) {
                throw new AuraHandledException(
                    'This form saves to ' +
                        targetObject +
                        ', but the record it was given is not a ' +
                        targetObject +
                        ' record.'
                );
            }
            // On a record page each group is a related list of the record's
            // existing children (IMPL_PLAN_RELATED_RECORDS Part 2, slice 2):
            // an entry with `$id` changes that child, one without adds a new
            // one. Everything is checked here, before the first write.
            listSave = prepareListSave(
                repeatPlans,
                repeats,
                repeatDeletes,
                existingId
            );
            if (!listSave.errors.isEmpty()) {
                SubmitOutcome refused = new SubmitOutcome();
                refused.errors = listSave.errors;
                return refused;
            }
        } else {
            // Where the click came from (DEFERRED 56): written on CREATE
            // only, into the fields the published spec names.
            addLinkTracking(
                spec,
                meta,
                parentType,
                parentBindings,
                boundFields
            );
        }

        // Limits, the cap, the minimum and the row budget, before anything
        // is written (IMPL_PLAN_RELATED_RECORDS §5).
        // An edit sends no group answers (above), so there is nothing to
        // count: a record page is never refused for its lists' minimum.
        if (!isUpdate) {
            if (repeatDeletes != null && !repeatDeletes.isEmpty()) {
                throw FinalMappingRules.refusal(
                    'Existing records can only be deleted on a record page.'
                );
            }
            checkGroups(repeatPlans, repeats);
        }
        Integer groupRows = 0;
        for (RepeatPlan plan : repeatPlans) {
            groupRows += startedCount(plan, repeats);
        }
        checkBudget(groupRows);

        List<FieldError> badAnswers = FinalAnswerValidator.validate(
            spec,
            answers,
            repeats,
            isUpdate
        );
        if (!badAnswers.isEmpty()) {
            SubmitOutcome refused = new SubmitOutcome();
            refused.errors = badAnswers;
            return refused;
        }

        List<FieldError> badLookups = lookupErrors(spec, answers, mode);
        if (!badLookups.isEmpty()) {
            SubmitOutcome refused = new SubmitOutcome();
            refused.errors = badLookups;
            return refused;
        }

        Savepoint sp = Database.setSavepoint();
        try {
            SObject parent = buildRecord(parentType, parentBindings, isUpdate);
            SObject written = parent;
            Id parentId;
            if (isUpdate) {
                parent.put('Id', existingId);
                List<SObject> parentList = stripForUpdate(
                    new List<SObject>{ parent },
                    mode
                );
                doUpdate(parentList, mode);
                parentId = existingId;
            } else {
                List<SObject> parentList = stripForCreate(
                    new List<SObject>{ parent },
                    mode
                );
                doInsert(parentList, mode);
                parentId = parentList[0].Id;
                written = parentList[0];
            }

            Integer childCount = 0;
            if (listSave != null) {
                childCount += applyListUpdates(listSave, mode);
            }
            // the main record's values that new rows copy (P2.6): read
            // once, after it is written
            Set<String> fromFields = new Set<String>();
            for (RepeatPlan plan : repeatPlans) {
                for (FinalRepeatFill.Fill f : plan.fills) {
                    if (f.source != null) {
                        fromFields.add(f.source);
                    }
                }
            }
            Map<String, Object> parentValues = FinalRepeatFill.parentValues(
                parentType,
                parentId,
                written,
                fromFields,
                mode == Posture.GUEST
            );
            for (RepeatPlan plan : repeatPlans) {
                childCount += insertEntries(
                    plan,
                    repeats,
                    parentId,
                    mode,
                    parentValues
                );
            }

            // Inside the savepoint: a rejected file rolls the record back too.
            attachFiles(parentId, spec, payload, mode);

            SubmitOutcome res = new SubmitOutcome();
            res.recordId = parentId;
            res.childCount = childCount;
            return res;
        } catch (AuraHandledException e) {
            Database.rollback(sp);
            throw e;
        } catch (EntryDmlException e) {
            // a related record was refused: the errors already name the
            // group and the entry; guests still get the flat refusal
            Database.rollback(sp);
            if (mode == Posture.GUEST) {
                throw saveFailure();
            }
            SubmitOutcome res = new SubmitOutcome();
            res.errors = e.errors;
            return res;
        } catch (DmlException e) {
            Database.rollback(sp);
            // A GUEST is told nothing about which field of which object
            // rejected the write — a public form must not become a probe for
            // an org's validation rules. Guests keep the flat refusal.
            if (mode == Posture.GUEST) {
                throw saveFailure();
            }
            SubmitOutcome res = new SubmitOutcome();
            res.errors = dmlErrors(e);
            return res;
        } catch (Exception e) {
            Database.rollback(sp);
            throw saveFailure();
        }
    }

    private static AuraHandledException saveFailure() {
        String message = 'Your response could not be saved. Nothing was recorded.';
        AuraHandledException e = new AuraHandledException(message);
        e.setMessage(message);
        return e;
    }

    private class RepeatPlan {
        String sectionId;
        String title;
        String childObject;
        String relationshipField;
        List<Object> elements;
        /** Classic groups count only answers that can create a related record. */
        Map<String, String> recordFields;
        /** Null when the published limits are fine, else why not. */
        String limitProblem;
        Integer min = 1;
        Integer max = FinalPublishWarnings.MAX_ENTRIES_PER_GROUP;
        /** Neither the group nor its page carries a visibility rule. */
        Boolean alwaysShown = true;
        /** A look-only list: it takes no entries and has no minimum. */
        Boolean readOnly = false;
        /** The list's "Show" conditions (lookup filter shape), or null. */
        Map<String, Object> show;
        /** Rows may be deleted from this list (slice 3). */
        Boolean allowDelete = false;
        /** Fields set quietly on every new row (P2.6). */
        List<FinalRepeatFill.Fill> fills = new List<FinalRepeatFill.Fill>();
    }

    // ------------------------------------------ repeating groups (§4, §5)

    /**
     * Rows all groups may produce in one submission: related records for a
     * Form; answer rows plus their topic links for a Survey. A budget for
     * group-generated writes, leaving headroom for the rest of the
     * transaction; never a promise that arbitrary automation fits.
     */
    @TestVisible
    private static Integer groupRowBudget = 2000;

    /** Thrown inside the savepoint when a related record is refused, with
     *  the errors already naming the group and the entry. */
    private class EntryDmlException extends Exception {
        List<FieldError> errors;
    }

    /** A group's plan with the limits it RUNS with: blank/0 Max = 50, a
     *  positive Max above 50 (an older publish) is held to 50. */
    private static RepeatPlan repeatPlan(
        Map<String, Object> page,
        Map<String, Object> sec
    ) {
        RepeatPlan plan = new RepeatPlan();
        plan.sectionId = (String) sec.get('id');
        plan.title = sec.get('title') instanceof String
            ? (String) sec.get('title')
            : null;
        plan.elements = asList(sec.get('elements'));
        plan.alwaysShown = !hasRule(sec) && !hasRule(page);
        Map<String, Object> repeatCfg = asMap(sec.get('repeat'));
        plan.readOnly = repeatCfg != null && repeatCfg.get('readOnly') == true;
        Map<String, Object> cfg = asMap(sec.get('repeat'));
        Object rawMin = cfg == null ? null : cfg.get('min');
        Object rawMax = cfg == null ? null : cfg.get('max');
        Integer min = FinalPublishWarnings.isUnset(rawMin)
            ? 1
            : FinalPublishWarnings.wholeOrNull(rawMin);
        Integer max = FinalPublishWarnings.isUnset(rawMax)
            ? 0
            : FinalPublishWarnings.wholeOrNull(rawMax);
        Integer cap = FinalPublishWarnings.MAX_ENTRIES_PER_GROUP;
        Integer effective = max == null
            ? null
            : (max == 0 ? cap : Math.min(max, cap));
        if (
            min == null ||
            min < 0 ||
            min > cap ||
            max == null ||
            max < 0 ||
            min > effective
        ) {
            plan.limitProblem =
                'The entry limits for ' +
                (String.isBlank(plan.title)
                    ? 'a repeating group'
                    : plan.title) +
                ' need to be corrected by the form owner.';
            return plan;
        }
        plan.min = min;
        plan.max = effective;
        return plan;
    }

    /** A visibility block with at least one rule. */
    private static Boolean hasRule(Map<String, Object> node) {
        Map<String, Object> vis = node == null
            ? null
            : asMap(node.get('visibility'));
        return vis != null && !asList(vis.get('rules')).isEmpty();
    }

    /** Blank: nothing, a blank string, an empty list or map. `false` is an
     *  answer, as in the browser (finalRepeatGroups.isBlankAnswer). */
    private static Boolean isBlankValue(Object v) {
        if (v == null) {
            return true;
        }
        if (v instanceof String) {
            return String.isBlank((String) v);
        }
        if (v instanceof List<Object>) {
            return ((List<Object>) v).isEmpty();
        }
        if (v instanceof Map<String, Object>) {
            return ((Map<String, Object>) v).isEmpty();
        }
        return false;
    }

    /** An entry with at least one answer for one of the group's questions. */
    private static Boolean isStarted(RepeatPlan plan, Object entryObj) {
        Map<String, Object> entry = asMap(entryObj);
        if (entry == null || entry.isEmpty()) {
            return false;
        }
        for (Object elObj : plan.elements) {
            Map<String, Object> el = asMap(elObj);
            String elId = el == null ? null : (String) el.get('id');
            if (
                elId != null &&
                (plan.recordFields == null ||
                plan.recordFields.containsKey(elId)) &&
                entry.containsKey(elId) &&
                !isBlankValue(entry.get(elId))
            ) {
                return true;
            }
        }
        return false;
    }

    private static List<Object> sentEntries(
        RepeatPlan plan,
        Map<String, Object> repeats
    ) {
        return repeats == null
            ? new List<Object>()
            : asList(repeats.get(plan.sectionId));
    }

    private static Integer startedCount(
        RepeatPlan plan,
        Map<String, Object> repeats
    ) {
        Integer n = 0;
        for (Object entry : sentEntries(plan, repeats)) {
            if (isStarted(plan, entry)) {
                n++;
            }
        }
        return n;
    }

    /**
     * Before anything is written: limits a respondent can meet, at most Max
     * (never above 50) items on the RAW list, blanks included, and the
     * minimum, for a group no rule can hide. A rule-hidden group is left out
     * of the payload on purpose and this server runs no rules, so there the
     * browser's check is the only one (IMPL_PLAN_RELATED_RECORDS §5).
     */
    private static void checkGroups(
        List<RepeatPlan> plans,
        Map<String, Object> repeats
    ) {
        for (RepeatPlan plan : plans) {
            if (plan.limitProblem != null) {
                throw FinalMappingRules.refusal(plan.limitProblem);
            }
            for (Object entry : sentEntries(plan, repeats)) {
                Map<String, Object> e = asMap(entry);
                if (e != null && e.containsKey(ID_KEY)) {
                    throw FinalMappingRules.refusal(
                        'Existing records can only be changed on a record page.'
                    );
                }
            }
            if (plan.readOnly) {
                // look-only: never shown on a form that creates a record,
                // so it can never send anything, and has no minimum
                if (!sentEntries(plan, repeats).isEmpty()) {
                    throw FinalMappingRules.refusal(
                        (String.isBlank(plan.title)
                            ? 'A read-only group'
                            : plan.title) + ' can’t take new entries.'
                    );
                }
                continue;
            }
            if (sentEntries(plan, repeats).size() > plan.max) {
                throw FinalMappingRules.refusal(
                    'Too many entries in ' +
                        (String.isBlank(plan.title)
                            ? 'a repeating group'
                            : plan.title) +
                        '.'
                );
            }
            if (plan.alwaysShown && startedCount(plan, repeats) < plan.min) {
                throw FinalMappingRules.refusal(
                    'Fill in at least ' +
                        plan.min +
                        (plan.min == 1 ? ' entry' : ' entries') +
                        (String.isBlank(plan.title)
                            ? '.'
                            : ' in ' + plan.title + '.')
                );
            }
        }
    }

    // ---------------------------- related lists on a record page (Part 2)

    /** The key an entry uses to name the existing record it changes. */
    @TestVisible
    private static final String ID_KEY = '$id';

    /** One existing child to update: its fields and where it was sent. */
    private class ChildUpdate {
        SObject record;
        String sectionId;
        Integer entryIndex;
    }

    /** What a record page's lists will write, checked before the first DML. */
    private class ListSave {
        List<FieldError> errors = new List<FieldError>();
        Map<Id, ChildUpdate> updates = new Map<Id, ChildUpdate>();
        /** Deduplicated: one record deleted through two lists is one row,
         *  kept only once EVERY list it came through allowed it. */
        Map<Id, String> deletes = new Map<Id, String>();
        /** The list title each delete came through, for conflict messages. */
        Map<Id, String> deletedIn = new Map<Id, String>();
        Map<Id, String> changedIn = new Map<Id, String>();
    }

    private static FieldError recordError(
        String message,
        String sectionId,
        Id recordId
    ) {
        FieldError fe = new FieldError();
        fe.message = message;
        fe.fields = new List<String>();
        fe.sectionId = sectionId;
        fe.recordId = recordId;
        return fe;
    }

    private static FieldError entryError(
        String message,
        String sectionId,
        Integer entryIndex
    ) {
        FieldError fe = new FieldError();
        fe.message = message;
        fe.fields = new List<String>();
        fe.sectionId = sectionId;
        fe.entryIndex = entryIndex;
        return fe;
    }

    /**
     * Every list's changes on a record page, checked as the user before
     * anything is written (IMPL_PLAN_RELATED_RECORDS P2.4 and the counts
     * contract of 2026-11-13):
     *  - a read-only list takes nothing;
     *  - at most 50 entries per list in one request;
     *  - every `$id` is a child of THIS record that matches the list's own
     *    conditions as stored now (a crafted id for someone else's Case is
     *    refused; changing Status so it leaves the list is fine);
     *  - Max judges only additions: members + new rows must fit, and a
     *    list is never refused for the state it was already in;
     *  - one record changed through two lists with two different values for
     *    the same field is refused.
     */
    private static ListSave prepareListSave(
        List<RepeatPlan> plans,
        Map<String, Object> repeats,
        Map<String, Object> repeatDeletes,
        Id parentId
    ) {
        ListSave out = new ListSave();
        for (RepeatPlan plan : plans) {
            List<Object> entries = sentEntries(plan, repeats);
            List<Object> rawDeletes = repeatDeletes == null
                ? new List<Object>()
                : asList(repeatDeletes.get(plan.sectionId));
            if (entries.isEmpty() && rawDeletes.isEmpty()) {
                continue;
            }
            String title = String.isBlank(plan.title)
                ? 'This list'
                : plan.title;
            if (plan.limitProblem != null) {
                throw FinalMappingRules.refusal(plan.limitProblem);
            }
            if (plan.readOnly) {
                throw FinalMappingRules.refusal(
                    title + ' is read-only, so nothing in it can be changed.'
                );
            }
            if (
                entries.size() + rawDeletes.size() >
                FinalPublishWarnings.MAX_ENTRIES_PER_GROUP
            ) {
                throw FinalMappingRules.refusal(
                    'Too many entries in ' + title + '.'
                );
            }
            if (!rawDeletes.isEmpty() && !plan.allowDelete) {
                // one forbidden origin refuses the whole Save; a permitted
                // list never vouches for a forbidden one
                throw FinalMappingRules.refusal(
                    'Records can’t be deleted from ' + title + '.'
                );
            }
            Schema.SObjectType childType = Schema.getGlobalDescribe()
                .get(plan.childObject);
            if (childType == null) {
                throw FinalMappingRules.refusal(
                    'Unknown object: ' + plan.childObject
                );
            }
            Schema.DescribeSObjectResult child = childType.getDescribe();
            FinalLookupService.Compiled c = plan.show == null
                ? new FinalLookupService.Compiled()
                : FinalLookupService.compile(
                      plan.show,
                      // the main record as stored, before this Save writes it
                      FinalLookupService.recordValues(
                          plan.show,
                          parentId.getSObjectType().getDescribe().getName(),
                          parentId
                      ),
                      child.getName()
                  );
            if (c.blocked) {
                throw FinalMappingRules.refusal(
                    title + ' can’t be saved: ' + c.blockedReason
                );
            }
            Map<String, String> fieldByElement = plan.recordFields;

            // which entries change which record
            Map<Id, Integer> indexById = new Map<Id, Integer>();
            Integer adds = 0;
            for (Integer i = 0; i < entries.size(); i++) {
                Map<String, Object> entry = asMap(entries[i]);
                if (entry == null) {
                    continue;
                }
                if (!entry.containsKey(ID_KEY)) {
                    if (isStarted(plan, entry)) {
                        adds++;
                    }
                    continue;
                }
                Id recordId = idOrNull(entry.get(ID_KEY));
                if (
                    recordId == null ||
                    recordId.getSObjectType() != childType
                ) {
                    out.errors.add(
                        entryError(
                            'This ' +
                                child.getLabel() +
                                ' can’t be changed here.',
                            plan.sectionId,
                            i
                        )
                    );
                    continue;
                }
                indexById.put(recordId, i);
            }
            // rows this list deletes: the record's own type, once each
            Set<Id> deleteIds = new Set<Id>();
            for (Object raw : rawDeletes) {
                Id recordId = idOrNull(raw);
                if (
                    recordId == null ||
                    recordId.getSObjectType() != childType
                ) {
                    throw FinalMappingRules.refusal(
                        'A ' + child.getLabel() + ' can’t be deleted here.'
                    );
                }
                deleteIds.add(recordId);
            }

            Map<String, Object> binds = new Map<String, Object>(c.binds);
            binds.put('parentId', parentId);
            String listWhere = plan.relationshipField + ' = :parentId';
            if (String.isNotBlank(c.whereClause)) {
                listWhere += ' AND (' + c.whereClause + ')';
            }

            // deletes: members of THIS list as stored now, as the user
            if (!deleteIds.isEmpty()) {
                Map<String, Object> delBinds = new Map<String, Object>(binds);
                delBinds.put('ids', deleteIds);
                Set<Id> found = new Set<Id>();
                for (
                    SObject rec : Database.queryWithBinds(
                        'SELECT Id FROM ' +
                            child.getName() +
                            ' WHERE Id IN :ids AND ' +
                            listWhere,
                        delBinds,
                        AccessLevel.USER_MODE
                    )
                ) {
                    found.add(rec.Id);
                }
                for (Id recordId : deleteIds) {
                    if (!found.contains(recordId)) {
                        out.errors.add(
                            recordError(
                                'This ' +
                                    child.getLabel() +
                                    ' no longer exists, or is no longer in ' +
                                    title +
                                    '.',
                                plan.sectionId,
                                recordId
                            )
                        );
                        continue;
                    }
                    out.deletes.put(recordId, plan.sectionId);
                    out.deletedIn.put(recordId, title);
                }
                // Min judges what this Save deletes: members − deletes + adds
                Integer members = Database.countQueryWithBinds(
                    'SELECT COUNT() FROM ' +
                        child.getName() +
                        ' WHERE ' +
                        listWhere,
                    binds,
                    AccessLevel.USER_MODE
                );
                if (members - deleteIds.size() + adds < plan.min) {
                    throw FinalMappingRules.refusal(
                        title +
                            ' needs at least ' +
                            plan.min +
                            ' ' +
                            (plan.min == 1
                                ? child.getLabel()
                                : child.getLabelPlural()) +
                            '. Undo a delete, or add one.'
                    );
                }
            }

            // membership, as stored now, as the user
            if (!indexById.isEmpty()) {
                Map<String, Object> idBinds = new Map<String, Object>(binds);
                idBinds.put('ids', indexById.keySet());
                Set<Id> members = new Set<Id>();
                for (
                    SObject rec : Database.queryWithBinds(
                        'SELECT Id FROM ' +
                            child.getName() +
                            ' WHERE Id IN :ids AND ' +
                            listWhere,
                        idBinds,
                        AccessLevel.USER_MODE
                    )
                ) {
                    members.add(rec.Id);
                }
                for (Id recordId : indexById.keySet()) {
                    Integer i = indexById.get(recordId);
                    if (!members.contains(recordId)) {
                        out.errors.add(
                            entryError(
                                'This ' +
                                    child.getLabel() +
                                    ' no longer exists, or is no longer in ' +
                                    title +
                                    '.',
                                plan.sectionId,
                                i
                            )
                        );
                        continue;
                    }
                    Map<String, Object> entry = asMap(entries[i]);
                    SObject record = childType.newSObject(recordId);
                    Map<String, Schema.SObjectField> fields = child.fields.getMap();
                    for (String elId : fieldByElement.keySet()) {
                        if (!entry.containsKey(elId)) {
                            continue; // only what the person changed
                        }
                        String fieldName = fieldByElement.get(elId);
                        if (fieldName == plan.relationshipField) {
                            continue; // the link is never the person's
                        }
                        Schema.SObjectField f = fields.get(fieldName);
                        if (f == null) {
                            continue;
                        }
                        record.put(
                            fieldName,
                            coerce(f.getDescribe().getType(), entry.get(elId))
                        );
                    }
                    out.changedIn.put(recordId, title);
                    ChildUpdate prior = out.updates.get(recordId);
                    if (prior == null) {
                        ChildUpdate u = new ChildUpdate();
                        u.record = record;
                        u.sectionId = plan.sectionId;
                        u.entryIndex = i;
                        out.updates.put(recordId, u);
                        continue;
                    }
                    // the same record changed through two lists: merge,
                    // unless they disagree about a field
                    Map<String, Object> mine = record.getPopulatedFieldsAsMap();
                    for (String fieldName : mine.keySet()) {
                        if (fieldName == 'Id') {
                            continue;
                        }
                        Map<String, Object> theirs = prior.record.getPopulatedFieldsAsMap();
                        if (
                            theirs.containsKey(fieldName) &&
                            theirs.get(fieldName) != mine.get(fieldName)
                        ) {
                            out.errors.add(
                                entryError(
                                    'This ' +
                                        child.getLabel() +
                                        ' is changed in two lists with different values. Change it in one of them.',
                                    plan.sectionId,
                                    i
                                )
                            );
                            break;
                        }
                        prior.record.put(fieldName, mine.get(fieldName));
                    }
                }
            }

            // Max judges only what this Save adds
            if (adds > 0) {
                Integer members = Database.countQueryWithBinds(
                    'SELECT COUNT() FROM ' +
                        child.getName() +
                        ' WHERE ' +
                        listWhere,
                    binds,
                    AccessLevel.USER_MODE
                );
                // deletes in the same Save make room
                if (members - deleteIds.size() + adds > plan.max) {
                    throw FinalMappingRules.refusal(
                        title +
                            ' can have at most ' +
                            plan.max +
                            ' ' +
                            (plan.max == 1
                                ? child.getLabel()
                                : child.getLabelPlural()) +
                            '.'
                    );
                }
            }
        }
        // one record changed in one list and deleted in another: refused,
        // never resolved silently; both rows say so
        for (Id recordId : out.deletes.keySet()) {
            ChildUpdate u = out.updates.get(recordId);
            if (u == null) {
                continue;
            }
            String noun = recordId.getSObjectType().getDescribe().getLabel();
            String msg =
                'This ' +
                noun +
                ' is changed in ' +
                out.changedIn.get(recordId) +
                ' and deleted in ' +
                out.deletedIn.get(recordId) +
                '. Undo the delete, or change it back in ' +
                out.changedIn.get(recordId) +
                '.';
            out.errors.add(entryError(msg, u.sectionId, u.entryIndex));
            out.errors.add(
                recordError(msg, out.deletes.get(recordId), recordId)
            );
        }
        return out;
    }

    /** questionId → the child field it binds, once per list. */
    private static Map<String, String> boundFields(RepeatPlan plan) {
        Map<String, String> fieldByElement = new Map<String, String>();
        for (Object elObj : plan.elements) {
            Map<String, Object> el = asMap(elObj);
            Map<String, Object> binding = el == null
                ? null
                : asMap(el.get('binding'));
            if (binding != null && binding.get('field') != null) {
                fieldByElement.put(
                    (String) el.get('id'),
                    (String) binding.get('field')
                );
            }
        }
        return fieldByElement;
    }

    /**
     * Writes the checked changes: only the changed fields, updatable ones
     * only, `update as user`. A refusal names its list and entry.
     */
    private static Integer applyListUpdates(ListSave listSave, Posture mode) {
        Integer deleted = applyListDeletes(listSave, mode);
        if (listSave.updates.isEmpty()) {
            return deleted;
        }
        List<ChildUpdate> order = listSave.updates.values();
        List<SObject> records = new List<SObject>();
        for (ChildUpdate u : order) {
            records.add(u.record);
        }
        List<SObject> stripped = stripForUpdate(records, mode);
        try {
            doUpdate(stripped, mode);
        } catch (DmlException e) {
            EntryDmlException failed = new EntryDmlException(e.getMessage());
            failed.errors = new List<FieldError>();
            List<FieldError> raw = dmlErrors(e);
            for (Integer i = 0; i < raw.size(); i++) {
                FieldError fe = raw[i];
                Integer row = i < e.getNumDml() ? e.getDmlIndex(i) : null;
                if (row != null && row >= 0 && row < order.size()) {
                    fe.sectionId = order[row].sectionId;
                    fe.entryIndex = order[row].entryIndex;
                }
                failed.errors.add(fe);
            }
            throw failed;
        }
        return stripped.size() + deleted;
    }

    /**
     * Rows marked for delete, checked above: `delete as user`, so sharing
     * and object access still decide. A refusal names its row by record.
     */
    private static Integer applyListDeletes(ListSave listSave, Posture mode) {
        if (listSave.deletes.isEmpty()) {
            return 0;
        }
        if (mode == Posture.GUEST) {
            throw new AuraHandledException('This form is not available.');
        }
        List<Id> ids = new List<Id>(listSave.deletes.keySet());
        List<SObject> records = new List<SObject>();
        for (Id recordId : ids) {
            records.add(recordId.getSObjectType().newSObject(recordId));
        }
        try {
            delete as user records;
        } catch (DmlException e) {
            EntryDmlException failed = new EntryDmlException(e.getMessage());
            failed.errors = new List<FieldError>();
            for (Integer i = 0; i < e.getNumDml(); i++) {
                Integer row = e.getDmlIndex(i);
                Id recordId = row != null &&
                    row >= 0 &&
                    row < ids.size()
                    ? ids[row]
                    : null;
                failed.errors.add(
                    recordError(
                        e.getDmlMessage(i),
                        recordId == null
                            ? null
                            : listSave.deletes.get(recordId),
                        recordId
                    )
                );
            }
            throw failed;
        }
        return records.size();
    }

    private static void checkBudget(Integer rows) {
        if (rows > groupRowBudget) {
            throw tooManyEntries();
        }
    }

    private static AuraHandledException tooManyEntries() {
        return FinalMappingRules.refusal(
            'This response has too many entries. Remove some and try again.'
        );
    }

    // ===== SURVEY: answer-store submit (SURVEY_PLAN §6 · IMPL_PLAN_SURVEY_S1) =====

    /**
     * Survey path: answers become Form_Response__c + Form_Response_Answer__c
     * rows (topics ride as text in Topic_Snapshot__c) instead of
     * business-object fields.
     *
     * SECURITY — SYSTEM-MODE FENCES (owner ruling 7-2, 2026-07-27; documented
     * here for AppExchange Security Review): the inserts below run in system
     * mode for BOTH postures, so any respondent can file answers without
     * object perms (the "mailbox" model — you don't need a key to the post
     * office to mail a letter). The fences that keep that safe:
     *  1. Scope: exactly three app-owned objects (response / answer / link).
     *  2. Create-only — this path never updates or deletes anything.
     *  3. The server decides every field written; client input can never name
     *     a field or column (answers key by element id against the spec the
     *     CONTROLLER loaded and gated).
     *  4. Reads stay permission-checked everywhere else — system mode covers
     *     only the drop-in-the-box moment.
     */
    private static SubmitOutcome runSurvey(
        Map<String, Object> spec,
        Map<String, Object> payload,
        Id versionId,
        Posture mode,
        Id linkRecordId
    ) {
        if (versionId == null) {
            throw new AuraHandledException(
                'This survey has no published version to submit to.'
            );
        }
        // D16: counting and then inserting is not atomic, so the form row is
        // locked for the rest of this transaction whenever a limit exists.
        // This is the one behavior change the shared extraction makes to
        // Survey, and it makes the limit mean what it says.
        lockFormIfCapped(spec, formIdOfVersion(versionId));
        if (responseCapReached(spec, versionId)) {
            throw new AuraHandledException(closedMessage(spec));
        }
        Map<String, Object> answers = asMap(payload.get('answers'));
        Map<String, Object> repeats = asMap(payload.get('repeats'));
        Map<String, Object> meta = asMap(payload.get('meta'));

        List<Map<String, Object>> flat = new List<Map<String, Object>>();
        List<RepeatPlan> plans = new List<RepeatPlan>();
        collectElements(spec, flat, plans);
        checkGroups(plans, repeats);

        Set<Id> validTopics = validTopicIds(flat, plans);

        Form_Response__c response = new Form_Response__c(
            Form_Version__c = versionId,
            Status__c = 'Completed',
            Submitted_Date__c = Datetime.now(),
            Completion_Time_Seconds__c = completionSeconds(meta),
            Language__c = FinalSpecLanguage.stored(spec, getStr(meta, 'lang'))
        );
        applyUtm(response, meta);
        if (!isAnonymous(spec) && mode == Posture.INTERNAL) {
            // capture what the channel knows: internal = the running user;
            // guests stay null (the site guest user id is noise; IP is v2)
            response.Submitted_By__c = UserInfo.getUserId();
        }
        String sess = getStr(meta, 'sessionId');
        if (sess != null) {
            response.Session_Id__c = sess.abbreviate(255);
        }
        // "The record this survey is about" (owner 2026-12-04): the survey's
        // mapping steps update it later, in the background, as the app. Set
        // on insert, so the mapping trigger sees it.
        Id surveyRecordId = surveyRecordOf(spec, meta, mode, linkRecordId);
        if (surveyRecordId != null) {
            response.Related_Record_Id__c = String.valueOf(surveyRecordId);
            response.Related_Record_Type__c = String.valueOf(
                surveyRecordId.getSObjectType()
            );
        }

        // Surveys carry lookups too, and a survey response is just as capable
        // of pointing at a record the filter excludes.
        List<FieldError> badAnswers = FinalAnswerValidator.validate(
            spec,
            answers,
            repeats,
            false
        );
        if (!badAnswers.isEmpty()) {
            SubmitOutcome refused = new SubmitOutcome();
            refused.errors = badAnswers;
            return refused;
        }

        List<FieldError> badLookups = lookupErrors(spec, answers, mode);
        if (!badLookups.isEmpty()) {
            SubmitOutcome refused = new SubmitOutcome();
            refused.errors = badLookups;
            return refused;
        }

        FinalEmailService.Match respondent = FinalEmailService.matchRespondent(
            spec,
            payload,
            linkRecordId
        );
        if (respondent != null && !isAnonymous(spec)) {
            response.Respondent_Contact__c = respondent.contactId;
        }

        AnswerSink sink = surveySink();
        Savepoint sp = Database.setSavepoint();
        try {
            insertStamped(response);

            List<SObject> rows = buildAnswerRows(
                flat,
                plans,
                answers,
                repeats,
                response.Id,
                validTopics,
                sink
            );
            appendCalculatedRows(
                rows,
                flat,
                payload,
                answers,
                response.Id,
                validTopics,
                sink
            );
            // The budget counts what the groups would write: their answer
            // rows (topics are text on the row, they cost no extra rows).
            // Only countable once the rows exist (each carries the response
            // Id); a refusal here rolls the response back with everything
            // else.
            Integer groupRows = 0;
            for (Integer i = 0; i < rows.size(); i++) {
                if (rows[i].get('Entry_Index__c') != null) {
                    groupRows += 1;
                }
            }
            checkBudget(groupRows);
            if (!rows.isEmpty()) {
                insertFenced(rows);
            }

            // No record write here any more (owner 2026-12-04): a survey's
            // mapping steps run after this save, in their own transaction
            // (FinalFormResponseTrigger), so a rejected record update can
            // never cost the respondent their answers.

            // Survey attachments hang off the response record itself - the
            // only record this transaction owns. Inside the savepoint.
            attachFiles(response.Id, spec, payload, mode);

            SubmitOutcome res = new SubmitOutcome();
            res.recordId = response.Id;
            res.respondent = respondent;
            res.childCount = rows.size();
            return res;
        } catch (AuraHandledException e) {
            Database.rollback(sp);
            throw e;
        } catch (DmlException e) {
            Database.rollback(sp);
            // A survey writes only its own app-owned rows here (record
            // updates moved to mapping steps, owner 2026-12-04), so a DML
            // failure is rare: a validation rule or trigger on the response
            // or answer objects. Named for a signed-in person; a guest gets
            // the plain sentence and never a field name.
            if (mode == Posture.GUEST) {
                throw new AuraHandledException(
                    'Your response could not be saved. Nothing was recorded.'
                );
            }
            SubmitOutcome res = new SubmitOutcome();
            res.errors = dmlErrors(e);
            return res;
        } catch (Exception e) {
            Database.rollback(sp);
            throw new AuraHandledException(
                'Your response could not be saved. Nothing was recorded.'
            );
        }
    }

    /**
     * Freeform submit (FREEFORM_SPEC F1).
     *
     * Same fenced, create-only posture as a survey response: the published
     * spec is the allow-list, the server decides every field, and the write
     * is system-mode over app-owned objects only. What differs:
     *   - the submission carries an idempotency key, so a browser that never
     *     saw our response can retry without storing a second submission;
     *   - every answer row records Answer_Type__c;
     *   - no analytics, no topics, and no mapped writeback (that is F2, and
     *     it will run in its OWN transaction - a savepoint cannot protect
     *     answers from an uncatchable failure).
     */
    private static SubmitOutcome runFreeform(
        Map<String, Object> spec,
        Map<String, Object> payload,
        Id versionId,
        Posture mode,
        Id linkRecordId
    ) {
        if (versionId == null) {
            throw new AuraHandledException(
                'This form has no published version to submit to.'
            );
        }
        Map<String, Object> meta = asMap(payload.get('meta'));
        String submissionKey = getStr(meta, 'submissionKey');
        String payloadHash = FinalSubmitReceipt.payloadHash(
            versionId,
            payload,
            mode == Posture.GUEST
        );

        Id formId = formIdOfVersion(versionId);

        // A repeat of an attempt we already stored is not an error: the
        // browser lost our answer, not its mind. Scoped to THIS form, so a
        // key left over from another form can never be mistaken for a retry
        // and answer this submit with a stranger's submission.
        SubmitOutcome replayed = existingSubmission(
            submissionKey,
            formId,
            payloadHash
        );
        if (replayed != null) {
            return replayed;
        }

        // Counting and then inserting is not atomic: two submissions can both
        // pass the count for the last free slot. When a limit is configured,
        // the form row is locked for the rest of this transaction so
        // acceptance is serialized.
        lockFormIfCapped(spec, formId);
        // Waiting on that lock takes time, and a twin of this very attempt
        // may have committed meanwhile - possibly taking the last slot. Ask
        // again before judging the cap, or a retry gets told the form is full
        // by its own earlier self.
        replayed = existingSubmission(submissionKey, formId, payloadHash);
        if (replayed != null) {
            return replayed;
        }
        if (responseCapReached(spec, versionId)) {
            throw new AuraHandledException(closedMessage(spec));
        }

        Map<String, Object> answers = asMap(payload.get('answers'));
        Map<String, Object> repeats = asMap(payload.get('repeats'));

        List<Map<String, Object>> flat = new List<Map<String, Object>>();
        List<RepeatPlan> plans = new List<RepeatPlan>();
        collectElements(spec, flat, plans);
        checkGroups(plans, repeats);

        List<FieldError> badAnswers = FinalAnswerValidator.validate(
            spec,
            answers,
            repeats,
            false
        );
        if (!badAnswers.isEmpty()) {
            SubmitOutcome refused = new SubmitOutcome();
            refused.errors = badAnswers;
            return refused;
        }

        List<FieldError> badLookups = lookupErrors(spec, answers, mode);
        if (!badLookups.isEmpty()) {
            SubmitOutcome refused = new SubmitOutcome();
            refused.errors = badLookups;
            return refused;
        }

        Form_Submission__c submission = new Form_Submission__c(
            Form__c = formId,
            Form_Version__c = versionId,
            Submitted_Date__c = Datetime.now(),
            Question_Visibility_JSON__c = questionVisibility(meta, repeats),
            Completion_Time_Seconds__c = completionSeconds(meta),
            Language__c = FinalSpecLanguage.stored(spec, getStr(meta, 'lang'))
        );
        applyUtm(submission, meta);
        if (String.isNotBlank(submissionKey)) {
            submission.Submission_Key__c = submissionKey.abbreviate(64);
            submission.Payload_Hash__c = payloadHash;
        }
        if (!isAnonymous(spec) && mode == Posture.INTERNAL) {
            submission.Submitted_By__c = UserInfo.getUserId();
        }
        String sess = getStr(meta, 'sessionId');
        if (sess != null) {
            submission.Session_Id__c = sess.abbreviate(255);
        }
        if (linkRecordId != null) {
            // Verified by FinalLinkService before this ran; the mapping job
            // runs later, so it reads the Id from here (never the token).
            submission.Link_Record_Id__c = String.valueOf(linkRecordId);
        }

        FinalEmailService.Match respondent = FinalEmailService.matchRespondent(
            spec,
            payload,
            linkRecordId
        );
        if (respondent != null && !isAnonymous(spec)) {
            submission.Respondent_Contact__c = respondent.contactId;
        }

        AnswerSink sink = freeformSink();
        if (Limits.getDmlRows() >= Limits.getLimitDmlRows()) {
            throw tooManyEntries();
        }
        Savepoint sp = Database.setSavepoint();
        try {
            insertStamped(submission);
            // The parent and its automation have already used any rows they
            // need. Bound answer construction by both the app and DML limits.
            sink.rowLimit = Math.min(
                groupRowBudget,
                Limits.getLimitDmlRows() - Limits.getDmlRows()
            );

            List<SObject> rows = buildAnswerRows(
                flat,
                plans,
                answers,
                repeats,
                submission.Id,
                new Set<Id>(),
                sink
            );
            appendCalculatedRows(
                rows,
                flat,
                payload,
                answers,
                submission.Id,
                new Set<Id>(),
                sink
            );
            if (!rows.isEmpty()) {
                insertFenced(rows);
            }
            attachFiles(submission.Id, spec, payload, mode);

            SubmitOutcome res = new SubmitOutcome();
            res.recordId = submission.Id;
            res.respondent = respondent;
            res.childCount = rows.size();
            return res;
        } catch (AuraHandledException e) {
            Database.rollback(sp);
            throw e;
        } catch (DmlException e) {
            Database.rollback(sp);
            // Two submissions racing on the same key: whoever lost reads the
            // winner back rather than reporting a failure the person cannot
            // act on. Salesforce enforces this with a unique index, which no
            // amount of checking-first could do.
            if (isDuplicateKey(e)) {
                SubmitOutcome winner = existingSubmission(
                    submissionKey,
                    formId,
                    payloadHash
                );
                if (winner != null) {
                    return winner;
                }
                // The key is held by a DIFFERENT form. Failing loudly is the
                // whole point: the alternative was reporting success and
                // storing nothing, and a reload mints a fresh key.
                throw new AuraHandledException(
                    'Your answers could not be saved. Reload the page and try' +
                    ' again.'
                );
            }
            throw new AuraHandledException(
                'Your answers could not be saved. Nothing was recorded.'
            );
        } catch (Exception e) {
            Database.rollback(sp);
            throw new AuraHandledException(
                'Your answers could not be saved. Nothing was recorded.'
            );
        }
    }

    /**
     * The submission already stored under this key FOR THIS FORM, or null.
     *
     * System mode: the key is a secret the client just proved it holds, and a
     * guest can read nothing. The form is part of the question because the
     * key is minted in a browser that may have filled in another form first -
     * matching on the key alone once answered a new form's submit with an old
     * form's submission, and called it success.
     *
     * Public because the guest controller must ask BEFORE it judges
     * availability: a retry of a submission that already landed deserves its
     * answer even if the form has since closed or filled up.
     */
    public static SubmitOutcome existingSubmission(
        String submissionKey,
        Id formId,
        String payloadHash
    ) {
        if (String.isBlank(submissionKey) || formId == null) {
            return null;
        }
        List<SObject> found = Database.queryWithBinds(
            'SELECT Id, Payload_Hash__c, (SELECT Id FROM Answers__r) FROM Form_Submission__c ' +
            'WHERE Submission_Key__c = :k AND Form__c = :f LIMIT 1',
            new Map<String, Object>{
                'k' => submissionKey.abbreviate(64),
                'f' => formId
            },
            AccessLevel.SYSTEM_MODE
        );
        if (found.isEmpty()) {
            return null;
        }
        FinalSubmitReceipt.requireMatch(
            (String) found[0].get('Payload_Hash__c'),
            payloadHash
        );
        SubmitOutcome res = new SubmitOutcome();
        res.replayed = true;
        res.recordId = found[0].Id;
        List<SObject> kids = found[0].getSObjects('Answers__r');
        res.childCount = kids == null ? 0 : kids.size();
        return res;
    }

    private static Boolean isDuplicateKey(DmlException e) {
        for (Integer i = 0; i < e.getNumDml(); i++) {
            if (e.getDmlType(i) == StatusCode.DUPLICATE_VALUE) {
                return true;
            }
        }
        return false;
    }

    private static Id formIdOfVersion(Id versionId) {
        List<SObject> vs = Database.queryWithBinds(
            'SELECT Form__c FROM Form_Version__c WHERE Id = :vid',
            new Map<String, Object>{ 'vid' => versionId },
            AccessLevel.SYSTEM_MODE
        );
        if (vs.isEmpty()) {
            throw new AuraHandledException('This form is not available.');
        }
        return (Id) vs[0].get('Form__c');
    }

    /**
     * Serializes acceptance while a response limit is in force (D16).
     *
     * FOR UPDATE holds the form row until this transaction commits, so a
     * second submission waits rather than counting the same free slot. Only
     * taken when a limit exists - an uncapped form pays nothing.
     */
    private static void lockFormIfCapped(Map<String, Object> spec, Id formId) {
        Map<String, Object> avail = availability(spec);
        Decimal cap = avail == null
            ? null
            : numOrNull(avail.get('responseCap'));
        if (cap == null || cap <= 0 || formId == null) {
            return;
        }
        lockFormForAcceptance(formId);
    }

    /** Locks the same parent row as publish. The guest controller re-gates
     *  it after acquiring the lock, before performing any write. */
    public static void lockFormForAcceptance(Id formId) {
        Database.queryWithBinds(
            'SELECT Id FROM Form__c WHERE Id = :fid FOR UPDATE',
            new Map<String, Object>{ 'fid' => formId },
            AccessLevel.SYSTEM_MODE
        );
    }

    /** One walk over the spec: plain elements and repeat plans. */
    private static void collectElements(
        Map<String, Object> spec,
        List<Map<String, Object>> flat,
        List<RepeatPlan> plans
    ) {
        for (Object pageObj : asList(spec.get('pages'))) {
            for (Object secObj : asList(asMap(pageObj).get('sections'))) {
                Map<String, Object> sec = asMap(secObj);
                if (sec == null) {
                    continue;
                }
                if (asMap(sec.get('repeat')) != null) {
                    plans.add(repeatPlan(asMap(pageObj), sec));
                    continue;
                }
                for (Object elObj : asList(sec.get('elements'))) {
                    Map<String, Object> el = asMap(elObj);
                    if (el != null && el.get('id') != null) {
                        flat.add(el);
                    }
                }
            }
        }
    }

    /** Store the player's visibility snapshot only when it fits intact. */
    private static String questionVisibility(
        Map<String, Object> meta,
        Map<String, Object> repeats
    ) {
        Map<String, Object> snapshot = asMap(meta.get('questionVisibility'));
        if (snapshot == null || !isVisibilityList(snapshot.get('shown'))) {
            return null;
        }
        Map<String, Object> groups = asMap(snapshot.get('repeats'));
        if (groups == null) {
            return null;
        }
        for (String sectionId : groups.keySet()) {
            if (!(groups.get(sectionId) instanceof List<Object>)) {
                return null;
            }
            List<Object> hidden = asList(groups.get(sectionId));
            List<Object> entries = repeats == null
                ? new List<Object>()
                : asList(repeats.get(sectionId));
            if (hidden.size() != entries.size()) {
                return null;
            }
            for (Object entry : hidden) {
                if (!isVisibilityList(entry)) {
                    return null;
                }
            }
        }
        String serialized = JSON.serialize(
            new Map<String, Object>{
                'shown' => snapshot.get('shown'),
                'repeats' => groups
            }
        );
        Integer maxLength = Form_Submission__c.Question_Visibility_JSON__c
            .getDescribe()
            .getLength();
        return serialized.length() <= maxLength ? serialized : null;
    }

    private static Boolean isVisibilityList(Object value) {
        if (!(value instanceof List<Object>)) {
            return false;
        }
        for (Object key : (List<Object>) value) {
            if (!(key instanceof String)) {
                return false;
            }
        }
        return true;
    }

    /** Answered elements + repeat entries -> typed rows, for either store. */
    private static List<SObject> buildAnswerRows(
        List<Map<String, Object>> flat,
        List<RepeatPlan> plans,
        Map<String, Object> answers,
        Map<String, Object> repeats,
        Id parentId,
        Set<Id> validTopics,
        AnswerSink sink
    ) {
        List<SObject> rows = new List<SObject>();
        for (Map<String, Object> el : flat) {
            String elId = (String) el.get('id');
            if (answers == null || !answers.containsKey(elId)) {
                continue;
            }
            // a calculated answer is the server's to work out, never the
            // browser's to claim (appendCalculatedRows)
            if (FinalFormulaSpec.isFormula(el)) {
                continue;
            }
            Object raw = answers.get(elId);
            if (isMatrixElement(el) && raw instanceof Map<String, Object>) {
                appendMatrixAnswerRows(
                    rows,
                    el,
                    (Map<String, Object>) raw,
                    parentId,
                    null,
                    validTopics,
                    sink
                );
                continue;
            }
            SObject row = answerRow(el, raw, parentId, null, validTopics, sink);
            if (row != null) {
                sink.addRow(rows, row);
            }
        }
        for (RepeatPlan plan : plans) {
            List<Object> entries = repeats == null
                ? null
                : asList(repeats.get(plan.sectionId));
            if (entries == null) {
                continue;
            }
            for (Integer i = 0; i < entries.size(); i++) {
                Map<String, Object> entry = asMap(entries[i]);
                if (entry == null || entry.isEmpty()) {
                    continue;
                }
                for (Object elObj : plan.elements) {
                    Map<String, Object> el = asMap(elObj);
                    String elId = el == null ? null : (String) el.get('id');
                    if (elId == null || !entry.containsKey(elId)) {
                        continue;
                    }
                    SObject row = answerRow(
                        el,
                        entry.get(elId),
                        parentId,
                        i,
                        validTopics,
                        sink
                    );
                    if (row != null) {
                        sink.addRow(rows, row);
                    }
                }
            }
        }
        return rows;
    }

    /**
     * Calculated answers (#78, CALCULATED_ANSWERS_SPEC §10). The server works
     * out every one the browser says was in play (the keys of the payload's
     * `calculated` map, C3) from the PUBLISHED formula, in compiled order, and
     * saves each as an answer row. The browser's values are never read. One
     * that isn't in play (a rule hid it) reads as blank, as a hidden question
     * does (C5); one in error makes the answers that read it errors (C6).
     */
    private static void appendCalculatedRows(
        List<SObject> rows,
        List<Map<String, Object>> flat,
        Map<String, Object> payload,
        Map<String, Object> answers,
        Id parentId,
        Set<Id> validTopics,
        AnswerSink sink
    ) {
        Map<String, FinalFormulaService.Result> results = calculatedResults(
            flat,
            payload,
            answers
        );
        if (results.isEmpty()) {
            return;
        }
        Map<String, Map<String, Object>> byId = new Map<String, Map<String, Object>>();
        for (Map<String, Object> el : flat) {
            byId.put((String) el.get('id'), el);
        }
        // the results come back in compiled order
        for (String id : results.keySet()) {
            Map<String, Object> el = byId.get(id);
            FinalFormulaService.Result result = results.get(id);
            if (result.status == 'error') {
                sink.addRow(
                    rows,
                    calculatedErrorRow(el, result, parentId, sink)
                );
                continue;
            }
            SObject row = answerRow(
                el,
                result.value,
                parentId,
                null,
                validTopics,
                sink
            );
            if (row != null) {
                sink.addRow(rows, row);
            }
        }
    }

    /**
     * The server's own result for every calculated answer in play, in
     * compiled order (rules above). Shared by the saved rows and the emails.
     */
    public static Map<String, FinalFormulaService.Result> calculatedResults(
        List<Map<String, Object>> flat,
        Map<String, Object> payload,
        Map<String, Object> answers
    ) {
        Map<String, FinalFormulaService.Result> out = new Map<String, FinalFormulaService.Result>();
        Map<String, Object> inPlay = asMap(payload.get('calculated'));
        if (inPlay == null || inPlay.isEmpty()) {
            return out;
        }
        Map<String, Object> values = answers == null
            ? new Map<String, Object>()
            : new Map<String, Object>(answers);
        Map<Integer, Map<String, Object>> byOrder = new Map<Integer, Map<String, Object>>();
        for (Map<String, Object> el : flat) {
            if (!FinalFormulaSpec.isFormula(el)) {
                continue;
            }
            String id = (String) el.get('id');
            values.remove(id); // only the server's own result is ever read
            Map<String, Object> compiled = asMap(el.get('compiled'));
            Object position = compiled == null ? null : compiled.get('order');
            if (inPlay.containsKey(id) && position != null) {
                byOrder.put(Integer.valueOf(position), el);
            }
        }
        List<Integer> order = new List<Integer>(byOrder.keySet());
        order.sort();
        for (Integer position : order) {
            Map<String, Object> el = byOrder.get(position);
            String id = (String) el.get('id');
            FinalFormulaService.Result result = FinalFormulaService.evaluate(
                el,
                values
            );
            // what a reader of an answer in error gets: an error, not a blank
            values.put(
                id,
                result.status == 'error'
                    ? (Object) new Map<String, Object>{ 'error' => true }
                    : result.raw
            );
            out.put(id, result);
        }
        return out;
    }

    /** The same, straight from the published spec. */
    public static Map<String, FinalFormulaService.Result> calculatedResults(
        Map<String, Object> spec,
        Map<String, Object> payload
    ) {
        List<Map<String, Object>> flat = new List<Map<String, Object>>();
        collectElements(spec, flat, new List<RepeatPlan>());
        return calculatedResults(flat, payload, asMap(payload.get('answers')));
    }

    /**
     * A calculated answer in error (§10.3): no value, the reason in
     * Value_JSON__c. Readers show #Error!; mapping steps read it as blank.
     */
    private static SObject calculatedErrorRow(
        Map<String, Object> el,
        FinalFormulaService.Result result,
        Id parentId,
        AnswerSink sink
    ) {
        SObject row = sink.newRow(parentId);
        row.put('Element_Key__c', (String) el.get('id'));
        Object label = el.get('label');
        if (label instanceof String) {
            row.put('Label_Snapshot__c', ((String) label).abbreviate(255));
        }
        if (sink.writesAnswerType) {
            row.put('Answer_Type__c', answerTypeOf(el));
        }
        row.put(
            'Value_JSON__c',
            JSON.serialize(new Map<String, Object>{ 'error' => result.reason })
        );
        return row;
    }

    /** True for the Value_JSON__c of a calculated answer saved in error. */
    public static Boolean isCalculatedError(String valueJson) {
        return valueJson != null && valueJson.startsWith('{"error":');
    }

    private static Boolean isMatrixElement(Map<String, Object> el) {
        Object t = el.get('type');
        return t instanceof String && (String) t == 'matrix';
    }

    /**
     * "The record this survey is about" for this submit, or null.
     *
     * A verified personal link wins (FinalLinkService checked it). Otherwise a
     * signed-in person's record page sends `meta.recordId`: browser-supplied,
     * so it counts only when it is a record of the survey's object that this
     * person can SEE (owner 2026-12-04). Mapping steps then update it as the
     * app, so a hand-edited URL must not be able to aim them anywhere else.
     * A refused Id is no record at all: the response saves, steps that need
     * the record are skipped.
     */
    @TestVisible
    private static Id surveyRecordOf(
        Map<String, Object> spec,
        Map<String, Object> meta,
        Posture mode,
        Id linkRecordId
    ) {
        Map<String, Object> form = asMap(spec.get('form'));
        String target = form == null ? null : (String) form.get('targetObject');
        if (String.isBlank(target)) {
            return null;
        }
        Schema.SObjectType t = Schema.getGlobalDescribe()
            .get(target.toLowerCase());
        if (t == null) {
            return null;
        }
        if (linkRecordId != null) {
            return linkRecordId.getSObjectType() == t ? linkRecordId : null;
        }
        if (mode != Posture.INTERNAL) {
            return null;
        }
        String raw = getStr(meta, 'recordId');
        if (String.isBlank(raw)) {
            return null;
        }
        Id rid;
        try {
            rid = Id.valueOf(raw);
        } catch (Exception e) {
            return null;
        }
        if (rid.getSObjectType() != t) {
            return null;
        }
        return FinalSurveyObjectController.canSee(rid) ? rid : null;
    }

    /**
     * One answer typed the Freeform way (Answer_Type__c plus its column), in
     * memory only and never saved. The mapping engine reads a survey's
     * answers through this, so a survey step converts a value exactly as a
     * Freeform step would (FREEFORM_SPEC 5.2.1).
     */
    public static Form_Submission_Answer__c typedAnswer(
        Map<String, Object> el,
        Object value
    ) {
        AnswerSink sink = freeformSink();
        SObject row = sink.answerType.newSObject();
        row.put('Element_Key__c', (String) el.get('id'));
        writeTypedValue(row, el, value, sink);
        return (Form_Submission_Answer__c) row;
    }

    /** Matrix picks {statementKey → value} → one answer row per statement.
     *  Element_Key = '<elementId>:<statementKey>'; the label photocopy
     *  carries "question — statement" so reports read standalone. Topics and
     *  the normalized score apply PER ROW. */
    private static void appendMatrixAnswerRows(
        List<SObject> rows,
        Map<String, Object> el,
        Map<String, Object> picks,
        Id parentId,
        Integer entryIndex,
        Set<Id> validTopics,
        AnswerSink sink
    ) {
        Map<String, Object> config = asMap(el.get('config'));
        Map<String, String> statementLabels = new Map<String, String>();
        for (Object rObj : asList(config == null ? null : config.get('rows'))) {
            Map<String, Object> r = asMap(rObj);
            if (r == null || r.get('value') == null) {
                continue;
            }
            String key = String.valueOf(r.get('value'));
            Object lbl = r.get('label');
            statementLabels.put(
                key,
                lbl instanceof String ? (String) lbl : key
            );
        }
        // The scale the respondent saw: authored points, else the renderer's
        // 4-point fallback (finalElementRenderer.matrixPoints).
        Set<String> allowedPoints = new Set<String>();
        List<Object> points = asList(
            config == null ? null : config.get('points')
        );
        if (points.isEmpty()) {
            points = new List<Object>{
                new Map<String, Object>{ 'value' => 1 },
                new Map<String, Object>{ 'value' => 2 },
                new Map<String, Object>{ 'value' => 3 },
                new Map<String, Object>{ 'value' => 4 }
            };
        }
        for (Object pObj : points) {
            Map<String, Object> p = asMap(pObj);
            if (p != null && p.get('value') != null) {
                allowedPoints.add(matrixPointKey(p.get('value')));
            }
        }
        Object qLabelObj = el.get('label');
        String qLabel = qLabelObj instanceof String ? (String) qLabelObj : '';
        String elId = (String) el.get('id');
        for (String statementKey : picks.keySet()) {
            Object v = picks.get(statementKey);
            if (v == null) {
                continue;
            }
            // Only the question's own statements, answered on its own scale.
            // The form can't send anything else; a hand-made request can,
            // and each extra key would be one more saved row (review
            // 2026-12-01, 9-4). Dropped quietly: a real respondent never
            // loses an answer here.
            if (
                !statementLabels.containsKey(statementKey) ||
                !allowedPoints.contains(matrixPointKey(v))
            ) {
                continue;
            }
            SObject row = sink.newRow(parentId);
            row.put(
                'Element_Key__c',
                (elId + ':' + statementKey).abbreviate(255)
            );
            row.put('Entry_Index__c', entryIndex);
            String stLabel = statementLabels.containsKey(statementKey)
                ? statementLabels.get(statementKey)
                : statementKey;
            row.put(
                'Label_Snapshot__c',
                (qLabel + ' — ' + stLabel).abbreviate(255)
            );
            Decimal numeric = numOrNull(v);
            row.put('Numeric_Value__c', numeric);
            if (numeric == null) {
                row.put('Text_Value__c', String.valueOf(v).abbreviate(32768));
            }
            // A matrix row is typed by ITS OWN value, not the question:
            // a scale matrix stores numbers, a choice matrix stores picks.
            if (sink.writesAnswerType) {
                row.put(
                    'Answer_Type__c',
                    numeric == null ? 'Choice' : 'Number'
                );
            }
            applyAnalytics(row, el, validTopics, sink);
            sink.addRow(rows, row);
        }
    }

    /** One answered element → one typed answer row. Blank values
     *  return null — nothing to store (Boolean false is NOT blank). */
    private static SObject answerRow(
        Map<String, Object> el,
        Object value,
        Id parentId,
        Integer entryIndex,
        Set<Id> validTopics,
        AnswerSink sink
    ) {
        if (value == null) {
            return null;
        }
        if (value instanceof String && String.isBlank((String) value)) {
            return null;
        }
        if (value instanceof List<Object> && ((List<Object>) value).isEmpty()) {
            return null;
        }
        // An address with every part empty (or nothing usable) is blank.
        if (
            FinalAddressAnswer.isAddress(el) &&
            FinalAddressAnswer.clean(value) == null
        ) {
            return null;
        }
        SObject row = sink.newRow(parentId);
        row.put('Element_Key__c', (String) el.get('id'));
        row.put('Entry_Index__c', entryIndex);
        Object label = el.get('label');
        if (label instanceof String) {
            row.put('Label_Snapshot__c', ((String) label).abbreviate(255));
        }
        writeTypedValue(row, el, value, sink);
        applyAnalytics(row, el, validTopics, sink);
        return row;
    }

    /** Typed storage is part of the type (SURVEY_PLAN principle 2.0.4):
     *  pick the value column from the JSON value's own type first, then the
     *  element's declared kind. Unparseable claims fall back to text —
     *  never a crash, never a dropped answer. */
    // Failed typed parsing intentionally falls through to the text fallback.
    @SuppressWarnings('PMD.EmptyCatchBlock')
    /**
     * Typed storage is part of the type (SURVEY_PLAN 2.0.4).
     *
     * Survey picks the column from the JSON value's own shape. Freeform
     * cannot: FREEFORM_SPEC 5.2.1 promises the SAME question always stores
     * the same way, whether the payload carried 42 or "42", so its column
     * comes from the PUBLISHED question and Answer_Type__c records which one
     * holds it. A value that will not convert is kept as text and flagged
     * Value_Unparsed__c - never dropped, never silently retyped.
     */
    private static void writeTypedValue(
        SObject row,
        Map<String, Object> el,
        Object value,
        AnswerSink sink
    ) {
        if (!sink.writesAnswerType) {
            writeUntypedValue(row, el, value);
            return;
        }
        String answerType = answerTypeOf(el);
        row.put('Answer_Type__c', answerType);
        if (answerType == 'Address') {
            writeAddress(row, value);
            return;
        }
        if (answerType == 'Options') {
            List<Object> many = value instanceof List<Object>
                ? (List<Object>) value
                : new List<Object>{ value };
            row.put('Selected_Options_JSON__c', JSON.serialize(many));
            return;
        }
        if (answerType == 'Boolean') {
            if (value instanceof Boolean) {
                row.put('Boolean_Value__c', (Boolean) value);
                return;
            }
            String s = String.valueOf(value).toLowerCase();
            if (s == 'true' || s == 'false') {
                row.put('Boolean_Value__c', s == 'true');
                return;
            }
            unparsed(row, value);
            return;
        }
        if (answerType == 'Number') {
            try {
                row.put(
                    'Numeric_Value__c',
                    Decimal.valueOf(String.valueOf(value))
                );
            } catch (Exception e) {
                unparsed(row, value);
            }
            return;
        }
        if (answerType == 'Date') {
            try {
                row.put('Date_Value__c', Date.valueOf(String.valueOf(value)));
            } catch (Exception e) {
                unparsed(row, value);
            }
            return;
        }
        if (answerType == 'DateTime') {
            try {
                row.put(
                    'DateTime_Value__c',
                    (Datetime) JSON.deserialize(
                        '"' + String.valueOf(value) + '"',
                        Datetime.class
                    )
                );
            } catch (Exception e) {
                unparsed(row, value);
            }
            return;
        }
        // Text, Email, Phone, URL and Choice all live in the text column;
        // Answer_Type__c is what tells them apart.
        row.put('Text_Value__c', String.valueOf(value).abbreviate(32768));
    }

    /** The raw value survives in the text column, marked as not converted. */
    private static void unparsed(SObject row, Object value) {
        row.put('Value_Unparsed__c', true);
        row.put('Text_Value__c', String.valueOf(value).abbreviate(32768));
    }

    /**
     * What the PUBLISHED question says this answer is (FREEFORM_SPEC 5.2.1),
     * decided by the element and never by the payload.
     */
    public static String answerTypeOf(Map<String, Object> el) {
        Object t = el.get('type');
        String elType = t instanceof String ? (String) t : '';
        if (elType == FinalFormulaSpec.FORMULA_TYPE) {
            return formulaAnswerType(el);
        }
        if (NUMERIC_TYPES.contains(elType)) {
            return 'Number';
        }
        if (elType == 'yesNo' || elType == 'consent') {
            return 'Boolean';
        }
        if (elType == 'ranking') {
            return 'Options';
        }
        Map<String, Object> config = asMap(el.get('config'));
        if (elType == 'imageChoice') {
            Object multiple = config == null ? null : config.get('multiple');
            return multiple == true ? 'Options' : 'Choice';
        }
        Object input = config == null ? null : config.get('inputType');
        String kind = input instanceof String
            ? ((String) input).toLowerCase()
            : 'text';
        if (kind == 'address') {
            return 'Address';
        }
        if (kind == 'email') {
            return 'Email';
        }
        if (kind == 'phone' || kind == 'tel') {
            return 'Phone';
        }
        if (kind == 'url') {
            return 'URL';
        }
        if (kind == 'date') {
            return 'Date';
        }
        if (kind == 'datetime' || kind == 'datetime-local') {
            return 'DateTime';
        }
        if (
            kind == 'number' ||
            kind == 'currency' ||
            kind == 'percent' ||
            kind == 'slider'
        ) {
            return 'Number';
        }
        if (kind == 'checkbox') {
            return 'Boolean';
        }
        if (kind == 'picklist' || kind == 'multipicklist') {
            Object renderAs = config == null ? null : config.get('renderAs');
            String how = renderAs instanceof String ? (String) renderAs : '';
            Boolean multi =
                kind == 'multipicklist' ||
                how == 'Checkbox_Group' ||
                how == 'Custom_MultiSelect';
            return multi ? 'Options' : 'Choice';
        }
        return 'Text';
    }

    /** A calculated answer is typed by its result (CALCULATED_ANSWERS_SPEC §5). */
    private static String formulaAnswerType(Map<String, Object> el) {
        Map<String, Object> config = asMap(el.get('config'));
        Object rt = config == null ? null : config.get('resultType');
        String resultType = rt instanceof String ? (String) rt : 'number';
        if (resultType == 'checkbox') {
            return 'Boolean';
        }
        if (resultType == 'date') {
            return 'Date';
        }
        if (resultType == 'text') {
            return 'Text';
        }
        return 'Number';
    }

    /** An Address answer: the cleaned parts as JSON, the readable form as text.
     *  answerRow already dropped a blank address, so clean() is non-null here;
     *  the null guard keeps a stray caller from writing 'null'. */
    private static void writeAddress(SObject row, Object value) {
        Map<String, Object> a = FinalAddressAnswer.clean(value);
        if (a == null) {
            return;
        }
        row.put('Value_JSON__c', JSON.serialize(a));
        row.put(
            'Text_Value__c',
            FinalAddressAnswer.format(a).abbreviate(32768)
        );
    }

    /** The survey rule, unchanged: the JSON value's own shape picks the
     *  column, then the element's declared kind, then text. */
    // Failed typed parsing intentionally falls through to the text fallback.
    @SuppressWarnings('PMD.EmptyCatchBlock')
    private static void writeUntypedValue(
        SObject row,
        Map<String, Object> el,
        Object value
    ) {
        if (FinalAddressAnswer.isAddress(el)) {
            writeAddress(row, value);
            return;
        }
        if (value instanceof Boolean) {
            row.put('Boolean_Value__c', (Boolean) value);
            return;
        }
        if (value instanceof List<Object>) {
            row.put('Selected_Options_JSON__c', JSON.serialize(value));
            return;
        }
        if (
            value instanceof Decimal ||
            value instanceof Integer ||
            value instanceof Double ||
            value instanceof Long
        ) {
            row.put('Numeric_Value__c', Decimal.valueOf(String.valueOf(value)));
            return;
        }
        String s = String.valueOf(value);
        String kind = valueKind(el);
        if (kind == 'number') {
            try {
                row.put('Numeric_Value__c', Decimal.valueOf(s));
                return;
            } catch (Exception e) {
                // fall through to text
            }
        } else if (kind == 'date') {
            try {
                row.put('Date_Value__c', Date.valueOf(s));
                return;
            } catch (Exception e) {
                // fall through to text
            }
        } else if (kind == 'datetime') {
            try {
                row.put(
                    'DateTime_Value__c',
                    (Datetime) JSON.deserialize('"' + s + '"', Datetime.class)
                );
                return;
            } catch (Exception e) {
                // fall through to text
            }
        }
        row.put('Text_Value__c', s.abbreviate(32768));
    }

    private static final Set<String> NUMERIC_TYPES = new Set<String>{
        'nps',
        'rating',
        'scale',
        'emojiScale',
        'likert',
        'slider'
    };

    /** number | date | datetime | text — from the registry key, else
     *  config.inputType (unbound survey `field` elements carry it). */
    private static String valueKind(Map<String, Object> el) {
        String t = (String) el.get('type');
        if (NUMERIC_TYPES.contains(t)) {
            return 'number';
        }
        if (t == FinalFormulaSpec.FORMULA_TYPE) {
            String answerType = formulaAnswerType(el);
            return answerType == 'Number'
                ? 'number'
                : answerType == 'Date' ? 'date' : 'text';
        }
        Map<String, Object> config = asMap(el.get('config'));
        Object input = config == null ? null : config.get('inputType');
        if (!(input instanceof String)) {
            return 'text';
        }
        String kind = ((String) input).toLowerCase();
        if (
            kind == 'number' ||
            kind == 'currency' ||
            kind == 'percent' ||
            kind == 'slider'
        ) {
            return 'number';
        }
        if (kind == 'date') {
            return 'date';
        }
        if (kind == 'datetime' || kind == 'datetime-local') {
            return 'datetime';
        }
        return 'text';
    }

    /** 100 for 9–10, 0 for 7–8, -100 for 0–6, so a plain average is the NPS.
     *  Off the 0–10 scale (only a hand-made request can send that) is blank:
     *  it must not move the score. */
    @TestVisible
    private static Decimal npsPoints(Decimal answer) {
        if (answer == null || answer < 0 || answer > 10) {
            return null;
        }
        if (answer >= 9) {
            return 100;
        }
        return answer >= 7 ? 0 : -100;
    }

    /** Normalized score (0–100 linear map) + topic names (as text, joined with
     *  "; ") from the element's analytics block. There are no topic link
     *  rows any more: unknown/retired topics keep their display name — never
     *  fail a submit over a tag (IMPL_PLAN 7-3). */
    private static void applyAnalytics(
        SObject row,
        Map<String, Object> el,
        Set<Id> validTopics,
        AnswerSink sink
    ) {
        // Freeform has no analytics (D4).
        if (!sink.appliesAnalytics) {
            return;
        }
        Map<String, Object> analytics = asMap(el.get('analytics'));
        Decimal numeric = (Decimal) row.get('Numeric_Value__c');
        // The question's type decides, not its score settings: a 0 to 10
        // question with no analytics block still has an NPS.
        if ((String) el.get('type') == 'nps') {
            row.put('NPS_Points__c', npsPoints(numeric));
        }
        if (analytics != null) {
            Object role = analytics.get('role');
            if (
                role instanceof String &&
                (String) role == 'score' &&
                numeric != null
            ) {
                Decimal minV = numOrNull(analytics.get('scaleMin'));
                Decimal maxV = numOrNull(analytics.get('scaleMax'));
                if (minV != null && maxV != null && maxV > minV) {
                    Decimal norm = ((numeric - minV) / (maxV - minV)) * 100;
                    if (norm < 0) {
                        norm = 0;
                    }
                    if (norm > 100) {
                        norm = 100;
                    }
                    row.put('Normalized_Score__c', norm.setScale(2));
                }
            }
            List<String> names = new List<String>();
            for (Object tObj : asList(analytics.get('topics'))) {
                Map<String, Object> t = asMap(tObj);
                if (t == null) {
                    continue;
                }
                Object nm = t.get('name');
                if (nm instanceof String && String.isNotBlank((String) nm)) {
                    names.add((String) nm);
                }
            }
            if (!names.isEmpty()) {
                row.put(
                    'Topic_Snapshot__c',
                    String.join(names, '; ').abbreviate(255)
                );
            }
        }
    }

    /** Every topic id the spec references, validated in ONE system-mode query
     *  (respondents may lack read on the vocabulary — validation is part of
     *  the fenced storage moment; see runSurvey doc). */
    private static Set<Id> validTopicIds(
        List<Map<String, Object>> flat,
        List<RepeatPlan> plans
    ) {
        Set<Id> wanted = new Set<Id>();
        List<Map<String, Object>> all = new List<Map<String, Object>>(flat);
        for (RepeatPlan plan : plans) {
            for (Object elObj : plan.elements) {
                Map<String, Object> el = asMap(elObj);
                if (el != null) {
                    all.add(el);
                }
            }
        }
        for (Map<String, Object> el : all) {
            Map<String, Object> analytics = asMap(el.get('analytics'));
            if (analytics == null) {
                continue;
            }
            for (Object tObj : asList(analytics.get('topics'))) {
                Map<String, Object> t = asMap(tObj);
                Id tid = t == null ? null : idOrNull(t.get('id'));
                if (tid != null) {
                    wanted.add(tid);
                }
            }
        }
        Set<Id> valid = new Set<Id>();
        if (wanted.isEmpty()) {
            return valid;
        }
        for (
            SObject st : Database.queryWithBinds(
                'SELECT Id FROM Survey_Topic__c WHERE Id IN :ids',
                new Map<String, Object>{ 'ids' => wanted },
                AccessLevel.SYSTEM_MODE
            )
        ) {
            valid.add(st.Id);
        }
        return valid;
    }

    /** Test-only failure injection: the savepoint's all-or-nothing guarantee
     *  is otherwise unreachable through the defensive public API. */
    @TestVisible
    private static Boolean testFailAnswerInsert = false;

    /**
     * The four objects a submission may create (ruling 7-2, FREEFORM_SPEC
     * §5.4 / §7.3). Two answer stores: a survey's response and its answers,
     * and a Freeform's submission and its answers.
     *
     * Nothing is added here without deciding that a GUEST, who owns nothing
     * and can create nothing, may cause that object to be written.
     */
    private static final Set<String> FENCE = new Set<String>{
        'Form_Response__c',
        'Form_Response_Answer__c',
        'Form_Submission__c',
        'Form_Submission_Answer__c'
    };

    /** The answers matter more than who sent them: if the Contact is locked or
     *  gone, save without the stamp. */
    private static void insertStamped(SObject parent) {
        try {
            insertFenced(new List<SObject>{ parent });
        } catch (DmlException e) {
            StatusCode code = e.getDmlType(0);
            if (
                parent.get('Respondent_Contact__c') == null ||
                (code != StatusCode.UNABLE_TO_LOCK_ROW &&
                code != StatusCode.INVALID_CROSS_REFERENCE_KEY &&
                code != StatusCode.ENTITY_IS_DELETED)
            ) {
                throw e;
            }
            parent.put('Respondent_Contact__c', null);
            insertFenced(new List<SObject>{ parent });
        }
    }

    /**
     * SYSTEM-MODE create for the four answer-store objects ONLY (ruling 7-2 —
     * the mailbox). Never reads, updates, or deletes. All-or-none.
     *
     * `AccessLevel.SYSTEM_MODE` means "skip the permission check", which is
     * the whole point: a guest owns nothing and can create nothing, yet must
     * be able to leave a submission. You don't need a key to the post office
     * to mail a letter.
     *
     * That makes this the ONE place in the submit path where permissions do
     * not apply, so the list above is checked rather than assumed. It was
     * assumed until 2026-09-20: the method was called "fenced" and its
     * comment named three objects, while the code inserted whatever it was
     * handed. Nothing was exposed — every caller builds fixed SObject types
     * and the published spec is the real allow-list — but the name promised
     * a guarantee it did not provide, in the one method where the promise
     * matters. A sixth caller now has to say so out loud.
     */
    @TestVisible
    private static void insertFenced(List<SObject> records) {
        if (
            testFailAnswerInsert &&
            !records.isEmpty() &&
            records[0] instanceof Form_Response_Answer__c
        ) {
            throw new AuraHandledException('Injected test failure.');
        }
        for (SObject record : records) {
            String objectName = record.getSObjectType().getDescribe().getName();
            if (!FENCE.contains(objectName)) {
                // Not an AuraHandledException: this can only be a programming
                // error, and it must read like one in the log rather than as
                // something a respondent did.
                throw new FenceException(
                    objectName +
                        ' cannot be created by a submission. Only ' +
                        String.join(new List<String>(FENCE), ', ') +
                        ' may be, and adding to that list means deciding a' +
                        ' guest may cause it to be written.'
                );
            }
        }
        Database.insert(records, true, AccessLevel.SYSTEM_MODE);
    }

    // ------------------------------------- where the click came from (56)

    /** meta.utm key → the field it lands in on a response / submission. */
    private static final Map<String, String> UTM_FIELDS = new Map<String, String>{
        'source' => 'UTM_Source__c',
        'medium' => 'UTM_Medium__c',
        'campaign' => 'UTM_Campaign__c'
    };

    /** A tracking value: trimmed, and cut to what the field can hold. */
    @TestVisible
    private static String cutTo(String value, Integer length) {
        String v = value == null ? null : value.trim();
        if (String.isBlank(v)) {
            return null;
        }
        return length != null &&
            length > 0 &&
            v.length() > length
            ? v.left(length)
            : v;
    }

    /** The link's utm values as { source, medium, campaign }, or null. */
    private static Map<String, Object> utmOf(Map<String, Object> meta) {
        return meta == null ? null : asMap(meta.get('utm'));
    }

    /**
     * Survey and Freeform (DEFERRED 56): the link's utm values onto the
     * response / submission, each cut to its field's REAL length (describe),
     * so a value the browser didn't cut can never fail the insert.
     */
    @TestVisible
    private static void applyUtm(SObject record, Map<String, Object> meta) {
        Map<String, Object> utm = utmOf(meta);
        if (utm == null) {
            return;
        }
        Map<String, Schema.SObjectField> fields = record.getSObjectType()
            .getDescribe()
            .fields.getMap();
        for (String key : UTM_FIELDS.keySet()) {
            Object raw = utm.get(key);
            Schema.SObjectField f = fields.get(UTM_FIELDS.get(key));
            if (!(raw instanceof String) || f == null) {
                continue;
            }
            String v = cutTo((String) raw, f.getDescribe().getLength());
            if (v != null) {
                record.put(f, v);
            }
        }
    }

    /**
     * A Form (DEFERRED 56): the published spec's `settings.linkTracking`
     * names a text field on the Form's object for each utm value. Each value
     * is cut to that field's length. A field a question binds is skipped (the
     * answer wins), as is anything that isn't a plain, non-formula text field
     * (publish refuses those; this is the runtime belt). Create only — the
     * caller never runs this for an edit. Internal submits still go through
     * stripForCreate (FLS); for a guest the published spec is the allow-list.
     */
    @TestVisible
    private static void addLinkTracking(
        Map<String, Object> spec,
        Map<String, Object> meta,
        Schema.SObjectType parentType,
        Map<String, Object> bindings,
        Set<String> boundFields
    ) {
        Map<String, Object> settings = asMap(spec.get('settings'));
        Map<String, Object> tracking = settings == null
            ? null
            : asMap(settings.get('linkTracking'));
        Map<String, Object> utm = utmOf(meta);
        if (tracking == null || utm == null) {
            return;
        }
        Map<String, Schema.SObjectField> fields = parentType.getDescribe()
            .fields.getMap();
        for (String key : UTM_FIELDS.keySet()) {
            Object fieldName = tracking.get(key);
            Object raw = utm.get(key);
            if (!(fieldName instanceof String) || !(raw instanceof String)) {
                continue;
            }
            String name = (String) fieldName;
            if (boundFields.contains(name.toLowerCase())) {
                continue;
            }
            Schema.SObjectField f = fields.get(name);
            if (f == null) {
                continue;
            }
            Schema.DescribeFieldResult d = f.getDescribe();
            if (d.getType() != Schema.DisplayType.STRING || d.isCalculated()) {
                continue;
            }
            String v = cutTo((String) raw, d.getLength());
            if (v != null) {
                bindings.put(d.getName(), v);
            }
        }
    }

    /** An object reached the fenced insert that has no business there. */
    public class FenceException extends Exception {
    }

    /** settings.anonymous == true → keep scores, store no identity (S1
     *  honors the authored flag; the full anonymous UX is slice S5). */
    public static Boolean isAnonymous(Map<String, Object> spec) {
        Map<String, Object> settings = asMap(spec.get('settings'));
        Object v = settings == null ? null : settings.get('anonymous');
        return v instanceof Boolean && (Boolean) v;
    }

    /** Client-claimed timing — analytics-grade, never trust-grade. */
    private static Decimal completionSeconds(Map<String, Object> meta) {
        Datetime started = parseIso(getStr(meta, 'startedAt'));
        Datetime submitted = parseIso(getStr(meta, 'submittedAt'));
        if (started == null || submitted == null) {
            return null;
        }
        Long secs = (submitted.getTime() - started.getTime()) / 1000;
        return secs < 0 ? 0 : Decimal.valueOf(secs);
    }

    // ===== availability (ONE truth for both controllers — DEFERRED #20) =====

    /** Closed = manual status='closed', OR before opensAt, OR after closesAt.
     *  Missing/blank window bounds are simply not applied. */
    public static Boolean isClosed(Map<String, Object> spec) {
        Map<String, Object> avail = availability(spec);
        if (avail == null) {
            return false;
        }
        if ((String) avail.get('status') == 'closed') {
            return true;
        }
        Datetime now = Datetime.now();
        Datetime opensAt = parseIso((String) avail.get('opensAt'));
        Datetime closesAt = parseIso((String) avail.get('closesAt'));
        return (opensAt != null && now < opensAt) ||
            (closesAt != null &&
            now > closesAt);
    }

    public static String closedMessage(Map<String, Object> spec) {
        Map<String, Object> avail = availability(spec);
        Object msg = avail == null ? null : avail.get('closedMessage');
        return msg instanceof String && String.isNotBlank((String) msg)
            ? (String) msg
            : 'This form is no longer accepting responses.';
    }

    /** settings.availability.responseCap: N responses across ALL versions of
     *  the form → closed. Surveys only — a classic form's submissions are
     *  arbitrary business records the platform can't count generically
     *  (DEFERRED #20 note). System-mode counts: the cap must hold for guests
     *  who can see nothing. */
    public static Boolean responseCapReached(
        Map<String, Object> spec,
        Id versionId
    ) {
        if (versionId == null) {
            return false;
        }
        Map<String, Object> avail = availability(spec);
        Decimal cap = avail == null
            ? null
            : numOrNull(avail.get('responseCap'));
        if (cap == null || cap <= 0) {
            return false;
        }
        List<SObject> vs = Database.queryWithBinds(
            'SELECT Form__c FROM Form_Version__c WHERE Id = :vid',
            new Map<String, Object>{ 'vid' => versionId },
            AccessLevel.SYSTEM_MODE
        );
        if (vs.isEmpty()) {
            return false;
        }
        Id formId = (Id) vs[0].get('Form__c');
        // Each answer store counts its OWN rows. Counting survey responses
        // for a Freeform would report zero forever, and the limit would be a
        // setting that does nothing (caught by its own test, S5).
        String soql = FinalFormTypes.fromSpecOrDefault(
                spec,
                FinalFormTypes.SURVEY
            ) == FinalFormTypes.FREEFORM
            ? 'SELECT COUNT() FROM Form_Submission__c WHERE Form__c = :fid'
            : 'SELECT COUNT() FROM Form_Response__c WHERE Form_Version__r.Form__c = :fid';
        Integer taken = Database.countQueryWithBinds(
            soql,
            new Map<String, Object>{ 'fid' => formId },
            AccessLevel.SYSTEM_MODE
        );
        return taken >= cap;
    }

    private static Map<String, Object> availability(Map<String, Object> spec) {
        Map<String, Object> settings = asMap(spec.get('settings'));
        return settings == null ? null : asMap(settings.get('availability'));
    }

    /** ISO-8601 → Datetime; blank/garbage → null (never a crash). */
    private static Datetime parseIso(String s) {
        if (String.isBlank(s)) {
            return null;
        }
        try {
            return (Datetime) JSON.deserialize('"' + s + '"', Datetime.class);
        } catch (Exception e) {
            return null;
        }
    }

    /** One spelling per matrix point: 4, 4.0 and "4" are the same pick. */
    private static String matrixPointKey(Object v) {
        Decimal n = numOrNull(v);
        return n != null
            ? 'n:' + n.stripTrailingZeros().toPlainString()
            : 's:' + String.valueOf(v);
    }

    private static Decimal numOrNull(Object v) {
        if (v == null) {
            return null;
        }
        try {
            return Decimal.valueOf(String.valueOf(v));
        } catch (Exception e) {
            return null;
        }
    }

    private static Id idOrNull(Object v) {
        if (!(v instanceof String) || String.isBlank((String) v)) {
            return null;
        }
        try {
            return (Id) (String) v;
        } catch (Exception e) {
            return null;
        }
    }

    private static String getStr(Map<String, Object> m, String key) {
        Object v = m == null ? null : m.get(key);
        return v instanceof String ? (String) v : null;
    }

    /** One repeatable section's entries → child records (schema §4.1/§8). */
    private static Integer insertEntries(
        RepeatPlan plan,
        Map<String, Object> repeats,
        Id parentId,
        Posture mode,
        Map<String, Object> parentValues
    ) {
        List<Object> entries = repeats == null
            ? null
            : asList(repeats.get(plan.sectionId));
        if (entries == null || entries.isEmpty()) {
            return 0;
        }
        Schema.SObjectType childType = Schema.getGlobalDescribe()
            .get(plan.childObject);
        if (childType == null) {
            throw new AuraHandledException(
                'Unknown object: ' + plan.childObject
            );
        }
        Map<String, String> fieldByElement = plan.recordFields;
        List<SObject> children = new List<SObject>();
        // children[k] came from entries[sentIndex[k]]: blanks are skipped,
        // but a refusal must name the entry by its place in the list AS SENT
        List<Integer> sentIndex = new List<Integer>();
        for (Integer i = 0; i < entries.size(); i++) {
            Map<String, Object> entry = asMap(entries[i]);
            if (
                entry == null ||
                entry.containsKey(ID_KEY) ||
                !isStarted(plan, entry)
            ) {
                continue; // blank entries and `$id` updates do not insert a child
            }
            Map<String, Object> bindings = new Map<String, Object>();
            for (String elId : fieldByElement.keySet()) {
                if (entry.containsKey(elId)) {
                    bindings.put(fieldByElement.get(elId), entry.get(elId));
                }
            }
            SObject child = buildRecord(childType, bindings);
            applyFills(child, childType, plan.fills, parentValues);
            children.add(child);
            sentIndex.add(i);
        }
        if (children.isEmpty()) {
            return 0;
        }
        // FLS first, then the linking field (schema §6: the linking field is
        // config, never an authored element — stripping must not eat it)
        List<SObject> stripped = stripForCreate(children, mode);
        for (SObject child : stripped) {
            child.put(plan.relationshipField, parentId);
        }
        try {
            doInsert(stripped, mode);
        } catch (DmlException e) {
            EntryDmlException failed = new EntryDmlException(e.getMessage());
            failed.errors = new List<FieldError>();
            for (FieldError fe : dmlErrors(e)) {
                fe.sectionId = plan.sectionId;
                failed.errors.add(fe);
            }
            for (
                Integer i = 0;
                i < e.getNumDml() &&
                i < failed.errors.size();
                i++
            ) {
                Integer row = e.getDmlIndex(i);
                failed.errors[i].entryIndex = row != null &&
                    row >= 0 &&
                    row < sentIndex.size()
                    ? sentIndex[row]
                    : null;
            }
            throw failed;
        }
        return stripped.size();
    }

    /**
     * Fill on new records (P2.6): after the person's answers, so the
     * builder's value wins. A fixed value is coerced like an answer; a main-
     * record value is copied as read (nothing when it was blank or
     * unreadable). A fill that no longer fits (spec drift) is skipped,
     * never a crash; FLS still strips it below for signed-in people.
     */
    private static void applyFills(
        SObject child,
        Schema.SObjectType childType,
        List<FinalRepeatFill.Fill> fills,
        Map<String, Object> parentValues
    ) {
        if (fills == null || fills.isEmpty()) {
            return;
        }
        Map<String, Schema.SObjectField> fields = childType.getDescribe()
            .fields.getMap();
        for (FinalRepeatFill.Fill f : fills) {
            Schema.SObjectField tok = fields.get(f.field);
            if (tok == null) {
                continue;
            }
            Object v;
            if (f.source != null) {
                v = parentValues == null ? null : parentValues.get(f.source);
            } else {
                try {
                    v = coerce(tok.getDescribe().getType(), f.value);
                } catch (Exception e) {
                    v = null;
                }
            }
            if (v != null) {
                try {
                    child.put(tok, v);
                } catch (SObjectException e) {
                    continue; // the field's type changed since Publish
                }
            }
        }
    }

    /** Posture-appropriate FLS strip: INTERNAL removes fields the running user
     *  can't create; GUEST trusts the spec allow-list (the walk already bounded
     *  the fields) and strips nothing. */
    private static List<SObject> stripForCreate(
        List<SObject> records,
        Posture mode
    ) {
        if (mode == Posture.GUEST) {
            return records;
        }
        return Security.stripInaccessible(AccessType.CREATABLE, records)
            .getRecords();
    }

    /**
     * The edit-mode twin of `stripForCreate`. Createable and updateable are
     * genuinely different permissions — a field can be one without the other
     * (a create-only field, or one locked after insert) — so an update MUST
     * ask the question it is actually asking. The old build made the same
     * distinction per field (`isUpdate ? !isUpdateable() : !isCreateable()`).
     *
     * No GUEST branch on purpose: guests never reach the update path, and if
     * that ever changed this should fail loudly rather than pass records
     * through unstripped the way the create twin does for its gated posture.
     */
    private static List<SObject> stripForUpdate(
        List<SObject> records,
        Posture mode
    ) {
        if (mode == Posture.GUEST) {
            throw new AuraHandledException('This form is not available.');
        }
        return Security.stripInaccessible(AccessType.UPDATABLE, records)
            .getRecords();
    }

    // ---- File attachments (schema §8 `files`) ---------------------------

    /**
     * Caps are on the BASE64 STRING, and they are MEASURED, not estimated.
     *
     * The submit path holds the base64 three times over at peak: once inside
     * `payloadJson`, once in the deserialized map, and once as the decoded
     * Blob. Measured against this org (2026-09-03), heap grows at almost
     * exactly 3 bytes per base64 char on the real round trip:
     *
     *   raw 1.00 MB → 1,333,336 b64 chars → heap 4,001,288 of 6,000,000
     *   raw 1.30 MB → 1,733,336 b64 chars → heap 5,201,288 of 6,000,000
     *   raw 1.45 MB → 1,933,336 b64 chars → heap 5,801,288 of 6,000,000
     *   raw 1.60 MB → 2,133,336 b64 chars → LimitException at 6,401,137
     *
     * 1,200,000 chars ≈ 3.6 MB of heap, leaving ~2.4 MB for the spec JSON,
     * the parsed payload, describe maps and the records themselves. That is
     * ~880 KB of actual file — well under the old build's remembered "~4.3 MB",
     * which does not survive contact with a JSON-wrapped payload.
     *
     * `heapHeadroomHoldsAtTheCap` walks the real path at the aggregate cap.
     * If it ever fails, LOWER these — never raise the assertion.
     */
    @TestVisible
    private static final Integer MAX_FILE_B64_CHARS = 1200000;
    @TestVisible
    private static final Integer MAX_PAYLOAD_B64_CHARS = 1200000;

    /** Extensions refused no matter what the author configured — an upload
     *  endpoint is not a place to host executables. */
    private static final Set<String> DENIED_EXTENSIONS = new Set<String>{
        'exe',
        'dll',
        'bat',
        'cmd',
        'com',
        'scr',
        'msi',
        'jar',
        'js',
        'vbs',
        'ps1',
        'sh',
        'app',
        'apk',
        'hta',
        'jse',
        'wsf'
    };

    /**
     * Attaches `payload.files` to the record this transaction just created.
     *
     * Called INSIDE the caller's savepoint, so a rejected file rolls the whole
     * submission back — a respondent never gets a half-saved record. Every
     * check fails closed, and rejection messages stay generic (naming the
     * offending extension would make this a gate oracle).
     *
     * `parentId` is always the record we just inserted; a client-supplied Id
     * is never accepted (RUNTIME_NOTES guest guardrail).
     */
    private static void attachFiles(
        Id parentId,
        Map<String, Object> spec,
        Map<String, Object> payload,
        Posture mode
    ) {
        if (FinalUploadPolicy.staged(spec)) {
            FinalUploadFinalizeService.attach(
                parentId,
                spec,
                payload,
                mode == Posture.GUEST
            );
            return;
        }
        List<Object> entries = asList(payload.get('files'));
        if (entries == null || entries.isEmpty()) {
            return;
        }
        // Guest upload is its own slice (IMPL_PLAN_FILE_UPLOAD §3): reject
        // rather than silently drop, so the boundary is observable.
        if (mode == Posture.GUEST) {
            throw new AuraHandledException(
                'This form cannot accept file uploads.'
            );
        }

        // Aggregate cap BEFORE decoding anything — the whole-payload check
        // RUNTIME_NOTES requires alongside the per-file one.
        Integer totalChars = 0;
        for (Object entryObj : entries) {
            Map<String, Object> entry = asMap(entryObj);
            String b64 = entry == null ? null : (String) entry.get('base64');
            totalChars += (b64 == null ? 0 : b64.length());
        }
        if (totalChars > MAX_PAYLOAD_B64_CHARS) {
            throw new AuraHandledException(
                'Your attachments are too large. Nothing was recorded.'
            );
        }

        Map<String, Set<String>> allowedByElement = fileElementAllowLists(spec);
        List<ContentVersion> versions = new List<ContentVersion>();
        for (Object entryObj : entries) {
            Map<String, Object> entry = asMap(entryObj);
            if (entry == null) {
                continue;
            }
            String elementId = (String) entry.get('elementId');
            String name = (String) entry.get('name');
            String b64 = (String) entry.get('base64');
            if (
                String.isBlank(elementId) ||
                String.isBlank(name) ||
                String.isBlank(b64)
            ) {
                throw new AuraHandledException(
                    'That file could not be attached. Nothing was recorded.'
                );
            }
            // The PUBLISHED SPEC is the allow-list — same law as the field
            // walk. An elementId that isn't an authored `file` element (or
            // sits inside a repeatable section, schema §4.1) is refused.
            if (!allowedByElement.containsKey(elementId)) {
                throw new AuraHandledException(
                    'That file could not be attached. Nothing was recorded.'
                );
            }
            if (b64.length() > MAX_FILE_B64_CHARS) {
                throw new AuraHandledException(
                    'That file is too large. Nothing was recorded.'
                );
            }
            // Type is derived SERVER-SIDE from the name; the client's
            // contentType is never read, because it is trivially forged.
            if (!extensionAllowed(name, allowedByElement.get(elementId))) {
                throw new AuraHandledException(
                    'That file type cannot be attached. Nothing was recorded.'
                );
            }
            ContentVersion cv = new ContentVersion();
            cv.Title = name;
            cv.PathOnClient = name;
            cv.IsMajorVersion = true;
            cv.FirstPublishLocationId = parentId; // auto-links, one step
            try {
                cv.VersionData = EncodingUtil.base64Decode(b64);
            } catch (Exception e) {
                throw new AuraHandledException(
                    'That file could not be attached. Nothing was recorded.'
                );
            }
            versions.add(cv);
        }
        if (!versions.isEmpty()) {
            doInsert(versions, mode);
        }
    }

    /**
     * Every authored `file` element id → the extension allow-list resolved
     * from its `accept` config (empty = any, subject to DENIED_EXTENSIONS).
     * Elements inside a repeatable section are OMITTED: schema §4.1 forbids
     * them, the builder blocks the drop, and this is the server-side backstop
     * for a spec that predates the block or was hand-edited.
     */
    private static Map<String, Set<String>> fileElementAllowLists(
        Map<String, Object> spec
    ) {
        Map<String, Set<String>> out = new Map<String, Set<String>>();
        for (Object pageObj : asList(spec.get('pages'))) {
            Map<String, Object> page = asMap(pageObj);
            if (page == null) {
                continue;
            }
            for (Object secObj : asList(page.get('sections'))) {
                Map<String, Object> sec = asMap(secObj);
                if (sec == null || sec.get('repeat') != null) {
                    continue; // §4.1 backstop
                }
                for (Object elObj : asList(sec.get('elements'))) {
                    Map<String, Object> el = asMap(elObj);
                    if (el == null) {
                        continue;
                    }
                    Object elType = el.get('type');
                    if (
                        !(elType instanceof String) || (String) elType != 'file'
                    ) {
                        continue;
                    }
                    String elId = (String) el.get('id');
                    if (String.isBlank(elId)) {
                        continue;
                    }
                    Map<String, Object> config = asMap(el.get('config'));
                    Object accept = config == null
                        ? null
                        : config.get('accept');
                    out.put(elId, parseAccept((String) accept));
                }
            }
        }
        return out;
    }

    /** `accept` (".pdf,.png" or "application/pdf") → a lower-case extension
     *  set. MIME entries can't gate an extension, so they widen to "any" and
     *  leave DENIED_EXTENSIONS as the floor. */
    private static Set<String> parseAccept(String accept) {
        Set<String> exts = new Set<String>();
        if (String.isBlank(accept)) {
            return exts;
        }
        for (String part : accept.split(',')) {
            String token = part.trim().toLowerCase();
            if (token.startsWith('.') && token.length() > 1) {
                exts.add(token.substring(1));
            }
        }
        return exts;
    }

    private static Boolean extensionAllowed(String name, Set<String> allowed) {
        Integer dot = name.lastIndexOf('.');
        String ext = dot < 0 ? '' : name.substring(dot + 1).toLowerCase();
        if (String.isBlank(ext) || DENIED_EXTENSIONS.contains(ext)) {
            return false;
        }
        return allowed == null || allowed.isEmpty() || allowed.contains(ext);
    }

    /** Posture-appropriate insert: INTERNAL as the running user (CRUD/FLS via
     *  `as user`); GUEST in system mode (guests own nothing — the gate + spec
     *  allow-list are the boundary). All-or-none either way. */
    private static void doInsert(List<SObject> records, Posture mode) {
        if (mode == Posture.GUEST) {
            Database.insert(records, true, AccessLevel.SYSTEM_MODE);
        } else {
            insert as user records;
        }
    }

    /**
     * Edit-mode DML. `update as user` is the whole security story for a
     * client-supplied record id: the caller can only modify records their own
     * CRUD/FLS/sharing already permits, so a hand-crafted `meta.existingRecordId`
     * buys them nothing they did not already have.
     *
     * Owner ruling D1 (2026-09-08): LAST WRITE WINS. There is deliberately no
     * `LastModifiedDate` check — a submit against a record someone else edited
     * in the meantime overwrites their change to the fields this form binds
     * (fields the form does not bind are untouched, since only spec-bound
     * fields are ever built into the record).
     */
    private static void doUpdate(List<SObject> records, Posture mode) {
        if (mode == Posture.GUEST) {
            throw new AuraHandledException('This form is not available.');
        }
        update as user records;
    }

    /** Raw JSON answers → a typed SObject (coercion by describe type). */
    private static SObject buildRecord(
        Schema.SObjectType type,
        Map<String, Object> bindings
    ) {
        return buildRecord(type, bindings, false);
    }

    /**
     * @param writeBlanks true when UPDATING an existing record: a bound field
     *        the person sent empty is written as blank, so emptying a field on
     *        a record page clears it instead of keeping the old value while
     *        the save reports success. A new record never writes blanks (they
     *        would only override field defaults). Checkboxes are excluded: an
     *        unticked box arrives as false, and null means "no answer".
     *        Field security still strips what the user can't edit.
     */
    private static SObject buildRecord(
        Schema.SObjectType type,
        Map<String, Object> bindings,
        Boolean writeBlanks
    ) {
        SObject record = type.newSObject();
        Map<String, Schema.SObjectField> fields = type.getDescribe()
            .fields.getMap();
        for (String fieldName : bindings.keySet()) {
            Schema.SObjectField field = fields.get(fieldName);
            if (field == null) {
                continue; // spec drift — never a crash
            }
            Schema.DisplayType fieldType = field.getDescribe().getType();
            Object coerced = coerce(fieldType, bindings.get(fieldName));
            if (coerced != null) {
                record.put(fieldName, coerced);
            } else if (
                writeBlanks == true &&
                fieldType != Schema.DisplayType.BOOLEAN
            ) {
                record.put(fieldName, null);
            }
        }
        return record;
    }

    @SuppressWarnings('PMD.CyclomaticComplexity')
    private static Object coerce(Schema.DisplayType t, Object raw) {
        if (raw == null) {
            return null;
        }
        String s = String.valueOf(raw);
        if (s == '' && t != Schema.DisplayType.BOOLEAN) {
            return null;
        }
        switch on t {
            when BOOLEAN {
                return raw instanceof Boolean ? raw : s == 'true';
            }
            when DOUBLE, CURRENCY, PERCENT {
                return Decimal.valueOf(s);
            }
            when INTEGER, LONG {
                return Integer.valueOf(Decimal.valueOf(s).intValue());
            }
            when DATE {
                return Date.valueOf(s);
            }
            when DATETIME {
                // ISO-8601 from the client — JSON parsing handles zones
                return (Datetime) JSON.deserialize(
                    '"' + s + '"',
                    Datetime.class
                );
            }
            when MULTIPICKLIST {
                if (raw instanceof List<Object>) {
                    List<String> parts = new List<String>();
                    for (Object o : (List<Object>) raw) {
                        parts.add(String.valueOf(o));
                    }
                    return String.join(parts, ';');
                }
                return s;
            }
            when else {
                if (raw instanceof List<Object>) {
                    // checkbox-group answers on text fields
                    List<String> parts = new List<String>();
                    for (Object o : (List<Object>) raw) {
                        parts.add(String.valueOf(o));
                    }
                    return String.join(parts, ';');
                }
                return s;
            }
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
