import { LightningElement, api } from 'lwc';
import { describeConditions } from 'c/finalConditionsSummary';
import {
    EVERYONE_ELSE,
    outcomeName,
    outcomeProblem,
    outcomesOf,
    redirectAddress,
    rulesOf
} from 'c/finalOutcomes';

/**
 * Design › Finish: the after-submit outcomes (DEFERRED 79), checked top to
 * bottom, with "Everyone else" (today's single setup) always last. Picks,
 * orders, names and conditions live here; what the picked one shows or opens
 * is edited by the design panel's own After submit controls below it.
 *
 * Owns no data. Emits `outcomeselect` { id } and `outcomeschange`
 * { outcomes, activeId }. ol- prefixed classes (LEX leak rule).
 */
export default class FinalOutcomeList extends LightningElement {
    /** `settings.completion`. */
    @api completion;
    /** The picked outcome's id, or 'else'. */
    @api activeId = EVERYONE_ELSE;
    /** The questions a condition may read: [{ id, label }]. */
    @api sources = [];
    /** Map(id → { type, inputType, options… }), as the rule editor takes it. */
    @api sourceIndex;

    _focusNext = null;

    renderedCallback() {
        if (!this._focusNext) return;
        const { id, part } = this._focusNext;
        this._focusNext = null;
        const all = [...this.template.querySelectorAll(part)];
        const target = id ? all.find((n) => n.dataset.id === id) : all[0];
        target?.focus();
    }

    get outcomes() {
        return outcomesOf(this.completion);
    }

    get hasOutcomes() {
        return this.outcomes.length > 0;
    }

    get help() {
        return this.hasOutcomes
            ? 'Checked from the top. The first one that matches is used.'
            : 'Show a different message, or send people somewhere else, depending on their answers.';
    }

    get active() {
        return this.outcomes.find((o) => o.id === this.activeId);
    }

    get editingName() {
        const at = this.outcomes.findIndex((o) => o.id === this.activeId);
        return at < 0 ? 'Everyone else' : outcomeName(this.outcomes[at], at);
    }

    get dialogLabel() {
        return `Conditions for ${this.editingName}`;
    }

    get rows() {
        const outcomes = this.outcomes;
        const labels = new Map(
            (this.sources || []).map((s) => [s.id, s.label])
        );
        const types = new Map();
        this.sourceIndex?.forEach?.((meta, id) =>
            types.set(id, meta?.type === 'yesNo' ? meta : meta?.inputType)
        );
        const offered = new Set(labels.keys());
        const row = (id, setup) => {
            const on = id === this.activeId;
            const address = redirectAddress(setup);
            return {
                key: id,
                id,
                rowClass: on ? 'ol-row ol-row--on' : 'ol-row',
                current: on ? 'true' : undefined,
                goes: address ? `Opens ${address}` : ''
            };
        };
        return [
            ...outcomes.map((o, i) => {
                const name = outcomeName(o, i);
                return {
                    ...row(o.id, o),
                    number: i + 1,
                    name,
                    when: rulesOf(o).length
                        ? describeConditions(o.when, labels, types)
                        : '', // the problem line says so
                    problem: outcomeProblem(o, offered),
                    movable: true,
                    first: i === 0,
                    last: i === outcomes.length - 1,
                    upLabel: `Move ${name} up`,
                    downLabel: `Move ${name} down`,
                    removeLabel: `Remove ${name}`
                };
            }),
            {
                ...row(EVERYONE_ELSE, this.completion),
                number: '',
                name: 'Everyone else',
                when: 'Used when nothing above matches',
                problem: '',
                movable: false
            }
        ];
    }

    _change(outcomes, activeId) {
        this.dispatchEvent(
            new CustomEvent('outcomeschange', {
                detail: { outcomes, activeId }
            })
        );
    }

    _patchActive(patch) {
        const id = this.activeId;
        this._change(
            this.outcomes.map((o) => (o.id === id ? { ...o, ...patch } : o)),
            id
        );
    }

    handlePick(event) {
        this.dispatchEvent(
            new CustomEvent('outcomeselect', {
                detail: { id: event.currentTarget.dataset.id }
            })
        );
    }

    handleAdd() {
        const bytes = crypto.getRandomValues(new Uint8Array(8));
        const id = `out_${[...bytes].map((b) => (b % 36).toString(36)).join('')}`;
        this._focusNext = { part: '.ol-input' };
        this._change(
            [...this.outcomes, { id, name: '', when: null, mode: 'screen' }],
            id
        );
    }

    handleMove(event) {
        const { id, move } = event.currentTarget.dataset;
        const next = [...this.outcomes];
        const from = next.findIndex((o) => o.id === id);
        const to = move === 'up' ? from - 1 : from + 1;
        if (from < 0 || to < 0 || to >= next.length) return;
        next.splice(to, 0, next.splice(from, 1)[0]);
        // the button that was pressed may now be disabled: stay on the row
        this._focusNext = { id, part: '.ol-pick' };
        this._change(next, this.activeId);
    }

    handleRemove(event) {
        const { id } = event.currentTarget.dataset;
        const at = this.outcomes.findIndex((o) => o.id === id);
        const next = this.outcomes.filter((o) => o.id !== id);
        const neighbour = next[Math.min(at, next.length - 1)];
        this._focusNext = neighbour
            ? { id: neighbour.id, part: '.ol-pick' }
            : { part: '.ol-add' };
        this._change(
            next,
            id === this.activeId ? EVERYONE_ELSE : this.activeId
        );
    }

    handleName(event) {
        this._patchActive({ name: String(event.target.value || '').trim() });
    }

    handleConditions(event) {
        const value = event.detail.value;
        // `action` belongs to Show/Hide rules; an outcome only has a "when"
        this._patchActive({
            when: value
                ? {
                      logic: value.logic || 'all',
                      customLogic: value.customLogic || null,
                      rules: value.rules
                  }
                : null
        });
    }
}
