/** Edits additional languages and their text in the saved draft. */
global with sharing class FinalAiEditTranslations {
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
        label='Change translations'
        description='Use Describe form translations and the Change guide before editing. Edit the default language through its source text. Leave existing images and logos exactly as they are, including images in text. Direct image changes to Studio.'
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
                FinalAiChangeCatalog.TRANSLATIONS,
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
