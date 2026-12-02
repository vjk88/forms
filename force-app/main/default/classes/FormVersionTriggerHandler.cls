/**
 * Keeps a form's versions in one of three states (review 2026-12-01, 7-1):
 *   Draft     — the working copy (inactive, numbered above the live one)
 *   Published — the ONE live version (Is_Active__c = true)
 *   Archived  — an earlier published version (inactive, kept as history)
 *
 * Status__c and Is_Active__c always agree: whichever one a writer sets, the
 * before-trigger fills in the other. When a version becomes Published, the
 * after-trigger archives every other Published version of that form, so
 * "one live version" holds whatever code publishes. Two publishes at the
 * same instant are kept apart by FinalSpecController.publishSpec locking the
 * Form__c row; a trigger alone cannot see the other transaction's row.
 */
public with sharing class FormVersionTriggerHandler {
    public static final String DRAFT = 'Draft';
    public static final String PUBLISHED = 'Published';
    public static final String ARCHIVED = 'Archived';

    private static Boolean isRunning = false;

    /** Fills the state a writer left out. New inactive rows at or below the
     *  live version's number are history (Archived); above it, a Draft. */
    public static void handleBeforeInsert(List<Form_Version__c> newVersions) {
        Set<Id> formIdsToPlace = new Set<Id>();
        for (Form_Version__c v : newVersions) {
            if (v.Status__c != null) {
                v.Is_Active__c = v.Status__c == PUBLISHED;
            } else if (v.Is_Active__c == true) {
                v.Status__c = PUBLISHED;
            } else if (v.Form__c != null) {
                formIdsToPlace.add(v.Form__c);
            }
        }
        if (formIdsToPlace.isEmpty()) {
            for (Form_Version__c v : newVersions) {
                if (v.Status__c == null) {
                    v.Status__c = DRAFT;
                }
            }
            return;
        }
        Map<Id, Decimal> liveNumberByForm = new Map<Id, Decimal>();
        for (AggregateResult row : [
            SELECT Form__c formId, MAX(Version_Number__c) liveNumber
            FROM Form_Version__c
            WHERE Form__c IN :formIdsToPlace AND Is_Active__c = TRUE
            WITH SYSTEM_MODE
            GROUP BY Form__c
        ]) {
            liveNumberByForm.put(
                (Id) row.get('formId'),
                (Decimal) row.get('liveNumber')
            );
        }
        // a live row inserted in this same batch counts too
        for (Form_Version__c v : newVersions) {
            if (v.Is_Active__c == true && v.Form__c != null) {
                Decimal seen = liveNumberByForm.get(v.Form__c);
                if (
                    v.Version_Number__c != null &&
                    (seen == null ||
                    v.Version_Number__c > seen)
                ) {
                    liveNumberByForm.put(v.Form__c, v.Version_Number__c);
                }
            }
        }
        for (Form_Version__c v : newVersions) {
            if (v.Status__c != null) {
                continue;
            }
            Decimal live = liveNumberByForm.get(v.Form__c);
            Boolean isHistory =
                live != null &&
                v.Version_Number__c != null &&
                v.Version_Number__c <= live;
            v.Status__c = isHistory ? ARCHIVED : DRAFT;
        }
    }

    /** A changed Status__c wins; otherwise a changed Is_Active__c decides. */
    public static void handleBeforeUpdate(
        List<Form_Version__c> newVersions,
        Map<Id, Form_Version__c> oldMap
    ) {
        for (Form_Version__c v : newVersions) {
            Form_Version__c old = oldMap.get(v.Id);
            Boolean statusChanged = v.Status__c != old.Status__c;
            Boolean activeChanged = v.Is_Active__c != old.Is_Active__c;
            if (statusChanged && v.Status__c != null) {
                v.Is_Active__c = v.Status__c == PUBLISHED;
            } else if (activeChanged || v.Status__c == null) {
                if (v.Is_Active__c == true) {
                    v.Status__c = PUBLISHED;
                } else if (
                    old.Is_Active__c == true ||
                    old.Status__c == ARCHIVED
                ) {
                    v.Status__c = ARCHIVED;
                } else if (v.Status__c == null && old.Status__c != null) {
                    v.Status__c = old.Status__c;
                }
            }
        }
    }

    /** Archives the previous live version when another one goes live. */
    public static void handleAfterInsertUpdate(
        List<Form_Version__c> newVersions,
        Map<Id, Form_Version__c> oldMap
    ) {
        if (isRunning || newVersions == null || newVersions.isEmpty()) {
            return;
        }

        Set<Id> formIdsBeingActivated = new Set<Id>();
        Set<Id> currentRecordIds = new Set<Id>();

        for (Form_Version__c version : newVersions) {
            currentRecordIds.add(version.Id);

            Boolean isNowActive = version.Is_Active__c;
            Boolean wasActive = oldMap != null && oldMap.containsKey(version.Id)
                ? oldMap.get(version.Id).Is_Active__c
                : false;

            if (isNowActive && !wasActive) {
                formIdsBeingActivated.add(version.Form__c);
            }
        }

        if (formIdsBeingActivated.isEmpty()) {
            return;
        }

        List<Form_Version__c> existingActiveVersions = [
            SELECT Id, Form__c, Is_Active__c, Status__c
            FROM Form_Version__c
            WHERE
                Form__c IN :formIdsBeingActivated
                AND Is_Active__c = TRUE
                AND Id NOT IN :currentRecordIds
            WITH SYSTEM_MODE
        ];

        if (!existingActiveVersions.isEmpty()) {
            for (Form_Version__c existingVersion : existingActiveVersions) {
                existingVersion.Is_Active__c = false;
                existingVersion.Status__c = ARCHIVED;
            }

            isRunning = true;
            try {
                update as system existingActiveVersions;
            } catch (Exception e) {
                for (Form_Version__c v : newVersions) {
                    v.addError(
                        'Could not archive the previous published version: ' +
                        e.getMessage()
                    );
                }
            } finally {
                isRunning = false;
            }
        }
    }
}
