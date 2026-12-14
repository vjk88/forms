/**
 * Calculated answers (#78): the server side of the formula engine
 * (docs/FinalDesign/specs/CALCULATED_ANSWERS_SPEC.md).
 *
 * compile() turns a stored formula (questions as {!el_x}, comments allowed)
 * into two versions:
 *   - render: bare ids, no comments; browsers run it with the patched formulon
 *     (c/finalFormulaEngine), which makes the same text
 *   - compiled: question ids swapped for FinalFormulaSlots members (n1, t1, b1,
 *     d1), choice functions rewritten to exact text tests (§10.2), and every
 *     argument that can crash FormulaEval wrapped in a guard (§7.4)
 * It refuses, in plain words, everything §7.3 and §7.4 refuse, before
 * FormulaEval's build() is ever called: a bad typed-in REGEX pattern or a
 * 600-deep nest crashes build() itself, and that crash can't be caught.
 *
 * evaluate() fills a fresh FinalFormulaSlots from the answers, checks every
 * input first (a bad one makes the result an error and FormulaEval is never
 * called), runs FormulaEval and applies §5: range, rounding, percent x 100,
 * the 1,300-character cut and the never-blank checkbox.
 *
 * The shared case file (lwc/finalFormulaEngine/__tests__/formulaCases.json)
 * runs through this class in FinalFormulaCasesTest and through the browser
 * engine in jest, so the two can't drift apart.
 */
