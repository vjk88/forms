/** Lists what the installed Forms actions can change. */
global with sharing class FinalAiChangeGuide {
    global class Request {
        @InvocableVariable(label='Kind')
        global String kind;
        @InvocableVariable(label='Layer')
        global String layer;

        global Request() {
        }
    }

    global class Response {
        @InvocableVariable(label='OK')
        global Boolean ok;
        @InvocableVariable(label='Message')
        global String message;
        @InvocableVariable(label='Change guide JSON')
        global String guideJson;

        global Response() {
        }
    }

    @InvocableMethod(
        label='Change guide'
        description='List installed editing operations, accepted fields, examples and current Studio choices before constructing an edit.'
        category='Salesforce Forms'
    )
    global static List<Response> invoke(List<Request> requests) {
        List<Response> results = new List<Response>();
        if (requests == null) {
            return results;
        }
        for (Request request : requests) {
            Response result = new Response();
            results.add(result);
            String kind = request?.kind?.trim()?.toLowerCase();
            String layer = request?.layer?.trim()?.toLowerCase();
            if (String.isNotBlank(kind) && !FinalFormTypes.isKnown(kind)) {
                result.ok = false;
                result.message = 'Choose form, survey or freeform.';
            } else if (
                String.isNotBlank(layer) &&
                !FinalAiChangeCatalog.supportsLayer(layer)
            ) {
                result.ok = false;
                result.message = 'This editing layer is unavailable in the installed version. Read the guide without a layer to see what is available.';
            } else {
                result.ok = true;
                result.guideJson = JSON.serialize(
                    FinalAiChangeCatalog.guide(kind, layer)
                );
            }
        }
        return results;
    }
}
