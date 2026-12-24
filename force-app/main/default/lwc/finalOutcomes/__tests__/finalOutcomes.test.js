import {
    outcomeName,
    outcomeProblem,
    outcomesReading,
    pickOutcome,
    redirectAddress,
    webAddress
} from 'c/finalOutcomes';

const rule = (source, operator, value) => ({ source, operator, value });
const outcome = (id, rules, extra = {}) => ({
    id,
    name: id,
    when: { logic: 'all', customLogic: null, rules },
    ...extra
});

/** The slice of the viewer's rule context the engine reads. */
function ctx(answers, types = { score: 'nps', city: 'text' }) {
    return {
        getValue: (id) => answers[id],
        getType: (id) => types[id]
    };
}

const LOW = outcome('low', [rule('score', 'lessThan', '7')]);
const HIGH = outcome('high', [rule('score', 'greaterThan', '8')]);
const picked = (outcomes, answers, types) =>
    pickOutcome({ outcomes }, ctx(answers, types))?.id || null;

describe('pickOutcome', () => {
    it('uses the first outcome that matches, or none', () => {
        expect(picked([LOW, HIGH], { score: 3 })).toBe('low');
        expect(picked([LOW, HIGH], { score: 0 })).toBe('low');
        expect(picked([LOW, HIGH], { score: 10 })).toBe('high');
        expect(picked([LOW, HIGH], { score: 7 })).toBeNull();
        const both = outcome('both', [rule('score', 'isNotBlank')]);
        expect(picked([both, LOW], { score: 3 })).toBe('both');
        expect(picked([LOW, both], { score: 3 })).toBe('low');
    });

    it('an unanswered (or hidden) score matches neither end', () => {
        expect(picked([LOW, HIGH], {})).toBeNull();
    });

    it('never matches without conditions, or on a question that is gone', () => {
        expect(picked([outcome('empty', [])], { score: 3 })).toBeNull();
        expect(picked([{ id: 'none' }], { score: 3 })).toBeNull();
        // "is blank" and "does not equal" are true of nothing at all
        expect(
            picked([outcome('gone', [rule('removed', 'isBlank')])], {})
        ).toBeNull();
        expect(
            picked([outcome('gone', [rule('removed', 'notEquals', 'x')])], {})
        ).toBeNull();
    });

    it('reads a form with no outcomes, or a malformed list, as none', () => {
        expect(pickOutcome(undefined, ctx({}))).toBeNull();
        expect(pickOutcome({ mode: 'screen' }, ctx({}))).toBeNull();
        expect(pickOutcome({ outcomes: 'x' }, ctx({}))).toBeNull();
        expect(pickOutcome({ outcomes: [null, {}] }, ctx({}))).toBeNull();
    });
});

describe('outcomeProblem', () => {
    const offered = new Set(['score']);
    const good = [rule('score', 'lessThan', '7')];
    const problem = (extra, rules = good) =>
        outcomeProblem(outcome('a', rules, extra), offered);

    it('is quiet for a finished outcome', () => {
        expect(problem({})).toBe('');
        expect(problem({ mode: 'screen', title: 'Sorry' })).toBe('');
    });

    it('asks for a condition, and for one that reads a question still there', () => {
        expect(problem({}, [])).toContain('Add a condition');
        expect(problem({}, [rule('gone', 'isBlank')])).toContain('removed');
    });

    it.each([
        [rule('', 'equals', 'x')],
        [rule('score', '', '7')],
        [rule('score', 'equals', '')],
        [rule('score', 'equals', ' ')],
        [rule('score', 'equals', null)]
    ])('a half-done condition is not finished: %o', (r) => {
        expect(problem({}, [good[0], r])).toBe(
            'Finish condition 2, or remove it.'
        );
    });

    it('custom logic has to make sense', () => {
        const custom = (customLogic) =>
            problem({ when: { logic: 'custom', customLogic, rules: good } });
        expect(custom(null)).toContain('custom logic');
        expect(custom('1 AND 2')).toContain('custom logic');
        expect(custom('NOT 1')).toBe('');
    });

    it.each([
        ['https://example.com/review?x=1', true],
        ['HTTP://example.com', true],
        ['/thanks', true],
        ['example.com', false],
        ['//example.com', false],
        ['https://', false],
        // eslint-disable-next-line no-script-url
        ['javascript:alert(1)', false],
        ['', false],
        [undefined, false]
    ])('redirect address %s is usable: %s', (redirectUrl, ok) => {
        const text = problem({ mode: 'toast', redirectTo: 'url', redirectUrl });
        expect(text === '').toBe(ok);
    });

    it('checks only the address the respondent would use', () => {
        const bad = { redirectTo: 'url', redirectUrl: '' };
        expect(problem({ ...bad, mode: 'toast' })).toContain('redirect');
        // only Toast & go leaves by itself, whatever an older form still says
        expect(problem({ ...bad, autoRedirect: true })).toBe('');
        const button = { buttonGoesTo: 'url', buttonUrl: '' };
        expect(problem(button)).toContain('button');
        expect(problem({ ...button, actionButton: false })).toBe('');
    });
});

it('names outcomes, and finds the ones that read a removed question', () => {
    expect(outcomeName({ name: '  Unhappy ' }, 0)).toBe('Unhappy');
    expect(outcomeName({ name: '' }, 1)).toBe('Outcome 2');
    const completion = { outcomes: [LOW, outcome('x', [rule('city')])] };
    expect(outcomesReading(completion, ['score'])).toEqual(['low']);
    expect(outcomesReading(undefined, ['score'])).toEqual([]);
});

it('gives the address a setup redirects to, and never a script', () => {
    expect(
        redirectAddress({
            mode: 'toast',
            redirectTo: 'url',
            redirectUrl: ' https://a.test '
        })
    ).toBe('https://a.test');
    expect(redirectAddress({ redirectTo: 'url', redirectUrl: 'x' })).toBe('');
    expect(redirectAddress(undefined)).toBe('');
    expect(
        redirectAddress({
            autoRedirect: true,
            redirectTo: 'url',
            redirectUrl: 'https://a.test'
        })
    ).toBe('');
    // eslint-disable-next-line no-script-url
    expect(webAddress('javascript:alert(1)')).toBeNull();
    expect(webAddress(' https://a.test/x ')).toBe('https://a.test/x');
});
