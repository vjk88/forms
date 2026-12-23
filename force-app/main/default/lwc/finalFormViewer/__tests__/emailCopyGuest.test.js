import { createElement } from 'lwc';
import FinalFormViewer from 'c/finalFormViewer';

jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));
jest.mock('@salesforce/user/isGuest', () => ({ default: true }), {
    virtual: true
});

const flush = () => new Promise((r) => setTimeout(r, 0));

function deep(root, selector) {
    const direct = root.querySelector(selector);
    if (direct) return direct;
    for (const el of root.querySelectorAll('*')) {
        const found = el.shadowRoot && deep(el.shadowRoot, selector);
        if (found) return found;
    }
    return null;
}

async function open(layout) {
    const el = createElement('c-final-form-viewer', { is: FinalFormViewer });
    el.spec = {
        specVersion: 1,
        form: { name: 'Copy' },
        layout: { type: layout, options: {} },
        header: { style: 'none' },
        theme: null,
        settings: {
            emails: { copy: { enabled: true, elementId: 'el_mail' } }
        },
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
                                id: 'el_mail',
                                type: 'field',
                                label: 'Email',
                                config: { inputType: 'email' },
                                render: { inputType: 'email' }
                            }
                        ]
                    }
                ]
            }
        ]
    };
    document.body.appendChild(el);
    await flush();
    const type = async (value) => {
        deep(el.shadowRoot, 'c-final-element-renderer').dispatchEvent(
            new CustomEvent('valuechange', {
                bubbles: true,
                composed: true,
                detail: { elementId: 'el_mail', value }
            })
        );
        await flush();
    };
    const copy = () => deep(el.shadowRoot, 'c-final-email-copy');
    return { type, copy };
}

afterEach(() => {
    document.body.replaceChildren();
});

it.each(['scroll', 'oneAtATime'])(
    'a guest can ask for a copy once their address is valid, and a new address unticks it (%s)',
    async (layout) => {
        const { type, copy } = await open(layout);
        expect(copy()).toBeNull();
        await type('not an address');
        expect(copy()).toBeNull();
        await type('a@example.com');
        expect(copy().view.checked).toBe(false);
        copy().dispatchEvent(
            new CustomEvent('emailcopychange', { detail: { checked: true } })
        );
        await flush();
        expect(copy().view.checked).toBe(true);
        await type('b@example.com');
        expect(copy().view.checked).toBe(false);
        await type('a@example.com');
        expect(copy().view.checked).toBe(false);
        copy().dispatchEvent(
            new CustomEvent('emailcopychange', { detail: { checked: true } })
        );
        await type('');
        expect(copy()).toBeNull();
        await type('a@example.com');
        expect(copy().view.checked).toBe(false);
    }
);
