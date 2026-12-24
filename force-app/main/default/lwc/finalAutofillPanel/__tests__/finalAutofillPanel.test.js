import { createElement } from 'lwc';
import FinalAutofillPanel from 'c/finalAutofillPanel';
import mintRecordLink from '@salesforce/apex/FinalStudioController.mintRecordLink';
import mintTrackedLink from '@salesforce/apex/FinalStudioController.mintTrackedLink';
import invalidateLinks from '@salesforce/apex/FinalStudioController.invalidateLinks';

jest.mock(
    '@salesforce/apex/FinalStudioController.mintRecordLink',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalStudioController.mintTrackedLink',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalStudioController.invalidateLinks',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const flush = () => new Promise((r) => setTimeout(r, 0));

const SAMPLE_SPEC = {
    form: {
        type: 'form',
        targetObject: 'Job_Application__c'
    },
    pages: [
        {
            id: 'p1',
            sections: [
                {
                    id: 's1',
                    elements: [
                        {
                            id: 'el_contact_lookup',
                            type: 'field',
                            label: 'Contact Lookup',
                            binding: { referenceTo: 'Contact' },
                            config: { inputType: 'reference' }
                        },
                        {
                            id: 'el_first_name',
                            type: 'field',
                            label: 'First Name',
                            config: { inputType: 'text' }
                        },
                        {
                            id: 'el_email',
                            type: 'field',
                            label: 'Email Address',
                            config: { inputType: 'email' }
                        }
                    ]
                }
            ]
        }
    ],
    settings: {
        prefill: {
            rulesVersion: 1,
            autofillRules: [
                {
                    id: 'af_1',
                    name: 'Contact Link Prefill',
                    enabled: true,
                    policy: 'preserveEdits',
                    source: {
                        type: 'link',
                        objectApiName: 'Contact'
                    },
                    mappings: [
                        {
                            id: 'm1',
                            from: 'FirstName',
                            to: 'el_first_name',
                            guestAllowed: true
                        }
                    ]
                }
            ]
        }
    }
};

function mount(props = {}) {
    const el = createElement('c-final-autofill-panel', {
        is: FinalAutofillPanel
    });
    Object.assign(el, props);
    document.body.appendChild(el);
    return el;
}

describe('c-final-autofill-panel', () => {
    beforeEach(() => {
        mintRecordLink.mockResolvedValue({ query: 'c__rt=token123' });
        mintTrackedLink.mockResolvedValue({ query: 'c__rt=token456' });
        invalidateLinks.mockResolvedValue({ ok: true });
    });

    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
    });

    it('renders empty state when no rules exist and asks for a new rule on Add rule', async () => {
        const el = mount({ spec: { pages: [] } });
        await flush();

        expect(el.shadowRoot.querySelector('.ap-empty-title').textContent).toBe(
            'Fill answers from Salesforce records'
        );

        const got = [];
        el.addEventListener('editautofillrule', (e) => got.push(e.detail));
        el.shadowRoot.querySelector('.ap-btn-primary').click();
        await flush();

        // a new rule opens in the Studio dialog
        expect(got).toEqual([{ rule: null }]);
    });

    it('renders rule list with cards, badges, and toggles rule state', async () => {
        const el = mount({ spec: SAMPLE_SPEC });
        await flush();

        const cards = el.shadowRoot.querySelectorAll('.ap-rule-card');
        expect(cards.length).toBe(1);
        expect(cards[0].querySelector('.ap-card-name').textContent).toBe(
            'Contact Link Prefill'
        );
        expect(cards[0].querySelector('.ap-badge-source').textContent).toBe(
            'Link: Contact'
        );

        const rulesListener = jest.fn();
        const specListener = jest.fn();
        el.addEventListener('ruleschange', rulesListener);
        el.addEventListener('specchange', specListener);

        const toggle = cards[0].querySelector('lightning-input');
        toggle.checked = false;
        toggle.dispatchEvent(new CustomEvent('change'));
        await flush();

        expect(rulesListener).toHaveBeenCalled();
        expect(rulesListener.mock.calls[0][0].detail.rules[0].enabled).toBe(
            false
        );
        expect(specListener).toHaveBeenCalled();
    });

    it('deletes a rule when delete button clicked', async () => {
        const el = mount({ spec: SAMPLE_SPEC });
        await flush();

        const rulesListener = jest.fn();
        el.addEventListener('ruleschange', rulesListener);

        const delBtn = el.shadowRoot.querySelector('.ap-delete-btn');
        delBtn.click();
        await flush();

        expect(rulesListener).toHaveBeenCalled();
        expect(rulesListener.mock.calls[0][0].detail.rules.length).toBe(0);
    });

    it.each([
        ['', 'Link ending (add it to the form address)'],
        ['https://example.com/forms', 'Personalized public link']
    ])(
        'shows the personalized link for public page %s',
        async (page, label) => {
            const query = '?c__formId=a00123&c__rt=token123';
            mintRecordLink.mockResolvedValue({
                query,
                url: page ? page + query : null
            });
            const el = mount({
                spec: SAMPLE_SPEC,
                formId: 'a00123',
                activeVersionId: 'v001'
            });
            await flush();

            // Edit rule
            el.shadowRoot
                .querySelector('lightning-button-icon[title="Edit rule"]')
                .click();
            await flush();

            expect(el.shadowRoot.querySelector('.ap-mint-form')).not.toBeNull();

            const recordIdInput = el.shadowRoot.querySelector(
                '.ap-mint-form lightning-input'
            );
            recordIdInput.value = '003000000000123AAA';
            recordIdInput.dispatchEvent(new CustomEvent('change'));
            await flush();

            const createBtn = el.shadowRoot.querySelector(
                '.ap-mint-actions .ap-btn-primary'
            );
            createBtn.click();
            await flush();

            expect(mintRecordLink).toHaveBeenCalledWith({
                formId: 'a00123',
                recordId: '003000000000123AAA'
            });
            const result = el.shadowRoot.querySelector(
                '.ap-minted-result lightning-input'
            );
            expect(result.label).toBe(label);
            expect(result.value).toBe(page + query);
        }
    );

    it.each([false, true])(
        'gates link creation until a Published version is available (tracked=%s)',
        async (tracked) => {
            const el = mount({ spec: SAMPLE_SPEC, formId: 'a00123' });
            const [record, track] = el.shadowRoot.querySelectorAll(
                '.ap-mint-form lightning-input'
            );
            record.value = '003000000000123AAA';
            record.dispatchEvent(new CustomEvent('change'));
            track.checked = tracked;
            track.dispatchEvent(new CustomEvent('change'));
            await flush();

            const create = el.shadowRoot.querySelector(
                '.ap-mint-actions .ap-btn-primary'
            );
            expect(
                el.shadowRoot.querySelector('.ap-note').textContent.trim()
            ).toBe('Publish this form before creating a personal link.');
            expect(create.disabled).toBe(true);
            create.dispatchEvent(new CustomEvent('click'));
            expect(mintRecordLink).not.toHaveBeenCalled();
            expect(mintTrackedLink).not.toHaveBeenCalled();
            expect(
                el.shadowRoot.querySelector('.ap-stop-trigger').disabled
            ).toBe(false);

            el.activeVersionId = 'v001';
            await flush();
            expect(
                el.shadowRoot.querySelector('.ap-mint-section .ap-note')
            ).toBeNull();
            expect(create.disabled).toBe(false);
            create.click();
            await flush();
            expect(
                tracked ? mintTrackedLink : mintRecordLink
            ).toHaveBeenCalledWith(
                expect.objectContaining({
                    formId: 'a00123',
                    recordId: '003000000000123AAA'
                })
            );
        }
    );

    describe('Stop earlier links asks inline, never with lightning/confirm', () => {
        const openPanel = async () => {
            const el = mount({
                spec: SAMPLE_SPEC,
                formId: 'a00123',
                activeVersionId: 'v001'
            });
            await flush();
            return el;
        };
        const $ = (el, sel) => el.shadowRoot.querySelector(sel);
        // The buttons are lightning-button (IMPL_PLAN_STUDIO_COMPONENT_SWAP),
        // which pass focus() to their inner button in the org. Jest's stand-in
        // cannot hold focus, so record which element was asked to take it.
        let focused;
        let focusSpy;
        beforeEach(() => {
            focused = null;
            focusSpy = jest
                .spyOn(HTMLElement.prototype, 'focus')
                .mockImplementation(function focus() {
                    focused = this;
                });
        });
        afterEach(() => {
            focusSpy.mockRestore();
        });

        it('shows the question with focus on Cancel, and Cancel stops nothing', async () => {
            const el = await openPanel();
            const trigger = $(el, '.ap-stop-trigger');
            expect(trigger.label).toBe('Stop earlier links');
            expect($(el, '[role="alertdialog"]')).toBeNull();

            trigger.click();
            await flush();

            const ask = $(el, '[role="alertdialog"]');
            expect(ask).not.toBeNull();
            expect($(el, '.ap-stop-title').textContent.trim()).toBe(
                'Stop every link made so far?'
            );
            expect(focused).toBe($(el, '.ap-stop-cancel'));
            expect(trigger.getAttribute('aria-expanded')).toBe('true');

            $(el, '.ap-stop-cancel').click();
            await flush();

            expect($(el, '[role="alertdialog"]')).toBeNull();
            expect(invalidateLinks).not.toHaveBeenCalled();
            expect(focused).toBe($(el, '.ap-stop-trigger'));
            expect(trigger.getAttribute('aria-expanded')).toBe('false');
        });

        it('Escape closes the question like Cancel', async () => {
            const el = await openPanel();
            $(el, '.ap-stop-trigger').click();
            await flush();

            $(el, '[role="alertdialog"]').dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
            );
            await flush();

            expect($(el, '[role="alertdialog"]')).toBeNull();
            expect(invalidateLinks).not.toHaveBeenCalled();
            expect(focused).toBe($(el, '.ap-stop-trigger'));
        });

        it('Stop links stops them, says so, and hands focus back', async () => {
            const el = await openPanel();
            $(el, '.ap-stop-trigger').click();
            await flush();
            $(el, '.ap-stop-confirm').click();
            await flush();
            await flush();

            expect(invalidateLinks).toHaveBeenCalledWith({ formId: 'a00123' });
            expect($(el, '[role="alertdialog"]')).toBeNull();
            expect($(el, '.ap-notice-inline').textContent).toBe(
                'Earlier links are stopped. Links you make from now on will work.'
            );
            expect($(el, '.ap-notice-inline').getAttribute('role')).toBe(
                'status'
            );
            expect(focused).toBe($(el, '.ap-stop-trigger'));
        });

        it('while stopping, the button says so and cannot ask again', async () => {
            let finish;
            invalidateLinks.mockReturnValue(
                new Promise((r) => {
                    finish = r;
                })
            );
            const el = await openPanel();
            $(el, '.ap-stop-trigger').click();
            await flush();
            $(el, '.ap-stop-confirm').click();
            await flush();

            const trigger = $(el, '.ap-stop-trigger');
            expect(trigger.label).toBe('Stopping…');
            expect(trigger.disabled).toBe(true);
            expect($(el, '.ap-mint-actions .ap-btn-primary').label).toBe(
                'Create link'
            );
            trigger.click();
            await flush();
            expect($(el, '[role="alertdialog"]')).toBeNull();

            finish({ ok: true });
            await flush();
            await flush();
            expect($(el, '.ap-stop-trigger').label).toBe('Stop earlier links');
        });

        it('says so plainly when stopping fails', async () => {
            invalidateLinks.mockRejectedValue({ body: {} });
            const el = await openPanel();
            $(el, '.ap-stop-trigger').click();
            await flush();
            $(el, '.ap-stop-confirm').click();
            await flush();
            await flush();

            expect($(el, '.ap-error-inline').textContent).toBe(
                "Couldn't stop earlier links."
            );
            expect($(el, '.ap-error-inline').getAttribute('role')).toBe(
                'alert'
            );
            expect($(el, '.ap-notice-inline')).toBeNull();
        });
    });

    describe('rules open in the Studio dialog (IMPL_PLAN_F2_AUTOFILL 6.1, 8)', () => {
        it('Add and Edit ask the Studio to open the rule, and never edit here', async () => {
            const el = mount({ spec: SAMPLE_SPEC, formType: 'freeform' });
            const got = [];
            el.addEventListener('editautofillrule', (e) => got.push(e.detail));
            await flush();
            el.shadowRoot
                .querySelector('lightning-button[title="Add rule"]')
                .click();
            el.shadowRoot
                .querySelector('lightning-button-icon[title="Edit rule"]')
                .click();
            await flush();
            expect(got[0]).toEqual({ rule: null });
            expect(got[1].rule.id).toBe(
                SAMPLE_SPEC.settings.prefill.autofillRules[0].id
            );
        });

        it.each(['form', 'survey'])(
            'a %s opens the dialog too',
            async (formType) => {
                const el = mount({ spec: SAMPLE_SPEC, formType });
                const got = [];
                el.addEventListener('editautofillrule', (e) =>
                    got.push(e.detail)
                );
                await flush();
                el.shadowRoot
                    .querySelector('lightning-button-icon[title="Edit rule"]')
                    .click();
                await flush();
                expect(got[0].rule.id).toBe(
                    SAMPLE_SPEC.settings.prefill.autofillRules[0].id
                );
            }
        );

        it('a survey link rule reads its connected object in the list', async () => {
            const spec = JSON.parse(JSON.stringify(SAMPLE_SPEC));
            spec.form = { type: 'survey', primaryContextObject: 'Contact' };
            spec.settings.prefill.autofillRules = [
                {
                    id: 'af_s',
                    enabled: true,
                    source: { type: 'link' },
                    mappings: []
                }
            ];
            const el = mount({ spec, formType: 'survey' });
            await flush();
            const text = el.shadowRoot.textContent;
            expect(text).toContain("Survey's record: Contact");
            expect(text).not.toContain('Source object missing');
        });

        it('makes links under the list when a link rule is on', async () => {
            const el = mount({
                spec: SAMPLE_SPEC,
                formType: 'freeform',
                formId: 'a00123',
                activeVersionId: 'v001'
            });
            await flush();
            expect(el.shadowRoot.querySelector('.ap-mint-form')).not.toBeNull();
        });
    });

    it('number and single-choice questions are fillable, not flagged (6.7)', async () => {
        const spec = {
            pages: [
                {
                    id: 'p1',
                    sections: [
                        {
                            id: 's1',
                            elements: [
                                {
                                    id: 'el_rev',
                                    type: 'field',
                                    label: 'Revenue',
                                    config: { inputType: 'number' }
                                },
                                {
                                    id: 'el_ind',
                                    type: 'field',
                                    label: 'Industry',
                                    config: {
                                        inputType: 'picklist',
                                        renderAs: 'Dropdown'
                                    }
                                }
                            ]
                        }
                    ]
                }
            ],
            settings: {
                prefill: {
                    rulesVersion: 1,
                    autofillRules: [
                        {
                            id: 'af_1',
                            enabled: true,
                            source: { type: 'link', objectApiName: 'Account' },
                            mappings: [
                                { from: 'AnnualRevenue', to: 'el_rev' },
                                { from: 'Industry', to: 'el_ind' },
                                { from: 'Name', to: 'el_gone' }
                            ]
                        }
                    ]
                }
            }
        };
        const el = mount({ spec, formType: 'freeform' });
        await flush();
        const errors = Array.from(
            el.shadowRoot.querySelectorAll('.ap-card-errors')
        ).map((e) => e.textContent);
        expect(errors.join(' ')).not.toMatch(/Revenue|Industry|el_rev|el_ind/);
        expect(errors.join(' ')).toMatch(/gone or can’t be filled/);
    });

    it('makes links for a form whose text shows the record (#80)', () => {
        const element = createElement('c-final-autofill-panel', {
            is: FinalAutofillPanel
        });
        element.spec = {
            form: { type: 'freeform' },
            pages: [
                {
                    sections: [
                        {
                            elements: [
                                {
                                    id: 'el_t',
                                    type: 'richText',
                                    config: { html: '{!$link.FirstName}' }
                                }
                            ]
                        }
                    ]
                }
            ],
            settings: { linkRecord: { objectApiName: 'Contact' } }
        };
        document.body.appendChild(element);
        expect(
            element.shadowRoot.querySelector('.ap-mint-section')
        ).not.toBeNull();
    });
});
