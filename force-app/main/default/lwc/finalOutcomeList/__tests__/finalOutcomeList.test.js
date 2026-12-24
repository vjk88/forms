import { createElement } from 'lwc';
import FinalOutcomeList from 'c/finalOutcomeList';

jest.mock('c/finalConditionsModal', () => ({
    __esModule: true,
    default: { open: jest.fn() }
}));

const flush = () => new Promise((r) => setTimeout(r, 0));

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
    el.addEventListener('outcomeschange', (e) => el.changes.push(e.detail));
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

it('lists outcomes in order with their conditions, then Everyone else', () => {
    const el = mount();
    expect(texts(el, '.ol-name')).toEqual([
        'Unhappy',
        'Outcome 2',
        'Everyone else'
    ]);
    expect(texts(el, '.ol-detail')).toEqual([
        'How likely? is less than “7”',
        'No conditions yet',
        'Opens https://example.com',
        'Used when nothing above matches'
    ]);
    expect(texts(el, '.ol-problem')).toHaveLength(1);
    // Everyone else can't be moved or removed
    expect(all(el, '.ol-moves')).toHaveLength(2);
    expect(all(el, '[aria-current="true"]')).toHaveLength(1);
});

it('a form with none shows only the way to add one', () => {
    const el = mount({ completion: { mode: 'screen' }, activeId: 'else' });
    expect(all(el, '.ol-row')).toHaveLength(0);
    expect(all(el, '.ol-input')).toHaveLength(0);
    el.shadowRoot.querySelector('.ol-add').click();
    const { outcomes, activeId } = el.changes[0];
    expect(outcomes).toHaveLength(1);
    expect(outcomes[0].id).toMatch(/^out_[0-9a-z]{8}$/);
    expect(activeId).toBe(outcomes[0].id);
});

it('moves and removes without touching the rest', () => {
    const el = mount();
    const button = (id, s) =>
        all(el, `lightning-button-icon${s}`).find((b) => b.dataset.id === id);
    expect(button('a', '[data-move="up"]').disabled).toBe(true);
    expect(button('b', '[data-move="down"]').disabled).toBe(true);
    button('a', '[data-move="down"]').click();
    expect(el.changes[0].outcomes.map((o) => o.id)).toEqual(['b', 'a']);
    expect(el.changes[0].activeId).toBe('a');
    button('b', '[data-remove]').click();
    expect(el.changes[1]).toEqual({
        outcomes: [COMPLETION.outcomes[0]],
        activeId: 'a'
    });
    button('a', '[data-remove]').click();
    expect(el.changes[2].activeId).toBe('else');
});

it('names the picked outcome and stores its conditions without Show/Hide', async () => {
    const el = mount();
    const input = el.shadowRoot.querySelector('.ol-input');
    input.value = '  Detractors ';
    input.dispatchEvent(new CustomEvent('commit'));
    expect(el.changes[0].outcomes[0].name).toBe('Detractors');

    const summary = el.shadowRoot.querySelector('c-final-conditions-summary');
    expect(summary.answersOnly).toBe(true);
    summary.dispatchEvent(
        new CustomEvent('conditionschange', {
            detail: { value: { action: 'show', ...when('5') } }
        })
    );
    expect(el.changes[1].outcomes[0].when).toEqual(when('5'));
    await flush();
});
