import { createElement } from 'lwc';
import FinalOutcomeEditor from 'c/finalOutcomeEditor';

const flush = () => new Promise((r) => setTimeout(r, 0));

const when = (value) => ({
    logic: 'all',
    customLogic: null,
    rules: [{ source: 'q1', operator: 'lessThan', value }]
});
const A = { id: 'a', name: 'Unhappy', when: when('7') };
const B = { id: 'b', name: '', when: when('9') };
const C = { id: 'c', name: 'Happy', when: when('11') };
const tile = (value, on) => ({
    value,
    label: value,
    hint: value,
    cls: on ? 'as-tile on' : 'as-tile'
});
const SCREEN = [
    {
        key: 'asMode',
        label: 'After submit',
        tiles: [tile('screen', true), tile('toast')]
    },
    { key: 'asTitle', label: 'Confirmation title', value: 'Sorry' },
    { key: 'asMessage', label: 'Thank-you message', value: '<p>Hi</p>' },
    { key: 'asActionButton', label: 'Action button', checked: true },
    { key: 'asButtonLabel', label: 'Button label', value: '' },
    { key: 'asAutoRedirect', label: 'Auto-redirect', checked: true },
    { key: 'asRedirectDelay', label: 'Delay', isNumber: true, value: 5 }
];

function mount(props = {}) {
    const el = createElement('c-final-outcome-editor', {
        is: FinalOutcomeEditor
    });
    Object.assign(
        el,
        {
            completion: { outcomes: [A, B, C] },
            activeId: 'a',
            sources: [{ id: 'q1', label: 'How likely?' }],
            sourceIndex: new Map([
                ['q1', { type: 'nps', inputType: 'number' }]
            ]),
            controls: SCREEN
        },
        props
    );
    el.changes = [];
    el.sent = [];
    el.addEventListener('outcomeschange', (e) => el.changes.push(e.detail));
    el.addEventListener('controlchange', (e) =>
        el.sent.push([e.detail.key, e.detail.value])
    );
    document.body.appendChild(el);
    return el;
}

const one = (el, s) => el.shadowRoot.querySelector(s);
const key = (el, k) => one(el, `[data-key="${k}"]`);
const ids = (change) => change.outcomes.map((o) => o.id);

afterEach(() => {
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
});

it('edits the name and conditions in place, without Show/Hide', () => {
    const el = mount();
    key(el, 'name').dispatchEvent(
        new CustomEvent('change', { detail: { value: 'Detractors' } })
    );
    expect(el.changes[0].outcomes[0].name).toBe('Detractors');
    expect(el.changes[0].outcomes.slice(1)).toEqual([B, C]);

    const rules = one(el, 'c-final-rule-editor');
    expect(rules.answersOnly).toBe(true);
    expect(rules.compact).toBe(true);
    rules.dispatchEvent(
        new CustomEvent('rulechange', {
            detail: { value: { action: 'show', ...when('5') } }
        })
    );
    expect(el.changes[1].outcomes[0].when).toEqual(when('5'));
    rules.dispatchEvent(
        new CustomEvent('rulechange', { detail: { value: null } })
    );
    expect(el.changes[2].outcomes[0].when).toBeNull();
});

it('moves the picked outcome, and never strands the cursor', async () => {
    const el = mount({ activeId: 'b' });
    one(el, '[data-move="up"]').click();
    expect(ids(el.changes[0])).toEqual(['b', 'a', 'c']);
    expect(el.changes[0].activeId).toBe('b');
    const down = one(el, '[data-move="down"]');
    const focus = jest.spyOn(down, 'focus');
    el.completion = { outcomes: el.changes[0].outcomes };
    await flush();
    expect(one(el, '[data-move="up"]').disabled).toBe(true);
    expect(focus).toHaveBeenCalled();
    expect(one(el, '[role="status"]').textContent).toBe(
        'Outcome 1 is now 1 of 3.'
    );
});

