import { LightningElement, api } from 'lwc';
import LOCALE from '@salesforce/i18n/locale';
import CURRENCY from '@salesforce/i18n/currency';
import listCreatableObjects from '@salesforce/apex/FinalMappingController.listCreatableObjects';
import {
    guides,
    exampleFor,
    firstStep,
    controlFor,
    description,
    directFieldNote,
    human,
    mappingSteps,
    mappingTarget,
    isTextGuide,
    isScored,
    questions,
    textUses
} from 'c/finalNosyGuides';
import { usesMappingSteps, SURVEY } from 'c/finalFormTypes';
import { formatResult } from 'c/finalFormulaEngine';
import { emailsStatus } from 'c/finalFormEmails';
import { listBuiltinThemes } from 'c/finalThemeCatalog';
import { layoutCardName } from 'c/finalGalleryPicker';

const EMAILS = {
    Off: 'No emails are set up yet.',
    Team: 'Your team is emailed about new responses.',
    Copies: 'Respondents can ask for a copy of their answers.',
    'Team and copies':
        'Your team is emailed about new responses, and respondents can ask for a copy.'
};

/** A calculated answer as the form shows it ('' while it is blank). */
function shownResult(el, result) {
    if (el.config?.resultType === 'checkbox' && result?.status === 'value')
        return result.value ? 'Ticked' : 'Not ticked';
    return formatResult(result, {
        resultType: el.config?.resultType,
        decimals: el.config?.decimals,
        currencyCode: el.render?.currencyCode || CURRENCY,
        locale: LOCALE
    });
}

