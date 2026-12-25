import { createElement } from 'lwc';
import FinalNosyPanel from 'c/finalNosyPanel';
import {
    guides,
    exampleFor,
    controlFor,
    mappingSteps,
    suggested
} from 'c/finalNosyGuides';
import { listThemeFamilies } from 'c/finalThemeCatalog';
const reply = {
    id: 'reply',
    label: 'Reply by',
    type: 'field',
    config: {
        renderAs: 'Dropdown',
        options: [
            { label: 'Email', value: 'e' },
            { label: 'Phone', value: 'p' }
        ]
    }
};
const callback = {
    id: 'phone',
    type: 'field',
    label: 'Callback',
    visibility: {
        rules: [{ source: 'reply', operator: 'equals', value: 'p' }]
    },
    validation: [{ type: 'pattern', pattern: '[0-9]' }]
};
const spec = {
    form: { type: 'survey' },
    pages: [
        {
            sections: [
                { elements: [reply, { ...callback, id: 'other' }, callback] }
            ]
        }
    ]
};
const help = { id: 'phone', results: [false], editable: true, hidden: true };
it.each([
    ['field', 'equals', 'Unticked'],
    ['field', 'isBlank', 'No answer'],
    ['yesNo', 'equals', 'No answer']
])(
    'shows the current state of an untouched %s for %s',
    async (type, operator, expected) => {
        const el = setup('visibility');
        const input = {
            id: 'reply',
            type,
            label: 'Updates',
            config: type === 'field' ? { inputType: 'checkbox' } : {}
        };
        const target = {
            ...callback,
            label: 'Why no updates?',
            visibility: {
                rules: [{ source: 'reply', operator, value: 'false' }]
            }
        };
        el.spec = {
            form: { type: 'survey' },
            pages: [{ sections: [{ elements: [input, target] }] }]
        };
        el.values = { answers: {}, help };
        await Promise.resolve();
        expect(
            el.shadowRoot.querySelector('.ny-answer strong').textContent
        ).toBe(expected);
        expect(el.shadowRoot.querySelector('.ny-card h3').textContent).toBe(
            'Your question: Why no updates?'
        );
    }
);
function setup(topic) {
    const el = createElement('c-final-nosy-panel', { is: FinalNosyPanel });
    el.topic = topic;
    el.selected = 'phone';
    el.spec = spec;
    el.values = {
        answers: { reply: 'e' },
        help: topic === 'checks' ? { ...help, hidden: false } : help
    };
    document.body.appendChild(el);
    return el;
}
afterEach(() => document.body.replaceChildren());
it.each(['form', 'survey', 'freeform'])(
    'has a full set of searchable guides on %s',
    (type) => {
        expect(guides(type)).toHaveLength(type === 'survey' ? 14 : 13);
        for (const word of ['hide', 'skip', 'conditional', 'visibility'])
            expect(guides(type, word)[0].id).toBe('visibility');
        for (const word of [
            'Required',
            'error',
            'validate',
            'mandatory',
            'invalid'
        ])
            expect(guides(type, word)[0].id).toBe('checks');
        expect(guides(type, 'required')[0].first).toContain('turn on Required');
        for (const word of ['email', 'notify', 'confirmation'])
            expect(guides(type, word)[0].id).toBe('emails');
        expect(guides(type, 'website')[0].id).toBe('publish');
        expect(guides(type, 'dummy data')[0].id).toBe('testing');
        for (const word of ['insert answer', 'merge field', 'thank you'])
            expect(guides(type, word).map((g) => g.id)).toEqual(
                expect.arrayContaining(['textAnswers', 'textRecord'])
            );
        expect(guides(type, 'backup words')[0].id).toBe('textAnswers');
        expect(guides(type, 'contact')[0].id).not.toBe('textAnswers');
    }
);
it('selects the second rule and asks to change only its controlling answer', () => {
    const el = setup('visibility'),
        root = el.shadowRoot;
    const apply = jest.fn();
    el.addEventListener('tryanswer', apply);
    expect(root.textContent).toContain('Why is Callback hidden?');
    expect(
        root.querySelector('[data-choice="0"]').getAttribute('aria-pressed')
    ).toBe('true');
    root.querySelector('[data-choice="1"]').click();
    expect(apply.mock.calls[0][0].detail).toEqual({
        id: 'phone',
        source: 'reply',
        value: 'p'
    });
    expect(exampleFor(spec, null, 'visibility').el.id).toBe('other');
    expect(exampleFor(spec, 'reply', 'visibility').el.id).toBe('reply');
    expect(
        controlFor(
            spec,
            { el: callback, section: { repeat: {} } },
            'visibility',
            help
        )
    ).toBeNull();
});
it('shows the same Salesforce options as Preview and respects form-level display settings', async () => {
    const panel = setup('visibility');
    const source = {
        ...reply,
        config: {
            inputType: 'picklist',
            options: [{ label: 'Retired', value: 'old' }],
            schemaOptions: [{ label: 'Call', value: 'p' }]
        }
    };
    const form = {
        form: { type: 'form' },
        pages: [{ sections: [{ elements: [source, callback] }] }]
    };
    panel.spec = form;
    const apply = jest.fn();
    panel.addEventListener('tryanswer', apply);
    await Promise.resolve();
    const button = () => panel.shadowRoot.querySelector('[data-choice]');
    expect(button().textContent).toBe('Call');
    button().click();
    expect(apply.mock.calls[0][0].detail.value).toBe('p');
    panel.spec = {
        ...form,
        settings: { fieldDefaults: { picklist: 'Dropdown' } }
    };
    await Promise.resolve();
    expect(button().textContent).toBe('Retired');
    panel.spec = {
        ...form,
        settings: { fieldDefaults: { picklist: 'Checkbox_Group' } }
    };
    await Promise.resolve();
    expect(button()).toBeNull();
    expect(panel.shadowRoot.querySelector('.ny-input')).toBeNull();
});
it.each([true, false])(
    'explains direct related fields with readOnly=%s',
    async (readOnly) => {
        const panel = setup('mapping');
        const section = {
            repeat: { childObject: 'Case', readOnly },
            elements: [{ ...callback, binding: { field: 'Subject' } }]
        };
        panel.spec = {
            form: { type: 'form', targetObject: 'Contact' },
            pages: [{ sections: [section] }]
        };
        await Promise.resolve();
        const text = panel.shadowRoot.querySelector('.ny-card').textContent;
        expect(text).toContain(
            (readOnly ? 'Read from' : 'Saved to') + ' Case · Subject'
        );
        expect(panel.shadowRoot.textContent).toContain(
            readOnly ? 'It is read-only.' : 'Try the field in the preview.'
        );
    }
);
it('explains why a hidden check cannot be tried', async () => {
    const panel = setup('checks');
    panel.values = { answers: {}, help: { ...help, editable: false } };
    await Promise.resolve();
    expect(panel.shadowRoot.querySelector('.ny-card').textContent).toContain(
        'This question is hidden'
    );
    expect(panel.shadowRoot.querySelector('.ny-input')).toBeNull();
});
it('labels both choices and sends a real false when No is selected', async () => {
    const panel = setup('visibility');
    const source = {
        ...reply,
        type: 'yesNo',
        config: { yesLabel: 'Call me', noLabel: 'No thanks' }
    };
    const target = {
        ...callback,
        visibility: {
            action: 'show',
            rules: [{ source: 'reply', operator: 'equals', value: 'false' }]
        }
    };
    panel.spec = {
        ...spec,
        pages: [
            { id: 'pg', sections: [{ id: 's', elements: [source, target] }] }
        ]
    };
    panel.values = { answers: {}, help };
    const apply = jest.fn();
    panel.addEventListener('tryanswer', apply);
    await Promise.resolve();
    const root = panel.shadowRoot;
    expect(root.querySelector('.ny-card').textContent).toContain(
        'equals “No thanks”'
    );
    expect(root.querySelector('.ny-answer strong').textContent).toBe(
        'No answer'
    );
    root.querySelector('[data-choice="1"]').click();
    expect(apply.mock.calls[0][0].detail.value).toBe(false);
});
it('keeps a check in the box until explicitly applied', async () => {
    const el = setup('checks'),
        root = el.shadowRoot,
        apply = jest.fn(),
        check = jest.fn();
    el.addEventListener('tryanswer', apply);
    el.addEventListener('trycheck', check);
    const box = root.querySelector('.ny-input input');
    box.value = 'abc';
    box.dispatchEvent(new CustomEvent('input'));
    const verdict = (message) => ({
        answers: {},
        help: {
            ...help,
            hidden: false,
            trial: { value: 'abc', check: message }
        }
    });
    el.values = verdict('Passes');
    await Promise.resolve();
    expect(root.textContent).toContain('Passes');
    expect(root.querySelector('.ny-result').textContent).not.toContain(
        'Visible'
    );
    el.values = verdict('Enter a number');
    await Promise.resolve();
    expect(check).toHaveBeenCalledTimes(1);
    expect(root.textContent).toContain('Enter a number');
    expect(root.textContent).not.toContain('Passes');
    expect(box.value).toBe('abc');
    expect(apply).not.toHaveBeenCalled();
    root.querySelector('.ny-apply').click();
    expect(apply.mock.calls[0][0].detail).toEqual({
        id: 'phone',
        source: 'phone',
        value: 'abc'
    });
});
it('says what each mapping step does and counts a connected field once', () => {
    const f = {
        field: 'Name',
        source: { kind: 'answer', elementKey: 'reply' }
    };
    const step = (more) => ({ object: 'Contact', fields: [f], ...more });
    const lines = mappingSteps({
        ...spec,
        mapping: {
            actions: [
                step({
                    operation: 'findOrCreate',
                    match: { onMatch: 'update' },
                    fields: [
                        f,
                        f,
                        {
                            field: 'Title',
                            source: { kind: 'literal', value: 'A' }
                        }
                    ]
                }),
                step({ operation: 'findOrCreate', match: {} }),
                {
                    object: 'Order_Item__c',
                    operation: 'create',
                    fields: [
                        f,
                        {
                            field: 'ContactId',
                            source: { kind: 'recordRef', ref: 'step:a' }
                        }
                    ]
                },
                { operation: 'create' }
            ]
        }
    }).map((l) => l.text + ' · ' + l.status);
    expect(lines).toEqual([
        '1. Finds a Contact and updates it, or creates one · 1 field connected',
        '2. Finds a Contact, or creates one · 1 field connected',
        '3. Creates an Order Item · 2 fields connected',
        '4. Creates a record (no object chosen yet) · 0 fields connected'
    ]);
});
const card = (panel) => panel.shadowRoot.querySelector('.ny-card').textContent;
it('says whether the question was selected or picked as an example', async () => {
    const panel = setup('visibility');
    await Promise.resolve();
    expect(card(panel)).toContain('The question you selected');
    expect(panel.shadowRoot.querySelectorAll('li')[1].textContent).toContain(
        'Edit conditions'
    );
    panel.selected = null;
    await Promise.resolve();
    expect(card(panel)).toContain('An example from this form');
});
it('explains survey results on surveys only', async () => {
    for (const word of ['dashboard', 'report', 'topic', 'average', 'nps'])
        expect(guides('survey', word)[0].id).toBe('results');
    for (const type of ['form', 'freeform'])
        expect(guides(type).map((g) => g.id)).not.toContain('results');
    const scored = (id, topics) => ({
        id,
        type: 'rating',
        label: id,
        analytics: { role: 'score', scaleMin: 1, scaleMax: 5, topics }
    });
    const panel = setup('results');
    panel.selected = null;
    panel.spec = {
        form: { type: 'survey' },
        pages: [
            {
                sections: [
                    {
                        elements: [
                            reply,
                            scored('tagged', [{ id: 't', name: 'Support' }]),
                            scored('plain', [])
                        ]
                    }
                ]
            }
        ]
    };
    const go = jest.fn();
    panel.addEventListener('showguide', go);
    await Promise.resolve();
    expect(card(panel)).toContain('2 questions get a score · 1 with a topic');
    panel.shadowRoot.querySelector('.ny-action').click();
    expect(go.mock.calls[0][0].detail).toMatchObject({
        topic: 'results',
        id: 'plain'
    });
    panel.spec = spec;
    await Promise.resolve();
    expect(card(panel)).toContain('No rating questions yet');
    expect(panel.shadowRoot.querySelector('.ny-action').textContent).toContain(
        'Show available questions'
    );
});
it('says which look the form has, and whether it was changed', async () => {
    const panel = setup('look');
    const shown = async (extra) => {
        panel.spec = { ...spec, ...extra };
        await Promise.resolve();
        return [...panel.shadowRoot.querySelectorAll('.ny-card h3, .ny-card p')]
            .map((n) => n.textContent)
            .join(' / ');
    };
    expect(
        await shown({
            theme: { source: 'builtin', name: 'poster', overrides: {} },
            layout: { type: 'splitHero', options: { paneFlow: 'oneAtATime' } }
        })
    ).toBe(
        'Poster / Layout: Split Hero · Conversational. You haven’t changed any of the theme’s settings.'
    );
    expect(
        await shown({
            theme: {
                source: 'custom',
                name: 'a01',
                overrides: { palette: { accent: '#000000' } }
            },
            layout: { type: 'stepper' }
        })
    ).toBe(
        'A theme your org saved / Layout: Stepper. You’ve changed some of the theme’s settings.'
    );
    expect(await shown({ theme: undefined, layout: undefined })).toContain(
        'No theme yet'
    );
});
it.each(['form', 'survey', 'freeform'])(
    'offers the looks guide on a %s and finds it by plain words',
    (type) => {
        for (const word of ['theme', 'colour', 'font', 'logo', 'Boardroom'])
            expect(guides(type, word).map((g) => g.id)).toContain('look');
    }
);
it('talks about starters on freeforms only', () => {
    const tips = (type) =>
        guides(type)
            .find((g) => g.id === 'mapping')
            .tips.join(' ');
    expect(tips('freeform')).toContain('Support Request');
    expect(tips('survey')).not.toMatch(/starter|Support Request/i);
    expect(tips('survey')).toContain('Text length');
    expect(tips('form')).toBe('');
});
it('names every look that is made for a job, and the family it sits in', () => {
    const text = guides('form')
        .find((g) => g.id === 'look')
        .tips.join(' ');
    const jobs = [
        'serviceDesk',
        'clinic',
        'campus',
        'goodCause',
        'boardroom',
        'poster'
    ];
    const families = listThemeFamilies().filter((f) =>
        f.members.some((m) => jobs.includes(m.key))
    );
    const looks = families.flatMap((f) =>
        f.members.filter((m) => jobs.includes(m.key))
    );
    expect(looks).toHaveLength(jobs.length);
    for (const { name } of [...families, ...looks])
        expect(text).toContain(name);
});
it('has one action button per guide', async () => {
    const panel = setup('visibility');
    const go = jest.fn();
    panel.addEventListener('showguide', go);
    for (const { id, action } of guides('survey')) {
        panel.topic = id;
        // eslint-disable-next-line no-await-in-loop
        await Promise.resolve();
        const buttons = [
            ...panel.shadowRoot.querySelectorAll('.ny-body button')
        ].filter((b) => b.textContent.includes(action));
        expect(buttons.length).toBeLessThan(2);
        expect(panel.shadowRoot.querySelectorAll('.ny-action')).toHaveLength(1);
    }
    expect(go).not.toHaveBeenCalled();
});
it('leads from an empty rules card to the first visibility rule', async () => {
    const panel = setup('testing');
    const go = jest.fn();
    panel.addEventListener('showguide', go);
    await Promise.resolve();
    expect(card(panel)).toContain('No rules to test yet');
    const button = panel.shadowRoot.querySelector('.ny-action');
    expect(button.textContent).toContain('Add your first rule');
    button.click();
    expect(go.mock.calls[0][0].detail).toMatchObject({
        topic: 'visibility',
        id: 'phone'
    });
    panel.logicIndex = [{ category: 'visibility' }];
    await Promise.resolve();
    expect(card(panel)).toContain(
        '1 visibility rule · 0 questions with checks'
    );
    expect(button.textContent).toContain('Show preview controls');
});
it.each([
    ['all', false, 'Not all conditions are true yet.'],
    ['any', false, 'None of the conditions are true yet.'],
    ['custom', false, 'The conditions aren’t true together yet.'],
    ['all', true, 'The conditions are true.'],
    ['all', 'unknown', 'The preview can’t tell whether this rule applies.']
])('explains %s rules that come out %s', async (logic, combined, words) => {
    const panel = setup('visibility');
    const rule = callback.visibility.rules[0];
    panel.spec = {
        form: { type: 'survey' },
        pages: [
            {
                sections: [
                    {
                        elements: [
                            reply,
                            {
                                ...callback,
                                visibility: { logic, rules: [rule, rule] }
                            }
                        ]
                    }
                ]
            }
        ]
    };
    panel.values = { answers: {}, help: { ...help, combined } };
    await Promise.resolve();
    expect(card(panel)).toContain(words);
});
it('shows a calculated result the way the form does', async () => {
    const panel = setup('formula');
    const total = {
        id: 'total',
        type: 'formula',
        label: 'Total',
        config: { resultType: 'currency', decimals: 2 }
    };
    panel.selected = 'total';
    panel.spec = {
        form: { type: 'survey' },
        pages: [{ sections: [{ elements: [total] }] }]
    };
    panel.values = {
        calculated: { total: { status: 'value', value: 445.5 } }
    };
    await Promise.resolve();
    expect(card(panel)).toContain('Result in the preview: $445.50');
    panel.values = { calculated: { total: { status: 'blank' } } };
    await Promise.resolve();
    expect(card(panel)).toContain('Answer the questions it uses');
});
it('describes Autofill rules and emails as the form has them', async () => {
    const panel = setup('autofill');
    const withSettings = (settings) => ({ ...spec, settings });
    panel.spec = withSettings({
        prefill: { autofillRules: [{ mappings: [{ to: 'x' }] }] }
    });
    await Promise.resolve();
    expect(card(panel)).toContain('Fills 1 question. This rule is off.');
    panel.topic = 'emails';
    await Promise.resolve();
    expect(card(panel)).toContain('No emails are set up yet.');
    panel.spec = withSettings({ emails: { team: ['005'] } });
    await Promise.resolve();
    expect(card(panel)).toContain('Your team is emailed');
});
it('waits for the preview instead of calling a condition unavailable', async () => {
    const panel = setup('visibility');
    panel.values = {};
    await Promise.resolve();
    expect(card(panel)).toContain('Waiting for the preview');
    expect(card(panel)).not.toContain('conditions');
});

