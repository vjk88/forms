import { LightningElement, api } from 'lwc';
import {
    guides,
    exampleFor,
    controlFor,
    description,
    directFieldNote,
    mappingSummary,
    mappingTarget
} from 'c/finalNosyGuides';
import { usesMappingSteps } from 'c/finalFormTypes';

export default class FinalNosyPanel extends LightningElement {
    @api spec;
    @api topic;
    @api selected;
    @api values;
    @api logicIndex = [];
    @api canPublish = false;
    all = false;
    query = '';
    draft;
    inputKey;
    trialError;
    get type() {
        return this.spec?.form?.type;
    }
    get topics() {
        return guides(this.type, this.query);
    }
    get context() {
        return !this.all;
    }
    get empty() {
        return !this.topics.length;
    }
    get current() {
        return (
            guides(this.type).find((g) => g.id === this.topic) ||
            guides(this.type)[0]
        );
    }
    get related() {
        const list = guides(this.type);
        return this.current.related
            .map((id) => list.find((g) => g.id === id))
            .filter(Boolean);
    }
    get example() {
        return exampleFor(this.spec, this.selected, this.topic);
    }
    get state() {
        const help = this.values?.help;
        return help?.id === this.example?.el.id ? help : null;
    }
    get control() {
        return controlFor(this.spec, this.example, this.topic, this.state);
    }
    get key() {
        return [this.topic, this.example?.el.id, this.control?.source].join(
            '|'
        );
    }
    get value() {
        return this.inputKey === this.key ? this.draft : undefined;
    }
    get models() {
        return [
            {
                ...this.model,
                key: this.topic + '-' + (this.example?.el.id || 'empty')
            }
        ];
    }
    get model() {
        const topic = this.topic;
        const row = this.example;
        const el = row?.el;
        const name = el?.label || el?.type;
        const v = topic === 'visibility',
            check = topic === 'checks';
        const control = (v || check) && this.control;
        const state = this.state;
        const action = this.current.action;
        const m = {
            action,
            conditions: [],
            last: 'Review your changes in Preview.'
        };
        if (v || check) {
            m.title = name || 'Start with a question';
            if (!row) {
                m.summary =
                    'Add a question first. Then return here to choose a rule.';
                m.action = 'Show available questions';
                return m;
            }
            const hasRule = v
                ? el.visibility?.rules?.length
                : el.validation?.some((c) => c.type !== 'required');
            if (!hasRule) {
                m.summary = v
                    ? 'This question has no visibility rule yet.'
                    : 'This question has no extra checks yet.';
                m.action = v ? 'Add a visibility rule' : 'Add a check';
                return m;
            }
            const d = description(this.spec, row, state);
            m.summary = v
                ? d.summary
                : 'Try an answer here before changing the preview.';
            if (v && state && !state.repeated) {
                m.status = state.hidden ? 'Hidden' : 'Visible';
                m.title = !name.includes('?')
                    ? 'Why is ' + name + ' ' + m.status.toLowerCase() + '?'
                    : name;
            }
            m.reason = d.parent;
            if (state?.repeated) {
                m.reason =
                    'This depends on a repeat entry. Try it in the specific entry in Preview.';
            } else if (check && state?.hidden) {
                m.summary =
                    'This question is hidden. Show it in Preview to test its checks.';
                m.reason = d.parent || d.summary;
                m.last = 'Try an answer that makes this question appear.';
                return m;
            } else if (v && !control) {
                m.conditions = d.rules;
                m.verdict =
                    state?.combined === 'unknown'
                        ? 'Combined result unavailable'
                        : state?.combined === true
                          ? 'Combined conditions met'
                          : 'Combined conditions not met';
                m.last =
                    'Review the conditions below, then test them in Preview.';
            } else if (check && !control) {
                m.reason =
                    d.parent ||
                    state?.check ||
                    'Use this question in Preview to test the check.';
            }
            if (control) {
                const raw = this.values?.answers?.[control.source];
                const current =
                    control.defaultUnticked && (raw == null || raw === '')
                        ? false
                        : raw;
                const options = control.options;
                if (v && options.length) {
                    const expected = el.visibility.rules[0].value;
                    const option = options.find(
                        (o) => String(o.value) === String(expected)
                    );
                    if (option && m.summary)
                        m.summary = m.summary.replace(
                            '“' + expected + '”',
                            () => '“' + option.label + '”'
                        );
                }
                const picked = options.find((o) => o.value === current);
                m.source = control.label;
                m.answer =
                    picked?.label ??
                    (current == null || current === ''
                        ? 'No answer'
                        : String(current));
                m.choices = options.map((o, index) => ({
                    index,
                    label: o.label || String(o.value),
                    active: o.value === current
                }));
                m.input = !options.length;
                m.inputType = control.inputType;
                m.last = m.input
                    ? 'Type an answer below. Choose Try in preview to apply it.'
                    : options.length === 2
                      ? 'Try both answers below.'
                      : 'Choose an answer below.';
                if (check) {
                    const pending = this.value;
                    if (!m.input || pending === undefined)
                        m.message = state?.check;
                    else if (state?.trial?.value === pending)
                        m.message = state.trial.check;
                }
                if (this.trialError?.key === this.key)
                    m.message = this.trialError.message;
            }
        } else if (topic === 'mapping') {
            const direct = !usesMappingSteps(this.type);
            m.title = direct ? name || 'Choose a field' : 'Where answers go';
            m.summary = direct
                ? directFieldNote(this.spec, el, row?.section) ||
                  'Add a Salesforce field in Fields.'
                : mappingSummary(this.spec);
            if (direct && !el) m.action = 'Show Fields';
            if (!direct)
                m.last = 'Choose Done to apply Mapping changes to the draft.';
            else if (row?.section.repeat?.readOnly)
                m.last =
                    'This list shows existing records on a record page. It is read-only.';
            else m.last = 'Test the field in Preview.';
        } else if (topic === 'testing') {
            const vis = this.logicIndex.filter(
                (r) => r.category === 'visibility'
            ).length;
            const checks = this.logicIndex.length - vis;
            m.title = 'Rules on this form';
            m.summary =
                vis +
                ' visibility ' +
                (vis === 1 ? 'rule' : 'rules') +
                ' · ' +
                checks +
                ' ' +
                (checks === 1 ? 'question' : 'questions') +
                ' with checks';
            m.last = 'Restart preview to return to the starting answers.';
        } else if (topic === 'formula') {
            m.title = name || 'No calculation yet';
            const result = this.values?.calculated?.[el?.id];
            m.summary = !el
                ? 'Add a calculated answer to work out a total or score.'
                : result?.value != null
                  ? 'Current result · ' + result.value
                  : 'Try changing an input in Preview to see the result.';
            if (!el) m.action = 'Find calculated answer';
        } else if (topic === 'autofill') {
            const rules = this.spec.settings?.prefill?.autofillRules || [];
            const source =
                rules.find((r) => r.mappings?.some((a) => a.to === el?.id)) ||
                rules[0];
            m.title =
                source?.name ||
                (source ? 'Autofill source' : 'No Autofill source yet');
            m.summary = source
                ? (source.mappings?.length || 0) +
                  ' connected questions. ' +
                  (source.enabled ? 'Enabled.' : 'Turn this rule on to use it.')
                : 'Add a source to start with answers from a record.';
            m.last = 'Review the source and its field connections.';
        } else if (topic === 'publish') {
            m.title = this.spec.form?.name || 'Your draft';
            m.summary = this.canPublish
                ? 'Opening the dialog leaves the decision to you.'
                : 'Publish is unavailable. Check the draft status in Studio.';
            m.disabled = !this.canPublish;
            m.last = 'Use Share to get the link for your audience.';
        } else {
            m.title = 'Translations';
            m.summary =
                'Choose a language to see which questions still need translations.';
            m.last = 'Preview the form in that language.';
        }
        return m;
    }
    fire(name, detail = {}) {
        this.dispatchEvent(new CustomEvent(name, { detail }));
    }
    @api focusGuide() {
        this.template
            .querySelector(this.all ? 'input[type=search]' : '.ny-heading')
            ?.focus();
    }
    @api showResult(message) {
        this.trialError = { key: this.key, message };
    }
    showAll() {
        this.all = true;
        this.query = '';
        Promise.resolve().then(() => this.focusGuide());
    }
    search(e) {
        this.query = e.target.value;
    }
    guide(e) {
        this.all = false;
        this.query = '';
        this.trialError = null;
        this.inputKey = null;
        this.fire('guide', { id: e.currentTarget.dataset.id });
        Promise.resolve().then(() => this.focusGuide());
    }
    close() {
        this.fire('closeguide');
    }
    show() {
        const id = this.example?.el.id;
        this.fire('showguide', {
            topic: this.topic,
            id,
            mapping:
                this.topic === 'mapping' ? mappingTarget(this.spec, id) : null
        });
    }
    change(e) {
        this.trialError = null;
        const raw = e.target.value;
        this.draft =
            e.target.type === 'number' && raw !== '' ? Number(raw) : raw;
        this.inputKey = this.key;
        if (this.topic === 'checks')
            this.fire('trycheck', {
                id: this.example.el.id,
                value: this.draft
            });
    }
    apply(e) {
        const c = this.control;
        if (!c) return;
        const index = e.currentTarget.dataset.choice;
        const value =
            index === undefined ? this.value : c.options[Number(index)]?.value;
        if (value === undefined) return;
        this.trialError = null;
        this.fire('tryanswer', {
            id: this.example.el.id,
            source: c.source,
            value
        });
        this.inputKey = null;
    }
    get noValue() {
        return this.value === undefined;
    }
}
