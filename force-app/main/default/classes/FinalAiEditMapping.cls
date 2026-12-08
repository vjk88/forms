/** Edits mapping steps in the saved draft. */
global with sharing class FinalAiEditMapping {
    global class Request {
        @InvocableVariable(label='Form ID' required=true)
        global Id formId;
        @InvocableVariable(label='Draft stamp' required=true)
        global String stamp;
        @InvocableVariable(label='Changes JSON' required=true)
        global String changesJson;

        global Request() {
        }
    }

    global class Response {
        @InvocableVariable(label='OK')
        global Boolean ok;
        @InvocableVariable(label='Message')
        global String message;
        @InvocableVariable(label='Failed change number')
        global Integer failedChange;
        @InvocableVariable(label='Draft stamp')
        global String stamp;
        @InvocableVariable(label='Changes applied JSON')
        global String summariesJson;
        @InvocableVariable(label='Warnings JSON')
        global String warningsJson;
        @InvocableVariable(label='Studio link')
        global String studioUrl;

        global Response() {
        }
    }

    @InvocableMethod(
        label='Edit form mapping steps'
        description='Use Describe form and the Change guide before changing ordered mapping steps for Surveys and Freeforms. Supports create and find-or-create. Leave existing images and logos exactly as they are, including images in text. Direct image changes to Studio.'
        category='Salesforce Forms'
    )
    global static List<Response> invoke(List<Request> requests) {
        List<Response> results = new List<Response>();
        if (requests == null) {
            return results;
        }
        for (Request request : requests) {
            FinalAiChangeEngine.EditResult edit = FinalAiChangeEngine.apply(
                request?.formId,
                request?.stamp,
                FinalAiChangeCatalog.MAPPING,
                request?.changesJson
            );
            Response result = new Response();
            result.ok = edit.ok;
            result.message = edit.message;
            result.failedChange = edit.failedChange;
            result.stamp = edit.stamp;
            result.summariesJson = JSON.serialize(edit.changes);
            result.warningsJson = JSON.serialize(edit.warnings);
            result.studioUrl = edit.studioUrl;
            results.add(result);
        }
        return results;
    }
}
