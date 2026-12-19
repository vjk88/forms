import { createElement } from 'lwc';
import { CurrentPageReference } from 'lightning/navigation';
import FinalGuestHost from 'c/finalGuestHost';
import getGuestRuntimeSpec from '@salesforce/apex/FinalGuestController.getGuestRuntimeSpecForLangs';
import submitGuest from '@salesforce/apex/FinalGuestController.submitGuest';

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
    solveTicket: jest.fn(() => Promise.resolve('7'))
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

const advance = (ms = 0) => jest.advanceTimersByTimeAsync(ms);

describe('c-final-guest-host keeps the website frame from collapsing after a submit', () => {
    let rectHeight;
    let resize;
    let posted;

    beforeEach(() => {
        jest.useFakeTimers();
        CurrentPageReference.emit(undefined);
        posted = [];
        global.ResizeObserver = class {
            constructor(cb) {
                resize = cb;
            }
            observe() {}
            unobserve() {}
            disconnect() {}
        };
        jest.spyOn(
            HTMLElement.prototype,
            'getBoundingClientRect'
        ).mockImplementation(() => ({
            height: rectHeight,
            width: 600,
            top: 0,
            left: 0,
            bottom: rectHeight,
            right: 600
        }));
        jest.spyOn(window, 'parent', 'get').mockReturnValue({
            postMessage: (msg) => {
                if (msg.type === 'finalforms:height') posted.push(msg.height);
            }
        });
        getGuestRuntimeSpec.mockResolvedValue({
            versionId: 'v1',
            spec: SPEC,
            ticket: 'ticket-one'
        });
    });
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.useRealTimers();
        jest.restoreAllMocks();
        jest.clearAllMocks();
        delete global.ResizeObserver;
    });

    async function submitFrom(formHeight, thanksHeight, result) {
        rectHeight = formHeight;
        const el = createElement('c-final-guest-host', { is: FinalGuestHost });
        el.formId = 'a0Xguest';
        el.autoHeightEmbed = true;
        document.body.appendChild(el);
        await advance();
        await advance();
        const viewer = el.shadowRoot.querySelector('c-final-form-viewer');
        viewer.dispatchEvent(new CustomEvent('viewerready'));
        await advance(20);
        submitGuest.mockResolvedValue(result);
        viewer.dispatchEvent(
            new CustomEvent('submitrequest', {
                detail: {
                    payload: {
                        answers: { el_ln: 'Riley' },
                        meta: { submissionKey: 'key-1' }
                    }
                }
            })
        );
        await advance(2000);
        rectHeight = thanksHeight;
        resize();
        await advance(20);
        return el;
    }

    it('a long form holds 600 px when the short thank-you replaces it', async () => {
        const el = await submitFrom(1000, 320, { success: true });
        expect(posted[0]).toBe(1000);
        expect(posted[posted.length - 1]).toBe(600);
        // the form's own background is stretched over the kept space
        const root = el.shadowRoot.querySelector('.guest-root');
        expect(root.style.getPropertyValue('--c-embed-min-h')).toBe('600px');
    });

    it('a form shorter than 600 px keeps its own height, never grows', async () => {
        await submitFrom(450, 320, { success: true });
        expect(posted[0]).toBe(450);
        expect(posted[posted.length - 1]).toBe(450);
        expect(Math.max(...posted)).toBe(450);
    });

    it('a thank-you taller than the floor is shown at its own height', async () => {
        await submitFrom(1000, 720, { success: true });
        expect(posted[posted.length - 1]).toBe(720);
    });

    it('a refused submit sets no floor', async () => {
        await submitFrom(1000, 320, { success: false, errors: [] });
        expect(posted[posted.length - 1]).toBe(320);
    });

    it('a new form load drops the floor', async () => {
        const el = await submitFrom(1000, 320, { success: true });
        el.formId = 'a0Xother';
        await advance();
        await advance();
        el.shadowRoot
            .querySelector('c-final-form-viewer')
            .dispatchEvent(new CustomEvent('viewerready'));
        await advance(20);
        expect(posted[posted.length - 1]).toBe(320);
    });
    it('grows by a floating list that hangs past the bottom, then shrinks back', async () => {
        rectHeight = 500;
        const el = createElement('c-final-guest-host', { is: FinalGuestHost });
        el.formId = 'a0Xguest';
        el.autoHeightEmbed = true;
        document.body.appendChild(el);
        await advance();
        await advance();
        const viewer = el.shadowRoot.querySelector('c-final-form-viewer');
        viewer.dispatchEvent(new CustomEvent('viewerready'));
        await advance(20);
        expect(posted[posted.length - 1]).toBe(500);

        const extent = { bottom: 400, gone: false };
        const announce = () =>
            viewer.dispatchEvent(
                new CustomEvent('floatextent', {
                    bubbles: true,
                    composed: true,
                    detail: extent
                })
            );
        announce(); // a list that ends inside the form changes nothing
        await advance(20);
        expect(posted[posted.length - 1]).toBe(500);

        extent.bottom = 640;
        announce();
        await advance(20);
        expect(posted[posted.length - 1]).toBe(648);

        extent.bottom = 0;
        announce();
        await advance(20);
        expect(posted[posted.length - 1]).toBe(500);
        expect(
            el.shadowRoot
                .querySelector('.guest-root')
                .style.getPropertyValue('--c-embed-min-h')
        ).toBe('');
    });
});
