import { createElement } from 'lwc';
import FinalElementRenderer from 'c/finalElementRenderer';

/** Native-control hydration (ext audit 2026-08-02, org-repro'd): the viewer
 *  round-trips answers as el.value, but no native lightning control was
 *  bound to it — Back in any paginated layout remounted inputs BLANK while
 *  the store still held (and would submit) the typed answer. */

const mount = (element) => {
    const el = createElement('c-final-element-renderer', {
        is: FinalElementRenderer
    });
    el.element = element;
    document.body.appendChild(el);
    return el;
};

const OPTS = [
    { label: 'Alpha', value: 'a' },
    { label: 'Beta', value: 'b' }
];

const chipField = {
    id: 'choice',
    type: 'field',
    config: {
        options: OPTS,
        inputType: 'picklist',
        optionStyle: 'chips',
        allowOther: true
    }
};

const chip = (el, value) =>
    el.shadowRoot.querySelector(`[data-value="${value}"]`);
const pressedChips = (el) =>
    [
        ...el.shadowRoot.querySelectorAll(
            '[aria-checked="true"], [aria-pressed="true"]'
        )
    ].map((button) => button.dataset.value);

afterEach(() => {
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
});

describe('respondent choice hydration', () => {
    it('redraws a local selection when the parent replaces or clears it', async () => {
        const el = mount(chipField);
        el.addEventListener('valuechange', ({ detail }) => {
            el.element = { ...chipField, value: detail.value };
        });
        chip(el, 'a').click();
        await Promise.resolve();
        expect(pressedChips(el)).toEqual(['a']);

        el.element = { ...chipField, value: 'b' };
        await Promise.resolve();
        expect(pressedChips(el)).toEqual(['b']);

        el.element = { ...chipField, value: undefined };
        await Promise.resolve();
        expect(pressedChips(el)).toEqual([]);
    });

    it('preserves blank and untrimmed Other text across parent echoes and restores a stored Other answer', async () => {
        const el = mount({ ...chipField, value: 'a' });
        const echo = jest.fn(({ detail }) => {
            el.element = { ...chipField, value: detail.value };
        });
        el.addEventListener('valuechange', echo);
        chip(el, '__other__').click();
        await Promise.resolve();
        expect(echo.mock.calls[0][0].detail.value).toBe('');
        expect(pressedChips(el)).toEqual(['__other__']);

        const input = el.shadowRoot.querySelector('.choice-other');
        input.value = 'My own answer ';
        input.dispatchEvent(new Event('input'));
        await Promise.resolve();
        const answer = echo.mock.calls[1][0].detail.value;
        expect(answer).toBe('My own answer');
        expect(input.value).toBe('My own answer ');

        el.remove();
        const restored = mount({ ...chipField, value: answer });
        expect(pressedChips(restored)).toEqual(['__other__']);
        expect(restored.shadowRoot.querySelector('.choice-other').value).toBe(
            answer
        );
        restored.element = { ...chipField, value: null };
        await Promise.resolve();
        expect(pressedChips(restored)).toEqual([]);
        expect(restored.shadowRoot.querySelector('.choice-other')).toBeNull();
    });

    it('preserves hydrated multi-select picks and only emits the latest Other text', async () => {
        const multi = {
            ...chipField,
            config: { ...chipField.config, renderAs: 'Checkbox_Group' }
        };
        const el = mount({ ...multi, value: ['a'] });
        let answer;
        el.addEventListener('valuechange', ({ detail }) => {
            answer = detail.value;
            el.element = { ...multi, value: [...answer] };
        });
        chip(el, '__other__').click();
        await Promise.resolve();
        expect(answer).toEqual(['a']);
        expect(pressedChips(el)).toEqual(['a', '__other__']);

        const input = el.shadowRoot.querySelector('.choice-other');
        for (const text of ['custom', 'custom answer']) {
            input.value = text;
            input.dispatchEvent(new Event('input'));
            expect(answer).toEqual(['a', text]);
        }

        el.remove();
        const restored = mount({ ...multi, value: answer });
        expect(pressedChips(restored)).toEqual(['a', '__other__']);
        expect(restored.shadowRoot.querySelector('.choice-other').value).toBe(
            'custom answer'
        );

        restored.element = { ...multi, value: ['b'] };
        await Promise.resolve();
        expect(pressedChips(restored)).toEqual(['b']);
        expect(restored.shadowRoot.querySelector('.choice-other')).toBeNull();
    });
});

