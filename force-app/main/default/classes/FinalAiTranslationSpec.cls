/** Studio translation keys and source tracking used by draft edits. */
public with sharing class FinalAiTranslationSpec {
    private static final List<String> TABLE_BLOCKS = new List<String>{
        'translations',
        'translationSources'
    };
    private static final String HEX = '0123456789abcdef';
    private static final String BASE36 = '0123456789abcdefghijklmnopqrstuvwxyz';
    // JavaScript's \s excludes NEL and includes the byte order mark.
    private static final String JS_WHITESPACE = '[\\u0009-\\u000d\\u0020\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff]+';

    // BEGIN GENERATED TEXT KEYS
    // prettier-ignore
    private static final List<List<String>> HEADER_KEYS = new List<List<String>>{
        new List<String>{ 'header.title', 'header.title', 'Form title', 'true' },
        new List<String>{ 'header.description', 'header.description', 'Form description', 'true' },
        new List<String>{ 'header.brandName', 'header.brandName', 'Brand name', 'true' },
        new List<String>{ 'header.highlight', 'header.highlight.text', 'Highlight', 'false' },
        new List<String>{ 'pane.title', 'layout.options.paneTitle', 'Pane title', 'true' },
        new List<String>{ 'pane.subtitle', 'layout.options.paneSubtitle', 'Pane subtitle', 'true' },
        new List<String>{ 'pane.brandName', 'layout.options.paneBrandName', 'Pane brand name', 'false' },
        new List<String>{ 'pane.highlight', 'layout.options.paneHighlight.text', 'Pane highlight', 'false' }
    };
    // prettier-ignore
    private static final List<List<String>> OTHER_ROOT_KEYS = new List<List<String>>{
        new List<String>{ 'submit.label', 'submit.label', 'Submit button', 'false' },
        new List<String>{ 'submit.nextLabel', 'submit.nextLabel', 'Next button', 'false' },
        new List<String>{ 'submit.backLabel', 'submit.backLabel', 'Back button', 'false' },
        new List<String>{ 'layout.advanceLabel', 'layout.options.advanceLabel', 'Continue button', 'false' },
        new List<String>{ 'done.title', 'settings.completion.title', 'Thank-you title', 'false' },
        new List<String>{ 'done.message', 'settings.completion.message', 'Thank-you message', 'true' },
        new List<String>{ 'done.buttonLabel', 'settings.completion.buttonLabel', 'Thank-you button', 'false' },
        new List<String>{ 'closed.message', 'settings.availability.closedMessage', 'Closed message', 'false' }
    };
    // prettier-ignore
    private static final List<List<String>> PAGE_KEYS = new List<List<String>>{
        new List<String>{ 'name', 'name', 'Page name', 'false' }
    };
    // prettier-ignore
    private static final List<List<String>> SECTION_KEYS = new List<List<String>>{
        new List<String>{ 'title', 'title', 'Section title', 'false' },
        new List<String>{ 'description', 'description', 'Section description', 'false' },
        new List<String>{ 'addLabel', 'repeat.addLabel', 'Add button', 'false' },
        new List<String>{ 'removeLabel', 'repeat.removeLabel', 'Remove button', 'false' },
        new List<String>{ 'entryLabel', 'repeat.entryLabel', 'Entry name', 'false' }
    };
    // prettier-ignore
    private static final List<List<String>> ELEMENT_KEYS = new List<List<String>>{
        new List<String>{ 'label', 'label', 'Question', 'false' },
        new List<String>{ 'help', 'help', 'Help text', 'false' },
        new List<String>{ 'description', 'description', 'Caption', 'false' },
        new List<String>{ 'placeholder', 'placeholder', 'Placeholder', 'false' },
        new List<String>{ 'leftLabel', 'config.leftLabel', 'Scale · left end', 'false' },
        new List<String>{ 'rightLabel', 'config.rightLabel', 'Scale · right end', 'false' },
        new List<String>{ 'yesLabel', 'config.yesLabel', 'Yes label', 'false' },
        new List<String>{ 'noLabel', 'config.noLabel', 'No label', 'false' },
        new List<String>{ 'valuePrefix', 'config.valuePrefix', 'Value prefix', 'false' },
        new List<String>{ 'valueSuffix', 'config.valueSuffix', 'Value suffix', 'false' },
        new List<String>{ 'html', 'config.html', 'Content', 'true' },
        new List<String>{ 'alt', 'config.alt', 'Image description', 'false' }
    };
    // prettier-ignore
    private static final List<List<String>> LIST_KEYS = new List<List<String>>{
        new List<String>{ 'opt', 'config.options', 'label', 'value', 'Option' },
        new List<String>{ 'optdesc', 'config.options', 'description', 'value', 'Option description' },
        new List<String>{ 'optalt', 'config.options', 'alt', 'value', 'Picture description' },
        new List<String>{ 'point', 'config.points', 'label', 'value', 'Point' },
        new List<String>{ 'row', 'config.rows', 'label', 'value', 'Statement' },
        new List<String>{ 'msg', 'validation', 'message', 'ruleId', 'Error message' }
    };
    // END GENERATED TEXT KEYS

    public class Text {
        public String key;
        public String source;
        public String kind;
        public Boolean rich;

        public Text(String key, String source, String kind, Boolean rich) {
            this.key = key;
            this.source = source;
            this.kind = kind;
            this.rich = rich;
        }
    }

    /** Returns live translation keys in the same order as Studio. */
    public static List<Text> listTexts(Map<String, Object> spec) {
        List<Text> texts = new List<Text>();
        appendTextFields(texts, spec, '', HEADER_KEYS);
        List<Object> pages = children(spec, 'pages');
        for (Integer pi = 0; pi < pages.size(); pi++) {
            Map<String, Object> page = FinalMappingRules.asMap(pages[pi]);
            if (page == null) {
                continue;
            }
            Object pageId = page.get('id') ?? pi;
            appendTextFields(
                texts,
                page,
                'page:' + String.valueOf(pageId) + '.',
                PAGE_KEYS
            );
            for (Object rawSection : children(page, 'sections')) {
                Map<String, Object> section = FinalMappingRules.asMap(
                    rawSection
                );
                String sectionId = getString(section?.get('id'));
                if (String.isNotEmpty(sectionId)) {
                    appendTextFields(
                        texts,
                        section,
                        'sec:' + sectionId + '.',
                        SECTION_KEYS
                    );
                }
                for (Object rawElement : children(section, 'elements')) {
                    Map<String, Object> element = FinalMappingRules.asMap(
                        rawElement
                    );
                    String elementId = getString(element?.get('id'));
                    if (String.isNotEmpty(elementId)) {
                        appendElementTexts(
                            texts,
                            element,
                            'el:' + elementId + '.'
                        );
                    }
                }
            }
        }
        appendTextFields(texts, spec, '', OTHER_ROOT_KEYS);
        return texts;
    }

    private static void appendElementTexts(
        List<Text> texts,
        Map<String, Object> element,
        String prefix
    ) {
        appendTextFields(texts, element, prefix, ELEMENT_KEYS);
        for (List<String> row : LIST_KEYS) {
            List<Object> items = FinalMappingRules.asList(
                valueAt(element, row[1])
            );
            for (Integer i = 0; i < items.size(); i++) {
                Map<String, Object> item = FinalMappingRules.asMap(items[i]);
                String itemId = row[3] == 'ruleId'
                    ? ruleKey(item, i)
                    : valueKey(item);
                String source = getString(item?.get(row[2]));
                if (String.isNotEmpty(itemId) && String.isNotEmpty(source)) {
                    String kind = row[3] == 'ruleId'
                        ? row[4]
                        : row[4] + ' · ' + itemId;
                    texts.add(
                        new Text(
                            prefix + row[0] + ':' + itemId,
                            source,
                            kind,
                            false
                        )
                    );
                }
            }
        }
    }

    private static void appendTextFields(
        List<Text> texts,
        Map<String, Object> node,
        String prefix,
        List<List<String>> fields
    ) {
        for (List<String> field : fields) {
            String source = getString(valueAt(node, field[1]));
            if (String.isNotEmpty(source)) {
                texts.add(
                    new Text(
                        prefix + field[0],
                        source,
                        field[2],
                        field[3] == 'true'
                    )
                );
            }
        }
    }

    private static Object valueAt(Map<String, Object> node, String path) {
        Object value = node;
        for (String segment : path.split('\\.')) {
            Map<String, Object> current = FinalMappingRules.asMap(value);
            value = current?.get(segment);
        }
        return value;
    }

    private static String ruleKey(Map<String, Object> rule, Integer index) {
        String id = getString(rule?.get('id'));
        return hasText(id) ? id : String.valueOf(index);
    }

    private static String valueKey(Map<String, Object> item) {
        Object value = item?.get('value');
        return value == null ? null : String.valueOf(value);
    }

    private static String getString(Object value) {
        return value instanceof String ? (String) value : null;
    }

    private static List<Object> children(Map<String, Object> node, String key) {
        return FinalMappingRules.asList(node?.get(key));
    }

    private static String normalizeWhitespace(String text) {
        return (text ?? '').replaceAll(JS_WHITESPACE, ' ').trim();
    }

    private static Boolean hasText(String text) {
        return String.isNotEmpty(normalizeWhitespace(text));
    }

    /** Matches Studio's FNV-1a over UTF-16 code units. */
    public static String textFingerprint(String text) {
        String normalized = normalizeWhitespace(text);
        Long hash = 2166136261L;
        for (Integer i = 0; i < normalized.length(); i++) {
            hash = ((hash ^ normalized.charAt(i)) * 16777619L) & 4294967295L;
        }
        String result = '';
        for (Integer shift = 28; shift >= 0; shift -= 4) {
            Integer digit = (Integer) ((hash >>> shift) & 15L);
            result += HEX.substring(digit, digit + 1);
        }
        return result;
    }

    /** Assigns the same eight-character base-36 ID shape as Studio. */
    public static String mintRuleId() {
        String random = EncodingUtil.convertToHex(Crypto.generateAesKey(128));
        String result = 'vr_';
        for (Integer i = 0; i < 16; i += 2) {
            Integer value =
                HEX.indexOf(random.substring(i, i + 1)) * 16 +
                HEX.indexOf(random.substring(i + 1, i + 2));
            Integer digit = Math.mod(value, 36);
            result += BASE36.substring(digit, digit + 1);
        }
        return result;
    }

    /** Preserves legacy index-based text keys before edits change page or rule order. */
    public static void ensureAuthoringIds(Map<String, Object> spec) {
        Map<String, String> renames = new Map<String, String>();
        List<Object> pages = children(spec, 'pages');
        for (Integer index = 0; index < pages.size(); index++) {
            Object rawPage = pages[index];
            Map<String, Object> page = FinalMappingRules.asMap(rawPage);
            if (page != null && page.get('id') == null) {
                String id = FinalSpecTransferValidator.freshId('pg_');
                page.put('id', id);
                renames.put('page:' + index + '.name', 'page:' + id + '.name');
            }
            for (
                Object rawSection : children(
                    FinalMappingRules.asMap(rawPage),
                    'sections'
                )
            ) {
                for (
                    Object rawElement : children(
                        FinalMappingRules.asMap(rawSection),
                        'elements'
                    )
                ) {
                    Map<String, Object> element = FinalMappingRules.asMap(
                        rawElement
                    );
                    List<Object> rules = children(element, 'validation');
                    String prefix =
                        'el:' +
                        getString(element?.get('id')) +
                        '.msg:';
                    for (Integer i = 0; i < rules.size(); i++) {
                        Map<String, Object> rule = FinalMappingRules.asMap(
                            rules[i]
                        );
                        if (rule == null) {
                            continue;
                        }
                        String id = getString(rule.get('id'));
                        if (!hasText(id)) {
                            id = mintRuleId();
                            rule.put('id', id);
                        }
                        if (hasText(getString(element.get('id')))) {
                            renames.put(prefix + i, prefix + id);
                        }
                    }
                }
            }
        }

        for (Map<String, Object> table : allTables(spec)) {
            for (String oldKey : renames.keySet()) {
                if (table.containsKey(oldKey)) {
                    String newKey = renames.get(oldKey);
                    if (!table.containsKey(newKey)) {
                        table.put(newKey, table.get(oldKey));
                    }
                    table.remove(oldKey);
                }
            }
        }
    }

    /** Drops obsolete source and translation keys while retaining each language table. */
    public static void pruneTranslations(
        Map<String, Object> spec,
        List<Text> texts
    ) {
        Set<String> keys = new Set<String>();
        for (Text entry : texts) {
            keys.add(entry.key);
        }
        for (Map<String, Object> table : allTables(spec)) {
            Set<String> obsolete = table.keySet().clone();
            obsolete.removeAll(keys);
            for (String key : obsolete) {
                table.remove(key);
            }
        }
    }

    /** Status shown by the Translate screen for these three values. */
    public static String translationStatus(
        String source,
        String translation,
        String fingerprint
    ) {
        if (!hasText(translation)) {
            return 'missing';
        }
        return textFingerprint(source).equals(fingerprint) ? 'done' : 'changed';
    }

    /** Warns about authored source changes that affect an already translated key. */
    public static List<String> changedWarnings(
        Map<String, Object> spec,
        List<Text> before,
        List<Text> after
    ) {
        List<String> warnings = new List<String>();
        Map<String, Object> translations = FinalMappingRules.asMap(
            spec.get('translations')
        );
        if (translations == null || translations.isEmpty()) {
            return warnings;
        }
        Map<String, String> previous = new Map<String, String>();
        for (Text entry : before) {
            previous.put(entry.key, entry.source);
        }
        for (Text entry : after) {
            if (
                !previous.containsKey(entry.key) ||
                normalizeWhitespace(previous.get(entry.key))
                    .equals(normalizeWhitespace(entry.source))
            ) {
                continue;
            }
            List<String> languages = new List<String>();
            for (String language : translations.keySet()) {
                Map<String, Object> table = FinalMappingRules.asMap(
                    translations.get(language)
                );
                if (hasText(getString(table?.get(entry.key)))) {
                    languages.add(language);
                }
            }
            if (!languages.isEmpty()) {
                languages.sort();
                warnings.add(
                    'Translation needs review for "' +
                        entry.source.abbreviate(80) +
                        '" (' +
                        String.join(languages, ', ') +
                        '). Use Change translations.'
                );
            }
        }
        return warnings;
    }

    private static List<Map<String, Object>> allTables(
        Map<String, Object> spec
    ) {
        List<Map<String, Object>> tables = new List<Map<String, Object>>();
        for (String block : TABLE_BLOCKS) {
            Map<String, Object> languages = FinalMappingRules.asMap(
                spec.get(block)
            );
            if (languages == null) {
                continue;
            }
            for (Object value : languages.values()) {
                Map<String, Object> table = FinalMappingRules.asMap(value);
                if (table != null) {
                    tables.add(table);
                }
            }
        }
        return tables;
    }

    /** The current translation inventory, in the same source-text order as Studio. */
    public static Map<String, Object> describe(
        Map<String, Object> spec,
        String requested
    ) {
        Map<String, Object> settings = FinalMappingRules.asMap(
            spec.get('languages')
        );
        String defaultCode = defaultLanguage(settings);
        List<String> targetCodes = new List<String>();
        for (String code : availableLanguages(settings)) {
            if (!code.equals(defaultCode) && !targetCodes.contains(code)) {
                targetCodes.add(code);
            }
        }
        List<String> requestedCodes = targetCodes;
        if (hasText(requested)) {
            String code = requireLanguage(requested);
            if (!targetCodes.contains(code)) {
                throw refusal(
                    'Language "' +
                        code +
                        '" is not an added target language. Use Change translations to add it.'
                );
            }
            requestedCodes = new List<String>{ code };
        }

        Map<String, Map<String, Object>> translationsByCode = new Map<String, Map<String, Object>>();
        Map<String, Map<String, Object>> sourcesByCode = new Map<String, Map<String, Object>>();
        for (String code : requestedCodes) {
            translationsByCode.put(code, readTable(spec, 'translations', code));
            sourcesByCode.put(
                code,
                readTable(spec, 'translationSources', code)
            );
        }
        List<Object> texts = new List<Object>();
        for (Text entry : listTexts(spec)) {
            String fingerprint;
            for (String code : requestedCodes) {
                String translated = getString(
                    translationsByCode.get(code).get(entry.key)
                );
                String status = 'missing';
                if (hasText(translated)) {
                    fingerprint = fingerprint ?? textFingerprint(entry.source);
                    status = fingerprint.equals(
                            getString(sourcesByCode.get(code).get(entry.key))
                        )
                        ? 'done'
                        : 'changed';
                }
                texts.add(
                    new Map<String, Object>{
                        'key' => entry.key,
                        'source' => entry.source,
                        'kind' => entry.kind,
                        'rich' => entry.rich,
                        'language' => code,
                        'translation' => status == 'missing' ? '' : translated,
                        'status' => status,
                        'statusLabel' => STATUS_LABELS.get(status)
                    }
                );
            }
        }

        return new Map<String, Object>{
            'defaultLanguage' => defaultCode,
            'availableLanguages' => targetCodes,
            'languages' => requestedCodes,
            'showSwitcher' => settings?.get('showSwitcher') != false,
            'texts' => texts
        };
    }

    /** Apply the selected translation operation to an in-memory authoring spec. */
    public static String apply(
        Map<String, Object> spec,
        String action,
        Map<String, Object> change
    ) {
        if (action == 'setLanguageOptions') {
            Object showSwitcher = change.get('showSwitcher');
            if (!(showSwitcher instanceof Boolean)) {
                throw refusal('Set showSwitcher to true or false.');
            }
            Map<String, Object> settings = putMap(spec, 'languages');
            if (!settings.containsKey('default')) {
                settings.put('default', 'en_US');
            }
            if (!settings.containsKey('available')) {
                settings.put(
                    'available',
                    new List<Object>{ defaultLanguage(settings) }
                );
            }
            settings.put('showSwitcher', showSwitcher);
            return showSwitcher == true
                ? 'Enabled the language switcher.'
                : 'Disabled the language switcher.';
        }
        Map<String, Object> settings = FinalMappingRules.asMap(
            spec.get('languages')
        );
        String code = requireLanguage(getString(change.get('language')));
        String defaultCode = defaultLanguage(settings);
        if (code.equals(defaultCode)) {
            throw refusal(
                'The default language is edited in Studio. Choose an added target language.'
            );
        }
        List<String> available = availableLanguages(settings);
        if (action == 'addLanguage') {
            if (available.isEmpty()) {
                available.add(defaultCode);
            } else if (!available.contains(defaultCode)) {
                available.add(0, defaultCode);
            }
            if (!available.contains(code)) {
                available.add(code);
            }
            Map<String, Object> settingsToSave = putMap(spec, 'languages');
            settingsToSave.put('default', defaultCode);
            List<Object> storedCodes = new List<Object>();
            storedCodes.addAll(available);
            settingsToSave.put('available', storedCodes);
            return 'Available language: ' + code + '.';
        }
        if (!available.contains(code)) {
            throw refusal(
                'Language "' +
                    code +
                    '" is not added. Use addLanguage before editing its translations.'
            );
        }
        if (action == 'removeLanguage') {
            List<Object> remaining = new List<Object>();
            for (Object value : children(settings, 'available')) {
                if (!code.equals(normalizeLanguage(getString(value)))) {
                    remaining.add(value);
                }
            }
            settings.put('available', remaining);
            for (String block : TABLE_BLOCKS) {
                Map<String, Object> tables = FinalMappingRules.asMap(
                    spec.get(block)
                );
                if (tables != null) {
                    tables.remove(code);
                }
            }
            return 'Removed ' + code + ' and its translations.';
        }

        Map<String, Text> inventory = new Map<String, Text>();
        for (Text entry : listTexts(spec)) {
            inventory.put(entry.key, entry);
        }
        if (action == 'setTranslations') {
            Map<String, Object> values = FinalMappingRules.asMap(
                change.get('translations')
            );
            if (values == null) {
                throw refusal(
                    'Supply translations as a JSON object mapping Describe text keys to translated text.'
                );
            }
            writeTranslations(spec, code, values, inventory);
            return 'Updated ' +
                values.size() +
                ' translation keys for ' +
                code +
                '.';
        }
        clearTranslations(spec, code, change, inventory);
        return 'Cleared translations for ' + code + '.';
    }

    private static void writeTranslations(
        Map<String, Object> spec,
        String code,
        Map<String, Object> values,
        Map<String, Text> inventory
    ) {
        Map<String, Object> translations = putMap(
            putMap(spec, 'translations'),
            code
        );
        Map<String, Object> sources = putMap(
            putMap(spec, 'translationSources'),
            code
        );
        for (String key : values.keySet()) {
            Text entry = requireKey(inventory, key);
            Object value = values.get(key);
            if (value != null && !(value instanceof String)) {
                throw refusal(
                    'Translation for "' + key + '" must be text or blank.'
                );
            }
            String translated = getString(value);
            if (!hasText(translated)) {
                translations.remove(key);
                sources.remove(key);
                continue;
            }
            if (
                key.startsWith('sec:') &&
                key.endsWith('.entryLabel') &&
                !translated.contains('{index}')
            ) {
                throw refusal(
                    'Keep {index} in the translation for "' + key + '".'
                );
            }
            translations.put(key, translated);
            sources.put(key, textFingerprint(entry.source));
        }
    }

    private static void clearTranslations(
        Map<String, Object> spec,
        String code,
        Map<String, Object> change,
        Map<String, Text> inventory
    ) {
        Map<String, Object> translations = readTable(
            spec,
            'translations',
            code
        );
        Map<String, Object> sources = readTable(
            spec,
            'translationSources',
            code
        );
        if (!change.containsKey('keys')) {
            translations.clear();
            sources.clear();
            return;
        }
        Object keys = change.get('keys');
        if (!(keys instanceof List<Object>)) {
            throw refusal(
                'Supply keys as a JSON list, or omit keys to clear the language.'
            );
        }
        for (Object item : (List<Object>) keys) {
            String key = getString(item);
            requireKey(inventory, key);
            translations.remove(key);
            sources.remove(key);
        }
    }

    private static Text requireKey(Map<String, Text> inventory, String key) {
        Text entry = inventory.get(key);
        if (entry == null) {
            throw refusal(
                'Translation key "' +
                    key +
                    '" is unavailable. Use the current Describe form translation view.'
            );
        }
        return entry;
    }

    private static String defaultLanguage(Map<String, Object> settings) {
        return normalizeLanguage(getString(settings?.get('default'))) ??
            'en_US';
    }

    private static List<String> availableLanguages(
        Map<String, Object> settings
    ) {
        List<String> codes = new List<String>();
        for (Object value : children(settings, 'available')) {
            String code = normalizeLanguage(getString(value));
            if (code != null) {
                codes.add(code);
            }
        }
        return codes;
    }

    private static String requireLanguage(String value) {
        String code = normalizeLanguage(value);
        if (code == null) {
            throw refusal(
                'Use a Salesforce language code such as fr or fr_CA.'
            );
        }
        return code;
    }

    private static String normalizeLanguage(String value) {
        return FinalSpecLanguage.normalize(normalizeWhitespace(value));
    }

    private static Map<String, Object> readTable(
        Map<String, Object> spec,
        String block,
        String code
    ) {
        Map<String, Object> tables = FinalMappingRules.asMap(spec.get(block));
        return FinalMappingRules.asMap(tables?.get(code)) ??
            new Map<String, Object>();
    }

    private static Map<String, Object> putMap(
        Map<String, Object> node,
        String key
    ) {
        Map<String, Object> stored = FinalMappingRules.asMap(node.get(key));
        if (stored == null) {
            stored = new Map<String, Object>();
            node.put(key, stored);
        }
        return stored;
    }

    private static FinalAiChangeCatalog.RefusalException refusal(
        String message
    ) {
        return new FinalAiChangeCatalog.RefusalException(message);
    }

    private static final Map<String, String> STATUS_LABELS = new Map<String, String>{
        'missing' => 'Missing',
        'done' => 'Up to date',
        'changed' => 'Default text changed since translated'
    };
}