describe('text that shows answers and record details', () => {
    const names = [
        { id: 'reply', name: 'Reply by' },
        {
            id: '$link.FirstName',
            name: 'Contact First Name',
            record: true,
            guests: true
        }
    ];
    const withText = (elements, type = 'survey') => ({
        form: { type },
        pages: [{ sections: [{ elements }] }],
        settings: {
            completion: { mode: 'message', title: 'Bye {!reply|friend}' }
        }
    });
    const block = (id, html) => ({
        id,
        type: 'richText',
        label: id,
        config: { html }
    });
    const open = async (topic, next, selected) => {
        const panel = setup(topic);
        panel.selected = selected;
        panel.textQuestions = names;
        panel.spec = next;
        await Promise.resolve();
        return panel;
    };

    it('lists each text with the answers it shows, or the record fields', async () => {
        const next = withText([
            reply,
            block('Hello', '{!reply} {!$link.FirstName|there} {!gone}')
        ]);
        const answers = card(await open('textAnswers', next));
        expect(answers).toContain('“Hello”');
        expect(answers).toContain('Reply by, a deleted question');
        expect(answers).toContain('The thank-you title');
        expect(answers).not.toContain('First Name');
        const record = card(await open('textRecord', next));
        expect(record).toContain('Contact First Name (guests too)');
        expect(record).not.toContain('Reply by');
        expect(record).not.toContain('thank-you');
    });

    it('opens the selected text, else one that shows such a thing, else the first', () => {
        const next = withText([
            block('a', 'Plain'),
            block('b', '{!reply}'),
            block('c', '{!$link.FirstName}')
        ]);
        const id = (topic, selected) => exampleFor(next, selected, topic).el.id;
        expect(id('textAnswers')).toBe('b');
        expect(id('textRecord')).toBe('c');
        expect(id('textAnswers', 'a')).toBe('a');
        expect(suggested(next, 'a')).toBe('textAnswers');
        expect(suggested(next, 'a', 'mapping')).toBe('mapping');
    });

    it('points to Display text when the form has no text block', async () => {
        const next = withText([reply]);
        next.settings = {};
        const panel = await open('textAnswers', next);
        expect(card(panel)).toContain('No answers in your text yet');
        const button = panel.shadowRoot.querySelector('.ny-action');
        expect(button.textContent).toContain('Find Display text');
        const go = jest.fn();
        panel.addEventListener('showguide', go);
        button.click();
        expect(go.mock.calls[0][0].detail).toMatchObject({
            topic: 'textAnswers',
            id: undefined
        });
    });

    it.each([
        ['form', 'the record this form is editing'],
        ['survey', 'Connected object'],
        ['freeform', 'You choose its object once']
    ])('says where a %s gets its record', async (type, words) => {
        const panel = await open('textRecord', withText([reply], type));
        const tips = () => panel.shadowRoot.querySelector('.ny-tips');
        expect(tips().querySelector('li').textContent).toContain(words);
        panel.topic = 'publish';
        await Promise.resolve();
        expect(tips()).toBeNull();
    });
});
describe('files guide', () => {
    const withFile = (config) => ({
        ...spec,
        pages: [
            {
                id: 'p',
                sections: [
                    {
                        id: 's',
                        elements: [
                            { id: 'cv', type: 'file', label: 'Résumé', config }
                        ]
                    }
                ]
            }
        ]
    });
    it.each(['form', 'survey', 'freeform'])(
        'is found on a %s by what people call it',
        (type) => {
            for (const word of ['upload', 'attach', 'resume', 'pdf'])
                expect(guides(type, word)[0].id).toBe('files');
        }
    );
    it('says what the question takes, and opens it', async () => {
        const panel = setup('files');
        const go = jest.fn();
        panel.addEventListener('showguide', go);
        panel.spec = withFile({
            accept: '.pdf,.docx',
            multiple: false,
            maxSizeBytes: 5 * 1048576
        });
        await Promise.resolve();
        expect(card(panel)).toContain(
            'Takes one file · .pdf,.docx · up to 5 MB each'
        );
        panel.shadowRoot.querySelector('.ny-action').click();
        expect(go.mock.calls[0][0].detail).toMatchObject({
            topic: 'files',
            id: 'cv'
        });
        panel.spec = withFile({});
        await Promise.resolve();
        expect(card(panel)).toContain('Takes several files · any type');
    });
    it('helps you add one when there is none', async () => {
        const panel = setup('files');
        await Promise.resolve();
        expect(card(panel)).toContain('No file question yet');
        expect(
            panel.shadowRoot.querySelector('.ny-action').textContent
        ).toContain('Find File Upload');
    });
});

