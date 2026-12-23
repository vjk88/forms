import { usesMappingSteps, usesAutofill } from 'c/finalFormTypes';
import { actionsOf, answerIndex } from 'c/finalMappingModel';
import { isAnswerable } from 'c/finalRepeatGroups';
import { previewChoices } from 'c/finalSampleAnswers';
import { yesNoChoices } from 'c/finalChoiceLook';
import {
    conditionType,
    visibilityDescriptions,
    describeCondition
} from 'c/finalConditionsSummary';

// Steps name the controls as Studio labels them. Renaming a control in
// Studio means changing its step here.
const topics = [
    {
        id: 'visibility',
        title: 'Show or hide a question',
        terms: 'visibility conditional logic skip branching display appear hide field dependent show if conditional question',
        first: 'In Structure, click the question you want to show or hide.',
        second: 'In its properties, under Visibility, click Add conditions. Choose Show or Hide, set the conditions and click Apply conditions.',
        action: 'Edit this rule',
        related: ['checks', 'testing', 'formula']
    },
    {
        id: 'checks',
        title: 'Add a check to an answer',
        terms: 'validate validation length range format compare email pattern required mandatory error invalid minimum maximum restrict',
        first: 'In Structure, click the question. To prevent blank answers, turn on Required in its properties.',
        second: 'For other rules, go to Checks, click Add check and write the error message.',
        action: 'Edit checks',
        related: ['visibility', 'testing', 'mapping']
    },
    {
        id: 'mapping',
        title: 'Save answers into Salesforce',
        terms: 'mapping save record create find contact case update field link Salesforce destination where stored database',
        first: 'In the tools, click Mapping and open the mapping screen.',
        second: 'Add a record, then connect its fields to answers. If it can find an existing record, choose what happens on a match.',
        action: 'Open Mapping',
        related: ['autofill', 'testing', 'publish']
    },
    {
        id: 'autofill',
        title: 'Fill answers from a record',
        terms: 'prefill autofill default link source populate prepopulate existing data',
        first: 'In the tools, click Autofill, then Add rule.',
        second: 'Under Fill from, choose where the answers come from. Then match its fields to your questions.',
        action: 'Open Autofill',
        related: ['mapping', 'visibility', 'testing']
    },
    {
        id: 'formula',
        title: 'Work out an answer',
        terms: 'calculate calculated formula price score total math sum multiply',
        first: 'In the tools, click Fields and add Calculated.',
        second: 'In its properties, click Edit formula. Use Insert question to add answers to the formula.',
        action: 'Show calculation',
        related: ['testing', 'visibility', 'checks']
    },
    {
        id: 'testing',
        title: 'Test your rules',
        terms: 'preview sample test hidden simulate try restart example dummy data troubleshoot',
        first: 'Above the preview, click Fill sample answers. Anything you typed stays.',
        second: 'Turn on Explain hidden questions, then change an answer and watch what appears.',
        action: 'Show preview controls',
        related: ['visibility', 'checks', 'publish']
    },
    {
        id: 'publish',
        title: 'Publish and share',
        terms: 'link URL public site guest signed in release activate website share link',
        first: 'Test the draft, then click Publish at the top.',
        second: 'Read any warnings, then confirm to make this version live.',
        action: 'Review Publish',
        related: ['testing', 'emails', 'translate']
    },
    {
        id: 'emails',
        title: 'Send emails about responses',
        terms: 'email notify notification confirmation confirm copy receipt alert team recipient message respondent',
        first: 'At the top, click the gear for Form settings, then Emails.',
        second: 'Under Tell my team, add the people to email about each new response.',
        action: 'Open Emails',
        related: ['publish', 'mapping', 'testing']
    },
    {
        id: 'translate',
        title: 'Translate your form',
        terms: 'language translation locale multilingual localization',
        first: 'At the top, click Translate, then Add a language.',
        second: 'Translate the questions and buttons.',
        action: 'Choose a language',
        related: ['testing', 'publish', 'visibility']
    }
];

