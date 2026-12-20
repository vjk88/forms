import { createElement } from 'lwc';
import { CurrentPageReference } from 'lightning/navigation';
import FinalGuestHost from 'c/finalGuestHost';
import getGuestRuntimeSpec from '@salesforce/apex/FinalGuestController.getGuestRuntimeSpecForLangs';
import resolveLinkName from '@salesforce/apex/FinalGuestController.resolveLinkName';
import getLinkPlan from '@salesforce/apex/FinalAutofillController.getLinkPlan';

jest.mock(
    '@salesforce/apex/FinalGuestController.resolveLinkName',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));
jest.mock(
    '@salesforce/apex/FinalGuestController.getGuestRuntimeSpecForLangs',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalAutofillController.getLinkPlan',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalAutofillController.getLookupPlan',
    () => ({ default: jest.fn(() => Promise.resolve(null)) }),
    { virtual: true }
);
jest.mock('c/finalProofOfWork', () => ({
    solveTicket: jest.fn(() => new Promise(() => {}))
}));
// a signed-in site member
jest.mock('@salesforce/user/isGuest', () => ({ default: false }), {
    virtual: true
});

/**
 * DEFERRED 56 (IMPL_PLAN_LINK_PREFILL §5.2): a signed-in member on the
 * public site gets the members-only link plan, and the form waits for it.
 */
const SPEC = {
    specVersion: 1,
    form: { name: 'Contact us', type: 'form' },
    layout: { type: 'scroll', options: {} },
    header: { style: 'none' },
    theme: null,
    settings: { completion: { mode: 'screen' } },
    submit: { label: 'Send' },
    pages: [
        {
            id: 'pg_1',
            sections: [
                {
                    id: 'sec_1',
                    columns: 1,
                    elements: [
                        {
                            id: 'el_email',
                            type: 'field',
                            label: 'Email',
                            render: { inputType: 'email' }
                        }
                    ]
                }
            ]
        }
    ]
};

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('c-final-guest-host link plan for a signed-in member', () => {
    beforeEach(() => {
        CurrentPageReference.emit(undefined);
    });
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
    });

    it('treats f as a selector even when the page has a default form', async () => {
        window.history.replaceState({}, '', '/forms?f=feedback');
        resolveLinkName.mockResolvedValue('named');
        getGuestRuntimeSpec.mockResolvedValue({ versionId: 'v1', spec: SPEC });
        const host = createElement('c-final-guest-host', {
            is: FinalGuestHost
        });
        host.formId = 'default';
        document.body.appendChild(host);
        CurrentPageReference.emit({ state: { f: 'feedback' } });
        await flush();
        window.history.replaceState({}, '', '/');
        expect(getGuestRuntimeSpec).toHaveBeenCalledTimes(1);
        expect(getGuestRuntimeSpec).toHaveBeenCalledWith(
            expect.objectContaining({ formId: 'named' })
        );
        expect(getLinkPlan).not.toHaveBeenCalled();
    });

    it('fetches the plan for the served version and hands it to the viewer', async () => {
        let release;
        getLinkPlan.mockReturnValue(
            new Promise((r) => {
                release = r;
            })
        );
        getGuestRuntimeSpec.mockResolvedValue({ versionId: 'v1', spec: SPEC });
        const el = createElement('c-final-guest-host', { is: FinalGuestHost });
        el.formId = 'a0Xform';
        document.body.appendChild(el);
        CurrentPageReference.emit({ state: { Email: 'jane@acme.com' } });
        await flush();
        await flush();
        expect(getLinkPlan).toHaveBeenCalledWith({
            formId: 'a0Xform',
            versionId: 'v1'
        });
        const viewer = el.shadowRoot.querySelector('c-final-form-viewer');
        // the form waits while the plan is on its way
        expect(viewer.linkPlanPending).toBe(true);
        const plan = {
            versionId: 'v1',
            fields: { email: 'el_email' },
            lookupTags: {}
        };
        release(plan);
        await flush();
        await flush();
        expect(viewer.linkPlanPending).toBe(false);
        expect(viewer.linkPlan).toEqual(plan);
    });

    it('a failed plan releases the form and fills by tag only', async () => {
        getLinkPlan.mockRejectedValue(new Error('Unauthorized'));
        getGuestRuntimeSpec.mockResolvedValue({ versionId: 'v1', spec: SPEC });
        const el = createElement('c-final-guest-host', { is: FinalGuestHost });
        el.formId = 'a0Xform';
        document.body.appendChild(el);
        CurrentPageReference.emit({ state: { 'c__q-k7q2': 'x' } });
        await flush();
        await flush();
        await flush();
        const viewer = el.shadowRoot.querySelector('c-final-form-viewer');
        expect(getLinkPlan).toHaveBeenCalled();
        expect(viewer.linkPlanPending).toBe(false);
        expect(viewer.linkPlan).toBeNull();
    });

    // independent review, finding 3: no Apex call and no held Submit when
    // the link carries nothing a question could take
    it.each([
        ['no parameters', { formId: 'a0Xform' }],
        [
            'only the host’s own and utm',
            {
                c__formId: 'a0Xform',
                c__lang: 'fr',
                rt: 'tok',
                utm_source: 'chatgpt.com',
                c__utm_campaign: 'spring'
            }
        ]
    ])('skips the plan with %s', async (label, state) => {
        getGuestRuntimeSpec.mockResolvedValue({ versionId: 'v1', spec: SPEC });
        const el = createElement('c-final-guest-host', { is: FinalGuestHost });
        el.formId = 'a0Xform';
        document.body.appendChild(el);
        CurrentPageReference.emit({ state });
        await flush();
        await flush();
        const viewer = el.shadowRoot.querySelector('c-final-form-viewer');
        expect(getLinkPlan).not.toHaveBeenCalled();
        expect(viewer.linkPlanPending).toBe(false);
    });
});
