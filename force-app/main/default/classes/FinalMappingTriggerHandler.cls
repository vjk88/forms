/**
 * Decides which submissions need a mapping run and queues them
 * (FREEFORM_F2_MAPPING_SPEC 6.3, D41, D46). Serves two objects with the same
 * five mapping fields: a Freeform's Form_Submission__c and, since
 * IMPL_PLAN_SURVEY_MAPPING_STEPS (owner 2026-12-04), a Survey's
 * Form_Response__c. Each has its own trigger; both call in here.
 *
 * Capacity is measured at the moment of queueing, never assumed: other
 * automation in the same transaction may already have used it, even for a
 * single guest submission. Going over is an error Apex cannot catch, and it
 * would take the respondent's submission down with it.
 */
public without sharing class FinalMappingTriggerHandler {
    @TestVisible
    private static final String NO_CAPACITY_ON_INSERT =
        'The mapping couldn’t be started: no background-job capacity was left ' +
        'when this submission was saved. Retry it.';

    public static Integer capacity() {
        return Limits.getLimitQueueableJobs() - Limits.getQueueableJobs();
    }

    public static void beforeInsert(List<SObject> rows) {
        Set<Id> versionIds = new Set<Id>();
        for (SObject s : rows) {
            Id versionId = (Id) s.get('Form_Version__c');
            if (versionId != null) {
                versionIds.add(versionId);
            }
        }
        Set<Id> mapped = new Set<Id>();
        if (!versionIds.isEmpty()) {
            // System mode: a guest cannot read Form_Version__c.
            for (Form_Version__c v : [
                SELECT Id, Spec_JSON__c, Spec_JSON_2__c, Spec_JSON_3__c
                FROM Form_Version__c
                WHERE Id IN :versionIds
                WITH SYSTEM_MODE
            ]) {
                if (hasMapping(FinalSpecStore.read(v))) {
                    mapped.add(v.Id);
                }
            }
        }
        for (SObject s : rows) {
            s.put(
                'Mapping_Status__c',
                mapped.contains((Id) s.get('Form_Version__c'))
                    ? FinalMappingRules.STATUS_QUEUED
                    : FinalMappingRules.STATUS_NOT_NEEDED
            );
        }
    }

    /** New submissions are never refused: refusing would roll back the answers (D46). */
    public static void afterInsert(List<SObject> rows) {
        List<Id> toQueue = new List<Id>();
        for (SObject s : rows) {
            if (s.get('Mapping_Status__c') == FinalMappingRules.STATUS_QUEUED) {
                toQueue.add(s.Id);
            }
        }
        if (toQueue.isEmpty()) {
            return;
        }
        Integer room = capacity();
        List<SObject> updates = new List<SObject>();
        for (Integer i = 0; i < toQueue.size(); i++) {
            if (i >= room) {
                updates.add(failedRow(toQueue[i], NO_CAPACITY_ON_INSERT));
                continue;
            }
            try {
                updates.add(enqueue(toQueue[i]));
            } catch (Exception e) {
                updates.add(
                    failedRow(
                        toQueue[i],
                        'The mapping couldn’t be started: ' + e.getMessage()
                    )
                );
            }
        }
        Database.update(updates, true, AccessLevel.SYSTEM_MODE);
    }

    /** A bulk retry is refused whole when it won't fit, with the real number. */
    public static void afterUpdate(
        List<SObject> rows,
        Map<Id, SObject> oldById
    ) {
        List<SObject> retries = new List<SObject>();
        for (SObject s : rows) {
            if (
                s.get('Mapping_Status__c') ==
                FinalMappingRules.STATUS_READY_FOR_RETRY &&
                oldById.get(s.Id).get('Mapping_Status__c') !=
                FinalMappingRules.STATUS_READY_FOR_RETRY
            ) {
                retries.add(s);
            }
        }
        if (retries.isEmpty()) {
            return;
        }
        Integer room = capacity();
        if (retries.size() > room) {
            String message = noRoomForRetry(room);
            for (SObject s : retries) {
                s.addError(message);
            }
            return;
        }
        List<SObject> updates = new List<SObject>();
        for (SObject s : retries) {
            try {
                updates.add(enqueue(s.Id));
            } catch (Exception e) {
                s.addError('The retry couldn’t be started: ' + e.getMessage());
            }
        }
        if (!updates.isEmpty()) {
            Database.update(updates, true, AccessLevel.SYSTEM_MODE);
        }
    }

    private static SObject enqueue(Id recordId) {
        Id jobId = System.enqueueJob(new FinalMappingJob(recordId));
        SObject row = recordId.getSObjectType().newSObject(recordId);
        row.put('Mapping_Job_Id__c', String.valueOf(jobId));
        return row;
    }

    @TestVisible
    private static String noRoomForRetry(Integer room) {
        if (room <= 0) {
            return 'No background jobs can be started in this save — other automation has ' +
                'already used them. Retry in a separate save.';
        }
        if (room == 1) {
            return 'Only 1 more background job can be started in this save — retry 1 submission at a time.';
        }
        return 'Only ' +
            room +
            ' more background jobs can be started in this save — retry ' +
            room +
            ' or fewer submissions at a time.';
    }

    private static SObject failedRow(Id submissionId, String message) {
        SObject row = submissionId.getSObjectType().newSObject(submissionId);
        row.put('Mapping_Status__c', FinalMappingRules.STATUS_FAILED);
        row.put('Mapping_Message__c', message);
        return row;
    }

    private static Boolean hasMapping(String specJson) {
        if (String.isBlank(specJson) || !specJson.contains('"mapping"')) {
            return false;
        }
        try {
            return !FinalMappingRules.actionsOf(
                    (Map<String, Object>) JSON.deserializeUntyped(specJson)
                )
                .isEmpty();
        } catch (Exception e) {
            return false;
        }
    }
}
