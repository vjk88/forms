import {
    listTexts,
    localizeSpec,
    pruneTranslations,
    setTranslation,
    setLabelOverrides,
    clearLabelOverrides,
    translationStatus,
    translationProgress
} from 'c/finalTranslate';

const wrap = (...elements) => ({
    languages: { default: 'en_US', available: ['en_US', 'fr'] },
    pages: [{ id: 'p1', sections: [{ id: 's1', elements }] }]
});
const values = (s) =>
    Object.fromEntries(listTexts(s).map((r) => [r.key, r.text]));
const questions = (s) => s.pages[0].sections[0].elements;
const field = (id, inputType, config = {}) => ({
    id,
    type: 'field',
    config: { inputType, ...config }
});
const matrix = {
    id: 'service',
    type: 'matrix',
    label: 'Service',
    config: { rows: [{ value: 'welcome', label: 'Welcome quality' }] }
};

afterEach(clearLabelOverrides);

it.each(['form', 'survey', 'freeform'])(
    'translates the original four-point matrix on an existing %s without changing its meaning',
    (type) => {
        const original = { ...wrap(matrix), form: { type } };
        const before = JSON.stringify(original);
        setLabelOverrides({
            Final_Run_Disagree: 'Pas d’accord',
            Final_Run_Neutral: 'Neutre'
        });
        const cols = listTexts(original).filter((x) =>
            x.key.includes('.point:')
        );
        expect(cols.map((x) => x.text)).toEqual([
            'Disagree',
            'Neutral',
            'Agree',
            'Strongly agree'
        ]);
        const s = setTranslation(
            original,
            'fr',
            'el:service.point:2',
            'Sans avis'
        );
        const saved = pruneTranslations(JSON.parse(JSON.stringify(s)));
        expect(
            translationStatus(saved, 'fr').find(
                (x) => x.key === 'el:service.point:2'
            ).status
        ).toBe('done');
        expect(questions(localizeSpec(saved, 'fr_CA'))[0].config).toEqual({
            rows: matrix.config.rows,
            points: [
                { value: 1, label: 'Pas d’accord' },
                { value: 2, label: 'Sans avis' },
                { value: 3, label: 'Agree' },
                { value: 4, label: 'Strongly agree' }
            ]
        });
        expect(questions(saved)[0].config.points).toBeUndefined();
        expect(localizeSpec(saved, 'en_US')).toBe(saved);
        expect(JSON.stringify(original)).toBe(before);
    }
);
it('keeps five Likert points, empty scale arrays and optional Yes/No config independent', () => {
    const s = wrap(
        { type: 'likert', id: 'a' },
        { type: 'matrix', id: 'b', config: { points: [] } },
        {
            type: 'yesNo',
            id: 'c',
            config: { yesLabel: 'Absolutely', noLabel: '' }
        }
    );
    expect(values(s)).toMatchObject({
        'el:a.point:1': 'Strongly disagree',
        'el:a.point:5': 'Strongly agree',
        'el:b.point:1': 'Disagree',
        'el:c.yesLabel': 'Absolutely',
        'el:c.noLabel': 'No'
    });
    s.translations = {
        fr: {
            'el:a.point:5': 'Tout à fait',
            'el:b.point:1': 'Non',
            'el:c.noLabel': 'Jamais'
        }
    };
    const [a, b, c] = questions(localizeSpec(s, 'fr'));
    expect(a.config.points.map((p) => p.value)).toEqual([1, 2, 3, 4, 5]);
    expect(a.config.points[4].label).toBe('Tout à fait');
    expect(b.config.points).toHaveLength(4);
    expect(c.config).toEqual({ yesLabel: 'Absolutely', noLabel: 'Jamais' });
});
it('respects authored scales, choices and label-only fallbacks without translating Salesforce data', () => {
    const s = wrap(
        {
            type: 'matrix',
            id: 'm',
            config: {
                points: [
                    { value: 'z', label: 'Zero' },
                    { value: 'a', label: 'One' }
                ]
            }
        },
        {
            type: 'ranking',
            id: 'rank',
            config: { options: [{ value: 'fast' }] }
        },
        {
            type: 'imageChoice',
            id: 'pic',
            config: {
                options: [
                    { value: 'lake', alt: 'Lake view' },
                    { value: 'blank' }
                ]
            }
        },
        field('choice', 'picklist', {
            options: [{ value: 'pending' }],
            schemaOptions: [{ value: 'high', label: 'High' }]
        })
    );
    const all = values(s);
    expect(all).toMatchObject({
        'el:m.point:z': 'Zero',
        'el:choice.opt:pending': 'pending',
        'el:rank.opt:fast': '(untitled)',
        'el:pic.opt:blank': '(untitled)'
    });
    expect(all['el:pic.opt:lake']).toBeUndefined();
    expect(all['el:choice.opt:high']).toBeUndefined();
    expect(all['el:m.point:1']).toBeUndefined();
    const [m, , , choice] = questions(
        localizeSpec(
            {
                ...s,
                translations: {
                    fr: {
                        'el:m.point:a': 'Un',
                        'el:choice.opt:pending': 'En attente'
                    }
                }
            },
            'fr'
        )
    );
    expect(m.config.points).toEqual([
        { value: 'z', label: 'Zero' },
        { value: 'a', label: 'Un' }
    ]);
    expect(choice.config.options).toEqual([
        { value: 'pending', label: 'En attente' }
    ]);
});
it('offers only relevant prompts and lists shared question controls once', () => {
    const s = wrap(
        field('mail', 'email'),
        field('home', 'address', { addressSearch: true }),
        field('work', 'address'),
        field('q', 'reference'),
        field('other', 'picklist', { allowOther: true, optionStyle: 'chips' }),
        { id: 'f', type: 'file' },
        { id: 'e', type: 'emojiScale' },
        { id: 'n', type: 'nps' },
        { id: 'r', type: 'rating' },
        { id: 'sc', type: 'scale' }
    );
    s.pages[0].sections[0].repeat = {};
    expect(values(s)).toMatchObject({
        'el:home.ui:AddressStreet': 'Street',
        'el:work.ui:AddressPostalCode': 'Zip / Postal code',
        'el:home.ui:AddressSearch': 'Search for an address',
        'el:q.placeholder': 'Search...',
        'el:other.ui:Other': 'Other…',
        'el:other.ui:OwnAnswerPlaceholder': 'Your own answer…',
        'el:e.ui:VeryUnhappy': 'Very unhappy',
        'el:e.ui:VeryHappy': 'Very happy',
        'question:AddFile': 'Add a file',
        'question:RemoveFile': 'Remove {0}',
        'question:EmailFormat': 'Enter a valid email address.',
        'question:PageOf': '{0} of {1}',
        'sec:s1.entryLabel': 'Entry {index}'
    });
    expect(Object.keys(values(s))).not.toContain('el:work.ui:AddressSearch');
    const keys = listTexts(s).map((x) => x.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.filter((k) => k === 'question:ResultOne')).toHaveLength(1);
    expect(keys.filter((k) => k.includes('.point:'))).toHaveLength(0);
    expect(keys).not.toContain('el:mail.placeholder');
    expect(keys).not.toContain('question:MoveUp');
    expect(keys).not.toContain('el:n.leftLabel');
});
it('keeps translated control labels local to one form and prunes them after the last matching question is removed', () => {
    const s = wrap({ id: 'f', type: 'file' }, { id: 'g', type: 'file' });
    const fr = setTranslation(s, 'fr', 'question:AddFile', 'Ajouter');
    questions(fr).shift();
    const saved = pruneTranslations(fr);
    expect(saved.translations.fr['question:AddFile']).toBe('Ajouter');
    expect(
        questions(localizeSpec(saved, 'fr'))[0].config.questionLabels
            .Final_Run_AddFile
    ).toBe('Ajouter');
    expect(questions(s)[1].config).toBeUndefined();
    questions(saved).pop();
    expect(pruneTranslations(saved).translations.fr).toEqual({});
});
it('flags missing substitution tokens and falls back safely until corrected', () => {
    const s = wrap({ id: 'rank', type: 'ranking' });
    const bad = setTranslation(s, 'fr', 'question:MoveUp', 'Monter');
    expect(
        translationStatus(bad, 'fr').find((x) => x.key === 'question:MoveUp')
    ).toMatchObject({ status: 'changed', invalidTokens: true });
    expect(questions(localizeSpec(bad, 'fr'))[0].config).toBeUndefined();
    const good = setTranslation(bad, 'fr', 'question:MoveUp', 'Monter {0}');
    expect(
        questions(localizeSpec(good, 'fr'))[0].config.questionLabels
            .Final_Run_MoveUp
    ).toBe('Monter {0}');
});

