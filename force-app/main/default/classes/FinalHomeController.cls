/**
 * The server side of the Forms Home page: the header's "Find a form" box and
 * the "Needs attention" card. (The "Your forms" list reuses
 * FinalStudioController.listForms, so it has nothing here.)
 *
 * Read-only. Every query runs as the person looking (USER_MODE), so Home never
 * shows a form they could not already open from the Forms tab.
 */
public with sharing class FinalHomeController {
    /** Shortest search worth sending: one letter matches half the library. */
    @TestVisible
    private static final Integer MIN_TERM = 2;
    private static final Integer MAX_TERM = 80;
    /** Rows read, then the best SHOW are kept (names that start with the
     *  typed text come first). Both are small on purpose: this runs as you type. */
    private static final Integer FETCH = 25;
    @TestVisible
    private static final Integer SHOW = 8;

    /** One form in the "Find a form" drop-down. */
    public class FormHit {
        @AuraEnabled
        public Id id;
        @AuraEnabled
        public String name;
        @AuraEnabled
        public String formType;
        /** Form__c.Status__c (Archived forms are findable too). */
        @AuraEnabled
        public String status;
        /** The live version number, or null when nothing is published. */
        @AuraEnabled
        public Decimal activeVersion;
        @AuraEnabled
        public Boolean hasDraft;
    }

    /**
     * Forms whose name contains what was typed, best matches first. Not
     * cacheable: it is called as the person types and must reflect renames.
     */
    @AuraEnabled
    public static List<FormHit> findForms(String term) {
        String needle = term == null ? '' : term.trim();
        List<FormHit> hits = new List<FormHit>();
        if (needle.length() < MIN_TERM) {
            return hits;
        }
        if (needle.length() > MAX_TERM) {
            needle = needle.substring(0, MAX_TERM);
        }
        // `%` and `_` are wildcards in LIKE: a person typing "50%" means
        // fifty percent, not "50 then anything".
        String pattern = '%' + escapeLike(needle) + '%';
        List<Form__c> rows;
        try {
            rows = [
                SELECT
                    Id,
                    Name,
                    Form_Type__c,
                    Status__c,
                    (
                        SELECT Version_Number__c, Status__c, LastModifiedDate
                        FROM Form_Versions__r
                    )
                FROM Form__c
                WHERE Name LIKE :pattern
                WITH USER_MODE
                ORDER BY LastModifiedDate DESC, Id
                LIMIT :FETCH
            ];
        } catch (Exception e) {
            throw refuse('Forms could not be searched.');
        }
        String lowered = needle.toLowerCase();
        List<Form__c> starts = new List<Form__c>();
        List<Form__c> contains = new List<Form__c>();
        for (Form__c f : rows) {
            if (f.Name.toLowerCase().startsWith(lowered)) {
                starts.add(f);
            } else {
                contains.add(f);
            }
        }
        starts.addAll(contains);
        for (Form__c f : starts) {
            if (hits.size() == SHOW) {
                break;
            }
            FinalStudioController.VersionSummary state = FinalStudioController.summarize(
                f.Form_Versions__r
            );
            FormHit hit = new FormHit();
            hit.id = f.Id;
            hit.name = f.Name;
            hit.formType = f.Form_Type__c;
            hit.status = f.Status__c;
            hit.activeVersion = state.activeNumber;
            hit.hasDraft = state.hasDraft;
            hits.add(hit);
        }
        return hits;
    }

    /** What needs the person's attention on live forms (see FinalHomeAttention). */
    @AuraEnabled
    public static FinalHomeAttention.Result needsAttention() {
        try {
            return FinalHomeAttention.check();
        } catch (Exception e) {
            throw refuse('Needs attention could not be loaded.');
        }
    }

    /** Escapes the characters LIKE treats as special. */
    @TestVisible
    private static String escapeLike(String raw) {
        return raw.replace('\\', '\\\\')
            .replace('%', '\\%')
            .replace('_', '\\_');
    }

    private static AuraHandledException refuse(String message) {
        AuraHandledException e = new AuraHandledException(message);
        e.setMessage(message);
        return e;
    }
}
