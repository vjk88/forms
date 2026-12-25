/**
 * What an author should know BEFORE they publish (FREEFORM_SPEC §6.3, D12/D20).
 *
 * These are warnings, never blocks. Each one describes a consequence the
 * author cannot see from the canvas — answers already collected under a
 * different shape, or a question that will fail for the audience the form is
 * open to. The author decides; this class only makes the cost visible.
 *
 * Nothing here writes. It compares the draft about to be published against
 * the version currently live, and against what has already been stored.
 */
public with sharing class FinalPublishWarnings {
    /** What the publish dialog shows: what refuses, then what to know. */
    public class PublishCheck {
        /** Null for first publication. False means no recent signal, not proof of inactivity. */
        @AuraEnabled
        public Boolean recentActivity;
        /** Whole minutes since the last visit; null without recent activity. */
        @AuraEnabled
        public Integer lastActivityMinutes;
        /** Whole minutes since someone searched or uploaded; null if nobody did. */
        @AuraEnabled
        public Integer fillingMinutes;
        @AuraEnabled
        public List<String> blockers = new List<String>();
        @AuraEnabled
        public List<String> warnings = new List<String>();
        /** The same, each placed where the author fixes it (the dialog groups them). */
        @AuraEnabled
        public List<Item> items = new List<Item>();
    }

    /** One thing to fix or know, and where it lives in the Studio. */
    public class Item {
        /** 'blocker' (publish is refused) or 'warning'. */
        @AuraEnabled
        public String severity;
        /** The Studio tab it's on: 'build' or 'data'. */
        @AuraEnabled
        public String area;
        /** Data: the mapping step, "Step 2 · Contact", and the part of it. */
        @AuraEnabled
        public String actionId;
        @AuraEnabled
        public String step;
        @AuraEnabled
        public String section;
        /** Build: the question it's about, when it's still on the form. */
        @AuraEnabled
        public String elementId;
        @AuraEnabled
        public String elementLabel;
        /** The sentence itself, without the where. */
        @AuraEnabled
        public String text;
        /** A question several steps rely on: said once, with every use. */
        @AuraEnabled
        public String questionKey;
        @AuraEnabled
        public String questionUse;
        /** For such a question: why, the fix, and where it's made. */
        @AuraEnabled
        public String questionWhy;
        @AuraEnabled
        public String questionFix;
        @AuraEnabled
        public String fixKind;
        @AuraEnabled
        public String fixId;
    }

    private static Item buildItem(String text, String elementId, String label) {
        Item i = new Item();
        i.severity = FinalMappingValidator.WARNING;
        i.area = 'build';
        i.text = text;
        i.elementId = elementId;
        i.elementLabel = label;
        return i;
    }

    /**
     * @param formId  the form about to be published
     * @param specJson the draft being published
     * @return blockers (publishing will be refused) and warnings (plain
     *         sentences, in the order an author should read them)
     */
    @AuraEnabled
    public static PublishCheck forPublish(Id formId, String specJson) {
        PublishCheck check = new PublishCheck();
        List<String> warnings = new List<String>();
        if (formId == null || String.isBlank(specJson)) {
            check.warnings = warnings;
            return check;
        }
        Map<String, Object> draft;
        try {
            draft = (Map<String, Object>) JSON.deserializeUntyped(specJson);
        } catch (Exception e) {
            // publish itself will refuse it, and say why
            check.warnings = warnings;
            return check;
        }

        Map<String, Map<String, Object>> newQuestions = questionsOf(draft);
        Map<String, Map<String, Object>> liveQuestions = questionsOf(
            liveSpec(formId, check)
        );
        Set<String> answered = answeredElementKeys(formId);

        // 1. A question whose answers will now land in a different column.
        //    Old rows keep their own Answer_Type__c, so reporting sees one
        //    question stored two ways - worth knowing, not worth blocking.
        //
        //    LATENT (D26, found 2026-09-20). No author can reach this today:
        //    nothing in the Studio writes a question's inputType or its root
        //    type. A type is fixed when the question is dragged from the
        //    palette; delete-then-re-add is a DIFFERENT question with a new
        //    id, which is warning 2; and importForm always creates a new
        //    Draft form, which has no answers to warn about. Kept because it
        //    is correct and cheap, and becomes live the day a change-type
        //    control exists. Its tests build the before/after specs directly,
        //    which is exactly why the gap went unnoticed - do not read them
        //    as evidence that the path works.
        for (String elementId : newQuestions.keySet()) {
            if (!liveQuestions.containsKey(elementId)) {
                continue;
            }
            if (!answered.contains(elementId)) {
                continue;
            }
            String was = FinalSubmitService.answerTypeOf(
                liveQuestions.get(elementId)
            );
            String now = FinalSubmitService.answerTypeOf(
                newQuestions.get(elementId)
            );
            if (was == now) {
                continue;
            }
            String text =
                'Answers already collected for "' +
                labelOf(liveQuestions.get(elementId), elementId) +
                '" are stored as ' +
                was.toLowerCase() +
                '. New answers will be stored as ' +
                now.toLowerCase() +
                ', so reports will show this question in two places.';
            warnings.add(text);
            check.items.add(
                buildItem(
                    text,
                    elementId,
                    labelOf(newQuestions.get(elementId), elementId)
                )
            );
        }

        // 2. A question that has answers, being removed. Re-adding it later
        //    mints a NEW id, which reports treat as a different question.
        for (String elementId : liveQuestions.keySet()) {
            if (newQuestions.containsKey(elementId)) {
                continue;
            }
            if (!answered.contains(elementId)) {
                continue;
            }
            String text =
                'You are removing "' +
                labelOf(liveQuestions.get(elementId), elementId) +
                '", which already has answers. They stay on their' +
                ' submissions, but adding the question back later counts' +
                ' as a different question.';
            warnings.add(text);
            check.items.add(buildItem(text, null, null));
        }

        // 3. Public access + file questions, said ONLY when guest uploads
        //    are not set up (DEFERRED #53 made them work; #75). The two gates
        //    Apex can see are checked; the site's "Allow guest users to
        //    access public APIs" preference is not visible from here, so a
        //    clean check is not a guarantee (RUNTIME_NOTES uploads checklist).
        if (isPublic(formId)) {
            List<String> fileQuestions = fileQuestionLabels(draft);
            String gap = fileQuestions.isEmpty() ? null : guestUploadGap();
            if (gap != null) {
                String text =
                    '"' +
                    String.join(fileQuestions, '", "') +
                    '" cannot take files from people who are not signed' +
                    ' in: ' +
                    gap;
                warnings.add(text);
                check.items.add(buildItem(text, null, null));
            }
            // 4. Public access + lookups guests can't search: the guest gets
            //    a "Sign in to search" note, and a required one can never be
            //    answered, so the form can't be sent without signing in.
            for (ChoiceProblem p : guestUnsearchableLookups(draft)) {
                warnings.add(p.text);
                check.items.add(buildItem(p.text, p.elementId, p.label));
            }
        }

        // 5. A picture with neither a label nor a description: a screen
        //    reader can only call it "Untitled" (DEFERRED #25). A warning,
        //    one per question, pointing at the question.
        for (ChoiceProblem p : namelessPictures(draft)) {
            warnings.add(p.text);
            check.items.add(buildItem(p.text, p.elementId, p.label));
        }

        // 6. "Email me a copy" that some people can't use, or that may go
        //    somewhere they don't expect (IMPL_PLAN_FORM_EMAILS).
        for (ChoiceProblem p : copyEmailNotes(draft)) {
            warnings.add(p.text);
            Item i = buildItem(p.text, p.elementId, p.label);
            if (p.elementId == null) {
                i.area = ''; // the text names the setting
            }
            check.items.add(i);
        }

        // 7. Text that shows an answer it can't have (DEFERRED 80).
        for (ChoiceProblem p : FinalTextAnswers.problems(draft)) {
            warnings.add(p.text);
            Item i = buildItem(p.text, p.elementId, p.label);
            if (p.elementId == null) {
                i.area = ''; // the text names Design › Finish
            }
            check.items.add(i);
        }

        // Every choice option needs a label and a value, and no two values
        // may be the same: an answer is stored as its value, and Autofill
        // picks an option by its value only (owner 2026-09-27).
        for (ChoiceProblem p : choiceOptionProblems(draft)) {
            check.blockers.add(p.text);
            Item i = new Item();
            i.severity = FinalMappingValidator.BLOCKER;
            i.area = 'build';
            i.text = p.text;
            i.elementId = p.elementId;
            i.elementLabel = p.label;
            check.items.add(i);
        }

        // The checkbox of a consent question is named by its label, so a
        // blank one can't be published (accessibility R3). Publish refuses it
        // too (FinalSpecController.publishSpec); drafts still save.
        for (ChoiceProblem p : consentLabelProblems(draft)) {
            check.blockers.add(p.text);
            Item i = new Item();
            i.severity = FinalMappingValidator.BLOCKER;
            i.area = 'build';
            i.text = p.text;
            i.elementId = p.elementId;
            i.elementLabel = p.label;
            check.items.add(i);
        }

        // Fill from a link (DEFERRED 56): bad or repeated tags, tags where no
        // link may fill, stale choice defaults, unusable tracking fields.
        // Publish refuses these too (FinalSpecController.publishSpec).
        for (ChoiceProblem p : linkProblems(draft)) {
            check.blockers.add(p.text);
            Item i = new Item();
            i.severity = FinalMappingValidator.BLOCKER;
            // a tracking problem belongs to no question: the dialog shows
            // just its text (which names Settings › Access & invitations)
            i.area = p.elementId == null ? '' : 'build';
            i.text = p.text;
            i.elementId = p.elementId;
            i.elementLabel = p.elementId == null ? null : p.label;
            check.items.add(i);
        }

        // After-submit outcomes that can't work (DEFERRED 79). The text names
        // Design › Finish. Publish refuses these too.
        for (ChoiceProblem p : FinalOutcomes.problems(draft)) {
            check.blockers.add(p.text);
            Item i = new Item();
            i.severity = FinalMappingValidator.BLOCKER;
            i.area = '';
            i.text = p.text;
            check.items.add(i);
        }

        // Calculated answers (#78 §11): a formula that fails Check syntax, a
        // loop through formulas and rules, names, limits. Publish refuses
        // these too (FinalSpecController.publishSpec).
        for (FinalFormulaSpec.Problem p : FinalFormulaSpec.problems(draft)) {
            check.blockers.add(p.text);
            Item i = new Item();
            i.severity = FinalMappingValidator.BLOCKER;
            i.area = 'build';
            i.text = p.text;
            i.elementId = p.elementId;
            i.elementLabel = p.label;
            check.items.add(i);
        }

        // A record lookup that doesn't say what it searches can't be used:
        // signed-in people get an error, guests get nothing, and a required
        // one can never be answered (IMPL_PLAN_F2_AUTOFILL 6.0). Publish
        // refuses it too (FinalSpecController.publishSpec).
        for (Map<String, Object> el : lookupsWithoutObject(draft)) {
            String label = labelOf(el, 'A record lookup');
            String text = 'Choose which object “' + label + '” searches.';
            check.blockers.add(text);
            Item i = new Item();
            i.severity = FinalMappingValidator.BLOCKER;
            i.area = 'build';
            i.text = text;
            i.elementId = (String) el.get('id');
            i.elementLabel = label;
            check.items.add(i);
        }

        // A question linked to a field that's gone or that the author can
        // no longer use: submit would quietly drop its answers (review
        // 7-6). Publish refuses it too (FinalSpecController.publishSpec).
        for (ChoiceProblem p : bindingProblems(draft)) {
            check.blockers.add(p.text);
            Item i = new Item();
            i.severity = FinalMappingValidator.BLOCKER;
            i.area = p.elementId == null ? '' : 'build';
            i.text = p.text;
            i.elementId = p.elementId;
            i.elementLabel = p.elementId == null ? null : p.label;
            check.items.add(i);
        }

        // Mapping (FREEFORM_F2_MAPPING_SPEC section 7): the same validator
        // publishSpec runs, without throwing, so the author sees it first.
        try {
            for (
                FinalMappingValidator.Diagnostic d : FinalMappingValidator.validate(
                    draft,
                    formId
                )
            ) {
                if (d.severity == FinalMappingValidator.BLOCKER) {
                    check.blockers.add(d.message);
                } else {
                    warnings.add(d.message);
                }
                Item i = new Item();
                i.severity = d.severity;
                i.area = 'data';
                i.actionId = d.actionId;
                i.step = d.step;
                i.section = d.section;
                i.text = d.text;
                i.questionKey = d.questionKey;
                i.elementLabel = d.questionLabel;
                i.questionUse = d.questionUse;
                i.questionWhy = d.questionWhy;
                i.questionFix = d.questionFix;
                i.fixKind = d.fixKind;
                i.fixId = d.fixId;
                check.items.add(i);
            }
        } catch (Exception e) {
            String text = 'The mapping couldn’t be checked. Publishing will be refused until it can be.';
            check.blockers.add(text);
            Item i = new Item();
            i.severity = FinalMappingValidator.BLOCKER;
            i.area = 'data';
            i.text = text;
            check.items.add(i);
        }
        check.warnings = warnings;
        return check;
    }

    /**
     * What an author should know about the respondent's copy. The Emails
     * section says the same while they set it up (c/finalFormEmails).
     */
    @TestVisible
    private static List<ChoiceProblem> copyEmailNotes(
        Map<String, Object> spec
    ) {
        List<ChoiceProblem> out = new List<ChoiceProblem>();
        FinalEmailService.Settings settings = FinalEmailService.settingsOf(
            spec
        );
        if (!settings.copy) {
            return out;
        }
        if (settings.question == null) {
            out.add(
                emailNote(
                    FinalEmailService.emailQuestions(spec).isEmpty()
                        ? 'Only signed-in people can request a copy. Add an email question outside a repeating section to offer copies to guests.'
                        : 'Choose an email question. Until then only signed-in people can request a copy.'
                )
            );
        } else if (canHide(spec, (String) settings.question.get('id'))) {
            ChoiceProblem p = new ChoiceProblem();
            p.elementId = (String) settings.question.get('id');
            p.label = labelOf(settings.question, p.elementId);
            p.text =
                'A rule can hide “' +
                p.label +
                '”. Guests can ask for an emailed copy only when they see and answer it.';
            out.add(p);
        }
        if (settings.salesforceFirst) {
            out.add(
                emailNote(
                    'The copy can go to a different address than the one someone typed.'
                )
            );
        }
        Map<String, Object> mapping = asMap(spec.get('mapping'));
        for (
            Object a : asList(mapping == null ? null : mapping.get('actions'))
        ) {
            Map<String, Object> action = asMap(a);
            if (action != null && action.get('object') == 'Contact') {
                out.add(
                    emailNote(
                        'We match the respondent when they submit. A Contact found or created later by mapping won’t change the match or get another copy.'
                    )
                );
                break;
            }
        }
        return out;
    }

    private static ChoiceProblem emailNote(String text) {
        ChoiceProblem p = new ChoiceProblem();
        p.text = 'Form settings › Emails: ' + text;
        return p;
    }

    /** A rule on the question, its section or its page. */
    private static Boolean canHide(Map<String, Object> spec, String elementId) {
        for (Object p : asList(spec.get('pages'))) {
            Map<String, Object> page = asMap(p);
            for (
                Object s : asList(page == null ? null : page.get('sections'))
            ) {
                Map<String, Object> sec = asMap(s);
                for (
                    Object e : asList(sec == null ? null : sec.get('elements'))
                ) {
                    Map<String, Object> el = asMap(e);
                    if (el != null && el.get('id') == elementId) {
                        return FinalMappingRules.hasRule(page) ||
                            FinalMappingRules.hasRule(sec) ||
                            FinalMappingRules.hasRule(el);
                    }
                }
            }
        }
        return false;
    }

    /** Every question in a spec, by element id. Content blocks are skipped. */
    /**
     * Record lookups with no object: unbound (so no field says which object)
     * and no object picked. Bound lookups take theirs from the field.
     */
    public static List<Map<String, Object>> lookupsWithoutObject(
        Map<String, Object> spec
    ) {
        List<Map<String, Object>> out = new List<Map<String, Object>>();
        if (spec == null) {
            return out;
        }
        for (Object pageObj : asList(spec.get('pages'))) {
            Map<String, Object> page = asMap(pageObj);
            for (
                Object secObj : asList(
                    page == null ? null : page.get('sections')
                )
            ) {
                Map<String, Object> sec = asMap(secObj);
                collectLookupsWithoutObject(
                    asList(sec == null ? null : sec.get('elements')),
                    out
                );
            }
        }
        return out;
    }

    private static void collectLookupsWithoutObject(
        List<Object> elements,
        List<Map<String, Object>> out
    ) {
        for (Object elObj : elements) {
            Map<String, Object> el = asMap(elObj);
            if (el == null) {
                continue;
            }
            // a repeating group carries its own elements
            collectLookupsWithoutObject(asList(el.get('elements')), out);
            Map<String, Object> cfg = asMap(el.get('config'));
            if (cfg == null || cfg.get('inputType') != 'reference') {
                continue;
            }
            Map<String, Object> binding = asMap(el.get('binding'));
            if (binding != null && binding.get('field') != null) {
                continue;
            }
            Map<String, Object> lookup = asMap(el.get('lookupConfig'));
            Boolean named =
                isSet(cfg.get('referenceTo')) ||
                (lookup != null && isSet(lookup.get('targetObject')));
            if (!named) {
                out.add(el);
            }
        }
    }

    /**
     * Lookups a guest can't search on a public form. The server answers a
     * guest's search only when the lookup's "Allow guests" switch is on
     * (FinalLookupController.guestSearch); anything else shows guests a
     * "Sign in to search" note. One warning per such lookup, with the fix the
     * author can make (a lookup to several kinds of record has none).
     */
    public static List<ChoiceProblem> guestUnsearchableLookups(
        Map<String, Object> spec
    ) {
        List<ChoiceProblem> out = new List<ChoiceProblem>();
        if (spec == null) {
            return out;
        }
        for (Object pageObj : asList(spec.get('pages'))) {
            Map<String, Object> page = asMap(pageObj);
            for (
                Object secObj : asList(
                    page == null ? null : page.get('sections')
                )
            ) {
                Map<String, Object> sec = asMap(secObj);
                collectGuestUnsearchable(
                    asList(sec == null ? null : sec.get('elements')),
                    out
                );
            }
        }
        return out;
    }

    private static void collectGuestUnsearchable(
        List<Object> elements,
        List<ChoiceProblem> out
    ) {
        for (Object elObj : elements) {
            Map<String, Object> el = asMap(elObj);
            if (el == null) {
                continue;
            }
            collectGuestUnsearchable(asList(el.get('elements')), out);
            Map<String, Object> cfg = asMap(el.get('config'));
            Object input = cfg == null ? null : cfg.get('inputType');
            Map<String, Object> lookup = asMap(el.get('lookupConfig'));
            if (input != 'reference' && input != 'lookup' && lookup == null) {
                continue;
            }
            if (lookup != null && lookup.get('allowGuest') == true) {
                continue;
            }
            String label = labelOf(el, 'A lookup');
            Boolean polymorphic = cfg != null && cfg.get('polymorphic') == true;
            String fix;
            if (polymorphic) {
                fix = 'A lookup to several kinds of record can’t be searched without signing in.';
            } else if (
                cfg != null &&
                cfg.get('renderAs') == 'Filtered_Search'
            ) {
                fix = 'To let them, tick “Let people filling this form anonymously search it” under its Lookup results.';
            } else {
                fix = 'To let them, set its Appearance to “Search with filters”, then tick “Let people filling this form anonymously search it”.';
            }
            ChoiceProblem p = new ChoiceProblem();
            p.elementId = el.get('id') instanceof String
                ? (String) el.get('id')
                : null;
            p.label = label;
            p.text =
                'People who aren’t signed in can’t search “' +
                label +
                '”' +
                (el.get('required') == true
                    ? ', and because it’s required they can’t submit this form. '
                    : ', so they can’t answer it. ') +
                fix;
            out.add(p);
        }
    }

    private static Boolean isSet(Object o) {
        return o instanceof String && String.isNotBlank((String) o);
    }

    private static Map<String, Map<String, Object>> questionsOf(
        Map<String, Object> spec
    ) {
        Map<String, Map<String, Object>> out = new Map<String, Map<String, Object>>();
        if (spec == null) {
            return out;
        }
        for (Object pageObj : asList(spec.get('pages'))) {
            Map<String, Object> page = asMap(pageObj);
            for (
                Object secObj : asList(
                    page == null ? null : page.get('sections')
                )
            ) {
                Map<String, Object> sec = asMap(secObj);
                for (
                    Object elObj : asList(
                        sec == null ? null : sec.get('elements')
                    )
                ) {
                    Map<String, Object> el = asMap(elObj);
                    if (el == null || !(el.get('id') instanceof String)) {
                        continue;
                    }
                    if (!isQuestion(el)) {
                        continue;
                    }
                    out.put((String) el.get('id'), el);
                }
            }
        }
        return out;
    }

    private static final Set<String> BLOCK_TYPES = new Set<String>{
        'richText',
        'image',
        'callout',
        'divider',
        'spacer'
    };

    public static Boolean isQuestion(Map<String, Object> el) {
        Object t = el.get('type');
        String type = t instanceof String ? (String) t : '';
        return !BLOCK_TYPES.contains(type) && type != 'file';
    }

    /** Test seam: custom metadata rows can't be inserted in a test. */
    @TestVisible
    private static Boolean guestAdmittedForTest;

    /**
     * Why a guest can't upload, in the author's words, or null when the
     * gates Apex can see are open: uploads switched on for the org, and at
     * least one site guest user enrolled and admitted in
     * Final_Upload_Policy__mdt (the same gates FinalUploadPolicy.enabled()
     * applies to the guest at upload time).
     */
    private static String guestUploadGap() {
        if (!FinalUploadPolicy.switchedOn()) {
            return 'file uploads are switched off for your org. An admin turns' +
                ' on "Enable native form uploads" in Final Settings, under' +
                ' File uploads. Then publish this form again.';
        }
        Boolean admitted = guestAdmittedForTest;
        if (admitted == null) {
            admitted = false;
            for (
                Final_Upload_Policy__mdt p : Final_Upload_Policy__mdt.getAll()
                    .values()
            ) {
                if (
                    String.isNotBlank(p.Guest_User_Id__c) &&
                    p.Admission_Enabled__c
                ) {
                    admitted = true;
                    break;
                }
            }
        }
        return admitted
            ? null
            : 'no site guest user is allowed to upload yet. An admin adds' +
              ' the site\'s guest user to the Final Upload Policy custom' +
              ' metadata, with Admission Enabled ticked.';
    }

    private static List<String> fileQuestionLabels(Map<String, Object> spec) {
        List<String> out = new List<String>();
        for (Object pageObj : asList(spec.get('pages'))) {
            Map<String, Object> page = asMap(pageObj);
            for (
                Object secObj : asList(
                    page == null ? null : page.get('sections')
                )
            ) {
                Map<String, Object> sec = asMap(secObj);
                for (
                    Object elObj : asList(
                        sec == null ? null : sec.get('elements')
                    )
                ) {
                    Map<String, Object> el = asMap(elObj);
                    Object t = el == null ? null : el.get('type');
                    if (t instanceof String && (String) t == 'file') {
                        out.add(labelOf(el, 'A file question'));
                    }
                }
            }
        }
        return out;
    }

    /** One choice question whose options can't be published. */
    public class ChoiceProblem {
        public String elementId;
        public String label;
        public String text;
        /** A field or object link whose target no longer exists (Home's
         *  "Needs attention" counts these; "you can't edit it" is not one). */
        public Boolean gone = false;
    }

    /**
     * Picture-choice questions with at least one picture that has no label
     * and no description (`alt`). One problem per question.
     */
    public static List<ChoiceProblem> namelessPictures(
        Map<String, Object> spec
    ) {
        List<ChoiceProblem> out = new List<ChoiceProblem>();
        Map<String, Map<String, Object>> questions = questionsOf(spec);
        for (String elementId : questions.keySet()) {
            Map<String, Object> el = questions.get(elementId);
            if (!'imageChoice'.equals(el.get('type'))) {
                continue;
            }
            Map<String, Object> cfg = asMap(el.get('config'));
            for (
                Object optObj : asList(cfg == null ? null : cfg.get('options'))
            ) {
                Map<String, Object> opt = asMap(optObj);
                if (
                    opt == null ||
                    isBlankText(opt.get('url')) ||
                    !isBlankText(opt.get('label')) ||
                    !isBlankText(opt.get('alt'))
                ) {
                    continue;
                }
                ChoiceProblem p = new ChoiceProblem();
                p.elementId = elementId;
                p.label = labelOf(el, 'A picture question');
                p.text =
                    'A picture in “' +
                    p.label +
                    '” has no label or description, so screen readers' +
                    ' can’t tell what it is.';
                out.add(p);
                break;
            }
        }
        return out;
    }

    private static Boolean isBlankText(Object value) {
        return !(value instanceof String) || String.isBlank((String) value);
    }

    private static final Set<String> CHOICE_RENDERS = new Set<String>{
        'Dropdown',
        'Radio_Buttons',
        'Checkbox_Group'
    };

    /**
     * Choice questions with an option missing its label or value, or two
     * options sharing a value (exact match, as Autofill compares).
     */
    public static List<ChoiceProblem> choiceOptionProblems(
        Map<String, Object> spec
    ) {
        List<ChoiceProblem> out = new List<ChoiceProblem>();
        if (spec == null) {
            return out;
        }
        for (Object pageObj : asList(spec.get('pages'))) {
            Map<String, Object> page = asMap(pageObj);
            for (
                Object secObj : asList(
                    page == null ? null : page.get('sections')
                )
            ) {
                Map<String, Object> sec = asMap(secObj);
                collectChoiceProblems(
                    asList(sec == null ? null : sec.get('elements')),
                    out
                );
            }
        }
        return out;
    }

    private static void collectChoiceProblems(
        List<Object> elements,
        List<ChoiceProblem> out
    ) {
        for (Object elObj : elements) {
            Map<String, Object> el = asMap(elObj);
            if (el == null) {
                continue;
            }
            collectChoiceProblems(asList(el.get('elements')), out);
            Map<String, Object> cfg = asMap(el.get('config'));
            if (
                cfg == null ||
                !CHOICE_RENDERS.contains(String.valueOf(cfg.get('renderAs')))
            ) {
                continue;
            }
            List<Object> options = asList(cfg.get('options'));
            if (options.isEmpty()) {
                continue; // nothing authored to check
            }
            // Bound picklists land here too: the Studio copies their values
            // into config.options, and Salesforce's values already pass.
            Boolean multi = cfg.get('renderAs') == 'Checkbox_Group';
            String label = labelOf(el, 'A choice question');
            Boolean missing = false;
            String repeated = null;
            String reserved = null;
            String splits = null;
            Set<String> seen = new Set<String>();
            for (Object o : options) {
                Map<String, Object> opt = asMap(o);
                String l = opt == null ? null : textOf(opt.get('label'));
                String v = opt == null ? null : textOf(opt.get('value'));
                if (String.isBlank(l) || String.isBlank(v)) {
                    missing = true;
                } else if (v == '__other__') {
                    reserved = v;
                } else if (multi && v.contains(';') && splits == null) {
                    // several picks are stored joined by ';'
                    splits = v;
                } else if (!seen.add(v) && repeated == null) {
                    repeated = v;
                }
            }
            String text = null;
            if (missing) {
                text =
                    'Give every option in “' +
                    label +
                    '” a label and a value.';
            } else if (reserved != null) {
                text =
                    'An option in “' +
                    label +
                    '” uses the value “__other__”, which is kept for “Other”.';
            } else if (splits != null) {
                text =
                    'The value “' +
                    splits +
                    '” in “' +
                    label +
                    '” can’t contain “;”.';
            } else if (repeated != null) {
                text =
                    'Two options in “' +
                    label +
                    '” have the value “' +
                    repeated +
                    '”. Each value must be different.';
            }
            if (text != null) {
                ChoiceProblem p = new ChoiceProblem();
                p.elementId = (String) el.get('id');
                p.label = label;
                p.text = text;
                out.add(p);
            }
        }
    }

    /** Consent questions whose checkbox has no label. */
    public static List<ChoiceProblem> consentLabelProblems(
        Map<String, Object> spec
    ) {
        List<ChoiceProblem> out = new List<ChoiceProblem>();
        if (spec == null) {
            return out;
        }
        for (Object pageObj : asList(spec.get('pages'))) {
            Map<String, Object> page = asMap(pageObj);
            for (
                Object secObj : asList(
                    page == null ? null : page.get('sections')
                )
            ) {
                Map<String, Object> sec = asMap(secObj);
                collectConsentProblems(
                    asList(sec == null ? null : sec.get('elements')),
                    out
                );
            }
        }
        return out;
    }

    private static void collectConsentProblems(
        List<Object> elements,
        List<ChoiceProblem> out
    ) {
        for (Object elObj : elements) {
            Map<String, Object> el = asMap(elObj);
            if (el == null) {
                continue;
            }
            collectConsentProblems(asList(el.get('elements')), out);
            if (
                el.get('type') != 'consent' ||
                String.isNotBlank(textOf(el.get('label')))
            ) {
                continue;
            }
            ChoiceProblem p = new ChoiceProblem();
            p.elementId = textOf(el.get('id'));
            p.label = 'Consent';
            p.text = 'Enter a checkbox label for this consent question.';
            out.add(p);
        }
    }

    // -------------------------------- fill from a link (DEFERRED 56)

    /**
     * A tag: `q-`, then a letter or digit, then letters, digits, `-` or `_`,
     * at most 30 characters, and never a double underscore. Inside Salesforce
     * a link says `c__q-…`, and Lightning drops a `c__` parameter that holds
     * a double underscore (org-proven 2026-12-01).
     */
    private static final Pattern TAG_SHAPE = Pattern.compile(
        '(?i)^q-[a-z0-9][a-z0-9_-]{0,27}$'
    );

    /**
     * What blocks publishing in "fill from a link" (IMPL_PLAN_LINK_PREFILL
     * §7.3): a tag that breaks its shape or repeats another (ignoring case);
     * a tag switched on where no link may fill (a File, an Address, a
     * question in a repeating group, a Form lookup); a choice default that
     * isn't one of its question's option values; and, on a Form, a tracking
     * field that is missing, not plain text, a formula, not creatable, used
     * by a question, or named twice. Publish runs this on every spec, so an
     * imported one can't slip past it.
     */
    public static List<ChoiceProblem> linkProblems(Map<String, Object> spec) {
        List<ChoiceProblem> out = new List<ChoiceProblem>();
        if (spec == null) {
            return out;
        }
        Boolean isForm =
            FinalFormTypes.fromSpecOrDefault(spec, FinalFormTypes.FORM) ==
            FinalFormTypes.FORM;
        Map<String, String> tagOwner = new Map<String, String>();
        Set<String> boundFields = new Set<String>();
        for (Object pageObj : asList(spec.get('pages'))) {
            Map<String, Object> page = asMap(pageObj);
            for (
                Object secObj : asList(
                    page == null ? null : page.get('sections')
                )
            ) {
                Map<String, Object> sec = asMap(secObj);
                if (sec == null) {
                    continue;
                }
                collectLinkProblems(
                    asList(sec.get('elements')),
                    sec.get('repeat') != null,
                    isForm,
                    tagOwner,
                    boundFields,
                    out
                );
            }
        }
        if (isForm) {
            collectTrackingProblems(spec, boundFields, out);
        }
        return out;
    }

    private static void collectLinkProblems(
        List<Object> elements,
        Boolean inRepeat,
        Boolean isForm,
        Map<String, String> tagOwner,
        Set<String> boundFields,
        List<ChoiceProblem> out
    ) {
        for (Object elObj : elements) {
            Map<String, Object> el = asMap(elObj);
            if (el == null) {
                continue;
            }
            collectLinkProblems(
                asList(el.get('elements')),
                inRepeat,
                isForm,
                tagOwner,
                boundFields,
                out
            );
            Map<String, Object> binding = asMap(el.get('binding'));
            String field = binding == null
                ? null
                : textOf(binding.get('field'));
            // A repeating group's questions save to ITS object, so they
            // never compete with a tracking field on the form's own object
            // (submit skips them the same way).
            if (String.isNotBlank(field) && !inRepeat) {
                boundFields.add(field.toLowerCase());
            }
            String label = labelOf(el, 'A question');
            Map<String, Object> cfg = asMap(el.get('config'));
            String input = cfg == null ? null : textOf(cfg.get('inputType'));
            Map<String, Object> lp = asMap(el.get('linkPrefill'));
            if (lp != null && lp.get('enabled') == true) {
                String tag = textOf(lp.get('tag'));
                Boolean isLookup = input == 'reference' || input == 'lookup';
                if (
                    String.isBlank(tag) ||
                    !TAG_SHAPE.matcher(tag).matches() ||
                    tag.contains('__')
                ) {
                    addProblem(
                        out,
                        el,
                        label,
                        'The link tag of “' +
                            label +
                            '” must start with q-, then use only letters, digits, - or _ (never two _ in a row), up to 30 characters.'
                    );
                } else if (tagOwner.containsKey(tag.toLowerCase())) {
                    addProblem(
                        out,
                        el,
                        label,
                        '“' +
                            label +
                            '” and “' +
                            tagOwner.get(tag.toLowerCase()) +
                            '” use the same link tag “' +
                            tag +
                            '”. Each tag must be different.'
                    );
                } else {
                    tagOwner.put(tag.toLowerCase(), label);
                }
                if (
                    el.get('type') == 'file' ||
                    input == 'address' ||
                    inRepeat ||
                    (isForm && isLookup)
                ) {
                    addProblem(
                        out,
                        el,
                        label,
                        '“' +
                            label +
                            '” can’t be filled from a link. Turn off “Prefill from link” for it.'
                    );
                }
            }
            String bad = badChoiceDefault(el, cfg);
            if (bad != null) {
                addProblem(
                    out,
                    el,
                    label,
                    'The default “' +
                        bad +
                        '” of “' +
                        label +
                        '” isn’t one of its options any more. Pick a new default.'
                );
            }
        }
    }

    /** A default value that isn't an option value, or null when all fit. */
    private static String badChoiceDefault(
        Map<String, Object> el,
        Map<String, Object> cfg
    ) {
        if (cfg == null || !el.containsKey('defaultValue')) {
            return null;
        }
        List<Object> options = asList(cfg.get('options'));
        Object def = el.get('defaultValue');
        if (options.isEmpty() || def == null) {
            return null; // nothing authored to check against
        }
        Set<String> values = new Set<String>();
        for (Object o : options) {
            Map<String, Object> opt = asMap(o);
            if (opt != null && opt.get('value') != null) {
                values.add(String.valueOf(opt.get('value')));
            }
        }
        List<Object> picked = def instanceof List<Object>
            ? (List<Object>) def
            : new List<Object>{ def };
        for (Object v : picked) {
            if (
                v != null &&
                !(v instanceof Map<String, Object>) &&
                !values.contains(String.valueOf(v))
            ) {
                return String.valueOf(v);
            }
        }
        return null;
    }

    private static void collectTrackingProblems(
        Map<String, Object> spec,
        Set<String> boundFields,
        List<ChoiceProblem> out
    ) {
        Map<String, Object> settings = asMap(spec.get('settings'));
        Map<String, Object> tracking = settings == null
            ? null
            : asMap(settings.get('linkTracking'));
        if (tracking == null) {
            return;
        }
        Map<String, Object> form = asMap(spec.get('form'));
        String target = form == null ? null : textOf(form.get('targetObject'));
        Schema.SObjectType tp = String.isBlank(target)
            ? null
            : Schema.getGlobalDescribe().get(target);
        Map<String, String> rowOf = new Map<String, String>{
            'source' => 'Source',
            'medium' => 'Medium',
            'campaign' => 'Campaign'
        };
        Map<String, String> used = new Map<String, String>();
        for (String key : rowOf.keySet()) {
            String name = textOf(tracking.get(key));
            if (String.isBlank(name)) {
                continue;
            }
            String row = rowOf.get(key);
            Schema.SObjectField f = tp == null
                ? null
                : tp.getDescribe().fields.getMap().get(name);
            Schema.DescribeFieldResult d = f == null ? null : f.getDescribe();
            String why = null;
            if (d == null) {
                why = 'doesn’t exist on this form’s object';
            } else if (
                d.getType() != Schema.DisplayType.STRING || d.isCalculated()
            ) {
                why = 'isn’t a plain text field';
            } else if (!d.isCreateable()) {
                why = 'can’t be filled in when a record is created';
            } else if (boundFields.contains(name.toLowerCase())) {
                why = 'is already used by a question';
            } else if (used.containsKey(name.toLowerCase())) {
                why = 'is already picked for ' + used.get(name.toLowerCase());
            }
            if (why != null) {
                ChoiceProblem p = new ChoiceProblem();
                p.label = row;
                p.text =
                    'Access & invitations › Where people came from › ' +
                    row +
                    ': the field ' +
                    name +
                    ' ' +
                    why +
                    '. Pick another field or “Don’t save”.';
                out.add(p);
            } else {
                used.put(name.toLowerCase(), row);
            }
        }
    }

    private static void addProblem(
        List<ChoiceProblem> out,
        Map<String, Object> el,
        String label,
        String text
    ) {
        ChoiceProblem p = new ChoiceProblem();
        p.elementId = (String) el.get('id');
        p.label = label;
        p.text = text;
        out.add(p);
    }

    private static String textOf(Object o) {
        return o == null ? null : String.valueOf(o);
    }

    private static String labelOf(Map<String, Object> el, String fallback) {
        Object label = el == null ? null : el.get('label');
        return label instanceof String && String.isNotBlank((String) label)
            ? (String) label
            : fallback;
    }

    /** The spec currently live for this form, or null when nothing is. */
    private static Map<String, Object> liveSpec(Id formId, PublishCheck check) {
        List<Form_Version__c> live = [
            SELECT Id, Spec_JSON__c, Spec_JSON_2__c, Spec_JSON_3__c
            FROM Form_Version__c
            WHERE Form__c = :formId AND Status__c = 'Published'
            WITH USER_MODE
            ORDER BY Version_Number__c DESC
            LIMIT 1
        ];
        if (live.isEmpty() || String.isBlank(FinalSpecStore.read(live[0]))) {
            return null;
        }
        FinalFormActivity.Recent recent = FinalFormActivity.recent(live[0].Id);
        check.recentActivity = recent != null;
        check.lastActivityMinutes = recent?.lastMinutes;
        check.fillingMinutes = recent?.fillingMinutes;
        try {
            return (Map<String, Object>) JSON.deserializeUntyped(
                FinalSpecStore.read(live[0])
            );
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * Element keys that already have answers for this form, in EITHER store.
     * A form only ever fills one of them, so asking both costs one query and
     * keeps this class from having to care which type the form is.
     */
    private static Set<String> answeredElementKeys(Id formId) {
        Set<String> keys = new Set<String>();
        for (AggregateResult ar : [
            SELECT Element_Key__c key
            FROM Form_Submission_Answer__c
            WHERE Form_Submission__r.Form__c = :formId
            WITH USER_MODE
            GROUP BY Element_Key__c
            LIMIT 2000
        ]) {
            keys.add((String) ar.get('key'));
        }
        for (AggregateResult ar : [
            SELECT Element_Key__c key
            FROM Form_Response_Answer__c
            WHERE Form_Response__r.Form_Version__r.Form__c = :formId
            WITH USER_MODE
            GROUP BY Element_Key__c
            LIMIT 2000
        ]) {
            keys.add((String) ar.get('key'));
        }
        // Matrix answers are stored as '<elementId>:<statement>'; the
        // question they belong to is what an author recognises.
        Set<String> out = new Set<String>();
        for (String key : keys) {
            if (key == null) {
                continue;
            }
            Integer colon = key.indexOf(':');
            out.add(colon > 0 ? key.substring(0, colon) : key);
        }
        return out;
    }

    private static Boolean isPublic(Id formId) {
        List<Form__c> forms = [
            SELECT Is_Public__c
            FROM Form__c
            WHERE Id = :formId
            WITH USER_MODE
            LIMIT 1
        ];
        return !forms.isEmpty() && forms[0].Is_Public__c == true;
    }

    // ---------------------------------------------- repeating group limits

    /** One absolute cap per group, whatever Max says
     *  (IMPL_PLAN_RELATED_RECORDS §5). */
    public static final Integer MAX_ENTRIES_PER_GROUP = 50;

    /**
     * A whole number, or null. JSON gives Integer, Long or Decimal; a plain
     * numeric String is accepted too, the same as the browser.
     */
    public static Integer wholeOrNull(Object v) {
        if (v instanceof Integer) {
            return (Integer) v;
        }
        if (v instanceof Long) {
            Long l = (Long) v;
            return l > 100000 || l < -100000 ? null : l.intValue();
        }
        if (v instanceof Decimal) {
            Decimal d = (Decimal) v;
            if (d != d.round(System.RoundingMode.DOWN)) {
                return null;
            }
            return d > 100000 || d < -100000 ? null : d.intValue();
        }
        if (v instanceof String) {
            String t = ((String) v).trim();
            if (Pattern.matches('-?[0-9]{1,6}', t)) {
                return Integer.valueOf(t);
            }
        }
        return null;
    }

    /** Blank in the spec: missing, null or an empty string. */
    public static Boolean isUnset(Object v) {
        return v == null || (v instanceof String && String.isBlank((String) v));
    }

    /**
     * What may be PUBLISHED or IMPORTED for one group (§5): Min a whole
     * number 0–50 (blank = 1), Max blank, 0 or a whole number 1–50, and Min
     * no higher than the effective maximum (blank/0 Max = 50). Null when the
     * limits are fine, else the sentence that says how to fix them.
     */
    public static String repeatLimitProblem(
        Map<String, Object> repeat,
        String title
    ) {
        if (repeat == null) {
            return null;
        }
        String name = String.isBlank(title) ? 'this repeating group' : title;
        Object rawMin = repeat.get('min');
        Object rawMax = repeat.get('max');
        Integer min = isUnset(rawMin) ? 1 : wholeOrNull(rawMin);
        Integer max = isUnset(rawMax) ? 0 : wholeOrNull(rawMax);
        if (min == null || min < 0 || min > MAX_ENTRIES_PER_GROUP) {
            return 'Min rows for ' +
                name +
                ' must be a whole number from 0 to 50.';
        }
        if (max == null || max < 0 || max > MAX_ENTRIES_PER_GROUP) {
            return 'Max rows for ' +
                name +
                ' must be blank or a whole number from 0 to 50.';
        }
        Integer effective = max == 0 ? MAX_ENTRIES_PER_GROUP : max;
        if (min > effective) {
            return 'Min rows for ' + name + ' can’t exceed Max rows.';
        }
        return null;
    }

    /** Every group's limit problem, in form order (§5). */
    public static List<String> repeatLimitProblems(Map<String, Object> spec) {
        List<String> out = new List<String>();
        if (spec == null) {
            return out;
        }
        for (Object pageObj : asList(spec.get('pages'))) {
            Map<String, Object> page = asMap(pageObj);
            for (
                Object secObj : asList(
                    page == null ? null : page.get('sections')
                )
            ) {
                Map<String, Object> sec = asMap(secObj);
                Map<String, Object> repeat = sec == null
                    ? null
                    : asMap(sec.get('repeat'));
                String problem = repeatLimitProblem(
                    repeat,
                    sec == null ? null : (String) sec.get('title')
                );
                if (problem != null) {
                    out.add(problem);
                }
            }
        }
        return out;
    }

    /**
     * Questions linked to a field the person publishing can no longer use:
     * deleted, unreadable, or not writable (review 2026-12-01, 7-6). Submit
     * quietly skips a field that is gone ("spec drift — never a crash"), so
     * the answer would be lost with no error; publish is the last moment the
     * author can hear about it. Runs in the publisher's own access.
     *
     * Form: each question's `binding`, on the form's object, or on the
     * group's child object inside a repeating group (the group itself is
     * checked by publishSpec's repeat check). Survey and Freeform questions
     * link no fields: their mapping steps are FinalMappingValidator's (the
     * survey "Map to field" retired, owner 2026-12-04).
     *
     * Read-only: the validators canonicalize what they check, so they get
     * copies and the spec is published exactly as sent.
     */
    public static List<ChoiceProblem> bindingProblems(
        Map<String, Object> spec
    ) {
        List<ChoiceProblem> out = new List<ChoiceProblem>();
        if (spec == null) {
            return out;
        }
        String formType = FinalFormTypes.fromSpecOrDefault(
            spec,
            FinalFormTypes.FORM
        );
        if (formType != FinalFormTypes.FORM) {
            return out;
        }
        Map<String, Object> form = asMap(spec.get('form'));
        String target = form == null
            ? null
            : stringOrNull(form.get('targetObject'));
        String saveMode = form == null
            ? null
            : stringOrNull(form.get('saveMode'));
        saveMode = saveMode == 'update' ? 'update' : 'create';
        // each object is checked once: its verdict (null = usable), and one
        // problem per broken object, not one per question on it
        Map<String, String> brokenObjects = new Map<String, String>();
        for (Object pageObj : asList(spec.get('pages'))) {
            Map<String, Object> page = asMap(pageObj);
            for (
                Object secObj : asList(
                    page == null ? null : page.get('sections')
                )
            ) {
                Map<String, Object> sec = asMap(secObj);
                if (sec == null) {
                    continue;
                }
                Map<String, Object> repeat = asMap(sec.get('repeat'));
                for (Object elObj : asList(sec.get('elements'))) {
                    Map<String, Object> el = asMap(elObj);
                    if (el == null) {
                        continue;
                    }
                    ChoiceProblem p = formBindingProblem(
                        el,
                        repeat == null
                            ? target
                            : stringOrNull(repeat.get('childObject')),
                        repeat == null ? saveMode : 'create',
                        repeat != null,
                        brokenObjects
                    );
                    if (p != null) {
                        out.add(p);
                    }
                }
            }
        }
        return out;
    }

    private static ChoiceProblem formBindingProblem(
        Map<String, Object> el,
        String expectedObject,
        String saveMode,
        Boolean inGroup,
        Map<String, String> brokenObjects
    ) {
        Map<String, Object> binding = asMap(el.get('binding'));
        if (binding == null) {
            return null;
        }
        String objectApi = stringOrNull(binding.get('object'));
        String fieldApi = stringOrNull(binding.get('field'));
        if (expectedObject == null) {
            if (inGroup) {
                return null; // the repeat check names the group's missing object
            }
            expectedObject = objectApi; // an old spec with no form object
        }
        if (expectedObject == null) {
            return null;
        }
        String objectProblem = objectProblem(
            expectedObject,
            saveMode,
            false,
            brokenObjects
        );
        if (objectProblem == ALREADY_REPORTED) {
            return null; // already reported for an earlier question
        }
        if (objectProblem != null) {
            return linkProblem(el, objectApi, fieldApi, objectProblem);
        }
        // a copy: validateBinding canonicalizes the binding in place
        Map<String, Object> probe = new Map<String, Object>{
            'binding' => new Map<String, Object>(binding)
        };
        try {
            FinalSpecDescribeValidator.validateBinding(
                probe,
                canonicalObject(expectedObject),
                saveMode
            );
            return null;
        } catch (FinalSpecDescribeValidator.DescribeException e) {
            return linkProblem(
                el,
                objectApi,
                fieldApi,
                plainReason(e.getMessage(), inGroup)
            );
        }
    }

    private static final String GONE = 'that field no longer exists';
    private static final String UNREADABLE = 'you can’t see that field';
    private static final String UNWRITABLE = 'you can’t edit that field';
    /** objectProblem's "broken, and already said once" marker. */
    private static final String ALREADY_REPORTED = '';

    /** Null when the object is usable; the plain reason the first time it
     *  isn't; ALREADY_REPORTED on later calls for the same broken object. */
    private static String objectProblem(
        String objectApi,
        String saveMode,
        Boolean surveyContext,
        Map<String, String> brokenObjects
    ) {
        String key = objectApi.toLowerCase() + '|' + saveMode;
        if (brokenObjects.containsKey(key)) {
            // usable (null), or broken and already said once
            return brokenObjects.get(key) == null ? null : ALREADY_REPORTED;
        }
        try {
            FinalSpecDescribeValidator.validateObject(
                objectApi,
                saveMode,
                surveyContext
            );
            brokenObjects.put(key, null);
            return null;
        } catch (FinalSpecDescribeValidator.DescribeException e) {
            brokenObjects.put(key, e.getMessage());
            return e.getMessage().contains('does not exist') ||
                e.getMessage().contains('invalid')
                ? 'its object ' + objectApi + ' no longer exists'
                : 'you can’t save records of ' + objectApi;
        }
    }

    /** The validator's sentence, in the words the publish dialog uses. */
    private static String plainReason(String message, Boolean inGroup) {
        if (message.startsWith('A mapped field does not exist')) {
            return GONE;
        }
        if (message.startsWith('A mapped field is not writable')) {
            return UNWRITABLE;
        }
        if (message.startsWith('An element binding points outside')) {
            return inGroup
                ? 'that object isn’t the one this repeating group saves to'
                : 'that object isn’t the one this form saves to';
        }
        return message;
    }

    private static ChoiceProblem linkProblem(
        Map<String, Object> el,
        String objectApi,
        String fieldApi,
        String reason
    ) {
        ChoiceProblem p = new ChoiceProblem();
        p.elementId = el.get('id') instanceof String
            ? (String) el.get('id')
            : null;
        p.label = labelOf(el, 'A question');
        p.gone = reason == GONE || reason.endsWith('no longer exists');
        p.text =
            '“' +
            p.label +
            '” is linked to ' +
            (objectApi == null ? '' : objectApi + '.') +
            (fieldApi == null ? 'a field' : fieldApi) +
            ', but ' +
            reason +
            '. Link it to another field or remove the link.';
        return p;
    }

    private static String canonicalObject(String objectApi) {
        return FinalSpecDescribeValidator.canonicalName(objectApi);
    }

    private static String stringOrNull(Object o) {
        return o instanceof String && String.isNotBlank((String) o)
            ? ((String) o).trim()
            : null;
    }

    private static Map<String, Object> asMap(Object o) {
        return o instanceof Map<String, Object>
            ? (Map<String, Object>) o
            : null;
    }

    private static List<Object> asList(Object o) {
        return o instanceof List<Object>
            ? (List<Object>) o
            : new List<Object>();
    }
}
