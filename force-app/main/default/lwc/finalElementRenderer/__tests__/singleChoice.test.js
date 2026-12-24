import { createElement } from 'lwc';
import FinalElementRenderer from 'c/finalElementRenderer';

/** Yes/No and one-answer chips, cards and pictures are radio buttons: one Tab
 *  stop, arrows move and pick, and all four share the same key handling.
 *  Several-answer questions stay on/off buttons. */

const OPTIONS = [
    { value: 'north', label: 'North' },
    { value: 'south', label: 'South' },
    { value: 'online', label: 'Online' }
];
const chips = (style, extra = {}, renderAs = 'Radio') => ({
    id: 'e1',
    type: 'field',
    label: 'Campus',
    required: true,
    render: { inputType: 'picklist' },
    config: { renderAs, optionStyle: style, options: OPTIONS, ...extra }
});
const pictures = (extra = {}) => ({
    id: 'e1',
    type: 'imageChoice',
    label: 'Campus',
    required: true,
    config: { options: OPTIONS, ...extra }
});
const yesNo = (extra = {}) => ({
    id: 'e1',
    type: 'yesNo',
    label: 'Campus',
    config: {},
    ...extra
});

const mount = (element) => {
    const el = createElement('c-final-element-renderer', {
        is: FinalElementRenderer
    });
    el.element = element;
    const sent = [];
    // the viewer hands every answer straight back
    el.addEventListener('valuechange', ({ detail }) => {
        sent.push(detail.value);
        el.element = { ...el.element, value: detail.value };
    });
    document.body.appendChild(el);
    const root = el.shadowRoot;
    const group = () => root.querySelector('[role="radiogroup"]');
    const radios = () => [...root.querySelectorAll('[role="radio"]')];
    return {
        el,
        root,
        sent,
        group,
        radios,
        checked: () =>
            radios()
                .filter((r) => r.getAttribute('aria-checked') === 'true')
                .map((r) => r.dataset.value),
        stops: () =>
            radios()
                .filter((r) => r.tabIndex === 0)
                .map((r) => r.dataset.value),
        focused: () => root.activeElement?.dataset.value,
        box: () => root.querySelector('.choice-other'),
        press: async (key, more = {}) => {
            const event = new KeyboardEvent('keydown', {
                key,
                bubbles: true,
                cancelable: true,
                composed: true,
                ...more
            });
            root.activeElement.dispatchEvent(event);
            await Promise.resolve();
            await Promise.resolve();
            return event.defaultPrevented;
        }
    };
};
const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
};

afterEach(() => document.body.replaceChildren());

describe.each([
    ['chips', chips('chips')],
    ['cards', chips('cards')],
    ['pictures', pictures()]
])('one-answer %s', (name, question) => {
    it('is a named, required radio group with no pressed state', () => {
        const q = mount(question);
        expect(q.group().getAttribute('aria-label')).toBe('Campus');
        expect(q.group().getAttribute('aria-required')).toBe('true');
        expect(q.radios().map((r) => r.dataset.value)).toEqual([
            'north',
            'south',
            'online'
        ]);
        expect(q.root.querySelector('[aria-pressed]') === null).toBe(true);
        expect(q.checked()).toEqual([]);
        expect(q.stops()).toEqual(['north']);
    });

    it('arrows move, pick and wrap both ways', async () => {
        const q = mount(question);
        q.radios()[0].focus();
        for (const [key, value] of [
            ['ArrowRight', 'south'],
            ['ArrowDown', 'online'],
            ['ArrowRight', 'north'],
            ['ArrowLeft', 'online'],
            ['ArrowUp', 'south']
        ]) {
            // eslint-disable-next-line no-await-in-loop
            expect(await q.press(key)).toBe(true);
            expect(q.focused()).toBe(value);
            expect(q.checked()).toEqual([value]);
            expect(q.stops()).toEqual([value]);
        }
        expect(q.sent).toEqual(['south', 'online', 'north', 'online', 'south']);
    });

    it('picking the picked answer again changes and sends nothing', async () => {
        const q = mount({ ...question, value: 'south' });
        expect(q.stops()).toEqual(['south']);
        q.radios()[1].click();
        await flush();
        expect(q.checked()).toEqual(['south']);
        expect(q.sent).toEqual([]);
    });
});

