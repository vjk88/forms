import { createElement } from 'lwc';
import FinalAnswerTextEditor from 'c/finalAnswerTextEditor';

const QUESTIONS = [
    { id: 'el_a', name: 'First name' },
    { id: 'el_b', name: 'Order total' }
];

function mount(props) {
    const el = createElement('c-final-answer-text-editor', {
        is: FinalAnswerTextEditor
    });
    Object.assign(el, { label: 'Text', ...props });
    const sent = [];
    el.addEventListener('textchange', (e) => sent.push(e.detail.value));
    document.body.appendChild(el);
    const box = el.shadowRoot.querySelector('lightning-input-rich-text');
    box.setRangeText = jest.fn();
    box.focus = jest.fn();
    return { el, box, sent };
}

const type = (box, value) => {
    box.value = value;
    box.dispatchEvent(new CustomEvent('change'));
};
const pick = (el, value) =>
    el.shadowRoot
        .querySelector('lightning-button-menu')
        .dispatchEvent(new CustomEvent('select', { detail: { value } }));

afterEach(() => {
    document.body.replaceChildren();
    jest.useRealTimers();
});

describe('c-final-answer-text-editor', () => {
    it('one plain line: inserts at the end, then at the cursor', () => {
        jest.useFakeTimers();
        const el = createElement('c-final-answer-text-editor', {
            is: FinalAnswerTextEditor
        });
        Object.assign(el, {
            label: 'Title',
            value: 'A & {!el_b}',
            questions: QUESTIONS,
            plain: true
        });
        const sent = [];
        el.addEventListener('textchange', (e) => sent.push(e.detail.value));
        document.body.appendChild(el);
        const box = el.shadowRoot.querySelector('lightning-input');
        expect(box.value).toBe('A & {Order total}');
        expect(el.shadowRoot.querySelector('.at-help')).toBeNull();
        pick(el, 'First name');
        expect(sent).toEqual(['A & {!el_b}{!el_a}']);

        type(box, 'Thanks, !');
        box.dispatchEvent(new CustomEvent('focusin', { bubbles: true }));
        box.selectionStart = 8;
        box.selectionEnd = 8;
        pick(el, 'First name');
        expect(sent.at(-1)).toBe('Thanks, {!el_a}!');
        jest.runAllTimers();
        expect(box.selectionStart).toBe(20);
    });

    it('shows names and sends ids', () => {
        const { box, sent } = mount({
            value: '<p>{!el_a|there}</p>',
            questions: QUESTIONS
        });
        expect(box.value).toBe('<p>{First name|there}</p>');
        type(box, '<p>{order total}</p>');
        expect(sent).toEqual(['<p>{!el_b}</p>']);
    });

    it('does not rewrite the box when its own change comes back', async () => {
        const { el, box, sent } = mount({ value: '', questions: QUESTIONS });
        type(box, '<p>{first name}</p>');
        el.value = sent[0];
        await Promise.resolve();
        expect(box.value).toBe('<p>{first name}</p>');
        el.value = '<p>{!el_b}</p>'; // an Undo, or another text
        await Promise.resolve();
        expect(box.value).toBe('<p>{Order total}</p>');
    });

    it('follows a renamed question', async () => {
        const { el, box } = mount({ value: '{!el_a}', questions: QUESTIONS });
        el.questions = [{ id: 'el_a', name: 'Given name' }];
        await Promise.resolve();
        expect(box.value).toBe('{Given name}');
    });

    it('inserts at the end until the box has a cursor, then there', () => {
        jest.useFakeTimers();
        const { el, box } = mount({
            value: '<p>A &amp; <b>B</b></p><ul><li>x<img src="i.png"></li></ul>',
            questions: QUESTIONS
        });
        pick(el, 'First name');
        expect(box.setRangeText).toHaveBeenLastCalledWith(
            '{First name}',
            8, // "A & B", a line end, "x" and the picture
            8,
            'end'
        );
        box.dispatchEvent(new CustomEvent('focusin', { bubbles: true }));
        pick(el, 'Order total');
        expect(box.setRangeText).toHaveBeenLastCalledWith(
            '{Order total}',
            undefined,
            undefined,
            'end'
        );
        jest.runAllTimers();
        expect(box.focus).toHaveBeenCalled();
    });

    it('switches the menu off when there is nothing to insert', () => {
        const { el } = mount({ value: '', questions: [] });
        expect(
            el.shadowRoot.querySelector('lightning-button-menu').disabled
        ).toBe(true);
    });
});
