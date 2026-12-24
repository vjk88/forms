import { LightningElement, api } from 'lwc';
import { readsOf, RECORD } from 'c/finalAnswerWords';
import { toDisplay, toStored } from 'c/finalTextAnswers';

/**
 * finalAnswerTextEditor: a text box with an Insert answer menu under it
 * (DEFERRED 80, mocks/answers-in-text-mock.html): rich text, or one plain
 * line with `plain`. The author sees `{First name|there}`; `value` and the
 * `textchange` event carry the stored text, `{!el_x|there}`. at- classes
 * (LEX leak rule).
 *
 * With `record-source` the menu has a second group: fields of the record in
 * the link. The Studio owns that dialog and the guest ticks, so two events
 * bubble up to it: `pickrecordfield` { insert(item, backup) } and
 * `recordguests` { field, allowed }.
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

    /** The record in the link (c/finalTextAnswers recordSource). */
    @api recordSource;

    /** What the menu offers, [{ id, name, record, guests }]
     *  (c/finalTextAnswers answerQuestions). */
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
        this._questions = next; // always: a tick may have changed
        if (!same) this._show();
    }

    @api
    focus() {
        this.refs.box.focus();
    }

    /** Nosy opens a text here: at the button its guide is about. */
    @api
    focusInsert() {
        const { menu } = this.refs;
        menu.scrollIntoView?.({ block: 'nearest' });
        menu.focus();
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

    /** Read out right after the button's own words, "Insert answer": a screen
     *  can hold several of these menus. */
    get menuIsFor() {
        return `in ${this.label}`;
    }

    get hasHelp() {
        return !this.plain;
    }

    get sample() {
        return '{First name|there}';
    }

    get answers() {
        return this._questions.filter((q) => !q.record);
    }

    /** Record fields the form's text already shows. */
    get fields() {
        return this._questions.filter((q) => q.record);
    }

    get hasBothGroups() {
        return Boolean(this.recordSource) && this.answers.length > 0;
    }

    /** A survey that isn't about any object has no record. */
    get noRecord() {
        const { locked, objectApi } = this.recordSource || {};
        return locked === 'survey' && !objectApi;
    }

    get pickLabel() {
        return this.noRecord
            ? 'Connect this survey to an object first'
            : 'Choose a field…';
    }

    get nothingToInsert() {
        return !this.answers.length && (!this.recordSource || this.noRecord);
    }

    /** This text's own record fields: one tick each. */
    get shownFields() {
        const reads = readsOf(this._stored);
        return this.fields.filter((f) => reads.includes(f.id));
    }

    get hasShownFields() {
        return this.shownFields.length > 0;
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

    handleGuests(event) {
        this._tell('recordguests', {
            field: event.target.dataset.id.slice(RECORD.length),
            allowed: event.target.checked
        });
    }

    _tell(name, detail) {
        this.dispatchEvent(
            new CustomEvent(name, { detail, bubbles: true, composed: true })
        );
    }

    handleInsert(event) {
        const id = event.detail.value;
        if (id === 'pick') {
            this._tell('pickrecordfield', {
                insert: (item, backup) => this._insertNew(item, backup),
                cancel: () => this.refs.menu?.focus()
            });
            return;
        }
        this._insert(`{${this._questions.find((q) => q.id === id).name}}`);
    }

    /** A field nothing on the form shows yet. The list from the Studio has it
     *  only once this text does. */
    _insertNew(item, backup) {
        const known = this._questions.find((q) => q.id === item.id);
        if (!known) this._questions = [...this._questions, item];
        const { name } = known || item;
        this._insert(backup ? `{${name}|${backup}}` : `{${name}}`);
    }

    /** At the cursor, or at the end of a text nobody has clicked into yet. */
    _insert(words) {
        const box = this.refs.box;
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
