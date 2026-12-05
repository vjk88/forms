/**
 * Mapping runs for survey responses (IMPL_PLAN_SURVEY_MAPPING_STEPS, owner
 * 2026-12-04): the same three calls as FinalFormSubmissionTrigger. Before
 * insert decides the status; after insert queues new runs; after update
 * queues a run only on a change TO Ready for Retry.
 */
trigger FinalFormResponseTrigger on Form_Response__c(
    before insert,
    after insert,
    after update
) {
    if (Trigger.isBefore && Trigger.isInsert) {
        FinalMappingTriggerHandler.beforeInsert(Trigger.new);
    } else if (Trigger.isAfter && Trigger.isInsert) {
        FinalMappingTriggerHandler.afterInsert(Trigger.new);
    } else if (Trigger.isAfter && Trigger.isUpdate) {
        FinalMappingTriggerHandler.afterUpdate(Trigger.new, Trigger.oldMap);
    }
}
