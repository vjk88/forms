/** Nosy stays where you are: it opens beside Design and Translate, survives a
 *  reload and a mode switch, and only what needs Build takes you to Build. */
import { createElement } from 'lwc';
import FinalFormStudio from 'c/finalFormStudio';
import { CurrentPageReference } from 'lightning/navigation';
import loadStudio from '@salesforce/apex/FinalStudioController.loadStudio';
import listVersions from '@salesforce/apex/FinalStudioController.listVersions';
import getSpec from '@salesforce/apex/FinalSpecController.getSpec';

jest.mock(
    '@salesforce/apex/FinalStudioController.loadStudio',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalStudioController.listVersions',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalSpecController.getSpec',
    () => ({ default: jest.fn() }),
    {
        virtual: true
    }
);
jest.mock(
    'lightning/navigation',
    () => {
        const {
            createTestWireAdapter
        } = require('@salesforce/wire-service-jest-util');
        const Navigate = Symbol('Navigate');
        const NavigationMixin = (Base) =>
            class extends Base {
                [Navigate]() {}
            };
        NavigationMixin.Navigate = Navigate;
        return {
            CurrentPageReference: createTestWireAdapter(jest.fn()),
            NavigationMixin
        };
    },
    { virtual: true }
);

const SPEC = {
    specVersion: 1,
    form: { name: 'Feedback', type: 'freeform' },
    layout: { type: 'scroll' },
    pages: [
        {
            id: 'p',
            sections: [
                {
                    id: 's',
                    elements: [
                        {
                            id: 'more',
                            type: 'yesNo',
                            label: 'More to say',
                            config: {}
                        },
                        {
                            id: 'why',
                            type: 'field',
                            label: 'Tell us why',
                            config: { inputType: 'text' },
                            visibility: {
                                rules: [
                                    {
                                        source: 'more',
                                        operator: 'equals',
                                        value: true
                                    }
                                ]
                            }
                        }
                    ]
                }
            ]
        }
    ]
};
const VERSIONS = [
    { id: 'a0V2', versionNumber: 2, isPublished: false, isDraft: true },
    { id: 'a0V1', versionNumber: 1, isPublished: true, isDraft: false }
];
const wait = () => new Promise((r) => setTimeout(r, 0));
const flush = async () => {
    for (let i = 0; i < 4; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        await wait();
    }
};

let callbacks;
let originalResizeObserver;
beforeEach(() => {
    sessionStorage.clear();
    window.scrollTo = jest.fn();
    callbacks = [];
    originalResizeObserver = global.ResizeObserver;
    global.ResizeObserver = jest.fn().mockImplementation((callback) => {
        callbacks.push(callback);
        return { observe: jest.fn(), disconnect: jest.fn() };
    });
    const specJson = JSON.stringify(SPEC);
    loadStudio.mockResolvedValue({
        name: 'Feedback',
        formType: 'Freeform',
        specJson,
        draftVersionId: 'a0V2',
        versionNumber: 2,
        activeVersionNumber: 1
    });
    listVersions.mockResolvedValue(VERSIONS);
    getSpec.mockResolvedValue(specJson);
});
afterEach(() => {
    global.ResizeObserver = originalResizeObserver;
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
});

async function open(width = 1440) {
    const el = createElement('c-final-form-studio', { is: FinalFormStudio });
    document.body.appendChild(el);
    CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
    await flush();
    const root = el.shadowRoot;
    const $ = (css) => root.querySelector(css);
    const app = {
        el,
        root,
        $,
        resize: async (px) => {
            callbacks.forEach((cb) => cb([{ contentRect: { width: px } }]));
            await flush();
        },
        click: async (css) => {
            $(css).click();
            await flush();
        },
        go: async (name) => {
            app.modeButton(name).click();
            await flush();
        },
        modeButton: (name) =>
            [...root.querySelectorAll('.st-mode')].find((b) =>
                b.textContent.includes(name)
            ),
        mode: () => $('.st-mode[aria-pressed="true"]').textContent.trim(),
        nosy: () => $('c-final-nosy-panel'),
        heading: () =>
            app.nosy().shadowRoot.querySelector('.ny-heading').textContent,
        text: () => app.nosy().shadowRoot.textContent,
        fire: async (name, detail) => {
            app.nosy().dispatchEvent(new CustomEvent(name, { detail }));
            await flush();
        },
        tabs: () =>
            [...root.querySelectorAll('[role="tab"]')].map(
                (t) =>
                    t.textContent.trim() +
                    (t.getAttribute('aria-selected') === 'true' ? '*' : '')
            ),
        body: () => $('.st-body').classList
    };
    await app.resize(width);
    return app;
}

