/**
 * FinalSubmitController — INTERNAL submit entry point (BUILD_PHASES P3 slice 7).
 *
 * The mapping/coercion/atomic-DML engine now lives in the shared
 * FinalSubmitService (Phase A slice A1); this class is the thin, internal-
 * audience wrapper: it loads the version's spec under the running user
 * (WITH USER_MODE), parses the payload, and runs the service in INTERNAL
 * posture (the user's own CRUD/FLS via stripInaccessible + `insert as user`).
 * Public API (submitForm → SubmitResult) is unchanged.
 *
 * The guest path is a SEPARATE allow-listed controller (FinalGuestController,
 * `without sharing`) that runs the SAME service in GUEST posture — this class
 * never serves guests (RUNTIME_NOTES elevated-context rules).
 */
public with sharing class FinalSubmitController {
    private static final String LINK_REFUSED = 'This link is no longer valid. Nothing was recorded.';

    public class SubmitResult {
        @AuraEnabled
        public Id recordId;
        @AuraEnabled
        public Integer childCount;
        /** Field-level rejections, so the respondent lands on the field that
         *  actually failed instead of reading one generic sentence. Null on
         *  success. Authenticated callers only — the guest controller never
         *  discloses field detail. */
        @AuraEnabled
        public List<FinalSubmitService.FieldError> errors;
    }

    @AuraEnabled
    public static SubmitResult submitForm(
        Id formId,
        Id versionId,
        String payloadJson
    ) {
        if (String.isBlank(payloadJson)) {
            throw new AuraHandledException('A submission payload is required.');
        }
        Form_Version__c version = loadVersion(formId, versionId);
        Map<String, Object> spec = parseSpec(FinalSpecStore.read(version));
        // Availability (DEFERRED #20 → S1 ruling 7-1): the authored closed
        // flag / open-close window now gates INTERNAL submits too — same one
        // truth the guest controller enforces.
        Map<String, Object> payload;
        try {
            payload = (Map<String, Object>) JSON.deserializeUntyped(
                payloadJson
            );
        } catch (Exception e) {
            throw new AuraHandledException('The payload is not valid JSON.');
        }
        if (payload == null) {
            throw new AuraHandledException('A submission payload is required.');
        }
        FinalSubmitReceipt receipt = new FinalSubmitReceipt(
            version.Form__c,
            version.Id,
            payload,
            false
        );
        FinalSubmitService.SubmitOutcome stored = receipt.replayBeforeUpload(
            spec
        );
        if (stored != null) {
            return resultFor(stored);
        }
        FinalUploadFinalizeService.Context upload = FinalUploadFinalizeService.prepare(
            version.Form__c,
            version.Id,
            spec,
            payload,
            false
        );
        if (upload != null && upload.replayed) {
            SubmitResult replay = new SubmitResult();
            replay.recordId = (Id) upload.attempt.Result_Record_Id__c;
            replay.childCount = upload.attempt.Result_Child_Count__c == null
                ? 0
                : Integer.valueOf(upload.attempt.Result_Child_Count__c);
            return replay;
        }
        // Publish takes the same row lock before promoting a version.
        // Archive takes it when changing the form's status.
        FinalStudioController.lockForm(version.Form__c);
        stored = receipt.replay(spec);
        if (stored != null) {
            return resultFor(stored);
        }
        requirePublishedVersion(version.Form__c, version.Id);
        if (FinalSubmitService.isClosed(spec)) {
            throw new AuraHandledException(
                FinalSubmitService.closedMessage(spec)
            );
        }
        // Personalized link (?c__rt=): the same checks a guest gets (owner
        // 2026-09-15 - links work for everyone). A revoked/expired/used tracked
        // link is refused before anything saves; a single-use link burns; the
        // response is stamped with the link's record.
        Map<String, Object> meta = payload.get(
                'meta'
            ) instanceof Map<String, Object>
            ? (Map<String, Object>) payload.get('meta')
            : null;
        Object rt = meta == null ? null : meta.get('rt');
        Savepoint checkpoint = receipt.begin(spec, upload);
        FinalLinkService.LinkSubmit link;
        try {
            link = FinalLinkService.beginSubmit(
                version.Form__c,
                spec,
                rt instanceof String ? (String) rt : null
            );
        } catch (FinalLinkService.LinkException e) {
            throw new AuraHandledException(LINK_REFUSED);
        }
        try {
            FinalSubmitService.SubmitOutcome outcome = FinalSubmitService.run(
                spec,
                payload,
                version.Id, // the SERVER-loaded version identity (never client-claimed)
                FinalSubmitService.Posture.INTERNAL,
                link.verifiedRecordId()
            );
            // Field errors mean nothing saved: leave the link unused.
            if (outcome.errors == null || outcome.errors.isEmpty()) {
                receipt.complete(checkpoint, outcome);
                link.finish(outcome.recordId);
                FinalUploadFinalizeService.complete(outcome.childCount);
                FinalEmailService.afterSave(
                    version.Form__c,
                    version.Id,
                    spec,
                    payload,
                    outcome,
                    link.verifiedRecordId()
                );
            }
            return resultFor(outcome);
        } catch (FinalLinkService.LinkException e) {
            FinalSubmitReceipt.rollback(checkpoint);
            throw new AuraHandledException(LINK_REFUSED);
        } catch (Exception e) {
            if (checkpoint == null) {
                link.rollback();
            } else {
                FinalSubmitReceipt.rollback(checkpoint);
            }
            throw e;
        }
    }

    private static SubmitResult resultFor(
        FinalSubmitService.SubmitOutcome outcome
    ) {
        SubmitResult res = new SubmitResult();
        res.recordId = outcome.recordId;
        res.childCount = outcome.childCount;
        res.errors = outcome.errors;
        return res;
    }

    private static void requirePublishedVersion(Id formId, Id versionId) {
        List<Form_Version__c> published = [
            SELECT Id
            FROM Form_Version__c
            WHERE
                Id = :versionId
                AND Form__c = :formId
                AND Status__c = 'Published'
                AND Form__r.Status__c = 'Published'
            WITH USER_MODE
            LIMIT 1
        ];
        if (published.isEmpty()) {
            throw new AuraHandledException(
                'This form is closed or has changed. Reload it before submitting.'
            );
        }
    }

    /** The submitted version (Id + spec): explicit version, else the ACTIVE
     *  one. Returning the RECORD (not just the parsed spec) is the rev-2
     *  trust fix — the service anchors survey responses to the Id the server
     *  actually loaded. */
    private static Form_Version__c loadVersion(Id formId, Id versionId) {
        List<Form_Version__c> versions;
        if (versionId != null) {
            versions = [
                SELECT Id, Form__c, Spec_JSON__c, Spec_JSON_2__c, Spec_JSON_3__c
                FROM Form_Version__c
                WHERE Id = :versionId
                WITH USER_MODE
                LIMIT 1
            ];
        } else if (formId != null) {
            versions = [
                SELECT Id, Form__c, Spec_JSON__c, Spec_JSON_2__c, Spec_JSON_3__c
                FROM Form_Version__c
                WHERE Form__c = :formId AND Status__c = 'Published'
                WITH USER_MODE
                ORDER BY Version_Number__c DESC
                LIMIT 1
            ];
        } else {
            throw new AuraHandledException('A form or version Id is required.');
        }
        if (
            versions.isEmpty() ||
            (formId != null &&
            versions[0].Form__c != formId) ||
            String.isBlank(FinalSpecStore.read(versions[0]))
        ) {
            throw new AuraHandledException(
                'This form has no published version to submit to.'
            );
        }
        return versions[0];
    }

    private static Map<String, Object> parseSpec(String specJson) {
        try {
            return (Map<String, Object>) JSON.deserializeUntyped(specJson);
        } catch (Exception e) {
            throw new AuraHandledException(
                'The form specification could not be read.'
            );
        }
    }
}