describe('Yes/No', () => {
    it('sends true and false, and wraps', async () => {
        const q = mount(yesNo());
        expect(q.stops()).toEqual(['true']);
        q.radios()[0].focus();
        await q.press('ArrowRight');
        await q.press('ArrowRight');
        expect(q.sent).toEqual([false, true]);
        expect(q.focused()).toBe('true');
    });

    it('a saved No is the Tab stop and stays picked', async () => {
        const q = mount(yesNo({ value: false }));
        expect(q.checked()).toEqual(['false']);
        expect(q.stops()).toEqual(['false']);
        q.radios()[1].click();
        await flush();
        expect(q.sent).toEqual([]);
    });

    it('leaves Tab, letters and browser shortcuts alone', async () => {
        const q = mount(yesNo());
        q.radios()[0].focus();
        expect(await q.press('Tab')).toBe(false);
        expect(await q.press('n')).toBe(false);
        // Alt+Left is the browser's Back
        expect(await q.press('ArrowLeft', { altKey: true })).toBe(false);
        expect(q.sent).toEqual([]);
    });
});

describe('Other', () => {
    const withOther = (more = {}) => ({
        ...chips('chips', { allowOther: true }),
        ...more
    });
    const type = async (q, text) => {
        q.box().value = text;
        q.box().dispatchEvent(new CustomEvent('input'));
        await flush();
    };

    it('arrowing onto it stays on the radio; the box sits outside the group', async () => {
        const q = mount(withOther({ value: 'online' }));
        q.radios()[2].focus();
        await q.press('ArrowRight');
        expect(q.focused()).toBe('__other__');
        expect(q.checked()).toEqual(['__other__']);
        expect(q.group().contains(q.box())).toBe(false);
        expect(q.group().nextElementSibling === q.box()).toBe(true);
        // a blank Other is no answer
        expect(q.sent).toEqual(['']);
    });

    it('clicking it goes to the box, and clicking again never unpicks it', async () => {
        const q = mount(withOther());
        for (let i = 0; i < 2; i += 1) {
            q.radios()[3].click();
            // eslint-disable-next-line no-await-in-loop
            await flush();
            expect(q.root.activeElement === q.box()).toBe(true);
            expect(q.checked()).toEqual(['__other__']);
        }
        expect(q.sent).toEqual(['']);
    });

    it('keeps the typed words while arrowing away and back', async () => {
        const q = mount(withOther());
        q.radios()[3].click();
        await flush();
        await type(q, ' Evening ');
        q.radios()[3].focus();
        await q.press('ArrowLeft');
        expect(q.sent.at(-1)).toBe('online');
        expect(q.box() === null).toBe(true);
        await q.press('ArrowRight');
        expect(q.sent.at(-1)).toBe('Evening');
        expect(q.box().value).toBe(' Evening ');
    });

    it('a saved answer brings back only itself, and replaces the draft', async () => {
        const q = mount(withOther());
        q.radios()[3].click();
        await flush();
        await type(q, 'Evening');
        q.radios()[0].click();
        await flush();
        // Next, then Back: the question is drawn again from the saved answer
        const again = mount(withOther({ value: 'north' }));
        again.radios()[3].click();
        await flush();
        expect(again.box().value).toBe('');
        // someone else's answer arrives
        q.el.element = { ...q.el.element, value: 'Weekend' };
        await flush();
        expect(q.checked()).toEqual(['__other__']);
        expect(q.box().value).toBe('Weekend');
    });

    it('two entries of a repeated section keep their own words', async () => {
        const [a, b] = [mount(withOther()), mount(withOther())];
        for (const [q, text] of [
            [a, 'Evening'],
            [b, 'Weekend']
        ]) {
            q.radios()[3].click();
            // eslint-disable-next-line no-await-in-loop
            await flush();
            // eslint-disable-next-line no-await-in-loop
            await type(q, text);
            q.radios()[0].click();
            // eslint-disable-next-line no-await-in-loop
            await flush();
            q.radios()[3].click();
            // eslint-disable-next-line no-await-in-loop
            await flush();
        }
        expect([a.box().value, b.box().value]).toEqual(['Evening', 'Weekend']);
    });
});

describe('several answers', () => {
    it.each([
        ['chips', chips('chips', {}, 'Checkbox_Group')],
        ['cards', chips('cards', {}, 'Checkbox_Group')],
        ['pictures', pictures({ multiple: true })]
    ])('%s stay on/off buttons', async (name, question) => {
        const q = mount(question);
        const group = q.root.querySelector('[role="group"]');
        expect(group.getAttribute('aria-label')).toBe('Campus. required');
        expect(group.hasAttribute('aria-required')).toBe(false);
        expect(q.radios()).toHaveLength(0);
        const buttons = [...group.querySelectorAll('button')];
        buttons[0].click();
        await flush();
        buttons[2].click();
        await flush();
        expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual([
            'true',
            'false',
            'true'
        ]);
        expect(buttons.some((b) => b.hasAttribute('aria-checked'))).toBe(false);
        expect(buttons.every((b) => b.tabIndex === 0)).toBe(true);
        buttons[1].focus();
        expect(await q.press('ArrowRight')).toBe(false);
        expect(q.sent).toEqual([['north'], ['north', 'online']]);
    });
});
