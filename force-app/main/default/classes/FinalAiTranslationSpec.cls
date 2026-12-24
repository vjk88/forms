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
        new List<String>{ 'submit.label', 'submit.label', 'Submit button', 'false', 'Submit' },
        new List<String>{ 'submit.nextLabel', 'submit.nextLabel', 'Next button', 'false', 'Next' },
        new List<String>{ 'submit.backLabel', 'submit.backLabel', 'Back button', 'false', 'Back' },
        new List<String>{ 'layout.advanceLabel', 'layout.options.advanceLabel', 'Continue button', 'false', 'Continue' },
        new List<String>{ 'done.title', 'settings.completion.title', 'Thank-you title', 'false' },
        new List<String>{ 'done.message', 'settings.completion.message', 'Thank-you message', 'true' },
        new List<String>{ 'done.buttonLabel', 'settings.completion.buttonLabel', 'Thank-you button', 'false', 'Continue' },
        new List<String>{ 'done.success', 'settings.completion.questionLabels.Final_Run_Success', 'Toast message', 'false', 'Success! Your submission was recorded.' },
        new List<String>{ 'done.redirecting', 'settings.completion.questionLabels.Final_Run_Redirecting', 'Toast redirect line', 'false', 'Taking you to the next page…' },
        new List<String>{ 'done.redirectIn', 'settings.completion.questionLabels.Final_Run_RedirectIn', 'Redirect countdown', 'false', 'Taking you to the next page in {0} seconds…' },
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
        new List<String>{ 'addLabel', 'repeat.addLabel', 'Add button', 'false', 'Add another' },
        new List<String>{ 'removeLabel', 'repeat.removeLabel', 'Remove button', 'false', 'Remove' },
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
    private static final List<List<String>> OUTCOME_KEYS = new List<List<String>>{
        new List<String>{ 'title', 'title', 'Thank-you title', 'false' },
        new List<String>{ 'message', 'message', 'Thank-you message', 'true' },
        new List<String>{ 'buttonLabel', 'buttonLabel', 'Thank-you button', 'false', 'Continue' }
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
    // prettier-ignore
    private static final Map<String, List<List<String>>> WORD_GROUPS = new Map<String, List<List<String>>>{
        'required' => new List<List<String>>{
            new List<String>{ 'Questions', 'Required', 'Required marker', 'required' }
        },
        'invalid' => new List<List<String>>{
            new List<String>{ 'Questions', 'ValueNotValid', 'Validation error', 'This value is not valid.' }
        },
        'missingRows' => new List<List<String>>{
            new List<String>{ 'Questions', 'PleaseAnswer', 'Missing statements', 'Please answer: {0}' }
        },
        'email' => new List<List<String>>{
            new List<String>{ 'Questions', 'EmailFormat', 'Email format', 'Enter a valid email address.' }
        },
        'address' => new List<List<String>>{
            new List<String>{ '', 'AddressStreet', 'Street label', 'Street' },
            new List<String>{ '', 'AddressCity', 'City label', 'City' },
            new List<String>{ '', 'AddressProvince', 'State or province label', 'State / Province' },
            new List<String>{ '', 'AddressPostalCode', 'Postal code label', 'Zip / Postal code' },
            new List<String>{ '', 'AddressCountry', 'Country label', 'Country' }
        },
        'addressRequired' => new List<List<String>>{
            new List<String>{ 'Address', 'AddressPartRequired', 'Required part', '{0} is required.' }
        },
        'searchLabel' => new List<List<String>>{
            new List<String>{ '', 'AddressSearch', 'Search label', 'Search for an address' }
        },
        'addressSearch' => new List<List<String>>{
            new List<String>{ 'Address search', 'AddressNoMatches', 'No addresses', 'No matching addresses' },
            new List<String>{ 'Address search', 'AddressSearchDown', 'Search unavailable', 'Address search isn\'t available right now. Type the address below.' },
            new List<String>{ 'Address search', 'AddressSearchHint', 'Search hint', 'Pick an address, or fill it in below.' },
            new List<String>{ 'Address search', 'AddressFilled', 'Selection confirmation', 'Address filled in. Check the fields below.' },
            new List<String>{ 'Address search', 'AddressGroupMore', 'More addresses', ', shows more addresses' },
            new List<String>{ 'Address search', 'AddressSearching', 'Searching', 'Searching…' }
        },
        'results' => new List<List<String>>{
            new List<String>{ 'Search results', 'ResultOne', 'One result', '1 result' },
            new List<String>{ 'Search results', 'ResultsMany', 'Result count', '{0} results' }
        },
        'lookup' => new List<List<String>>{
            new List<String>{ 'Record search', 'LookupSignIn', 'Sign-in prompt', 'Sign in to search' },
            new List<String>{ 'Record search', 'ClearNamed', 'Clear named field button', 'Clear {0}' },
            new List<String>{ 'Record search', 'ClearSelection', 'Clear selection button', 'Clear selection' },
            new List<String>{ 'Record search', 'ResultsNamed', 'Named results', '{0} results' },
            new List<String>{ 'Record search', 'SearchResults', 'Results list', 'Search results' },
            new List<String>{ 'Record search', 'ThisSelection', 'Selection name', 'This selection' },
            new List<String>{ 'Record search', 'SelectionStale', 'Selection changed', '{0} may no longer be available. Choose again.' },
            new List<String>{ 'Record search', 'Searching', 'Searching', 'Searching…' },
            new List<String>{ 'Record search', 'TypeMore', 'Minimum search length', 'Type {0} or more characters' },
            new List<String>{ 'Record search', 'NoMatches', 'No matches', 'No matches' }
        },
        'other' => new List<List<String>>{
            new List<String>{ '', 'Other', 'Other option', 'Other…' },
            new List<String>{ '', 'OwnAnswerPlaceholder', 'Other placeholder', 'Your own answer…' }
        },
        'otherAnswer' => new List<List<String>>{
            new List<String>{ 'Other answers', 'OtherAria', 'Answer field name', '{0} — your own answer' }
        },
        'unnamed' => new List<List<String>>{
            new List<String>{ 'Other answers', 'ThisQuestion', 'Question name', 'This question' }
        },
        'file' => new List<List<String>>{
            new List<String>{ 'File uploads', 'AddFile', 'Add file button', 'Add a file' },
            new List<String>{ 'File uploads', 'RemoveFile', 'Remove file button', 'Remove {0}' },
            new List<String>{ 'File uploads', 'FileUpTo', 'Size limit', 'up to {0}' },
            new List<String>{ 'File uploads', 'FileReadFailed', 'File read error', 'That file could not be read.' },
            new List<String>{ 'File uploads', 'FileTooLarge', 'File size error', '{0} is larger than {1}.' },
            new List<String>{ 'File uploads', 'Retry', 'Retry button', 'Retry' },
            new List<String>{ 'File uploads', 'UploadPreparing', 'Preparing upload', 'Preparing upload…' },
            new List<String>{ 'File uploads', 'UploadReady', 'Attached status', 'Attached' },
            new List<String>{ 'File uploads', 'UploadChecking', 'Checking status', 'Checking upload…' },
            new List<String>{ 'File uploads', 'UploadUnavailable', 'Upload unavailable', 'Files could not be verified. Try again or reload the form.' },
            new List<String>{ 'File uploads', 'UploadStatusFailed', 'Upload check failed', 'Upload status is unknown. Retry checking or cancel this upload.' },
            new List<String>{ 'File uploads', 'UploadSize', 'Size error', 'These attachments exceed the allowed size. Choose a smaller file or remove an attachment.' }
        },
        'multiple' => new List<List<String>>{
            new List<String>{ 'File uploads', 'AddFiles', 'Add files button', 'Add files' }
        },
        'fileTypes' => new List<List<String>>{
            new List<String>{ 'File uploads', 'FileHintAccept', 'Allowed types and size', '{0} · {1}' }
        },
        'anyFile' => new List<List<String>>{
            new List<String>{ 'File uploads', 'FileHintAny', 'Any file type', 'Any file type · {0}' }
        },
        'ranking' => new List<List<String>>{
            new List<String>{ 'Ranking', 'MoveUp', 'Move up button', 'Move {0} up' },
            new List<String>{ 'Ranking', 'MoveDown', 'Move down button', 'Move {0} down' },
            new List<String>{ 'Ranking', 'RankMoved', 'Move announcement', '{0} moved to {1} of {2}' }
        },
        'emoji' => new List<List<String>>{
            new List<String>{ '', 'VeryUnhappy', 'Emoji 1 · accessible name', 'Very unhappy' },
            new List<String>{ '', 'Unhappy', 'Emoji 2 · accessible name', 'Unhappy' },
            new List<String>{ '', 'Neutral', 'Emoji 3 · accessible name', 'Neutral' },
            new List<String>{ '', 'Happy', 'Emoji 4 · accessible name', 'Happy' },
            new List<String>{ '', 'VeryHappy', 'Emoji 5 · accessible name', 'Very happy' }
        },
        'emojiScore' => new List<List<String>>{
            new List<String>{ 'Scales', 'EmojiOf', 'Emoji score', '{0}, {1} of {2}' }
        },
        'rating' => new List<List<String>>{
            new List<String>{ 'Scales', 'PageOf', 'Rating score', '{0} of {1}' }
        },
        'slider' => new List<List<String>>{
            new List<String>{ 'Scales', 'SliderRange', 'Slider range', '{0}, {1} to {2}' }
        },
        'end' => new List<List<String>>{
            new List<String>{ 'Scales', 'ScaleEnd', 'Scale endpoint', '{0} = {1}' }
        },
        'range' => new List<List<String>>{
            new List<String>{ 'Scales', 'ScaleRange', 'Scale range', '{0} to {1}' }
        },
        'table' => new List<List<String>>{
            new List<String>{ 'Repeating rows', 'Row', 'Row heading', 'Row' },
            new List<String>{ 'Repeating rows', 'Actions', 'Actions heading', 'Actions' },
            new List<String>{ 'Repeating rows', 'RowN', 'Row number', 'Row {0}' }
        },
        'related' => new List<List<String>>{
            new List<String>{ 'Repeating rows', 'ViewAll', 'View all button', 'View all in Salesforce' },
            new List<String>{ 'Repeating rows', 'OpensNewTab', 'New tab notice', '(opens in a new tab)' }
        },
        'readOnly' => new List<List<String>>{
            new List<String>{ 'Repeating rows', 'TryAgain', 'Retry button', 'Try again' },
            new List<String>{ 'Repeating rows', 'NoValue', 'Empty value', 'No value' }
        },
        'editable' => new List<List<String>>{
            new List<String>{ 'Repeating rows', 'NewEntry', 'New entry name', 'New {0}' },
            new List<String>{ 'Repeating rows', 'ViewOnly', 'Read only', 'View only' },
            new List<String>{ 'Repeating rows', 'ViewOnlySr', 'Read only notice', 'You can see this {0} but not change it.' },
            new List<String>{ 'Repeating rows', 'Open', 'Open button', 'Open' }
        },
        'relatedTable' => new List<List<String>>{
            new List<String>{ 'Repeating rows', 'NameN', 'Record number', '{0} {1}' },
            new List<String>{ 'Repeating rows', 'New', 'New entry marker', 'New' }
        }
    };
    // prettier-ignore
    private static final Map<String, String> DEFAULTS = new Map<String, String>{
        'EntryDefault' => 'Entry {index}',
        'Yes' => 'Yes',
        'No' => 'No',
        'Untitled' => '(untitled)',
        'SearchPlaceholder' => 'Search...'
    };
    // prettier-ignore
    private static final List<String> MATRIX_POINTS = new List<String>{ 'Disagree', 'Neutral', 'Agree', 'Strongly agree' };
    // prettier-ignore
    private static final List<String> LIKERT_POINTS = new List<String>{ 'Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree' };
    // END GENERATED TEXT KEYS

    public class Text {
        public String key;
        public String source;
        public String kind;
        public Boolean rich;
        public Boolean builtIn = false;

        public Text(String key, String source, String kind, Boolean rich) {
            this.key = key;
            this.source = source;
            this.kind = kind;
            this.rich = rich;
        }
    }

    // A shared label has one row even when several questions use it. Studio
    // groups these rows by family in order of first use, after all questions.
    private class Inventory {
        List<Text> texts = new List<Text>();
        Map<String, List<Text>> families = new Map<String, List<Text>>();
        List<String> order = new List<String>();
        Set<String> seen = new Set<String>();
        Map<String, Object> fieldDefaults;

        void addWords(String name, String prefix) {
            for (List<String> word : WORD_GROUPS.get(name)) {
                String family = word[0];
                Boolean shared = String.isNotEmpty(family);
                String key = (shared ? 'question:' : prefix + 'ui:') + word[1];
                if (shared && !seen.add(key)) {
                    continue;
                }
                Text entry = new Text(key, word[3], word[2], false);
                entry.builtIn = true;
                if (!shared) {
                    texts.add(entry);
                    continue;
                }
                if (!families.containsKey(family)) {
                    families.put(family, new List<Text>());
                    order.add(family);
                }
                families.get(family).add(entry);
            }
        }
    }

    /** Returns live translation keys in the same order as Studio. */
    public static List<Text> listTexts(Map<String, Object> spec) {
        Inventory inv = new Inventory();
        inv.fieldDefaults = FinalMappingRules.asMap(
            valueAt(spec, 'settings.fieldDefaults')
        );
        appendTextFields(inv.texts, spec, '', HEADER_KEYS, null, false);
        List<Object> pages = children(spec, 'pages');
        for (Integer pi = 0; pi < pages.size(); pi++) {
            Map<String, Object> page = FinalMappingRules.asMap(pages[pi]);
            if (page == null) {
                continue;
            }
            Object pageId = page.get('id') ?? pi;
            appendTextFields(
                inv.texts,
                page,
                'page:' + String.valueOf(pageId) + '.',
                PAGE_KEYS,
                null,
                false
            );
            for (Object rawSection : children(page, 'sections')) {
                Map<String, Object> section = FinalMappingRules.asMap(
                    rawSection
                );
                if (section == null) {
                    continue;
                }
                appendRepeatWords(inv, section);
                String sectionId = getString(section.get('id'));
                if (String.isNotEmpty(sectionId)) {
                    appendTextFields(
                        inv.texts,
                        section,
                        'sec:' + sectionId + '.',
                        SECTION_KEYS,
                        null,
                        false
                    );
                }
                for (Object rawElement : children(section, 'elements')) {
                    Map<String, Object> element = FinalMappingRules.asMap(
                        rawElement
                    );
                    String elementId = getString(element?.get('id'));
                    if (String.isNotEmpty(elementId)) {
                        appendElementTexts(
                            inv,
                            element,
                            'el:' + elementId + '.'
                        );
                    }
                }
            }
        }
        for (String family : inv.order) {
            inv.texts.addAll(inv.families.get(family));
        }
        appendTextFields(inv.texts, spec, '', OTHER_ROOT_KEYS, null, false);
        for (
            Object rawOutcome : FinalMappingRules.asList(
                valueAt(spec, 'settings.completion.outcomes')
            )
        ) {
            Map<String, Object> outcome = FinalMappingRules.asMap(rawOutcome);
            String outcomeId = getString(outcome?.get('id'));
            if (String.isNotEmpty(outcomeId)) {
                appendTextFields(
                    inv.texts,
                    outcome,
                    'outcome:' + outcomeId + '.',
                    OUTCOME_KEYS,
                    null,
                    false
                );
            }
        }
        return inv.texts;
    }

    private static void appendRepeatWords(
        Inventory inv,
        Map<String, Object> section
    ) {
        Map<String, Object> repeat = FinalMappingRules.asMap(
            section.get('repeat')
        );
        if (repeat == null) {
            return;
        }
        Boolean table = repeat.get('style') == 'table';
        if (table) {
            inv.addWords('table', null);
            for (Object raw : children(section, 'elements')) {
                if (FinalMappingRules.asMap(raw)?.get('required') == true) {
                    inv.addWords('required', null);
                    break;
                }
            }
        }
        if (String.isNotEmpty(getString(repeat.get('childObject')))) {
            inv.addWords('related', null);
            Boolean readOnly = repeat.get('readOnly') == true;
            inv.addWords(readOnly ? 'readOnly' : 'editable', null);
            if (!readOnly && table) {
                inv.addWords('relatedTable', null);
            }
        }
    }

    private static void appendElementTexts(
        Inventory inv,
        Map<String, Object> element,
        String prefix
    ) {
        Map<String, Object> cfg = FinalMappingRules.asMap(
            element.get('config')
        ) ?? new Map<String, Object>();
        String input;
        if (element.get('type') == 'field') {
            input = getString(cfg.get('inputType'));
            if (String.isEmpty(input)) {
                input = getString(valueAt(element, 'render.inputType'));
            }
        }
        String displayAs = getString(cfg.get('renderAs'));
        if (String.isEmpty(displayAs) && input != null) {
            displayAs = getString(inv.fieldDefaults?.get(input));
        }
        if (String.isEmpty(displayAs)) {
            displayAs = 'Default';
        }
        Boolean dropdown =
            element.get('type') == 'field' &&
            (displayAs == 'Dropdown' ||
            (input == 'picklist' &&
            displayAs == 'Default'));
        appendTextFields(
            inv.texts,
            element,
            prefix,
            ELEMENT_KEYS,
            input,
            dropdown
        );
        appendLists(inv.texts, element, prefix);
        appendQuestionWords(inv, element, prefix, cfg, input, displayAs);
    }

    // Keep eligibility in step with questionWords in questionDefaults.js.
    // The generator supplies each group's ordered labels, kinds and defaults.
    private static void appendQuestionWords(
        Inventory inv,
        Map<String, Object> el,
        String prefix,
        Map<String, Object> cfg,
        String input,
        String displayAs
    ) {
        String kind = getString(el.get('type'));
        Boolean required = el.get('required') == true;
        Boolean invalid = false;
        Boolean missingRows = false;
        for (Object raw : children(el, 'validation')) {
            Map<String, Object> rule = FinalMappingRules.asMap(raw);
            if (rule == null) {
                continue;
            }
            Boolean mandatory = rule.get('type') == 'required';
            required = required || mandatory;
            if (String.isEmpty(getString(rule.get('message')))) {
                invalid = true;
                missingRows = missingRows || mandatory;
            }
        }
        if (required) {
            inv.addWords('required', prefix);
        }
        if (invalid) {
            inv.addWords('invalid', prefix);
        }
        if (kind == 'matrix' && missingRows) {
            inv.addWords('missingRows', prefix);
        }
        if (
            input == 'email' &&
            String.isEmpty(getString(valueAt(el, 'binding.field')))
        ) {
            inv.addWords('email', prefix);
        }
        if (input == 'address') {
            inv.addWords('address', prefix);
            if (required) {
                inv.addWords('addressRequired', prefix);
            }
            if (cfg.get('addressSearch') == true) {
                inv.addWords('searchLabel', prefix);
                inv.addWords('addressSearch', prefix);
                inv.addWords('results', prefix);
            }
        }
        if (input == 'lookup' || input == 'reference') {
            inv.addWords('lookup', prefix);
            inv.addWords('results', prefix);
        }
        if (kind == 'field' && cfg.get('allowOther') == true) {
            inv.addWords('other', prefix);
            inv.addWords('otherAnswer', prefix);
            if (String.isEmpty(getString(el.get('label')))) {
                inv.addWords('unnamed', prefix);
            }
        }
        if (kind == 'file') {
            inv.addWords('file', prefix);
            if (cfg.get('multiple') == true) {
                inv.addWords('multiple', prefix);
            }
            inv.addWords(
                String.isNotEmpty(getString(cfg.get('accept')))
                    ? 'fileTypes'
                    : 'anyFile',
                prefix
            );
        }
        if (kind == 'ranking') {
            inv.addWords('ranking', prefix);
        }
        if (kind == 'emojiScale') {
            inv.addWords('emoji', prefix);
            inv.addWords('emojiScore', prefix);
        }
        if (kind == 'rating') {
            inv.addWords('rating', prefix);
        }
        Boolean slider = kind == 'field' && displayAs == 'Slider';
        if (slider) {
            inv.addWords('slider', prefix);
        }
        if (
            (slider || kind == 'nps' || kind == 'rating' || kind == 'scale') &&
            (String.isNotEmpty(getString(cfg.get('leftLabel'))) ||
            String.isNotEmpty(getString(cfg.get('rightLabel'))))
        ) {
            inv.addWords('end', prefix);
            if (!slider) {
                inv.addWords('range', prefix);
            }
        }
    }

    private static void appendLists(
        List<Text> texts,
        Map<String, Object> element,
        String prefix
    ) {
        String kind = getString(element.get('type'));
        for (List<String> row : LIST_KEYS) {
            List<Object> items = FinalMappingRules.asList(
                valueAt(element, row[1])
            );
            Boolean scale =
                row[0] == 'point' && (kind == 'matrix' || kind == 'likert');
            String itemKind = scale
                ? (kind == 'matrix' ? 'Column' : 'Point')
                : row[4];
            if (scale && items.isEmpty()) {
                List<String> points = kind == 'matrix'
                    ? MATRIX_POINTS
                    : LIKERT_POINTS;
                for (Integer i = 0; i < points.size(); i++) {
                    String id = String.valueOf(i + 1);
                    texts.add(
                        new Text(
                            prefix + 'point:' + id,
                            points[i],
                            itemKind + ' · ' + id,
                            false
                        )
                    );
                }
                continue;
            }
            for (Integer i = 0; i < items.size(); i++) {
                Map<String, Object> item = FinalMappingRules.asMap(items[i]);
                String itemId = row[3] == 'ruleId'
                    ? ruleKey(item, i)
                    : valueKey(item);
                if (String.isEmpty(itemId)) {
                    continue;
                }
                String source = getString(item?.get(row[2]));
                if (!hasText(source)) {
                    source = listFallback(kind, row[0], item) ?? source;
                }
                if (String.isNotEmpty(source)) {
                    Text entry = new Text(
                        prefix + row[0] + ':' + itemId,
                        source,
                        row[3] == 'ruleId'
                            ? itemKind
                            : itemKind + ' · ' + itemId,
                        false
                    );
                    entry.builtIn =
                        scale && (items.size() == 4 || items.size() == 5);
                    texts.add(entry);
                }
            }
        }
    }

    private static void appendTextFields(
        List<Text> texts,
        Map<String, Object> node,
        String prefix,
        List<List<String>> fields,
        String input,
        Boolean dropdown
    ) {
        for (List<String> field : fields) {
            if (
                field[1].startsWith('repeat.') &&
                FinalMappingRules.asMap(node.get('repeat')) == null
            ) {
                continue;
            }
            String name = field[0];
            String source = getString(valueAt(node, field[1]));
            String fallback = field.size() > 4 ? field[4] : null;
            if (name == 'entryLabel') {
                fallback = DEFAULTS.get('EntryDefault');
            }
            if (node.get('type') == 'yesNo') {
                if (name == 'yesLabel') {
                    fallback = DEFAULTS.get('Yes');
                }
                if (name == 'noLabel') {
                    fallback = DEFAULTS.get('No');
                }
            }
            if (
                name == 'placeholder' &&
                (input == 'lookup' ||
                input == 'reference')
            ) {
                fallback = DEFAULTS.get('SearchPlaceholder');
            }
            if (fallback != null && !hasText(source)) {
                source = fallback;
            }
            if (name == 'placeholder' && dropdown && !hasText(source)) {
                source = 'Select an Option';
            }
            if (String.isNotEmpty(source)) {
                Text entry = new Text(
                    prefix + name,
                    source,
                    field[2],
                    field[3] == 'true'
                );
                entry.builtIn = fallback != null;
                texts.add(entry);
            }
        }
    }

    private static String listFallback(
        String kind,
        String listName,
        Map<String, Object> item
    ) {
        if (listName == 'row' && kind == 'matrix') {
            return DEFAULTS.get('Untitled');
        }
        if (listName != 'opt') {
            return null;
        }
        if (kind == 'field') {
            return valueKey(item);
        }
        if (
            kind == 'ranking' ||
            (kind == 'imageChoice' && !hasText(getString(item.get('alt'))))
        ) {
            return DEFAULTS.get('Untitled');
        }
        return null;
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

    /** `{!el_x`, the start of an answer inside text (c/finalTranslate). */
    private static final String ANSWER_READ = '\\{![A-Za-z0-9_$][\\w$.:-]*(?=[|}])';

    /** Matches Studio's FNV-1a over UTF-16 code units. */
    public static String textFingerprint(String text) {
        // a copied form has new question ids; its text hasn't changed (#80)
        String normalized = normalizeWhitespace(
            (text ?? '').replaceAll(ANSWER_READ, '{!')
        );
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

    private static final Pattern PLACEHOLDER = Pattern.compile(
        '\\{(?:[0-9]+|index)\\}'
    );

    /** Studio also checks required substitutions on overrides of built-in
     *  labels, and the answers an author's text shows (DEFERRED 80). */
    private static String missingToken(Text entry, String translated) {
        if (!entry.source.contains('{')) {
            return null;
        }
        if (!entry.builtIn) {
            Set<String> kept = FinalTextAnswers.readsOf(translated);
            for (String read : FinalTextAnswers.readsOf(entry.source)) {
                if (!kept.contains(read)) {
                    return '{!' + read + '}';
                }
            }
            return null;
        }
        Matcher tokens = PLACEHOLDER.matcher(entry.source);
        while (tokens.find()) {
            String token = tokens.group();
            if (!translated.contains(token)) {
                return token;
            }
        }
        return null;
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
                    status = missingToken(entry, translated) == null &&
                        fingerprint.equals(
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
            String missing = missingToken(entry, translated);
            if (missing != null) {
                throw refusal(
                    'Keep ' + missing + ' in the translation for "' + key + '".'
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
