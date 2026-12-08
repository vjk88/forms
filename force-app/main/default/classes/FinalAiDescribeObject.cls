/** Describes object and field metadata available to a Forms author. */
global with sharing class FinalAiDescribeObject {
    private static final Integer OBJECT_MATCH_LIMIT = 25;

    /** Supply an API name or text to find an object. */
    global class Request {
        @InvocableVariable(label='Object API name')
        global String objectApiName;

        @InvocableVariable(label='Object search text')
        global String searchText;

        global Request() {
        }
    }

    /** Returns either field metadata, search matches, or a refusal. */
    global class Response {
        @InvocableVariable(label='OK')
        global Boolean ok;

        @InvocableVariable(label='Object API name')
        global String objectApiName;

        @InvocableVariable(label='Fields JSON')
        global String fieldsJson;

        @InvocableVariable(label='Object matches JSON')
        global String matchesJson;

        @InvocableVariable(label='Message')
        global String message;

        global Response() {
        }
    }

    /**
     * Lists accessible fields or searches for readable objects.
     * @param requests Object descriptions or searches in invocation order.
     * @return One result for each request, in the same order.
     */
    @InvocableMethod(
        label='Describe object fields'
        description='Use a Salesforce object API name to list the fields available to the signed-in author. Use search text if the API name is unknown.'
        category='Salesforce Forms'
    )
    global static List<Response> invoke(List<Request> requests) {
        List<Response> results = new List<Response>();
        if (requests == null || requests.isEmpty()) {
            return results;
        }

        Map<String, Schema.SObjectType> types = Schema.getGlobalDescribe();
        for (Request request : requests) {
            results.add(describe(request, types));
        }
        return results;
    }

    private static Response describe(
        Request request,
        Map<String, Schema.SObjectType> types
    ) {
        Response result = new Response();
        result.ok = false;
        if (
            request == null ||
            (String.isBlank(request.objectApiName) &&
            String.isBlank(request.searchText))
        ) {
            result.message = 'Enter an object API name or text to find an object.';
            return result;
        }

        if (String.isBlank(request.objectApiName)) {
            result.ok = true;
            result.matchesJson = JSON.serialize(
                findObjects(request.searchText, types)
            );
            return result;
        }

        Schema.SObjectType type = types.get(
            request.objectApiName.trim().toLowerCase()
        );
        Schema.DescribeSObjectResult objectInfo = type?.getDescribe();
        if (objectInfo == null || !objectInfo.isAccessible()) {
            result.message = 'This object is unavailable. Check its API name and your Salesforce permissions.';
            return result;
        }

        result.ok = true;
        result.objectApiName = objectInfo.getName();
        result.fieldsJson = JSON.serialize(listFields(objectInfo));
        return result;
    }

    private static List<Map<String, Object>> findObjects(
        String searchText,
        Map<String, Schema.SObjectType> types
    ) {
        String search = searchText.trim().toLowerCase();
        List<String> names = new List<String>(types.keySet());
        names.sort();
        Map<String, Object> apiMatch;
        List<Map<String, Object>> exactMatches = new List<Map<String, Object>>();
        List<Map<String, Object>> partialMatches = new List<Map<String, Object>>();
        for (String name : names) {
            Schema.DescribeSObjectResult info = types.get(name)
                .getDescribe(SObjectDescribeOptions.DEFERRED);
            if (!info.isAccessible()) {
                continue;
            }
            String apiName = info.getName().toLowerCase();
            String label = info.getLabel().toLowerCase();
            Map<String, Object> match = new Map<String, Object>{
                'apiName' => info.getName(),
                'label' => info.getLabel()
            };
            if (apiName == search) {
                apiMatch = match;
            } else if (label == search) {
                exactMatches.add(match);
            } else if (
                partialMatches.size() < OBJECT_MATCH_LIMIT &&
                (apiName.contains(search) || label.contains(search))
            ) {
                partialMatches.add(match);
            }
        }
        List<Map<String, Object>> matches = new List<Map<String, Object>>();
        if (apiMatch != null) {
            matches.add(apiMatch);
        }
        exactMatches.addAll(partialMatches);
        for (Map<String, Object> match : exactMatches) {
            if (matches.size() == OBJECT_MATCH_LIMIT) {
                break;
            }
            matches.add(match);
        }
        return matches;
    }

    private static List<Map<String, Object>> listFields(
        Schema.DescribeSObjectResult objectInfo
    ) {
        String objectName = objectInfo.getName();
        Map<String, String> studioInputTypes = new Map<String, String>();
        if (objectInfo.isCreateable()) {
            for (
                Map<String, Object> field : FinalStudioController.describeFields(
                    objectName
                )
            ) {
                studioInputTypes.put(
                    (String) field.get('apiName'),
                    (String) field.get('inputType')
                );
            }
        }

        Map<String, Schema.SObjectField> fieldMap = FinalSpecDescribeValidator.fieldMap(
            objectName
        );
        List<String> fieldNames = new List<String>(fieldMap.keySet());
        fieldNames.sort();
        List<Map<String, Object>> fields = new List<Map<String, Object>>();
        for (String fieldName : fieldNames) {
            Schema.DescribeFieldResult field = fieldMap.get(fieldName)
                .getDescribe();
            if (!field.isAccessible()) {
                continue;
            }
            fields.add(
                fieldInfo(
                    field,
                    studioInputTypes.get(field.getName()),
                    objectInfo
                )
            );
        }
        return fields;
    }

    private static Map<String, Object> fieldInfo(
        Schema.DescribeFieldResult field,
        String studioInputType,
        Schema.DescribeSObjectResult objectInfo
    ) {
        Schema.DisplayType displayType = field.getType();
        Map<String, Object> info = new Map<String, Object>{
            'apiName' => field.getName(),
            'label' => field.getLabel(),
            'type' => String.valueOf(displayType).toLowerCase(),
            'inputType' => studioInputType,
            'required' => !field.isNillable() &&
            !field.isDefaultedOnCreate() &&
            displayType != Schema.DisplayType.BOOLEAN,
            'createable' => objectInfo.isCreateable() && field.isCreateable(),
            'updateable' => objectInfo.isUpdateable() && field.isUpdateable()
        };
        if (displayType == Schema.DisplayType.REFERENCE) {
            List<String> targets = new List<String>();
            for (Schema.SObjectType target : field.getReferenceTo()) {
                Schema.DescribeSObjectResult described = target.getDescribe();
                if (described.isAccessible()) {
                    targets.add(described.getName());
                }
            }
            targets.sort();
            info.put('referenceTargets', targets);
        } else if (
            displayType == Schema.DisplayType.PICKLIST ||
            displayType == Schema.DisplayType.MULTIPICKLIST
        ) {
            List<Map<String, String>> values = new List<Map<String, String>>();
            for (Schema.PicklistEntry choice : field.getPicklistValues()) {
                if (choice.isActive()) {
                    values.add(
                        new Map<String, String>{
                            'label' => choice.getLabel(),
                            'value' => choice.getValue()
                        }
                    );
                }
            }
            info.put('picklistValues', values);
        }
        return info;
    }
}
