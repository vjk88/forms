import {
    answerWords,
    fillHtml,
    fillText,
    readsOf,
    recordWords
} from 'c/finalAnswerWords';

const CTX = {
    locale: 'en-US',
    currency: 'USD',
    timeZone: 'America/New_York',
    recordName: (id) => ({ '003A': 'Sarah Lee' })[id]
};
const field = (inputType, config = {}) => ({
    id: 'el_x',
    type: 'field',
    config: { inputType, ...config }
});
const OPTIONS = [
    { value: 'vip', label: 'VIP pass' },
    { value: 'std', label: 'Standard' }
];

describe('fillHtml', () => {
    const words = (map) => (id) => map[id] || '';

    it('puts the answer in, or the backup words, or nothing', () => {
        const html = '<p>Hi <b>{!el_a|there}</b>, {!el_b|friend}{!el_c}!</p>';
        expect(fillHtml(html, words({ el_a: 'Sarah' }))).toBe(
            '<p>Hi <b>Sarah</b>, friend!</p>'
        );
    });

    it('never lets an answer become HTML', () => {
        expect(
            fillHtml('<p>{!el_a}</p>', words({ el_a: '<img src=x onerror=1>' }))
        ).toBe('<p>&lt;img src=x onerror=1&gt;</p>');
    });

    it('never reads an answer again for placeholders', () => {
        expect(
            fillHtml('{!el_a}', words({ el_a: '{!el_b}', el_b: 'secret' }))
        ).toBe('{!el_b}');
    });

    it('links the author’s addresses but never a typed one', () => {
        const out = fillHtml(
            '<p>See www.acme.com. {!el_a}</p>',
            words({ el_a: 'https://evil.test' })
        );
        expect(out).toBe(
            '<p>See <a href="http://www.acme.com" target="_blank">www.acme.com</a>. https://evil.test</p>'
        );
    });

    it('leaves an address the author already linked alone', () => {
        const html = '<a href="https://acme.com">https://acme.com</a> {!el_a}';
        expect(fillHtml(html, words({ el_a: 'x' }))).toBe(
            '<a href="https://acme.com">https://acme.com</a> x'
        );
    });

    it('does not fill a link’s address', () => {
        const html = '<a href="https://acme.com/{!el_a}">here</a>';
        expect(fillHtml(html, words({ el_a: 'x' }))).toBe(html);
    });

    it('keeps the lines of a long answer', () => {
        expect(fillHtml('{!el_a}', words({ el_a: 'one\ntwo' }))).toBe(
            'one<br>two'
        );
    });
});

it('fillText leaves escaping to the page', () => {
    expect(fillText('Thanks, {!el_a|you}!', () => 'A & B')).toBe(
        'Thanks, A & B!'
    );
    expect(fillText('Thanks, {!el_a|you}!', () => '')).toBe('Thanks, you!');
});

it('readsOf lists each question once and ignores plain braces', () => {
    expect(readsOf('{!el_a} {First name} {!el_b|x} {!el_a|y}')).toEqual([
        'el_a',
        'el_b'
    ]);
    expect(readsOf(undefined)).toEqual([]);
});

