/**
 * After-submit outcomes (DEFERRED 79): `settings.completion.outcomes`, the
 * different thank-yous and redirects a form shows depending on the answers.
 * The browser picks the outcome (c/finalOutcomes); this is the server's view
 * of the same list for publish checks, imports and AI edits.
 */
public with sharing class FinalOutcomes {
    /** The question types a condition can read, as in the Studio's picker. */
    private static final Set<String> SOURCE_TYPES = new Set<String>{
        'field',
        'yesNo',
        'imageChoice',
        'formula',
        'nps',
        'rating',
        'scale',
        'emojiScale',
        'likert'
    };

    /** A full http(s) address, or a path on the page's own site. */
    private static final Pattern WEB_ADDRESS = Pattern.compile(
        '(?is)https?://[^\\s/?#]+([/?#].*)?|/(?!/).*'
    );

    /**
     * @param spec An authoring specification, or null.
     * @return Its outcomes in order; entries that aren't objects are skipped.
     */
    public static List<Map<String, Object>> listOf(Map<String, Object> spec) {
        List<Map<String, Object>> out = new List<Map<String, Object>>();
        Map<String, Object> settings = FinalMappingRules.asMap(
            spec?.get('settings')
        );
        Map<String, Object> completion = FinalMappingRules.asMap(
            settings?.get('completion')
        );
        for (
            Object raw : FinalMappingRules.asList(completion?.get('outcomes'))
        ) {
            Map<String, Object> outcome = FinalMappingRules.asMap(raw);
            if (outcome != null) {
                out.add(outcome);
            }
        }
        return out;
    }

    /**
     * What stops an outcome from working, one per outcome. Publish refuses
     * these: a respondent would silently get the wrong ending. The Studio
     * shows the same reasons on each row (outcomeProblem in c/finalOutcomes).
     * @param spec The specification being published.
     * @return Problems naming the outcome and where to fix it.
     */
    public static List<FinalPublishWarnings.ChoiceProblem> problems(
        Map<String, Object> spec
    ) {
        List<FinalPublishWarnings.ChoiceProblem> out = new List<FinalPublishWarnings.ChoiceProblem>();
        List<Map<String, Object>> outcomes = listOf(spec);
        if (outcomes.isEmpty()) {
            return out;
        }
        Set<String> offered = sourcesOf(spec);
        for (Integer i = 0; i < outcomes.size(); i++) {
            String reason = problemOf(outcomes[i], offered);
            if (reason == null) {
                continue;
            }
            FinalPublishWarnings.ChoiceProblem p = new FinalPublishWarnings.ChoiceProblem();
            p.text =
                'Design › Advanced design › Finish, outcome “' +
                nameOf(outcomes[i], i) +
                '”: ' +
                reason;
            out.add(p);
        }
        return out;
    }

    /** "Unhappy", or "Outcome 2" while the author hasn't named it. */
    private static String nameOf(Map<String, Object> outcome, Integer index) {
        String name = text(outcome.get('name'));
        return String.isBlank(name) ? 'Outcome ' + (index + 1) : name.trim();
    }

    private static String problemOf(
        Map<String, Object> outcome,
        Set<String> offered
    ) {
        Map<String, Object> whenBlock = FinalMappingRules.asMap(
            outcome.get('when')
        );
        List<Object> rules = FinalMappingRules.asList(whenBlock?.get('rules'));
        if (String.isBlank(text(outcome.get('id'))) || rules.isEmpty()) {
            return 'Add a condition, or this outcome is never used.';
        }
        for (Integer i = 0; i < rules.size(); i++) {
            if (isUnfinished(FinalMappingRules.asMap(rules[i]))) {
                return rules.size() == 1
                    ? 'Finish the condition.'
                    : 'Finish condition ' + (i + 1) + ', or remove it.';
            }
        }
        if (
            whenBlock.get('logic') == 'custom' &&
            !FinalAiRules.isCustomLogic(
                text(whenBlock.get('customLogic')),
                rules.size()
            )
        ) {
            return 'Finish the custom logic.';
        }
        for (Object raw : rules) {
            String source = text(FinalMappingRules.asMap(raw)?.get('source'));
            if (!offered.contains(source)) {
                return 'A condition reads a question that was removed or is in a repeating section. Edit the conditions.';
            }
        }
        Boolean toast = outcome.get('mode') == 'toast';
        if (
            (toast || outcome.get('autoRedirect') == true) &&
            outcome.get('redirectTo') == 'url' &&
            !isWebAddress(outcome.get('redirectUrl'))
        ) {
            return 'Enter the web address to redirect to, starting with https://.';
        }
        if (
            !toast &&
            outcome.get('actionButton') != false &&
            outcome.get('buttonGoesTo') == 'url' &&
            !isWebAddress(outcome.get('buttonUrl'))
        ) {
            return 'Enter the web address the button opens, starting with https://.';
        }
        return null;
    }

    /** Conditions are saved as they are typed, so one can be half done. */
    private static Boolean isUnfinished(Map<String, Object> rule) {
        String operator = text(rule?.get('operator'));
        Object value = rule?.get('value');
        return String.isBlank(text(rule?.get('source'))) ||
            String.isBlank(operator) ||
            (operator != 'isBlank' &&
            operator != 'isNotBlank' &&
            (value == null || String.isBlank(String.valueOf(value))));
    }

    private static Boolean isWebAddress(Object value) {
        String url = text(value);
        return String.isNotBlank(url) &&
            WEB_ADDRESS.matcher(url.trim()).matches();
    }

    /** Questions with one answer per form: none inside a repeating section. */
    private static Set<String> sourcesOf(Map<String, Object> spec) {
        Set<String> ids = new Set<String>();
        for (Object rawPage : FinalMappingRules.asList(spec.get('pages'))) {
            Map<String, Object> page = FinalMappingRules.asMap(rawPage);
            for (
                Object rawSection : FinalMappingRules.asList(
                    page?.get('sections')
                )
            ) {
                Map<String, Object> section = FinalMappingRules.asMap(
                    rawSection
                );
                if (section == null || section.get('repeat') != null) {
                    continue;
                }
                for (
                    Object rawElement : FinalMappingRules.asList(
                        section.get('elements')
                    )
                ) {
                    Map<String, Object> element = FinalMappingRules.asMap(
                        rawElement
                    );
                    if (SOURCE_TYPES.contains(text(element?.get('type')))) {
                        ids.add(text(element.get('id')));
                    }
                }
            }
        }
        return ids;
    }

    private static String text(Object value) {
        return value instanceof String ? (String) value : null;
    }
}
