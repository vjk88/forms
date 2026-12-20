/**
 * FinalSurveyLinkInvocable — SO-4: mint guest survey record links from Flow,
 * campaigns, or email-template automations. One Result per Request (index-
 * aligned for Flow).
 *
 * Same law as the studio minter: the RUNNING USER must be able to read each
 * record (UserRecordAccess row-level check, batched) — you can't issue a link
 * for data you can't see. A record the user can't access yields a blank token
 * + an error string, never a link and never a thrown batch failure. Tracked
 * rows are saved in ONE insert and announced in ONE event publish, so the
 * statement count does not grow with the batch (a 200-row Flow fits).
 */
public with sharing class FinalSurveyLinkInvocable {
    public class Request {
        @InvocableVariable(
            required=true
            label='Survey Id'
            description='The Form__c Id of the survey.'
        )
        public Id formId;
        @InvocableVariable(
            required=true
            label='Record Id'
            description='The record to bind the link to (must be the survey\'s connected object).'
        )
        public Id recordId;
        @InvocableVariable(
            label='Link lifetime (days)'
            description='Optional. Defaults to 30 days.'
        )
        public Integer ttlDays;
        @InvocableVariable(
            label='Track & control invitation'
            description='Optional. When true, mints a revocable Survey Invitation row (Tier 2) instead of a stateless link.'
        )
        public Boolean tracked;
        @InvocableVariable(
            label='Recipient'
            description='Optional label for who the tracked invitation is sent to.'
        )
        public String recipient;
        @InvocableVariable(
            label='Single use'
            description='Optional. When true (tracked only), the invitation burns on its first submit.'
        )
        public Boolean singleUse;
    }

    public class Result {
        @InvocableVariable(label='Link query string')
        public String query;
        @InvocableVariable(label='Public invitation URL')
        public String url;
        @InvocableVariable(label='Token')
        public String token;
        @InvocableVariable(label='Error')
        public String error;
    }

    @InvocableMethod(
        label='Create survey record links'
        description='Mint guest survey links bound to a record — rules and prefill follow the record, no Id in the URL.'
        category='Surveys'
    )
    public static List<Result> createLinks(List<Request> requests) {
        List<Result> out = new List<Result>();
        if (requests == null || requests.isEmpty()) {
            return out;
        }

        // Batch the two reads: forms, and the running user's row-level access.
        Set<Id> formIds = new Set<Id>();
        Set<Id> recordIds = new Set<Id>();
        for (Request r : requests) {
            if (r.formId != null) {
                formIds.add(r.formId);
            }
            if (r.recordId != null) {
                recordIds.add(r.recordId);
            }
        }
        Map<Id, FinalAutofillService.LinkSourceContract> contractCache = new Map<Id, FinalAutofillService.LinkSourceContract>();
        Map<Id, String> contractErrors = new Map<Id, String>();

        // R12 — resolve every distinct form's contract within a BOUNDED query
        // budget. This used to call resolveLinkSource(fid) once per form, and
        // each of those ran two SOQL statements, so a batch of ~50 distinct
        // forms exhausted the synchronous query limit before any other work in
        // the transaction. These two set-based reads serve any batch size.
        Map<Id, Form__c> formsById = new Map<Id, Form__c>(
            [
                SELECT
                    Id,
                    Form_Type__c,
                    Primary_Context_Object__c,
                    Link_Name__c,
                    Is_Public__c,
                    Status__c
                FROM Form__c
                WHERE Id IN :formIds
                WITH USER_MODE
            ]
        );
        Set<Id> formsWithPublishedVersion = new Set<Id>();
        Map<Id, Map<String, Object>> specByFormId = new Map<Id, Map<String, Object>>();
        for (Form_Version__c v : [
            SELECT Form__c, Spec_JSON__c, Spec_JSON_2__c, Spec_JSON_3__c
            FROM Form_Version__c
            WHERE Form__c IN :formIds AND Status__c = 'Published'
            WITH USER_MODE
            ORDER BY Version_Number__c ASC
        ]) {
            formsWithPublishedVersion.add(v.Form__c);
            if (String.isNotBlank(FinalSpecStore.read(v))) {
                try {
                    specByFormId.put(
                        v.Form__c,
                        (Map<String, Object>) JSON.deserializeUntyped(
                            FinalSpecStore.read(v)
                        )
                    );
                } catch (Exception ignored) {
                    // Leave absent — the form reports a contract error below.
                }
            }
        }

        for (Id fid : formIds) {
            Form__c f = formsById.get(fid);
            if (f == null) {
                contractErrors.put(fid, 'FORM_NOT_FOUND');
                continue;
            }
            if (
                f.Form_Type__c == 'Survey' &&
                String.isBlank(f.Primary_Context_Object__c)
            ) {
                contractErrors.put(
                    fid,
                    'Connect an object before creating record links.'
                );
                continue;
            }
            if (!formsWithPublishedVersion.contains(fid)) {
                contractErrors.put(
                    fid,
                    FinalAutofillService.PUBLISH_BEFORE_MINTING
                );
                continue;
            }
            Map<String, Object> spec = specByFormId.get(fid);
            if (spec == null && f.Form_Type__c != 'Survey') {
                contractErrors.put(
                    fid,
                    'Publish the form before creating personalized links.'
                );
                continue;
            }
            FinalAutofillService.LinkSourceContract c = FinalAutofillService.resolveLinkSourceFromSpec(
                spec,
                f.Form_Type__c,
                f.Primary_Context_Object__c
            );
            if (c == null) {
                contractErrors.put(
                    fid,
                    'This form does not have an enabled personalized link autofill rule.'
                );
                continue;
            }
            // R8 — Flow mints through the same disclosure gate as Studio, so
            // the two entry points cannot disagree about who may issue a link.
            if (!FinalAutofillService.canDiscloseFields(c)) {
                contractErrors.put(fid, FinalAutofillService.DISCLOSURE_DENIED);
                continue;
            }
            contractCache.put(fid, c);
        }
        Set<Id> readable = new Set<Id>();
        for (UserRecordAccess a : [
            SELECT RecordId, HasReadAccess
            FROM UserRecordAccess
            WHERE UserId = :UserInfo.getUserId() AND RecordId IN :recordIds
            WITH USER_MODE
        ]) {
            if (a.HasReadAccess) {
                readable.add(a.RecordId);
            }
        }

        // Pass 1: check every row and build the tracked invitations. Nothing
        // is written per row: a 200-row Flow batch costs ONE insert and ONE
        // event publish (it used to cost two statements per row and died at
        // about 75 rows on the uncatchable 150-statement limit).
        List<Pending> pendings = new List<Pending>();
        List<Survey_Invitation__c> invitations = new List<Survey_Invitation__c>();
        List<Pending> trackedPendings = new List<Pending>();
        for (Request r : requests) {
            Result res = new Result();
            out.add(res);
            if (r.formId == null) {
                res.error = 'Form Id is required.';
                continue;
            }
            FinalAutofillService.LinkSourceContract contract = contractCache.get(
                r.formId
            );
            if (contract == null) {
                res.error = contractErrors.containsKey(r.formId)
                    ? contractErrors.get(r.formId)
                    : 'Not a survey or form not found.';
                continue;
            }
            String targetObject = contract.objectApiName;
            if (String.isBlank(targetObject)) {
                res.error =
                    'This ' +
                    (contract.isSurvey ? 'survey' : 'form') +
                    ' has no connected object.';
                continue;
            }
            Schema.SObjectType t = Schema.getGlobalDescribe()
                .get(targetObject.toLowerCase());
            if (
                r.recordId == null ||
                t == null ||
                r.recordId.getSObjectType() != t
            ) {
                res.error =
                    'Record does not match the ' +
                    (contract.isSurvey ? 'survey' : 'form') +
                    '\'s object.';
                continue;
            }
            if (!readable.contains(r.recordId)) {
                res.error = 'No access to this record.';
                continue;
            }
            if (r.ttlDays != null && r.ttlDays > MAX_TTL_DAYS) {
                res.error =
                    'Link lifetime can be at most ' +
                    MAX_TTL_DAYS +
                    ' days.';
                continue;
            }
            Pending p = new Pending();
            p.request = r;
            p.result = res;
            p.canonical = t.getDescribe().getName();
            p.ttl = (r.ttlDays == null ||
                r.ttlDays <= 0)
                ? FinalSurveyTokenService.DEFAULT_TTL_DAYS
                : r.ttlDays;
            pendings.add(p);
            if (r.tracked == true) {
                invitations.add(
                    FinalSurveyInvitationService.newInvitation(
                        r.formId,
                        r.recordId,
                        p.canonical,
                        Datetime.now().addDays(p.ttl),
                        r.recipient,
                        r.singleUse == true
                    )
                );
                trackedPendings.add(p);
            }
        }

        // Pass 2: ONE insert for every tracked row, as the running user, and
        // each failure stays on its own row (allOrNone = false).
        saveInvitations(invitations, trackedPendings);

        // Pass 3: ONE best-effort publish for every saved invitation.
        List<Survey_Invitation_Event__e> events = new List<Survey_Invitation_Event__e>();
        for (Pending p : trackedPendings) {
            if (p.invitationId != null) {
                events.add(
                    FinalSurveyInvitationService.newEvent(
                        'minted',
                        p.request.formId,
                        p.invitationId,
                        p.request.recordId
                    )
                );
            }
        }
        FinalSurveyInvitationService.publishEvents(events);

        // Pass 4: tokens, for every row still standing. A tracked row whose
        // invitation did not save gets its error, never an untracked link.
        String publicPage = FinalSettingsController.publicPage();
        for (Pending p : pendings) {
            if (p.result.error != null) {
                continue;
            }
            p.result.token = FinalSurveyTokenService.mint(
                p.request.formId,
                p.request.recordId,
                p.canonical,
                p.ttl,
                p.invitationId
            );
            p.result.query =
                '?c__formId=' +
                p.request.formId +
                '&c__rt=' +
                p.result.token;
            Form__c form = formsById.get(p.request.formId);
            if (
                publicPage != null &&
                form.Is_Public__c &&
                form.Status__c == 'Published'
            ) {
                p.result.url = FinalLinkName.appendToken(
                    FinalLinkName.publicPath(publicPage, form),
                    p.result.token
                );
            }
        }
        return out;
    }

    /** Longest link the Flow action mints: 10 years. */
    @TestVisible
    private static final Integer MAX_TTL_DAYS = 3650;

    /** A row that passed every check, waiting for its token. */
    private class Pending {
        Request request;
        Result result;
        String canonical;
        Integer ttl;
        Id invitationId;
    }

    private static void saveInvitations(
        List<Survey_Invitation__c> invitations,
        List<Pending> trackedPendings
    ) {
        if (invitations.isEmpty()) {
            return;
        }
        List<Database.SaveResult> saved;
        try {
            saved = Database.insert(invitations, false, AccessLevel.USER_MODE);
        } catch (Exception e) {
            // e.g. no Create on Survey_Invitation__c: every tracked row fails,
            // each with its own error, and untracked rows still get links.
            for (Pending p : trackedPendings) {
                p.result.error =
                    'Could not create the tracked invitation: ' +
                    e.getMessage();
            }
            return;
        }
        for (Integer i = 0; i < saved.size(); i++) {
            Pending p = trackedPendings[i];
            if (saved[i].isSuccess()) {
                p.invitationId = saved[i].getId();
            } else {
                List<String> why = new List<String>();
                for (Database.Error err : saved[i].getErrors()) {
                    why.add(err.getMessage());
                }
                p.result.error =
                    'Could not create the tracked invitation: ' +
                    String.join(why, '; ');
            }
        }
    }
}