export function guides(type, query = '') {
    const direct = !usesMappingSteps(type);
    const q = query.trim().toLowerCase();
    const inTitle = (g) => g.title.toLowerCase().includes(q);
    const found = topics
        .filter(({ id }) => id !== 'autofill' || usesAutofill(type))
        .map((topic) => {
            if (!direct) return topic;
            if (topic.id === 'mapping')
                return {
                    ...topic,
                    first: 'In the tools, click Fields and add a field.',
                    second: 'In Structure, the note on each question says which field it reads or saves.',
                    action: 'Show field properties',
                    terms: topic.terms + ' binding'
                };
            if (topic.id === 'formula')
                return {
                    ...topic,
                    first: 'In the tools, click Blocks and add Calculated.'
                };
            return topic;
        })
        .filter((g) => inTitle(g) || g.terms.toLowerCase().includes(q));
    // "email" is also a check: the guide named after it comes first.
    return q
        ? [...found.filter(inTitle), ...found.filter((g) => !inTitle(g))]
        : found;
}

/** An API name as words, for places without the Salesforce label at hand. */
export const human = (key) =>
    (key || '')
        .replace(/__c$/, '')
        .replace(/_/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/^./, (c) => c.toUpperCase());

export function questions(spec) {
    return (spec?.pages || []).flatMap((page) =>
        (page.sections || []).flatMap((section) =>
            (section.elements || [])
                .filter(isAnswerable)
                .map((el) => ({ el, section, page }))
        )
    );
}
const checks = (el) => el?.validation?.some((v) => v.type !== 'required');
export function suggested(spec, selected, tool) {
    const el = questions(spec).find((x) => x.el.id === selected)?.el;
    if (tool === 'translate') return 'translate';
    if (tool === 'mapping' || tool === 'autofill' || tool === 'testing')
        return tool;
    if (el?.visibility?.rules?.length) return 'visibility';
    if (checks(el)) return 'checks';
    if (el?.type === 'formula') return 'formula';
    return 'visibility';
}

export function exampleFor(spec, selected, id) {
    const all = questions(spec);
    const eligible = all.filter(({ el }) => {
        if (id === 'checks')
            return el.type === 'field' && el.config?.inputType !== 'address';
        if (id === 'formula') return el.type === 'formula';
        if (id === 'mapping' && !usesMappingSteps(spec?.form?.type))
            return el.type === 'field';
        return !(el.type === 'formula' && el.config?.showOnForm === false);
    });
    const selectedRow = eligible.find((x) => x.el.id === selected);
    if (selectedRow) return selectedRow;
    const index = id === 'mapping' ? answerIndex(spec) : null;
    return (
        eligible.find(({ el }) => {
            if (id === 'checks') return checks(el);
            if (id === 'mapping') return el.binding?.field || index.has(el.id);
            if (id === 'formula') return true;
            return el.visibility?.rules?.length;
        }) || eligible[0]
    );
}

// Direct bindings in related lists point to the child, even when an older
// binding carries only a field name. A read-only list never submits rows.
export function directFieldNote(
    spec,
    el,
    section,
    objectName = human,
    fieldName = (obj, key) => human(key)
) {
    const key = el?.binding?.field;
    if (!key) return null;
    const obj =
        el.binding.object ||
        section?.repeat?.childObject ||
        spec?.form?.targetObject;
    const prefix = section?.repeat?.readOnly ? 'Read from ' : 'Saved to ';
    return prefix + objectName(obj) + ' · ' + fieldName(obj, key);
}

const article = (name) => (/^[aeiou]/i.test(name) ? 'an ' : 'a ') + name;

/** What happens on submit, one line per step. A field counts once per step,
 *  and only when an answer or an earlier record fills it. */
export function mappingSteps(spec, objectName = human) {
    return actionsOf(spec).map((step, i) => {
        const fields = new Set();
        for (const f of step.fields || []) {
            if (
                f.field &&
                ((f.source?.kind === 'answer' && f.source.elementKey) ||
                    (f.source?.kind === 'recordRef' && f.source.ref))
            )
                fields.add(f.field);
        }
        const what = step.object
            ? article(objectName(step.object))
            : 'a record (no object chosen yet)';
        let text = 'Creates ' + what;
        if (step.operation === 'findOrCreate')
            text =
                'Finds ' +
                what +
                (step.match?.onMatch === 'update' ? ' and updates it' : '') +
                ', or creates one';
        return {
            key: String(i),
            text: i + 1 + '. ' + text,
            status:
                fields.size +
                (fields.size === 1 ? ' field' : ' fields') +
                ' connected'
        };
    });
}

