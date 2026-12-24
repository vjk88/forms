/**
 * Answers inside text (DEFERRED 80): form text may hold `{!el_x}` or
 * `{!el_x|backup words}`, and the live form swaps in the respondent's answer.
 * The browser does that (c/finalAnswerWords); this class is for what the
 * server has to know about such text: which questions it reads, how to point
 * it at a copy's fresh ids, and what to warn about before publishing.
 */
public with sharing class FinalTextAnswers {
    /** 1 = what it reads, 2 = the bar and the backup words. The twin of
     *  TOKEN in c/finalAnswerWords. */
    private static final Pattern TOKEN = Pattern.compile(
        '\\{!([A-Za-z0-9_$][\\w$.:-]*)(\\|[^{}]*)?\\}'
    );
    private static final Set<String> TEXT_BLOCKS = new Set<String>{
        'richText',
        'callout'
    };

    /** One text on the form that can show answers. */
    private class FormText {
        /** The Display text or Callout it's in. */
        String elementId;
        String name;
        String text;
    }

    /** What a text reads (question ids), each once, in the order written. */
    public static Set<String> readsOf(String text) {
        Set<String> out = new Set<String>();
        if (text == null || !text.contains('{!')) {
            return out;
        }
        Matcher found = TOKEN.matcher(text);
        while (found.find()) {
            out.add(found.group(1));
        }
        return out;
    }

    /** Points every placeholder at a new id (copy, import). An id that isn't
     *  in the map stays as it is. */
    public static String renameReads(
        String text,
        Map<String, String> freshIdByOld
    ) {
        if (text == null || !text.contains('{!')) {
            return text;
        }
        List<String> out = new List<String>();
        Integer done = 0;
        Matcher found = TOKEN.matcher(text);
        while (found.find()) {
            String fresh = freshIdByOld.get(found.group(1));
            if (fresh != null) {
                out.add(text.substring(done, found.start(1)));
                out.add(fresh);
                done = found.end(1);
            }
        }
        out.add(text.substring(done));
        return String.join(out, '');
    }

    /** Does this element's own text (config.html) show answers? */
    public static Boolean isAnswerText(Map<String, Object> element) {
        return element != null &&
            element.get('type') instanceof String &&
            TEXT_BLOCKS.contains((String) element.get('type'));
    }

    /**
     * Text that shows an answer it can't have: the question is gone, or it
     * now sits in a repeating section and has several answers. The backup
     * words show instead, so this is a warning and never stops a publish.
     */
    public static List<FinalPublishWarnings.ChoiceProblem> problems(
        Map<String, Object> spec
    ) {
        List<FinalPublishWarnings.ChoiceProblem> out = new List<FinalPublishWarnings.ChoiceProblem>();
        if (spec == null) {
            return out;
        }
        Set<String> single = new Set<String>();
        Map<String, String> repeating = new Map<String, String>();
        List<FormText> texts = new List<FormText>();
        for (Object pageObj : FinalMappingRules.asList(spec.get('pages'))) {
            Map<String, Object> page = FinalMappingRules.asMap(pageObj);
            for (
                Object secObj : FinalMappingRules.asList(page?.get('sections'))
            ) {
                Map<String, Object> sec = FinalMappingRules.asMap(secObj);
                for (
                    Object elObj : FinalMappingRules.asList(
                        sec?.get('elements')
                    )
                ) {
                    Map<String, Object> el = FinalMappingRules.asMap(elObj);
                    String id = str(el?.get('id'));
                    if (id == null) {
                        continue;
                    }
                    if (isAnswerText(el)) {
                        texts.add(textOf(el, id));
                    } else if (sec.get('repeat') == null) {
                        single.add(id);
                    } else {
                        repeating.put(id, str(el.get('label')));
                    }
                }
            }
        }
        for (FormText t : texts) {
            Boolean gone = false;
            for (String id : readsOf(t.text)) {
                if (repeating.containsKey(id)) {
                    String label = repeating.get(id);
                    out.add(
                        problem(
                            t,
                            'shows the answer to ' +
                                (String.isBlank(label)
                                    ? 'a question'
                                    : '“' + label + '”') +
                                ', which is in a repeating section and can have several answers. Insert another answer.'
                        )
                    );
                } else if (!single.contains(id)) {
                    gone = true;
                }
            }
            if (gone) {
                out.add(
                    problem(
                        t,
                        'shows the answer to a question that’s no longer on the form. Take out the part that starts with {! or insert another answer.'
                    )
                );
            }
        }
        return out;
    }

    private static FormText textOf(Map<String, Object> el, String id) {
        FormText t = new FormText();
        t.elementId = id;
        t.name = str(el.get('label'));
        if (String.isBlank(t.name)) {
            t.name = el.get('type') == 'callout' ? 'Callout' : 'Display text';
        }
        t.text = str(FinalMappingRules.asMap(el.get('config'))?.get('html'));
        return t;
    }

    private static FinalPublishWarnings.ChoiceProblem problem(
        FormText t,
        String what
    ) {
        FinalPublishWarnings.ChoiceProblem p = new FinalPublishWarnings.ChoiceProblem();
        p.elementId = t.elementId;
        p.label = t.name;
        p.text =
            '“' +
            t.name +
            '” ' +
            what +
            ' Until then, people see the backup words, or nothing.';
        return p;
    }

    private static String str(Object value) {
        return value instanceof String ? (String) value : null;
    }
}
