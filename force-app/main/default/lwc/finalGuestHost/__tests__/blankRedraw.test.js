import { createElement } from 'lwc';
import { CurrentPageReference } from 'lightning/navigation';
import FinalGuestHost from 'c/finalGuestHost';
import getGuestRuntimeSpec from '@salesforce/apex/FinalGuestController.getGuestRuntimeSpecForLangs';
import { t } from 'c/finalTranslate';

jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));
jest.mock(
    '@salesforce/apex/FinalGuestController.getGuestRuntimeSpecForLangs',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalGuestController.getGuestAutofillContext',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalGuestController.submitGuest',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalGuestController.guestTicket',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock('c/finalProofOfWork', () => ({
    solveTicket: jest.fn(() => new Promise(() => {}))
}));

const SPEC = {
    specVersion: 1,
    form: { name: 'Guest' },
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
                    style: 'plain',
                    columns: 1,
                    elements: [
                        {
                            id: 'el_ln',
                            type: 'field',
                            label: 'Last name',
                            render: { inputType: 'text' }
                        }
                    ]
                }
            ]
        }
    ]
};

const flush = () => new Promise((r) => setTimeout(r, 0));
const settle = () => flush().then(flush).then(flush).then(flush);

async function mountLoaded() {
    getGuestRuntimeSpec.mockResolvedValue({ versionId: 'v1', spec: SPEC });
    const el = createElement('c-final-guest-host', { is: FinalGuestHost });
    el.formId = 'a0Xguest';
    document.body.appendChild(el);
    await settle();
    return el;
}

const viewerOf = (el) => el.shadowRoot.querySelector('c-final-form-viewer');

// What a browser extension's crash left behind on the live site: the form's
// element is gone from the page while the wrapper still holds the form.
function wipe(el) {
    viewerOf(el).remove();
}

function showTab() {
    document.dispatchEvent(new Event('visibilitychange'));
}

describe('c-final-guest-host redraws a form that was wiped from the page', () => {
    beforeEach(() => {
        CurrentPageReference.emit(undefined);
    });
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
    });

    it('leaves a healthy form alone when the tab comes back', async () => {
        const el = await mountLoaded();
        const viewer = viewerOf(el);
        expect(viewer).not.toBeNull();
        showTab();
        await settle();
        expect(viewerOf(el)).toBe(viewer);
        expect(getGuestRuntimeSpec).toHaveBeenCalledTimes(1);
    });

    it('draws the form again, without a new request, when the tab comes back to an empty page', async () => {
        const el = await mountLoaded();
        const first = viewerOf(el);
        wipe(el);
        expect(viewerOf(el)).toBeNull();
        showTab();
        await settle();
        const redrawn = viewerOf(el);
        expect(redrawn).not.toBeNull();
        expect(redrawn).not.toBe(first);
        expect(redrawn.formId).toBe('a0Xguest');
        expect(el.shadowRoot.querySelector('[role="alert"]')).toBeNull();
        expect(getGuestRuntimeSpec).toHaveBeenCalledTimes(1);
    });

    it('says the form could not load, with a Try again button, when it is wiped a second time', async () => {
        const el = await mountLoaded();
        wipe(el);
        showTab();
        await settle();
        wipe(el);
        showTab();
        await settle();
        expect(viewerOf(el)).toBeNull();
        expect(
            el.shadowRoot.querySelector('[role="alert"]').textContent
        ).toContain(t('Final_Run_FormCouldNotLoad'));
        const button = el.shadowRoot.querySelector('lightning-button');
        expect(button.label).toBe(t('Final_Run_TryAgain'));
    });

    it('Try again reloads the page', async () => {
        const reload = jest.fn();
        const original = window.location;
        Object.defineProperty(window, 'location', {
            configurable: true,
            value: { ...original, reload }
        });
        try {
            const el = await mountLoaded();
            wipe(el);
            showTab();
            await settle();
            wipe(el);
            showTab();
            await settle();
            el.shadowRoot.querySelector('lightning-button').click();
            expect(reload).toHaveBeenCalledTimes(1);
        } finally {
            Object.defineProperty(window, 'location', {
                configurable: true,
                value: original
            });
        }
    });

    it('a new form load gets its own redraw again', async () => {
        const el = await mountLoaded();
        wipe(el);
        showTab();
        await settle();
        el.formId = 'a0Xother';
        await settle();
        wipe(el);
        showTab();
        await settle();
        expect(viewerOf(el)).not.toBeNull();
        expect(viewerOf(el).formId).toBe('a0Xother');
    });

    it('stops listening once the wrapper leaves the page', async () => {
        const el = await mountLoaded();
        const remove = jest.spyOn(document, 'removeEventListener');
        document.body.removeChild(el);
        expect(remove).toHaveBeenCalledWith(
            'visibilitychange',
            expect.any(Function)
        );
        remove.mockRestore();
    });
});
