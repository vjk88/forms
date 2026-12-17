/**
 * One comparison for all submit paths. Freeforms and native uploads store
 * the hash on their existing rows. Other attempts use a separate receipt.
 */
public without sharing class FinalSubmitReceipt {
    private static final String CHANGED = 'Your original response was already saved. Changes made afterward were not saved.';
    private static final Pattern BROWSER_KEY = Pattern.compile(
        '^[a-f0-9]{32}$'
    );

    private String key;
    private Map<String, Object> payload;
    private Id formId;
    private Id versionId;
    private Boolean guest;
    private Boolean confirmOnly;
    private String attempt;

    /** A browser attempt is scoped to its form and authenticated principal. */
    public FinalSubmitReceipt(
        Id formId,
        Id versionId,
        Map<String, Object> payload,
        Boolean guest
    ) {
        this.formId = formId;
        this.versionId = versionId;
        this.guest = guest;
        this.payload = payload;
        Map<String, Object> meta = FinalUploadPolicy.mapOf(payload.get('meta'));
        attempt = FinalUploadPolicy.stringOf(meta.get('submissionKey'));
        confirmOnly = meta.get('confirmOnly') == true;
        // Guest replay uses possession of the random browser key. Legacy
        // callers without a browser-issued key continue down the normal path.
        if (
            String.isBlank(attempt) ||
            attempt.length() > 64 ||
            (guest && !BROWSER_KEY.matcher(attempt).matches())
        ) {
            return;
        }
        key = digest(
            JSON.serialize(
                new List<Object>{ formId, guest, UserInfo.getUserId(), attempt }
            )
        );
    }

    private static Map<String, Object> snapshot(
        Id versionId,
        Map<String, Object> payload,
        Boolean guest
    ) {
        Map<String, Object> meta = FinalUploadPolicy.mapOf(payload.get('meta'));
        // A guest can re-send an already committed version after republish.
        // Compare its claim only. New writes still require the live version.
        String claimed = FinalUploadPolicy.stringOf(meta.get('specVersionId'));
        Map<String, Object> values = new Map<String, Object>{
            'version' => guest && String.isNotBlank(claimed)
                ? claimed
                : String.valueOf(versionId),
            'answers' => payload.get('answers'),
            'repeats' => payload.get('repeats'),
            'repeatDeletes' => payload.get('repeatDeletes'),
            'hasFiles' => hasFiles(payload)
        };
        for (
            String field : new List<String>{
                'recordId',
                'existingRecordId',
                'rt',
                'sessionId',
                'utm'
            }
        ) {
            values.put(field, meta.get(field));
        }
        // The server recalculates values, but the submitted IDs determine
        // which answer rows exist. Omit empty sets for older receipts.
        Map<String, Object> calculated = FinalUploadPolicy.mapOf(
            payload.get('calculated')
        );
        if (!calculated.isEmpty()) {
            List<String> ids = new List<String>(calculated.keySet());
            ids.sort();
            values.put('calculatedIds', ids);
        }
        // Omit empty collections to preserve existing no-file receipts.
        List<Object> refs = FinalUploadPolicy.listOf(payload.get('fileRefs'));
        if (!refs.isEmpty()) {
            values.put('fileRefs', refs);
        }
        List<Object> files = FinalUploadPolicy.listOf(payload.get('files'));
        if (!files.isEmpty()) {
            // Do not serialize another copy of inline file bodies into the
            // canonical JSON. Names, questions and contents all matter.
            List<Object> descriptions = new List<Object>();
            for (Object file : files) {
                Map<String, Object> entry = FinalUploadPolicy.mapOf(file);
                descriptions.add(
                    new Map<String, Object>{
                        'elementId' => entry.get('elementId'),
                        'name' => entry.get('name'),
                        'content' => digest(String.valueOf(entry.get('base64')))
                    }
                );
            }
            values.put('files', descriptions);
        }
        return values;
    }

    private String fingerprint() {
        return hashSnapshot(attempt, snapshot(versionId, payload, guest));
    }

    /** Bind an existing submission or upload row to its original caller and contents. */
    public static String payloadHash(
        Id versionId,
        Map<String, Object> payload,
        Boolean guest
    ) {
        Map<String, Object> meta = FinalUploadPolicy.mapOf(payload.get('meta'));
        String attemptKey = FinalUploadPolicy.stringOf(
            meta.get('submissionKey')
        );
        if (String.isBlank(attemptKey)) {
            return null;
        }
        Map<String, Object> values = snapshot(versionId, payload, guest);
        values.put('caller', UserInfo.getUserId());
        values.put('guest', guest);
        return hashSnapshot(attemptKey, values);
    }

    private static String hashSnapshot(
        String attemptKey,
        Map<String, Object> values
    ) {
        // Language, timing, and rotating guest/upload tokens may change
        // during a retry without changing the original response.
        JSONGenerator canonical = JSON.createGenerator(false);
        writeCanonical(canonical, values);
        return digest(attemptKey + ':' + canonical.getAsString());
    }

    /** Never acknowledge unverified edits, including attempts saved before hashes existed. */
    public static void requireMatch(String stored, String incoming) {
        if (String.isNotBlank(stored) && stored.equals(incoming)) {
            return;
        }
        String message = String.isBlank(stored)
            ? 'Your original response was already saved. We couldn’t verify whether these answers match it.'
            : CHANGED;
        AuraHandledException refusal = new AuraHandledException(message);
        refusal.setMessage(message);
        throw refusal;
    }

    /** Read only committed outcomes before applying the current upload policy.
     * A legacy guest key still goes through the original host and upload gates. */
    public FinalSubmitService.SubmitOutcome replayBeforeUpload(
        Map<String, Object> spec
    ) {
        FinalSubmitService.SubmitOutcome saved = key == null
            ? null
            : replay(spec);
        // A failed attempt to reopen uploads permits a lookup only. A miss
        // must stop here even if the latest version no longer requires files.
        if (confirmOnly && saved == null) {
            throw FinalUploadService.refuse(Label.Final_Run_SaveFailed);
        }
        return saved;
    }

    /** Repeat this lookup under the form lock before admitting a new write.
     * A concurrent request can commit while we wait for either lock. */
    public FinalSubmitService.SubmitOutcome replay(Map<String, Object> spec) {
        if (
            FinalFormTypes.fromSpecOrDefault(spec, FinalFormTypes.FORM) ==
            FinalFormTypes.FREEFORM
        ) {
            return FinalSubmitService.existingSubmission(
                attempt,
                formId,
                payloadHash(versionId, payload, guest)
            );
        }
        if (key == null) {
            return null;
        }
        List<Form_Submit_Receipt__c> receipts = [
            SELECT Payload_Hash__c, Result_Record_Id__c, Result_Child_Count__c
            FROM Form_Submit_Receipt__c
            WHERE Attempt_Hash__c = :key
            WITH SYSTEM_MODE
            LIMIT 1
        ];
        if (receipts.isEmpty()) {
            // A cached viewer can reconnect with a different upload token.
            // The submit key stays stable even if this session has no files.
            Map<String, Object> meta = FinalUploadPolicy.mapOf(
                payload.get('meta')
            );
            return confirmOnly ||
                FinalUploadPolicy.staged(spec) ||
                meta.get('uploadSessionToken') != null
                ? replayUpload()
                : null;
        }
        Form_Submit_Receipt__c receipt = receipts[0];
        requireMatch(receipt.Payload_Hash__c, fingerprint());
        FinalSubmitService.SubmitOutcome outcome = new FinalSubmitService.SubmitOutcome();
        outcome.recordId = (Id) receipt.Result_Record_Id__c;
        outcome.childCount = receipt.Result_Child_Count__c.intValue();
        return outcome;
    }

    /** Only project the committed result for this caller and host. Never take
     * an upload lock here. The second check already holds the form lock. */
    private FinalSubmitService.SubmitOutcome replayUpload() {
        Id actor = UserInfo.getUserId();
        List<Form_Upload__c> saved = [
            SELECT Payload_Hash__c, Result_Record_Id__c, Result_Child_Count__c
            FROM Form_Upload__c
            WHERE
                Form__c = :formId
                AND Actor_User__c = :actor
                AND Public_Host__c = :guest
                AND Submission_Key__c = :attempt
                AND Status__c = 'CONSUMED'
            WITH SYSTEM_MODE
            LIMIT 2
        ];
        if (saved.isEmpty()) {
            return null;
        }
        // Old clients could already have created duplicates. Never guess
        // which result to confirm or allow a third write.
        if (saved.size() != 1 || saved[0].Result_Record_Id__c == null) {
            throw FinalUploadService.refuse(null);
        }
        Form_Upload__c upload = saved[0];
        requireMatch(
            upload.Payload_Hash__c,
            payloadHash(versionId, payload, guest)
        );
        FinalSubmitService.SubmitOutcome outcome = new FinalSubmitService.SubmitOutcome();
        outcome.recordId = (Id) upload.Result_Record_Id__c;
        outcome.childCount = upload.Result_Child_Count__c == null
            ? 0
            : upload.Result_Child_Count__c.intValue();
        return outcome;
    }

    /** Start the transaction scope only for attempts that will get a receipt. */
    public Savepoint begin(
        Map<String, Object> spec,
        FinalUploadFinalizeService.Context upload
    ) {
        if (
            key == null ||
            (upload != null && !upload.empty) ||
            FinalFormTypes.fromSpecOrDefault(spec, FinalFormTypes.FORM) ==
            FinalFormTypes.FREEFORM
        ) {
            return null;
        }
        return Database.setSavepoint();
    }

    public static void rollback(Savepoint checkpoint) {
        if (checkpoint != null) {
            Database.rollback(checkpoint);
        }
    }

    /** Commit the receipt in the same transaction as the response. */
    public void complete(
        Savepoint checkpoint,
        FinalSubmitService.SubmitOutcome outcome
    ) {
        if (checkpoint == null) {
            return;
        }
        try {
            insert as system new Form_Submit_Receipt__c(
                Attempt_Hash__c = key,
                Payload_Hash__c = fingerprint(),
                Result_Record_Id__c = String.valueOf(outcome.recordId),
                Result_Child_Count__c = outcome.childCount
            );
        } catch (DmlException e) {
            throw new AuraHandledException(
                'Your response could not be saved. Nothing was recorded.'
            );
        }
    }

    private static Boolean hasFiles(Map<String, Object> payload) {
        return !FinalUploadPolicy.listOf(payload.get('files')).isEmpty() ||
            !FinalUploadPolicy.listOf(payload.get('fileRefs')).isEmpty();
    }

    private static String digest(String input) {
        return EncodingUtil.convertToHex(
            Crypto.generateDigest('SHA-256', Blob.valueOf(input))
        );
    }

    private static void writeCanonical(JSONGenerator output, Object value) {
        if (value instanceof Map<String, Object>) {
            Map<String, Object> members = (Map<String, Object>) value;
            List<String> keys = new List<String>(members.keySet());
            keys.sort();
            output.writeStartObject();
            for (String key : keys) {
                output.writeFieldName(key);
                writeCanonical(output, members.get(key));
            }
            output.writeEndObject();
        } else if (value instanceof List<Object>) {
            output.writeStartArray();
            for (Object item : (List<Object>) value) {
                writeCanonical(output, item);
            }
            output.writeEndArray();
        } else if (value == null) {
            output.writeNull();
        } else {
            output.writeObject(value);
        }
    }
}
