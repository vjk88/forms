/** Applies narrow structural edits to a saved form. */
public with sharing class FinalAiStructure {
    private static final Set<String> FIELD_TYPES = new Set<String>{
        'text',
        'textarea',
        'number',
        'currency',
        'percent',
        'date',
        'datetime',
        'email',
        'phone',
        'url',
        'picklist',
        'multipicklist',
        'checkbox'
    };
    private static final Set<String> SCORE_TYPES = new Set<String>{
        'rating',
        'nps',
        'scale'
    };
    private static final Set<String> BLOCK_TYPES = new Set<String>{
        'richText',
        'divider',
        'spacer',
        'callout',
        'consent'
    };
    private static final Set<String> OLD_BLOCK_TYPES = new Set<String>{
        'image',
        'file',
        'emptySpace'
    };
    private static final Set<String> STYLES = new Set<String>{
        'plain',
        'card',
        'boxed',
        'outline',
        'subtle',
        'flat'
    };

    private class Node {
        Map<String, Object> value;
        List<Object> siblings;
        Map<String, Object> parent;

        Node(
            Map<String, Object> value,
            List<Object> siblings,
            Map<String, Object> parent
        ) {
            this.value = value;
            this.siblings = siblings;
            this.parent = parent;
        }
    }

    public static Set<String> questionTypes() {
        Set<String> types = FIELD_TYPES.clone();
        types.addAll(SCORE_TYPES);
        return types;
    }

    public static Set<String> contentTypes() {
        return BLOCK_TYPES.clone();
    }

    public static String apply(
        Map<String, Object> spec,
        String kind,
        String defaultObject,
        String op,
        Map<String, Object> change
    ) {
        List<Object> pages = listIn(spec, 'pages');
        if (op.endsWith('Page')) {
            return editPage(op, change, pages);
        }
        if (op.endsWith('Section')) {
            return editSection(op, change, pages);
        }
        if (op.endsWith('Question')) {
            return editQuestion(op, change, pages, spec, kind, defaultObject);
        }
        return editContent(op, change, pages);
    }

    private static String editPage(
        String op,
        Map<String, Object> change,
        List<Object> pages
    ) {
        if (op == 'addPage') {
            Map<String, Object> page = new Map<String, Object>{
                'id' => FinalSpecTransferValidator.freshId('pg_'),
                'name' => text(change, 'name'),
                'sections' => new List<Object>{ newSection('Section') }
            };
            place(pages, page, text(change, 'before'));
            return summary('Added page', page);
        }
        Node page = find(pages, 'page', text(change, 'page'));
        if (op == 'renamePage') {
            page.value.put('name', text(change, 'name'));
            return summary('Renamed page', page.value);
        }
        if (op == 'movePage') {
            relocate(page, pages, text(change, 'before'));
            return summary('Moved page', page.value);
        }
        if (pages.size() == 1) {
            throw refuse(
                'A form needs at least one page. Add another page before removing this one.'
            );
        }
        remove(page);
        return summary('Removed page', page.value);
    }

    private static String editSection(
        String op,
        Map<String, Object> change,
        List<Object> pages
    ) {
        if (op == 'addSection') {
            Node page = find(pages, 'page', text(change, 'page'));
            Map<String, Object> section = newSection(text(change, 'title'));
            patchSection(section, change);
            place(
                listIn(page.value, 'sections'),
                section,
                text(change, 'before')
            );
            return summary('Added section', section);
        }
        Node section = find(pages, 'section', text(change, 'section'));
        if (op == 'updateSection') {
            patchSection(section.value, change);
            return summary('Updated section', section.value);
        }
        if (op == 'moveSection') {
            Node destination = find(pages, 'page', text(change, 'toPage'));
            relocate(
                section,
                listIn(destination.value, 'sections'),
                text(change, 'before')
            );
            return summary('Moved section', section.value);
        }
        remove(section);
        return summary('Removed section', section.value);
    }

    private static Map<String, Object> newSection(String title) {
        return new Map<String, Object>{
            'id' => FinalSpecTransferValidator.freshId('sec_'),
            'title' => title,
            'columns' => 1,
            'elements' => new List<Object>()
        };
    }

    private static void patchSection(
        Map<String, Object> section,
        Map<String, Object> change
    ) {
        patchText(section, change, 'title description');
        if (change.containsKey('columns')) {
            section.put(
                'columns',
                integerBetween(change.get('columns'), 'columns', 1, 4)
            );
        }
        if (change.containsKey('collapsible')) {
            section.put('collapsible', flag(change, 'collapsible'));
        }
        if (change.containsKey('style')) {
            String style = text(change, 'style');
            if (!STYLES.contains(style)) {
                throw refuse(
                    'Choose a section style from ' +
                        String.join(new List<String>(STYLES), ', ') +
                        '.'
                );
            }
            section.put('style', style);
        }
    }

    private static String editQuestion(
        String op,
        Map<String, Object> change,
        List<Object> pages,
        Map<String, Object> spec,
        String kind,
        String defaultObject
    ) {
        if (op == 'addQuestion') {
            Node section = fieldSection(pages, text(change, 'section'));
            Map<String, Object> element = newElement();
            if (kind == FinalFormTypes.FORM) {
                configureBound(spec, section, element, change, defaultObject);
            } else {
                configureQuestion(element, change);
            }
            patchQuestion(element, change);
            place(
                listIn(section.value, 'elements'),
                element,
                text(change, 'before')
            );
            return summary('Added question', element);
        }
        Node question = find(pages, 'question', text(change, 'question'));
        if (op == 'updateQuestion') {
            patchQuestion(question.value, change);
            return summary('Updated question', question.value);
        }
        if (op == 'moveQuestion') {
            Node destination = fieldSection(pages, text(change, 'toSection'));
            if (
                question.value.get('binding') != null &&
                question.parent !== destination.value &&
                (question.parent.get('repeat') != null ||
                destination.value.get('repeat') != null)
            ) {
                throw refuse(
                    'Move a bound question across related-record sections in Studio to check its field binding.'
                );
            }
            relocate(
                question,
                listIn(destination.value, 'elements'),
                text(change, 'before')
            );
            return summary('Moved question', question.value);
        }
        remove(question);
        return summary('Removed question', question.value);
    }

    private static Node fieldSection(List<Object> pages, String selector) {
        Node section = find(pages, 'section', selector);
        if (section.value.get('block') == true) {
            throw refuse(
                'Choose a section that holds questions, using its ID from Describe form.'
            );
        }
        return section;
    }

    private static void configureBound(
        Map<String, Object> spec,
        Node section,
        Map<String, Object> element,
        Map<String, Object> change,
        String defaultObject
    ) {
        String fieldName = text(change, 'field');
        if (String.isBlank(fieldName)) {
            throw refuse(
                'Supply a field API name from Describe object fields for a Form question.'
            );
        }
        Map<String, Object> form = mapIn(spec, 'form');
        String targetObject = (String) form.get('targetObject');
        Map<String, Object> repeatSettings = FinalMappingRules.asMap(
            section.value.get('repeat')
        );
        String expected = repeatSettings == null
            ? (String.isBlank(targetObject) ? defaultObject : targetObject)
            : (String) repeatSettings.get('childObject');
        String objectName = FinalSpecDescribeValidator.canonicalName(expected);
        if (String.isBlank(objectName)) {
            throw refuse(
                'This Form has no usable target object. Check its object in Studio.'
            );
        }
        Schema.DescribeFieldResult field = FinalSpecDescribeValidator.fieldMap(
                objectName
            )
            .get(fieldName)
            ?.getDescribe();
        if (field == null) {
            throw refuse(
                'Field "' +
                    fieldName +
                    '" is unavailable. Use Describe object fields for ' +
                    objectName +
                    '.'
            );
        }
        String input = FinalStudioController.inputTypeOf(field.getType());
        if (!FIELD_TYPES.contains(input)) {
            throw unsupported(String.valueOf(field.getType()));
        }
        String requestedType = text(change, 'type');
        String schemaKind = new Map<Schema.DisplayType, String>{
                Schema.DisplayType.CURRENCY => 'currency',
                Schema.DisplayType.PERCENT => 'percent',
                Schema.DisplayType.MULTIPICKLIST => 'multipicklist'
            }
            .get(field.getType()) ?? input;
        if (
            String.isNotBlank(requestedType) &&
            requestedType != input &&
            requestedType != schemaKind
        ) {
            throw refuse(
                'This field uses the ' +
                    schemaKind +
                    ' input. Omit type to use the Salesforce field type.'
            );
        }
        element.put('type', 'field');
        element.put('label', field.getLabel());
        element.put(
            'binding',
            new Map<String, Object>{
                'object' => objectName,
                'field' => field.getName()
            }
        );
        FinalSpecDescribeValidator.validateBinding(
            element,
            objectName,
            (String) form.get('saveMode')
        );
        Map<String, Object> config = new Map<String, Object>{
            'inputType' => input
        };
        if (input == 'picklist') {
            List<Object> options = new List<Object>();
            for (Schema.PicklistEntry entry : field.getPicklistValues()) {
                if (entry.isActive()) {
                    options.add(
                        new Map<String, Object>{
                            'label' => entry.getLabel(),
                            'value' => entry.getValue()
                        }
                    );
                }
            }
            config.put('options', options);
            config.put('schemaOptions', options.clone());
            config.put('renderAs', 'Default');
        }
        element.put('config', config);
        if (
            !change.containsKey('required') &&
            !field.isNillable() &&
            !field.isDefaultedOnCreate() &&
            field.getType() != Schema.DisplayType.BOOLEAN
        ) {
            setRequired(element, true, null);
        }
        if (repeatSettings == null && String.isBlank(targetObject)) {
            form.put('targetObject', objectName);
        }
    }

    private static void configureQuestion(
        Map<String, Object> element,
        Map<String, Object> change
    ) {
        if (String.isNotBlank(text(change, 'field'))) {
            throw refuse(
                'Use an unbound question type for Surveys and Freeforms. Set Salesforce writeback in Mapping.'
            );
        }
        String type = text(change, 'type');
        if (!FIELD_TYPES.contains(type) && !SCORE_TYPES.contains(type)) {
            throw unsupported(type);
        }
        String label = text(change, 'label');
        if (String.isBlank(label)) {
            throw refuse('Give the question a label.');
        }
        element.put('label', label);
        Map<String, Object> config = new Map<String, Object>();
        element.put('config', config);
        if (SCORE_TYPES.contains(type)) {
            element.put('type', type);
            switch on type {
                when 'rating' {
                    config.put('max', 5);
                    config.put('icon', 'star');
                }
                when 'scale' {
                    config.put('size', 5);
                }
                when else {
                    config.put('leftLabel', 'Not likely');
                    config.put('rightLabel', 'Extremely likely');
                }
            }
            element.put(
                'analytics',
                new Map<String, Object>{
                    'role' => 'score',
                    'scaleMin' => type == 'nps' ? 0 : 1,
                    'scaleMax' => type == 'nps' ? 10 : 5,
                    'topics' => new List<Object>()
                }
            );
            return;
        }
        element.put('type', 'field');
        config.put('inputType', type);
        if (type == 'picklist' || type == 'multipicklist') {
            config.put('inputType', 'picklist');
            config.put(
                'renderAs',
                type == 'picklist' ? 'Radio_Buttons' : 'Checkbox_Group'
            );
            List<Object> defaults = new List<Object>();
            for (
                String value : new List<String>{
                    'First choice',
                    'Second choice',
                    'Third choice'
                }
            ) {
                defaults.add(
                    new Map<String, Object>{
                        'value' => value,
                        'label' => value
                    }
                );
            }
            config.put('options', defaults);
        }
    }

    private static void patchQuestion(
        Map<String, Object> element,
        Map<String, Object> change
    ) {
        patchText(element, change, 'label help placeholder');
        if (change.containsKey('default')) {
            Object value = change.get('default');
            if (value instanceof Map<String, Object>) {
                throw refuse(
                    'Use a literal starting value. Configure values read from Salesforce in Studio.'
                );
            }
            element.put('defaultValue', value);
            Map<String, Object> oldConfig = FinalMappingRules.asMap(
                element.get('config')
            );
            if (oldConfig != null) {
                oldConfig.remove('defaultValue');
            }
        }
        if (change.containsKey('width')) {
            element.put(
                'width',
                integerBetween(change.get('width'), 'width', 1, 4)
            );
        }
        if (change.containsKey('required')) {
            setRequired(element, flag(change, 'required'), null);
        }
        if (!change.containsKey('config') && !change.containsKey('choices')) {
            return;
        }
        Map<String, Object> config = mapIn(element, 'config');
        String type = (String) element.get('type');
        String input = (String) config.get('inputType');
        if (
            !SCORE_TYPES.contains(type) &&
            (type != 'field' || !FIELD_TYPES.contains(input))
        ) {
            throw unsupported(type == 'field' ? input : type);
        }
        if (change.containsKey('choices')) {
            patchChoices(element, config, change.get('choices'));
        }
        if (change.containsKey('config')) {
            patchQuestionConfig(
                element,
                type,
                config,
                mapValue(change, 'config')
            );
        }
    }

    private static void patchChoices(
        Map<String, Object> element,
        Map<String, Object> config,
        Object value
    ) {
        String input = (String) config.get('inputType');
        if (
            (input != 'picklist' && input != 'multipicklist') ||
            element.get('binding') != null
        ) {
            throw refuse(
                'Use choices on an unbound picklist. A bound field uses its Salesforce picklist values.'
            );
        }
        List<Object> choices = FinalMappingRules.asList(value);
        if (choices.isEmpty()) {
            throw refuse(
                'Give the choice question at least one option with a label and value.'
            );
        }
        Map<String, Map<String, Object>> existing = new Map<String, Map<String, Object>>();
        for (Object rawOld : FinalMappingRules.asList(config.get('options'))) {
            Map<String, Object> old = FinalMappingRules.asMap(rawOld);
            if (old?.get('value') instanceof String) {
                existing.put((String) old.get('value'), old);
            }
        }
        Set<String> values = new Set<String>();
        List<Object> updated = new List<Object>();
        for (Object rawChoice : choices) {
            Map<String, Object> choice = FinalMappingRules.asMap(rawChoice);
            if (choice == null) {
                throw refuse('Each choice needs a text value and label.');
            }
            refuseUnknown(
                choice,
                new Set<String>{ 'value', 'label', 'description', 'alt' }
            );
            String choiceValue = text(choice, 'value');
            String label = text(choice, 'label');
            if (
                String.isBlank(choiceValue) ||
                String.isBlank(label) ||
                values.contains(choiceValue)
            ) {
                throw refuse(
                    'Each choice needs a label and a unique, nonblank value.'
                );
            }
            values.add(choiceValue);
            Map<String, Object> option = existing.get(choiceValue) ??
                new Map<String, Object>{ 'value' => choiceValue };
            option.put('label', label);
            patchText(option, choice, 'description alt');
            updated.add(option);
        }
        config.put('options', updated);
    }

    private static void patchQuestionConfig(
        Map<String, Object> element,
        String type,
        Map<String, Object> config,
        Map<String, Object> patch
    ) {
        Set<String> allowed = new Set<String>();
        if (SCORE_TYPES.contains(type)) {
            allowed.addAll(new Set<String>{ 'leftLabel', 'rightLabel' });
        }
        if (type == 'rating') {
            allowed.add('max');
        }
        if (type == 'scale') {
            allowed.add('size');
        }
        String input = (String) config.get('inputType');
        if (
            new Set<String>{ 'number', 'currency', 'percent' }.contains(input)
        ) {
            allowed.addAll(new Set<String>{ 'valuePrefix', 'valueSuffix' });
        }
        refuseUnknown(patch, allowed);
        patchText(
            config,
            patch,
            'leftLabel rightLabel valuePrefix valueSuffix'
        );
        for (String count : new List<String>{ 'size', 'max' }) {
            if (patch.containsKey(count)) {
                Integer maximum = integerBetween(
                    patch.get(count),
                    count,
                    2,
                    10
                );
                config.put(count, maximum);
                if (element.get('analytics') != null) {
                    mapIn(element, 'analytics').put('scaleMax', maximum);
                }
            }
        }
    }

    private static Map<String, Object> newElement() {
        return new Map<String, Object>{
            'id' => FinalSpecTransferValidator.freshId('el_'),
            'binding' => null,
            'required' => false,
            'validation' => new List<Object>(),
            'visibility' => null
        };
    }

    private static void setRequired(
        Map<String, Object> element,
        Boolean required,
        String defaultMessage
    ) {
        List<Object> updated = new List<Object>();
        Map<String, Object> savedRequired;
        for (Object rawRule : listIn(element, 'validation')) {
            Map<String, Object> rule = FinalMappingRules.asMap(rawRule);
            if (rule?.get('type') == 'required') {
                if (rule.get('when') == null && savedRequired == null) {
                    savedRequired = rule;
                }
            } else {
                updated.add(rawRule);
            }
        }
        if (required) {
            String label = (String) element.get('label');
            String message = defaultMessage ??
                ((String.isBlank(label) ? 'This field' : label) +
                ' is required.');
            updated.add(
                savedRequired ??
                    new Map<String, Object>{
                        'id' => FinalAiTranslationSpec.mintRuleId(),
                        'type' => 'required',
                        'message' => message
                    }
            );
        }
        element.put('required', required);
        element.put('validation', updated);
    }

    private static String editContent(
        String op,
        Map<String, Object> change,
        List<Object> pages
    ) {
        if (op == 'addContent') {
            String type = text(change, 'type');
            if (!BLOCK_TYPES.contains(type)) {
                throw unsupported(type);
            }
            Map<String, Object> element = newElement();
            element.put('type', type);
            element.put(
                'label',
                new Map<String, String>{
                        'richText' => 'Display text',
                        'divider' => 'Divider',
                        'spacer' => 'Spacer',
                        'callout' => 'Callout',
                        'consent' => 'Consent'
                    }
                    .get(type)
            );
            Map<String, Object> config = new Map<String, Object>();
            if (type == 'richText' || type == 'callout' || type == 'consent') {
                config.put('html', '');
            }
            if (type == 'callout') {
                config.put('variant', 'info');
            }
            if (type == 'spacer') {
                config.put('size', 'medium');
            }
            element.put('config', config);
            if (type == 'consent') {
                setRequired(element, true, 'Please accept to continue.');
            }
            patchContent(element, change);
            placeContent(change, pages, element);
            return summary('Added content', element);
        }
        Node content = find(pages, 'content', text(change, 'content'));
        if (op == 'updateContent') {
            patchContent(content.value, change);
            return summary('Updated content', content.value);
        }
        if (
            content.parent.get('block') == true &&
            content.siblings.size() == 1
        ) {
            remove(find(pages, 'section', (String) content.parent.get('id')));
        } else {
            remove(content);
        }
        return summary('Removed content', content.value);
    }

    private static void placeContent(
        Map<String, Object> change,
        List<Object> pages,
        Map<String, Object> element
    ) {
        String section = text(change, 'section');
        String page = text(change, 'page');
        String before = text(change, 'before');
        if (String.isBlank(section) == String.isBlank(page)) {
            throw refuse(
                'Choose a section to add content inside it, or a page for a standalone block.'
            );
        }
        if (String.isNotBlank(section)) {
            place(
                listIn(fieldSection(pages, section).value, 'elements'),
                element,
                before
            );
            return;
        }
        Node container = find(pages, 'page', page);
        Map<String, Object> wrapper = newSection('');
        wrapper.put('style', 'plain');
        wrapper.put('block', true);
        listIn(wrapper, 'elements').add(element);
        place(listIn(container.value, 'sections'), wrapper, before);
    }

    private static void patchContent(
        Map<String, Object> element,
        Map<String, Object> change
    ) {
        String type = (String) element.get('type');
        patchText(element, change, 'label');
        if (change.containsKey('required')) {
            if (type != 'consent') {
                throw refuse('Only a consent block can be marked required.');
            }
            setRequired(
                element,
                flag(change, 'required'),
                'Please accept to continue.'
            );
        }
        if (!change.containsKey('config')) {
            return;
        }
        Map<String, Object> patch = mapValue(change, 'config');
        Set<String> allowed = new Set<String>();
        if (type == 'richText' || type == 'callout' || type == 'consent') {
            allowed.add('html');
        }
        if (type == 'callout') {
            allowed.add('variant');
        }
        if (type == 'spacer') {
            allowed.add('size');
        }
        refuseUnknown(patch, allowed);
        if (
            patch.containsKey('size') &&
            !new Set<String>{ 'small', 'medium', 'large' }
                .contains(text(patch, 'size'))
        ) {
            throw refuse('Choose small, medium or large for the spacer.');
        }
        patchText(mapIn(element, 'config'), patch, 'html variant size');
    }

    private static List<Node> candidates(List<Object> pages, String category) {
        List<Node> result = new List<Node>();
        for (Object rawPage : pages) {
            Map<String, Object> page = FinalMappingRules.asMap(rawPage);
            if (page == null) {
                continue;
            }
            if (category == 'page') {
                result.add(new Node(page, pages, null));
                continue;
            }
            List<Object> sections = FinalMappingRules.asList(
                page.get('sections')
            );
            for (Object rawSection : sections) {
                Map<String, Object> section = FinalMappingRules.asMap(
                    rawSection
                );
                if (section == null) {
                    continue;
                }
                if (category == 'section') {
                    result.add(new Node(section, sections, page));
                    continue;
                }
                List<Object> elements = FinalMappingRules.asList(
                    section.get('elements')
                );
                for (Object rawElement : elements) {
                    Map<String, Object> element = FinalMappingRules.asMap(
                        rawElement
                    );
                    if (element == null) {
                        continue;
                    }
                    String type = (String) element.get('type');
                    Boolean isContent =
                        BLOCK_TYPES.contains(type) ||
                        OLD_BLOCK_TYPES.contains(type);
                    if (isContent == (category == 'content')) {
                        result.add(new Node(element, elements, section));
                    }
                }
            }
        }
        return result;
    }

    /** Find an editable node by stable ID or exact unique label. */
    public static Map<String, Object> selectTarget(
        Map<String, Object> spec,
        String kind,
        String selector
    ) {
        return find(FinalMappingRules.asList(spec.get('pages')), kind, selector)
            .value;
    }

    private static Node find(
        List<Object> pages,
        String category,
        String selector
    ) {
        return match(candidates(pages, category), category, selector);
    }

    private static Node match(
        List<Node> candidates,
        String category,
        String selector
    ) {
        if (String.isBlank(selector)) {
            throw refuse('Supply the ' + category + ' ID from Describe form.');
        }
        List<Node> matchingLabels = new List<Node>();
        List<String> ids = new List<String>();
        for (Node node : candidates) {
            String id = (String) node.value.get('id');
            if (selector.equals(id)) {
                return node;
            }
            if (selector.equals(labelOf(node.value))) {
                matchingLabels.add(node);
                ids.add(id);
            }
        }
        if (matchingLabels.size() > 1) {
            throw refuse(
                '"' +
                    selector +
                    '" matches several items. Use one of these IDs: ' +
                    String.join(ids, ', ') +
                    '.'
            );
        }
        if (matchingLabels.isEmpty()) {
            throw refuse(
                'The ' +
                    category +
                    ' "' +
                    selector +
                    '" was not found. Use an ID from Describe form.'
            );
        }
        return matchingLabels[0];
    }

    private static String labelOf(Map<String, Object> value) {
        return (String) (value.get('name') ?? value.get('title') ??
            value.get('label'));
    }

    private static String summary(String action, Map<String, Object> item) {
        String label = labelOf(item);
        String itemId = (String) item.get('id');
        return action +
            (String.isBlank(label) ? ' ' : ' "' + label + '" ') +
            '(' +
            itemId +
            ').';
    }

    private static void relocate(
        Node node,
        List<Object> destination,
        String before
    ) {
        Map<String, Object> anchor = anchorOf(destination, before);
        if (node.value === anchor) {
            return;
        }
        remove(node);
        insertAtAnchor(destination, node.value, anchor);
    }

    private static void place(
        List<Object> destination,
        Map<String, Object> item,
        String before
    ) {
        insertAtAnchor(destination, item, anchorOf(destination, before));
    }

    private static void insertAtAnchor(
        List<Object> destination,
        Map<String, Object> item,
        Map<String, Object> anchor
    ) {
        if (anchor == null) {
            destination.add(item);
        } else {
            destination.add(indexOf(destination, anchor), item);
        }
    }

    private static Map<String, Object> anchorOf(
        List<Object> destination,
        String before
    ) {
        if (String.isBlank(before)) {
            return null;
        }
        List<Node> siblings = new List<Node>();
        for (Object item : destination) {
            Map<String, Object> value = FinalMappingRules.asMap(item);
            if (value != null) {
                siblings.add(new Node(value, destination, null));
            }
        }
        return match(siblings, 'destination item', before).value;
    }

    private static Integer indexOf(
        List<Object> items,
        Map<String, Object> node
    ) {
        if (node != null) {
            for (Integer index = 0; index < items.size(); index++) {
                if (items[index] === node) {
                    return index;
                }
            }
        }
        return items.size();
    }

    private static void remove(Node node) {
        node.siblings.remove(indexOf(node.siblings, node.value));
    }

    private static List<Object> listIn(Map<String, Object> node, String key) {
        if (node.get(key) == null) {
            node.put(key, new List<Object>());
        }
        if (!(node.get(key) instanceof List<Object>)) {
            throw refuse(
                'The stored ' + key + ' collection needs repair in Studio.'
            );
        }
        return (List<Object>) node.get(key);
    }

    private static Map<String, Object> mapIn(
        Map<String, Object> node,
        String key
    ) {
        if (node.get(key) == null) {
            node.put(key, new Map<String, Object>());
        }
        return mapValue(node, key);
    }

    private static Map<String, Object> mapValue(
        Map<String, Object> node,
        String key
    ) {
        Map<String, Object> result = FinalMappingRules.asMap(node.get(key));
        if (result == null) {
            throw refuse('"' + key + '" must be a JSON object.');
        }
        return result;
    }

    private static void patchText(
        Map<String, Object> target,
        Map<String, Object> patch,
        String fields
    ) {
        for (String key : fields.split(' ')) {
            if (patch.containsKey(key)) {
                target.put(key, text(patch, key));
            }
        }
    }

    private static void refuseUnknown(
        Map<String, Object> patch,
        Set<String> allowed
    ) {
        for (String key : patch.keySet()) {
            if (!allowed.contains(key)) {
                throw refuse(
                    '"' +
                        key +
                        '" is unavailable for this item. Use the Change guide or edit it in Studio.'
                );
            }
        }
    }

    private static String text(Map<String, Object> patch, String key) {
        Object value = patch.get(key);
        if (value != null && !(value instanceof String)) {
            throw refuse('"' + key + '" must be text.');
        }
        return (String) value;
    }

    private static Boolean flag(Map<String, Object> patch, String key) {
        Object value = patch.get(key);
        if (!(value instanceof Boolean)) {
            throw refuse('"' + key + '" must be true or false.');
        }
        return (Boolean) value;
    }

    private static Integer integerBetween(
        Object value,
        String key,
        Integer minimum,
        Integer maximum
    ) {
        Integer parsed = FinalPublishWarnings.wholeOrNull(value);
        if (parsed == null || parsed < minimum || parsed > maximum) {
            throw refuse(
                '"' +
                    key +
                    '" must be a whole number between ' +
                    minimum +
                    ' and ' +
                    maximum +
                    '.'
            );
        }
        return parsed;
    }

    private static FinalAiChangeCatalog.RefusalException unsupported(
        String type
    ) {
        return refuse(
            '"' +
                (type ?? 'Question type') +
                '" is unavailable from this action. Select a supported type in the Change guide or add it in Studio.'
        );
    }

    private static FinalAiChangeCatalog.RefusalException refuse(
        String message
    ) {
        return new FinalAiChangeCatalog.RefusalException(message);
    }
}