it('removing one goes to its neighbour, the last one to Everyone else', async () => {
    const el = mount({ activeId: 'c' });
    one(el, '[data-remove]').click();
    expect(ids(el.changes[0])).toEqual(['a', 'b']);
    expect(el.changes[0].activeId).toBe('b');
    el.completion = { outcomes: [A] };
    el.activeId = 'a';
    await flush();
    one(el, '[data-remove]').click();
    expect(el.changes[1]).toEqual({ outcomes: [], activeId: 'else' });
    el.completion = {};
    el.activeId = 'else';
    await flush();
    // on the title, not on a button that would remove something else
    expect(el.shadowRoot.activeElement).toBe(one(el, '.oe-title'));
    expect(one(el, '.oe-title').textContent).toBe('Everyone');
});

it('Everyone else has no name, conditions or order', () => {
    const el = mount({ activeId: 'else' });
    expect(one(el, '.oe-title').textContent).toBe('Everyone else');
    expect(key(el, 'name')).toBeNull();
    expect(one(el, 'c-final-rule-editor')).toBeNull();
    expect(one(el, '[data-move]')).toBeNull();
    expect(key(el, 'asTitle').value).toBe('Sorry');
});

it('sends each setting as the design panel stores it', () => {
    const el = mount();
    one(el, '[data-value="toast"]').click();
    key(el, 'asTitle').dispatchEvent(
        new CustomEvent('change', { detail: { value: 'So sorry' } })
    );
    const box = key(el, 'asMessage');
    box.value = '';
    box.dispatchEvent(new CustomEvent('change'));
    const button = key(el, 'asActionButton');
    button.checked = false;
    button.dispatchEvent(new CustomEvent('change'));
    const delay = key(el, 'asRedirectDelay');
    delay.value = '3';
    delay.dispatchEvent(new CustomEvent('commit'));
    delay.value = '';
    delay.dispatchEvent(new CustomEvent('commit'));
    expect(el.sent).toEqual([
        ['asMode', 'toast'],
        ['asTitle', 'So sorry'],
        ['asMessage', undefined],
        ['asActionButton', false],
        ['asRedirectDelay', 3],
        ['asRedirectDelay', undefined]
    ]);
});

it('Toast & go shows only where it goes', () => {
    const el = mount({
        controls: [
            SCREEN[0],
            {
                key: 'asToastUrl',
                label: 'URL',
                value: '',
                placeholder: 'https://…'
            }
        ]
    });
    expect(key(el, 'asToastUrl')).not.toBeNull();
    expect(key(el, 'asTitle')).toBeNull();
    expect(one(el, '.oe-card')).toBeNull();
});

it('a setting this outcome lacks does not grab the cursor in the next one', async () => {
    const el = mount({ controls: [SCREEN[0]] });
    el.focusControl('asTitle');
    el.activeId = 'b';
    el.controls = SCREEN;
    const focus = jest.spyOn(HTMLElement.prototype, 'focus');
    await flush();
    expect(focus).not.toHaveBeenCalled();
    el.focusControl('asTitle');
    expect(focus.mock.contexts).toEqual([key(el, 'asTitle')]);
    focus.mockRestore();
});

it('a picked outcome marks its unfinished conditions in place', async () => {
    const blank = { source: '', operator: 'equals', value: '' };
    const el = mount({
        completion: {
            outcomes: [{ id: 'a', when: { logic: 'all', rules: [blank] } }]
        }
    });
    const rules = one(el, 'c-final-rule-editor');
    const marked = () =>
        [...rules.shadowRoot.querySelectorAll('[data-problem]')]
            .map((n) => n.dataset.problem)
            .filter(Boolean);
    expect(marked()).toEqual([]);
    el.showPicked();
    await flush();
    expect(marked()).toContain('Choose a question.');
});

it('each outcome gets its own message box and conditions editor', async () => {
    const el = mount();
    const box = key(el, 'asMessage');
    const rules = one(el, 'c-final-rule-editor');
    el.activeId = 'b';
    await flush();
    expect(key(el, 'asMessage')).not.toBe(box);
    expect(one(el, 'c-final-rule-editor')).not.toBe(rules);
});
