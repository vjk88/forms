/**
 * Updates Studio's appearance and response settings in an authoring spec.
 * The shared edit engine owns locking, translation tracking and persistence.
 */
public with sharing class FinalAiLook {
    private static final Set<String> DENSITIES = new Set<String>{
        'comfortable',
        'compact'
    };
    private static final Set<String> RADII = new Set<String>{
        'sharp',
        'xs',
        'soft',
        'md',
        'round',
        'lg',
        'xl',
        'pill'
    };
    private static final Set<String> WIDTHS = new Set<String>{
        'narrow',
        'medium',
        'wide',
        'full'
    };
    private static final Set<String> HEADER_ARRANGEMENTS = new Set<String>{
        'stacked',
        'logoBeside',
        'inline',
        'centered',
        'textOnly'
    };
    private static final Set<String> BUTTON_ARRANGEMENTS = new Set<String>{
        'together-left',
        'together-right',
        'split',
        'stretch'
    };
    private static final Map<String, String> BUTTON_ALIGNMENT = new Map<String, String>{
        'left' => 'together-left',
        'right' => 'together-right',
        'stretch' => 'stretch'
    };
    private static final Set<String> DESTINATIONS = new Set<String>{
        'record',
        'url'
    };
    private static final String SPLIT = 'splitHero';
    private static final String ONE_AT_A_TIME = 'oneAtATime';
    private static final String CLOSED_MESSAGE = 'This form is no longer accepting responses.';
    private static final Pattern ACCENT_COLOR = Pattern.compile(
        '^#[a-fA-F0-9]{3}([a-fA-F0-9]{3})?$'
    );
    private static final Pattern ISO_DATE_TIME = Pattern.compile(
        '^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}(:\\d{2}(\\.\\d{1,3})?)?(Z|[+-]\\d{2}:\\d{2})$'
    );
    private static final Pattern URL_CONTROLS = Pattern.compile(
        '[\\x00-\\x1F\\x7F]'
    );

    private static final Map<String, Set<String>> LAYOUT_SWITCHES = new Map<String, Set<String>>{
        'scroll' => new Set<String>{ 'showDividers' },
        'stepper' => new Set<String>{ 'showStepCount' },
        'tabs' => new Set<String>(),
        'accordion' => new Set<String>{ 'allowMultiple', 'firstPanelOpen' },
        'rail' => new Set<String>(),
        ONE_AT_A_TIME => new Set<String>{ 'fullBleed', 'showProgressBar' },
        SPLIT => new Set<String>{ 'fullBleed' }
    };
    private static final Map<String, Map<String, Set<String>>> LAYOUT_CHOICES = new Map<String, Map<String, Set<String>>>{
        'scroll' => new Map<String, Set<String>>(),
        'stepper' => new Map<String, Set<String>>{
            'mode' => new Set<String>{ 'numbered', 'dots', 'progressBar' },
            'narrowMode' => new Set<String>{ 'progressBar' },
            'navigation' => new Set<String>{ 'free' }
        },
        'tabs' => new Map<String, Set<String>>{
            'tabStyle' => new Set<String>{ 'underline', 'pills', 'enclosed' },
            'tabAlignment' => new Set<String>{ 'left', 'center', 'fullWidth' }
        },
        'accordion' => new Map<String, Set<String>>{
            'iconPosition' => new Set<String>{ 'trailing' }
        },
        'rail' => new Map<String, Set<String>>{
            'side' => new Set<String>{ 'right' },
            'railWidth' => new Set<String>{ 'narrow', 'wide' },
            'railContent' => new Set<String>{ 'both' },
            'navigation' => new Set<String>{ 'gated' },
            'narrowBehavior' => new Set<String>{ 'drawer' }
        },
        ONE_AT_A_TIME => new Map<String, Set<String>>{
            'advanceTrigger' => new Set<String>{ 'keyboard' }
        },
        SPLIT => new Map<String, Set<String>>{
            'paneFlow' => new Set<String>{ ONE_AT_A_TIME },
            'progressStyle' => new Set<String>{
                'default',
                'horizontal',
                'none'
            },
            'side' => new Set<String>{ 'right' },
            'ratio' => new Set<String>{ 'third' }
        }
    };

    /**
     * Applies a targeted Look operation to the supplied authoring spec.
     * @param spec Working spec owned by the edit engine.
     * @param kind Normalized form kind for controls scoped to a form type.
     * @param operation Catalog operation to apply.
     * @param change User-provided fields for the operation.
     * @return A summary of the updated section.
     * @throws FinalAiChangeCatalog.RefusalException for unsupported fields or values.
     */
    public static String apply(
        Map<String, Object> spec,
        String kind,
        String operation,
        Map<String, Object> change
    ) {
        if (spec == null || change == null || String.isBlank(operation)) {
            throw refuse('A form and a Look operation are required.');
        }
        switch on operation {
            when 'setTheme' {
                setTheme(spec, change);
                return 'Updated theme.';
            }
            when 'setLayout' {
                setLayout(spec, kind, change);
                return 'Updated layout.';
            }
            when 'setHeader' {
                setHeader(spec, change);
                return 'Updated header.';
            }
            when 'setSubmit' {
                setSubmit(spec, change);
                return 'Updated submit controls.';
            }
            when 'setAfterSubmit' {
                setAfterSubmit(spec, change);
                return 'Updated completion settings.';
            }
            when 'setAvailability' {
                setAvailability(spec, change);
                return 'Updated availability.';
            }
            when 'setSpamProtection' {
                onlyKeys(
                    change,
                    new Set<String>{ 'op', 'mode' },
                    'Spam protection'
                );
                String protection = requiredChoice(
                    change.get('mode'),
                    new Set<String>{ 'none', 'honeypot' },
                    'Spam protection'
                );
                childMap(spec, 'settings').put('spamProtection', protection);
                return 'Updated spam protection.';
            }
            when else {
                throw refuse('Choose a Look operation from the Change Guide.');
            }
        }
    }

    private static void setTheme(
        Map<String, Object> spec,
        Map<String, Object> change
    ) {
        onlyKeys(
            change,
            new Set<String>{ 'op', 'key', 'customThemeId', 'overrides' },
            'Theme'
        );
        Boolean selectsBuiltin = change.containsKey('key');
        Boolean selectsCustom = change.containsKey('customThemeId');
        if (selectsBuiltin && selectsCustom) {
            throw refuse(
                'Choose either a gallery theme key or a custom theme ID.'
            );
        }

        Map<String, Object> theme = childMap(spec, 'theme');
        if (selectsBuiltin) {
            String themeKey = requiredString(
                change.get('key'),
                'Gallery theme key'
            );
            if (!FinalAiThemeCatalog.galleryThemes().containsKey(themeKey)) {
                throw refuse(
                    'Choose a gallery theme key from the Change Guide.'
                );
            }
            theme.put('source', 'builtin');
            theme.put('name', themeKey);
        }
        if (selectsCustom) {
            String customTheme = requiredString(
                change.get('customThemeId'),
                'Custom theme ID'
            );
            Id themeId;
            try {
                themeId = (Id) customTheme;
                FinalThemeController.getCustomTheme(themeId);
            } catch (Exception e) {
                throw refuse(
                    'The custom theme could not be read. Choose an existing custom theme in Studio.'
                );
            }
            theme.put('source', 'custom');
            theme.put('name', String.valueOf(themeId));
        }

        if (change.containsKey('overrides')) {
            Map<String, Object> patch = requireMap(
                change.get('overrides'),
                'Theme overrides'
            );
            onlyKeys(
                patch,
                new Set<String>{ 'palette', 'density', 'radius' },
                'Theme overrides'
            );
            Map<String, Object> current = childMap(theme, 'overrides');
            patchChoice(current, patch, 'density', DENSITIES);
            patchChoice(current, patch, 'radius', RADII);
            if (patch.containsKey('palette')) {
                Map<String, Object> colors = requireMap(
                    patch.get('palette'),
                    'Theme palette'
                );
                onlyKeys(colors, new Set<String>{ 'accent' }, 'Theme palette');
                if (colors.containsKey('accent')) {
                    String accent = optionalString(
                        colors.get('accent'),
                        'Accent'
                    );
                    Map<String, Object> palette = childMap(current, 'palette');
                    if (String.isBlank(accent)) {
                        palette.remove('accent');
                    } else {
                        if (!ACCENT_COLOR.matcher(accent).matches()) {
                            throw refuse(
                                'Enter a hex accent color such as #2863C7.'
                            );
                        }
                        palette.put('accent', accent);
                    }
                }
            }
        }
    }

    private static void setLayout(
        Map<String, Object> spec,
        String kind,
        Map<String, Object> change
    ) {
        onlyKeys(
            change,
            new Set<String>{
                'op',
                'type',
                'options',
                'maxWidth',
                'onePerScreen'
            },
            'Layout'
        );
        Map<String, Object> layout = childMap(spec, 'layout');
        String beforeType = effectiveLayoutType(layout);
        String nextType = change.containsKey('type')
            ? requiredChoice(
                  change.get('type'),
                  LAYOUT_CHOICES.keySet(),
                  'Layout type'
              )
            : beforeType;
        if (!LAYOUT_CHOICES.containsKey(nextType)) {
            throw refuse(
                'Choose a layout type from the Change Guide before editing its options.'
            );
        }

        Map<String, Object> beforeOptions = FinalMappingRules.asMap(
            layout.get('options')
        );
        Map<String, Object> patch = change.containsKey('options')
            ? requireMap(change.get('options'), 'Layout options')
            : new Map<String, Object>();
        String beforeFlow = beforeOptions?.get('paneFlow') == ONE_AT_A_TIME
            ? ONE_AT_A_TIME
            : null;
        String nextFlow = null;
        if (nextType == SPLIT) {
            nextFlow = patch.containsKey('paneFlow')
                ? optionalChoice(
                      patch.get('paneFlow'),
                      new Set<String>{ ONE_AT_A_TIME },
                      'paneFlow'
                  )
                : beforeType == SPLIT ? beforeFlow : null;
        }
        if (nextType != beforeType || nextFlow != beforeFlow) {
            switchLayout(layout, beforeType, nextType, nextFlow, beforeOptions);
        }
        if (!patch.isEmpty()) {
            patchLayoutOptions(layout, nextType, nextFlow, patch);
        }
        if (change.containsKey('maxWidth')) {
            patchChoice(layout, change, 'maxWidth', WIDTHS);
            Map<String, Object> activeOptions = FinalMappingRules.asMap(
                layout.get('options')
            );
            if (activeOptions != null) {
                activeOptions.remove('widthIsStart');
            }
        }
        settleStartWidth(layout);
        if (change.containsKey('onePerScreen')) {
            if (
                kind != 'survey' ||
                !new Set<String>{
                        'stepper',
                        'tabs',
                        'rail',
                        ONE_AT_A_TIME,
                        SPLIT
                    }
                    .contains(nextType)
            ) {
                throw refuse(
                    'One question per screen is a Survey setting for paginated layouts.'
                );
            }
            patchBoolean(childMap(spec, 'settings'), change, 'onePerScreen');
        }
    }

    private static void settleStartWidth(Map<String, Object> layout) {
        if (layout.get('type') != SPLIT) {
            return;
        }
        Map<String, Object> options = FinalMappingRules.asMap(
            layout.get('options')
        );
        if (options?.get('widthIsStart') != true) {
            return;
        }
        // Studio's untouched Split Wide applies only to the carded layout.
        if (layout.get('maxWidth') != 'wide') {
            options.remove('widthIsStart');
        } else if (options.get('fullBleed') != false) {
            options.remove('widthIsStart');
            layout.remove('maxWidth');
        }
    }

    private static void switchLayout(
        Map<String, Object> layout,
        String beforeType,
        String nextType,
        String paneFlow,
        Map<String, Object> beforeOptions
    ) {
        // Mirror layoutAfterSwitch. Only this path intentionally replaces the
        // active options block. Keep frame settings and unknown layout keys.
        Map<String, Object> nextOptions = new Map<String, Object>();
        if (nextType == SPLIT) {
            if (paneFlow == ONE_AT_A_TIME) {
                nextOptions.put('paneFlow', ONE_AT_A_TIME);
            }
            if (beforeType == SPLIT) {
                if (
                    beforeOptions != null &&
                    beforeOptions.containsKey('fullBleed')
                ) {
                    nextOptions.put(
                        'fullBleed',
                        beforeOptions.get('fullBleed')
                    );
                }
                if (beforeOptions?.get('widthIsStart') == true) {
                    nextOptions.put('widthIsStart', true);
                }
            } else {
                nextOptions.put('fullBleed', false);
                nextOptions.put('widthIsStart', true);
                layout.put('maxWidth', 'wide');
            }
        }
        layout.put('type', nextType);
        layout.put('options', nextOptions);
        if (
            layout.get('zonesDefault') == null ||
            layout.get('zonesDefault') == false
        ) {
            layout.put(
                'zonesDefault',
                new Map<String, Object>{
                    'arrangement' => 'single',
                    'gap' => 'md'
                }
            );
        }
    }

    private static void patchLayoutOptions(
        Map<String, Object> layout,
        String layoutType,
        String paneFlow,
        Map<String, Object> patch
    ) {
        Map<String, Set<String>> choices = LAYOUT_CHOICES.get(layoutType);
        Set<String> switches = LAYOUT_SWITCHES.get(layoutType);
        Set<String> allowed = new Set<String>(choices.keySet());
        allowed.addAll(switches);
        if (
            layoutType == ONE_AT_A_TIME ||
            (layoutType == SPLIT &&
            paneFlow == ONE_AT_A_TIME)
        ) {
            allowed.add('advanceLabel');
        }
        onlyKeys(patch, allowed, 'Options for ' + layoutType);
        Map<String, Object> current = childMap(layout, 'options');
        for (String option : patch.keySet()) {
            if (switches.contains(option)) {
                patchBoolean(current, patch, option);
            } else if (option == 'advanceLabel') {
                patchText(current, patch, option, false);
            } else {
                patchChoice(current, patch, option, choices.get(option));
            }
        }
    }

    private static void setHeader(
        Map<String, Object> spec,
        Map<String, Object> change
    ) {
        onlyKeys(
            change,
            new Set<String>{
                'op',
                'title',
                'description',
                'arrangement',
                'brandName',
                'highlight'
            },
            'Header'
        );
        Map<String, Object> header = childMap(spec, 'header');
        patchText(header, change, 'title', true);
        patchText(header, change, 'description', true);
        patchText(header, change, 'brandName', true);
        String activeLayout = effectiveLayoutType(
            FinalMappingRules.asMap(spec.get('layout'))
        );
        if (change.containsKey('arrangement')) {
            if (activeLayout == SPLIT) {
                throw refuse(
                    'Split Hero arranges its own header. Choose another layout to set the header arrangement.'
                );
            }
            patchChoice(header, change, 'arrangement', HEADER_ARRANGEMENTS);
        }
        if (change.containsKey('highlight')) {
            Object raw = change.get('highlight');
            Map<String, Object> patch = raw == null || raw instanceof String
                ? new Map<String, Object>{ 'text' => raw }
                : requireMap(raw, 'Header highlight');
            onlyKeys(
                patch,
                new Set<String>{ 'text', 'placement' },
                'Header highlight'
            );
            Map<String, Object> highlight = childMap(header, 'highlight');
            patchText(highlight, patch, 'text', false);
            if (patch.containsKey('placement')) {
                if (activeLayout != SPLIT) {
                    throw refuse(
                        'Highlight placement applies only to the Split Hero layout.'
                    );
                }
                String placement = optionalChoice(
                    patch.get('placement'),
                    new Set<String>{ 'aboveTitle' },
                    'Highlight placement'
                );
                if (
                    placement != null &&
                    String.isBlank(
                        optionalString(highlight.get('text'), 'Highlight text')
                    )
                ) {
                    throw refuse(
                        'Add a highlight message before selecting its placement.'
                    );
                }
                putOrClear(highlight, 'placement', placement);
            }
        }
    }

    private static void setSubmit(
        Map<String, Object> spec,
        Map<String, Object> change
    ) {
        onlyKeys(
            change,
            new Set<String>{
                'op',
                'label',
                'nextLabel',
                'backLabel',
                'advanceLabel',
                'buttonArrangement',
                'alignment',
                'placement'
            },
            'Submit'
        );
        if (
            change.containsKey('alignment') &&
            change.containsKey('buttonArrangement')
        ) {
            throw refuse('Choose either alignment or buttonArrangement.');
        }
        if (change.containsKey('placement')) {
            // The live button row is inline. The old sticky setting has no
            // consumer in the Final viewer.
            requiredChoice(
                change.get('placement'),
                new Set<String>{ 'inline' },
                'Submit placement'
            );
        }
        Map<String, Object> submit = childMap(spec, 'submit');
        for (
            String labelKey : new List<String>{
                'label',
                'nextLabel',
                'backLabel'
            }
        ) {
            patchText(submit, change, labelKey, false);
        }
        patchChoice(submit, change, 'buttonArrangement', BUTTON_ARRANGEMENTS);
        if (change.containsKey('alignment')) {
            String alignment = optionalChoice(
                change.get('alignment'),
                BUTTON_ALIGNMENT.keySet(),
                'Submit alignment'
            );
            putOrClear(
                submit,
                'buttonArrangement',
                alignment == null ? null : BUTTON_ALIGNMENT.get(alignment)
            );
        }

        if (change.containsKey('advanceLabel')) {
            Map<String, Object> layout = childMap(spec, 'layout');
            String layoutType = effectiveLayoutType(layout);
            Map<String, Object> opts = FinalMappingRules.asMap(
                layout.get('options')
            );
            if (
                layoutType != ONE_AT_A_TIME &&
                !(layoutType == SPLIT &&
                opts?.get('paneFlow') == ONE_AT_A_TIME)
            ) {
                throw refuse(
                    'The Continue label applies only to one-question-at-a-time layouts.'
                );
            }
            patchText(
                childMap(layout, 'options'),
                change,
                'advanceLabel',
                false
            );
        }
    }

    private static void setAfterSubmit(
        Map<String, Object> spec,
        Map<String, Object> change
    ) {
        onlyKeys(
            change,
            new Set<String>{
                'op',
                'mode',
                'title',
                'message',
                'autoRedirect',
                'redirectTo',
                'redirectUrl',
                'redirectDelay',
                'actionButton',
                'buttonLabel',
                'buttonGoesTo',
                'buttonUrl'
            },
            'After Submit'
        );
        Map<String, Object> settings = childMap(spec, 'settings');
        Map<String, Object> completion = childMap(settings, 'completion');
        patchChoice(
            completion,
            change,
            'mode',
            new Set<String>{ 'screen', 'toast' }
        );
        patchText(completion, change, 'title', false);
        patchText(completion, change, 'message', true);
        patchText(completion, change, 'buttonLabel', false);
        patchBoolean(completion, change, 'autoRedirect');
        patchBoolean(completion, change, 'actionButton');
        patchChoice(completion, change, 'redirectTo', DESTINATIONS);
        patchChoice(completion, change, 'buttonGoesTo', DESTINATIONS);
        patchUrl(completion, change, 'redirectUrl');
        patchUrl(completion, change, 'buttonUrl');
        if (change.containsKey('redirectDelay')) {
            Object proposed = change.get('redirectDelay');
            Decimal seconds = proposed == null
                ? null
                : requireNumber(proposed, 'Redirect delay');
            if (seconds != null && (seconds < 0 || seconds > 60)) {
                throw refuse('Enter a redirect delay from 0 to 60 seconds.');
            }
            putOrClear(completion, 'redirectDelay', seconds);
        }
    }

    private static void patchUrl(
        Map<String, Object> target,
        Map<String, Object> patch,
        String field
    ) {
        if (!patch.containsKey(field)) {
            return;
        }
        String proposed = optionalString(patch.get(field), field);
        if (proposed == null) {
            target.remove(field);
            return;
        }
        if (!String.isBlank(proposed)) {
            URL parsed;
            try {
                // Match the viewer's HTTP(S) rule while retaining the author's
                // relative path for resolution on the eventual host.
                parsed = new URL(
                    new URL('https://example.invalid/'),
                    proposed.trim()
                );
            } catch (Exception e) {
                throw refuse(
                    'Enter a web URL or relative path for ' + field + '.'
                );
            }
            if (
                URL_CONTROLS.matcher(proposed).find() ||
                !(parsed.getProtocol() == 'http' ||
                parsed.getProtocol() == 'https') ||
                String.isBlank(parsed.getHost())
            ) {
                throw refuse(
                    'Enter an HTTP or HTTPS URL or a relative path for ' +
                        field +
                        '.'
                );
            }
        }
        target.put(field, proposed);
    }

    private static void setAvailability(
        Map<String, Object> spec,
        Map<String, Object> change
    ) {
        onlyKeys(
            change,
            new Set<String>{
                'op',
                'status',
                'opensAt',
                'closesAt',
                'responseCap',
                'closedMessage'
            },
            'Availability'
        );
        Map<String, Object> settings = childMap(spec, 'settings');
        Map<String, Object> stored = childMap(settings, 'availability');
        Map<String, Object> availability = new Map<String, Object>{
            'status' => 'active',
            'opensAt' => null,
            'closesAt' => null,
            'responseCap' => null,
            'closedMessage' => CLOSED_MESSAGE
        };
        availability.putAll(stored);
        if (change.containsKey('status')) {
            availability.put(
                'status',
                requiredChoice(
                    change.get('status'),
                    new Set<String>{ 'active', 'closed' },
                    'Availability status'
                )
            );
        }
        if (change.containsKey('opensAt') || change.containsKey('closesAt')) {
            Datetime opens = dateTimeField(
                change.containsKey('opensAt')
                    ? change.get('opensAt')
                    : availability.get('opensAt'),
                'Opening time'
            );
            Datetime closes = dateTimeField(
                change.containsKey('closesAt')
                    ? change.get('closesAt')
                    : availability.get('closesAt'),
                'Closing time'
            );
            if (
                opens != null &&
                closes != null &&
                opens.getTime() >= closes.getTime()
            ) {
                throw refuse('Closing time must be later than opening time.');
            }
            if (change.containsKey('opensAt')) {
                availability.put('opensAt', utcDateTime(opens));
            }
            if (change.containsKey('closesAt')) {
                availability.put('closesAt', utcDateTime(closes));
            }
        }
        if (change.containsKey('responseCap')) {
            Object limitValue = change.get('responseCap');
            if (limitValue != null) {
                Decimal cap = requireNumber(limitValue, 'Response cap');
                if (
                    cap < 1 ||
                    cap > 2147483647 ||
                    cap != cap.setScale(0, RoundingMode.DOWN)
                ) {
                    throw refuse(
                        'Enter a whole response cap greater than zero.'
                    );
                }
                limitValue = cap.intValue();
            }
            availability.put('responseCap', limitValue);
        }
        if (change.containsKey('closedMessage')) {
            String message = optionalString(
                change.get('closedMessage'),
                'Closed message'
            );
            availability.put(
                'closedMessage',
                message == null || message == '' ? CLOSED_MESSAGE : message
            );
        }
        settings.put('availability', availability);
    }

    private static Datetime dateTimeField(Object value, String field) {
        String text = optionalString(value, field);
        if (String.isBlank(text)) {
            return null;
        }
        if (!ISO_DATE_TIME.matcher(text).matches()) {
            throw refuse(
                field +
                ' must be an ISO date and time with a time zone, such as 2026-12-08T14:00:00Z.'
            );
        }
        // The minute-only syntax is common in datetime controls.
        if (text.length() == 17 || text.length() == 22 && !text.endsWith('Z')) {
            text = text.substring(0, 16) + ':00' + text.substring(16);
        }
        try {
            return (Datetime) JSON.deserialize(
                JSON.serialize(text),
                Datetime.class
            );
        } catch (Exception e) {
            throw refuse(field + ' must be a valid date and time.');
        }
    }

    private static String utcDateTime(Datetime instant) {
        return instant == null
            ? null
            : instant.formatGmt('yyyy-MM-dd\'T\'HH:mm:ss.SSS\'Z\'');
    }

    private static String effectiveLayoutType(Map<String, Object> layout) {
        Object saved = layout?.get('type');
        return saved instanceof String && String.isNotBlank((String) saved)
            ? (String) saved
            : 'scroll';
    }

    private static Map<String, Object> childMap(
        Map<String, Object> parent,
        String field
    ) {
        Object current = parent.get(field);
        if (current == null) {
            Map<String, Object> next = new Map<String, Object>();
            parent.put(field, next);
            return next;
        }
        return requireMap(current, field);
    }

    private static Map<String, Object> requireMap(Object input, String field) {
        Map<String, Object> result = FinalMappingRules.asMap(input);
        if (result == null) {
            throw refuse(field + ' must be a JSON object.');
        }
        return result;
    }

    private static void onlyKeys(
        Map<String, Object> input,
        Set<String> allowed,
        String section
    ) {
        for (String field : input.keySet()) {
            if (!allowed.contains(field)) {
                throw refuse(
                    section +
                        ' does not support "' +
                        field +
                        '". Use the Change Guide for available settings.'
                );
            }
        }
    }

    private static void patchBoolean(
        Map<String, Object> target,
        Map<String, Object> patch,
        String field
    ) {
        if (!patch.containsKey(field)) {
            return;
        }
        Object proposed = patch.get(field);
        if (proposed != null && !(proposed instanceof Boolean)) {
            throw refuse(
                field +
                ' must be true, false, or null to restore the layout default.'
            );
        }
        putOrClear(target, field, proposed);
    }

    private static void patchText(
        Map<String, Object> target,
        Map<String, Object> patch,
        String field,
        Boolean clearEmpty
    ) {
        if (patch.containsKey(field)) {
            String proposed = optionalString(patch.get(field), field);
            putOrClear(
                target,
                field,
                clearEmpty && proposed == '' ? null : proposed
            );
        }
    }

    private static void patchChoice(
        Map<String, Object> target,
        Map<String, Object> patch,
        String field,
        Set<String> allowed
    ) {
        if (patch.containsKey(field)) {
            putOrClear(
                target,
                field,
                optionalChoice(patch.get(field), allowed, field)
            );
        }
    }

    private static String requiredChoice(
        Object input,
        Set<String> allowed,
        String field
    ) {
        String result = requiredString(input, field);
        if (!allowed.contains(result)) {
            List<String> choices = new List<String>(allowed);
            choices.sort();
            throw refuse(
                field + ' must be one of: ' + String.join(choices, ', ') + '.'
            );
        }
        return result;
    }

    private static String optionalChoice(
        Object input,
        Set<String> allowed,
        String field
    ) {
        String proposed = optionalString(input, field);
        return proposed == null ||
            proposed == ''
            ? null
            : requiredChoice(proposed, allowed, field);
    }

    private static String requiredString(Object input, String field) {
        String proposed = optionalString(input, field);
        if (String.isBlank(proposed)) {
            throw refuse(field + ' is required.');
        }
        return proposed;
    }

    private static String optionalString(Object input, String field) {
        if (input != null && !(input instanceof String)) {
            throw refuse(field + ' must be text.');
        }
        return (String) input;
    }

    private static Decimal requireNumber(Object input, String field) {
        if (
            !(input instanceof Decimal ||
            input instanceof Integer ||
            input instanceof Long ||
            input instanceof Double)
        ) {
            throw refuse(field + ' must be a number.');
        }
        return Decimal.valueOf(String.valueOf(input));
    }

    private static void putOrClear(
        Map<String, Object> target,
        String field,
        Object value
    ) {
        if (value == null) {
            target.remove(field);
        } else {
            target.put(field, value);
        }
    }

    private static FinalAiChangeCatalog.RefusalException refuse(
        String message
    ) {
        return new FinalAiChangeCatalog.RefusalException(message);
    }
}
