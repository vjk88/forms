import { usesMappingSteps, usesAutofill, SURVEY } from 'c/finalFormTypes';
import { actionsOf, answerIndex } from 'c/finalMappingModel';
import { isAnswerable } from 'c/finalRepeatGroups';
import { previewChoices } from 'c/finalSampleAnswers';
import { yesNoChoices } from 'c/finalChoiceLook';
import {
    conditionType,
    visibilityDescriptions,
    describeCondition
} from 'c/finalConditionsSummary';

const topics = [
    [
        'visibility',
        'Show or hide a question',
        'visibility conditional logic skip branching display appear hide field dependent show if conditional question',
        'Choose the question that should appear or disappear.',
        'In Visibility, choose Show or Hide and set the conditions.',
        'Edit this rule',
        'checks testing formula'
    ],
    [
        'checks',
        'Add a check to an answer',
        'validate validation length range format compare email pattern required mandatory error invalid minimum maximum restrict',
        'To prevent blank answers, turn on Required in the question’s properties.',
        'For other rules, choose a check and write the error message.',
        'Edit checks',
        'visibility testing mapping'
    ],
    [
        'mapping',
        'Save answers into Salesforce',
        'mapping save record create find contact case update field link Salesforce destination where stored database',
        'Open Mapping and pick the record to create or find.',
        'Connect each field to an answer. Review what happens on a match.',
        'Open Mapping',
        'autofill testing publish'
    ],
    [
        'autofill',
        'Fill answers from a record',
        'prefill autofill default link source populate prepopulate existing data',
        'Open Autofill and pick a source.',
        'Connect its fields to questions and choose when to fill them.',
        'Open Autofill',
        'mapping visibility testing'
    ],
    [
        'formula',
        'Work out an answer',
        'calculate calculated formula price score total math sum multiply',
        'Choose a calculated answer or add one.',
        'Use question names to write the formula and choose how to display it.',
        'Show calculation',
        'testing visibility checks'
    ],
    [
        'testing',
        'Test your rules',
        'preview sample test hidden simulate try restart example dummy data troubleshoot',
        'Fill sample answers in Build. Your own answers stay in place.',
        'Turn on Explain hidden questions and change an answer.',
        'Show preview controls',
        'visibility checks publish'
    ],
    [
        'publish',
        'Publish and share',
        'link URL public site guest signed in release activate website share link',
        'Test the draft, then review the Publish dialog.',
        'Confirm only when you want to make this version live.',
        'Review Publish',
        'testing mapping translate'
    ],
    [
        'translate',
        'Translate your form',
        'language translation locale multilingual localization',
        'Open Translate and choose a language.',
        'Translate the questions and buttons.',
        'Choose a language',
        'testing publish visibility'
    ]
];

export function guides(type, query = '') {
    const direct = !usesMappingSteps(type);
    const q = query.trim().toLowerCase();
    return topics
        .filter(([id]) => id !== 'autofill' || usesAutofill(type))
        .map(([id, title, terms, first, second, action, related]) => {
            if (direct && id === 'mapping') {
                title = 'Save answers into Salesforce';
                first = 'Choose a field from the Fields list.';
                second =
                    'Check the note on the question to see which field it reads or saves.';
                action = 'Show field properties';
                terms += ' binding';
            }
            return {
                id,
                title,
                first,
                second,
                action,
                related: related.split(' '),
                terms
            };
        })
        .filter((g) => (g.title + ' ' + g.terms).toLowerCase().includes(q));
}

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
export function directFieldNote(spec, el, section, objectName, fieldName) {
    const key = el?.binding?.field;
    if (!key) return null;
    const obj =
        el.binding.object ||
        section?.repeat?.childObject ||
        spec?.form?.targetObject;
    const prefix = section?.repeat?.readOnly ? 'Read from ' : 'Saved to ';
    return (
        prefix +
        (objectName ? objectName(obj) : obj) +
        ' · ' +
        (fieldName ? fieldName(obj, key) : key)
    );
}

export function mappingSummary(spec) {
    const steps = actionsOf(spec);
    const pairs = new Set();
    for (const step of steps) {
        for (const f of step.fields || []) {
            if (
                f.field &&
                ((f.source?.kind === 'answer' && f.source.elementKey) ||
                    (f.source?.kind === 'recordRef' && f.source.ref))
            )
                pairs.add(step.id + '|' + f.field);
        }
    }
    if (!steps.length)
        return (
            (spec.form?.type === SURVEY ? 'Responses' : 'Submissions') +
            ' keep the answers. Add a step to save fields on a Salesforce record.'
        );
    return (
        steps.map((s) => s.object || 'Choose an object').join(' → ') +
        ' · ' +
        pairs.size +
        (pairs.size === 1 ? ' field' : ' fields') +
        ' connected to answers or links'
    );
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
                  : 'Unavailable';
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
