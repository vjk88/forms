import { createElement } from 'lwc';
import FinalHomeHeader from 'c/finalHomeHeader';
import { getRecord } from 'lightning/uiRecordApi';
import { CurrentPageReference } from 'lightning/navigation';
import { subscribe, unsubscribe, publish } from 'lightning/messageService';
import { loadStyle } from 'lightning/platformResourceLoader';

jest.mock(
    'lightning/messageService',
    () => {
        const {
            createTestWireAdapter
        } = require('@salesforce/wire-service-jest-util');
        return {
            MessageContext: createTestWireAdapter(jest.fn()),
            subscribe: jest.fn(() => ({ id: 'sub-1' })),
            unsubscribe: jest.fn(),
            publish: jest.fn()
        };
    },
    { virtual: true }
);

jest.mock(
    'lightning/platformResourceLoader',
    () => ({ loadStyle: jest.fn(() => Promise.resolve()) }),
    { virtual: true }
);

jest.mock(
    '@salesforce/resourceUrl/FormsHomeStyles',
    () => ({ default: '/resource/FormsHomeStyles' }),
    { virtual: true }
);

jest.mock(
    '@salesforce/messageChannel/FormsHome__c',
    () => ({ default: 'FormsHome__c' }),
    { virtual: true }
);

jest.mock('@salesforce/user/Id', () => ({ default: '005USER' }), {
    virtual: true
});

// The real gallery pulls in half the app; the header only needs to open it.
jest.mock('c/finalCreationGallery', () => {
    const { LightningElement, registerDecorators } = require('lwc');
    class FinalCreationGallery extends LightningElement {
        focusStart() {}
    }
    // what the compiler writes for `@api focusStart() {}`
    registerDecorators(FinalCreationGallery, {
        publicMethods: ['focusStart'],
        publicProps: { modal: { config: 0 } }
    });
    return { __esModule: true, default: FinalCreationGallery };
});

jest.mock(
    '@salesforce/apex/FinalHomeController.findForms',
    () => ({ default: jest.fn() }),
    {
        virtual: true
    }
);

const flush = async () => {
    for (let i = 0; i < 5; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        await Promise.resolve();
    }
};

function mount() {
    const el = createElement('c-final-home-header', { is: FinalHomeHeader });
    document.body.appendChild(el);
    return el;
}

/** What the page would hear from the Needs attention card. */
function hear(message) {
    const handler = subscribe.mock.calls[0][2];
    handler(message);
}

