/**
 * "Needs attention" on the Forms Home page: LIVE forms with a real problem,
 * in plain words, each with the one place to go to fix it. A draft's problems
 * are not here: the publish dialog shows those when the author publishes.
 *
 * Four checks, each one query (the mapping check reads two objects, so two
 * aggregate queries), none inside a loop over forms:
 *  1. Deleted fields: questions linked to a field or object that no longer
 *     exists. This re-runs FinalPublishWarnings.bindingProblems, the same
 *     check Publish runs, against each live form's published version.
 *  2. Failed mapping: survey responses and freeform submissions whose
 *     background "update the record" step failed. The answers are safe.
 *  3. Public with no public page: the form is switched to public, but
 *     Settings has no public form page, so its link cannot open.
 *
 *  4. Held emails: response copies waiting because the org is close to its
 *     daily email limit, or emails that failed in the last day. One row each
 *     for the whole org.
 *
 * A check that cannot run (say, the person cannot read responses) is named in
 * `notes` and the other checks still answer: one broken check must never
 * make the card say "Nothing needs you".
 */
public with sharing class FinalHomeAttention {
    public static final String KIND_FIELDS = 'fields';
    public static final String KIND_MAPPING = 'mapping';
    public static final String KIND_PUBLIC = 'public';
    public static final String KIND_EMAILS = 'emails';
    public static final String KIND_FAILED_EMAILS = 'failedEmails';

    /** Where the row's button goes (the LWC does the navigating). */
    public static final String GO_STUDIO = 'studio';
    public static final String GO_LIST = 'list';
    public static final String GO_SETTINGS = 'settings';

    /** The "Failed mapping" list views deployed with the Home page. */
    public static final String FAILED_VIEW = 'Failed_Mapping';

    /** Most live forms looked at, and most published specs read. A spec can be
     *  up to 390,000 characters, so reading them all at once could run the
     *  transaction out of memory; the newest are checked first and the card
     *  says so when it stopped early. */
    private static final Integer MAX_LIVE = 200;
    @TestVisible
    private static Integer maxSpecs = 100;

    /** One thing that needs the person. */
    public class Item {
        @AuraEnabled
        public Id formId;
        @AuraEnabled
        public String formName;
        @AuraEnabled
        public String kind;
        /** 'error' (answers are being lost) or 'warning'. */
        @AuraEnabled
        public String severity;
        @AuraEnabled
        public String reason;
        @AuraEnabled
        public String actionLabel;
        /** studio, list or settings. */
        @AuraEnabled
        public String go;
        /** For go = list: the object and the list view to open. */
        @AuraEnabled
        public String listObject;
        @AuraEnabled
        public String listView;
        @AuraEnabled
        public Integer count;
    }

    public class Result {
        /** Worst first. The page may show fewer; the total is always items.size(). */
        @AuraEnabled
        public List<Item> items = new List<Item>();
        /** Plain sentences about what was not checked, if anything. */
        @AuraEnabled
        public List<String> notes = new List<String>();
    }

    private static final Map<String, Integer> RANK = new Map<String, Integer>{
        KIND_FIELDS => 1,
        KIND_MAPPING => 2,
        KIND_PUBLIC => 3,
        KIND_EMAILS => 4,
        KIND_FAILED_EMAILS => 5
    };

    public static Result check() {
        Result result = new Result();
        heldEmails(result);
        // Live = not archived and something is published.
        List<Form__c> live = [
            SELECT
                Id,
                Name,
                Form_Type__c,
                Is_Public__c,
                Primary_Context_Object__c
            FROM Form__c
            WHERE
                Status__c != :FormVersionTriggerHandler.ARCHIVED
                AND Id IN (
                    SELECT Form__c
                    FROM Form_Version__c
                    WHERE Status__c = :FormVersionTriggerHandler.PUBLISHED
                )
            WITH USER_MODE
            ORDER BY Name, Id
            LIMIT :MAX_LIVE
        ];
        if (live.size() == MAX_LIVE) {
            result.notes.add(
                'Checked the first ' + MAX_LIVE + ' live forms, by name.'
            );
        }
        Map<Id, Form__c> liveById = new Map<Id, Form__c>(live);
        if (liveById.isEmpty()) {
            return result;
        }

        try {
            deletedFields(live, result);
        } catch (Exception e) {
            result.notes.add('Couldn’t check for deleted fields.');
        }
        try {
            failedMapping(liveById, result);
        } catch (Exception e) {
            result.notes.add('Couldn’t check for failed record updates.');
        }
        publicWithoutPage(live, result);

        result.items.sort(new WorstFirst());
        return result;
    }

    // ----------------------------------------------- 4. emails held by the limit

    private static void heldEmails(Result result) {
        List<Form_Recipient__c> failed = FinalEmailService.recentFailures();
        if (!failed.isEmpty()) {
            Item f = new Item();
            f.formName = 'Form emails';
            f.kind = KIND_FAILED_EMAILS;
            f.severity = 'warning';
            f.reason =
                (failed.size() == 1
                    ? '1 email wasn’t sent in the last day.'
                    : failed.size() + ' emails weren’t sent in the last day.') +
                ' The answers are safe.' +
                (String.isBlank(failed[0].Detail__c)
                    ? ''
                    : ' Latest reason: ' + failed[0].Detail__c);
            f.actionLabel = 'Email settings';
            f.go = GO_SETTINGS;
            f.count = failed.size();
            result.items.add(f);
        }
        Integer held = FinalEmailService.waitingCount();
        if (held == 0) {
            return;
        }
        // Restarts the 10-minute job if it ever stopped.
        FinalEmailRetryJob.start();
        Item i = new Item();
        i.formName = 'Response copies';
        i.kind = KIND_EMAILS;
        i.severity = 'warning';
        i.reason =
            (held == 1
                ? '1 response copy is waiting to be sent.'
                : held + ' response copies are waiting to be sent.') +
            ' The org is close to its daily email limit. They’ll go out once there’s room.';
        i.actionLabel = 'Email settings';
        i.go = GO_SETTINGS;
        i.count = held;
        result.items.add(i);
    }

    // ----------------------------------------------- 1. questions on deleted fields

    private static void deletedFields(List<Form__c> live, Result result) {
        Map<Id, Form__c> plain = new Map<Id, Form__c>();
        for (Form__c f : live) {
            if (
                FinalFormTypes.fromPicklist(f.Form_Type__c) ==
                FinalFormTypes.FORM
            ) {
                plain.put(f.Id, f);
            }
        }
        // Surveys and freeforms link no fields (their steps are checked by
        // the mapping validator at publish), so only plain forms are read.
        if (plain.isEmpty()) {
            return;
        }
        List<Form_Version__c> versions = [
            SELECT Id, Form__c, Spec_JSON__c, Spec_JSON_2__c, Spec_JSON_3__c
            FROM Form_Version__c
            WHERE
                Form__c IN :plain.keySet()
                AND Status__c = :FormVersionTriggerHandler.PUBLISHED
            WITH USER_MODE
            ORDER BY Published_Date__c DESC NULLS LAST, Id
            LIMIT :maxSpecs
        ];
        Integer heapCeiling = (Limits.getLimitHeapSize() * 6) / 10;
        Integer cpuCeiling = (Limits.getLimitCpuTime() * 6) / 10;
        Integer read = 0;
        Set<Id> seen = new Set<Id>();
        for (Form_Version__c v : versions) {
            if (
                Limits.getHeapSize() > heapCeiling ||
                Limits.getCpuTime() > cpuCeiling
            ) {
                break;
            }
            read++;
            // One live version per form; guard anyway so a form is counted once.
            if (!seen.add(v.Form__c)) {
                continue;
            }
            Integer gone = goneLinks(v);
            if (gone > 0) {
                Form__c f = plain.get(v.Form__c);
                result.items.add(
                    item(
                        f,
                        KIND_FIELDS,
                        'error',
                        gone == 1
                            ? '1 question is linked to a field someone deleted. Its answers aren’t being saved.'
                            : gone +
                              ' questions are linked to fields someone deleted. Their answers aren’t being saved.',
                        'Fix in Studio',
                        GO_STUDIO,
                        gone
                    )
                );
            }
        }
        if (read < plain.size()) {
            result.notes.add(
                'Checked the ' +
                    read +
                    ' most recently published forms for deleted fields.'
            );
        }
    }

    /** Questions in this version's spec whose field or object is gone. */
    private static Integer goneLinks(Form_Version__c version) {
        String raw = FinalSpecStore.read(version);
        if (String.isBlank(raw)) {
            return 0;
        }
        Map<String, Object> spec;
        try {
            spec = (Map<String, Object>) JSON.deserializeUntyped(raw);
        } catch (Exception e) {
            return 0; // a spec that does not parse is publish's problem to say
        }
        Integer gone = 0;
        for (
            FinalPublishWarnings.ChoiceProblem p : FinalPublishWarnings.bindingProblems(
                spec
            )
        ) {
            if (p.gone) {
                gone++;
            }
        }
        return gone;
    }

    // ----------------------------------------------- 2. failed record updates

    private static void failedMapping(
        Map<Id, Form__c> liveById,
        Result result
    ) {
        Set<Id> liveIds = liveById.keySet();
        String failed = FinalMappingRules.STATUS_FAILED;
        // Survey responses hang off a version, freeform submissions off the form.
        Map<Id, Integer> responses = new Map<Id, Integer>();
        for (AggregateResult ar : [
            SELECT Form_Version__r.Form__c formId, COUNT(Id) n
            FROM Form_Response__c
            WHERE
                Mapping_Status__c = :failed
                AND Form_Version__r.Form__c IN :liveIds
            WITH USER_MODE
            GROUP BY Form_Version__r.Form__c
        ]) {
            responses.put((Id) ar.get('formId'), (Integer) ar.get('n'));
        }
        Map<Id, Integer> submissions = new Map<Id, Integer>();
        for (AggregateResult ar : [
            SELECT Form__c formId, COUNT(Id) n
            FROM Form_Submission__c
            WHERE Mapping_Status__c = :failed AND Form__c IN :liveIds
            WITH USER_MODE
            GROUP BY Form__c
        ]) {
            submissions.put((Id) ar.get('formId'), (Integer) ar.get('n'));
        }
        if (responses.isEmpty() && submissions.isEmpty()) {
            return;
        }
        Map<String, Schema.SObjectType> known = Schema.getGlobalDescribe();
        for (Id formId : responses.keySet()) {
            result.items.add(
                failedItem(
                    liveById.get(formId),
                    responses.get(formId),
                    'response',
                    'Form_Response__c',
                    known
                )
            );
        }
        for (Id formId : submissions.keySet()) {
            result.items.add(
                failedItem(
                    liveById.get(formId),
                    submissions.get(formId),
                    'submission',
                    'Form_Submission__c',
                    known
                )
            );
        }
    }

    private static Item failedItem(
        Form__c form,
        Integer count,
        String noun,
        String listObject,
        Map<String, Schema.SObjectType> known
    ) {
        String objectLabel = null;
        String api = form.Primary_Context_Object__c;
        if (String.isNotBlank(api) && known.containsKey(api.toLowerCase())) {
            objectLabel = known.get(api.toLowerCase()).getDescribe().getLabel();
        }
        Boolean one = count == 1;
        String what = objectLabel == null
            ? (one ? 'its record' : 'their records')
            : (one ? 'its ' : 'their ') + objectLabel;
        Item i = item(
            form,
            KIND_MAPPING,
            'warning',
            count +
                ' ' +
                noun +
                (one ? '' : 's') +
                ' couldn’t update ' +
                what +
                '. The answers themselves are safe.',
            'Review ' + count,
            GO_LIST,
            count
        );
        i.listObject = listObject;
        i.listView = FAILED_VIEW;
        return i;
    }

    // ----------------------------------------------- 3. public with no public page

    private static void publicWithoutPage(List<Form__c> live, Result result) {
        // Settings keeps the page's address in one org-wide setting (no query).
        Final_Settings__c settings = Final_Settings__c.getInstance('org');
        if (
            settings != null && String.isNotBlank(settings.Public_Form_Page__c)
        ) {
            return;
        }
        List<Form__c> publicForms = new List<Form__c>();
        for (Form__c f : live) {
            if (f.Is_Public__c == true) {
                publicForms.add(f);
            }
        }
        if (publicForms.isEmpty()) {
            return;
        }
        // One missing setting is one problem. A row per form would turn a
        // single fix into a wall of identical rows (and "39 things need you").
        Integer n = publicForms.size();
        Item row = item(
            publicForms[0],
            KIND_PUBLIC,
            'warning',
            n == 1
                ? 'It’s set to public, but there’s no public form page yet, so its link won’t open.'
                : 'They’re set to public, but there’s no public form page yet, so their links won’t open.',
            'Set up link',
            GO_SETTINGS,
            n
        );
        if (n > 1) {
            row.formName =
                publicForms[0].Name +
                ' and ' +
                (n - 1) +
                (n == 2 ? ' other public form' : ' other public forms');
        }
        result.items.add(row);
    }

    // ----------------------------------------------- shared

    private static Item item(
        Form__c form,
        String kind,
        String severity,
        String reason,
        String actionLabel,
        String go,
        Integer count
    ) {
        Item i = new Item();
        i.formId = form.Id;
        i.formName = form.Name;
        i.kind = kind;
        i.severity = severity;
        i.reason = reason;
        i.actionLabel = actionLabel;
        i.go = go;
        i.count = count;
        return i;
    }

    /** Deleted fields, then failed updates, then public links; bigger first, then by name. */
    private class WorstFirst implements System.Comparator<Item> {
        public Integer compare(Item a, Item b) {
            Integer byKind = RANK.get(a.kind) - RANK.get(b.kind);
            if (byKind != 0) {
                return byKind;
            }
            if (a.count != b.count) {
                return a.count > b.count ? -1 : 1;
            }
            Integer byName = a.formName.compareTo(b.formName);
            return byName != 0
                ? byName
                : String.valueOf(a.formId).compareTo(String.valueOf(b.formId));
        }
    }
}