it('uses form-level display defaults and question overrides for dropdowns and sliders', () => {
    const s = wrap(
        field('field1', 'picklist', {
            options: [{ value: 'y', label: 'Yellow' }]
        }),
        field('field2', 'picklist', { renderAs: 'Radio_Buttons' }),
        field('field3', 'number', { leftLabel: 'Low', rightLabel: 'High' })
    );
    s.settings = { fieldDefaults: { number: 'Slider' } };
    expect(values(s)).toMatchObject({
        'el:field1.placeholder': 'Select an Option',
        'question:SliderRange': '{0}, {1} to {2}'
    });
    expect(values(s)['el:field2.placeholder']).toBeUndefined();
    const localized = localizeSpec(
        setTranslation(s, 'fr', 'el:field1.placeholder', 'Choisissez'),
        'fr'
    );
    expect(questions(localized)[0].placeholder).toBe('Choisissez');
});
it('localizes standard seeded scales but leaves custom points and their identities alone', () => {
    const s = wrap({
        type: 'matrix',
        id: 'm',
        config: {
            points: [
                { value: 1, label: 'Strongly disagree' },
                { value: 2, label: 'Sometimes' },
                { value: 3, label: 'Neutral' },
                { value: 4, label: 'Agree' },
                { value: 5, label: 'Strongly agree' }
            ]
        }
    });
    setLabelOverrides({
        Final_Run_StronglyDisagree: 'Jamais',
        Final_Run_Neutral: 'Neutre',
        Final_Run_Agree: 'Oui'
    });
    const [m] = questions(
        localizeSpec(setTranslation(s, 'fr', 'el:m.point:3', 'Sans avis'), 'fr')
    );
    expect(m.config.points.map((p) => p.label)).toEqual([
        'Jamais',
        'Sometimes',
        'Sans avis',
        'Oui',
        'Strongly agree'
    ]);
    expect(m.config.points.map((p) => p.value)).toEqual([1, 2, 3, 4, 5]);
});
it('shares required labels with the repeated table and includes its default headings only where used', () => {
    const s = wrap({ type: 'field', id: 'f', required: true });
    expect(values(s)['question:Actions']).toBeUndefined();
    s.pages[0].sections[0].repeat = { style: 'table' };
    expect(values(s)).toMatchObject({
        'question:Actions': 'Actions',
        'question:Row': 'Row'
    });
    const localized = localizeSpec(
        setTranslation(s, 'fr', 'question:Required', 'obligatoire'),
        'fr'
    );
    expect(
        localized.pages[0].sections[0].repeat.questionLabels.Final_Run_Required
    ).toBe('obligatoire');
    expect(
        questions(localized)[0].config.questionLabels.Final_Run_Required
    ).toBe('obligatoire');
});

