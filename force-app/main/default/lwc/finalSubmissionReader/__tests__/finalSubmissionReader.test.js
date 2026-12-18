import { createElement } from 'lwc';
import FinalSubmissionReader from 'c/finalSubmissionReader';
import getSubmission from '@salesforce/apex/FinalSubmissionController.getSubmission';

// The reader renders from the version that was FILLED IN (FREEFORM_SPEC D19).
// These tests are mostly about time travel: what a submission looks like
// after the form has moved on.
jest.mock(
    '@salesforce/apex/FinalSubmissionController.getSubmission',
    () => {
        const {
            createApexTestWireAdapter
        } = require('@salesforce/sfdx-lwc-jest');
        return { default: createApexTestWireAdapter(jest.fn()) };
    },
    { virtual: true }
);

const flush = () => new Promise((r) => setTimeout(r, 0));

function specWith(elements, sectionTitle = 'About you') {
    return JSON.stringify({
        form: { type: 'freeform' },
        pages: [
            {
                id: 'pg_1',
                sections: [{ id: 'sec_1', title: sectionTitle, elements }]
            }
        ]
    });
}

function answer(overrides) {
    return {
        elementKey: 'el_a',
        label: 'Original label',
        answerType: 'Text',
        unparsed: false,
        entryIndex: null,
        text: null,
        number: null,
        checked: false,
        date: null,
        dateTime: null,
        options: null,
        ...overrides
    };
}

async function mount(payload) {
    const el = createElement('c-final-submission-reader', {
        is: FinalSubmissionReader
    });
    el.recordId = 'a0Q1';
    document.body.appendChild(el);
    getSubmission.emit(payload);
    await flush();
    return el;
}

const rows = (el) =>
    [...el.shadowRoot.querySelectorAll('.sr-row')].map((r) => ({
        label: r.querySelector('.sr-label').textContent.trim(),
        value: r.querySelector('.sr-value').textContent.trim()
    }));

/** The statement lines inside a matrix group, in rendered order. */
const matrixLines = (el) =>
    [...el.shadowRoot.querySelectorAll('.sr-matrix-line')].map((r) => ({
        statement: r.querySelector('.sr-statement').textContent.trim(),
        value: r.querySelector('.sr-value').textContent.trim()
    }));

const base = {
    submissionNumber: 'FS-00000001',
    formName: 'Partner application',
    versionNumber: 2,
    submittedDate: '2026-09-19T10:00:00.000Z',
    submittedBy: 'Alex Adams',
    completionSeconds: 90,
    files: []
};

