/**
 * #78 calculated answers: the form-wide side of formulas
 * (docs/FinalDesign/specs/CALCULATED_ANSWERS_SPEC.md §6, §11).
 *
 *  - which questions a formula can read, and as what (kinds)
 *  - every publish problem with a formula, in the author's words
 *  - Publish: render and compiled rebuilt from config.formula, whatever the
 *    browser sent, plus the calculation order
 *  - loops through formulas and show/hide rules on questions, sections and
 *    pages (R3)
 *
 * FinalFormulaService compiles and runs one formula; this class never calls
 * FormulaEval except through it.
 */
public with sharing class FinalFormulaSpec {
    public static final Integer MAX_FORMULAS = 50;
    public static final String FORMULA_TYPE = 'formula';

    /** One thing to fix before publishing, on the question it's about. */
    public class Problem {
        @AuraEnabled
        public String elementId;
        @AuraEnabled
        public String label;
        @AuraEnabled
        public String text;
        @AuraEnabled
        public String code;
    }

    /** An element with where it sits. */
    public class Placed {
        public Map<String, Object> el;
        public Map<String, Object> section;
        public Map<String, Object> page;
        public Boolean inRepeat = false;
        public String id {
            get {
                return textOf(el.get('id'));
            }
        }
    }

    // ------------------------------------------------------------- walking

    public static List<Placed> placed(Map<String, Object> spec) {
        List<Placed> out = new List<Placed>();
        if (spec == null) {
            return out;
        }
        for (Object pageObj : asList(spec.get('pages'))) {
            Map<String, Object> page = asMap(pageObj);
            if (page == null) {
                continue;
            }
            for (Object secObj : asList(page.get('sections'))) {
                Map<String, Object> sec = asMap(secObj);
                if (sec == null) {
                    continue;
                }
                Boolean repeat = asMap(sec.get('repeat')) != null;
                for (Object elObj : asList(sec.get('elements'))) {
                    Map<String, Object> el = asMap(elObj);
                    if (el == null || textOf(el.get('id')) == null) {
                        continue;
                    }
                    Placed p = new Placed();
                    p.el = el;
                    p.section = sec;
                    p.page = page;
                    p.inRepeat = repeat;
                    out.add(p);
                }
            }
        }
        return out;
    }

    public static Boolean isFormula(Map<String, Object> el) {
        return el != null && el.get('type') == FORMULA_TYPE;
    }

    // ---------------------------------------------------------------- kinds

    private static final Set<String> NUMBER_TYPES = new Set<String>{
        'nps',
        'rating',
        'scale',
        'emojiScale',
        'likert',
        'slider'
    };

    /**
     * What a formula reads this question as (FinalFormulaService.READ_KINDS),
     * or null when a formula can't read it (C14: Date/Time, Address, File,
     * Signature, Matrix, Ranking, content blocks). Mirrors
     * FinalSubmitService.answerTypeOf, which decides how the answer is saved.
     */
    public static String kindOf(Map<String, Object> el) {
        if (el == null) {
            return null;
        }
        String type = textOf(el.get('type'));
        Map<String, Object> config = asMap(el.get('config'));
        if (type == FORMULA_TYPE) {
            String result = config == null
                ? null
                : textOf(config.get('resultType'));
            if (
                result == 'number' ||
                result == 'currency' ||
                result == 'percent'
            ) {
                return 'number'; // the unrounded result, already a decimal (C6, C8)
            }
            return result == 'text' ||
                result == 'checkbox' ||
                result == 'date'
                ? result
                : null;
        }
        if (NUMBER_TYPES.contains(type)) {
            return 'number';
        }
        if (type == 'yesNo' || type == 'consent') {
            return 'checkbox';
        }
        if (type == 'imageChoice') {
            return config != null &&
                config.get('multiple') == true
                ? 'multipicklist'
                : 'picklist';
        }
        if (type == 'lookup') {
            return 'text'; // the record id
        }
        if (type != 'field') {
            return null; // ranking, matrix, file, signature, blocks, ...
        }
        String input = config == null ? null : textOf(config.get('inputType'));
        input = input == null ? 'text' : input.toLowerCase();
        if (
            input == 'address' ||
            input == 'datetime' ||
            input == 'datetime-local' ||
            input == 'time'
        ) {
            return null;
        }
        if (input == 'date') {
            return 'date';
        }
        if (input == 'number' || input == 'slider') {
            return 'number';
        }
        if (input == 'currency' || input == 'percent') {
            return input;
        }
        if (input == 'checkbox') {
            return 'checkbox';
        }
        if (input == 'picklist' || input == 'multipicklist') {
            String how = textOf(config.get('renderAs'));
            Boolean multi =
                input == 'multipicklist' ||
                how == 'Checkbox_Group' ||
                how == 'Custom_MultiSelect';
            return multi ? 'multipicklist' : 'picklist';
        }
        return 'text';
    }

    /** Every question a formula may read, outside Repeating Groups (C12). */
    public static Map<String, String> readKinds(Map<String, Object> spec) {
        Map<String, String> out = new Map<String, String>();
        for (Placed p : placed(spec)) {
            if (p.inRepeat) {
                continue;
            }
            String kind = kindOf(p.el);
            if (kind != null) {
                out.put(p.id, kind);
            }
        }
        return out;
    }

    // ------------------------------------------------------------- problems

    /** Every reason the form can't be published because of a formula. */
    public static List<Problem> problems(Map<String, Object> spec) {
        return run(spec, false);
    }

    /**
     * Publish (§11): rebuilds render and compiled on every formula element
     * from its config, ignoring whatever the browser sent, and numbers them
     * in calculation order. Throws the first problem as a refusal.
     */
    public static void compileForPublish(Map<String, Object> spec) {
        List<Problem> found = run(spec, true);
        if (!found.isEmpty()) {
            throw FinalMappingRules.refusal(
                '“' + found[0].label + '”: ' + found[0].text
            );
        }
    }

    private static List<Problem> run(Map<String, Object> spec, Boolean write) {
        List<Problem> out = new List<Problem>();
        List<Placed> all = placed(spec);
        Map<String, String> kinds = readKinds(spec);
        List<Placed> formulas = new List<Placed>();
        for (Placed p : all) {
            if (isFormula(p.el)) {
                formulas.add(p);
            }
        }
        if (formulas.isEmpty()) {
            return out;
        }
        if (formulas.size() > MAX_FORMULAS) {
            out.add(
                problem(
                    formulas[MAX_FORMULAS],
                    'TOO_MANY',
                    'A form can have at most ' +
                        MAX_FORMULAS +
                        ' calculated answers.'
                )
            );
        }
        out.addAll(nameProblems(all, spec));
        Map<String, List<String>> semicolons = semicolonChoices(all);
        Map<String, Placed> byId = new Map<String, Placed>();
        for (Placed p : all) {
            byId.put(p.id, p);
        }
        for (Placed f : formulas) {
            if (f.inRepeat) {
                out.add(
                    problem(
                        f,
                        'IN_REPEAT',
                        'Calculated answers can\'t be inside a repeating group.'
                    )
                );
                continue;
            }
            Map<String, Object> config = asMap(f.el.get('config'));
            String text = unreadable(config, kinds, byId);
            if (text == null) {
                text = formulaProblem(f.el, config, kinds, semicolons, write);
            }
            if (text != null) {
                out.add(problem(f, 'FORMULA', text));
            }
            String score = scoreProblem(f.el, config);
            if (score != null) {
                out.add(problem(f, 'SCORE', score));
            }
        }
        List<String> cycle = findLoop(spec);
        if (cycle != null) {
            out.add(loopProblem(cycle, byId));
        } else if (write && out.isEmpty()) {
            List<String> order = calculationOrder(spec);
            Map<String, Integer> position = new Map<String, Integer>();
            for (Integer i = 0; i < order.size(); i++) {
                position.put(order[i], i + 1);
            }
            String code = null;
            for (Placed f : formulas) {
                Map<String, Object> compiled = asMap(f.el.get('compiled'));
                compiled.put('order', position.get(f.id));
                Map<String, Object> config = asMap(f.el.get('config'));
                if (config.get('resultType') == 'currency') {
                    code = code == null ? corporateCurrency() : code;
                    asMap(f.el.get('render')).put('currencyCode', code);
                }
            }
        }
        return out;
    }

    private static Problem loopProblem(
        List<String> cycle,
        Map<String, Placed> byId
    ) {
        List<String> names = new List<String>();
        for (String id : cycle) {
            names.add(labelOf(byId.get(id).el));
        }
        return problem(
            byId.get(cycle[0]),
            'LOOP',
            'These depend on each other in a loop: ' +
                String.join(names, ' → ') +
                ' → ' +
                names[0] +
                '. Change a formula or a show/hide rule to break the loop.'
        );
    }

    /**
     * Check syntax in the Studio (§11) for one calculated answer, as the
     * draft stands: what it reads, Salesforce's own build() and any loop
     * through it. Null when it's fine.
     */
    public static Problem checkOne(Map<String, Object> spec, String elementId) {
        List<Placed> all = placed(spec);
        Map<String, Placed> byId = new Map<String, Placed>();
        for (Placed p : all) {
            byId.put(p.id, p);
        }
        Placed f = elementId == null ? null : byId.get(elementId);
        if (f == null || !isFormula(f.el)) {
            throw FinalMappingRules.refusal(
                'That calculated answer is no longer on the form.'
            );
        }
        if (f.inRepeat) {
            return problem(
                f,
                'IN_REPEAT',
                'Calculated answers can\'t be inside a repeating group.'
            );
        }
        Map<String, Object> config = asMap(f.el.get('config'));
        Map<String, String> kinds = readKinds(spec);
        String text = unreadable(config, kinds, byId);
        if (text == null) {
            text = formulaProblem(
                f.el,
                config,
                kinds,
                semicolonChoices(all),
                false
            );
        }
        if (text != null) {
            return problem(f, 'FORMULA', text);
        }
        List<String> cycle = new Loops(dependencies(spec)).through(f.id);
        return cycle == null ? null : loopProblem(cycle, byId);
    }

    /**
     * C7: one currency per form, the org's corporate currency. CurrencyType
     * only exists in multi-currency orgs, so its query is built at run time.
     */
    @TestVisible
    private static String corporateCurrency() {
        if (UserInfo.isMultiCurrencyOrganization()) {
            // Setup data every user may see; system mode so a Studio user
            // without View Setup still publishes.
            List<SObject> rows = Database.query(
                'SELECT IsoCode FROM CurrencyType WHERE IsCorporate = true LIMIT 1',
                AccessLevel.SYSTEM_MODE
            );
            if (!rows.isEmpty()) {
                return (String) rows[0].get('IsoCode');
            }
        }
        return UserInfo.getDefaultCurrency();
    }

    /** A read of a question that's gone, or that a formula can't read (C12, C14). */
    private static String unreadable(
        Map<String, Object> config,
        Map<String, String> kinds,
        Map<String, Placed> byId
    ) {
        for (
            String id : readsOf(
                config == null ? null : textOf(config.get('formula'))
            )
        ) {
            if (kinds.containsKey(id)) {
                continue;
            }
            Placed p = byId.get(id);
            if (p == null) {
                return 'The formula reads a question that is no longer on the form.';
            }
            return p.inRepeat
                ? 'A formula can\'t read “' +
                  labelOf(p.el) +
                  '”, which is inside a repeating group.'
                : 'A formula can\'t read “' +
                  labelOf(p.el) +
                  '”: date and time, address, file, matrix and ranking answers aren\'t single values.';
        }
        return null;
    }

    /** Compiles one formula (writing render/compiled when asked). */
    private static String formulaProblem(
        Map<String, Object> el,
        Map<String, Object> config,
        Map<String, String> kinds,
        Map<String, List<String>> semicolons,
        Boolean write
    ) {
        if (config == null || String.isBlank(textOf(config.get('formula')))) {
            return 'Write a formula first.';
        }
        // A formula reading itself compiles; findLoop names it as a cycle.
        Map<String, String> readable = kinds;
        FinalFormulaService.Compiled c;
        try {
            c = write
                ? FinalFormulaService.compileElement(el, readable)
                : FinalFormulaService.compile(
                      textOf(config.get('formula')),
                      textOf(config.get('resultType')),
                      readable
                  );
        } catch (FinalFormulaService.FormulaException e) {
            return e.getMessage();
        }
        for (String id : c.reads) {
            if (semicolons.containsKey(id)) {
                return 'A formula can\'t read “' +
                    semicolons.get(id)[0] +
                    '”: one of its option values contains “;”.';
            }
        }
        String built = FinalFormulaService.buildError(
            c,
            config.get('blanks') != 'blank'
        );
        return built == null ? null : 'Salesforce says: ' + built;
    }

    /** §10.4: a Score needs Lowest below Highest. Surveys only. */
    private static String scoreProblem(
        Map<String, Object> el,
        Map<String, Object> config
    ) {
        Map<String, Object> analytics = asMap(el.get('analytics'));
        if (analytics == null || analytics.get('role') != 'score') {
            return null;
        }
        String result = config == null
            ? null
            : textOf(config.get('resultType'));
        if (result != 'number' && result != 'currency' && result != 'percent') {
            return 'Only a Number, Currency or Percent result can be a score.';
        }
        Decimal low = numberOf(analytics.get('scaleMin'));
        Decimal high = numberOf(analytics.get('scaleMax'));
        if (low == null || high == null) {
            return 'Give the score its Lowest and Highest values.';
        }
        if (high <= low) {
            return 'The score\'s Highest must be more than its Lowest.';
        }
        return null;
    }

    /**
     * Names (§6): valid, and unique ignoring case. On Forms a field question
     * is read by its field API name, so a calculated answer can't take one,
     * nor the name of any other field on the form's object.
     */
    private static List<Problem> nameProblems(
        List<Placed> all,
        Map<String, Object> spec
    ) {
        List<Problem> out = new List<Problem>();
        Map<String, Placed> seen = new Map<String, Placed>();
        for (Placed p : all) {
            String field = boundFieldName(p.el);
            if (field != null) {
                seen.put(field.toLowerCase(), p);
            }
        }
        Schema.DescribeSObjectResult formObject = formObjectOf(spec);
        Set<String> objectFields = formObject == null
            ? new Set<String>()
            : formObject.fields.getMap().keySet();
        for (Placed p : all) {
            String name = textOf(p.el.get('formulaName'));
            if (name == null) {
                if (isFormula(p.el)) {
                    out.add(problem(p, 'NAME', 'Give it a name in formulas.'));
                }
                continue;
            }
            String bad = nameProblem(name);
            if (bad != null) {
                out.add(problem(p, 'NAME', bad));
                continue;
            }
            Placed other = seen.get(name.toLowerCase());
            if (other == null && objectFields.contains(name.toLowerCase())) {
                out.add(
                    problem(
                        p,
                        'NAME',
                        'Its name in formulas, ' +
                            name +
                            ', is a field on ' +
                            formObject.getLabel() +
                            '. Give it another name.'
                    )
                );
                continue;
            }
            if (other != null) {
                out.add(
                    problem(
                        p,
                        'NAME',
                        'Its name in formulas, ' +
                            name +
                            ', is also used by “' +
                            labelOf(other.el) +
                            '”.'
                    )
                );
                continue;
            }
            seen.put(name.toLowerCase(), p);
        }
        return out;
    }

    /** A Form's field question is read by its field API name (§6). */
    private static String boundFieldName(Map<String, Object> el) {
        if (
            textOf(el.get('type')) != 'field' ||
            el.get('formulaName') != null
        ) {
            return null;
        }
        Map<String, Object> binding = asMap(el.get('binding'));
        return binding == null ? null : textOf(binding.get('field'));
    }

    /** The object a Form writes to, or null (other types, or not found). */
    private static Schema.DescribeSObjectResult formObjectOf(
        Map<String, Object> spec
    ) {
        if (
            FinalFormTypes.fromSpecOrDefault(spec, FinalFormTypes.FORM) !=
            FinalFormTypes.FORM
        ) {
            return null;
        }
        Map<String, Object> form = asMap(spec.get('form'));
        String objectApi = form == null
            ? null
            : textOf(form.get('targetObject'));
        if (objectApi == null) {
            return null;
        }
        try {
            return Schema.describeSObjects(new List<String>{ objectApi })[0];
        } catch (Exception e) {
            return null; // an object that's gone: Publish names that itself
        }
    }

    private static final Set<String> RESERVED_NAMES = new Set<String>{
        'TRUE',
        'FALSE',
        'NULL',
        'SQRT',
        'LN',
        'LOG',
        'EXP',
        'NOW',
        'DATETIMEVALUE',
        'TIMEVALUE',
        'TIMENOW',
        'HOUR',
        'MINUTE',
        'SECOND',
        'MILLISECOND',
        'HYPERLINK',
        'IMAGE',
        'BR',
        'CURRENCYRATE',
        'GEOLOCATION',
        'DISTANCE',
        'GETSESSIONID',
        'CASESAFEID'
    };

    /** The same rules as the Studio's finalFormulaAuthoring.nameProblem. */
    @TestVisible
    private static String nameProblem(String name) {
        if (name.length() > 40) {
            return 'Its name in formulas must be 40 characters or fewer.';
        }
        if (!Pattern.matches('[A-Za-z][A-Za-z0-9_]*', name)) {
            return 'Its name in formulas must use letters, numbers and underscores, starting with a letter.';
        }
        if (name.contains('__') || name.endsWith('_')) {
            return 'Its name in formulas can\'t have two underscores in a row or end with one.';
        }
        String upper = name.toUpperCase();
        if (
            RESERVED_NAMES.contains(upper) ||
            FinalFormulaService.ALLOWED_FUNCTIONS.contains(upper)
        ) {
            return 'Its name in formulas, ' + name + ', is a function name.';
        }
        return null;
    }

    /** Multi-selects with an option value containing ";" (review N8). */
    private static Map<String, List<String>> semicolonChoices(
        List<Placed> all
    ) {
        Map<String, List<String>> out = new Map<String, List<String>>();
        for (Placed p : all) {
            if (kindOf(p.el) != 'multipicklist') {
                continue;
            }
            Map<String, Object> config = asMap(p.el.get('config'));
            for (
                Object o : asList(config == null ? null : config.get('options'))
            ) {
                Map<String, Object> opt = asMap(o);
                String v = opt == null ? null : textOf(opt.get('value'));
                if (v != null && v.contains(';')) {
                    out.put(p.id, new List<String>{ labelOf(p.el) });
                    break;
                }
            }
        }
        return out;
    }

    // ------------------------------------------------------- order and loops

    /**
     * What each element's value depends on (R3, §11): a formula on what it
     * reads; any element on the sources of the show/hide rules that can hide
     * it (its own, its section's, its page's). A helper (a formula not shown
     * on the form) is never hidden by any rule (§9.3), so it has no rule
     * edges.
     */
    public static Map<String, Set<String>> dependencies(
        Map<String, Object> spec
    ) {
        Map<String, Set<String>> out = new Map<String, Set<String>>();
        for (Placed p : placed(spec)) {
            Set<String> needs = new Set<String>();
            if (isFormula(p.el)) {
                Map<String, Object> config = asMap(p.el.get('config'));
                needs.addAll(
                    readsOf(
                        config == null ? null : textOf(config.get('formula'))
                    )
                );
                if (config != null && config.get('showOnForm') == false) {
                    out.put(p.id, needs);
                    continue;
                }
            }
            needs.addAll(ruleSources(p.el.get('visibility')));
            needs.addAll(ruleSources(p.section.get('visibility')));
            needs.addAll(ruleSources(p.page.get('visibility')));
            needs.remove(null);
            out.put(p.id, needs);
        }
        return out;
    }

    /** The ids of one loop that passes through a formula, or null. */
    public static List<String> findLoop(Map<String, Object> spec) {
        Loops loops = new Loops(dependencies(spec));
        for (Placed p : placed(spec)) {
            if (isFormula(p.el)) {
                List<String> cycle = loops.through(p.id);
                if (cycle != null) {
                    return cycle;
                }
            }
        }
        return null;
    }

    /**
     * Loops in the dependency graph, found once (Tarjan's strongly connected
     * components). A loop among show/hide rules alone is the runtime's
     * business (it settles them); only one through a formula is refused.
     */
    private class Loops {
        private Map<String, Set<String>> deps;
        private Integer counter = 0;
        private Map<String, Integer> seen = new Map<String, Integer>();
        private Map<String, Integer> low = new Map<String, Integer>();
        private List<String> stack = new List<String>();
        private Set<String> onStack = new Set<String>();
        private Map<String, Set<String>> groupOf = new Map<String, Set<String>>();

        Loops(Map<String, Set<String>> deps) {
            this.deps = deps;
            for (String id : deps.keySet()) {
                if (!seen.containsKey(id)) {
                    visit(id);
                }
            }
        }

        private void visit(String v) {
            seen.put(v, counter);
            low.put(v, counter);
            counter++;
            stack.add(v);
            onStack.add(v);
            for (String w : deps.get(v)) {
                if (!deps.containsKey(w)) {
                    continue; // not on the form: Check syntax names it
                }
                if (!seen.containsKey(w)) {
                    visit(w);
                    low.put(v, Math.min(low.get(v), low.get(w)));
                } else if (onStack.contains(w)) {
                    low.put(v, Math.min(low.get(v), seen.get(w)));
                }
            }
            if (low.get(v) == seen.get(v)) {
                Set<String> members = new Set<String>();
                String w;
                do {
                    w = stack.remove(stack.size() - 1);
                    onStack.remove(w);
                    members.add(w);
                    groupOf.put(w, members);
                } while (!w.equals(v));
            }
        }

        /** A path from id back to itself, or null when id is in no loop. */
        List<String> through(String id) {
            Set<String> members = groupOf.get(id);
            if (members == null) {
                return null;
            }
            if (members.size() == 1 && !deps.get(id).contains(id)) {
                return null;
            }
            // shortest way round, inside the loop's own members
            Map<String, String> cameFrom = new Map<String, String>();
            List<String> queue = new List<String>{ id };
            for (Integer i = 0; i < queue.size(); i++) {
                String v = queue[i];
                for (String w : deps.get(v)) {
                    if (w.equals(id)) {
                        List<String> path = new List<String>{ v };
                        while (!path[0].equals(id)) {
                            path.add(0, cameFrom.get(path[0]));
                        }
                        return path;
                    }
                    if (members.contains(w) && !cameFrom.containsKey(w)) {
                        cameFrom.put(w, v);
                        queue.add(w);
                    }
                }
            }
            return null;
        }
    }

    /**
     * The formulas in an order where each comes after everything it depends
     * on (§9.1). Only called once findLoop has found none.
     */
    public static List<String> calculationOrder(Map<String, Object> spec) {
        Map<String, Set<String>> deps = dependencies(spec);
        List<String> order = new List<String>();
        Set<String> done = new Set<String>();
        Set<String> formulaIds = new Set<String>();
        for (Placed p : placed(spec)) {
            if (isFormula(p.el)) {
                formulaIds.add(p.id);
            }
        }
        for (Placed p : placed(spec)) {
            if (isFormula(p.el)) {
                visit(p.id, deps, done, formulaIds, order);
            }
        }
        return order;
    }

    private static void visit(
        String id,
        Map<String, Set<String>> deps,
        Set<String> done,
        Set<String> formulaIds,
        List<String> order
    ) {
        if (done.contains(id) || !deps.containsKey(id)) {
            return;
        }
        done.add(id);
        for (String n : deps.get(id)) {
            visit(n, deps, done, formulaIds, order);
        }
        if (formulaIds.contains(id)) {
            order.add(id);
        }
    }

    /** Element ids a stored formula reads; none when it can't be read. */
    public static Set<String> readsOf(String formula) {
        Set<String> out = new Set<String>();
        if (String.isBlank(formula)) {
            return out;
        }
        try {
            for (
                FinalFormulaService.Token t : FinalFormulaService.tokenize(
                    formula
                )
            ) {
                if (t.t == 'ref') {
                    out.add(t.id);
                }
            }
        } catch (FinalFormulaService.FormulaException e) {
            return out;
        }
        return out;
    }

    /** Sources of a visibility rule object (FORM_SPEC_SCHEMA §7). */
    public static Set<String> ruleSources(Object visibility) {
        Set<String> out = new Set<String>();
        Map<String, Object> v = asMap(visibility);
        if (v == null) {
            return out;
        }
        for (Object r : asList(v.get('rules'))) {
            Map<String, Object> rule = asMap(r);
            String source = rule == null ? null : textOf(rule.get('source'));
            if (source != null) {
                out.add(source);
            }
        }
        return out;
    }

    // ----------------------------------------------------- serve (§11)

    /** True when the spec has at least one calculated answer. */
    public static Boolean hasFormulas(Map<String, Object> spec) {
        for (Placed p : placed(spec)) {
            if (isFormula(p.el)) {
                return true;
            }
        }
        return false;
    }

    /**
     * A stored spec as a signed-in browser may see it: without any compiled
     * block (§11). Specs with no calculated answer go out untouched.
     */
    public static String forBrowser(String specJson) {
        if (String.isBlank(specJson) || !specJson.contains('"compiled"')) {
            return specJson;
        }
        Map<String, Object> spec;
        try {
            spec = (Map<String, Object>) JSON.deserializeUntyped(specJson);
        } catch (Exception e) {
            return specJson;
        }
        if (!hasFormulas(spec)) {
            return specJson;
        }
        stripCompiled(spec);
        return JSON.serialize(spec);
    }

    /** Takes every compiled block out before a spec goes to a browser. */
    public static void stripCompiled(Map<String, Object> spec) {
        for (Placed p : placed(spec)) {
            if (isFormula(p.el)) {
                p.el.remove('compiled');
            }
        }
    }

    // ---------------------------------------------------------------- utils

    private static Problem problem(Placed p, String code, String text) {
        Problem out = new Problem();
        out.elementId = p.id;
        out.label = labelOf(p.el);
        out.code = code;
        out.text = text;
        return out;
    }

    public static String labelOf(Map<String, Object> el) {
        String label = el == null ? null : textOf(el.get('label'));
        if (label != null) {
            return label;
        }
        String name = el == null ? null : textOf(el.get('formulaName'));
        return name != null ? name : 'A calculated answer';
    }

    private static Decimal numberOf(Object v) {
        if (v instanceof Decimal) {
            return (Decimal) v;
        }
        if (v instanceof Integer) {
            return Decimal.valueOf((Integer) v);
        }
        if (v instanceof Long) {
            return Decimal.valueOf((Long) v);
        }
        if (v instanceof Double) {
            return Decimal.valueOf((Double) v);
        }
        return null;
    }

    private static String textOf(Object v) {
        return v instanceof String && String.isNotBlank((String) v)
            ? (String) v
            : null;
    }

    private static Map<String, Object> asMap(Object v) {
        return v instanceof Map<String, Object>
            ? (Map<String, Object>) v
            : null;
    }

    private static List<Object> asList(Object v) {
        return v instanceof List<Object>
            ? (List<Object>) v
            : new List<Object>();
    }
}
