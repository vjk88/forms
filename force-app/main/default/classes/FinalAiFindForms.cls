/** Searches the Forms library visible to the signed-in author. */
global with sharing class FinalAiFindForms {
    global class Request {
        @InvocableVariable(label='Search form names')
        global String searchText;
        @InvocableVariable(label='Kind')
        global String kind;
        @InvocableVariable(label='Limit')
        global Integer resultLimit;

        global Request() {
        }
    }

    global class Response {
        @InvocableVariable(label='OK')
        global Boolean ok;
        @InvocableVariable(label='Message')
        global String message;
        @InvocableVariable(label='Matching forms JSON')
        global String formsJson;

        global Response() {
        }
    }

    private class Search {
        String name;
        String kind;
        Integer size;
        Response result;
        List<Form__c> matches = new List<Form__c>();
    }

    @InvocableMethod(
        label='Find forms'
        description='Search visible Forms, Surveys and Freeforms by name. Returns Form IDs and links to Studio.'
        category='Salesforce Forms'
    )
    global static List<Response> invoke(List<Request> requests) {
        List<Response> results = new List<Response>();
        if (requests == null) {
            return results;
        }

        List<Search> searches = new List<Search>();
        Set<String> clauses = new Set<String>();
        Map<String, Object> binds = new Map<String, Object>();
        for (Request request : requests) {
            Response result = new Response();
            results.add(result);
            String kind = request?.kind?.trim()?.toLowerCase();
            if (String.isNotBlank(kind) && !FinalFormTypes.isKnown(kind)) {
                result.ok = false;
                result.message = 'Choose form, survey or freeform.';
                continue;
            }
            if (request?.resultLimit != null && request.resultLimit < 1) {
                result.ok = false;
                result.message = 'The result limit must be at least 1.';
                continue;
            }
            Search search = new Search();
            search.name = request?.searchText?.trim();
            search.kind = String.isBlank(kind)
                ? null
                : FinalFormTypes.toPicklist(kind);
            search.size = request?.resultLimit == null
                ? 25
                : Math.min(request.resultLimit, 50);
            search.result = result;
            clauses.add(searchClause(search, searches.size(), binds));
            searches.add(search);
        }
        if (searches.isEmpty()) {
            return results;
        }

        try {
            Set<Id> matchedIds = collectMatches(searches, clauses, binds);
            Map<Id, FinalStudioController.WorkingCopy> copies = FinalStudioController.readVersionHeads(
                matchedIds
            );
            for (Search search : searches) {
                List<Map<String, Object>> rows = new List<Map<String, Object>>();
                for (Form__c form : search.matches) {
                    rows.add(
                        new Map<String, Object>{
                            'id' => form.Id,
                            'name' => form.Name,
                            'kind' => FinalFormTypes.fromPicklist(
                                form.Form_Type__c
                            ),
                            'status' => form.Status__c,
                            'hasDraft' => copies.get(form.Id)?.draft != null,
                            'lastChanged' => form.LastModifiedDate,
                            'studioUrl' => FinalStudioController.studioUrl(
                                form.Id
                            )
                        }
                    );
                }
                search.result.formsJson = JSON.serialize(rows);
                search.result.ok = true;
            }
        } catch (QueryException e) {
            for (Search search : searches) {
                search.result.ok = false;
                search.result.message = 'Forms could not be listed. Check your Salesforce permissions.';
            }
        }
        return results;
    }

    private static String searchClause(
        Search search,
        Integer index,
        Map<String, Object> binds
    ) {
        List<String> filters = new List<String>();
        if (String.isNotBlank(search.name)) {
            String nameKey = 'name' + index;
            String literal = search.name.replace('\\', '\\\\')
                .replace('%', '\\%')
                .replace('_', '\\_');
            filters.add('Name LIKE :' + nameKey);
            binds.put(nameKey, '%' + literal + '%');
        }
        if (search.kind != null) {
            String kindKey = 'kind' + index;
            filters.add('Form_Type__c = :' + kindKey);
            binds.put(kindKey, search.kind);
        }
        return filters.isEmpty()
            ? ''
            : '(' + String.join(filters, ' AND ') + ')';
    }

    private static Set<Id> collectMatches(
        List<Search> searches,
        Set<String> clauses,
        Map<String, Object> binds
    ) {
        String query = 'SELECT Id, Name, Form_Type__c, Status__c, LastModifiedDate FROM Form__c';
        if (!clauses.contains('')) {
            query += ' WHERE ' + String.join(new List<String>(clauses), ' OR ');
        }
        query += ' ORDER BY LastModifiedDate DESC, Id';
        if (searches.size() == 1) {
            query += ' LIMIT :rowLimit';
            binds.put('rowLimit', searches[0].size);
        }

        Set<Id> matchedIds = new Set<Id>();
        List<Search> remaining = searches.clone();
        Database.QueryLocatorIterator rows = Database.getQueryLocatorWithBinds(
                query,
                binds,
                AccessLevel.USER_MODE
            )
            .iterator();
        while (!remaining.isEmpty() && rows.hasNext()) {
            Form__c form = (Form__c) rows.next();
            for (Integer i = remaining.size() - 1; i >= 0; i--) {
                Search search = remaining[i];
                if (
                    (search.kind == null || search.kind == form.Form_Type__c) &&
                    (String.isBlank(search.name) ||
                    form.Name.containsIgnoreCase(search.name))
                ) {
                    search.matches.add(form);
                    matchedIds.add(form.Id);
                    if (search.matches.size() == search.size) {
                        remaining.remove(i);
                    }
                }
            }
        }
        return matchedIds;
    }
}