export default class FinalNosyPanel extends LightningElement {
    @api spec;
    @api topic;
    /** Where the person is: 'build', 'design' or 'translate'. */
    @api mode = 'build';
    @api selected;
    @api values;
    @api logicIndex = [];
    /** What Insert answer offers (c/finalTextAnswers answerQuestions). */
    @api textQuestions = [];
    @api canPublish = false;
    all = false;
    query = '';
    draft;
    inputKey;
    trialError;
    objectLabels = new Map();
    _labelsAsked = false;
    /** Salesforce's own object names, asked for once, when Mapping needs them. */
    renderedCallback() {
        if (
            this._labelsAsked ||
            this.topic !== 'mapping' ||
            !usesMappingSteps(this.type)
        )
            return;
        this._labelsAsked = true;
        listCreatableObjects()
            .then((rows) => {
                this.objectLabels = new Map(
                    (rows || []).map((o) => [o.value, o.label])
                );
            })
            .catch(() => {
                // The API name as words is still readable.
            });
    }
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
    get first() {
        return firstStep(this.current, this.mode);
    }
    get related() {
        const list = guides(this.type);
        return this.current.related
            .map((id) => list.find((g) => g.id === id))
            .filter(Boolean);
    }
    get tips() {
        return (this.current.tips || []).map((text) => ({ text }));
    }
    get hasTips() {
        return this.tips.length > 0;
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
        const selected = el && el.id === this.selected;
        const m = {
            action,
            conditions: [],
            kicker: 'On this form',
            second: this.current.second,
            last: 'Check it in the preview.'
        };
        const aboutQuestion = () => {
            m.title = (selected ? 'Your question: ' : 'Question: ') + name;
            m.kicker = selected
                ? 'The question you selected'
                : 'An example from this form';
        };
        if (v || check) {
            if (!row) {
                m.title = 'Start with a question';
                m.summary =
                    'Add a question first. Then return here to choose a rule.';
                m.action = 'Show available questions';
                return m;
            }
            aboutQuestion();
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
            // The button in Visibility changes its name once there is a rule.
            if (v)
                m.second = m.second.replace(
                    'Add conditions',
                    'Edit conditions'
                );
            // Translate has no form preview for the answers to come from.
            const d = description(
                this.spec,
                row,
                state,
                this.mode === 'translate' && 'Open Build to see this'
            );
            m.summary = v
                ? d.summary
                : 'Type an answer to see whether it passes.';
            if (v && state && !state.repeated) {
                m.status = state.hidden ? 'Hidden' : 'Visible';
                if (!name.includes('?'))
                    m.title =
                        'Why is ' + name + ' ' + m.status.toLowerCase() + '?';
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
                m.verdict = state && this.verdict(state, el.visibility.logic);
                m.last =
                    'Read the conditions below, then try them in the preview.';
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
                    ? 'Type an answer below. Click Try in preview to use it in the form.'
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
            if (direct) {
                m.title = 'Choose a field';
                if (el) aboutQuestion();
                m.summary =
                    directFieldNote(this.spec, el, row?.section) ||
                    'Add a Salesforce field in Fields.';
            } else {
                m.conditions = mappingSteps(
                    this.spec,
                    (key) => this.objectLabels.get(key) || human(key)
                );
                m.title = 'Where answers go';
                m.summary =
                    (this.type === SURVEY ? 'Responses' : 'Submissions') +
                    ' keep the answers. ' +
                    (m.conditions.length
                        ? 'Each time someone submits, this form also:'
                        : 'Add a record to send them into Salesforce too.');
            }
            if (direct && !el) m.action = 'Show Fields';
            if (!direct) m.last = 'Click Done to keep your mapping changes.';
            else if (row?.section.repeat?.readOnly)
                m.last =
                    'This list shows existing records on a record page. It is read-only.';
            else m.last = 'Try the field in the preview.';
        } else if (isTextGuide(topic)) {
            const record = topic === 'textRecord';
            m.conditions = textUses(this.spec, topic, this.textQuestions);
            const none = !m.conditions.length;
            if (record) {
                m.title = none
                    ? 'No record details in your text yet'
                    : 'Text that shows record details';
                m.last =
                    'The preview shows the backup words. To see real details, open the form from a personal link.';
            } else {
                m.title = none
                    ? 'No answers in your text yet'
                    : 'Text that shows answers';
                m.last =
                    'Answer that question in the preview and watch the text change.';
            }
            if (none)
                m.summary = record
                    ? 'Greet people by name, or show details Salesforce already has.'
                    : 'Use what people type, such as “Thanks, {First name|there}!”';
            if (!el) m.action = 'Find Display text';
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
            m.last =
                'Click Restart preview to go back to the starting answers.';
            if (!this.logicIndex.length) {
                m.title = 'No rules to test yet';
                m.summary =
                    'Show a question only when it’s needed, or check an answer as people type.';
                m.action = 'Add your first rule';
                m.opens = 'visibility';
            }
        } else if (topic === 'formula') {
            m.title = 'No calculation yet';
            m.summary = 'Add a calculated answer to work out a total or score.';
            if (el) {
                aboutQuestion();
                const shown = shownResult(el, this.values?.calculated?.[el.id]);
                m.summary = shown
                    ? 'Result in the preview: ' + shown
                    : 'Answer the questions it uses in the preview to see the result.';
            }
            if (!el) m.action = 'Find calculated answer';
        } else if (topic === 'autofill') {
            const rules = this.spec.settings?.prefill?.autofillRules || [];
            const source =
                rules.find((r) => r.mappings?.some((a) => a.to === el?.id)) ||
                rules[0];
            const count = source?.mappings?.length || 0;
            m.title =
                source?.name ||
                (source ? 'Autofill rule' : 'No Autofill rule yet');
            m.summary = source
                ? 'Fills ' +
                  count +
                  (count === 1 ? ' question. ' : ' questions. ') +
                  (source.enabled
                      ? 'This rule is on.'
                      : 'This rule is off. Turn it on to use it.')
                : 'Add a rule so people don’t have to type what Salesforce already knows.';
            m.last =
                'Choose what happens when someone has already typed an answer, then click Apply.';
        } else if (topic === 'publish') {
            m.title = this.spec.form?.name || 'Your draft';
            m.summary = this.canPublish
                ? 'Nothing goes live until you confirm.'
                : 'Publish is unavailable. Check the draft status in Studio.';
            m.disabled = !this.canPublish;
            m.last =
                'If the form is public, Copy public link appears near the top once it’s live.';
        } else if (topic === 'results') {
            const scored = questions(this.spec).filter((q) => isScored(q.el));
            const tagged = scored.filter(
                (q) => q.el.analytics.topics?.length
            ).length;
            m.title = scored.length
                ? 'Scored questions'
                : 'No rating questions yet';
            m.summary = scored.length
                ? scored.length +
                  (scored.length === 1 ? ' question gets' : ' questions get') +
                  ' a score · ' +
                  tagged +
                  ' with a topic'
                : 'Add a rating, a scale or a 0 to 10 question to get scores.';
            if (!el) m.action = 'Show available questions';
            m.last =
                'Click Refresh. Use Survey and Submitted at the top to narrow it down.';
        } else if (topic === 'files') {
            m.title = 'No file question yet';
            m.summary =
                'Add File Upload to collect a résumé, a photo or any document.';
            if (el) {
                aboutQuestion();
                const { accept, multiple, maxSizeBytes } = el.config || {};
                m.summary =
                    'Takes ' +
                    (multiple === false ? 'one file' : 'several files') +
                    ' · ' +
                    (accept || 'any type') +
                    (maxSizeBytes
                        ? ' · up to ' +
                          Math.round((maxSizeBytes / 1048576) * 10) / 10 +
                          ' MB each'
                        : '');
            } else m.action = 'Find File Upload';
            m.last =
                'Publish, open the live form and send a real file to check it.';
        } else if (topic === 'look') {
            const { theme, layout } = this.spec;
            m.title =
                theme?.source === 'custom'
                    ? 'A theme your org saved'
                    : listBuiltinThemes().find((t) => t.key === theme?.name)
                          ?.name || 'No theme yet';
            const layoutName = layoutCardName(
                layout?.type || 'scroll',
                layout?.options?.paneFlow
            );
            m.summary =
                (layoutName ? 'Layout: ' + layoutName + '. ' : '') +
                (Object.keys(theme?.overrides || {}).length
                    ? 'You’ve changed some of the theme’s settings.'
                    : 'You haven’t changed any of the theme’s settings.');
            m.last =
                'Check it in the preview, on Desktop and on Mobile. People see it after you publish.';
        } else if (topic === 'emails') {
            m.title = 'Emails for this form';
            m.summary = EMAILS[emailsStatus(this.spec)];
            m.last =
                'To let respondents ask for a copy, turn on Offer “Email me a copy of my responses”.';
        } else {
            m.title = 'Translations';
            m.summary =
                'Choose a language to see which questions still need translations.';
            m.last = 'Check that language in the preview.';
        }
        return m;
    }
    verdict(state, logic) {
        if (state.combined === 'unknown')
            return 'The preview can’t tell whether this rule applies.';
        if (state.combined === true) return 'The conditions are true.';
        if (logic === 'any') return 'None of the conditions are true yet.';
        return logic === 'custom'
            ? 'The conditions aren’t true together yet.'
            : 'Not all conditions are true yet.';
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
        const topic = this.model.opens || this.topic;
        const id = exampleFor(this.spec, this.selected, topic)?.el.id;
        this.fire('showguide', {
            topic,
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
