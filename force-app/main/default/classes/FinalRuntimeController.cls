/** Read-only endpoints for signed-in viewers. Access to the viewer does
 * not require granting Studio publication or the public guest controller. */
public with sharing class FinalRuntimeController {
    @AuraEnabled
    public static Map<String, Object> getSpecEnvelope(Id formId, Id versionId) {
        if (versionId == null) {
            Map<String, Object> served = FinalSpecController.getSpecEnvelope(
                formId,
                null
            );
            FinalFormActivity.recordActivity((Id) served.get('versionId'));
            return served;
        }

        // Studio can open a draft or an archived version for authoring and
        // history. A version pinned in the respondent viewer must be live.
        List<Form_Version__c> versions;
        try {
            versions = [
                SELECT Id, Form__c, Spec_JSON__c, Spec_JSON_2__c, Spec_JSON_3__c
                FROM Form_Version__c
                WHERE
                    Id = :versionId
                    AND Status__c = :FormVersionTriggerHandler.PUBLISHED
                WITH USER_MODE
                LIMIT 1
            ];
        } catch (QueryException e) {
            throw FinalMappingRules.refusal('The form could not be loaded.');
        }

        Form_Version__c version = versions.isEmpty() ? null : versions[0];
        String spec = FinalSpecStore.read(version);
        if (String.isBlank(spec)) {
            throw FinalMappingRules.refusal(
                'No published specification found for this form.'
            );
        }
        FinalFormActivity.recordActivity(version.Id);
        return new Map<String, Object>{
            'versionId' => version.Id,
            'formId' => version.Form__c,
            'spec' => FinalFormulaSpec.forBrowser(spec),
            'timeZone' => UserInfo.getTimeZone().getID()
        };
    }

    @AuraEnabled(cacheable=true)
    public static Map<String, String> runtimeLabels(String lang) {
        return FinalGuestController.runtimeLabels(lang);
    }
}
