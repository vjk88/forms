import { LightningElement, api } from 'lwc';
import { EVERYONE_ELSE, outcomeName, outcomesOf } from 'c/finalOutcomes';

/** Each card's switch, then the settings it opens. Toast & go has no switch. */
const CARDS = [
    ['asActionButton', ['asButtonLabel', 'asButtonGoesTo', 'asButtonUrl']],
    ['asAutoRedirect', ['asRedirectTo', 'asRedirectUrl', 'asRedirectDelay']],
    [null, ['asToastGoTo', 'asToastUrl']]
];

/**
 * Design › Finish: everything about the picked outcome in one roomy pane
 * (DESIGN_SYSTEM 5.38): its name, its conditions, and what people then get.
 * "Everyone else" has only the last part.
 *
 * Owns no data. The design panel hands over its After submit controls
 * (`controls`, the same view models every other tab draws) and applies
 * `controlchange` { key, value }. Name, conditions, order and removal go out
 * as `outcomeschange` { outcomes, activeId }. oe- prefixed classes (LEX leak
 * rule).
 */
export default class FinalOutcomeEditor extends LightningElement {
    /** `settings.completion`. */
    @api completion;
    /** The picked outcome's id, or 'else'. */
    @api
    get activeId() {
        return this._activeId;
    }
    set activeId(value) {
        if (value !== this._activeId) {
            // a setting the last one didn't have must not grab the cursor here
            this._pendingControl = null;
        }
        this._activeId = value;
    }
    _activeId = EVERYONE_ELSE;
    /** The questions a condition may read: [{ id, label }]. */
    @api sources = [];
    /** Map(id → { type, inputType, options… }), as the rule editor takes it. */
    @api sourceIndex;
    /** The After submit controls that apply right now. */
    @api controls = [];
    /** What Insert answer offers: [{ id, name }] (c/finalTextAnswers). */
    @api answerQuestions = [];
    /** Where its record fields come from (recordSource). */
    @api recordSource;

    _pendingFocus = null;
    _pendingControl = null;
    /** Where an outcome landed after a move, for screen readers. */
    moved = '';

    /** After a pick: back to the top of the pane, or up into view where it
     *  follows the list; and what is still missing is marked in place. */
    @api
    showPicked() {
        this.template
            .querySelector('.oe-head')
            .scrollIntoView?.({ block: 'nearest' });
        this.template.querySelector('c-final-rule-editor')?.reportProblems();
    }

    /** Puts the cursor on a setting by its key, or on 'name'. Also waits for
     *  the next render, when the setting is only about to appear. */
    @api
    focusControl(key) {
        this._pendingControl = `[data-control="${key}"] [data-key]`;
        this._focusPending();
    }

    renderedCallback() {
        this._focusPending();
    }

    _focusPending() {
        const selector = this._pendingFocus || this._pendingControl;
        const target = selector && this.template.querySelector(selector);
        // a move button may still be off until the new order arrives
        if (!target || target.disabled) return;
        this._pendingFocus = null;
        this._pendingControl = null;
        target.scrollIntoView?.({ block: 'nearest' });
        target.focus();
    }

    // ----- the outcome -----

    get outcomes() {
        return outcomesOf(this.completion);
    }

    get hasOutcomes() {
        return this.outcomes.length > 0;
    }

    get _index() {
        return this.outcomes.findIndex((o) => o.id === this.activeId);
    }

    /** One entry while an outcome is picked, none for Everyone else. Keyed by
     *  its id so each outcome gets its own fields: nothing typed or marked
     *  as wrong carries over to the next one. */
    get picked() {
        const at = this._index;
        if (at < 0) return [];
        const outcome = this.outcomes[at];
        const name = outcomeName(outcome, at);
        return [
            {
                id: outcome.id,
                name: outcome.name,
                placeholder: `Outcome ${at + 1}`,
                when: outcome.when,
                first: at === 0,
                last: at === this.outcomes.length - 1,
                upLabel: `Move ${name} up`,
                downLabel: `Move ${name} down`,
                removeLabel: `Remove ${name}`
            }
        ];
    }

    get title() {
        const at = this._index;
        if (at >= 0) return outcomeName(this.outcomes[at], at);
        return this.hasOutcomes ? 'Everyone else' : 'Everyone';
    }

