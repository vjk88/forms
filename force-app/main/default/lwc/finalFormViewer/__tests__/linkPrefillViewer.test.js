import { createElement } from 'lwc';
import { CurrentPageReference } from 'lightning/navigation';
import FinalFormViewer from 'c/finalFormViewer';
import getSpecEnvelope from '@salesforce/apex/FinalRuntimeController.getSpecEnvelope';
import submitForm from '@salesforce/apex/FinalSubmitController.submitForm';
import resolveLinked from '@salesforce/apex/FinalLookupController.resolveLinked';
import getLinkContext from '@salesforce/apex/FinalAutofillController.getLinkContext';

jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));
jest.mock(
    '@salesforce/apex/FinalRuntimeController.getSpecEnvelope',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalSubmitController.submitForm',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalLookupController.resolveLinked',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalAutofillController.getLinkContext',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

/**
 * DEFERRED 56 (IMPL_PLAN_LINK_PREFILL §5, §11): the viewer, end to end —
 * a real spec in, the real submitted payload out.
 */
const opts = [
    { value: 'gold', label: 'Gold' },
    { value: 'silver', label: 'Silver' }
];

function freeform(extraRules) {
    return {
        specVersion: 1,
        form: { name: 'Links', type: 'freeform' },
        layout: { type: 'scroll', options: {} },
        header: { style: 'none' },
        theme: null,
        submit: { label: 'Send' },
        settings: {
            completion: { mode: 'screen' },
            prefill: { rulesVersion: 1, autofillRules: extraRules || [] }
        },
        pages: [
            {
                id: 'pg_1',
                name: 'One',
                sections: [
                    {
                        id: 'sec_1',
                        style: 'plain',
                        columns: 1,
                        elements: [
                            {
                                id: 'el_email',
                                type: 'field',
                                label: 'Email',
                                config: { inputType: 'email' },
                                defaultValue: 'nobody@example.com',
                                linkPrefill: { enabled: true, tag: 'q-k7q2' }
                            },
                            {
                                id: 'el_city',
                                type: 'field',
                                label: 'City',
                                config: { inputType: 'text' },
                                defaultValue: 'Default city',
                                linkPrefill: { enabled: true, tag: 'q-city' }
                            },
                            {
                                id: 'el_ok',
                                type: 'field',
                                label: 'Send me news',
                                config: { inputType: 'checkbox' },
                                linkPrefill: { enabled: true, tag: 'q-ok' }
                            },
                            {
                                id: 'el_tiers',
                                type: 'field',
                                label: 'Tiers',
                                config: {
                                    inputType: 'picklist',
                                    renderAs: 'Checkbox_Group',
                                    options: opts
                                },
                                linkPrefill: { enabled: true, tag: 'q-tiers' }
                            },
                            {
                                id: 'el_account',
                                type: 'field',
                                label: 'Account',
                                config: {
                                    inputType: 'reference',
                                    referenceTo: 'Account',
                                    renderAs: 'Filtered_Search'
                                },
                                lookupConfig: { targetObject: 'Account' },
                                linkPrefill: { enabled: true, tag: 'q-a8tv' }
                            }
                        ]
                    }
                ]
            }
        ]
    };
}

const flush = async () => {
    for (let i = 0; i < 10; i++) {
        // eslint-disable-next-line no-await-in-loop
        await Promise.resolve();
    }
};

async function open(spec, state) {
    getSpecEnvelope.mockResolvedValue({
        versionId: 'a0Vserved',
        formId: 'a0Fform',
        spec: JSON.stringify(spec)
    });
    const el = createElement('c-final-form-viewer', { is: FinalFormViewer });
    document.body.appendChild(el);
    CurrentPageReference.emit({ state: { c__formId: 'a0Fform', ...state } });
    await flush();
    await flush();
    return el;
}

async function submittedPayload(el) {
    submitForm.mockResolvedValue({ recordId: 'a0Sx' });
    el.shadowRoot
        .querySelector('x-test')
        .dispatchEvent(new CustomEvent('submit'));
    await flush();
    return JSON.parse(submitForm.mock.calls[0][0].payloadJson);
}

describe('c-final-form-viewer fill from a link', () => {
    beforeEach(() => {
        resolveLinked.mockResolvedValue(null);
    });
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
    });

    it('seeds defaults, lets a link value beat one, and submits real types and utm', async () => {
        const el = await open(freeform(), {
            'c__q-k7q2': 'jane@acme.com',
            'c__q-ok': 'false',
            'c__q-tiers': 'silver,gold,nope',
            c__utm_source: 'chatgpt.com'
        });
        expect(el.answers.el_email).toBe('jane@acme.com'); // link beats default
        expect(el.answers.el_city).toBe('Default city'); // default kept
        expect(el.answers.el_ok).toBe(false); // a real boolean
        expect(el.answers.el_tiers).toEqual(['silver', 'gold']); // an array
        const payload = await submittedPayload(el);
        expect(payload.answers.el_ok).toBe(false);
        expect(payload.answers.el_tiers).toEqual(['silver', 'gold']);
        expect(payload.meta.utm).toEqual({ source: 'chatgpt.com' });
    });

    it('keeps a link lookup when Autofill fills another question while it is checked', async () => {
        // org-proven race (2026-12-01): the signed-in person's values landed
        // while the lookup was being checked, and the reply was thrown away
        let release;
        resolveLinked.mockReturnValue(
            new Promise((r) => {
                release = r;
            })
        );
        const rules = [
            {
                id: 'af_link',
                enabled: true,
                policy: 'preserveEdits',
                source: { type: 'link', objectApiName: 'Contact' },
                mappings: [{ from: 'MailingCity', to: 'el_city' }]
            }
        ];
        const el = await open(freeform(rules), {
            'c__q-a8tv': '001000000000001AAA'
        });
        el.recordContext = {
            status: 'applied',
            autofill: [{ ruleId: 'af_link', values: { el_city: 'Lyon' } }]
        };
        await flush();
        expect(el.answers.el_city).toBe('Lyon');
        release({ id: '001000000000001AAA', title: 'Acme' });
        await flush();
        expect(el.answers.el_account).toBe('001000000000001AAA');
    });

    it('drops a link lookup when the person edits another question while it is checked', async () => {
        let release;
        resolveLinked.mockReturnValue(
            new Promise((r) => {
                release = r;
            })
        );
        const el = await open(freeform(), {
            'c__q-a8tv': '001000000000001AAA'
        });
        el.shadowRoot.querySelector('x-test').dispatchEvent(
            new CustomEvent('valuechange', {
                detail: { elementId: 'el_city', value: 'Typed' }
            })
        );
        release({ id: '001000000000001AAA', title: 'Acme' });
        await flush();
        expect(el.answers.el_account).toBeUndefined();
    });

    it('a language switch never re-fills a lookup the person cleared, and keeps the default marker', async () => {
        // independent review, finding 1
        resolveLinked.mockResolvedValue({
            id: '001000000000001AAA',
            title: 'Acme'
        });
        const rules = [
            {
                id: 'af_link',
                enabled: true,
                policy: 'preserveEdits',
                source: { type: 'link', objectApiName: 'Contact' },
                mappings: [{ from: 'MailingCity', to: 'el_city' }]
            }
        ];
        const s = freeform(rules);
        s.layout = { type: 'stepper', options: {} };
        s.languages = { default: 'en_US', available: ['en_US', 'fr'] };
        s.translations = { fr: { 'el:el_city.label': 'Ville' } };
        const el = await open(s, { 'c__q-a8tv': '001000000000001AAA' });
        await flush();
        expect(el.answers.el_account).toBe('001000000000001AAA');
        // the person clears the lookup
        el.shadowRoot.querySelector('x-test').dispatchEvent(
            new CustomEvent('valuechange', {
                detail: { elementId: 'el_account', value: null }
            })
        );
        await flush();
        expect(resolveLinked).toHaveBeenCalledTimes(1);
        // ...then switches language (the menu lives inside the layout)
        const find = (root) => {
            const hit = root.querySelector('c-final-language-menu');
            if (hit) return hit;
            for (const n of root.querySelectorAll('*')) {
                if (n.shadowRoot) {
                    const deep = find(n.shadowRoot);
                    if (deep) return deep;
                }
            }
            return null;
        };
        const select = find(el.shadowRoot).shadowRoot.querySelector('select');
        select.value = 'fr';
        select.dispatchEvent(new Event('change'));
        await flush();
        await flush();
        expect(resolveLinked).toHaveBeenCalledTimes(1); // not checked again
        expect(el.answers.el_account).toBeNull(); // stays cleared
        // the untouched default is still a starting value: Autofill
        // replaces it after the switch (rule 8)
        expect(el.answers.el_city).toBe('Default city');
        el.recordContext = {
            status: 'applied',
            autofill: [{ ruleId: 'af_link', values: { el_city: 'Lyon' } }]
        };
        await flush();
        expect(el.answers.el_city).toBe('Lyon');
    });

    it('decodes the address bar the standard way: + is a space, %2B a plus', async () => {
        // the public site hands `+` through undecoded in the page state
        window.history.replaceState(
            {},
            '',
            '/form?q-city=New+York&q-k7q2=jane%2Btest%40acme.com'
        );
        try {
            const el = await open(freeform(), {
                'q-city': 'New+York',
                'q-k7q2': 'jane+test@acme.com'
            });
            expect(el.answers.el_city).toBe('New York');
            expect(el.answers.el_email).toBe('jane+test@acme.com');
        } finally {
            window.history.replaceState({}, '', '/');
        }
    });

    it('sends no utm when the link carries none', async () => {
        const el = await open(freeform(), {});
        const payload = await submittedPayload(el);
        expect(payload.meta.utm).toBeUndefined();
    });

    it('fills a link lookup only after the server accepts it, with its name', async () => {
        resolveLinked.mockResolvedValue({
            id: '001000000000001AAA',
            title: 'Acme'
        });
        const el = await open(freeform(), {
            'c__q-a8tv': '001000000000001AAA',
            'c__q-city': 'Paris'
        });
        await flush();
        expect(resolveLinked).toHaveBeenCalledTimes(1);
        const args = resolveLinked.mock.calls[0][0];
        expect(args).toMatchObject({
            formId: 'a0Fform',
            versionId: 'a0Vserved',
            elementId: 'el_account',
            recordId: '001000000000001AAA'
        });
        // the other link values are in the snapshot the filter is judged on
        expect(JSON.parse(args.answersJson).el_city).toBe('Paris');
        expect(el.answers.el_account).toBe('001000000000001AAA');
    });

    it('drops a refused link lookup and leaves it empty', async () => {
        resolveLinked.mockResolvedValue(null);
        const el = await open(freeform(), {
            'c__q-a8tv': '001000000000001AAA'
        });
        await flush();
        expect(el.answers.el_account).toBeUndefined();
    });

    it('holds Submit while a link lookup is checked, and drops the reply if the person changed it', async () => {
        let release;
        resolveLinked.mockReturnValue(
            new Promise((r) => {
                release = r;
            })
        );
        const el = await open(freeform(), {
            'c__q-a8tv': '001000000000001AAA'
        });
        // pending: a quick submit is refused, so the default can't be saved
        submitForm.mockResolvedValue({ recordId: 'a0Sx' });
        el.shadowRoot
            .querySelector('x-test')
            .dispatchEvent(new CustomEvent('submit'));
        await flush();
        expect(submitForm).not.toHaveBeenCalled();
        expect(el.answers.el_account).toBeUndefined();
        el.shadowRoot.querySelector('x-test').dispatchEvent(
            new CustomEvent('valuechange', {
                detail: { elementId: 'el_account', value: '001000000000002AAA' }
            })
        );
        release({ id: '001000000000001AAA', title: 'Acme' });
        await flush();
        expect(el.answers.el_account).toBe('001000000000002AAA');
    });

    it('a personal link (Autofill) replaces an untouched default but not a link value', async () => {
        getLinkContext.mockResolvedValue({
            status: 'applied',
            autofill: [
                {
                    ruleId: 'af_link',
                    values: {
                        el_email: 'record@acme.com',
                        el_city: 'Record city'
                    }
                }
            ]
        });
        const rules = [
            {
                id: 'af_link',
                enabled: true,
                policy: 'preserveEdits',
                source: { type: 'link', objectApiName: 'Contact' },
                mappings: [
                    { from: 'Email', to: 'el_email' },
                    { from: 'MailingCity', to: 'el_city' }
                ]
            }
        ];
        const el = await open(freeform(rules), {
            c__rt: 'tok',
            'c__q-k7q2': 'jane@acme.com'
        });
        await flush();
        // rule 8: Autofill outranks BOTH starting values
        expect(el.answers.el_city).toBe('Record city');
        expect(el.answers.el_email).toBe('record@acme.com');
    });
});
