trigger FormVersionTrigger on Form_Version__c(
    before insert,
    before update,
    after insert,
    after update
) {
    if (Trigger.isBefore && Trigger.isInsert) {
        FormVersionTriggerHandler.handleBeforeInsert(Trigger.new);
    } else if (Trigger.isBefore && Trigger.isUpdate) {
        FormVersionTriggerHandler.handleBeforeUpdate(
            Trigger.new,
            Trigger.oldMap
        );
    } else {
        FormVersionTriggerHandler.handleAfterInsertUpdate(
            Trigger.new,
            Trigger.oldMap
        );
    }
}
