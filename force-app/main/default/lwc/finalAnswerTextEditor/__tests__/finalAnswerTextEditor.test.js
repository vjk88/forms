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
    it('the menu button says which text it is for, and its words once', () => {
        const { el } = mount({ label: 'Confirmation message' });
        const menu = el.shadowRoot.querySelector('lightning-button-menu');
        // the platform reads out the label, then the alternative text
        expect(`${menu.label} ${menu.alternativeText}`).toBe(
            'Insert answer in Confirmation message'
        );
    });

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
        pick(el, 'el_a');
        expect(sent).toEqual(['A & {!el_b}{!el_a}']);

        type(box, 'Thanks, !');
        box.dispatchEvent(new CustomEvent('focusin', { bubbles: true }));
        box.selectionStart = 8;
        box.selectionEnd = 8;
        pick(el, 'el_a');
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
        pick(el, 'el_a');
        expect(box.setRangeText).toHaveBeenLastCalledWith(
            '{First name}',
            8, // "A & B", a line end, "x" and the picture
            8,
            'end'
        );
        box.dispatchEvent(new CustomEvent('focusin', { bubbles: true }));
        pick(el, 'el_b');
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

    describe('the record in the link', () => {
        const SOURCE = {
            label: 'The record in the link',
            objectApi: 'Contact',
            locked: ''
        };
        const FIELD = {
            id: '$link.FirstName',
            name: 'Contact First Name',
            record: true,
            guests: false
        };
        const items = (el) =>
            [...el.shadowRoot.querySelectorAll('lightning-menu-item')].map(
                (i) => i.label
            );
        const heads = (el) =>
            [...el.shadowRoot.querySelectorAll('lightning-menu-subheader')].map(
                (i) => i.label
            );

        it('is a second group, with the fields already in use', () => {
            const { el } = mount({
                questions: [...QUESTIONS, FIELD],
                recordSource: SOURCE
            });
            expect(heads(el)).toEqual(['Answers', 'The record in the link']);
            expect(items(el)).toEqual([
                'First name',
                'Order total',
                'Contact First Name',
                'Choose a field…'
            ]);
        });

        it('asks the Studio for a field, then inserts what comes back', () => {
            jest.useFakeTimers();
            const { el, box, sent } = mount({
                value: '<p>Hi</p>',
                questions: [],
                recordSource: SOURCE
            });
            let insert;
            document.body.addEventListener(
                'pickrecordfield',
                (e) => {
                    insert = e.detail.insert;
                },
                { once: true }
            );
            pick(el, 'pick');
            expect(box.setRangeText).not.toHaveBeenCalled();
            insert(FIELD, 'there');
            expect(box.setRangeText).toHaveBeenCalledWith(
                '{Contact First Name|there}',
                2,
                2,
                'end'
            );
            type(box, '<p>Hi {Contact First Name|there}</p>');
            expect(sent).toEqual(['<p>Hi {!$link.FirstName|there}</p>']);
        });

        it('ticks a field for guests under the text that shows it', () => {
            const { el } = mount({
                value: '<p>{!$link.FirstName}</p>',
                questions: [
                    FIELD,
                    { ...FIELD, id: '$link.Email', name: 'Contact Email' }
                ],
                recordSource: SOURCE
            });
            const ticks = el.shadowRoot.querySelectorAll(
                '.at-guests lightning-input'
            );
            expect(ticks).toHaveLength(1);
            expect(ticks[0].label).toBe('Contact First Name');
            const told = jest.fn();
            document.body.addEventListener(
                'recordguests',
                (e) => told(e.detail),
                { once: true }
            );
            ticks[0].checked = true;
            ticks[0].dispatchEvent(new CustomEvent('change'));
            expect(told).toHaveBeenCalledWith({
                field: 'FirstName',
                allowed: true
            });
        });

        it('a survey about no object says what to do first', () => {
            const { el } = mount({
                questions: QUESTIONS,
                recordSource: { ...SOURCE, objectApi: '', locked: 'survey' }
            });
            const last = [
                ...el.shadowRoot.querySelectorAll('lightning-menu-item')
            ].at(-1);
            expect(last.label).toBe('Connect this survey to an object first');
            expect(last.disabled).toBe(true);
        });
    });
});
