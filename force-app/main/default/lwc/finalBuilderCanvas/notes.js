import { actionsOf, answerIndex } from 'c/finalMappingModel';
import { visibilityDescriptions } from 'c/finalConditionsSummary';
import { usesMappingSteps, SURVEY } from 'c/finalFormTypes';

const human = (key) =>
    (key || '')
        .replace(/__c$/, '')
        .replace(/_/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/^./, (c) => c.toUpperCase());

function checkText(v) {
    if (v.preset === 'length') {
        if (v.minLen && v.maxLen)
            return v.minLen + '–' + v.maxLen + ' characters';
        return v.minLen
            ? 'at least ' + v.minLen + ' characters'
            : 'up to ' + v.maxLen + ' characters';
    }
    if (v.type === 'range') {
        if (v.min != null && v.max != null) return v.min + ' to ' + v.max;
        if (v.min != null) return 'at least ' + v.min;
        if (v.max != null) return 'at most ' + v.max;
    }
    return (
        {
            email: 'email format',
            phone: 'phone format',
            url: 'web address',
            match: 'match another answer'
        }[v.preset] ||
        v.message ||
        human(v.type)
    );
}

export function cardType(el) {
    return human(
        el.config?.inputType ||
            el.render?.inputType ||
            (el.type === 'field' ? 'Text' : el.type)
    );
}

// Index once for the page. The modal edits a copy, so these reflect only
// applied changes even when one answer feeds several different steps.
export function cardNotes(spec, objects = {}, fields = {}) {
    const type = spec?.form?.type;
    const uses = answerIndex(spec);
    const actions = new Map(actionsOf(spec).map((a) => [a.id, a]));
    const rules = visibilityDescriptions(spec);
    const objectName = (k) => objects[k] || human(k);
    const fieldName = (obj, key) => fields[obj]?.[key]?.label || human(key);
    return (el, question = false) => {
        const result = [];
        const add = (category, label, more = {}) =>
            result.push({ category, label, ...more, index: result.length });
        if (question && usesMappingSteps(type)) {
            for (const u of uses.get(el.id) || []) {
                const step = actions.get(u.actionId);
                const obj = objectName(u.object);
                const target = { actionId: u.actionId };
                if (u.use === 'filter') {
                    add('mapping', 'Used to find ' + obj, {
                        ...target,
                        section: 'filter'
                    });
                    continue;
                }
                const find = step.operation === 'findOrCreate';
                if (find && !step.match?.onMatch) {
                    add('mapping', 'Decide what happens on a match · ' + obj, {
                        ...target,
                        section: 'If one is found'
                    });
                    continue;
                }
                const field = step.fields?.find((f) => f.field === u.field);
                const onlyNew =
                    find &&
                    !(
                        step.match?.onMatch === 'update' &&
                        field?.writeOnMatch === true
                    );
                const prefix = u.use === 'link' ? 'Linked to ' : 'Saved to ';
                add(
                    'mapping',
                    prefix +
                        (onlyNew ? 'new ' : '') +
                        obj +
                        ' · ' +
                        fieldName(u.object, u.field),
                    { ...target, field: u.field }
                );
            }
            if (!result.length) {
                const store = type === SURVEY ? 'Response' : 'Submission';
                add('storage', store + ' only', {
                    hint:
                        'Kept in this ' +
                        store.toLowerCase() +
                        '. Open Mapping to save it to a Salesforce field.'
                });
            }
        } else if (question && el.type === 'field') {
            const obj = el.binding?.object || spec?.form?.targetObject;
            const key = el.binding?.field;
            add(
                'binding',
                key
                    ? 'Saved to ' +
                          objectName(obj) +
                          ' · ' +
                          fieldName(obj, key)
                    : 'No field selected'
            );
        }
        if (rules[el.id])
            add(
                'visibility',
                rules[el.id]
                    .replace(/^Show when/, 'Shows when')
                    .replace(/^Hide when/, 'Hides when')
            );
        const checks = (el.validation || []).filter(
            (v) => v.type !== 'required'
        );
        if (checks.length)
            add('checks', 'Check: ' + checks.map(checkText).join(' · '));
        return result;
    };
}
