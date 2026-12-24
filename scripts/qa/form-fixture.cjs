/* Synthetic form data shared by the browser checks (phone-check.cjs,
 * accessibility.cjs). It replaces a form's spec IN MEMORY, in the browser that
 * runs the check: nothing here is ever saved, and it holds no real answers.
 */
const opt = (label, value) => ({ label, value });
const fld = (id, label, config, extra = {}) => ({
    id,
    type: 'field',
    label,
    binding: null,
    labelPosition: 'top',
    required: false,
    config,
    ...extra
});
const blk = (id, type, label, config = {}) => ({
    id,
    type,
    label,
    binding: null,
    required: false,
    config
});
const choices = [
    opt('First option', 'o1'),
    opt('Second option', 'o2'),
    opt('Third option', 'o3')
];
const scales = (convo) => ({
    id: convo ? 's_convo' : 's_scales',
    title: convo ? 'Scales, conversational look' : 'Scales',
    style: convo ? '' : 'card',
    columns: 1,
    convo,
    elements: [
        blk('r5', 'rating', 'Rating 5', {
            max: 5,
            leftLabel: 'Poor',
            rightLabel: 'Great'
        }),
        blk('r10', 'rating', 'Rating 10', { max: 10 }),
        blk('s5', 'scale', 'Opinion 5', {
            size: 5,
            leftLabel: 'Disagree',
            rightLabel: 'Agree'
        }),
        blk('s7', 'scale', 'Opinion 7', {
            size: 7,
            leftLabel: 'Disagree',
            rightLabel: 'Agree'
        }),
        blk('s10', 'scale', 'Opinion 10', { size: 10 }),
        blk('em', 'emojiScale', 'Emoji 5'),
        blk('nps', 'nps', 'Zero to ten', {
            leftLabel: 'Not likely',
            rightLabel: 'Extremely likely'
        })
    ]
});
const sections = () => [
    {
        id: 's_basics',
        title: 'Basics',
        style: 'card',
        columns: 1,
        elements: [
            fld(
                'e_text',
                'Text field',
                { inputType: 'text' },
                { required: true, help: 'Help text' }
            ),
            fld('e_email', 'Email field', { inputType: 'email' }),
            fld('e_date', 'Date field', { inputType: 'date' }),
            fld('e_area', 'Text area', { inputType: 'textarea' })
        ]
    },
    {
        id: 's_choices',
        title: 'Choices',
        style: '',
        columns: 1,
        elements: [
            fld('e_drop', 'Dropdown field', {
                inputType: 'picklist',
                renderAs: 'Dropdown',
                options: choices
            }),
            fld('e_radio', 'Radio group', {
                inputType: 'picklist',
                renderAs: 'Radio_Buttons',
                options: choices
            }),
            fld('e_chips', 'Chip choice', {
                inputType: 'picklist',
                renderAs: 'Radio_Buttons',
                options: choices,
                optionStyle: 'chips'
            }),
            fld('e_cards', 'Card choice', {
                inputType: 'picklist',
                renderAs: 'Radio_Buttons',
                options: choices,
                optionStyle: 'cards'
            }),
            fld('e_check', 'Single checkbox', { inputType: 'checkbox' }),
            fld('e_toggle', 'Toggle field', {
                inputType: 'checkbox',
                renderAs: 'Toggle'
            }),
            fld('e_slider', 'Slider field', {
                inputType: 'number',
                renderAs: 'Slider',
                slider: { min: 0, max: 100, step: 5 }
            })
        ]
    },
    scales(false),
    scales(true),
    {
        id: 's_more',
        title: 'More survey questions',
        style: 'card',
        columns: 1,
        elements: [
            blk('q_likert', 'likert', 'Likert question'),
            blk('q_yesno', 'yesNo', 'Yes or no', {
                yesLabel: 'Yes',
                noLabel: 'No'
            }),
            blk('q_rank', 'ranking', 'Ranking question', { options: choices }),
            blk('q_matrix', 'matrix', 'Matrix question', {
                rows: [opt('First statement', 'r1')]
            })
        ]
    }
];
/** The kitchen sink as three pages, so a layout with navigation (steps, tabs, rail) draws real navigation. */
const pages = () => {
    const [basics, choices, scalesStandard, scalesConvo, more] = sections();
    return [
        { id: 'pg1', name: 'About you', sections: [basics, choices] },
        { id: 'pg2', name: 'Scales', sections: [scalesStandard, scalesConvo] },
        { id: 'pg3', name: 'More', sections: [more] }
    ];
};
const phoneSpec = (spec, density, layout) => {
    // a published guest spec carries pre-baked tokens that win over spec.theme
    delete spec.resolved;
    spec.theme = {
        name: 'editorialIvory',
        overrides: { density },
        source: 'builtin'
    };
    spec.header = {
        title: 'Phone width check',
        arrangement: 'stacked',
        style: 'standard'
    };
    spec.layout = {
        type: layout,
        maxWidth: 'medium',
        zonesDefault: { gap: 'md', arrangement: 'single' }
    };
    spec.pages = pages();
    delete spec.mapping;
};

