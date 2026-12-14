// Regenerate with node scripts/qa/generate-formula-cases-test.cjs.
//
// Calculated answers (#78): writes FinalFormulaCasesTest.cls from the shared
// case file, so the server (FinalFormulaService + FormulaEval) answers every
// case the browser engine answers in jest (finalFormulaEngine.test.js). That
// jest test also fails when this output is out of date.
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const CASES_FILE = path.join(
    root,
    'force-app/main/default/lwc/finalFormulaEngine/__tests__/formulaCases.json'
);
const CLASS_FILE = path.join(
    root,
    'force-app/main/default/classes/FinalFormulaCasesTest.cls'
);
const PER_METHOD = 50;

function apexText(value) {
    return (
        "'" +
        value
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r/g, '\\r')
            .replace(/\n/g, '\\n')
            .replace(/\t/g, '\\t') +
        "'"
    );
}

/**
 * The Apex that runs one case and judges it. `modifier` is 'public ' inside the
 * generated class and '' in anonymous Apex (the dev-org recorder uses it too).
 */
function apexRunner(modifier) {
    const m = modifier;
    return `
    ${m}Map<String, Object> run(Map<String, Object> c, Map<String, Object> sets) {
        Map<String, String> kinds = new Map<String, String>();
        Map<String, Object> values = new Map<String, Object>();
        Map<String, Object> inputSet = (Map<String, Object>) sets.get((String) c.get('inputs'));
        for (String id : inputSet.keySet()) {
            Map<String, Object> input = (Map<String, Object>) inputSet.get(id);
            kinds.put(id, (String) input.get('kind'));
            values.put(id, expand(input.get('value')));
        }
        Map<String, Object> over = (Map<String, Object>) c.get('values');
        if (over != null) {
            for (String id : over.keySet()) {
                values.put(id, expand(over.get(id)));
            }
        }
        Map<String, Object> element = new Map<String, Object>{
            'config' => new Map<String, Object>{
                'formula' => c.get('formula'),
                'resultType' => c.get('type'),
                'decimals' => c.get('decimals'),
                'blanks' => c.get('blanks')
            }
        };
        try {
            FinalFormulaService.Compiled compiled = FinalFormulaService.compileElement(element, kinds);
            String buildError = FinalFormulaService.buildError(compiled, 'blank' != (String) c.get('blanks'));
            if (buildError != null) {
                return new Map<String, Object>{ 'refused' => 'BUILD', 'message' => buildError };
            }
        } catch (FinalFormulaService.FormulaException e) {
            return new Map<String, Object>{ 'refused' => e.code, 'message' => e.getMessage() };
        }
        // Evaluate from the element as it is stored and served (JSON).
        Map<String, Object> stored = (Map<String, Object>) JSON.deserializeUntyped(JSON.serialize(element));
        FinalFormulaService.Result r = FinalFormulaService.evaluate(stored, values);
        return new Map<String, Object>{
            'status' => r.status,
            'value' => r.value,
            'reason' => r.reason,
            'message' => r.message
        };
    }

    ${m}Object expand(Object v) {
        if (v instanceof Map<String, Object> && ((Map<String, Object>) v).containsKey('repeat')) {
            Map<String, Object> r = (Map<String, Object>) v;
            return ((String) r.get('repeat')).repeat(Integer.valueOf(r.get('times')));
        }
        return v;
    }

    ${m}String mismatch(Map<String, Object> c, Map<String, Object> got) {
        Map<String, Object> want = (Map<String, Object>) c.get('expect');
        String id = (String) c.get('id');
        String saw = JSON.serialize(got);
        if (want.containsKey('refused')) {
            return want.get('refused') == got.get('refused') ? null : id + ': wanted refused ' + want.get('refused') + ', got ' + saw;
        }
        if (got.containsKey('refused')) {
            return id + ': refused ' + saw;
        }
        if (want.containsKey('error')) {
            Boolean ok = got.get('status') == 'error' && (want.get('error') == 'ANY' || want.get('error') == got.get('reason'));
            return ok ? null : id + ': wanted error ' + want.get('error') + ', got ' + saw;
        }
        if (want.containsKey('blank')) {
            return got.get('status') == 'blank' ? null : id + ': wanted blank, got ' + saw;
        }
        Object expected = expand(want.get('value'));
        Object actual = got.get('value');
        Boolean same = false;
        if (got.get('status') != 'value') {
            same = false;
        } else if (expected instanceof String) {
            same = actual instanceof String && ((String) expected).equals((String) actual);
        } else if (expected instanceof Boolean) {
            same = actual instanceof Boolean && (Boolean) actual == (Boolean) expected;
        } else if (actual instanceof Decimal) {
            same = (Decimal) actual - Decimal.valueOf(String.valueOf(expected)) == 0;
        }
        return same ? null : id + ': wanted ' + JSON.serialize(want.get('value')) + ', got ' + saw;
    }
`;
}

