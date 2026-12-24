import { createElement } from 'lwc';
import FinalOutcomeList from 'c/finalOutcomeList';

const when = (value) => ({
    logic: 'all',
    customLogic: null,
    rules: [{ source: 'q1', operator: 'lessThan', value }]
});
const COMPLETION = {
    mode: 'screen',
    title: 'Thanks',
    outcomes: [
        { id: 'a', name: 'Unhappy', when: when('7'), mode: 'screen' },
        {
            id: 'b',
            name: '',
            when: null,
            mode: 'toast',
            redirectTo: 'url',
            redirectUrl: 'https://example.com'
        }
    ]
};

function mount(props = {}) {
    const el = createElement('c-final-outcome-list', { is: FinalOutcomeList });
    Object.assign(
        el,
        {
            completion: COMPLETION,
            activeId: 'a',
            sources: [{ id: 'q1', label: 'How likely?' }],
            sourceIndex: new Map([['q1', { type: 'nps', inputType: 'number' }]])
        },
        props
    );
    el.changes = [];
    el.addEventListener('outcomeadd', (e) => el.changes.push(e.detail));
    document.body.appendChild(el);
    return el;
}

const all = (el, s) => [...el.shadowRoot.querySelectorAll(s)];
const texts = (el, s) => all(el, s).map((n) => n.textContent.trim());

afterEach(() => {
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
});

it('names the answers a title shows (#80)', () => {
    const el = mount({
        completion: { title: 'Thanks, {!q9|you}' },
        answerQuestions: [{ id: 'q9', name: 'First name' }]
    });
    expect(el.shadowRoot.textContent).toContain(
        'Shows “Thanks, {First name|you}”'
    );
});

it('lists outcomes in order with their conditions, then Everyone else', () => {
    const el = mount();
    expect(texts(el, '.ol-name')).toEqual([
        'Unhappy',
        'Outcome 2',
        'Everyone else'
    ]);
    expect(texts(el, '.ol-detail')).toEqual([
        'How likely? is less than “7”',
        'Shows a thank-you page',
        'Opens https://example.com',
        'Used when nothing above matches',
        'Shows “Thanks”'
    ]);
    expect(texts(el, '.ol-problem')).toHaveLength(1);
    expect(texts(el, '.ol-num')).toEqual(['1', '2', '–']);
    expect(all(el, '[aria-current="true"]')).toHaveLength(1);
});

it('a form with none shows what everyone gets, and the way to add one', () => {
    const el = mount({ completion: { mode: 'screen' }, activeId: 'else' });
    expect(texts(el, '.ol-name')).toEqual(['Everyone']);
    el.shadowRoot.querySelector('.ol-add').click();
    const { outcomes, activeId } = el.changes[0];
    expect(outcomes).toHaveLength(1);
    expect(outcomes[0].id).toMatch(/^out_[0-9a-z]{8}$/);
    // starts with one condition to fill in
    expect(outcomes[0].when.rules).toEqual([
        { source: '', operator: 'equals', value: '' }
    ]);
    expect(activeId).toBe(outcomes[0].id);
});

it('a condition with no question yet asks to be finished, nothing else', () => {
    const blank = { source: '', operator: 'equals', value: '' };
    const el = mount({
        completion: {
            outcomes: [
                { id: 'a', when: { logic: 'all', rules: [blank] } },
                {
                    id: 'b',
                    when: { logic: 'all', rules: [...when('7').rules, blank] }
                }
            ]
        }
    });
    // the first was only just added: said quietly, not as an error
    expect(texts(el, '.ol-detail')).toEqual([
        'Shows a thank-you page',
        'Finish the condition.',
        'How likely? is less than “7”',
        'Shows a thank-you page',
        'Used when nothing above matches',
        'Shows a thank-you page'
    ]);
    expect(texts(el, '.ol-problem')).toEqual([
        'Finish condition 2, or remove it.'
    ]);
});

it.each([
    [{ mode: 'toast' }, 'Opens the new / updated record'],
    [
        { mode: 'screen', title: 'Hi', autoRedirect: true },
        'Opens the new / updated record'
    ],
    [{ mode: 'screen', title: 'Hi' }, 'Shows “Hi”'],
    [{ mode: 'screen' }, 'Shows a thank-you page']
])('says where %o leads', (completion, words) => {
    const el = mount({ completion, activeId: 'else' });
    expect(texts(el, '.ol-detail')).toEqual([words]);
});

it('picks a row', () => {
    const el = mount();
    const picks = [];
    el.addEventListener('outcomeselect', (e) => picks.push(e.detail.id));
    all(el, '.ol-pick').forEach((b) => b.click());
    expect(picks).toEqual(['a', 'b', 'else']);
});