describe('steps start from the screen you are on', () => {
    const first = async (topic, mode) => {
        const panel = setup(topic);
        panel.mode = mode;
        await Promise.resolve();
        return panel.shadowRoot.querySelector('li').textContent;
    };
    it('drops the step you have already done', async () => {
        expect(await first('look', 'design')).toBe(
            'Click Change… on the Theme card.'
        );
        expect(await first('translate', 'translate')).toBe(
            'Click Add a language.'
        );
        expect(await first('visibility', 'build')).toMatch(/^In Structure,/);
    });
    it('names the button at the top when the guide is about another screen', async () => {
        expect(await first('look', 'build')).toBe(
            'At the top, click Design. Click Change… on the Theme card.'
        );
        expect(await first('translate', 'design')).toBe(
            'At the top, click Translate. Click Add a language.'
        );
        expect(await first('visibility', 'design')).toMatch(
            /^At the top, click Build\. In Structure,/
        );
    });
    it.each(['publish', 'emails'])(
        'leaves %s alone: it works from every screen',
        async (topic) => {
            for (const mode of ['design', 'build', 'translate'])
                // eslint-disable-next-line no-await-in-loop
                expect(await first(topic, mode)).not.toMatch(
                    /click (Build|Design|Translate)/
                );
        }
    );
    it('says where to see a rule work when there is no preview to wait for', async () => {
        const panel = setup('visibility');
        panel.values = {};
        panel.mode = 'translate';
        await Promise.resolve();
        expect(card(panel)).toContain('Open Build to see this');
        expect(card(panel)).not.toContain('Waiting for the preview');
    });
});
