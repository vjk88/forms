/**
 * Stores completion for no-file classic and Survey attempts. No answers or
 * browser secrets are stored. Controllers hold the form lock through commit.
 */
public without sharing class FinalSubmitReceipt {
    private static final String CHANGED = 'This response was already saved. The changed answers were not recorded.';
    private static final Pattern BROWSER_KEY = Pattern.compile(
        '^[a-f0-9]{32}$'
    );

    private String key;
    private Map<String, Object> submitted;
    private String attempt;

    /** A browser attempt is scoped to its form and authenticated principal. */
    public FinalSubmitReceipt(
        Id formId,
        String version,
        Map<String, Object> payload,
        Boolean guest
    ) {
        Map<String, Object> meta = FinalUploadPolicy.mapOf(payload.get('meta'));
        attempt = FinalUploadPolicy.stringOf(meta.get('submissionKey'));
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
        submitted = new Map<String, Object>{
            'version' => version,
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
            submitted.put(field, meta.get(field));
        }
    }

    private String fingerprint() {
        // Language, timing, and rotating guest/upload tokens may change
        // during a retry without changing the original response.
        JSONGenerator canonical = JSON.createGenerator(false);
        writeCanonical(canonical, submitted);
        return digest(attempt + ':' + canonical.getAsString());
    }

    /** The original result, or a clear refusal if the attempt was edited. */
    public FinalSubmitService.SubmitOutcome replay() {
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
            return null;
        }
        Form_Submit_Receipt__c receipt = receipts[0];
        if (!fingerprint().equals(receipt.Payload_Hash__c)) {
            AuraHandledException refusal = new AuraHandledException(CHANGED);
            refusal.setMessage(CHANGED);
            throw refusal;
        }
        FinalSubmitService.SubmitOutcome outcome = new FinalSubmitService.SubmitOutcome();
        outcome.recordId = (Id) receipt.Result_Record_Id__c;
        outcome.childCount = receipt.Result_Child_Count__c.intValue();
        return outcome;
    }

    /** Start the transaction scope only for attempts that will get a receipt. */
    public Savepoint begin(
        Map<String, Object> spec,
        Map<String, Object> payload,
        FinalUploadFinalizeService.Context upload
    ) {
        if (
            key == null ||
            (upload != null && !upload.empty) ||
            hasFiles(payload) ||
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
