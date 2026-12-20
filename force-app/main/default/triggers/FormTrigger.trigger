trigger FormTrigger on Form__c(before insert, before update) {
    FormTriggerHandler.beforeSave(Trigger.new, Trigger.oldMap);
}