/**
 * Walks a server response and hands every form spec in it to `change`, which
 * edits it in place. A spec rides either as an object or as a JSON string.
 */
const patchSpecs = (node, change) => {
    if (typeof node === 'string') {
        if (
            node.startsWith('{') &&
            node.includes('"specVersion"') &&
            node.includes('"layout"')
        ) {
            try {
                const spec = JSON.parse(node);
                change(spec);
                return JSON.stringify(spec);
            } catch {
                /* not a spec */
            }
        }
        return node;
    }
    if (Array.isArray(node)) {
        return node.map((n) => patchSpecs(n, change));
    }
    if (node && typeof node === 'object') {
        if (node.specVersion !== undefined && Array.isArray(node.pages)) {
            change(node);
            return node;
        }
        return Object.fromEntries(
            Object.entries(node).map(([k, v]) => [k, patchSpecs(v, change)])
        );
    }
    return node;
};

// ---- the accessibility fixtures ------------------------------------------------
const must = (message) => ({
    required: true,
    validation: [{ type: 'required', message }]
});
const campuses = [
    opt('North', 'north'),
    opt('South', 'south'),
    opt('Online', 'online')
];
const pictures = campuses.map((o) => ({
    ...o,
    alt: `${o.label} campus building`
}));
const choice = (id, label, config, extra) =>
    fld(
        id,
        label,
        {
            inputType: 'picklist',
            renderAs: 'Radio_Buttons',
            options: campuses,
            ...config
        },
        extra
    );
const need = (label) => must(`${label} is required.`);
const block = (id, type, label, config, extra) => ({
    ...blk(id, type, label, config),
    ...extra
});
const matrix = (id, label) =>
    block(
        id,
        'matrix',
        label,
        { rows: [opt('Clarity', 'clarity')] },
        need(label)
    );
const section = (id, title, elements, extra = {}) => ({
    id,
    title,
    style: 'card',
    columns: 1,
    elements,
    ...extra
});

