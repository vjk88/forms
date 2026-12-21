import { createElement } from 'lwc';
import FinalNosyPanel from 'c/finalNosyPanel';
import {
    guides,
    exampleFor,
    controlFor,
    mappingSummary
} from 'c/finalNosyGuides';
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
            'Why no updates?'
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
    'has eight searchable guides on %s',
    (type) => {
        expect(guides(type)).toHaveLength(8);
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
        expect(guides(type, 'website')[0].id).toBe('publish');
        expect(guides(type, 'dummy data')[0].id).toBe('testing');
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
            readOnly ? 'It is read-only.' : 'Test the field in Preview.'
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
it('counts distinct step and field pairs and ignores literals and search conditions', () => {
    const f = {
        field: 'Name',
        source: { kind: 'answer', elementKey: 'reply' }
    };
    expect(
        mappingSummary({
            ...spec,
            mapping: {
                actions: [
                    {
                        id: 'a',
                        object: 'Contact',
                        fields: [
                            f,
                            f,
                            {
                                field: 'Title',
                                source: { kind: 'literal', value: 'A' }
                            }
                        ]
                    },
                    {
                        id: 'b',
                        object: 'Case',
                        fields: [
                            f,
                            {
                                field: 'ContactId',
                                source: { kind: 'recordRef', ref: 'step:a' }
                            }
                        ]
                    }
                ]
            }
        })
    ).toContain('Contact → Case · 3 fields');
});
