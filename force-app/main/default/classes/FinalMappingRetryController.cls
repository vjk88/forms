/**
 * The record-page panel for mapping steps (IMPL_PLAN_SURVEY_MAPPING_STEPS
 * PR 4, FREEFORM_F2_MAPPING_SPEC 8.1): what the last run did on a Freeform
 * submission or a survey response, why it failed, the records it touched,
 * and Retry.
 *
 * Every check is here, on the server. Hiding the button protects nothing.
 *  - reading: the person must see the row and its mapping fields (user mode);
 *  - retrying: they also need the custom permission Freeform_Retry_Mapping,
 *    and either a recorded failure or a confirmed stopped background job.
 *    FinalMappingService checks eligibility again under the same row lock
 *    as the background job.
 */
public with sharing class FinalMappingRetryController {
    public static final String RETRY_PERMISSION = 'Freeform_Retry_Mapping';

    @AuraEnabled
    public static Map<String, Object> getStatus(Id recordId) {
        SObject row = visibleRow(recordId);
        String status = (String) row.get('Mapping_Status__c');
        String message = (String) row.get('Mapping_Message__c');
        Boolean allowed = FeatureManagement.checkPermission(RETRY_PERMISSION);
        Boolean retryable = status == FinalMappingRules.STATUS_FAILED;
        if (FinalMappingService.isPending(status)) {
            String jobStatus = FinalMappingService.jobStatus(
                FinalMappingService.recordedJobId(recordId)
            );
            if (FinalMappingService.stoppedJob(jobStatus)) {
                status = 'Stopped';
                retryable = true;
                message = jobStatus == 'Aborted'
                    ? 'Salesforce reports that the background job was aborted.'
                    : 'Salesforce reports that the background job failed. See Apex Jobs for details.';
            } else if (jobStatus == null || jobStatus == 'Completed') {
                status = 'Job status unknown';
                message = null;
            } else {
                message = null;
            }
        }
        return new Map<String, Object>{
            'status' => status,
            'message' => message,
            'attempts' => row.get('Mapping_Attempts__c'),
            'runAt' => row.get('Mapping_Run_At__c'),
            'records' => recordsOf(row),
            'retryable' => retryable,
            'canRetry' => allowed && retryable,
            'hasRetryPermission' => allowed
        };
    }

    /** Runs the steps again, now, and returns the new status. */
    @AuraEnabled
    public static Map<String, Object> retry(Id recordId) {
        if (!FeatureManagement.checkPermission(RETRY_PERMISSION)) {
            throw refusal(
                'You need the Retry mapping permission to run these steps again. Ask your Salesforce admin.'
            );
        }
        SObject row = visibleRow(recordId);
        String status = (String) row.get('Mapping_Status__c');
        Id jobId = FinalMappingService.isPending(status)
            ? FinalMappingService.recordedJobId(recordId)
            : null;
        if (
            status != FinalMappingRules.STATUS_FAILED &&
            !FinalMappingService.stoppedJob(
                FinalMappingService.jobStatus(jobId)
            )
        ) {
            throw refusal(
                'Only a run that failed or a background job confirmed stopped can be retried.'
            );
        }
        try {
            FinalMappingService.retry(
                recordId,
                status,
                (Decimal) row.get('Mapping_Attempts__c'),
                jobId
            );
        } catch (FinalMappingService.StepException e) {
            throw refusal(e.getMessage());
        } catch (Exception e) {
            // An uncaught failure rolls the run back, status included (D43).
            throw refusal(
                'The retry stopped before it could record a result: ' +
                e.getMessage()
            );
        }
        return getStatus(recordId);
    }

    // ------------------------------------------------------------ internals

    /** The row as the person sees it. Not visible = a plain refusal. */
    private static SObject visibleRow(Id recordId) {
        if (
            recordId == null ||
            (recordId.getSObjectType() != Form_Submission__c.SObjectType &&
            recordId.getSObjectType() != Form_Response__c.SObjectType)
        ) {
            throw refusal(
                'This panel works on a Freeform submission or a survey response.'
            );
        }
        String objectApi = String.valueOf(recordId.getSObjectType());
        List<SObject> rows;
        try {
            rows = Database.queryWithBinds(
                'SELECT Id, Mapping_Status__c, Mapping_Message__c, ' +
                    'Mapping_Attempts__c, Mapping_Run_At__c, ' +
                    'Created_Records__c, Form_Version__c FROM ' +
                    objectApi +
                    ' WHERE Id = :recordId',
                new Map<String, Object>{ 'recordId' => recordId },
                AccessLevel.USER_MODE
            );
        } catch (Exception e) {
            // no read on the object or a mapping field: same as not visible
            rows = new List<SObject>();
        }
        if (rows.isEmpty()) {
            throw refusal(
                'You can’t see this record or its mapping status. Ask your Salesforce admin for access.'
            );
        }
        return rows[0];
    }

    /**
     * The records the last good run created or found, in step order:
     * [{ step, objectLabel, recordId, name }]. A name the person may not read
     * stays blank; the link still says which record it is.
     */
    private static List<Map<String, Object>> recordsOf(SObject row) {
        List<Map<String, Object>> out = new List<Map<String, Object>>();
        String raw = (String) row.get('Created_Records__c');
        if (String.isBlank(raw)) {
            return out;
        }
        Map<String, Object> byAction;
        try {
            byAction = (Map<String, Object>) JSON.deserializeUntyped(raw);
        } catch (Exception e) {
            return out;
        }
        List<String> order = actionOrder((Id) row.get('Form_Version__c'));
        for (String actionId : byAction.keySet()) {
            if (!order.contains(actionId)) {
                order.add(actionId);
            }
        }
        Map<Id, String> names = namesOf(byAction.values());
        for (Integer i = 0; i < order.size(); i++) {
            Object value = byAction.get(order[i]);
            if (value == null) {
                continue;
            }
            Id recordId;
            try {
                recordId = Id.valueOf(String.valueOf(value));
            } catch (Exception e) {
                continue;
            }
            out.add(
                new Map<String, Object>{
                    'step' => i + 1,
                    'objectLabel' => recordId.getSObjectType()
                        .getDescribe()
                        .getLabel(),
                    'recordId' => recordId,
                    'name' => names.get(recordId)
                }
            );
        }
        return out;
    }

    /** Step ids in the order the version runs them. */
    private static List<String> actionOrder(Id versionId) {
        List<String> ids = new List<String>();
        if (versionId == null) {
            return ids;
        }
        List<Form_Version__c> versions = [
            SELECT Spec_JSON__c, Spec_JSON_2__c, Spec_JSON_3__c
            FROM Form_Version__c
            WHERE Id = :versionId
            WITH SYSTEM_MODE
        ];
        if (versions.isEmpty()) {
            return ids;
        }
        try {
            Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
                FinalSpecStore.read(versions[0])
            );
            for (Map<String, Object> a : FinalMappingRules.actionsOf(spec)) {
                ids.add((String) a.get('id'));
            }
        } catch (Exception e) {
            return new List<String>();
        }
        return ids;
    }

    /** Each record's name, read as the person (one query per object). */
    private static Map<Id, String> namesOf(List<Object> rawIds) {
        Map<Schema.SObjectType, Set<Id>> byType = new Map<Schema.SObjectType, Set<Id>>();
        for (Object raw : rawIds) {
            try {
                Id recordId = Id.valueOf(String.valueOf(raw));
                Schema.SObjectType t = recordId.getSObjectType();
                if (!byType.containsKey(t)) {
                    byType.put(t, new Set<Id>());
                }
                byType.get(t).add(recordId);
            } catch (Exception e) {
                continue;
            }
        }
        Map<Id, String> names = new Map<Id, String>();
        for (Schema.SObjectType t : byType.keySet()) {
            String nameField = nameFieldOf(t);
            if (nameField == null) {
                continue;
            }
            Set<Id> ids = byType.get(t);
            try {
                for (
                    SObject r : Database.queryWithBinds(
                        'SELECT Id, ' +
                            nameField +
                            ' FROM ' +
                            String.valueOf(t) +
                            ' WHERE Id IN :ids',
                        new Map<String, Object>{ 'ids' => ids },
                        AccessLevel.USER_MODE
                    )
                ) {
                    names.put(r.Id, String.valueOf(r.get(nameField)));
                }
            } catch (Exception e) {
                continue; // no read access: the link stays, the name doesn't
            }
        }
        return names;
    }

    private static String nameFieldOf(Schema.SObjectType t) {
        for (Schema.SObjectField f : t.getDescribe().fields.getMap().values()) {
            Schema.DescribeFieldResult d = f.getDescribe();
            if (d.isNameField()) {
                return d.getName();
            }
        }
        return null;
    }

    private static AuraHandledException refusal(String message) {
        AuraHandledException e = new AuraHandledException(message);
        e.setMessage(message);
        return e;
    }
}