    get isFallback() {
        return this.hasOutcomes && this._index < 0;
    }

    _change(outcomes, activeId = this.activeId) {
        this.dispatchEvent(
            new CustomEvent('outcomeschange', {
                detail: { outcomes, activeId }
            })
        );
    }

    /** `id` is the outcome the field belongs to, so a field that reports late
     *  never writes into the one picked since. */
    _patch(id, patch) {
        this._change(
            this.outcomes.map((o) => (o.id === id ? { ...o, ...patch } : o))
        );
    }

    handleName(event) {
        this._patch(event.currentTarget.dataset.id, {
            name: event.detail.value
        });
    }

    handleRules(event) {
        event.stopPropagation();
        const { value } = event.detail;
        // `action` belongs to Show/Hide rules; an outcome only has a "when"
        this._patch(event.currentTarget.dataset.id, {
            when: value
                ? {
                      logic: value.logic || 'all',
                      customLogic: value.customLogic || null,
                      rules: value.rules
                  }
                : null
        });
    }

    handleMove(event) {
        const { move } = event.currentTarget.dataset;
        const next = [...this.outcomes];
        const from = this._index;
        const to = move === 'up' ? from - 1 : from + 1;
        if (from < 0 || to < 0 || to >= next.length) return;
        next.splice(to, 0, next.splice(from, 1)[0]);
        // at either end the pressed button switches off: use the other one
        if (to === 0) this._pendingFocus = '[data-move="down"]';
        if (to === next.length - 1) this._pendingFocus = '[data-move="up"]';
        this.moved = `${outcomeName(next[to], to)} is now ${to + 1} of ${next.length}.`;
        this._change(next);
    }

    handleRemove() {
        const at = this._index;
        const next = this.outcomes.filter((o) => o.id !== this.activeId);
        const neighbour = next[Math.min(at, next.length - 1)];
        // never left on the trash can: a second press would remove the neighbour too
        this._pendingFocus = '.oe-title';
        this._change(next, neighbour ? neighbour.id : EVERYONE_ELSE);
    }

    // ----- what people get -----

    _control(key) {
        return (this.controls || []).find((c) => c.key === key);
    }

    get tiles() {
        const mode = this._control('asMode');
        return ((mode && mode.tiles) || []).map((t) => {
            const on = t.cls.split(' ').includes('on');
            return {
                ...t,
                toast: t.value === 'toast',
                on,
                pressed: String(on),
                tileClass: on ? 'oe-tile oe-tile--on' : 'oe-tile'
            };
        });
    }

    get titleControl() {
        return this._control('asTitle');
    }

    /** Keyed by the outcome: the rich text box keeps its own copy of the
     *  text, so each outcome gets its own box. */
    get message() {
        const c = this._control('asMessage');
        if (!c) return [];
        const blankHint = c.value ? '' : `While empty: “${c.placeholder}”`;
        return [{ ...c, id: this.activeId, blankHint }];
    }

    get cards() {
        return CARDS.map(([key, fields]) => ({
            key: key || 'toast',
            toggle: key ? this._control(key) : null,
            fields: fields.map((k) => this._control(k)).filter(Boolean),
            cardClass: key ? 'oe-card' : 'oe-plain'
        })).filter((card) => card.toggle || card.fields.length);
    }

    _send(key, value) {
        this.dispatchEvent(
            new CustomEvent('controlchange', { detail: { key, value } })
        );
    }

    handleTile(event) {
        const { key, value } = event.currentTarget.dataset;
        this._send(key, value);
    }

    handleValue(event) {
        this._send(event.currentTarget.dataset.key, event.detail.value);
    }

    handleToggle(event) {
        this._send(event.currentTarget.dataset.key, event.target.checked);
    }

    handleNumber(event) {
        const raw = event.target.value;
        const n = Number(raw);
        this._send(
            event.currentTarget.dataset.key,
            raw === '' || !Number.isFinite(n) ? undefined : n
        );
    }

    handleMessage(event) {
        const { key, id } = event.currentTarget.dataset;
        if (id !== this.activeId) return;
        // empty editor → drop the key so the form's own default shows
        this._send(key, event.detail.value || undefined);
    }
}