describe('native control value hydration', () => {
    it('clears a widget-local choice after preview pruning and restores Other text after remount', async () => {
        const element = {
            id: 'choice',
            type: 'field',
            config: {
                options: OPTS,
                inputType: 'picklist',
                optionStyle: 'chips',
                allowOther: true
            },
            previewRevision: 1
        };
        const el = mount(element);
        el.shadowRoot.querySelector('[data-value="a"]').click();
        await Promise.resolve();
        expect(
            el.shadowRoot
                .querySelector('[data-value="a"]')
                .classList.contains('selected')
        ).toBe(true);
        el.element = { ...element, previewRevision: 2, value: undefined };
        await Promise.resolve();
        expect(
            el.shadowRoot
                .querySelector('[data-value="a"]')
                .classList.contains('selected')
        ).toBe(false);
        const restored = mount({ ...element, value: 'My own answer' });
        expect(restored.shadowRoot.querySelector('.choice-other').value).toBe(
            'My own answer'
        );
    });

    it('reconciles locally selected Likert and matrix answers on a new preview revision', async () => {
        const likert = mount({ id: 'l', type: 'likert', previewRevision: 1 });
        likert.shadowRoot.querySelector('[data-value="5"]').click();
        await Promise.resolve();
        likert.element = {
            id: 'l',
            type: 'likert',
            value: 1,
            previewRevision: 2
        };
        await Promise.resolve();
        expect(
            likert.shadowRoot
                .querySelector('[data-value="1"]')
                .getAttribute('aria-checked')
        ).toBe('true');
        expect(
            likert.shadowRoot
                .querySelector('[data-value="5"]')
                .getAttribute('aria-checked')
        ).toBe('false');
        const matrix = {
            id: 'm',
            type: 'matrix',
            previewRevision: 1,
            config: { rows: [{ value: 'r', label: 'Row' }] }
        };
        const el = mount(matrix);
        el.shadowRoot.querySelector('[data-row="r"][data-value="3"]').click();
        await Promise.resolve();
        el.element = { ...matrix, value: {}, previewRevision: 2 };
        await Promise.resolve();
        expect(
            el.shadowRoot
                .querySelector('[data-row="r"][data-value="3"]')
                .getAttribute('aria-checked')
        ).toBe('false');
    });
    it('text input displays the hydrated answer', () => {
        const el = mount({
            id: 'e1',
            type: 'field',
            label: 'Name',
            value: 'hello world',
            config: { inputType: 'text' }
        });
        expect(el.shadowRoot.querySelector('lightning-input').value).toBe(
            'hello world'
        );
    });

    it('checkbox hydrates checked, not value', () => {
        const el = mount({
            id: 'e1',
            type: 'field',
            label: 'Agree?',
            value: true,
            config: { inputType: 'checkbox' }
        });
        const input = el.shadowRoot.querySelector('lightning-input');
        expect(input.checked).toBe(true);
        expect(input.value).toBeUndefined();
    });

    it('textarea displays the hydrated answer', () => {
        const el = mount({
            id: 'e1',
            type: 'field',
            label: 'Notes',
            value: 'multi line',
            config: { inputType: 'textarea' }
        });
        expect(el.shadowRoot.querySelector('lightning-textarea').value).toBe(
            'multi line'
        );
    });

    it('dropdown and radio group hydrate their selection', () => {
        const dd = mount({
            id: 'e1',
            type: 'field',
            label: 'Pick',
            value: 'b',
            config: { renderAs: 'Dropdown', options: OPTS }
        });
        expect(dd.shadowRoot.querySelector('lightning-combobox').value).toBe(
            'b'
        );

        const rg = mount({
            id: 'e2',
            type: 'field',
            label: 'Pick',
            value: 'a',
            config: { renderAs: 'Radio_Buttons', options: OPTS }
        });
        expect(rg.shadowRoot.querySelector('lightning-radio-group').value).toBe(
            'a'
        );
    });

    it('radio, checkbox and dropdown show the option emoji in front of the label', () => {
        const withEmoji = [
            { label: 'Happy', value: 'happy', emoji: '😀' },
            { label: 'Meh', value: 'meh' }
        ];
        for (const renderAs of [
            'Radio_Buttons',
            'Checkbox_Group',
            'Dropdown'
        ]) {
            const el = mount({
                id: `e_${renderAs}`,
                type: 'field',
                label: 'Mood',
                config: { renderAs, options: withEmoji }
            });
            const native = el.shadowRoot.querySelector(
                'lightning-radio-group, lightning-checkbox-group, lightning-combobox'
            );
            expect(native.options).toEqual([
                { label: '😀 Happy', value: 'happy' },
                { label: 'Meh', value: 'meh' }
            ]);
        }
    });

    it('toggle hydrates checked from the boolean answer', () => {
        const el = mount({
            id: 'e1',
            type: 'field',
            label: 'On?',
            value: true,
            config: { renderAs: 'Toggle', inputType: 'checkbox' }
        });
        expect(el.shadowRoot.querySelector('lightning-input').checked).toBe(
            true
        );
    });

    it('unanswered controls stay unset — no phantom values', () => {
        const el = mount({
            id: 'e1',
            type: 'field',
            label: 'Name',
            config: { inputType: 'text' }
        });
        expect(
            el.shadowRoot.querySelector('lightning-input').value
        ).toBeUndefined();
    });
});

describe('label click forwarding', () => {
    it('toggle label click flips the switch and dispatches the boolean', () => {
        const el = mount({
            id: 'e1',
            type: 'field',
            label: 'On?',
            value: true,
            config: { renderAs: 'Toggle', inputType: 'checkbox' }
        });
        const handler = jest.fn();
        el.addEventListener('valuechange', handler);
        el.shadowRoot.querySelector('.field-label').click();
        expect(handler).toHaveBeenCalledTimes(1);
        expect(handler.mock.calls[0][0].detail.value).toBe(false);
    });
});
