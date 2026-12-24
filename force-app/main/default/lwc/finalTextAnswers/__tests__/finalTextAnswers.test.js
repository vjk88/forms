import {
    answerQuestions,
    textsReading,
    toDisplay,
    toStored
} from 'c/finalTextAnswers';

const el = (id, label, type = 'field', config = {}) => ({
    id,
    label,
    type,
    config
});
const specOf = (elements, more = []) => ({
    pages: [{ sections: [{ id: 's1', elements }, ...more] }]
});
const QUESTIONS = [
    { id: 'el_a', name: 'First name' },
    { id: 'el_b', name: 'First name (2)' },
    { id: 'el_c', name: 'Food & drink' }
];
const RICH = { rich: true };

describe('answerQuestions', () => {
    it('lists questions in form order, not blocks or repeating sections', () => {
        const spec = specOf(
            [
                el('el_a', 'First name'),
                el('el_t', 'Intro', 'richText'),
                el('el_f', 'Total', 'formula')
            ],
            [{ id: 's2', repeat: {}, elements: [el('el_r', 'Child')] }]
        );
        expect(answerQuestions(spec)).toEqual([
            { id: 'el_a', name: 'First name' },
            { id: 'el_f', name: 'Total' }
        ]);
    });

    it('tells questions with one label apart', () => {
        const names = answerQuestions(
            specOf([
                el('a', 'Name'),
                el('b', 'name'),
                el('c', 'Name (2)'),
                el('d', 'Name'),
                el('e', '')
            ])
        ).map((q) => q.name);
        expect(names).toEqual([
            'Name',
            'name (3)',
            'Name (2)',
            'Name (4)',
            'Question'
        ]);
    });

    it('keeps braces and bars out of names', () => {
        expect(answerQuestions(specOf([el('a', 'A {b}|c')]))[0].name).toBe(
            'A b c'
        );
    });
});

describe('stored and shown', () => {
    it.each([
        ['<p>Hi {!el_a|there}!</p>', '<p>Hi {First name|there}!</p>'],
        ['<p>{!el_b}</p>', '<p>{First name (2)}</p>'],
        ['<p>{!el_c|A &amp; B}</p>', '<p>{Food &amp; drink|A &amp; B}</p>'],
        ['<p>{!el_a|}</p>', '<p>{First name|}</p>'],
        ['<p>{!el_gone|x} {other}</p>', '<p>{!el_gone|x} {other}</p>'],
        ['<p>No braces</p>', '<p>No braces</p>']
    ])('goes both ways: %s', (stored, shown) => {
        expect(toDisplay(stored, QUESTIONS, RICH)).toBe(shown);
        expect(toStored(shown, QUESTIONS, RICH)).toBe(stored);
    });

    it('follows a renamed question', () => {
        expect(
            toDisplay('{!el_a}', [{ id: 'el_a', name: 'Given name' }], RICH)
        ).toBe('{Given name}');
    });

    it('matches names however they are typed', () => {
        expect(toStored('{first&nbsp; NAME }', QUESTIONS, RICH)).toBe(
            '{!el_a}'
        );
    });

    it.each([
        ['{First <strong>name</strong>}', '{!el_a}<strong></strong>'],
        ['{<strong>First name</strong>}', '<strong>{!el_a}</strong>'],
        ['<b>{First</b> name|<i>you</i>}!', '<b>{!el_a|you}</b><i></i>!']
    ])('reads across formatting: %s', (shown, stored) => {
        expect(toStored(shown, QUESTIONS, RICH)).toBe(stored);
    });

    it('does not join two lines, or touch a link’s address', () => {
        const lines = '<p>{First</p><p>name}</p>';
        expect(toStored(lines, QUESTIONS, RICH)).toBe(lines);
        const link = '<a href="/{First name}">x</a>';
        expect(toStored(link, QUESTIONS, RICH)).toBe(link);
    });

    it('works on plain text', () => {
        expect(toStored('A & {Food & drink|<none>}', QUESTIONS)).toBe(
            'A & {!el_c|<none>}'
        );
        expect(toDisplay('A & {!el_c|<none>}', QUESTIONS)).toBe(
            'A & {Food & drink|<none>}'
        );
    });

    it('passes an empty text through', () => {
        expect(toDisplay(undefined, QUESTIONS, RICH)).toBeUndefined();
        expect(toStored('', QUESTIONS, RICH)).toBe('');
    });
});

it('textsReading names the texts that use a question', () => {
    const spec = specOf([
        el('t1', 'Summary', 'richText', { html: '{!el_a}' }),
        el('t2', '', 'callout', { html: '{!el_a|x}' }),
        el('t3', 'Other', 'richText', { html: '{!el_b}' }),
        el('t4', 'Agree', 'consent', { html: '{!el_a}' })
    ]);
    expect(textsReading(spec, ['el_a'])).toEqual(['“Summary”', '“Callout”']);
    expect(textsReading(spec, ['el_z'])).toEqual([]);
    spec.settings = {
        completion: {
            title: 'Hi {!el_z}',
            outcomes: [
                { id: 'o1', name: 'Unhappy', message: '<p>{!el_z|x}</p>' },
                { id: 'o2', mode: 'toast', title: '{!el_z}' }
            ]
        }
    };
    expect(textsReading(spec, ['el_z'])).toEqual([
        'the thank-you title',
        'the thank-you message of the outcome “Unhappy”'
    ]);
});