describe('where you are', () => {
    it.each([
        ['Design', 'c-final-design-panel', 'Choose a look'],
        ['Translate', 'c-final-translate-pane', 'Translate your form']
    ])(
        'opens beside %s, without leaving it',
        async (mode, workspace, title) => {
            const app = await open();
            await app.go(mode);
            const before = app.$(workspace);
            await app.click('.st-nosy');
            expect(app.mode()).toBe(mode);
            expect(app.$(workspace)).toBe(before);
            expect(app.heading().trim()).toBe(title);
            expect(app.nosy().shadowRoot.activeElement.className).toBe(
                'ny-heading'
            );
            await app.fire('closeguide');
            expect(app.nosy()).toBeNull();
            expect(app.mode()).toBe(mode);
            expect(app.root.activeElement).toBe(app.$('.st-nosy'));
        }
    );

    it('comes back after a reload', async () => {
        const app = await open();
        await app.click('.st-nosy');
        document.body.removeChild(app.el);
        const again = await open();
        expect(again.mode()).toBe('Design');
        expect(again.nosy()).not.toBeNull();
        expect(again.$('.st-nosy').getAttribute('aria-pressed')).toBe('true');
    });

    it('stays open across the modes, with the guide that suits each', async () => {
        const app = await open();
        await app.click('.st-nosy');
        const panel = app.nosy();
        const seen = [];
        for (const mode of ['Build', 'Translate', 'Design']) {
            // eslint-disable-next-line no-await-in-loop
            await app.go(mode);
            seen.push(app.heading().trim());
        }
        expect(app.nosy()).toBe(panel);
        expect(seen).toEqual([
            'Show or hide a question',
            'Translate your form',
            'Choose a look'
        ]);
    });

    it('keeps a guide the person picked when the mode changes', async () => {
        const app = await open();
        await app.click('.st-nosy');
        await app.fire('guide', { id: 'emails' });
        await app.go('Build');
        await app.go('Translate');
        expect(app.nosy().topic).toBe('emails');
        // Guide me goes back to the guide for this screen
        await app.fire('guide', {});
        expect(app.nosy().topic).toBe('translate');
    });

    it('stays hidden on an old version', async () => {
        const app = await open();
        await app.click('.st-nosy');
        const select = app.$('.st-verselect');
        select.value = 'a0V1';
        select.dispatchEvent(new CustomEvent('change'));
        await flush();
        expect(app.$('[data-id="back-to-editable"]')).not.toBeNull();
        expect(app.nosy()).toBeNull();
        expect(app.$('.st-nosy')).toBeNull();
    });
});

