/** Starts a new draft using Studio's creation paths. */
global with sharing class FinalAiCreateForm {
    global class Request {
        @InvocableVariable(label='Kind' required=true)
        global String kind;
        @InvocableVariable(label='Name')
        global String name;
        @InvocableVariable(label='Target object API name')
        global String objectApiName;
        @InvocableVariable(label='Layout')
        global String layout;
        @InvocableVariable(label='Theme')
        global String theme;
        @InvocableVariable(label='Starter template')
        global String templateKey;
        @InvocableVariable(label='Description for builders')
        global String description;

        global Request() {
        }
    }

    global class Response {
        @InvocableVariable(label='OK')
        global Boolean ok;
        @InvocableVariable(label='Message')
        global String message;
        @InvocableVariable(label='Form ID')
        global Id formId;
        @InvocableVariable(label='Draft stamp')
        global String stamp;
        @InvocableVariable(label='Outline JSON')
        global String outlineJson;
        @InvocableVariable(label='Studio link')
        global String studioUrl;

        global Response() {
        }
    }

    @InvocableMethod(
        label='Create form'
        description='Create a draft for manual review and Publish in Studio. If the reply is lost, use Find forms with the name and kind and Describe form before retrying.'
        category='Salesforce Forms'
    )
    global static List<Response> invoke(List<Request> requests) {
        List<Response> results = new List<Response>();
        if (requests != null) {
            for (Request request : requests) {
                results.add(create(request));
            }
        }
        return results;
    }

    private static Response create(Request request) {
        String kind = request?.kind?.trim()?.toLowerCase();
        if (!FinalFormTypes.isKnown(kind)) {
            return refuse('Choose form, survey or freeform.');
        }
        String objectApiName = request.objectApiName?.trim();
        String validation = validate(request, kind, objectApiName);
        if (validation != null) {
            return refuse(validation);
        }

        String layout = request.layout?.trim();
        String paneFlow;
        if (layout == 'splitHero:oneAtATime') {
            layout = 'splitHero';
            paneFlow = 'oneAtATime';
        }
        String theme = request.theme?.trim();
        String templateKey = String.isBlank(request.templateKey)
            ? 'blank'
            : request.templateKey.trim();
        Savepoint savepoint = Database.setSavepoint();
        try {
            Map<String, Object> created;
            switch on kind {
                when 'form' {
                    created = FinalFormCreateController.createFormWithDescription(
                        request.name,
                        objectApiName,
                        layout,
                        theme,
                        paneFlow,
                        request.description
                    );
                }
                when 'survey' {
                    created = FinalFormCreateController.createSurveyFromTemplateWithDescription(
                        templateKey,
                        request.name,
                        theme,
                        objectApiName,
                        layout,
                        paneFlow,
                        request.description
                    );
                }
                when else {
                    created = FinalFormCreateController.createFreeformFromTemplateWithDescription(
                        templateKey,
                        request.name,
                        theme,
                        layout,
                        paneFlow,
                        request.description
                    );
                }
            }
            Id formId = (Id) created.get('formId');
            FinalStudioController.WorkingCopy copy = FinalStudioController.readWorkingCopies(
                    new Set<Id>{ formId }
                )
                .get(formId);
            if (
                copy?.draft == null ||
                copy.draft.Id != (Id) created.get('versionId') ||
                copy.draft.Version_Number__c != 1 ||
                String.isBlank(copy.specJson)
            ) {
                Database.rollback(savepoint);
                return refuse(
                    'The initial draft could not be read. The form was not created.'
                );
            }

            Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
                copy.specJson
            );
            Response result = new Response();
            result.ok = true;
            result.formId = formId;
            result.stamp = FinalStudioController.stampOf(copy.specJson);
            result.outlineJson = JSON.serialize(
                FinalAiDescribeForm.outline(spec)
            );
            result.studioUrl = FinalStudioController.studioUrl(formId);
            return result;
        } catch (AuraHandledException e) {
            Database.rollback(savepoint);
            return refuse(e.getMessage());
        } catch (Exception e) {
            Database.rollback(savepoint);
            return refuse(
                'The form could not be created. Check your Salesforce permissions and try again.'
            );
        } finally {
            Database.releaseSavepoint(savepoint);
        }
    }

    private static String validate(
        Request request,
        String kind,
        String objectApiName
    ) {
        if (
            kind == FinalFormTypes.FORM &&
            (String.isBlank(request.name) || String.isBlank(objectApiName))
        ) {
            return 'A Form needs a name and a target object API name.';
        }
        if (
            kind == FinalFormTypes.FORM &&
            String.isNotBlank(request.templateKey)
        ) {
            return 'A Form uses a starter based on its Salesforce object. Leave the template blank.';
        }
        if (
            kind == FinalFormTypes.FREEFORM && String.isNotBlank(objectApiName)
        ) {
            return 'A Freeform has no target object. Leave the object blank.';
        }
        String layout = request.layout?.trim();
        if (
            String.isNotBlank(layout) &&
            layout != 'splitHero:oneAtATime' &&
            !FinalAiThemeCatalog.layouts().containsKey(layout)
        ) {
            return 'This layout is unavailable. Use a Studio layout key from the change guide.';
        }
        if (
            String.isNotBlank(request.theme) &&
            !FinalAiThemeCatalog.galleryThemes()
                .containsKey(request.theme.trim())
        ) {
            return 'This theme is unavailable. Use a Studio gallery theme key from the change guide.';
        }
        if (
            request.description != null &&
            request.description.length() >
            Form__c.Description__c.getDescribe().getLength()
        ) {
            return 'The builder description must be 1,000 characters or fewer.';
        }
        return null;
    }

    private static Response refuse(String message) {
        Response result = new Response();
        result.ok = false;
        result.message = message;
        return result;
    }
}