/** One page per subject; a check takes only the pages it is about. */
const A11Y_PAGES = {
    about: () => ({
        id: 'pg_about',
        name: 'About you',
        sections: [
            section('s_about', 'Your details', [
                fld(
                    'e_mail',
                    'Email',
                    { inputType: 'text' },
                    must('Email is required.')
                )
            ])
        ]
    }),
    scales: () => ({
        id: 'pg_scales',
        name: 'Scales',
        sections: [
            section('s_rate', 'Your ratings', [
                blk('r5', 'rating', 'Rating 5', { max: 5 })
            ])
        ]
    }),
    last: () => ({
        id: 'pg_last',
        name: 'Finish',
        sections: [
            section('s_last', 'Anything else', [
                fld('e_note', 'Note', { inputType: 'text' })
            ])
        ]
    }),
    descriptions: () => ({
        id: 'pg_desc',
        name: 'Instructions',
        sections: [
            section('s_desc', 'Instructions', [
                fld(
                    'e_code',
                    'Text field',
                    { inputType: 'text' },
                    {
                        description: 'Include code 123',
                        ...must('Text field is required.')
                    }
                )
            ])
        ]
    }),
    // one of every kind of question, each with its own instructions
    described: () => ({
        id: 'pg_every',
        name: 'Every kind',
        sections: [
            section(
                's_every',
                'Every kind',
                [
                    ...sections().flatMap((s) =>
                        s.id === 's_convo' ? [] : s.elements
                    ),
                    fld('e_several', 'Several boxes', {
                        inputType: 'multipicklist',
                        renderAs: 'Checkbox_Group',
                        options: choices
                    }),
                    fld('e_addr', 'Home address', { inputType: 'address' }),
                    block('e_pics', 'imageChoice', 'Picture choice', {
                        multiple: false,
                        options: pictures
                    })
                ].map((el) => ({
                    ...el,
                    required: false,
                    help: undefined,
                    description: `About ${el.label}`
                }))
            )
        ]
    }),
    words: () => ({
        id: 'pg_words',
        name: 'Words',
        sections: [
            section('s_words', 'Words', [
                fld('e_first', 'First name', { inputType: 'text' }),
                block('b_words', 'richText', 'Welcome', {
                    html: '<p>Hello </p>'
                })
            ])
        ]
    }),
    consent: () => ({
        id: 'pg_consent',
        name: 'Consent',
        sections: [
            section('s_consent', 'Agreements', [
                block(
                    'c_authored',
                    'consent',
                    'I agree to the privacy policy',
                    {
                        html: '<p>We keep your answers for a year. Read the <a href="https://example.com/terms">full terms</a>.</p>'
                    },
                    must('Tick the box to continue.')
                ),
                block('c_blank', 'consent', '', {
                    html: '<p>Terms of an older form.</p>'
                })
            ])
        ]
    }),
    choices: () => ({
        id: 'pg_choices',
        name: 'Choices',
        sections: [
            section('s_single', 'One answer', [
                block(
                    'q_yesno',
                    'yesNo',
                    'Studied here before',
                    { yesLabel: 'Yes', noLabel: 'No' },
                    need('Studied here before')
                ),
                choice(
                    'e_chips',
                    'Campus chips',
                    { optionStyle: 'chips', allowOther: true },
                    need('Campus chips')
                ),
                choice(
                    'e_cards',
                    'Campus cards',
                    { optionStyle: 'cards' },
                    need('Campus cards')
                ),
                block(
                    'q_pic',
                    'imageChoice',
                    'Campus pictures',
                    { multiple: false, options: pictures },
                    need('Campus pictures')
                )
            ]),
            section('s_multi', 'Several answers', [
                choice(
                    'e_chipsm',
                    'Visit chips',
                    { optionStyle: 'chips', renderAs: 'Checkbox_Group' },
                    need('Visit chips')
                ),
                choice(
                    'e_cardsm',
                    'Visit cards',
                    { optionStyle: 'cards', renderAs: 'Checkbox_Group' },
                    need('Visit cards')
                ),
                choice(
                    'e_boxesm',
                    'Visit boxes',
                    { renderAs: 'Checkbox_Group' },
                    need('Visit boxes')
                ),
                block(
                    'q_picm',
                    'imageChoice',
                    'Visit pictures',
                    { multiple: true, options: pictures },
                    need('Visit pictures')
                )
            ])
        ]
    }),
    matrices: () => ({
        id: 'pg_matrix',
        name: 'Matrices',
        sections: [
            section(
                's_repeat',
                'Course',
                [matrix('m_teach', 'Teaching'), matrix('m_fac', 'Facilities')],
                {
                    repeat: {
                        childObject: 'Case',
                        relationshipField: 'ContactId',
                        entryLabel: 'Course {index}',
                        addLabel: 'Add course',
                        min: 2,
                        max: 3
                    }
                }
            )
        ]
    }),
    files: () => ({
        id: 'pg_files',
        name: 'Files',
        sections: [
            section('s_files', 'Documents', [
                block(
                    'f_trans',
                    'file',
                    'Transcript',
                    { accept: '.pdf' },
                    need('Transcript')
                ),
                block('f_addr', 'file', 'Proof of address', {
                    accept: '.pdf',
                    multiple: true
                })
            ])
        ]
    }),
    calculated: () => ({
        id: 'pg_calc',
        name: 'Order',
        sections: [
            section('s_calc', 'Order', [
                fld('el_qty', 'Quantity', { inputType: 'number' }),
                {
                    ...blk('el_total', 'formula', 'Order total', {
                        resultType: 'number',
                        decimals: 0,
                        blanks: 'zero',
                        showOnForm: true,
                        formula: '{!el_qty} * 5'
                    }),
                    formulaName: 'total'
                }
            ])
        ]
    })
};

const FRENCH = {
    'pg:pg_about.name': 'À propos de vous',
    'el:e_mail.label': 'Adresse courriel',
    'done.redirecting': 'La page suivante arrive…'
};

/**
 * A whole form for one accessibility check.
 * options: pages (keys of A11Y_PAGES), layout, layoutOptions, french (offer
 * French beside English), completion (after-submit settings), staged (upload
 * transport), name.
 */
const accessibilitySpec = (spec, options = {}) => {
    delete spec.resolved;
    delete spec.mapping;
    delete spec.languages;
    delete spec.translations;
    delete spec.translationSources;
    spec.theme = { name: 'editorialIvory', overrides: {}, source: 'builtin' };
    spec.header = {
        title: 'Accessibility check',
        arrangement: 'stacked',
        style: 'standard'
    };
    spec.layout = {
        type: options.layout || 'scroll',
        maxWidth: 'medium',
        options: { ...(options.layoutOptions || {}) },
        zonesDefault: { gap: 'md', arrangement: 'single' }
    };
    spec.settings = { completion: options.completion || { mode: 'screen' } };
    if (options.staged) {
        spec.settings.uploads = { transport: 'stagedV1' };
    }
    spec.submit = { label: 'Send', nextLabel: 'Next', backLabel: 'Back' };
    if (options.french) {
        spec.languages = {
            default: 'en_US',
            available: ['en_US', 'fr_CA'],
            showSwitcher: true
        };
        spec.translations = { fr_CA: FRENCH };
    }
    spec.pages = (options.pages || ['about', 'scales', 'last']).map((name) =>
        A11Y_PAGES[name]()
    );
};

module.exports = { phoneSpec, patchSpecs, accessibilitySpec, A11Y_PAGES };
