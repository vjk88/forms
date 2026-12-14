/**
 * #78 calculated answers: the Studio's Check syntax (CALCULATED_ANSWERS_SPEC
 * §11). Reads the draft as the Studio holds it and writes nothing. Guarded
 * like saving a form (§12): a signed-in user who may edit this form.
 */
public with sharing class FinalFormulaController {
    @AuraEnabled
    public static FinalFormulaSpec.Problem checkFormula(
        Id formId,
        String specJson,
        String elementId
    ) {
        requireEditor(formId);
        Map<String, Object> spec;
        try {
            spec = (Map<String, Object>) JSON.deserializeUntyped(specJson);
        } catch (Exception e) {
            throw FinalMappingRules.refusal('The form couldn’t be read.');
        }
        return FinalFormulaSpec.checkOne(spec, elementId);
    }

    private static void requireEditor(Id formId) {
        if (Auth.CommunitiesUtil.isGuestUser()) {
            throw FinalMappingRules.refusal('Sign in to check formulas.');
        }
        Boolean canEdit =
            formId != null &&
            Schema.SObjectType.Form_Version__c.isCreateable() &&
            Schema.SObjectType.Form_Version__c.isUpdateable();
        if (canEdit) {
            List<UserRecordAccess> access = [
                SELECT RecordId, HasEditAccess
                FROM UserRecordAccess
                WHERE UserId = :UserInfo.getUserId() AND RecordId = :formId
            ];
            canEdit = !access.isEmpty() && access[0].HasEditAccess;
        }
        if (!canEdit) {
            throw FinalMappingRules.refusal(
                'You don’t have permission to edit this form.'
            );
        }
    }
}
