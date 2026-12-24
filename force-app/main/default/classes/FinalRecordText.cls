/**
 * Fields from the record in the link, shown inside text (DEFERRED 80).
 *
 * Form text may hold `{!$link.FirstName}` or `{!$link.Account.Name|there}`:
 * a field, or one hop, of the record a personal link carries, a survey is
 * about, or a Form is editing. The browser puts the words in
 * (c/finalAnswerWords); this class decides who may have which value.
 *
 *  - Signed in: read with that person's own access (USER_MODE: field security
 *    and sharing), ticked or not. What they can't read isn't sent.
 *  - Not signed in: only fields the author ticked "Show to people who aren't
 *    signed in" (`settings.linkRecord.guestFields`), read by the server once
 *    the link's signature has been checked. A guest never learns a field's
 *    name: their form and their values both say `f1`, `f2`, ...
 *
 * `without sharing`: the verified link authorizes the guest read, exactly as
 * in FinalGuestContextService. Never @AuraEnabled: callers check the link, or
 * that the person can see the record, first.
 */
public without sharing class FinalRecordText {
    private static final String OPENING = '{!$link.';

    /** What these fields read as in the browser (c/finalAnswerWords). A type
     *  that isn't here (an id, a lookup, a location) is never sent. */
    private static final Map<Schema.DisplayType, String> KINDS = new Map<Schema.DisplayType, String>{
        Schema.DisplayType.STRING => 'text',
        Schema.DisplayType.TEXTAREA => 'text',
        Schema.DisplayType.EMAIL => 'text',
        Schema.DisplayType.PHONE => 'text',
        Schema.DisplayType.URL => 'text',
        Schema.DisplayType.COMBOBOX => 'text',
        Schema.DisplayType.PICKLIST => 'text',
        Schema.DisplayType.MULTIPICKLIST => 'text',
        Schema.DisplayType.BOOLEAN => 'checkbox',
        Schema.DisplayType.INTEGER => 'number',
        Schema.DisplayType.LONG => 'number',
        Schema.DisplayType.DOUBLE => 'number',
        Schema.DisplayType.CURRENCY => 'currency',
        Schema.DisplayType.PERCENT => 'percent',
        Schema.DisplayType.DATE => 'date',
        Schema.DisplayType.DATETIME => 'datetime',
        Schema.DisplayType.TIME => 'time'
    };

    /** One `{!$link.Field` in a stored form: the field, and where it sits. */
    private class Found {
        Integer fromIndex;
        Integer toIndex;
        String field;
    }

    // ----- what the form's text shows -----

    /** Every field the form's text shows, translations included, each once in
     *  the order written. */
    public static List<String> fieldsIn(String specJson) {
        Set<String> seen = new Set<String>();
        List<String> out = new List<String>();
        for (Found f : find(specJson)) {
            if (seen.add(f.field)) {
                out.add(f.field);
            }
        }
        return out;
    }

    /** The shown fields the author ticked for people who aren't signed in. A
     *  tick left behind by deleted text gives nothing away. */
    public static List<String> guestFieldsOf(Map<String, Object> spec) {
        List<String> out = new List<String>();
        Set<String> ticked = new Set<String>();
        for (
            Object field : FinalMappingRules.asList(
                settingOf(spec)?.get('guestFields')
            )
        ) {
            if (field instanceof String) {
                ticked.add(((String) field).toLowerCase());
            }
        }
        if (ticked.isEmpty()) {
            return out;
        }
        for (String field : fieldsIn(JSON.serialize(spec))) {
            if (ticked.contains(field.toLowerCase())) {
                out.add(field);
            }
        }
        return out;
    }

    /** The object the author chose for a form whose link has no Autofill rule
     *  (FinalAutofillService.resolveLinkSourceFromSpec), or null. */
    public static String chosenObject(Map<String, Object> spec) {
        Object objectName = settingOf(spec)?.get('objectApiName');
        return objectName instanceof String &&
            String.isNotBlank((String) objectName)
            ? (String) objectName
            : null;
    }

    /** The object whose fields the text shows: a survey's own, or the one a
     *  Form's or Freeform's personal links carry. Null when there is none. */
    public static String objectOf(Map<String, Object> spec) {
        Map<String, Object> form = FinalMappingRules.asMap(spec?.get('form'));
        Object target = form?.get('targetObject');
        return FinalAutofillService.resolveLinkSourceFromSpec(
                spec,
                form?.get('type') == 'survey' ? 'Survey' : 'Form',
                target instanceof String ? (String) target : null
            )
            ?.objectApiName;
    }

    /** Can text show this field, for the person asking? */
    public static Boolean canShow(String objectName, String field) {
        FinalAutofillRules.ResolvedPath found = FinalAutofillRules.readablePath(
            objectName,
            field
        );
        return found != null && KINDS.containsKey(found.field.getType());
    }

    // ----- a guest's copy of the form -----

    /**
     * The stored form with every field name swapped for its code. Done on the
     * whole text of the form, before anything reads it, so no title, message
     * or translation can be missed.
     */
    public static String forGuest(String specJson) {
        List<Found> all = find(specJson);
        if (all.isEmpty()) {
            return specJson;
        }
        Map<String, String> codes = guestCodes(specJson);
        List<String> out = new List<String>();
        Integer done = 0;
        for (Found f : all) {
            out.add(specJson.substring(done, f.fromIndex));
            out.add(codes.get(f.field));
            done = f.toIndex;
        }
        out.add(specJson.substring(done));
        return String.join(out, '');
    }

    /** field => f1, f2, ... from the PUBLISHED form, so the guest's form and
     *  the guest's values always agree. */
    private static Map<String, String> guestCodes(String specJson) {
        Map<String, String> out = new Map<String, String>();
        for (String field : fieldsIn(specJson)) {
            out.put(field, 'f' + (out.size() + 1));
        }
        return out;
    }

    // ----- the values -----

    /** What a guest's text shows: { f1: { type, value, currency } }. */
    public static Map<String, Object> forGuestLink(
        Map<String, Object> spec,
        String specJson,
        String objectName,
        Id recordId
    ) {
        Map<String, String> codes = guestCodes(specJson);
        Map<String, String> keyByField = new Map<String, String>();
        for (String field : guestFieldsOf(spec)) {
            keyByField.put(field, codes.get(field));
        }
        return read(objectName, recordId, keyByField, false);
    }

    /** What a signed-in person's text shows, keyed by field, with their own
     *  access. A Guest user is refused whoever calls. */
    public static Map<String, Object> forSignedIn(
        String specJson,
        String objectName,
        Id recordId
    ) {
        Map<String, String> keyByField = new Map<String, String>();
        if (UserInfo.getUserType() != 'Guest') {
            for (String field : fieldsIn(specJson)) {
                keyByField.put(field, field);
            }
        }
        return read(objectName, recordId, keyByField, true);
    }

    /** One query. A blank, unreadable or unknown field is left out, and the
     *  text shows its backup words. Never throws: text is no reason to break
     *  a form. */
    private static Map<String, Object> read(
        String objectName,
        Id recordId,
        Map<String, String> keyByField,
        Boolean asSelf
    ) {
        Map<String, Object> out = new Map<String, Object>();
        Map<String, String> pathByField = new Map<String, String>();
        Map<String, Schema.DescribeFieldResult> describeByField = new Map<String, Schema.DescribeFieldResult>();
        Set<String> selects = new Set<String>();
        Boolean manyCurrencies = UserInfo.isMultiCurrencyOrganization();
        for (String field : keyByField.keySet()) {
            String path;
            Schema.DescribeFieldResult described;
            if (asSelf) {
                FinalAutofillRules.ResolvedPath found = FinalAutofillRules.readablePath(
                    objectName,
                    field
                );
                path = found?.path;
                described = found?.field;
            } else {
                path = FinalLookupService.canonicalPath(objectName, field);
                if (path != null && path.countMatches('.') <= 1) {
                    described = FinalLookupService.fieldAt(objectName, path);
                }
            }
            if (described == null || !KINDS.containsKey(described.getType())) {
                continue;
            }
            pathByField.put(field, path);
            describeByField.put(field, described);
            selects.add(isPicklist(described) ? 'toLabel(' + path + ')' : path);
            if (
                manyCurrencies &&
                described.getType() == Schema.DisplayType.CURRENCY
            ) {
                selects.add(currencyPath(path));
            }
        }
        if (pathByField.isEmpty()) {
            return out;
        }
        try {
            List<SObject> records = Database.queryWithBinds(
                'SELECT ' +
                    String.join(new List<String>(selects), ', ') +
                    ' FROM ' +
                    objectName +
                    ' WHERE Id = :recordId LIMIT 1',
                new Map<String, Object>{ 'recordId' => recordId },
                asSelf ? AccessLevel.USER_MODE : AccessLevel.SYSTEM_MODE
            );
            if (records.isEmpty()) {
                return out;
            }
            for (String field : pathByField.keySet()) {
                String path = pathByField.get(field);
                Object value = FinalSurveyObjectController.valueAt(
                    records[0],
                    path
                );
                if (value == null) {
                    continue;
                }
                Schema.DescribeFieldResult described = describeByField.get(
                    field
                );
                Map<String, Object> entry = new Map<String, Object>{
                    'type' => KINDS.get(described.getType()),
                    'value' => sendable(value, described)
                };
                if (
                    manyCurrencies &&
                    described.getType() == Schema.DisplayType.CURRENCY
                ) {
                    entry.put(
                        'currency',
                        FinalSurveyObjectController.valueAt(
                            records[0],
                            currencyPath(path)
                        )
                    );
                }
                out.put(keyByField.get(field), entry);
            }
        } catch (Exception e) {
            return new Map<String, Object>();
        }
        return out;
    }

    private static Boolean isPicklist(Schema.DescribeFieldResult described) {
        return described.getType() == Schema.DisplayType.PICKLIST ||
            described.getType() == Schema.DisplayType.MULTIPICKLIST;
    }

    /** `Amount` => `CurrencyIsoCode`; `Account.Fee__c` =>
     *  `Account.CurrencyIsoCode`. */
    private static String currencyPath(String path) {
        return path.contains('.')
            ? path.substringBefore('.') + '.CurrencyIsoCode'
            : 'CurrencyIsoCode';
    }

    /** Dates and times as the browser writes answers; formatted text without
     *  its HTML; several choices as a list to read. */
    private static Object sendable(
        Object value,
        Schema.DescribeFieldResult described
    ) {
        Schema.DisplayType type = described.getType();
        if (
            type == Schema.DisplayType.DATE ||
            type == Schema.DisplayType.DATETIME ||
            type == Schema.DisplayType.TIME
        ) {
            return JSON.serialize(value).remove('"');
        }
        if (value instanceof String) {
            String text = (String) value;
            if (described.isHtmlFormatted()) {
                return text.stripHtmlTags();
            }
            if (type == Schema.DisplayType.MULTIPICKLIST) {
                return text.replace(';', ', ');
            }
        }
        return value;
    }

    // ----- finding them -----

    private static Map<String, Object> settingOf(Map<String, Object> spec) {
        Map<String, Object> settings = FinalMappingRules.asMap(
            spec?.get('settings')
        );
        return FinalMappingRules.asMap(settings?.get('linkRecord'));
    }

    /**
     * A plain scan, not a regular expression: a stored form can be hundreds of
     * thousands of characters. Whatever name follows `{!$link.` counts, closed
     * or not and a real field or not, so a guest never sees it.
     */
    private static List<Found> find(String specJson) {
        List<Found> out = new List<Found>();
        Integer at = specJson == null ? -1 : specJson.indexOf(OPENING);
        while (at >= 0) {
            Found f = new Found();
            f.fromIndex = at + OPENING.length();
            f.toIndex = f.fromIndex;
            while (
                f.toIndex < specJson.length() &&
                isNamePart(specJson.charAt(f.toIndex))
            ) {
                f.toIndex++;
            }
            if (f.toIndex > f.fromIndex) {
                f.field = specJson.substring(f.fromIndex, f.toIndex);
                out.add(f);
            }
            at = specJson.indexOf(OPENING, f.toIndex);
        }
        return out;
    }

    /** A letter, a digit, an underscore or a dot. */
    private static Boolean isNamePart(Integer c) {
        return (c >= 97 &&
            c <= 122) ||
            (c >= 65 &&
            c <= 90) ||
            (c >= 48 &&
            c <= 57) ||
            c == 95 ||
            c == 46;
    }
}
