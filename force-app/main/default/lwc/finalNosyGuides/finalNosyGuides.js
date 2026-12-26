import {
    usesMappingSteps,
    usesAutofill,
    usesAnalytics,
    FORM,
    SURVEY,
    FREEFORM
} from 'c/finalFormTypes';
import { actionsOf, answerIndex } from 'c/finalMappingModel';
import { isAnswerable } from 'c/finalRepeatGroups';
import { previewChoices } from 'c/finalSampleAnswers';
import { yesNoChoices } from 'c/finalChoiceLook';
import {
    conditionType,
    visibilityDescriptions,
    describeCondition
} from 'c/finalConditionsSummary';
import { textReads } from 'c/finalTextAnswers';
import { readsOf, RECORD } from 'c/finalAnswerWords';

// Steps start in Build. A guide about another screen names it in `home`;
// 'any' works from every screen (firstStep adds the step that gets you there).
// Steps name the controls as Studio labels them. Renaming a control in
// Studio means changing its step here. `tips` is for what a guide's three
// steps can't hold: each is one more thing the feature does.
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
        id: 'files',
        title: 'Let people attach files',
        terms: 'file upload attachment attach document pdf photo picture resume résumé cv screenshot size limit MB drop',
        first: 'In the tools, click Blocks and add File Upload. It can’t go in a repeating section.',
        second: 'In its properties, choose the Allowed file types, how many files and the Maximum file size.',
        action: 'Show file settings',
        tips: [
            'Type file types with a dot and commas between them: .pdf,.docx. Leave it empty to take any type.',
            'To take one file only, turn off Allow multiple files.',
            'People who aren’t signed in also have your org’s limits. They start at 10 MB a file, 5 files and 25 MB in all. An admin can change them in Final Settings, under File uploads.',
            'Signed-in people have no limit of ours unless you set one on the question.',
            'The preview only pretends to upload. To try a real file, publish and open the live form.',
            'Files are saved in Salesforce Files and attached to what the form saves when someone submits.',
            'Someone who attaches a file has 24 hours to submit the form. After that, they need to attach it again.',
            'If the public can’t attach files yet, Publish says so and tells you what to turn on.'
        ],
        related: ['checks', 'mapping', 'publish']
    },
    {
        id: 'mapping',
        title: 'Save answers into Salesforce',
        terms: 'mapping save record create find contact case update field link Salesforce destination where stored database starter template prefilled lead account',
        first: 'In the tools, click Mapping and open the mapping screen.',
        second: 'Add a record, then connect its fields to answers. If it can find an existing record, choose what happens on a match.',
        action: 'Open Mapping',
        tips: [
            'A picklist field only takes values it already has. Change a question’s choices and check its step again.',
            'If one answer is too long for its field, no records are made for that submission. To prevent it, add a Text length check to the question, under Checks.'
        ],
        starterTips: [
            'Some freeform starters open with steps already filled in: Support, Demo, Partner, Employee, Incident and Volunteer. Check them, change them or delete them.',
            'Support Request and Volunteer Application look for a Contact with the same email. You can’t publish until you choose what happens on a match: use it as it is, or update it.',
            'A starter leaves out any field or choice your org doesn’t have, so your steps can be shorter than a colleague’s.',
            'Employee Request and Incident Report put several answers in the Case subject. To change it, edit the formula of Case subject, a calculated answer people don’t see.',
            'Job Application, Contact Request and Event Registration have no steps. Their answers stay with the submission until you add some.'
        ],
        related: ['autofill', 'testing', 'publish']
    },
    {
        id: 'autofill',
        title: 'Fill answers from a record',
        terms: 'prefill autofill default link source populate prepopulate existing data',
        first: 'In the tools, click Autofill, then Add rule.',
        second: 'Under Fill from, choose where the answers come from. Then match its fields to your questions.',
        action: 'Open Autofill',
        related: ['mapping', 'textRecord', 'testing']
    },
    {
        id: 'textAnswers',
        title: 'Show an answer in your text',
        terms: 'insert answer merge field personalize personalise placeholder variable token dynamic name greeting backup words display text callout thank you message title',
        first: 'In Structure, click a Display text or Callout. To add one, click Blocks in the tools.',
        second: 'Under the text, click Insert answer and pick a question. It goes in as {First name}.',
        action: 'Open the text',
        tips: [
            'Backup words show when there’s no answer. Type them after a bar: {First name|there}.',
            'The thank-you title and message have Insert answer too. Go to Design › Advanced design › Finish. Each outcome has its own.',
            'You can type {First name} yourself. It works when it matches the question’s label.',
            'Rename a question and your text keeps up. Delete one and Studio names the texts that used it.',
            'A hidden question counts as no answer. Questions in repeating sections aren’t in the list, because they have several answers.',
            'Choices, dates and amounts read the way people see them on the form. Answers always show as plain text, never as links.',
            'In Translate, keep the part in braces and translate the words around it. You can translate backup words too.'
        ],
        related: ['textRecord', 'translate', 'formula']
    },
    {
        id: 'textRecord',
        title: 'Show record details in your text',
        terms: 'insert answer choose a field merge field personalize personalise personal link record contact account name guest not signed in tick backup words display text callout thank you',
        first: 'In Structure, click a Display text or Callout. Click Insert answer, then Choose a field… at the bottom of the list.',
        second: 'Pick the field and add Backup words. For guests to see it, tick Show to people who aren’t signed in. Click Insert.',
        action: 'Open the text',
        tips: [
            'To make a link, publish, then click Autofill in the tools. Under Create personalized link, paste a Record ID and click Create link. You need access to the ticked fields yourself.',
            'Backup words show when someone opens the form without a link, when the field is blank, or when they can’t see it.',
            'Inside Salesforce, people see the fields they have access to. On your public site only ticked fields show, even to signed-in people.',
            'A tick counts everywhere on this form. If you change one, links you made earlier stop filling in when you publish. Make new ones.',
            'To end links yourself, click Stop earlier links, next to Create link.',
            'It works in the thank-you title and message too: Design › Advanced design › Finish.'
        ],
        related: ['textAnswers', 'autofill', 'publish']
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
        id: 'look',
        title: 'Choose a look',
        terms: 'theme design colour color font typeface logo brand branding style styling appearance background layout dark light picture photo header button pretty service desk clinic campus good cause boardroom poster',
        home: 'Design',
        first: 'Click Change… on the Theme card.',
        second: 'Click a preview to use it. The dots below a preview show its other looks, and Preview in shows them all in another layout.',
        action: 'Open themes',
        tips: [
            'Six looks are made for a job: Service Desk for support, Clinic for patients, Campus for schools, Good Cause for volunteers, Boardroom for formal events and Poster for parties. Look under Front desk, Community, Dark and Poster.',
            'To use your own brand, click Create from your brand above the previews. Add a logo or pick a color. Everyone in your org can use the theme you make.',
            'Themes your org has saved are at the end of the list, under Your custom themes.',
            'To change how people move through the form, click Change… on the Layout card. The theme and your questions stay as they are.',
            'To change just the main color, stay in Simple and pick one under Accent color. Studio tells you when a color is hard to read.',
            'For everything else, click Advanced design. Fonts, logo and header are in Brand, the background and corners are in Page, and Colors lists every color.',
            'Not sure where a setting is? Type it into the Find a design setting… box.',
            'If you changed settings yourself and then switch themes, choose Keep my customizations or Use theme as-is. Reset all takes every change back to the theme.',
            'To make a theme of your own from this one, click Edit theme… on the Theme card in Advanced design. Fix for me corrects colors that are hard to read.',
            'Saving a theme you already use changes it for every form on it. Live forms keep their look until you publish them again.',
            'A new form starts with this choice too: you pick its layout and theme on one page.'
        ],
        related: ['testing', 'publish', 'translate']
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
        home: 'any',
        first: 'Test the draft, then click Publish at the top.',
        second: 'Read any warnings, then confirm to make this version live.',
        action: 'Review Publish',
        related: ['testing', 'emails', 'translate']
    },
    {
        id: 'results',
        title: 'See how your survey is doing',
        terms: 'dashboard report results score average topic chart tag responses analytics statistics numbers compare lowest nps net promoter recommend',
        first: 'In Structure, click a rating question. In its properties, under Topics (chart tags), pick a topic.',
        second: 'Publish and collect responses. Then open the App Launcher, search for Dashboards and open Survey results.',
        action: 'Show a rating question',
        tips: [
            'Ratings, scales, emoji, agree or disagree, 0 to 10 and grids get a score from 0 (worst) to 100 (best). Text, choices, yes/no and rankings are saved but not scored.',
            'NPS by survey is for NPS questions (0 to 10): the percent who picked 9 or 10, minus the percent who picked 0 to 6. It runs from -100 to 100, and 7s and 8s count only in the total.',
            'A few answers can swing NPS a lot, so check the Answers column next to it. A survey with two NPS questions gets one combined NPS.',
            'A calculated answer counts too, if you turn on Count in score reports in its properties.',
            'A high answer always counts as good. Ask “How easy was this?”, not “How hard was this?”.',
            'One topic per question reads best. A question with two gets its own bar, like “Support; Onboarding”.',
            'Topics are saved with each answer, so a new topic counts for new responses only.',
            'Give each survey its own name. The dashboard counts surveys with the same name together.',
            'If your survey isn’t in the Survey list, someone who can edit the dashboard can add its name to that filter. The list holds up to 50.',
            'To see any survey without that, open the report One survey, question by question. Open its filters and type the survey’s name.',
            'To compare a question that several surveys ask, open the report Survey Answers by Question.',
            'Each person sees only the responses they have access to.'
        ],
        related: ['publish', 'formula', 'emails']
    },
    {
        id: 'emails',
        title: 'Send emails about responses',
        terms: 'email notify notification confirmation confirm copy receipt alert team recipient message respondent',
        home: 'any',
        first: 'At the top, click the gear for Form settings, then Emails.',
        second: 'Under Tell my team, add the people to email about each new response.',
        action: 'Open Emails',
        related: ['publish', 'mapping', 'testing']
    },
    {
        id: 'translate',
        title: 'Translate your form',
        terms: 'language translation locale multilingual localization',
        home: 'Translate',
        first: 'Click Add a language.',
        second: 'Translate the questions and buttons.',
        action: 'Choose a language',
        related: ['testing', 'publish', 'look']
    }
];