public with sharing class FinalFormulaService {
    public static final Integer MAX_LENGTH = 3900;
    public static final Integer MAX_DEPTH = 100;
    public static final Integer MAX_SLOTS_PER_KIND = 50;
    public static final Integer TEXT_INPUT_MAX = 32768;
    public static final Integer TEXT_RESULT_MAX = 1300;
    private static final Decimal NUMBER_LIMIT = 100000000000000.0;
    private static final Date DATE_MIN = Date.newInstance(1700, 1, 1);
    private static final Date DATE_MAX = Date.newInstance(4000, 12, 31);
    private static final String WHOLE_LIMIT = '1000000';
    private static final Pattern NUMBER_TEXT = Pattern.compile(
        '^[+-]?(\\d+\\.?\\d*|\\.\\d+)([eE][+-]?\\d+)?$'
    );
    private static final Pattern ISO_DATE = Pattern.compile(
        '^(\\d{4})-(\\d{2})-(\\d{2})$'
    );

    public static final Set<String> RESULT_TYPES = new Set<String>{
        'checkbox',
        'currency',
        'date',
        'number',
        'percent',
        'text'
    };
    private static final Map<String, String> RETURN_TYPE_BY_RESULT = new Map<String, String>{
        'checkbox' => 'BOOLEAN',
        'currency' => 'DECIMAL',
        'date' => 'DATE',
        'number' => 'DECIMAL',
        'percent' => 'DECIMAL',
        'text' => 'STRING'
    };
    private static final Map<String, FormulaEval.FormulaReturnType> RETURN_TYPES = new Map<String, FormulaEval.FormulaReturnType>{
        'BOOLEAN' => FormulaEval.FormulaReturnType.BOOLEAN,
        'DATE' => FormulaEval.FormulaReturnType.DATE,
        'DECIMAL' => FormulaEval.FormulaReturnType.DECIMAL,
        'STRING' => FormulaEval.FormulaReturnType.STRING
    };
    /** Question kind -> slot prefix. */
    private static final Map<String, String> SLOT_PREFIX_BY_KIND = new Map<String, String>{
        'number' => 'n',
        'currency' => 'n',
        'percent' => 'n',
        'text' => 't',
        'picklist' => 't',
        'multipicklist' => 't',
        'checkbox' => 'b',
        'date' => 'd'
    };
    public static final Set<String> READ_KINDS = SLOT_PREFIX_BY_KIND.keySet();

    /** §7.2: the only functions a form formula may call. */
    public static final Set<String> ALLOWED_FUNCTIONS = new Set<String>{
        'AND',
        'OR',
        'NOT',
        'IF',
        'CASE',
        'ISBLANK',
        'ISNULL',
        'BLANKVALUE',
        'NULLVALUE',
        'ISNUMBER',
        'ISPICKVAL',
        'INCLUDES',
        'ABS',
        'CEILING',
        'FLOOR',
        'MCEILING',
        'MFLOOR',
        'MAX',
        'MIN',
        'MOD',
        'ROUND',
        'BEGINS',
        'CONTAINS',
        'FIND',
        'LEFT',
        'RIGHT',
        'MID',
        'LEN',
        'LOWER',
        'UPPER',
        'TRIM',
        'LPAD',
        'RPAD',
        'SUBSTITUTE',
        'TEXT',
        'REGEX',
        'VALUE',
        'TODAY',
        'DATE',
        'DATEVALUE',
        'DAY',
        'MONTH',
        'YEAR',
        'WEEKDAY',
        'ADDMONTHS'
    };
    private static final String CRASHY = 'Can stop the submission for some numbers (for example SQRT of a negative). Use Qty * Qty for squares.';
    private static final String TIMES = 'Times aren\'t supported yet.';
    private static final String PLAIN = 'Forms show formula results as plain text.';
    /** §7.3: refused functions and the reason the Studio gives. */
    private static final Map<String, String> REFUSED_FUNCTIONS = new Map<String, String>{
        'SQRT' => CRASHY,
        'LN' => CRASHY,
        'LOG' => CRASHY,
        'EXP' => CRASHY,
        'NOW' => TIMES,
        'DATETIMEVALUE' => TIMES,
        'TIMEVALUE' => TIMES,
        'TIMENOW' => TIMES,
        'HOUR' => TIMES,
        'MINUTE' => TIMES,
        'SECOND' => TIMES,
        'MILLISECOND' => TIMES,
        'HYPERLINK' => PLAIN,
        'IMAGE' => PLAIN,
        'BR' => PLAIN
    };
    /**
     * §7.4: whole-number arguments (0-based) that are clamped to +-1,000,000,
     * and the blank each call gives when one of them is blank.
     */
    private static final Map<String, List<Integer>> WHOLE_NUMBER_ARGS = new Map<String, List<Integer>>{
        'LEFT' => new List<Integer>{ 1 },
        'RIGHT' => new List<Integer>{ 1 },
        'MID' => new List<Integer>{ 1, 2 },
        'LPAD' => new List<Integer>{ 1 },
        'RPAD' => new List<Integer>{ 1 },
        'FIND' => new List<Integer>{ 2 },
        'ADDMONTHS' => new List<Integer>{ 1 },
        'ROUND' => new List<Integer>{ 1 }
    };
    private static final Map<String, String> BLANK_OF = new Map<String, String>{
        'LEFT' => '""',
        'RIGHT' => '""',
        'MID' => '""',
        'LPAD' => '""',
        'RPAD' => '""',
        'FIND' => 'NULL',
        'ADDMONTHS' => 'NULL',
        'ROUND' => 'NULL'
    };

    // ------------------------------------------------------------------ errors

    /** A formula the Studio must refuse; code is stable, message is for people. */
    public class FormulaException extends Exception {
        public String code;
    }

    private static FormulaException refuse(String code, String message) {
        FormulaException e = new FormulaException(message);
        e.code = code;
        return e;
    }

    // ------------------------------------------------------------------ tokens

    public class Token {
        public String t; // str | comment | ref | ws | id | num | op
        public String v;
        public String id; // ref only
        public Boolean sp = false; // a space or comment came right before it
        Token(String t, String v) {
            this.t = t;
            this.v = v;
        }
    }

    private static Boolean isLetter(Integer c) {
        return (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
    }
    private static Boolean isDigit(Integer c) {
        return c >= 48 && c <= 57;
    }
    private static Boolean isIdStart(Integer c) {
        return isLetter(c) || c == 95;
    }
    private static Boolean isIdPart(Integer c) {
        return isIdStart(c) || isDigit(c);
    }
    private static Boolean isSpace(Integer c) {
        return c == 32 || c == 9 || c == 10 || c == 13;
    }

    /**
     * Splits a formula into tokens, exactly as finalFormulaEngine.tokenize does.
     * Quoted text is one token (a backslash escapes the next character), so
     * nothing inside quotes is ever read as a comment, a reference or a call.
     */
    public static List<Token> tokenize(String formula) {
        String s = formula == null ? '' : formula;
        List<Token> tokens = new List<Token>();
        Integer n = s.length();
        Integer i = 0;
        while (i < n) {
            Integer c = s.charAt(i);
            if (c == 34 || c == 39) {
                Integer j = i + 1;
                while (j < n && s.charAt(j) != c) {
                    j += s.charAt(j) == 92 ? 2 : 1;
                }
                if (j >= n) {
                    throw refuse(
                        'UNCLOSED_TEXT',
                        'A quoted text is never closed.'
                    );
                }
                tokens.add(new Token('str', s.substring(i, j + 1)));
                i = j + 1;
                continue;
            }
            if (c == 47 && i + 1 < n && s.charAt(i + 1) == 42) {
                Integer endAt = s.indexOf('*/', i + 2);
                if (endAt < 0) {
                    throw refuse(
                        'UNCLOSED_COMMENT',
                        'A comment is never closed (*/ is missing).'
                    );
                }
                tokens.add(new Token('comment', s.substring(i, endAt + 2)));
                i = endAt + 2;
                continue;
            }
            if (c == 123 && i + 1 < n && s.charAt(i + 1) == 33) {
                Integer j = i + 2;
                if (j < n && isLetter(s.charAt(j))) {
                    j++;
                    while (j < n && isIdPart(s.charAt(j))) {
                        j++;
                    }
                }
                if (j == i + 2 || j >= n || s.charAt(j) != 125) {
                    throw refuse(
                        'BAD_REFERENCE',
                        'A question reference is broken.'
                    );
                }
                Token ref = new Token('ref', s.substring(i, j + 1));
                ref.id = s.substring(i + 2, j);
                tokens.add(ref);
                i = j + 1;
                continue;
            }
            Integer j = i;
            String type;
            if (isSpace(c)) {
                type = 'ws';
                while (j < n && isSpace(s.charAt(j))) {
                    j++;
                }
            } else if (isIdStart(c)) {
                type = 'id';
                while (j < n && isIdPart(s.charAt(j))) {
                    j++;
                }
            } else if (
                isDigit(c) || (c == 46 && i + 1 < n && isDigit(s.charAt(i + 1)))
            ) {
                type = 'num';
                while (j < n && isDigit(s.charAt(j))) {
                    j++;
                }
                if (j < n && s.charAt(j) == 46) {
                    j++;
                    while (j < n && isDigit(s.charAt(j))) {
                        j++;
                    }
                }
            } else {
                type = 'op';
                j = i + 1;
            }
            tokens.add(new Token(type, s.substring(i, j)));
            i = j;
        }
        return tokens;
    }

    /** Stored formula -> render formula: a comment becomes one space, {!id} becomes id. */
    public static String toRender(List<Token> tokens) {
        List<String> out = new List<String>();
        for (Token t : tokens) {
            out.add(t.t == 'comment' ? ' ' : t.t == 'ref' ? t.id : t.v);
        }
        return String.join(out, '');
    }

    /**
     * Points every {!id} in a stored formula at a new id (copy, import). Ids not
     * in the map stay as they are, and so does a formula that can't be read;
     * publish refuses both with a plain message.
     */
    public static String renameReads(
        String formula,
        Map<String, String> freshIdByOld
    ) {
        List<Token> tokens;
        try {
            tokens = tokenize(formula);
        } catch (FormulaException e) {
            return formula;
        }
        List<String> out = new List<String>();
        for (Token t : tokens) {
            String fresh = t.t == 'ref' ? freshIdByOld.get(t.id) : null;
            out.add(fresh == null ? t.v : '{!' + fresh + '}');
        }
        return String.join(out, '');
    }

    // ------------------------------------------------------------------ tree

    private class Node {
        String kind; // tok | call | group
        Token tok; // the token, the call's name, or the group's "("
        List<List<Node>> args = new List<List<Node>>();
        Node(String kind, Token tok) {
            this.kind = kind;
            this.tok = tok;
        }
    }

    private class Parser {
        List<Token> toks;
        Integer pos = 0;
        Parser(List<Token> solid) {
            toks = solid;
        }
        Boolean peekOp(String v) {
            return pos < toks.size() && toks[pos].t == 'op' && toks[pos].v == v;
        }
        List<Node> seq() {
            List<Node> out = new List<Node>();
            while (pos < toks.size()) {
                Token t = toks[pos];
                if (t.t == 'op' && (t.v == ',' || t.v == ')')) {
                    break;
                }
                if (
                    t.t == 'id' &&
                    pos + 1 < toks.size() &&
                    toks[pos + 1].t == 'op' &&
                    toks[pos + 1].v == '('
                ) {
                    Node call = new Node('call', t);
                    pos += 2;
                    if (peekOp(')')) {
                        pos++;
                    } else {
                        while (true) {
                            call.args.add(seq());
                            if (peekOp(',')) {
                                pos++;
                                continue;
                            }
                            if (peekOp(')')) {
                                pos++;
                                break;
                            }
                            throw refuse(
                                'BRACKETS',
                                'A bracket is never closed.'
                            );
                        }
                    }
                    out.add(call);
                    continue;
                }
                if (t.t == 'op' && t.v == '(') {
                    Node grp = new Node('group', t);
                    pos++;
                    grp.args.add(seq());
                    if (!peekOp(')')) {
                        throw refuse(
                            'BRACKETS',
                            'A bracket is never closed, or a comma is outside a function.'
                        );
                    }
                    pos++;
                    out.add(grp);
                    continue;
                }
                out.add(new Node('tok', t));
                pos++;
            }
            return out;
        }
    }

    // ------------------------------------------------------------------ compile

    public class Compiled {
        public String renderFormula;
        public List<String> reads = new List<String>(); // element ids, first use first
        public Map<String, String> readKinds = new Map<String, String>();
        public String serverFormula;
        public Map<String, String> slots = new Map<String, String>(); // slot -> element id
        public List<String> valueSlots = new List<String>(); // slots read by VALUE()
        public String returnType;
    }

    /** Compile state for one formula. */
    private class Compiler {
        Map<String, String> kinds;
        Compiled result = new Compiled();
        Map<String, String> slotByElement = new Map<String, String>();
        Map<String, Integer> countByPrefix = new Map<String, Integer>{
            'n' => 0,
            't' => 0,
            'b' => 0,
            'd' => 0
        };

        Compiler(Map<String, String> kinds) {
            this.kinds = kinds == null ? new Map<String, String>() : kinds;
        }

        String kindOf(Token ref) {
            String kind = kinds.get(ref.id);
            if (kind == null || !SLOT_PREFIX_BY_KIND.containsKey(kind)) {
                throw refuse(
                    'UNKNOWN_QUESTION',
                    'The formula reads a question that is no longer on the form.'
                );
            }
            return kind;
        }

        String slotOf(Token ref) {
            String kind = kindOf(ref);
            String slot = slotByElement.get(ref.id);
            if (slot == null) {
                String prefix = SLOT_PREFIX_BY_KIND.get(kind);
                Integer next = countByPrefix.get(prefix) + 1;
                if (next > MAX_SLOTS_PER_KIND) {
                    throw refuse(
                        'TOO_MANY_READS',
                        'A formula can read at most 50 questions of each kind.'
                    );
                }
                countByPrefix.put(prefix, next);
                slot = prefix + next;
                slotByElement.put(ref.id, slot);
                result.slots.put(slot, ref.id);
            }
            return slot;
        }

        /** The ref when the argument is exactly one question reference, else null. */
        Token singleRef(List<Node> arg) {
            return arg != null &&
                arg.size() == 1 &&
                arg[0].kind == 'tok' &&
                arg[0].tok.t == 'ref'
                ? arg[0].tok
                : null;
        }

        Boolean isChoice(String kind) {
            return kind == 'picklist' || kind == 'multipicklist';
        }

        String printSeq(List<Node> seq) {
            String out = '';
            for (Node node : seq) {
                String part = printNode(node);
                out += (node.tok.sp && out != '' ? ' ' : '') + part;
            }
            return out;
        }

        String printNode(Node node) {
            if (node.kind == 'group') {
                return '(' + printSeq(node.args[0]) + ')';
            }
            if (node.kind == 'call') {
                return printCall(node);
            }
            Token t = node.tok;
            if (t.t == 'ref') {
                String kind = kindOf(t);
                if (isChoice(kind)) {
                    throw refuse(
                        'CHOICE_USE',
                        kind == 'picklist'
                            ? 'A single-choice question can only be read with ISPICKVAL, CASE or TEXT.'
                            : 'A multi-select question can only be read with INCLUDES or ISBLANK.'
                    );
                }
                return slotOf(t);
            }
            if (t.t == 'id') {
                String upper = t.v.toUpperCase();
                if (upper == 'TRUE' || upper == 'FALSE' || upper == 'NULL') {
                    return t.v;
                }
                throw refuse(
                    'UNKNOWN_NAME',
                    t.v + ' isn\'t a question on this form.'
                );
            }
            if (t.t == 'op' && t.v == '^') {
                throw refuse('REFUSED_FUNCTION', CRASHY);
            }
            return t.v;
        }

        List<String> printArgs(List<List<Node>> args) {
            List<String> out = new List<String>();
            for (List<Node> arg : args) {
                out.add(printSeq(arg).trim());
            }
            return out;
        }

        String printCall(Node node) {
            String name = node.tok.v.toUpperCase();
            if (REFUSED_FUNCTIONS.containsKey(name)) {
                throw refuse('REFUSED_FUNCTION', REFUSED_FUNCTIONS.get(name));
            }
            if (!ALLOWED_FUNCTIONS.contains(name)) {
                throw refuse(
                    'UNKNOWN_FUNCTION',
                    name + ' isn\'t available in form formulas.'
                );
            }
            List<List<Node>> args = node.args;
            Token first = args.isEmpty() ? null : singleRef(args[0]);
            String firstKind = first == null ? null : kindOf(first);

            if (name == 'ISPICKVAL') {
                if (firstKind != 'picklist' || args.size() != 2) {
                    throw refuse(
                        'CHOICE_USE',
                        'ISPICKVAL needs a single-choice question and a value.'
                    );
                }
                checkChoiceLiteral(name, args[1]);
                return '(' +
                    slotOf(first) +
                    ' = ' +
                    printSeq(args[1]).trim() +
                    ')';
            }
            if (name == 'INCLUDES') {
                if (firstKind != 'multipicklist' || args.size() != 2) {
                    throw refuse(
                        'CHOICE_USE',
                        'INCLUDES needs a multi-select question and a value.'
                    );
                }
                checkChoiceLiteral(name, args[1]);
                // An exact match: "Lunch" no longer matches "Lunchbox", blank is false.
                return 'CONTAINS(";" & ' +
                    slotOf(first) +
                    ' & ";", ";" & ' +
                    printSeq(args[1]).trim() +
                    ' & ";")';
            }
            if (name == 'TEXT' && firstKind == 'picklist' && args.size() == 1) {
                // FormulaEval refuses TEXT() on a text slot; the slot already is the text.
                return slotOf(first);
            }
            if (
                (name == 'CASE' && firstKind == 'picklist') ||
                (name == 'ISBLANK' &&
                firstKind == 'multipicklist')
            ) {
                List<String> printed = new List<String>{ slotOf(first) };
                for (Integer i = 1; i < args.size(); i++) {
                    printed.add(printSeq(args[i]).trim());
                }
                return name + '(' + String.join(printed, ', ') + ')';
            }
            if (name == 'DATE') {
                checkTypedDate(args);
            }
            if (name == 'VALUE') {
                checkValueArg(args);
            }
            if (name == 'REGEX') {
                checkRegexArg(args);
            }
            List<String> printed = printArgs(args);
            if (WHOLE_NUMBER_ARGS.containsKey(name)) {
                return guard(name, args, printed);
            }
            return name + '(' + String.join(printed, ', ') + ')';
        }

        /**
         * §7.4: IF(ISBLANK(x), <blank>, f(..., MAX(-1000000, MIN(1000000, x)), ...)).
         * A blank out of MAX/MIN, or a position of 2^31, crashes FormulaEval.
         */
        String guard(String name, List<List<Node>> args, List<String> printed) {
            List<String> blanks = new List<String>();
            for (Integer idx : WHOLE_NUMBER_ARGS.get(name)) {
                if (idx >= args.size() || isSmallNumber(args[idx])) {
                    continue;
                }
                String x = '(' + printed[idx] + ')';
                blanks.add('ISBLANK(' + x + ')');
                printed[idx] =
                    'MAX(-' +
                    WHOLE_LIMIT +
                    ', MIN(' +
                    WHOLE_LIMIT +
                    ', ' +
                    x +
                    '))';
            }
            String call = name + '(' + String.join(printed, ', ') + ')';
            if (blanks.isEmpty()) {
                return call;
            }
            String test = blanks.size() == 1
                ? blanks[0]
                : 'OR(' + String.join(blanks, ', ') + ')';
            return 'IF(' + test + ', ' + BLANK_OF.get(name) + ', ' + call + ')';
        }

        Boolean isSmallNumber(List<Node> arg) {
            if (
                arg.size() != 1 ||
                arg[0].kind != 'tok' ||
                arg[0].tok.t != 'num'
            ) {
                return false;
            }
            return Decimal.valueOf(arg[0].tok.v) <= 1000000;
        }

        /**
         * C1: as in Salesforce, the value ISPICKVAL and INCLUDES test is typed-in
         * text. It can't hold ";", which joins multi-select values on the server.
         */
        void checkChoiceLiteral(String name, List<Node> arg) {
            if (
                arg.size() != 1 ||
                arg[0].kind != 'tok' ||
                arg[0].tok.t != 'str'
            ) {
                throw refuse(
                    'CHOICE_LITERAL',
                    name + ' needs a typed-in value in quotes, like "VIP".'
                );
            }
            if (arg[0].tok.v.contains(';')) {
                throw refuse(
                    'CHOICE_LITERAL',
                    'A choice value can\'t contain ";".'
                );
            }
        }

        /** §7.4: DATE takes three typed-in numbers that make a real date. */
        void checkTypedDate(List<List<Node>> args) {
            List<Integer> parts = new List<Integer>();
            for (List<Node> arg : args) {
                if (
                    arg.size() != 1 ||
                    arg[0].kind != 'tok' ||
                    arg[0].tok.t != 'num' ||
                    arg[0].tok.v.contains('.') ||
                    arg[0].tok.v.length() > 4
                ) {
                    throw refuse(
                        'DATE_TYPED',
                        'DATE needs three typed-in whole numbers, like DATE(2027, 6, 13).'
                    );
                }
                parts.add(Integer.valueOf(arg[0].tok.v));
            }
            if (parts.size() != 3) {
                throw refuse(
                    'DATE_TYPED',
                    'DATE needs three typed-in whole numbers, like DATE(2027, 6, 13).'
                );
            }
            Integer y = parts[0];
            Integer m = parts[1];
            Integer d = parts[2];
            if (
                y < 1700 ||
                y > 4000 ||
                m < 1 ||
                m > 12 ||
                d < 1 ||
                d > Date.daysInMonth(y, m)
            ) {
                throw refuse(
                    'DATE_NOT_REAL',
                    'DATE(' +
                        y +
                        ', ' +
                        m +
                        ', ' +
                        d +
                        ') isn\'t a real date between 1700 and 4000.'
                );
            }
        }

        /** §7.4: VALUE reads exactly one question: VALUE(Code) or VALUE(TEXT(Choice)). */
        void checkValueArg(List<List<Node>> args) {
            Token ref = args.size() == 1 ? singleRef(args[0]) : null;
            if (ref != null && kindOf(ref) == 'text') {
                result.valueSlots.add(slotOf(ref));
                return;
            }
            if (
                args.size() == 1 &&
                args[0].size() == 1 &&
                args[0][0].kind == 'call' &&
                args[0][0].tok.v.toUpperCase() == 'TEXT' &&
                args[0][0].args.size() == 1
            ) {
                Token innerRef = singleRef(args[0][0].args[0]);
                if (innerRef != null && kindOf(innerRef) == 'picklist') {
                    result.valueSlots.add(slotOf(innerRef));
                    return;
                }
            }
            throw refuse(
                'VALUE_ONE_QUESTION',
                'VALUE can only read one text question, like VALUE(Code).'
            );
        }

        /** §7.4: the REGEX pattern is typed-in text that compiles the same everywhere. */
        void checkRegexArg(List<List<Node>> args) {
            if (
                args.size() != 2 ||
                args[1].size() != 1 ||
                args[1][0].kind != 'tok' ||
                args[1][0].tok.t != 'str'
            ) {
                throw refuse(
                    'REGEX_TYPED',
                    'The REGEX pattern must be typed-in text in quotes.'
                );
            }
            String raw = args[1][0].tok.v;
            raw = raw.substring(1, raw.length() - 1);
            checkPattern(unescape(raw));
            checkPattern(raw);
        }
    }

    /** Quoted text -> the pattern FormulaEval hands to Java (measured 2026-12-14). */
    @TestVisible
    private static String unescape(String raw) {
        String out = '';
        Integer i = 0;
        while (i < raw.length()) {
            String ch = raw.substring(i, i + 1);
            if (ch == '\\' && i + 1 < raw.length()) {
                String next = raw.substring(i + 1, i + 2);
                // Measured: only \\ and \" collapse; \' \n \r \t stay as typed
                // (Java's regex then reads \n \r \t itself).
                out += next == '\\' || next == '"' ? next : '\\' + next;
                i += 2;
                continue;
            }
            out += ch;
            i++;
        }
        return out;
    }

    /** Letter and digit escapes both regex flavours read the same way. */
    private static final Set<String> SAFE_ESCAPES = new Set<String>{
        'd',
        'D',
        'w',
        'W',
        's',
        'S',
        'b',
        'B',
        't',
        'n',
        'r',
        'f',
        '1',
        '2',
        '3',
        '4',
        '5',
        '6',
        '7',
        '8',
        '9',
        'u',
        'x'
    };

    /**
     * A pattern must compile in Apex (a bad one crashes FormulaEval's build())
     * and must not use a feature Java and JavaScript read differently (review
     * N6): inline flags, atomic or named groups, possessive quantifiers,
     * Java-only escapes like \A, \Q or \p{...}, and class tricks like && or [[.
     */
    private static void checkPattern(String p) {
        String notSame = 'This REGEX pattern uses a feature forms can\'t check the same way everywhere. Try a simpler pattern.';
        Integer n = p.length();
        Boolean inClass = false;
        for (Integer i = 0; i < n; i++) {
            String ch = p.substring(i, i + 1);
            if (ch == '\\') {
                // Any escaped symbol is a plain character in both; letters and digits vary.
                if (
                    i + 1 >= n ||
                    (p.substring(i + 1, i + 2).isAlphanumeric() &&
                    !SAFE_ESCAPES.contains(p.substring(i + 1, i + 2)))
                ) {
                    throw refuse('REGEX_BAD', notSame);
                }
                i++;
                continue;
            }
            if (inClass) {
                if (ch == ']') {
                    inClass = false;
                } else if (
                    ch == '[' ||
                    (ch == '&' &&
                    i + 1 < n &&
                    p.substring(i + 1, i + 2) == '&')
                ) {
                    throw refuse('REGEX_BAD', notSame);
                }
                continue;
            }
            if (ch == '[') {
                inClass = true;
                if (i + 1 < n && p.substring(i + 1, i + 2) == '^') {
                    i++;
                }
                if (i + 1 < n && p.substring(i + 1, i + 2) == ']') {
                    i++; // a leading ] is a plain character
                }
                continue;
            }
            if (ch == '(' && i + 1 < n && p.substring(i + 1, i + 2) == '?') {
                String rest = p.substring(i + 2, Math.min(n, i + 4));
                if (
                    !(rest.startsWith(':') ||
                    rest.startsWith('=') ||
                    rest.startsWith('!') ||
                    rest == '<=' ||
                    rest == '<!')
                ) {
                    throw refuse('REGEX_BAD', notSame);
                }
            }
            if (
                ch == '+' &&
                i > 0 &&
                '*+?}'.contains(p.substring(i - 1, i)) &&
                !(i > 1 &&
                p.substring(i - 2, i - 1) == '\\')
            ) {
                throw refuse('REGEX_BAD', notSame);
            }
        }
        try {
            Pattern.compile(p);
        } catch (Exception e) {
            throw refuse(
                'REGEX_BAD',
                'The REGEX pattern isn\'t valid: check its brackets and backslashes.'
            );
        }
    }

    /**
     * Compiles one stored formula. kinds maps each readable question id to its
     * kind (READ_KINDS). Throws FormulaException with a plain message.
     */
    public static Compiled compile(
        String formula,
        String resultType,
        Map<String, String> kinds
    ) {
        if (!RESULT_TYPES.contains(resultType)) {
            throw refuse('RESULT_TYPE', 'Pick what the formula gives.');
        }
        if (String.isBlank(formula)) {
            throw refuse('EMPTY', 'Write a formula first.');
        }
        List<Token> tokens = tokenize(formula);
        List<Token> solid = new List<Token>();
        Boolean spaced = false;
        Integer depth = 0;
        for (Token t : tokens) {
            if (t.t == 'ws' || t.t == 'comment') {
                spaced = true;
                continue;
            }
            t.sp = spaced;
            spaced = false;
            solid.add(t);
            if (t.t == 'op' && t.v == '(') {
                depth++;
                // Checked before parsing: deep nests crash FormulaEval (and Apex recursion).
                if (depth > MAX_DEPTH) {
                    throw refuse(
                        'TOO_DEEP',
                        'The formula nests more than 100 levels of brackets.'
                    );
                }
            } else if (t.t == 'op' && t.v == ')') {
                depth--;
            }
        }
        Parser parser = new Parser(solid);
        List<Node> tree = parser.seq();
        if (parser.pos < solid.size()) {
            throw refuse(
                'BRACKETS',
                'Check the brackets and commas: something closes too early.'
            );
        }
        Compiler compiler = new Compiler(kinds);
        Compiled result = compiler.result;
        result.serverFormula = compiler.printSeq(tree).trim();
        result.renderFormula = toRender(tokens);
        result.returnType = RETURN_TYPE_BY_RESULT.get(resultType);
        for (Token t : tokens) {
            if (t.t == 'ref' && !result.readKinds.containsKey(t.id)) {
                result.reads.add(t.id);
                result.readKinds.put(t.id, compiler.kindOf(t));
            }
        }
        if (result.serverFormula.length() > MAX_LENGTH) {
            throw refuse(
                'TOO_LONG',
                'The formula is too long once compiled (' +
                    result.serverFormula.length() +
                    ' of 3,900 characters).'
            );
        }
        if (depthOf(result.serverFormula) > MAX_DEPTH) {
            throw refuse(
                'TOO_DEEP',
                'The formula nests more than 100 levels once compiled.'
            );
        }
        return result;
    }

    private static Integer depthOf(String formula) {
        Integer depth = 0;
        Integer most = 0;
        for (Token t : tokenize(formula)) {
            if (t.t == 'op' && t.v == '(') {
                depth++;
                most = Math.max(most, depth);
            } else if (t.t == 'op' && t.v == ')') {
                depth--;
            }
        }
        return most;
    }

    /**
     * Check syntax, part 3: FormulaEval's own build() on the compiled formula,
     * returning Salesforce's message, or null when it builds. Only ever called
     * on a formula compile() has passed (a bad pattern crashes build()).
     */
    public static String buildError(Compiled c, Boolean zeroBlanks) {
        try {
            builder(c, zeroBlanks);
            return null;
        } catch (Exception e) {
            return e.getMessage();
        }
    }

    private static FormulaEval.FormulaInstance builder(
        Compiled c,
        Boolean zeroBlanks
    ) {
        return Formula.builder()
            .withType(FinalFormulaSlots.class)
            .withReturnType(RETURN_TYPES.get(c.returnType))
            .withFormula(c.serverFormula)
            .treatNumericNullAsZero(zeroBlanks == true)
            .build();
    }

    /**
     * Writes render and compiled onto a formula element (publish, §11). Any
     * render/compiled the browser sent is replaced.
     */
    public static Compiled compileElement(
        Map<String, Object> element,
        Map<String, String> kinds
    ) {
        Map<String, Object> config = (Map<String, Object>) element.get(
            'config'
        );
        if (config == null) {
            throw refuse('EMPTY', 'Write a formula first.');
        }
        Compiled c = compile(
            (String) config.get('formula'),
            (String) config.get('resultType'),
            kinds
        );
        element.put(
            'render',
            new Map<String, Object>{
                'formula' => c.renderFormula,
                'reads' => c.readKinds
            }
        );
        element.put(
            'compiled',
            new Map<String, Object>{
                'formula' => c.serverFormula,
                'slots' => c.slots,
                'returnType' => c.returnType,
                'valueSlots' => c.valueSlots
            }
        );
        return c;
    }

    // ------------------------------------------------------------------ evaluate

    public class Result {
        public String status; // value | blank | error
        public Object value; // shown and saved: rounded, percent x 100, date 'YYYY-MM-DD'
        public Object raw; // read by later formulas: unrounded, percent as a decimal (C6, C8)
        public String reason; // BAD_INPUT | VALUE_NOT_NUMBER | DIVIDE_BY_ZERO | OUT_OF_RANGE | FAILED
        public String message;
    }

    private static Result errorResult(String reason, String message) {
        Result r = new Result();
        r.status = 'error';
        r.reason = reason;
        r.message = message;
        return r;
    }
    private static Result valueResult(Object value, Object raw) {
        Result r = new Result();
        r.status = 'value';
        r.value = value;
        r.raw = raw;
        return r;
    }
    private static Result blankResult() {
        Result r = new Result();
        r.status = 'blank';
        return r;
    }

    private class BadInputException extends Exception {
    }

    /** A number answer as a Decimal below 10^14 (§7.4), or BadInputException. */
    @TestVisible
    private static Decimal readNumber(Object raw) {
        Decimal d;
        try {
            if (raw instanceof String) {
                if (!NUMBER_TEXT.matcher((String) raw).matches()) {
                    throw new BadInputException();
                }
                d = Decimal.valueOf((String) raw);
            } else if (
                raw instanceof Decimal ||
                raw instanceof Integer ||
                raw instanceof Long ||
                raw instanceof Double
            ) {
                d = Decimal.valueOf(String.valueOf(raw));
            } else {
                throw new BadInputException();
            }
        } catch (BadInputException e) {
            throw e;
        } catch (Exception e) {
            throw new BadInputException();
        }
        if (d.abs() >= NUMBER_LIMIT) {
            throw new BadInputException();
        }
        return d;
    }

    private static Date readDate(Object raw) {
        if (raw instanceof Date) {
            Date d = (Date) raw;
            if (d < DATE_MIN || d > DATE_MAX) {
                throw new BadInputException();
            }
            return d;
        }
        if (!(raw instanceof String)) {
            throw new BadInputException();
        }
        Matcher m = ISO_DATE.matcher((String) raw);
        if (!m.matches()) {
            throw new BadInputException();
        }
        Integer y = Integer.valueOf(m.group(1));
        Integer mo = Integer.valueOf(m.group(2));
        Integer da = Integer.valueOf(m.group(3));
        if (
            y < 1700 ||
            y > 4000 ||
            mo < 1 ||
            mo > 12 ||
            da < 1 ||
            da > Date.daysInMonth(y, mo)
        ) {
            throw new BadInputException();
        }
        return Date.newInstance(y, mo, da);
    }

    private static Boolean isBlankRaw(Object raw) {
        return raw == null || (raw instanceof String && (String) raw == '');
    }

    /** One answer -> its slot value (§7.4 input checks); BadInputException when it can't be used. */
    private static Object readInput(String kind, Object raw) {
        if (raw instanceof Map<String, Object>) {
            throw new BadInputException(); // another calculated answer that failed
        }
        if (kind == 'number' || kind == 'currency' || kind == 'percent') {
            if (isBlankRaw(raw)) {
                return null;
            }
            Decimal d = readNumber(raw);
            return kind == 'percent'
                ? d.divide(100, Math.max(d.scale(), 0) + 2)
                : d;
        }
        if (kind == 'checkbox') {
            if (raw == null || raw instanceof Boolean) {
                return raw;
            }
            throw new BadInputException();
        }
        if (kind == 'date') {
            return isBlankRaw(raw) ? null : readDate(raw);
        }
        if (kind == 'multipicklist') {
            List<String> picked = new List<String>();
            if (raw instanceof List<Object>) {
                for (Object v : (List<Object>) raw) {
                    if (!(v instanceof String)) {
                        throw new BadInputException();
                    }
                    if ((String) v != '') {
                        picked.add((String) v);
                    }
                }
            } else if (raw instanceof String) {
                for (String v : ((String) raw).split(';')) {
                    if (v != '') {
                        picked.add(v);
                    }
                }
            } else if (raw != null) {
                throw new BadInputException();
            }
            String joined = String.join(picked, ';');
            if (joined.length() > TEXT_INPUT_MAX) {
                throw new BadInputException();
            }
            return joined == '' ? null : joined;
        }
        if (isBlankRaw(raw)) {
            return null; // FormulaEval treats an empty Apex string as not blank
        }
        if (
            !(raw instanceof String) || ((String) raw).length() > TEXT_INPUT_MAX
        ) {
            throw new BadInputException();
        }
        return raw;
    }

    /** Works out one calculated answer from a published formula element. */
    public static Result evaluate(
        Map<String, Object> element,
        Map<String, Object> valuesByElement
    ) {
        Map<String, Object> config = (Map<String, Object>) element.get(
            'config'
        );
        Map<String, Object> render = (Map<String, Object>) element.get(
            'render'
        );
        Map<String, Object> compiled = (Map<String, Object>) element.get(
            'compiled'
        );
        if (config == null || render == null || compiled == null) {
            return errorResult('FAILED', 'The formula isn\'t compiled.');
        }
        Compiled c = new Compiled();
        c.serverFormula = (String) compiled.get('formula');
        c.returnType = (String) compiled.get('returnType');
        Map<String, Object> slots = (Map<String, Object>) compiled.get('slots');
        for (String slot : slots.keySet()) {
            c.slots.put(slot, (String) slots.get(slot));
        }
        for (Object slot : (List<Object>) compiled.get('valueSlots')) {
            c.valueSlots.add((String) slot);
        }
        Map<String, Object> reads = (Map<String, Object>) render.get('reads');
        for (String id : reads.keySet()) {
            c.readKinds.put(id, (String) reads.get(id));
        }
        Object decimals = config.get('decimals');
        return evaluate(
            c,
            (String) config.get('resultType'),
            decimals == null ? 2 : Integer.valueOf(decimals),
            'blank' != (String) config.get('blanks'),
            valuesByElement
        );
    }

    public static Result evaluate(
        Compiled c,
        String resultType,
        Integer decimals,
        Boolean zeroBlanks,
        Map<String, Object> valuesByElement
    ) {
        Map<String, Object> values = valuesByElement == null
            ? new Map<String, Object>()
            : valuesByElement;
        Map<String, Object> slotValues = new Map<String, Object>();
        for (String slot : c.slots.keySet()) {
            String id = c.slots.get(slot);
            try {
                slotValues.put(
                    slot,
                    readInput(c.readKinds.get(id), values.get(id))
                );
            } catch (BadInputException e) {
                return errorResult(
                    'BAD_INPUT',
                    'The answer to ' + id + ' can\'t be used in a formula.'
                );
            }
        }
        for (String slot : c.valueSlots) {
            Object v = slotValues.get(slot);
            if (v == null) {
                continue;
            }
            try {
                readNumber(v);
            } catch (BadInputException e) {
                return errorResult('VALUE_NOT_NUMBER', 'VALUE needs a number.');
            }
        }
        FinalFormulaSlots filled = (FinalFormulaSlots) JSON.deserialize(
            JSON.serialize(slotValues),
            FinalFormulaSlots.class
        );
        Object out;
        try {
            out = builder(c, zeroBlanks).evaluate(filled);
        } catch (Exception e) {
            String message = e.getMessage();
            return errorResult(
                message != null && message.containsIgnoreCase('division')
                    ? 'DIVIDE_BY_ZERO'
                    : 'FAILED',
                message
            );
        }
        return finish(resultType, out, decimals);
    }

    private static Result finish(
        String resultType,
        Object out,
        Integer decimals
    ) {
        if (resultType == 'checkbox') {
            Boolean b = out instanceof Boolean && (Boolean) out;
            return valueResult(b, b);
        }
        if (out == null || (out instanceof String && (String) out == '')) {
            return blankResult();
        }
        if (resultType == 'text') {
            String text = String.valueOf(out);
            text = text.length() > TEXT_RESULT_MAX
                ? text.substring(0, TEXT_RESULT_MAX)
                : text;
            return valueResult(text, text);
        }
        if (resultType == 'date') {
            Date d = out instanceof Datetime
                ? ((Datetime) out).dateGmt()
                : (Date) out;
            if (d < DATE_MIN || d > DATE_MAX) {
                return errorResult(
                    'OUT_OF_RANGE',
                    'The date is outside 1700 to 4000.'
                );
            }
            String iso =
                String.valueOf(d.year()).leftPad(4, '0') +
                '-' +
                String.valueOf(d.month()).leftPad(2, '0') +
                '-' +
                String.valueOf(d.day()).leftPad(2, '0');
            return valueResult(iso, iso);
        }
        Decimal raw = out instanceof Decimal
            ? (Decimal) out
            : Decimal.valueOf(String.valueOf(out));
        Decimal shown = resultType == 'percent' ? raw * 100 : raw;
        if (shown.abs() >= NUMBER_LIMIT * 10) {
            return errorResult('OUT_OF_RANGE', 'The number is too big.');
        }
        Integer places = Math.min(
            4,
            Math.max(0, decimals == null ? 2 : decimals)
        );
        shown = shown.setScale(places, System.RoundingMode.HALF_UP);
        if (shown.abs() >= NUMBER_LIMIT) {
            return errorResult('OUT_OF_RANGE', 'The number is too big.');
        }
        return valueResult(shown, raw);
    }
}