describe('c/finalSubmissionReader', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('shows answers in the order the form asked them', async () => {
        const el = await mount({
            ...base,
            specJson: specWith([
                { id: 'el_1', type: 'field', label: 'First question' },
                { id: 'el_2', type: 'field', label: 'Second question' }
            ]),
            answers: [
                answer({ elementKey: 'el_2', text: 'second' }),
                answer({ elementKey: 'el_1', text: 'first' })
            ]
        });
        expect(rows(el)).toEqual([
            { label: 'First question', value: 'first' },
            { label: 'Second question', value: 'second' }
        ]);
    });

    it('uses the wording of the version that was filled in, not today', async () => {
        // The version carries the wording as published; a later rename lives
        // in a different version and must not reach this submission.
        const el = await mount({
            ...base,
            specJson: specWith([
                { id: 'el_1', type: 'field', label: 'May we email you?' }
            ]),
            answers: [
                answer({
                    elementKey: 'el_1',
                    label: 'May we email you?',
                    answerType: 'Boolean',
                    checked: true
                })
            ]
        });
        expect(rows(el)).toEqual([
            { label: 'May we email you?', value: 'Yes' }
        ]);
    });

    it('marks a question that was asked and skipped', async () => {
        const el = await mount({
            ...base,
            specJson: specWith([
                { id: 'el_1', type: 'field', label: 'Asked' },
                { id: 'el_2', type: 'field', label: 'Skipped' },
                { id: 'el_3', type: 'field', label: 'Hidden' }
            ]),
            questionVisibilityJson: JSON.stringify({
                shown: ['el_1', 'el_2'],
                repeats: {}
            }),
            answers: [answer({ elementKey: 'el_1', text: 'given' })]
        });
        expect(rows(el)).toEqual([
            { label: 'Asked', value: 'given' },
            { label: 'Skipped', value: 'No answer' },
            { label: 'Hidden', value: 'Not shown' }
        ]);
        expect(el.shadowRoot.querySelector('.sr-skipped')).not.toBeNull();
    });

    it('keeps visibility unknown for unanswered historical questions', async () => {
        const el = await mount({
            ...base,
            specJson: specWith([
                { id: 'el_1', type: 'field', label: 'Optional' }
            ]),
            answers: []
        });
        expect(rows(el)).toEqual([
            { label: 'Optional', value: 'Visibility unknown' }
        ]);
    });

    it('reads skipped and hidden questions separately in each repeat entry', async () => {
        const spec = JSON.parse(
            specWith([
                { id: 'el_1', type: 'field', label: 'Company' },
                { id: 'el_2', type: 'field', label: 'Role' }
            ])
        );
        spec.pages[0].sections[0].repeat = {};
        const el = await mount({
            ...base,
            specJson: JSON.stringify(spec),
            questionVisibilityJson: JSON.stringify({
                shown: [],
                repeats: { sec_1: [['el_2'], []] }
            }),
            answers: [
                answer({ elementKey: 'el_1', entryIndex: 0, text: 'Acme' })
            ]
        });
        expect(rows(el)).toEqual([
            { label: 'Company (entry 1)', value: 'Acme' },
            { label: 'Role (entry 1)', value: 'Not shown' },
            { label: 'Company (entry 2)', value: 'No answer' },
            { label: 'Role (entry 2)', value: 'No answer' }
        ]);
    });

    it('keeps an answer whose question has since been removed', async () => {
        const el = await mount({
            ...base,
            specJson: specWith([
                { id: 'el_1', type: 'field', label: 'Still here' }
            ]),
            answers: [
                answer({ elementKey: 'el_1', text: 'yes' }),
                answer({
                    elementKey: 'el_gone',
                    label: 'Deleted question',
                    text: 'still meaningful'
                })
            ]
        });
        const found = rows(el);
        expect(found).toContainEqual({
            label: 'Deleted question',
            value: 'still meaningful'
        });
        expect(el.shadowRoot.textContent).toContain(
            'Questions no longer on this form'
        );
    });

    it('shows an unparsed value as raw text with a note', async () => {
        const el = await mount({
            ...base,
            specJson: specWith([
                {
                    id: 'el_n',
                    type: 'field',
                    label: 'How many',
                    config: { inputType: 'number' }
                }
            ]),
            answers: [
                answer({
                    elementKey: 'el_n',
                    answerType: 'Number',
                    unparsed: true,
                    text: 'about ten'
                })
            ]
        });
        expect(rows(el)[0].value).toContain('about ten');
        expect(
            el.shadowRoot.querySelector('.sr-unparsed').textContent
        ).toContain('did not look like a number');
    });

    it('names chosen options using that version choice list', async () => {
        const el = await mount({
            ...base,
            specJson: specWith([
                {
                    id: 'el_pick',
                    type: 'field',
                    label: 'Pick some',
                    config: {
                        inputType: 'picklist',
                        options: [
                            { value: 'a', label: 'Apples' },
                            { value: 'b', label: 'Bananas' }
                        ]
                    }
                }
            ]),
            answers: [
                answer({
                    elementKey: 'el_pick',
                    answerType: 'Options',
                    options: JSON.stringify(['a', 'b'])
                })
            ]
        });
        expect(rows(el)[0].value).toBe('Apples, Bananas');
    });

    it('groups a matrix under its question, statement by statement', async () => {
        const el = await mount({
            ...base,
            specJson: specWith([
                {
                    id: 'el_m',
                    type: 'matrix',
                    label: 'How much do you agree',
                    config: {
                        rows: [
                            { value: 'r1', label: 'It was clear' },
                            { value: 'r2', label: 'It was quick' }
                        ]
                    }
                }
            ]),
            answers: [
                answer({
                    elementKey: 'el_m:r1',
                    answerType: 'Number',
                    number: 4
                }),
                answer({
                    elementKey: 'el_m:r2',
                    answerType: 'Number',
                    number: 2
                })
            ]
        });
        expect(rows(el).map((r) => r.label)).toEqual(['How much do you agree']);
        expect(matrixLines(el)).toEqual([
            { statement: 'It was clear', value: 'Strongly agree (4)' },
            { statement: 'It was quick', value: 'Neutral (2)' }
        ]);
    });

    it('reads a matrix from the submitted scale and retains an unknown score', async () => {
        const el = await mount({
            ...base,
            specJson: specWith([
                {
                    id: 'm',
                    type: 'matrix',
                    label: 'Feedback',
                    config: {
                        rows: ['a', 'b', 'c'].map((value) => ({
                            value,
                            label: value
                        })),
                        points: [
                            { value: '0x1', label: 'No opinion' },
                            { value: '01', label: 'Excellent' },
                            { value: 'next', label: 'Follow up' }
                        ]
                    }
                }
            ]),
            answers: [
                answer({ elementKey: 'm:a', answerType: 'Number', number: 1 }),
                answer({
                    elementKey: 'm:b',
                    answerType: 'Choice',
                    text: 'next'
                }),
                answer({ elementKey: 'm:c', answerType: 'Number', number: 17 })
            ]
        });
        expect(matrixLines(el).map((line) => line.value)).toEqual([
            'Excellent (1)',
            'Follow up',
            '17'
        ]);
    });

    it('uses English defaults even with a partial French matrix override', async () => {
        const spec = JSON.parse(
            specWith([
                {
                    id: 'm',
                    type: 'matrix',
                    label: 'Service',
                    config: {
                        rows: [
                            { value: 'a', label: 'Delivery' },
                            { value: 'b', label: 'Contact' },
                            { value: 'c', label: 'Support' }
                        ]
                    }
                }
            ])
        );
        spec.languages = { default: 'en_US', available: ['en_US', 'fr'] };
        spec.translations = {
            fr: { 'el:m.point:2': 'Sans avis', 'el:m.row:a': 'Livraison' }
        };
        const el = await mount({
            ...base,
            language: 'fr',
            specJson: JSON.stringify(spec),
            answers: ['a', 'b', 'c'].map((id, i) =>
                answer({
                    elementKey: 'm:' + id,
                    answerType: 'Number',
                    number: i + 2
                })
            )
        });
        expect(matrixLines(el)).toEqual([
            { statement: 'Delivery', value: 'Neutral (2)' },
            { statement: 'Contact', value: 'Agree (3)' },
            { statement: 'Support', value: 'Strongly agree (4)' }
        ]);
        expect(el.shadowRoot.querySelector('.sr-meta').textContent).toContain(
            'Completed in French'
        );
        // each part is its own span (the CSS draws " · " between them), so
        // a template can never glue a dot to its neighbour again
        const parts = Array.from(
            el.shadowRoot.querySelectorAll('.sr-meta > span'),
            (span) => span.textContent.trim()
        );
        expect(parts[parts.length - 1]).toBe('Completed in French');
        expect(parts.every((part) => !part.includes('·'))).toBe(true);
    });

    it('uses the published non-English defaults even without access to the respondent language', async () => {
        const spec = JSON.parse(
            specWith([
                {
                    id: 'm',
                    type: 'matrix',
                    config: { rows: [{ value: 'a', label: 'Accueil' }] }
                },
                { id: 'yn', type: 'yesNo', label: 'Accepter ?' }
            ])
        );
        spec.languages = { default: 'fr', available: ['fr', 'es'] };
        const el = await mount({
            ...base,
            specJson: JSON.stringify(spec),
            defaultLabels: {
                Final_Run_Agree: 'D’accord',
                Final_Run_Yes: 'Oui'
            },
            answers: [
                answer({ elementKey: 'm:a', answerType: 'Number', number: 3 }),
                answer({
                    elementKey: 'yn',
                    answerType: 'Boolean',
                    checked: true
                })
            ]
        });
        expect(matrixLines(el)).toEqual([
            { statement: 'Accueil', value: 'D’accord (3)' }
        ]);
        expect(
            el.shadowRoot.querySelector('.sr-meta').textContent
        ).not.toContain('Completed in');
        expect(el.shadowRoot.textContent).toContain('Oui');
    });

    it('uses original choice labels and leaves the respondent’s words untouched', async () => {
        const spec = JSON.parse(
            specWith([
                {
                    id: 'q',
                    type: 'field',
                    label: 'Plan',
                    config: { options: [{ value: 'a', label: 'Basic' }] }
                },
                {
                    id: 'bool',
                    type: 'yesNo',
                    label: 'Permission',
                    config: { yesLabel: 'Allowed', noLabel: 'Declined' }
                },
                { id: 'note', type: 'field', label: 'Comment' }
            ])
        );
        spec.languages = { default: 'en_US', available: ['en_US', 'fr_CA'] };
        spec.translations = {
            fr_CA: {
                'el:q.label': 'Forfait',
                'el:q.opt:a': 'Simple',
                'el:bool.noLabel': 'Refusé',
                'el:note.label': 'Remarque'
            }
        };
        const el = await mount({
            ...base,
            language: 'fr_CA',
            specJson: JSON.stringify(spec),
            answers: [
                answer({ elementKey: 'q', answerType: 'Choice', text: 'a' }),
                answer({
                    elementKey: 'bool',
                    answerType: 'Boolean',
                    checked: false
                }),
                answer({ elementKey: 'note', text: 'Tout va bien !' })
            ]
        });
        expect(rows(el)).toEqual([
            { label: 'Plan', value: 'Basic' },
            { label: 'Permission', value: 'Declined' },
            { label: 'Comment', value: 'Tout va bien !' }
        ]);
        expect(el.shadowRoot.querySelector('.sr-meta').textContent).toMatch(
            /Completed in (Canadian French|French \(Canada\))/
        );
    });

    it('reads authored statements and scores from the original published version', async () => {
        const spec = JSON.parse(
            specWith([
                {
                    id: 'm',
                    type: 'matrix',
                    label: 'Rating',
                    config: {
                        rows: [{ value: 'r', label: 'Service' }],
                        points: [{ value: 1, label: 'Very satisfied' }]
                    }
                }
            ])
        );
        spec.languages = { default: 'en', available: ['en', 'fr'] };
        spec.translations = {
            fr: {
                'el:m.point:1': 'Très satisfait',
                'el:m.row:r': 'Accueil'
            }
        };
        const el = await mount({
            ...base,
            language: 'fr',
            specJson: JSON.stringify(spec),
            answers: [
                answer({ elementKey: 'm:r', answerType: 'Number', number: 1 })
            ]
        });
        expect(matrixLines(el)).toEqual([
            { statement: 'Service', value: 'Very satisfied (1)' }
        ]);
    });

    it('shows the saved score when distinct choices have the same decimal value', async () => {
        const el = await mount({
            ...base,
            specJson: specWith([
                {
                    id: 'm',
                    type: 'matrix',
                    config: {
                        rows: [{ value: 'r', label: 'Service' }],
                        points: [
                            { value: '01', label: 'First' },
                            { value: 1, label: 'Second' }
                        ]
                    }
                }
            ]),
            answers: [
                answer({ elementKey: 'm:r', answerType: 'Number', number: 1 })
            ]
        });
        expect(matrixLines(el)[0].value).toBe('1');
    });

    // The reader used to walk the stored ANSWERS, so a matrix came out in
    // whatever order the query returned it.
    it('keeps the statement order the version asked in, not the stored order', async () => {
        const el = await mount({
            ...base,
            specJson: specWith([
                {
                    id: 'el_m',
                    type: 'matrix',
                    label: 'Agree?',
                    config: {
                        rows: [
                            { value: 'r1', label: 'First asked' },
                            { value: 'r2', label: 'Second asked' },
                            { value: 'r3', label: 'Third asked' }
                        ]
                    }
                }
            ]),
            // deliberately out of order, as a query may well return them
            answers: [
                answer({ elementKey: 'el_m:r3', text: 'third' }),
                answer({ elementKey: 'el_m:r1', text: 'first' }),
                answer({ elementKey: 'el_m:r2', text: 'second' })
            ]
        });
        expect(matrixLines(el).map((l) => l.statement)).toEqual([
            'First asked',
            'Second asked',
            'Third asked'
        ]);
    });

    // A skipped statement used to vanish entirely, which made a matrix the
    // one question type where a deliberate skip was invisible.
    it('shows a skipped statement as No answer rather than dropping it', async () => {
        const el = await mount({
            ...base,
            specJson: specWith([
                {
                    id: 'el_m',
                    type: 'matrix',
                    label: 'Agree?',
                    config: {
                        rows: [
                            { value: 'r1', label: 'Answered this' },
                            { value: 'r2', label: 'Skipped this' }
                        ]
                    }
                }
            ]),
            answers: [answer({ elementKey: 'el_m:r1', text: 'yes' })]
        });
        expect(matrixLines(el)).toEqual([
            { statement: 'Answered this', value: 'yes' },
            { statement: 'Skipped this', value: 'No answer' }
        ]);
    });

    it('reads a single choice by its label, not its stored key', async () => {
        const el = await mount({
            ...base,
            specJson: specWith([
                {
                    id: 'el_a',
                    type: 'field',
                    label: 'Customer tier',
                    config: {
                        options: [
                            { value: 'vip', label: 'Priority customer' },
                            { value: 'std', label: 'Standard' }
                        ]
                    }
                }
            ]),
            answers: [answer({ answerType: 'Choice', text: 'vip' })]
        });
        expect(rows(el)).toEqual([
            { label: 'Customer tier', value: 'Priority customer' }
        ]);
    });

    it('matches a numeric option value against its stored string', async () => {
        const el = await mount({
            ...base,
            specJson: specWith([
                {
                    id: 'el_a',
                    type: 'field',
                    label: 'How many',
                    config: { options: [{ value: 1, label: 'Just one' }] }
                }
            ]),
            answers: [answer({ answerType: 'Choice', text: '1' })]
        });
        expect(rows(el)[0].value).toBe('Just one');
    });

    // An author who deletes an option does not make the answer untrue.
    it('falls back to the stored key when the option is gone', async () => {
        const el = await mount({
            ...base,
            specJson: specWith([
                {
                    id: 'el_a',
                    type: 'field',
                    label: 'Customer tier',
                    config: { options: [{ value: 'std', label: 'Standard' }] }
                }
            ]),
            answers: [answer({ answerType: 'Choice', text: 'vip' })]
        });
        expect(rows(el)[0].value).toBe('vip');
    });

    it('renders email, phone and url as links', async () => {
        const el = await mount({
            ...base,
            specJson: specWith([
                { id: 'el_e', type: 'field', label: 'Email' },
                { id: 'el_p', type: 'field', label: 'Phone' },
                { id: 'el_u', type: 'field', label: 'Site' }
            ]),
            answers: [
                answer({
                    elementKey: 'el_e',
                    answerType: 'Email',
                    text: 'a@b.test'
                }),
                answer({
                    elementKey: 'el_p',
                    answerType: 'Phone',
                    text: '555-0100'
                }),
                answer({
                    elementKey: 'el_u',
                    answerType: 'URL',
                    text: 'https://example.test'
                })
            ]
        });
        expect(
            el.shadowRoot.querySelector('lightning-formatted-email').value
        ).toBe('a@b.test');
        expect(
            el.shadowRoot.querySelector('lightning-formatted-phone').value
        ).toBe('555-0100');
        expect(
            el.shadowRoot.querySelector('lightning-formatted-url').value
        ).toBe('https://example.test');
    });

    it('makes an attached file openable rather than just naming it', async () => {
        const el = await mount({
            ...base,
            specJson: specWith([
                { id: 'el_a', type: 'field', label: 'Anything' }
            ]),
            answers: [answer({ text: 'hello' })],
            files: [
                {
                    id: '068000000000001',
                    documentId: '069000000000001',
                    title: 'CV.pdf',
                    extension: 'pdf',
                    size: 2 * 1024 * 1024
                }
            ]
        });
        const open = el.shadowRoot.querySelector('.sr-file-open');
        // a lightning-button: its words are the label
        expect(open.label).toBe('CV.pdf');
        expect(open.dataset.id).toBe('069000000000001');
        expect(
            el.shadowRoot.querySelector('.sr-file-detail').textContent.trim()
        ).toBe('PDF · 2.0 MB');
    });

    it('ignores content blocks, which are not answers', async () => {
        const el = await mount({
            ...base,
            specJson: specWith([
                { id: 'el_rt', type: 'richText', label: 'Some heading' },
                { id: 'el_1', type: 'field', label: 'Real question' }
            ]),
            answers: [answer({ elementKey: 'el_1', text: 'answer' })]
        });
        expect(rows(el)).toEqual([{ label: 'Real question', value: 'answer' }]);
    });

    it('shows an Address answer as its formatted lines, breaks kept', async () => {
        const el = await mount({
            ...base,
            specJson: specWith([
                { id: 'el_a', type: 'field', label: 'Home address' }
            ]),
            answers: [
                answer({
                    answerType: 'Address',
                    text: '1 Market St\nSan Francisco\nCA 94105\nUnited States'
                })
            ]
        });
        const span = el.shadowRoot.querySelector('.sr-address');
        expect(span).not.toBeNull();
        expect(span.textContent).toBe(
            '1 Market St\nSan Francisco\nCA 94105\nUnited States'
        );
        expect(rows(el)[0].label).toBe('Home address');
    });

    it('shows a calculated answer as the form showed it, and an error as #Error! (#78)', async () => {
        const calc = (id, label, resultType, decimals) => ({
            id,
            type: 'formula',
            label,
            config: { resultType, decimals, formula: '1', showOnForm: true },
            render: { currencyCode: 'USD' }
        });
        const el = await mount({
            ...base,
            specJson: specWith([
                calc('el_total', 'Your total', 'currency', 2),
                calc('el_share', 'Your share', 'percent', 1),
                calc('el_avg', 'Average', 'number', 2)
            ]),
            answers: [
                answer({
                    elementKey: 'el_total',
                    answerType: 'Number',
                    number: 396
                }),
                answer({
                    elementKey: 'el_share',
                    answerType: 'Number',
                    number: 12.5
                }),
                answer({
                    elementKey: 'el_avg',
                    answerType: 'Number',
                    error: true
                })
            ]
        });
        expect(rows(el)).toEqual([
            { label: 'Your total', value: '$396.00' },
            { label: 'Your share', value: '12.5%' },
            { label: 'Average', value: '#Error!' }
        ]);
    });

    it('reports a load failure instead of rendering nothing', async () => {
        const el = createElement('c-final-submission-reader', {
            is: FinalSubmissionReader
        });
        el.recordId = 'a0Q1';
        document.body.appendChild(el);
        // the adapter wraps what it is given as error.body
        getSubmission.error({ message: 'No access' });
        await flush();
        expect(el.shadowRoot.querySelector('.sr-error').textContent).toContain(
            'No access'
        );
    });
});