describe('what needs Build goes to Build', () => {
    it('opens the rule in Build from Design', async () => {
        const app = await open();
        await app.click('.st-nosy');
        await app.fire('guide', { id: 'visibility' });
        expect(app.mode()).toBe('Design');
        app.nosy().shadowRoot.querySelector('.ny-action').click();
        await flush();
        expect(app.mode()).toBe('Build');
        expect(app.$('c-final-property-panel')).not.toBeNull();
        expect(app.nosy()).not.toBeNull();
    });

    it('shows the live answer in Design, and tries another one in Build', async () => {
        const app = await open();
        await app.click('.st-nosy');
        await app.fire('guide', { id: 'visibility' });
        expect(app.text()).toContain('Hidden');
        const yes = app.nosy().shadowRoot.querySelector('[data-choice="0"]');
        yes.click();
        await flush();
        expect(app.mode()).toBe('Build');
        expect(
            app.$('c-final-preview-stage').getSession().viewer.answers.more
        ).toBe(true);
        expect(app.text()).toContain('Visible');
        expect(app.$('.st-workspace-container').textContent).toContain(
            'Tell us why · Visible'
        );
    });

    it('drops a waiting answer when the person goes elsewhere first', async () => {
        const app = await open();
        await app.click('.st-nosy');
        await app.fire('guide', { id: 'visibility' });
        const answer = { source: 'more', id: 'why', value: true };
        app.nosy().dispatchEvent(
            new CustomEvent('tryanswer', { detail: answer })
        );
        app.modeButton('Design').click();
        await flush();
        await app.go('Build');
        expect(
            app.$('c-final-preview-stage').getSession().viewer.answers.more
        ).toBeUndefined();
    });

    it('shows the preview controls in Build', async () => {
        const app = await open(600);
        await app.click('.st-nosy');
        await app.fire('showguide', { topic: 'testing' });
        expect(app.mode()).toBe('Build');
        expect(app.tabs()).toEqual(['Editor', 'Preview*', 'Nosy']);
        const controls = app
            .$('c-final-preview-stage')
            .shadowRoot.querySelector('.ps-testing');
        expect(controls).not.toBeNull();
    });

    it.each(['publish', 'emails'])(
        'leaves you where you are for %s',
        async (topic) => {
            const app = await open();
            await app.click('.st-nosy');
            await app.fire('showguide', { topic });
            expect(app.mode()).toBe('Design');
        }
    );

    it('opens themes even when the preview was expanded', async () => {
        const app = await open();
        await app.click('.st-nosy');
        app.$('c-final-preview-stage').dispatchEvent(
            new CustomEvent('previewexpand', { detail: { expanded: true } })
        );
        await flush();
        expect(app.body().contains('st-body--expanded')).toBe(true);
        await app.fire('showguide', { topic: 'look' });
        expect(app.body().contains('st-body--expanded')).toBe(false);
        expect(
            app
                .$('c-final-design-panel')
                .shadowRoot.querySelector('c-final-gallery-picker').mode
        ).toBe('theme');
    });
});

describe('in a narrower window', () => {
    it('is a tab in Design, and the tab is kept in Build', async () => {
        const app = await open(1100);
        expect(app.tabs()).toEqual([]);
        await app.click('.st-nosy');
        expect(app.tabs()).toEqual(['Editor', 'Preview', 'Nosy*']);
        await app.go('Build');
        expect(app.tabs()).toEqual(['Editor', 'Preview', 'Nosy*']);
        await app.go('Design');
        expect(app.tabs()).toEqual(['Editor', 'Preview', 'Nosy*']);
        await app.click('.st-nosy');
        expect(app.nosy()).toBeNull();
        expect(app.tabs()).toEqual([]);
        expect(app.root.activeElement).toBe(app.$('.st-nosy'));
    });

    it('is a tab in Translate, which has no Preview tab', async () => {
        const app = await open(600);
        // Preview was the tab in Design; Translate has no such tab
        await app.click('[data-np="preview"]');
        await app.go('Translate');
        expect(app.tabs()).toEqual([]);
        await app.click('.st-nosy');
        expect(app.tabs()).toEqual(['Editor', 'Nosy*']);
        expect(app.$('[role="tablist"]').getAttribute('aria-label')).toBe(
            'Editor or Nosy'
        );
        app.$('[data-np="nosy"]').dispatchEvent(
            new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })
        );
        await flush();
        expect(app.tabs()).toEqual(['Editor*', 'Nosy']);
        expect(app.root.activeElement).toBe(app.$('[data-np="editor"]'));
        expect(app.body().contains('st-body--np-nosy')).toBe(false);
    });

    it('selects Editor in Translate when Preview was the tab', async () => {
        const app = await open(600);
        await app.click('.st-nosy');
        await app.click('[data-np="preview"]');
        await app.go('Translate');
        expect(app.tabs()).toEqual(['Editor*', 'Nosy']);
        await app.go('Design');
        expect(app.tabs()).toEqual(['Editor', 'Preview*', 'Nosy']);
    });

    it('never hides the full preview Translate opens', async () => {
        // np-editor hides .st-stagearea, which is what that preview sits in
        const app = await open(600);
        await app.go('Translate');
        await app.click('.st-nosy');
        await app.click('[data-np="editor"]');
        expect(app.body().contains('st-body--np-editor')).toBe(false);
        expect(app.body().contains('st-body--narrow')).toBe(true);
        expect(app.body().contains('st-body--translate')).toBe(true);
    });
});

it('gives Design › Finish one column while Nosy takes its room', async () => {
    const app = await open(1440);
    const compact = () => app.$('c-final-design-panel').compact;
    expect(compact()).toBe(false);
    await app.click('.st-nosy');
    expect(compact()).toBe(true);
    await app.resize(1900);
    expect(compact()).toBe(false);
});