it('keeps answer wording and every action in the main list, separating system prompts by role', () => {
    const s = wrap(
        matrix,
        { id: 'r', type: 'ranking' },
        { id: 'yes', type: 'yesNo' },
        { id: 'f', type: 'file', config: { multiple: true } },
        field('ref', 'reference'),
        field('other', 'picklist', { allowOther: true }),
        field('address', 'address', { addressSearch: true }),
        { id: 'scale', type: 'emojiScale' },
        {
            id: 'v',
            type: 'field',
            required: true,
            validation: [
                { type: 'required' },
                { id: 'vr', message: 'Pick at least one.' }
            ]
        }
    );
    s.pages[0].sections[0].repeat = { childObject: 'Contact', style: 'table' };
    const rows = listTexts(s);
    const primary = rows.filter((r) => !r.advanced).map((r) => r.key);
    expect(primary).toEqual(
        expect.arrayContaining([
            'el:service.point:1',
            'el:yes.yesLabel',
            'el:yes.noLabel',
            'el:other.ui:Other',
            'el:other.ui:OwnAnswerPlaceholder',
            'el:address.ui:AddressStreet',
            'el:ref.placeholder',
            'el:v.msg:vr',
            'el:scale.ui:Happy'
        ])
    );
    const actions = rows
        .filter((r) => r.buttonLabel && !r.advanced)
        .map((r) => r.key);
    expect(actions).toEqual(
        expect.arrayContaining([
            'submit.label',
            'submit.nextLabel',
            'submit.backLabel',
            'layout.advanceLabel',
            'done.buttonLabel',
            'sec:s1.addLabel',
            'sec:s1.removeLabel',
            'question:MoveUp',
            'question:MoveDown',
            'question:AddFile',
            'question:AddFiles',
            'question:RemoveFile',
            'question:Retry',
            'question:ClearNamed',
            'question:ClearSelection',
            'question:ViewAll',
            'question:Open'
        ])
    );
    expect(rows.filter((r) => r.advanced).map((r) => r.key)).toEqual(
        expect.arrayContaining([
            'question:NoMatches',
            'question:UploadPreparing',
            'question:Required',
            'question:ValueNotValid',
            'question:OtherAria',
            'question:EmojiOf',
            'question:AddressSearchHint',
            'question:RankMoved',
            'question:RowN',
            'sec:s1.entryLabel'
        ])
    );
    expect(rows.some((r) => r.advanced && r.buttonLabel)).toBe(false);
    s.pages[0].sections[0].repeat = {
        readOnly: true,
        childObject: 'Contact',
        entryLabel: 'Attendee {index}'
    };
    const entries = listTexts(s);
    expect(entries.find((r) => r.key === 'sec:s1.entryLabel').advanced).toBe(
        false
    );
    expect(
        entries.find((r) => r.key === 'question:TryAgain').buttonLabel
    ).toBeTruthy();
});

it('leaves missing, existing, and stale system overrides out of progress while keeping them available at runtime', () => {
    const s = wrap({ id: 'files', type: 'file' });
    const progress = { total: 8, done: 0, missing: 8, changed: 0, lost: 0 };
    expect(translationProgress(s, 'fr')).toEqual(progress);
    const translated = setTranslation(
        s,
        'fr',
        'question:UploadPreparing',
        'Preparation'
    );
    expect(translationProgress(translated, 'fr')).toEqual(progress);
    translated.translationSources.fr['question:UploadPreparing'] = 'old';
    const saved = pruneTranslations(JSON.parse(JSON.stringify(translated)));
    expect(translationProgress(saved, 'fr')).toEqual(progress);
    expect(
        translationStatus(saved, 'fr').find(
            (r) => r.key === 'question:UploadPreparing'
        ).status
    ).toBe('changed');
    expect(
        questions(localizeSpec(saved, 'fr'))[0].config.questionLabels
            .Final_Run_UploadPreparing
    ).toBe('Preparation');
    expect(
        translationProgress(
            setTranslation(saved, 'fr', 'question:AddFile', 'Ajouter'),
            'fr'
        )
    ).toEqual({ ...progress, done: 1, missing: 7 });
});
