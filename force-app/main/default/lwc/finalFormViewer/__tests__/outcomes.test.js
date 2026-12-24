import { createElement } from 'lwc';
import FinalFormViewer from 'c/finalFormViewer';
import submitForm from '@salesforce/apex/FinalSubmitController.submitForm';
import getSpecEnvelope from '@salesforce/apex/FinalRuntimeController.getSpecEnvelope';

jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));
jest.mock(
    '@salesforce/apex/FinalSubmitController.submitForm',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalRuntimeController.getSpecEnvelope',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

/** After-submit outcomes (DEFERRED 79): the ending follows the answers sent. */
const when = (source, operator, value) => ({
    logic: 'all',
    customLogic: null,
    rules: [{ source, operator, value }]
});
const COMPLETION = {
    mode: 'screen',
    title: 'Thanks',
    outcomes: [
        {
            id: 'out_low',
            name: 'Unhappy',
            when: when('el_score', 'lessThan', '7'),
            title: 'We are sorry'
        },
        {
            id: 'out_high',
            name: 'Happy',
            when: when('el_score', 'greaterThan', '8'),
            title: 'Tell the world'
        }
    ]
};
const SPEC = {
    specVersion: 1,
    form: { name: 'Outcomes', targetObject: 'Contact' },
    layout: { type: 'scroll', options: {} },
    header: { style: 'none' },
    theme: null,
    settings: { completion: COMPLETION },
    submit: { label: 'Send' },
    pages: [
        {
            id: 'pg_1',
            name: 'One',
            sections: [
                {
                    id: 'sec_1',
                    title: 'S',
                    style: 'plain',
                    columns: 1,
                    elements: [
                        {
                            id: 'el_skip',
                            type: 'field',
                            label: 'Skip',
                            render: { inputType: 'text' }
                        },
                        {
                            id: 'el_score',
                            type: 'field',
                            label: 'Score',
                            render: { inputType: 'number' },
                            visibility: {
                                action: 'hide',
                                ...when('el_skip', 'equals', 'yes')
                            }
                        }
                    ]
                }
            ]
        }
    ],
    translations: { fr: { 'outcome:out_low.title': 'Désolés' } }
};

const flush = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => {
    for (let i = 0; i < 4; i++) {
        // eslint-disable-next-line no-await-in-loop
        await flush();
    }
};

function deepAll(root, selector, out = []) {
    out.push(...root.querySelectorAll(selector));
    root.querySelectorAll('*').forEach((el) => {
        if (el.shadowRoot) deepAll(el.shadowRoot, selector, out);
    });
    return out;
}

async function mount(props) {
    const el = createElement('c-final-form-viewer', { is: FinalFormViewer });
    el.shown = [];
    el.addEventListener('outcomeshown', (e) => el.shown.push(e.detail));
    Object.assign(el, props);
    document.body.appendChild(el);
    await settle();
    return el;
}

function answer(el, index, value) {
    const input = deepAll(el.shadowRoot, 'lightning-input')[index];
    input.value = value;
    input.dispatchEvent(new CustomEvent('change', { detail: { value } }));
}

async function send(el) {
    deepAll(el.shadowRoot, 'c-final-submit-bar')[0].dispatchEvent(
        new CustomEvent('submit')
    );
    await settle();
}

const ending = (el) =>
    deepAll(el.shadowRoot, 'c-final-after-submit')[0]?.config.title;

async function live(spec = SPEC) {
    getSpecEnvelope.mockResolvedValue({
        versionId: 'a0V',
        spec: JSON.stringify(spec)
    });
    submitForm.mockResolvedValue({ recordId: '003X', childCount: 0 });
    return mount({ versionId: 'a0V' });
}

afterEach(() => {
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
    jest.clearAllMocks();
});

it.each([
    ['3', 'We are sorry'],
    ['8', 'Thanks'],
    ['10', 'Tell the world']
])('signed in, score %s gets "%s"', async (score, title) => {
    const el = await live();
    answer(el, 1, score);
    await send(el);
    expect(submitForm).toHaveBeenCalledTimes(1);
    expect(ending(el)).toBe(title);
    // only previews report which outcome it was
    expect(el.shown).toEqual([]);
});

it('a question hidden by a rule counts as unanswered', async () => {
    const el = await live();
    answer(el, 1, '3');
    answer(el, 0, 'yes');
    await settle();
    await send(el);
    expect(ending(el)).toBe('Thanks');
});

it('guest: the outcome is the one the sent answers got', async () => {
    const el = await mount({ spec: SPEC, delegateSubmit: true });
    answer(el, 1, '3');
    await send(el);
    expect(ending(el)).toBeUndefined();
    el.completeSubmit();
    await settle();
    expect(ending(el)).toBe('We are sorry');
});

it("an outcome's toast uses the form's one translation of the built-in lines", async () => {
    const spec = JSON.parse(JSON.stringify(SPEC));
    Object.assign(spec.settings.completion.outcomes[1], {
        mode: 'toast',
        redirectTo: 'url',
        redirectUrl: 'https://example.com'
    });
    spec.languages = { default: 'en_US', available: ['en_US', 'fr'] };
    spec.translations = {
        fr: {
            'done.success': 'Merci !',
            'done.redirecting': 'Page suivante…'
        }
    };
    const el = await mount({ spec, authoring: true, previewLanguage: 'fr' });
    el.previewOutcome = 'out_high';
    await settle();
    const done = deepAll(el.shadowRoot, 'c-final-after-submit')[0];
    expect(done.shadowRoot.textContent).toContain('Merci !');
    expect(done.shadowRoot.textContent).toContain('→ Page suivante…');
});

describe('Studio preview', () => {
    it('shows a picked outcome, and goes back to the form', async () => {
        const el = await mount({ spec: SPEC, authoring: true });
        el.previewOutcome = 'out_high';
        await settle();
        expect(ending(el)).toBe('Tell the world');
        el.previewOutcome = 'else';
        await settle();
        expect(ending(el)).toBe('Thanks');
        el.returnToForm();
        await settle();
        expect(ending(el)).toBeUndefined();
        expect(el.shown).toEqual([
            { id: 'out_high', byAnswers: false },
            { id: 'else', byAnswers: false },
            null
        ]);
        expect(submitForm).not.toHaveBeenCalled();
    });

    it('a test submit says which outcome the answers got', async () => {
        const el = await mount({ spec: SPEC, authoring: true });
        answer(el, 1, '3');
        await send(el);
        expect(ending(el)).toBe('We are sorry');
        expect(el.shown).toEqual([{ id: 'out_low', byAnswers: true }]);
        expect(submitForm).not.toHaveBeenCalled();
    });

    it('a form with no outcomes reports nothing', async () => {
        const plain = JSON.parse(JSON.stringify(SPEC));
        delete plain.settings.completion.outcomes;
        const el = await mount({ spec: plain, authoring: true });
        await send(el);
        expect(ending(el)).toBe('Thanks');
        expect(el.shown).toEqual([]);
    });
});