export function mappingTarget(spec, id) {
    const use = answerIndex(spec).get(id)?.[0];
    return (
        use && {
            actionId: use.actionId,
            field: use.field,
            section: use.use === 'filter' ? 'filter' : null
        }
    );
}

export function description(spec, row, state) {
    if (!row) return {};
    const { el, section, page } = row;
    const labels = new Map(),
        types = new Map();
    for (const { el: q } of questions(spec)) {
        labels.set(q.id, q.label || q.type);
        types.set(q.id, conditionType(q));
    }
    const v = el.visibility;
    const rules = (v?.rules || []).map((r, i) => {
        const source = r.source || '';
        const record = source.startsWith('record:');
        const user = source.startsWith('user:');
        if (record || user)
            labels.set(
                source,
                (user ? 'Current user · ' : '') +
                    source.slice(source.indexOf(':') + 1)
            );
        const result = state?.results?.[i];
        let status =
            result === true
                ? 'Met'
                : result === false
                  ? 'Not met'
                  : state
                    ? 'Unavailable'
                    : 'Waiting for the preview';
        if (result === 'unknown' && record)
            status = 'No record is available in this preview.';
        if (result === 'unknown' && user)
            status = 'Current user details are unavailable.';
        return {
            key: String(i),
            text: describeCondition(r, labels, types),
            status
        };
    });
    const reasons = visibilityDescriptions(spec);
    const parent =
        state?.parent === page.id
            ? page
            : state?.parent === section.id
              ? section
              : null;
    return {
        rules,
        summary: reasons[el.id],
        parent:
            parent &&
            (parent.name || parent.title || 'Parent') +
                ' is hidden. ' +
                (reasons[parent.id] || '')
    };
}

// Choices carry the value from the spec. The button sends only an index,
// so false and zero can never turn into the strings "false" and "0".
export function controlFor(spec, row, id, state) {
    if (!row || row.section.repeat || !state || state.id !== row.el.id)
        return null;
    const rule = row.el.visibility?.rules;
    if (id === 'visibility' && rule?.length !== 1) return null;
    if (id === 'checks' && !checks(row.el)) return null;
    const source = id === 'checks' ? row.el.id : rule[0].source;
    const q = questions(spec).find((x) => x.el.id === source);
    if (!q || q.section.repeat || !state.editable) return null;
    const el = q.el,
        c = el.config || {};
    const type = c.inputType || el.render?.inputType || 'text';
    const choices = previewChoices(el, spec.settings?.fieldDefaults);
    let options = [];
    const checkbox = el.type === 'field' && type === 'checkbox';
    if (el.type === 'yesNo') options = yesNoChoices(c);
    else if (checkbox)
        options = [
            { label: 'Ticked', value: true },
            { label: 'Unticked', value: false }
        ];
    else if (choices) {
        // The guide buttons set one scalar. Let Preview own list inputs.
        if (choices.multi || !choices.options.length) return null;
        options = choices.options;
    } else if (
        el.type !== 'field' ||
        ![
            'text',
            'email',
            'textarea',
            'phone',
            'url',
            'number',
            'currency',
            'percent',
            'date'
        ].includes(type)
    )
        return null;
    return {
        source,
        label: el.label || 'Answer',
        // Mirror the engine's equality semantics only. Blank checks and
        // unanswered Yes/No inputs must continue to show no answer.
        defaultUnticked:
            checkbox &&
            id === 'visibility' &&
            ['equals', 'notEquals'].includes(rule[0].operator),
        options,
        inputType: ['number', 'currency', 'percent'].includes(type)
            ? 'number'
            : type === 'date'
              ? 'date'
              : 'text'
    };
}
