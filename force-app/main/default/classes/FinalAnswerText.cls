/**
 * FinalAnswerText - one submission as readable questions and answers
 * (IMPL_PLAN_FORM_EMAILS "Answer text"). The one builder every form type
 * uses, for the emails today and sealed responses later.
 *
 * It reads the PUBLISHED spec and the answers the submit sent, both already
 * in memory. It never reads the saved response: a regular Form has none
 * holding its questions. Form order, wording in the asked language, hidden
 * and blank questions left out, repeats entry by entry, uploads as file
 * names. The only query is a chosen record's name, as the running user.
 */
public with sharing class FinalAnswerText {
    /** Blocks that are not questions. */
    private static final Set<String> NOT_ANSWERS = new Set<String>{
        'richText',
        'image',
        'callout',
        'divider',
        'spacer'
    };
    private static final List<String> AGREEMENT = new List<String>{
        'Final_Run_StronglyDisagree',
        'Final_Run_Disagree',
        'Final_Run_Neutral',
        'Final_Run_Agree',
        'Final_Run_StronglyAgree'
    };
    private static final List<String> SENTIMENTS = new List<String>{
        'Final_Run_VeryUnhappy',
        'Final_Run_Unhappy',
        'Final_Run_Neutral',
        'Final_Run_Happy',
        'Final_Run_VeryHappy'
    };

    public class Line {
        public String question;
        /** Usually one; a grid has one per statement. Never empty. */
        public List<String> answers = new List<String>();
    }

    /** One section, or one entry of a repeating section. */
    public class Block {
        public String title;
        public List<Line> lines = new List<Line>();
    }

    private Map<String, Object> spec;
    private String lang;
    private Boolean forRespondent;
    private Map<String, Object> answers;
    /** The answers around the one being read: a repeat's entry over the rest. */
    private Map<String, Object> scope;
    /** Record names already read, so the team's email and the copy share them. */
    private static Map<String, String> namesRead = new Map<String, String>();
    private Map<String, String> words;
    private Map<String, Object> calculated;
    private Map<String, List<String>> fileNames = new Map<String, List<String>>();

    /**
     * @param lang          language of the wording; null = as authored
     * @param files         [{ elementId, name }]
     * @param calculated    element id -> FinalFormulaService.Result
     * @param forRespondent leaves out calculated answers the form keeps off
     *                      the page ("Show on form" off)
     */
    public static List<Block> build(
        Map<String, Object> spec,
        String lang,
        Map<String, Object> payload,
        List<Object> files,
        Map<String, Object> calculated,
        Boolean forRespondent
    ) {
        FinalAnswerText t = new FinalAnswerText();
        t.spec = spec;
        t.lang = lang;
        t.forRespondent = forRespondent;
        t.answers = asMap(payload.get('answers'));
        if (t.answers == null) {
            t.answers = new Map<String, Object>();
        }
        t.calculated = calculated == null
            ? new Map<String, Object>()
            : calculated;
        List<String> names = new List<String>{
            'Final_Run_Yes',
            'Final_Run_No',
            'Final_Run_EntryDefault'
        };
        names.addAll(AGREEMENT);
        names.addAll(SENTIMENTS);
        t.words = FinalGuestController.translatedLabels(lang, names);
        for (Object o : asList(files)) {
            Map<String, Object> f = asMap(o);
            String id = f == null ? null : str(f.get('elementId'));
            String name = f == null ? null : str(f.get('name'));
            if (id == null || String.isBlank(name)) {
                continue;
            }
            if (!t.fileNames.containsKey(id)) {
                t.fileNames.put(id, new List<String>());
            }
            t.fileNames.get(id).add(name);
        }
        return t.blocks(asMap(payload.get('repeats')));
    }

    private List<Block> blocks(Map<String, Object> repeats) {
        List<Block> out = new List<Block>();
        for (Object p : asList(spec.get('pages'))) {
            Map<String, Object> page = asMap(p);
            for (
                Object s : asList(page == null ? null : page.get('sections'))
            ) {
                Map<String, Object> sec = asMap(s);
                if (sec == null) {
                    continue;
                }
                String secId = str(sec.get('id'));
                String title = text(
                    'sec:' + secId + '.title',
                    str(sec.get('title'))
                );
                Map<String, Object> repeat = asMap(sec.get('repeat'));
                if (repeat == null) {
                    addBlock(out, title, sec, answers);
                    continue;
                }
                List<Object> entries = asList(
                    repeats == null ? null : repeats.get(secId)
                );
                for (Integer i = 0; i < entries.size(); i++) {
                    Map<String, Object> entry = asMap(entries[i]);
                    if (entry == null) {
                        continue;
                    }
                    String entryName = text(
                        'sec:' + secId + '.entryLabel',
                        str(repeat.get('entryLabel'))
                    );
                    if (String.isBlank(entryName)) {
                        entryName = word(
                            'Final_Run_EntryDefault',
                            System.Label.Final_Run_EntryDefault
                        );
                    }
                    String n = String.valueOf(i + 1);
                    entryName = entryName.contains('{index}')
                        ? entryName.replace('{index}', n)
                        : entryName + ' ' + n;
                    addBlock(
                        out,
                        String.isBlank(title)
                            ? entryName
                            : title + ' · ' + entryName,
                        sec,
                        entry
                    );
                }
            }
        }
        return out;
    }

    private void addBlock(
        List<Block> out,
        String title,
        Map<String, Object> sec,
        Map<String, Object> values
    ) {
        Block b = new Block();
        b.title = title;
        scope = new Map<String, Object>(answers);
        scope.putAll(values);
        for (Object e : asList(sec.get('elements'))) {
            Map<String, Object> el = asMap(e);
            String id = el == null ? null : str(el.get('id'));
            if (id == null || NOT_ANSWERS.contains(str(el.get('type')))) {
                continue;
            }
            Line l = new Line();
            for (String a : answersTo(el, id, values)) {
                if (String.isNotBlank(a)) {
                    l.answers.add(a.trim());
                }
            }
            if (!l.answers.isEmpty()) {
                l.question = text('el:' + id + '.label', str(el.get('label')));
                b.lines.add(l);
            }
        }
        if (!b.lines.isEmpty()) {
            out.add(b);
        }
    }

    private List<String> answersTo(
        Map<String, Object> el,
        String id,
        Map<String, Object> values
    ) {
        String type = str(el.get('type'));
        Map<String, Object> config = asMap(el.get('config'));
        if (config == null) {
            config = new Map<String, Object>();
        }
        if (type == 'file') {
            return fileNames.containsKey(id)
                ? fileNames.get(id)
                : new List<String>();
        }
        if (FinalFormulaSpec.isFormula(el)) {
            // the browser's own number is never quoted back: only the
            // server's result is an answer
            return new List<String>{ formulaText(el, id, config) };
        }
        Object value = values.get(id);
        if (isBlankValue(value)) {
            return new List<String>();
        }
        if (type == 'matrix') {
            return gridText(id, config, asMap(value));
        }
        return new List<String>{ valueText(el, id, type, config, value) };
    }

    private String valueText(
        Map<String, Object> el,
        String id,
        String type,
        Map<String, Object> config,
        Object value
    ) {
        if (type == 'likert' || type == 'emojiScale') {
            return pointText(
                id,
                config,
                value,
                type == 'likert' ? AGREEMENT : SENTIMENTS,
                0
            );
        }
        if (str(config.get('inputType')) == 'reference') {
            return recordName(el, config, value);
        }
        String kind = FinalSubmitService.answerTypeOf(el);
        if (kind == 'Boolean' && value instanceof Boolean) {
            return yesNo(id, config, (Boolean) value);
        }
        if (kind == 'Address') {
            Map<String, Object> a = FinalAddressAnswer.clean(value);
            return a == null ? null : FinalAddressAnswer.format(a);
        }
        if (kind == 'Options' || kind == 'Choice') {
            List<Object> picked = value instanceof List<Object>
                ? (List<Object>) value
                : value instanceof String && kind == 'Options'
                      ? (List<Object>) ((String) value).split(';')
                      : new List<Object>{ value };
            List<String> names = new List<String>();
            for (Object o : picked) {
                if (o != null) {
                    names.add(optionText(id, config, str(o).trim()));
                }
            }
            return String.join(names, type == 'ranking' ? ' > ' : ', ');
        }
        if (kind == 'Date') {
            return dateText(str(value));
        }
        if (kind == 'DateTime') {
            return dateTimeText(str(value));
        }
        String shown = str(value);
        if (kind == 'Number') {
            if (str(config.get('inputType')) == 'percent') {
                shown += '%';
            }
            String prefix = text(
                'el:' + id + '.valuePrefix',
                str(config.get('valuePrefix'))
            );
            String suffix = text(
                'el:' + id + '.valueSuffix',
                str(config.get('valueSuffix'))
            );
            shown =
                (prefix == null ? '' : prefix) +
                shown +
                (suffix == null ? '' : suffix);
        }
        return shown;
    }

    private String yesNo(String id, Map<String, Object> config, Boolean value) {
        String name = value ? 'yesLabel' : 'noLabel';
        String own = text('el:' + id + '.' + name, str(config.get(name)));
        if (String.isNotBlank(own)) {
            return own;
        }
        return value
            ? word('Final_Run_Yes', System.Label.Final_Run_Yes)
            : word('Final_Run_No', System.Label.Final_Run_No);
    }

    /** Only the grid's own statements, in the form's order. */
    private List<String> gridText(
        String id,
        Map<String, Object> config,
        Map<String, Object> picks
    ) {
        List<String> out = new List<String>();
        if (picks == null) {
            return out;
        }
        for (Object r : asList(config.get('rows'))) {
            Map<String, Object> row = asMap(r);
            String key = row == null ? null : str(row.get('value'));
            if (key == null || isBlankValue(picks.get(key))) {
                continue;
            }
            String statement = text(
                'el:' + id + '.row:' + key,
                String.isBlank(str(row.get('label')))
                    ? key
                    : str(row.get('label'))
            );
            // An unauthored grid has four choices, Disagree first
            out.add(
                statement +
                    ': ' +
                    pointText(id, config, picks.get(key), AGREEMENT, 1)
            );
        }
        return out;
    }

    /** "Agree (4)"; a point with no wording is just its number. */
    private String pointText(
        String id,
        Map<String, Object> config,
        Object value,
        List<String> defaults,
        Integer skip
    ) {
        String key = str(value);
        List<Object> points = asList(config.get('points'));
        String label = null;
        if (points.isEmpty()) {
            try {
                Integer at = Integer.valueOf(key) - 1 + skip;
                if (at >= skip && at < defaults.size()) {
                    label = text(
                        'el:' + id + '.point:' + key,
                        word(defaults[at], builtIn(defaults[at]))
                    );
                }
            } catch (Exception e) {
                label = null; // not one of the default points: show it as sent
            }
        }
        for (Object p : points) {
            Map<String, Object> point = asMap(p);
            if (point != null && str(point.get('value')) == key) {
                label = text(
                    'el:' + id + '.point:' + key,
                    str(point.get('label'))
                );
            }
        }
        if (String.isBlank(label) || label == key) {
            return key;
        }
        return key.isNumeric() ? label + ' (' + key + ')' : label;
    }

    private String optionText(
        String id,
        Map<String, Object> config,
        String key
    ) {
        for (String name : new List<String>{ 'options', 'schemaOptions' }) {
            for (Object o : asList(config.get(name))) {
                Map<String, Object> option = asMap(o);
                if (option != null && str(option.get('value')) == key) {
                    String label = str(option.get('label'));
                    return text(
                        'el:' + id + '.opt:' + key,
                        String.isBlank(label) ? key : label
                    );
                }
            }
        }
        return key;
    }

    /** The name the person saw when they picked it, checked again as them.
     *  One they can't see now is left out: an Id means nothing in an email. */
    private String recordName(
        Map<String, Object> el,
        Map<String, Object> config,
        Object value
    ) {
        Map<String, Object> lookup = asMap(el.get('lookupConfig'));
        if (lookup == null) {
            lookup = asMap(config.get('lookupConfig'));
        }
        if (lookup == null && config.get('referenceTo') instanceof String) {
            lookup = new Map<String, Object>{
                'targetObject' => config.get('referenceTo')
            };
        }
        String key = JSON.serialize(
            new List<Object>{ lookup, str(value), scope }
        );
        if (namesRead.containsKey(key)) {
            return namesRead.get(key);
        }
        // Hundreds of records in one form: a missing name beats no email.
        if (Limits.getLimitQueries() - Limits.getQueries() < 40) {
            return '…';
        }
        try {
            FinalLookupService.Row row = FinalLookupService.row(
                lookup,
                Id.valueOf(str(value)),
                scope
            );
            namesRead.put(key, row == null ? null : row.title);
            return namesRead.get(key);
        } catch (Exception e) {
            return null;
        }
    }

    private String formulaText(
        Map<String, Object> el,
        String id,
        Map<String, Object> config
    ) {
        if (forRespondent && config.get('showOnForm') == false) {
            return null;
        }
        FinalFormulaService.Result r = (FinalFormulaService.Result) calculated.get(
            id
        );
        if (r == null || r.status == 'blank') {
            return null;
        }
        if (r.status == 'error') {
            return '#Error!';
        }
        String type = str(config.get('resultType'));
        if (r.value instanceof Boolean) {
            return yesNo(id, config, (Boolean) r.value);
        }
        if (type == 'date') {
            return dateText(str(r.value));
        }
        if (type == 'number' || type == 'currency' || type == 'percent') {
            Integer places = config.get('decimals') instanceof Integer
                ? Math.max(0, Math.min(4, (Integer) config.get('decimals')))
                : 2;
            String n = String.valueOf(
                Decimal.valueOf(str(r.value))
                    .setScale(places, System.RoundingMode.HALF_UP)
                    .toPlainString()
            );
            if (type == 'percent') {
                return n + '%';
            }
            Map<String, Object> render = asMap(el.get('render'));
            String code = render == null
                ? null
                : str(render.get('currencyCode'));
            return type == 'currency' && code != null ? code + ' ' + n : n;
        }
        return str(r.value);
    }

    /** English reads "22 Dec 2026"; other languages get the ISO date, which
     *  never mixes an English month into their text. */
    private String dateText(String iso) {
        try {
            Date d = Date.valueOf(iso.left(10));
            return isEnglish()
                ? Datetime.newInstanceGmt(d, Time.newInstance(0, 0, 0, 0))
                      .formatGmt('d MMM yyyy')
                : String.valueOf(d);
        } catch (Exception e) {
            return iso;
        }
    }

    private String dateTimeText(String iso) {
        try {
            Datetime d = (Datetime) JSON.deserialize(
                JSON.serialize(iso),
                Datetime.class
            );
            return d.format(
                isEnglish() ? 'd MMM yyyy, h:mm a z' : 'yyyy-MM-dd HH:mm z',
                UserInfo.getTimeZone().getID()
            );
        } catch (Exception e) {
            return iso;
        }
    }

    private Boolean isEnglish() {
        String code = lang;
        if (code == null) {
            Map<String, Object> languages = asMap(spec.get('languages'));
            code = languages == null ? null : str(languages.get('default'));
        }
        return code == null || code.startsWith('en');
    }

    private String text(String key, String fallback) {
        return FinalSpecLanguage.text(spec, lang, key, fallback);
    }

    /** The built-in word itself, in the running user's language. */
    private static String builtIn(String name) {
        return System.Label.get(FinalGuestController.labelNamespace(), name);
    }

    private String word(String name, String fallback) {
        return words.containsKey(name) ? words.get(name) : fallback;
    }

    // ------------------------------------------------------------- as HTML

    /** Email-safe HTML: escaped, inline styles only, no line breaks. */
    public static String html(List<Block> blocks) {
        List<String> out = new List<String>();
        for (Block b : blocks) {
            if (String.isNotBlank(b.title)) {
                out.add(
                    '<h2 style="margin:24px 0 8px;font-size:16px">' +
                        esc(b.title) +
                        '</h2>'
                );
            }
            for (Line l : b.lines) {
                List<String> safe = new List<String>();
                for (String a : l.answers) {
                    safe.add(esc(a));
                }
                out.add(
                    '<p style="margin:0 0 14px"><span style="color:#5a6478">' +
                        esc(l.question) +
                        '</span><br/>' +
                        String.join(safe, '<br/>') +
                        '</p>'
                );
            }
        }
        return String.join(out, '');
    }

    public static String esc(String s) {
        return s == null
            ? ''
            : s.replace('&', '&amp;')
                  .replace('<', '&lt;')
                  .replace('>', '&gt;')
                  .replace('"', '&quot;')
                  .replaceAll('\r\n|\r|\n', '<br/>');
    }

    // -------------------------------------------------------------- helpers

    private static Boolean isBlankValue(Object v) {
        return v == null ||
            (v instanceof String && String.isBlank((String) v)) ||
            (v instanceof List<Object> && ((List<Object>) v).isEmpty());
    }

    private static String str(Object v) {
        return v == null ? null : String.valueOf(v);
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