describe('c-final-home-header', () => {
    beforeEach(() => {
        subscribe.mockClear();
        unsubscribe.mockClear();
        publish.mockClear();
    });

    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.restoreAllMocks();
        jest.useRealTimers();
    });

    it('loads the stylesheet that hides the duplicate title bar, and still works if it cannot', async () => {
        loadStyle.mockClear();
        mount();
        expect(loadStyle).toHaveBeenCalledTimes(1);
        expect(loadStyle.mock.calls[0][1]).toBe('/resource/FormsHomeStyles');

        loadStyle.mockRejectedValueOnce(new Error('blocked'));
        const el = mount();
        await flush();
        expect(el.shadowRoot.querySelector('h1')).not.toBeNull();
    });

    it('greets by the hour and by first name', async () => {
        jest.useFakeTimers().setSystemTime(new Date(2026, 11, 11, 9, 30));
        const el = mount();
        getRecord.emit({ fields: { FirstName: { value: 'Maya' } } });
        await flush();
        expect(el.shadowRoot.querySelector('h1').textContent).toBe(
            'Good morning, Maya'
        );
    });

    it('greets without a name until the name arrives (or if there is none)', async () => {
        jest.useFakeTimers().setSystemTime(new Date(2026, 11, 11, 19, 0));
        const el = mount();
        await flush();
        expect(el.shadowRoot.querySelector('h1').textContent).toBe(
            'Good evening'
        );
    });

    it('moves on with the clock when the tab is shown again (a kept page is not stuck on last night)', async () => {
        jest.useFakeTimers().setSystemTime(new Date(2026, 11, 10, 21, 0));
        const el = mount();
        await flush();
        expect(el.shadowRoot.querySelector('h1').textContent).toBe(
            'Good evening'
        );
        jest.setSystemTime(new Date(2026, 11, 11, 8, 15));
        document.dispatchEvent(new Event('visibilitychange'));
        await flush();
        expect(el.shadowRoot.querySelector('h1').textContent).toBe(
            'Good morning'
        );
        expect(el.shadowRoot.querySelector('.hh-sub').textContent.trim()).toBe(
            'Friday, December 11'
        );
    });

    it('shows just the date when no Needs attention card is on the page', async () => {
        jest.useFakeTimers().setSystemTime(new Date(2026, 11, 11, 9, 30));
        const el = mount();
        await flush();
        const sub = el.shadowRoot.querySelector('.hh-sub');
        expect(sub.textContent.trim()).toBe('Friday, December 11');
        expect(el.shadowRoot.querySelector('.hh-needs')).toBeNull();
    });

    it('says how many things need you, from the card’s message', async () => {
        const el = mount();
        hear({ kind: 'attention', count: 3 });
        await flush();
        expect(el.shadowRoot.querySelector('.hh-needs').textContent).toBe(
            '3 things need you'
        );
        hear({ kind: 'attention', count: 1 });
        await flush();
        expect(el.shadowRoot.querySelector('.hh-needs').textContent).toBe(
            '1 thing needs you'
        );
        hear({ kind: 'attention', count: 0 });
        await flush();
        expect(el.shadowRoot.querySelector('.hh-needs').textContent).toBe(
            'Nothing needs you'
        );
    });

    it('goes back to just the date when the card says it does not know', async () => {
        const el = mount();
        hear({ kind: 'attention', count: 2 });
        await flush();
        hear({ kind: 'attention', count: null });
        await flush();
        expect(el.shadowRoot.querySelector('.hh-needs')).toBeNull();
    });

    it('ignores messages that are not about attention, and nonsense counts', async () => {
        const el = mount();
        hear({ kind: 'formsChanged' });
        hear({ kind: 'hello' });
        hear({ kind: 'attention', count: -4 });
        hear({ kind: 'attention', count: 'lots' });
        hear(undefined);
        await flush();
        expect(el.shadowRoot.querySelector('.hh-needs')).toBeNull();
    });

    it('asks the page to say its count again when it loads, so load order does not matter', () => {
        mount();
        expect(publish).toHaveBeenCalledTimes(1);
        expect(publish.mock.calls[0][1]).toBe('FormsHome__c');
        expect(publish.mock.calls[0][2]).toEqual({ kind: 'hello' });
    });

    it('stops listening when it is removed', () => {
        const el = mount();
        document.body.removeChild(el);
        expect(unsubscribe).toHaveBeenCalledWith({ id: 'sub-1' });
    });

    it('opens a picked form in Studio, in a new tab', async () => {
        const open = jest.spyOn(window, 'open').mockReturnValue(null);
        const el = mount();
        el.shadowRoot.querySelector('c-final-form-finder').dispatchEvent(
            new CustomEvent('pick', {
                detail: { id: 'a0F000000000009', name: 'Contact us' }
            })
        );
        expect(open).toHaveBeenCalledWith(
            '/apex/FinalStudio?c__formId=a0F000000000009',
            '_blank'
        );
    });

    describe('New form', () => {
        let proto;
        beforeEach(() => {
            proto = HTMLDialogElement.prototype;
            Object.defineProperties(proto, {
                showModal: {
                    configurable: true,
                    value() {
                        this.open = true;
                    }
                },
                close: {
                    configurable: true,
                    value() {
                        this.open = false;
                    }
                }
            });
        });
        afterEach(() => {
            // take the page down while the dialog stubs still exist: a
            // header removed with its overlay open closes the overlay
            while (document.body.firstChild) {
                document.body.removeChild(document.body.firstChild);
            }
            delete proto.showModal;
            delete proto.close;
        });

        it('opens the creation overlay as a modal dialog and closes it when the gallery says close', async () => {
            const el = mount();
            expect(el.shadowRoot.querySelector('dialog')).toBeNull();
            el.shadowRoot.querySelector('.hh-new').click();
            await flush();
            const dialog = el.shadowRoot.querySelector('dialog');
            expect(dialog.open).toBe(true);
            expect(dialog.getAttribute('aria-label')).toBe('Create a form');

            dialog
                .querySelector('c-final-creation-gallery')
                .dispatchEvent(new CustomEvent('close'));
            await flush();
            expect(el.shadowRoot.querySelector('dialog')).toBeNull();
        });

        it('Escape (the dialog’s cancel event) closes it and hands focus back to New form', async () => {
            const el = mount();
            const button = el.shadowRoot.querySelector('.hh-new');
            const focus = jest.spyOn(button, 'focus');
            button.click();
            await flush();
            el.shadowRoot
                .querySelector('dialog')
                .dispatchEvent(new Event('cancel', { cancelable: true }));
            await flush();
            expect(el.shadowRoot.querySelector('dialog')).toBeNull();
            expect(focus).toHaveBeenCalled();
        });

        it('closes when the browser goes back', async () => {
            const el = mount();
            el.shadowRoot.querySelector('.hh-new').click();
            await flush();
            window.dispatchEvent(new PopStateEvent('popstate'));
            await flush();
            expect(el.shadowRoot.querySelector('dialog')).toBeNull();
        });

        it('closes when the page navigates away behind it', async () => {
            const el = mount();
            el.shadowRoot.querySelector('.hh-new').click();
            await flush();
            const dialog = el.shadowRoot.querySelector('dialog');
            window.history.pushState({}, '', '/lightning/n/Other');
            CurrentPageReference.emit({ type: 'standard__navItemPage' });
            await flush();
            expect(dialog.open).toBe(false);
            expect(el.shadowRoot.querySelector('dialog')).toBeNull();
            window.history.pushState({}, '', '/');
        });

        it('tells the page a form was made, so Your forms refreshes', async () => {
            const el = mount();
            el.shadowRoot.querySelector('.hh-new').click();
            await flush();
            publish.mockClear();
            el.shadowRoot
                .querySelector('c-final-creation-gallery')
                .dispatchEvent(new CustomEvent('formcreated'));
            expect(publish).toHaveBeenCalledTimes(1);
            expect(publish.mock.calls[0][2]).toEqual({ kind: 'formsChanged' });
        });
    });
});
