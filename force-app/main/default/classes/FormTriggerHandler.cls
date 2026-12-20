/** Maintains the form's public name across all creation and editing paths. */
public with sharing class FormTriggerHandler {
    /** Re-evaluate generated names only while a form has never been published. */
    public static void beforeSave(List<Form__c> forms, Map<Id, Form__c> prior) {
        List<Form__c> candidates = new List<Form__c>();
        for (Form__c form : forms) {
            Form__c old = prior?.get(form.Id);
            Boolean explicitName =
                String.isNotBlank(form.Link_Name__c) &&
                (old == null ||
                form.Link_Name__c != old.Link_Name__c);
            form.Link_Name_Manual__c =
                explicitName ||
                (old?.Link_Name_Manual__c == true &&
                String.isNotBlank(form.Link_Name__c));
            if (old != null) {
                // An archived holder deliberately releases its name in a takeover.
                // Leave it vacant through subsequent edits until the form is restored.
                if (
                    form.Status__c == 'Archived' &&
                    (String.isNotBlank(old.Link_Name__c) ||
                    old.Status__c == 'Archived') &&
                    String.isBlank(form.Link_Name__c)
                ) {
                    continue;
                }
                if (
                    !form.Link_Name_Manual__c &&
                    old.Published_Date__c == null &&
                    form.Published_Date__c == null &&
                    old.Name != form.Name &&
                    old.Link_Name__c == form.Link_Name__c &&
                    FinalLinkName.isAuto(old.Link_Name__c, old.Name) &&
                    FinalLinkName.slugify(old.Name) !=
                    FinalLinkName.slugify(form.Name)
                ) {
                    form.Link_Name__c = null;
                }
            }
            candidates.add(form);
        }
        FinalLinkName.assign(candidates);
    }
}
