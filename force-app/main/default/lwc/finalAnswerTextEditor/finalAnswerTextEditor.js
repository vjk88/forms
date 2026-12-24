import { LightningElement, api } from 'lwc';
import { toDisplay, toStored } from 'c/finalTextAnswers';

/**
 * finalAnswerTextEditor: a text box with an Insert answer menu under it
 * (DEFERRED 80, mocks/answers-in-text-mock.html): rich text, or one plain
 * line with `plain`. The author sees `{First name|there}`; `value` and the
 * `textchange` event carry the stored text, `{!el_x|there}`. at- classes
 * (LEX leak rule).
 */

/**
 * Where the last line of a rich text ends, as the box counts: one for each
 * character, picture and line end. The final line end is left out, or the
 * answer would start a new line.
 */
function endOf(html) {
    const text = String(html || '')
        .replace(/[\r\n]/g, '')
        .replace(/<\/(?:p|li|h[1-6]|blockquote|pre)>/gi, '\n')
        .replace(/<img[^>]*>/gi, '.')
        .replace(/<[^>]*>/g, '')
        .replace(/&(?:[a-z]+|#\w+);/gi, '.');
    return text.replace(/\n$/, '').length;
}

export default class FinalAnswerTextEditor extends LightningElement {
    @api label;
    @api placeholder;
    /** One line of plain text, such as a title. It has no help line: the rich
     *  text box beside it explains the backup words for both. */
    @api plain = false;
    /** `bottom-toolbar` puts the formatting buttons under the text. */
    @api variant;

    /** The text as the author sees it. */
    shown = '';
    _stored;
    _questions = [];
    /** The author has clicked into the box, so it has a cursor. */
    _hasCursor = false;

    /**
     * The stored text. Our own change coming back must not be written into the
     * box again: "{first name}" would become "{First name}" and move the
     * cursor while the author is still typing.
     */
    @api
    get value() {
        return this._stored;
    }
    set value(stored) {
        if ((stored || '') === (this._stored || '')) return;
        this._stored = stored;
        this._hasCursor = false; // another text, or an Undo
        this._show();
    }

    /** What the menu offers, [{ id, name }] (c/finalTextAnswers). */
    @api
    get questions() {
        return this._questions;
    }
    set questions(value) {
        const next = value || [];
        const same =
            next.length === this._questions.length &&
            next.every(
                (q, i) =>
                    q.id === this._questions[i].id &&
                    q.name === this._questions[i].name
            );
        this._questions = next;
        if (!same) this._show();
    }

    @api
    focus() {
        this.refs.box.focus();
    }

    get _format() {
        return { rich: !this.plain };
    }

    // `plain` may be set after `value`; the box shows the text once both are
    connectedCallback() {
        this._show();
    }

    _show() {
        this.shown = toDisplay(this._stored, this._questions, this._format);
    }

    get insertClass() {
        return this.plain ? 'at-insert at-insert--line' : 'at-insert';
    }

    get hasHelp() {
        return !this.plain;
    }

    get sample() {
        return '{First name|there}';
    }

    get noQuestions() {
        return this._questions.length === 0;
    }

    handleBoxFocus() {
        this._hasCursor = true;
    }

    handleChange(event) {
        this._changed(event.target.value);
    }

    _changed(shown) {
        this.shown = shown;
        this._stored = toStored(shown, this._questions, this._format);
        this.dispatchEvent(
            new CustomEvent('textchange', { detail: { value: this._stored } })
        );
    }

    /** At the cursor, or at the end of a text nobody has clicked into yet. */
    handleInsert(event) {
        const box = this.refs.box;
        const words = `{${event.detail.value}}`;
        if (this.plain) {
            this._insertInLine(box, words);
        } else if (this._hasCursor) {
            box.setRangeText(words, undefined, undefined, 'end');
        } else {
            const end = endOf(this.shown);
            box.setRangeText(words, end, end, 'end');
        }
        // the menu takes focus back to its button as it closes; typing goes on
        // in the text
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        setTimeout(() => {
            box.focus();
            if (this._cursorAt !== undefined) {
                box.selectionStart = this._cursorAt;
                box.selectionEnd = this._cursorAt;
                this._cursorAt = undefined;
            }
        }, 0);
    }

    _cursorAt;

    _insertInLine(box, words) {
        const text = this.shown || '';
        const from = this._hasCursor
            ? (box.selectionStart ?? text.length)
            : text.length;
        const to = this._hasCursor ? (box.selectionEnd ?? from) : from;
        this._cursorAt = from + words.length;
        this._changed(text.slice(0, from) + words + text.slice(to));
    }
}