/** The fields the Apex side reads (the browser-only override is left out). */
function apexCase(c) {
    const out = {};
    for (const key of [
        'id',
        'formula',
        'type',
        'inputs',
        'values',
        'blanks',
        'decimals',
        'expect'
    ]) {
        if (c[key] !== undefined) out[key] = c[key];
    }
    return out;
}

function testClassSource(file) {
    const cases = file.cases.map(apexCase);
    const loaders = [];
    const methods = [];
    for (let start = 0; start < cases.length; start += PER_METHOD) {
        const slice = cases.slice(start, start + PER_METHOD);
        const n = String(start / PER_METHOD).padStart(2, '0');
        loaders.push(
            `    private static void load${n}(List<String> c) {\n` +
                slice
                    .map(
                        (k) => `        c.add(${apexText(JSON.stringify(k))});`
                    )
                    .join('\n') +
                '\n    }'
        );
        methods.push(
            `    @IsTest\n    static void cases${n}() {\n        runSlice(${start}, ${start + slice.length});\n    }`
        );
    }
    return `/**
 * Calculated answers (#78): the shared formula cases on the server.
 * Generated by scripts/qa/generate-formula-cases-test.cjs from
 * lwc/finalFormulaEngine/__tests__/formulaCases.json. Do not edit by hand.
 * The same cases run in the browser engine's jest test.
 */
@IsTest
private class FinalFormulaCasesTest {
    private static final String INPUTS = ${apexText(JSON.stringify(file.inputs))};

${methods.join('\n\n')}

    private static void runSlice(Integer fromIndex, Integer toIndex) {
        Map<String, Object> sets = (Map<String, Object>) JSON.deserializeUntyped(INPUTS);
        List<String> all = allCases();
        Runner runner = new Runner();
        List<String> failures = new List<String>();
        for (Integer i = fromIndex; i < toIndex; i++) {
            Map<String, Object> c = (Map<String, Object>) JSON.deserializeUntyped(all[i]);
            String failure = runner.mismatch(c, runner.run(c, sets));
            if (failure != null) {
                failures.add(failure);
            }
        }
        Assert.areEqual(0, failures.size(), String.join(failures, '\\n'));
    }

    private static List<String> allCases() {
        List<String> c = new List<String>();
${loaders.map((_, i) => `        load${String(i).padStart(2, '0')}(c);`).join('\n')}
        return c;
    }

${loaders.join('\n\n')}

    private class Runner {${apexRunner('public ')}    }
}
`;
}

module.exports = {
    apexRunner,
    apexText,
    testClassSource,
    CASES_FILE,
    CLASS_FILE
};

if (require.main === module) {
    const file = JSON.parse(fs.readFileSync(CASES_FILE, 'utf8'));
    const source = testClassSource(file);
    if (process.argv.includes('--check')) {
        const current = fs.existsSync(CLASS_FILE)
            ? fs.readFileSync(CLASS_FILE, 'utf8').replace(/\r\n/g, '\n')
            : '';
        if (current !== source) {
            console.error(
                'FinalFormulaCasesTest.cls is out of date: run node scripts/qa/generate-formula-cases-test.cjs'
            );
            process.exit(1);
        }
        return;
    }
    fs.writeFileSync(CLASS_FILE, source);
    fs.writeFileSync(
        CLASS_FILE + '-meta.xml',
        '<?xml version="1.0" encoding="UTF-8" ?>\n<ApexClass xmlns="http://soap.sforce.com/2006/04/metadata">\n    <apiVersion>66.0</apiVersion>\n    <status>Active</status>\n</ApexClass>\n'
    );
    console.log(
        'Wrote ' +
            path.relative(root, CLASS_FILE) +
            ' (' +
            file.cases.length +
            ' cases)'
    );
}
