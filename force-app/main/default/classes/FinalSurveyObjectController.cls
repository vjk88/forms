/**
 * FinalSurveyObjectController — the survey-object program's READ side
 * (SURVEY_OBJECT_SPEC, owner 2026-07-31; V2 SO-3 2026-08-02): fill a survey
 * from "the record this survey is about" and freeze record-sourced
 * visibility rules into verdict booleans.
 *
 * AUTHENTICATED contexts only — the guest host reaches the same values
 * through a verified link token (FinalGuestContextService).
 *
 * Postures inside (owner ruling 2026-08-02):
 *  - ROW-level: the runner must be able to SEE the record (UserRecordAccess)
 *    — otherwise survey links become an Id-probing oracle.
 *  - VALUES come from the survey's link Autofill rule (owner 2026-12-04,
 *    IMPL_PLAN_SURVEY_MAPPING_STEPS): the per-question "Map to field" is
 *    gone. A record page fills exactly what a personal link fills for a
 *    signed-in person — FinalGuestContextService.compute(signedIn = true).
 *  - RULES are the AUTHOR's logic → SYSTEM MODE over spec-declared fields,
 *    verdicts only (validation-rule/formula/Flow precedent). Field VALUES
 *    never leave the server for rules.
 */
public with sharing class FinalSurveyObjectController {
    /**
     * SO-3: one round trip per session — rule-fact booleans keyed
     * `source|operator|value` (the SAME factKey the client engine builds,
     * finalExpressionEngine.factKey) and, for a survey, the link Autofill
     * rule's values (`autofill: [{ruleId, values}]`, keyed by question).
     */
    @AuraEnabled
    public static Map<String, Object> getRecordContext(
        Id versionId,
        Id formId,
        Id recordId
    ) {
        Ctx ctx = load(versionId, formId, recordId);
        if (ctx.isSurvey) {
            // load() already proved this runner can see the record.
            Map<String, Object> out = FinalGuestContextService.compute(
                ctx.spec,
                ctx.targetObject,
                ctx.recordId,
                true
            );
            out.put(
                'recordText',
                FinalRecordText.forSignedIn(
                    ctx.specJson,
                    ctx.targetObject,
                    ctx.recordId
                )
            );
            return out;
        }
        // A Form's values load through its own edit path, so it only needs
        // the verdicts (D56).
        return new Map<String, Object>{
            'prefill' => new Map<String, Object>(),
            'ruleFacts' => ruleFacts(ctx),
            'recordText' => editedRecordText(ctx)
        };
    }

    /** The fields a Form's text shows, from the record it is editing. A form
     *  whose links carry another object's record means that record instead. */
    private static Map<String, Object> editedRecordText(Ctx ctx) {
        String shown = FinalRecordText.objectOf(ctx.spec);
        return ctx.targetObject.equalsIgnoreCase(shown)
            ? FinalRecordText.forSignedIn(
                  ctx.specJson,
                  ctx.targetObject,
                  ctx.recordId
              )
            : new Map<String, Object>();
    }

    /**
     * The ROW-level gate on its own: true when the running user can see the
     * record. Survey submit uses it before a browser-supplied record becomes
     * "the record this survey is about" (owner 2026-12-04).
     */
    public static Boolean canSee(Id recordId) {
        if (recordId == null) {
            return false;
        }
        List<UserRecordAccess> access = [
            SELECT RecordId, HasReadAccess
            FROM UserRecordAccess
            WHERE UserId = :UserInfo.getUserId() AND RecordId = :recordId
        ];
        return !access.isEmpty() && access[0].HasReadAccess;
    }

    // ------------------------------------------------------------ shared core

    private class Ctx {
        String specJson;
        Map<String, Object> spec;
        String targetObject;
        Id recordId;
        Boolean isSurvey;
    }

    /** Load + validate the survey, then the ROW-level record gate. */
    private static Ctx load(Id versionId, Id formId, Id recordId) {
        if ((versionId == null && formId == null) || recordId == null) {
            throw new AuraHandledException('A form and a record are required.');
        }
        List<Form_Version__c> versions = versionId != null
            ? [
                  SELECT Spec_JSON__c, Spec_JSON_2__c, Spec_JSON_3__c
                  FROM Form_Version__c
                  WHERE Id = :versionId
                  WITH USER_MODE
                  LIMIT 1
              ]
            : [
                  SELECT Spec_JSON__c, Spec_JSON_2__c, Spec_JSON_3__c
                  FROM Form_Version__c
                  WHERE Form__c = :formId AND Status__c = 'Published'
                  WITH USER_MODE
                  ORDER BY Version_Number__c DESC
                  LIMIT 1
              ];
        if (versions.isEmpty()) {
            throw new AuraHandledException('Survey version not found.');
        }
        Ctx ctx = new Ctx();
        ctx.specJson = FinalSpecStore.read(versions[0]);
        ctx.spec = (Map<String, Object>) JSON.deserializeUntyped(ctx.specJson);
        ctx.recordId = recordId;
        Map<String, Object> formNode = (Map<String, Object>) ctx.spec.get(
            'form'
        );
        Object formType = formNode == null ? null : formNode.get('type');
        ctx.targetObject = formNode == null
            ? null
            : (String) formNode.get('targetObject');
        // A Survey's record link, or the record an ordinary Form edits (D56).
        // Freeform has no object, so no linked record.
        ctx.isSurvey = formType == 'survey';
        if (formType == 'freeform' || String.isBlank(ctx.targetObject)) {
            throw new AuraHandledException(
                'This form has no connected object.'
            );
        }
        if (
            recordId.getSObjectType() !=
            Schema.getGlobalDescribe().get(ctx.targetObject.toLowerCase())
        ) {
            throw new AuraHandledException(
                'That record does not belong to this form\'s object.'
            );
        }
        // ROW-level gate: raw-recordId links must never let a runner probe
        // records they can't see (rule facts run system-mode below). The
        // refusal is indistinguishable from a nonexistent record.
        if (!canSee(recordId)) {
            throw new AuraHandledException('Record not found.');
        }
        return ctx;
    }

    // ------------------------------------------------- SO-3 rule fact engine

    /**
     * Every record-sourced rule row in the spec, frozen to a boolean. Keyed
     * `source|operator|value` — identical rows share one fact. SYSTEM MODE:
     * the author's branching logic runs the same for every runner (the
     * ROW-level gate in load() already proved the runner may see the record).
     */
    /**
     * A `record:` row's field in SELECT spelling — its own (`Title`) or one
     * hop through a lookup (`Account.Type`, D54) — or null when it doesn't
     * resolve, or goes deeper than one hop. Shared with the guest path so
     * both read the same fields the same way.
     */
    public static String recordRulePath(String targetObject, String source) {
        String canonical = FinalLookupService.canonicalPath(
            targetObject,
            source.substring(7)
        );
        return canonical == null ||
            canonical.countMatches('.') > 1
            ? null
            : canonical;
    }

    /** The value at a path on a queried record; a missing related record is blank. */
    public static Object valueAt(SObject rec, String canonical) {
        if (rec == null || canonical == null) {
            return null;
        }
        Integer dot = canonical.indexOf('.');
        if (dot < 0) {
            return rec.get(canonical);
        }
        SObject parent = rec.getSObject(canonical.substring(0, dot));
        return parent == null ? null : parent.get(canonical.substring(dot + 1));
    }

    private static Map<String, Boolean> ruleFacts(Ctx ctx) {
        List<Map<String, Object>> rows = recordRuleRows(ctx.spec);
        if (rows.isEmpty()) {
            return new Map<String, Boolean>();
        }
        Set<String> fields = new Set<String>();
        for (Map<String, Object> row : rows) {
            String path = recordRulePath(
                ctx.targetObject,
                (String) row.get('source')
            );
            if (path != null) {
                fields.add(path);
            }
        }
        SObject rec = null;
        if (!fields.isEmpty()) {
            String soql =
                'SELECT ' +
                String.join(new List<String>(fields), ', ') +
                ' FROM ' +
                ctx.targetObject +
                ' WHERE Id = :recordId LIMIT 1';
            List<SObject> found = Database.queryWithBinds(
                soql,
                new Map<String, Object>{ 'recordId' => ctx.recordId },
                AccessLevel.SYSTEM_MODE
            );
            rec = found.isEmpty() ? null : found[0];
        }
        Map<String, Boolean> out = new Map<String, Boolean>();
        for (Map<String, Object> row : rows) {
            String source = (String) row.get('source');
            String operator = (String) row.get('operator');
            Object value = row.get('value');
            String key = factKey(source, operator, value);
            String path = recordRulePath(ctx.targetObject, source);
            out.put(
                key,
                rowMatches(
                    operator,
                    valueAt(rec, path),
                    value,
                    path == null
                        ? null
                        : FinalLookupService.fieldAt(ctx.targetObject, path)
                )
            );
        }
        return out;
    }

    /** The SAME fact key the client engine builds (finalExpressionEngine
     *  `factKey`): `source|operator|value` (null value → ''). Shared so the
     *  guest path (FinalGuestContextService) and the internal path key
     *  verdicts identically. */
    public static String factKey(String source, String operator, Object value) {
        return source +
            '|' +
            operator +
            '|' +
            (value == null ? '' : String.valueOf(value));
    }

    /** Walk pages/sections/elements for visibility configs AND validation
     *  `when` gates; collect rows whose source is `record:<Field>`. Public so
     *  the guest context service reuses ONE rule walker (no divergence). */
    public static List<Map<String, Object>> recordRuleRows(
        Map<String, Object> spec
    ) {
        return ruleRowsWithSource(spec, 'record:');
    }

    /** The same walk for rows whose source starts with `prefix`
     *  (`record:`, `user:`), in spec order. */
    public static List<Map<String, Object>> ruleRowsWithSource(
        Map<String, Object> spec,
        String prefix
    ) {
        List<Map<String, Object>> out = new List<Map<String, Object>>();
        for (Object pageObj : toList(spec.get('pages'))) {
            Map<String, Object> page = toMap(pageObj);
            if (page == null) {
                continue;
            }
            collectRows(toMap(page.get('visibility')), prefix, out);
            for (Object secObj : toList(page.get('sections'))) {
                Map<String, Object> sec = toMap(secObj);
                if (sec == null) {
                    continue;
                }
                collectRows(toMap(sec.get('visibility')), prefix, out);
                for (Object elObj : toList(sec.get('elements'))) {
                    Map<String, Object> el = toMap(elObj);
                    if (el == null) {
                        continue;
                    }
                    collectRows(toMap(el.get('visibility')), prefix, out);
                    for (Object vObj : toList(el.get('validation'))) {
                        Map<String, Object> v = toMap(vObj);
                        if (v != null) {
                            collectRows(toMap(v.get('when')), prefix, out);
                        }
                    }
                }
            }
        }
        return out;
    }

    private static void collectRows(
        Map<String, Object> config,
        String prefix,
        List<Map<String, Object>> out
    ) {
        if (config == null) {
            return;
        }
        for (Object ruleObj : toList(config.get('rules'))) {
            Map<String, Object> rule = toMap(ruleObj);
            if (rule == null) {
                continue;
            }
            String source = (String) rule.get('source');
            if (source != null && source.startsWith(prefix)) {
                out.add(rule);
            }
        }
    }

    /**
     * One record row → verdict. Coercion is describe-driven (the server
     * KNOWS the field type — the client engine's stringly answer semantics
     * apply only to answer rows): numeric fields compare as decimals, dates
     * as dates, everything else as strings (contains = case-insensitive).
     * Unknown field / unparseable comparison → false (fail safe, §7).
     * Public so the guest context service scores rows with the SAME coercion.
     */
    public static Boolean rowMatches(
        String operator,
        Object actual,
        Object value,
        Schema.DescribeFieldResult fd
    ) {
        if (fd == null) {
            return false; // field vanished since authoring
        }
        Boolean actualBlank =
            actual == null ||
            String.valueOf(actual).trim() == '';
        if (operator == 'isBlank') {
            return actualBlank;
        }
        if (operator == 'isNotBlank') {
            return !actualBlank;
        }
        String want = value == null ? '' : String.valueOf(value).trim();
        Schema.SoapType st = fd.getSoapType();
        Boolean isNumeric =
            st == Schema.SoapType.DOUBLE ||
            st == Schema.SoapType.INTEGER;
        Boolean isDate =
            st == Schema.SoapType.DATE ||
            st == Schema.SoapType.DATETIME;
        if (operator == 'equals' || operator == 'notEquals') {
            Boolean same;
            if (isNumeric) {
                Decimal a = toDecimal(actual);
                Decimal b = toDecimal(want);
                same = a != null && b != null ? a == b : eq(actual, want);
            } else if (isDate) {
                Long a = toTime(actual);
                Long b = toTime(want);
                same = a != null && b != null ? a == b : eq(actual, want);
            } else {
                same = eq(actual, want);
            }
            return operator == 'equals' ? same : !same;
        }
        if (operator == 'contains') {
            if (actualBlank) {
                return false;
            }
            return String.valueOf(actual)
                .toLowerCase()
                .contains(want.toLowerCase());
        }
        if (operator == 'greaterThan' || operator == 'lessThan') {
            Long diffSign;
            if (isDate) {
                Long a = toTime(actual);
                Long b = toTime(want);
                if (a == null || b == null) {
                    return false;
                }
                diffSign = a - b;
            } else {
                Decimal a = toDecimal(actual);
                Decimal b = toDecimal(want);
                if (a == null || b == null) {
                    return false;
                }
                diffSign = a == b ? 0 : (a > b ? 1 : -1);
            }
            return operator == 'greaterThan' ? diffSign > 0 : diffSign < 0;
        }
        return false; // unknown operator — fail safe
    }

    private static Boolean eq(Object actual, String want) {
        return (actual == null ? '' : String.valueOf(actual)) == want;
    }

    private static Decimal toDecimal(Object v) {
        if (v == null) {
            return null;
        }
        try {
            return Decimal.valueOf(String.valueOf(v).trim());
        } catch (Exception e) {
            return null;
        }
    }

    /** Date/Datetime/ISO string → epoch millis; null when unparseable. */
    private static Long toTime(Object v) {
        if (v == null) {
            return null;
        }
        if (v instanceof Datetime) {
            return ((Datetime) v).getTime();
        }
        if (v instanceof Date) {
            Date d = (Date) v;
            return Datetime.newInstanceGmt(d, Time.newInstance(0, 0, 0, 0))
                .getTime();
        }
        String s = String.valueOf(v).trim();
        try {
            if (s.length() == 10) {
                // date-only ('2027-01-01') — the rule editor's common form
                return Datetime.newInstanceGmt(
                        Date.valueOf(s),
                        Time.newInstance(0, 0, 0, 0)
                    )
                    .getTime();
            }
            return ((Datetime) JSON.deserialize('"' + s + '"', Datetime.class))
                .getTime();
        } catch (Exception e) {
            return null;
        }
    }

    private static List<Object> toList(Object o) {
        return o instanceof List<Object>
            ? (List<Object>) o
            : new List<Object>();
    }
    private static Map<String, Object> toMap(Object o) {
        return o instanceof Map<String, Object>
            ? (Map<String, Object>) o
            : null;
    }
}
