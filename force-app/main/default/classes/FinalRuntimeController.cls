/** Read-only endpoints for signed-in viewers. Access to the viewer does
 * not require granting Studio publication or the public guest controller. */
public with sharing class FinalRuntimeController {
    @AuraEnabled
    public static Map<String, Object> getSpecEnvelope(Id formId, Id versionId) {
        return FinalSpecController.getSpecEnvelope(formId, versionId);
    }

    @AuraEnabled(cacheable=true)
    public static Map<String, String> runtimeLabels(String lang) {
        return FinalGuestController.runtimeLabels(lang);
    }
}
