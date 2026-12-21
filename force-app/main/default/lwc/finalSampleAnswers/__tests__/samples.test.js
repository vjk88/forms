import { sampleAnswer } from 'c/finalSampleAnswers';
import { createElement } from 'lwc';
import FinalFormViewer from 'c/finalFormViewer';
jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));
const question = (id, extra = {}) => ({
    id,
    type: 'field',
    label: id,
    config: { inputType: 'text' },
    ...extra
});
const whenPhone = {
    action: 'show',
    logic: 'all',
    rules: [{ source: 'reply', operator: 'equals', value: 'Phone' }]
};
afterEach(() => document.body.replaceChildren());
async function preview(single) {
    const cmp = createElement('c-final-form-viewer', { is: FinalFormViewer });
    Object.assign(cmp, {
        authoring: true,
        buildPreview: true,
        preservePreview: true,
        explainRules: true
    });
    cmp.spec = {
        specVersion: 1,
        form: { name: 'Repairs', type: 'survey' },
        layout: { type: 'stepper' },
        header: { style: 'none' },
        theme: null,
        settings: {
            onePerScreen: single,
            prefill: {
                autofillRules: [
                    {
                        id: 'af',
                        enabled: true,
                        source: { type: 'record' },
                        mappings: [{ to: 'email' }]
                    }
                ]
            }
        },
        pages: [
            {
                id: 'first',
                sections: [
                    {
                        id: 'main',
                        elements: [
                            question('reply'),
                            question('email'),
                            question('callback', { visibility: whenPhone })
                        ]
                    },
                    {
                        id: 'notes',
                        title: 'Notes',
                        visibility: whenPhone,
                        elements: [question('note')]
                    },
                    {
                        id: 'team',
                        title: 'Team',
                        repeat: { min: 1, max: 3 },
                        elements: [
                            question('number', { visibility: whenPhone })
                        ]
                    }
                ]
            },
            {
                id: 'later',
                name: 'Follow up',
                visibility: whenPhone,
                sections: [{ id: 'call', elements: [question('when')] }]
            }
        ]
    };
    document.body.appendChild(cmp);
    await new Promise((resolve) => setTimeout(resolve, 0));
    return cmp;
}
it('uses compatible choices and respects bounds', () => {
    const make = (config) =>
        sampleAnswer(
            question('field', { config }),
            new Date('2026-12-20T12:00:00Z')
        );
    expect(make({ inputType: 'number', max: 0 })).toBe(0);
    expect(make({ inputType: 'date', min: '2027-01-01' })).toBe('2027-01-01');
    expect(
        make({
            renderAs: 'Checkbox_Group',
            options: [{ value: 'x', disabled: true }, { value: 'y' }]
        })
    ).toEqual(['y']);
    expect(make({ inputType: 'lookup' })).toBeUndefined();
});
it('follows the rendered choices, including schema refreshes and inherited looks', () => {
    const config = {
        inputType: 'picklist',
        schemaOptions: [{ label: 'Electrical', value: 'E' }],
        options: [{ label: 'Retired', value: 'old' }]
    };
    const el = question('type', { config });
    expect(sampleAnswer(el)).toBe('E');
    expect(sampleAnswer({ ...el, renderDefault: 'Dropdown' })).toBe('old');
    expect(sampleAnswer({ ...el, renderDefault: 'Checkbox_Group' })).toEqual([
        'old'
    ]);
    expect(sampleAnswer({ ...el, config: { ...config, options: [] } })).toBe(
        'E'
    );
    expect(
        sampleAnswer({ ...el, config: { ...config, inputType: 'text' } })
    ).toBe('Sample answer');
    expect(
        sampleAnswer({ ...el, config: { ...config, schemaOptions: undefined } })
    ).toBe('old');
});
it.each([false, true])(
    'keeps skipped screens, hidden parents and individual repeat entries separate (single=%s)',
    async (single) => {
        const cmp = await preview(single);
        const root = cmp.shadowRoot;
        const nav = root.querySelector('x-test');
        const count = nav.pages.length;
        expect(root.textContent).toContain('Entry 1');
        expect(root.textContent).toContain('Notes is hidden');
        expect(root.textContent).toContain('Follow up is hidden');
        expect(root.textContent.includes('callback is hidden')).toBe(single);
        expect(cmp.fillSampleAnswers()).toBe(1);
        expect(cmp.getPreviewState().answers.email).toBeUndefined();
        cmp.explainRules = false;
        await Promise.resolve();
        expect(nav.pages).toHaveLength(count);
        expect(root.textContent).not.toContain('is hidden');
    }
);
