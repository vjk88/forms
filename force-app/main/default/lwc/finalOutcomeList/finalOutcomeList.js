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
 * bottom, with "Everyone else" (today's single setup) always last. Picks and
 * adds; c/finalOutcomeEditor beside it edits the picked one.
 *
 * Owns no data. Emits `outcomeselect` { id } and `outcomeadd`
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
        const shown = (setup) => {
            const title = setup?.mode !== 'toast' && setup?.title;
            return title ? `Shows “${title}”` : '';
        };
        // a condition with no question yet has nothing to say; the problem
        // line asks for it
        const said = (o) => {
            const rules =
                o.when?.logic === 'custom'
                    ? rulesOf(o)
                    : rulesOf(o).filter((r) => r.source);
            return rules.length
                ? describeConditions({ ...o.when, rules }, labels, types)
                : '';
        };
        const row = (id, setup) => {
            const on = id === this.activeId;
            const address = redirectAddress(setup);
            return {
                key: id,
                id,
                rowClass: on ? 'ol-row ol-row--on' : 'ol-row',
                numClass:
                    id === EVERYONE_ELSE ? 'ol-num ol-num--else' : 'ol-num',
                current: on ? 'true' : undefined,
                goes: address ? `Opens ${address}` : shown(setup)
            };
        };
        return [
            ...outcomes.map((o, i) => {
                const name = outcomeName(o, i);
                return {
                    ...row(o.id, o),
                    number: i + 1,
                    name,
                    when: said(o),
                    problem: outcomeProblem(o, offered)
                };
            }),
            {
                ...row(EVERYONE_ELSE, this.completion),
                number: outcomes.length ? '–' : '',
                name: outcomes.length ? 'Everyone else' : 'Everyone',
                when: outcomes.length ? 'Used when nothing above matches' : '',
                problem: ''
            }
        ];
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
        this.dispatchEvent(
            new CustomEvent('outcomeadd', {
                detail: {
                    outcomes: [
                        ...this.outcomes,
                        {
                            id,
                            name: '',
                            // one empty condition, ready to fill in
                            when: {
                                logic: 'all',
                                customLogic: null,
                                rules: [
                                    {
                                        source: '',
                                        operator: 'equals',
                                        value: ''
                                    }
                                ]
                            },
                            mode: 'screen'
                        }
                    ],
                    activeId: id
                }
            })
        );
    }
}