describe('answerWords', () => {
    it.each([
        ['text', field('text'), ' Sarah ', 'Sarah'],
        ['number', field('number'), '1250.5', '1,250.5'],
        ['currency', field('currency'), 250, '$250.00'],
        ['percent', field('percent'), 12.5, '12.5%'],
        ['date', field('date'), '2026-12-24', 'Dec 24, 2026'],
        ['checkbox on', field('checkbox'), true, 'Yes'],
        ['checkbox off', field('checkbox'), false, 'No'],
        [
            'picklist',
            field('picklist', { options: OPTIONS }),
            'vip',
            'VIP pass'
        ],
        [
            'multi-select',
            field('multipicklist', { options: OPTIONS }),
            'vip;std',
            'VIP pass, Standard'
        ],
        [
            'Salesforce’s own list',
            field('picklist', { schemaOptions: OPTIONS }),
            'std',
            'Standard'
        ],
        ['lookup', field('reference'), '003A', 'Sarah Lee'],
        ['lookup with no name', field('reference'), '003B', ''],
        [
            'address',
            field('address'),
            {
                street: '1 Main St\nApt 2',
                city: 'Springfield',
                province: 'IL',
                postalCode: '62701',
                country: 'USA'
            },
            '1 Main St, Apt 2, Springfield, IL 62701, USA'
        ],
        [
            'slider',
            field('number', { valuePrefix: '$', valueSuffix: ' / night' }),
            225,
            '$225 / night'
        ],
        [
            'yes/no',
            { type: 'yesNo', config: { yesLabel: 'Sure' } },
            true,
            'Sure'
        ],
        ['consent', { type: 'consent', config: {} }, true, 'Yes'],
        ['nps', { type: 'nps', config: {} }, 0, '0'],
        ['rating', { type: 'rating', config: {} }, 4, '4'],
        ['likert', { type: 'likert', config: {} }, 4, 'Agree'],
        ['emoji', { type: 'emojiScale', config: {} }, 5, 'Very happy'],
        [
            'ranking',
            { type: 'ranking', config: { options: OPTIONS } },
            ['std', 'vip'],
            'Standard > VIP pass'
        ],
        [
            'pictures',
            { type: 'imageChoice', config: { options: OPTIONS } },
            ['vip'],
            'VIP pass'
        ],
        [
            'matrix',
            {
                type: 'matrix',
                config: {
                    rows: [
                        { value: 'r1', label: 'Food' },
                        { value: 'r2', label: 'Music' }
                    ],
                    points: [{ value: 1, label: 'Bad' }]
                }
            },
            { r1: 1 },
            'Food: Bad'
        ],
        ['file', { type: 'file', config: {} }, [{ name: 'cv.pdf' }], 'cv.pdf']
    ])('words a %s', (name, el, value, expected) => {
        expect(answerWords(el, value, CTX)).toBe(expected);
    });

    it('follows the reader’s language', () => {
        const fr = { ...CTX, locale: 'fr-FR', currency: 'EUR' };
        expect(answerWords(field('date'), '2026-12-24', fr)).toBe(
            '24 déc. 2026'
        );
        expect(answerWords(field('currency'), 1250, fr)).toMatch(
            /^1\s250,00\s€$/
        );
    });

    it('shows a date and time in the form’s time zone', () => {
        const at = answerWords(
            field('datetime'),
            '2026-12-24T15:30:00.000Z',
            CTX
        );
        expect(at).toMatch(/^Dec 24, 2026, 10:30\sAM$/);
    });

    it('gives nothing for no answer', () => {
        for (const blank of [undefined, null, '', []]) {
            expect(answerWords(field('text'), blank, CTX)).toBe('');
        }
        expect(answerWords(undefined, 'x', CTX)).toBe('');
    });

    it('survives an answer that doesn’t fit its question', () => {
        expect(answerWords(field('date'), 'soon', CTX)).toBe('soon');
    });
});

it('recordWords reads a record’s field in the reader’s language', () => {
    const ctx = { ...CTX, yes: 'Oui', no: 'Non' };
    const words = (type, value, currency) =>
        recordWords({ type, value, currency }, ctx);
    expect(words('text', 'Sarah')).toBe('Sarah');
    expect(words('checkbox', true)).toBe('Oui');
    expect(words('checkbox', false)).toBe('Non');
    expect(words('currency', 1250.5, 'EUR')).toBe('€1,250.50');
    expect(words('currency', 1250.5)).toBe('$1,250.50');
    expect(words('percent', 12.5)).toBe('12.5%');
    expect(words('date', '2026-12-24')).toBe('Dec 24, 2026');
    expect(words('datetime', '2026-12-24T15:30:00.000+0000')).toMatch(/10:30/);
    expect(words('time', '15:30:00.000Z')).toMatch(/^3:30/);
    expect(recordWords(undefined, ctx)).toBe('');
});