/** Which record the fields come from: the first thing to know. */
function recordTip(type) {
    if (type === SURVEY)
        return 'The fields come from the record this survey is about: the one in its personal link, or the record page it sits on. Connect the survey to an object first, in Form settings › Connected object.';
    if (type === FORM)
        return 'The fields come from the record this form is editing, or the one a personal link is made for.';
    return 'The fields come from the record a personal link is made for. You choose its object once, and all your text uses it.';
}

/** The first step, starting from the mode the person is in. */
export function firstStep({ home = 'Build', first }, mode) {
    return home === 'any' || home.toLowerCase() === mode
        ? first
        : 'At the top, click ' + home + '. ' + first;
}

export function guides(type, query = '') {
    const direct = !usesMappingSteps(type);
    const q = query.trim().toLowerCase();
    const inTitle = (g) => g.title.toLowerCase().includes(q);
    const found = topics
        .filter(({ id }) => id !== 'autofill' || usesAutofill(type))
        .filter(({ id }) => id !== 'results' || usesAnalytics(type))
        .map((topic) => {
            if (topic.id === 'textRecord')
                return { ...topic, tips: [recordTip(type), ...topic.tips] };
            if (topic.id === 'mapping' && type === FREEFORM)
                return {
                    ...topic,
                    tips: [...topic.starterTips, ...topic.tips]
                };
            if (!direct) return topic;
            if (topic.id === 'mapping')
                return {
                    ...topic,
                    first: 'In the tools, click Fields and add a field.',
                    second: 'In Structure, the note on each question says which field it reads or saves.',
                    action: 'Show field properties',
                    tips: [],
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
function fileQuestions(spec) {
    return (spec?.pages || []).flatMap((page) =>
        (page.sections || []).flatMap((section) =>
            (section.elements || [])
                .filter((el) => el.type === 'file')
                .map((el) => ({ el, section, page }))
        )
    );
}
/** The two guides about text, and the blocks they are about. */
export const isTextGuide = (id) => id === 'textAnswers' || id === 'textRecord';
function textBlocks(spec) {
    return (spec?.pages || []).flatMap((page) =>
        (page.sections || []).flatMap((section) =>
            (section.elements || [])
                .filter((el) => el.type === 'richText' || el.type === 'callout')
                .map((el) => ({ el, section, page }))
        )
    );
}
const showsRecord = (read) => read.startsWith(RECORD);

/** Each text that shows answers (or record fields), and which ones. `names`
 *  is what Insert answer offers (c/finalTextAnswers answerQuestions). */
export function textUses(spec, id, names) {
    const byId = new Map((names || []).map((q) => [q.id, q]));
    const record = id === 'textRecord';
    return textReads(spec)
        .map(({ name, reads }) => ({
            name: name.replace(/^t/, 'T'),
            reads: reads.filter((read) => showsRecord(read) === record)
        }))
        .filter(({ reads }) => reads.length)
        .map(({ name, reads }, i) => ({
            key: String(i),
            text: name,
            status: reads
                .map((read) => {
                    const q = byId.get(read);
                    if (!q)
                        return record
                            ? human(read.slice(RECORD.length))
                            : 'a deleted question';
                    return q.guests ? q.name + ' (guests too)' : q.name;
                })
                .join(', ')
        }));
}

/** Does this question count in the score reports? */
export const isScored = (el) => el?.analytics?.role === 'score';
const checks = (el) => el?.validation?.some((v) => v.type !== 'required');
export function suggested(spec, selected, tool) {
    const el = questions(spec).find((x) => x.el.id === selected)?.el;
    if (tool === 'translate') return 'translate';
    if (tool === 'mapping' || tool === 'autofill' || tool === 'testing')
        return tool;
    if (selected && textBlocks(spec).some((x) => x.el.id === selected))
        return 'textAnswers';
    if (el?.visibility?.rules?.length) return 'visibility';
    if (checks(el)) return 'checks';
    if (el?.type === 'formula') return 'formula';
    return 'visibility';
}

export function exampleFor(spec, selected, id) {
    if (isTextGuide(id)) {
        const blocks = textBlocks(spec);
        const record = id === 'textRecord';
        return (
            blocks.find((x) => x.el.id === selected) ||
            blocks.find(({ el }) =>
                readsOf(el.config?.html).some((r) => showsRecord(r) === record)
            ) ||
            blocks[0]
        );
    }
    if (id === 'files') {
        const files = fileQuestions(spec);
        return files.find((x) => x.el.id === selected) || files[0];
    }
    const all = questions(spec);
    const eligible = all.filter(({ el }) => {
        if (id === 'checks')
            return el.type === 'field' && el.config?.inputType !== 'address';
        if (id === 'formula') return el.type === 'formula';
        if (id === 'results') return isScored(el);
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
            if (id === 'results') return !el.analytics.topics?.length;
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

export function description(spec, row, state, noState) {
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
                    : noState || 'Waiting for the preview';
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
