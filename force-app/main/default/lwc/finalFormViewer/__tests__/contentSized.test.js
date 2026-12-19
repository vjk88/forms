import { createElement } from 'lwc';
import FinalFormViewer from 'c/finalFormViewer';

jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));

function find(root, selector) {
    const direct = root.querySelector(selector);
    if (direct) return direct;
    for (const child of root.querySelectorAll('*')) {
        if (child.shadowRoot) {
            const found = find(child.shadowRoot, selector);
            if (found) return found;
        }
    }
    return null;
}

async function mount(
    contentSized,
    { repeat = false, type = 'scroll', paneFlow = 'pages' } = {}
) {
    const viewer = createElement('c-final-form-viewer', {
        is: FinalFormViewer
    });
    const options = { paneFlow, contentSized: !contentSized };
    const spec = {
        specVersion: 1,
        form: { name: 'Contacts', targetObject: 'Case' },
        layout: { type, options },
        header: { style: 'none' },
        theme: null,
        submit: { label: 'Send' },
        pages: [
            {
                id: 'p1',
                name: 'Details',
                sections: [
                    {
                        id: 'contacts',
                        style: 'plain',
                        columns: 2,
                        ...(repeat ? { repeat: { min: 1, max: 3 } } : {}),
                        elements: [
                            {
                                id: 'contact',
                                type: 'field',
                                label: 'Contact',
                                binding: { object: 'Case', field: 'ContactId' },
                                config: {
                                    inputType: 'reference',
                                    renderAs: 'Filtered_Search'
                                },
                                lookupConfig: {
                                    targetObject: 'Contact',
                                    searchFields: ['Name'],
                                    displayFields: ['Name']
                                }
                            },
                            {
                                id: 'address',
                                type: 'field',
                                label: 'Address',
                                config: {
                                    inputType: 'address',
                                    addressSearch: true
                                }
                            }
                        ]
                    }
                ]
            }
        ]
    };
    viewer.formId = 'a0F1';
    viewer.contentSized = contentSized;
    viewer.spec = spec;
    document.body.appendChild(viewer);
    await new Promise((resolve) => setTimeout(resolve, 0));
    return { viewer, options, root: viewer.shadowRoot };
}

describe.each([false, true])('content sizing %s', (contentSized) => {
    afterEach(() => {
        document.body.replaceChildren();
    });
    it.each(['pages', 'oneAtATime'])(
        'uses the live mode in the page and Split Hero %s flow',
        async (paneFlow) => {
            const { root, options } = await mount(contentSized, {
                type: 'splitHero',
                paneFlow
            });
            expect(
                find(root, '.page').classList.contains('page--content-sized')
            ).toBe(contentSized);
            expect(
                find(root, '.layout').classList.contains('content-sized')
            ).toBe(contentSized);
            expect(options.contentSized).toBe(!contentSized);
        }
    );
    it.each([false, true])(
        'passes sizing to real search controls in a repeat group (%s)',
        async (repeat) => {
            const { root, viewer } = await mount(contentSized, { repeat });
            for (const selector of [
                'c-final-lookup',
                'c-final-address-search'
            ]) {
                const control = find(root, selector);
                expect(control).not.toBeNull();
                expect(control.contentSized).toBe(contentSized);
            }
            expect(JSON.stringify(viewer.answers)).not.toContain(
                'contentSized'
            );
        }
    );
});
