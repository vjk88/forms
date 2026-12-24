import { createElement } from 'lwc';
import FinalFormViewer from 'c/finalFormViewer';
import { t } from 'c/finalTranslate';
import getSpecEnvelope from '@salesforce/apex/FinalRuntimeController.getSpecEnvelope';
import runtimeLabels from '@salesforce/apex/FinalRuntimeController.runtimeLabels';
import submitForm from '@salesforce/apex/FinalSubmitController.submitForm';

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

// Translations PR 4: the corner language menu. Choosing a language re-applies
// the author's ORIGINAL spec in it, keeping answers and the current page.
jest.mock('c/finalThemeCatalog', () => ({
    getBuiltinTheme: jest.fn(() => null)
}));
jest.mock(
    '@salesforce/apex/FinalRuntimeController.runtimeLabels',
    () => ({ default: jest.fn(() => Promise.resolve({})) }),
    { virtual: true }
);

function field(id, label) {
    return { id, type: 'field', label, render: { inputType: 'text' } };
}

function spec(extra = {}) {
    return {
        specVersion: 1,
        form: { name: 'Guest', targetObject: 'Contact' },
        layout: { type: 'stepper', options: {} },
        header: { style: 'none' },
        theme: null,
        settings: { completion: { mode: 'screen' } },
        submit: { label: 'Send', nextLabel: 'Go on' },
        pages: [
            {
                id: 'pg_1',
                name: 'About you',
                sections: [
                    {
                        id: 'sec_1',
                        style: 'plain',
                        columns: 1,
                        elements: [field('el_name', 'Your name')]
                    }
                ]
            },
            {
                id: 'pg_2',
                name: 'Extras',
                sections: [
                    {
                        id: 'sec_2',
                        style: 'plain',
                        columns: 1,
                        elements: [field('el_note', 'Note')]
                    }
                ]
            }
        ],
        languages: { default: 'en_US', available: ['en_US', 'fr'] },
        translations: {
            fr: {
                'el:el_name.label': 'Votre nom',
                'el:el_note.label': 'Remarque',
                'submit.label': 'Envoyer',
                'submit.nextLabel': 'Continuer',
                'page:pg_2.name': 'Supplements'
            }
        },
        ...extra
    };
}

const flush = () => new Promise((r) => setTimeout(r, 0));
async function settle() {
    await flush();
    await flush();
    await flush();
}

function deepText(root) {
    let text = root.textContent || '';
    for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) {
            text += ' ' + deepText(el.shadowRoot);
        }
        if (el.label) {
            text += ' ' + el.label;
        }
    }
    return text;
}

function deepQuery(root, selector) {
    const direct = root.querySelector(selector);
    if (direct) {
        return direct;
    }
    for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) {
            const found = deepQuery(el.shadowRoot, selector);
            if (found) {
                return found;
            }
        }
    }
    return null;
}

function findNav(root) {
    for (const el of root.querySelectorAll('*')) {
        if (el.tagName === 'X-TEST' && 'options' in el) {
            return el;
        }
        if (el.shadowRoot) {
            const found = findNav(el.shadowRoot);
            if (found) {
                return found;
            }
        }
    }
    return null;
}

function mount(value, { authoring = false } = {}) {
    const el = createElement('c-final-form-viewer', { is: FinalFormViewer });
    el.authoring = authoring;
    el.spec = value;
    el.delegateSubmit = true;
    document.body.appendChild(el);
    return el;
}

const menuOf = (el) => deepQuery(el.shadowRoot, 'c-final-language-menu');
const selectOf = (el) => menuOf(el).shadowRoot.querySelector('select');

async function choose(el, code) {
    const select = selectOf(el);
    select.value = code;
    select.dispatchEvent(new Event('change'));
    await settle();
}

describe('c-final-form-viewer language menu', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        window.history.replaceState({}, '', '/');
        try {
            window.sessionStorage.clear();
        } catch {
            // ignore
        }
        jest.clearAllMocks();
        runtimeLabels.mockImplementation(() => Promise.resolve({}));
    });

    it('is hidden with one language, or with no languages block', async () => {
        const one = mount(
            spec({ languages: { default: 'en_US', available: ['en_US'] } })
        );
        const none = mount(spec({ languages: undefined }));
        await settle();
        expect(menuOf(one)).toBeNull();
        expect(menuOf(none)).toBeNull();
    });

    it('is hidden when the author turned it off', async () => {
        const el = mount(
            spec({
                languages: {
                    default: 'en_US',
                    available: ['en_US', 'fr'],
                    showSwitcher: false
                }
            })
        );
        await settle();
        expect(menuOf(el)).toBeNull();
    });

    it('shows with 2+ languages, listing each in its own language', async () => {
        const el = mount(spec());
        await settle();
        expect(menuOf(el)).not.toBeNull();
        const names = [...selectOf(el).querySelectorAll('option')].map((o) =>
            o.textContent.trim()
        );
        expect(names[0]).toBe('English');
        expect(names[1]).toBe('Français');
    });

    it('switches default navigation and thank-you buttons without any saved button labels', async () => {
        const el = mount(
            spec({
                submit: undefined,
                settings: {
                    completion: { buttonGoesTo: 'url', buttonUrl: '/thanks' }
                },
                translations: {
                    fr: {
                        'submit.nextLabel': 'Suivant',
                        'submit.backLabel': 'Retour',
                        'submit.label': 'Envoyer',
                        'done.buttonLabel': 'Voir le dossier'
                    }
                }
            })
        );
        await settle();
        const bar = () =>
            deepQuery(el.shadowRoot, 'c-final-submit-bar').shadowRoot;
        expect(bar().querySelector('.next').textContent.trim()).toBe('Next');
        await choose(el, 'fr');
        expect(bar().querySelector('.next').textContent.trim()).toBe('Suivant');
        bar().querySelector('.next').click();
        await settle();
        expect(bar().querySelector('.back-link').textContent.trim()).toBe(
            'Retour'
        );
        expect(bar().querySelector('.primary').textContent.trim()).toBe(
            'Envoyer'
        );
        await choose(el, 'en_US');
        expect(bar().querySelector('.primary').textContent.trim()).toBe(
            'Submit'
        );
        await choose(el, 'fr');
        el.completeSubmit();
        await settle();
        const done = deepQuery(el.shadowRoot, 'c-final-after-submit');
        expect(done.shadowRoot.querySelector('button').textContent.trim()).toBe(
            'Voir le dossier'
        );
    });

    it('translates the one-at-a-time survey buttons even without layout options or a submit block', async () => {
        const el = mount(
            spec({
                form: { type: 'survey' },
                layout: { type: 'oneAtATime' },
                submit: undefined,
                translations: {
                    fr: {
                        'layout.advanceLabel': 'Poursuivre',
                        'submit.backLabel': 'Retour',
                        'submit.label': 'Envoyer'
                    }
                }
            }),
            { authoring: true }
        );
        await settle();
        await choose(el, 'fr');
        const primary = () => deepQuery(el.shadowRoot, '.primary-btn');
        expect(primary().textContent.trim()).toBe('Poursuivre');
        primary().click();
        await settle();
        expect(primary().textContent.trim()).toBe('Envoyer');
        expect(deepText(el.shadowRoot)).toContain('Retour');
    });

    it.each(['form', 'survey', 'freeform'])(
        'keeps a matrix answer when switching an existing %s to French and back',
        async (formType) => {
            const s = spec();
            s.form.type = formType;
            s.pages[0].sections[0].elements = [
                {
                    id: 'service',
                    type: 'matrix',
                    label: 'Service',
                    config: {
                        rows: [{ value: 'welcome', label: 'Welcome quality' }]
                    }
                }
            ];
            s.translations.fr['el:service.point:3'] = 'Accord';
            s.translations.fr['el:service.row:welcome'] = 'Accueil';
            const el = mount(s);
            await settle();
            const chosen = () =>
                deepQuery(el.shadowRoot, 'button[data-value="3"]');
            expect(chosen().getAttribute('aria-label')).toBe(
                'Welcome quality — Agree'
            );
            chosen().click();
            await settle();
            await choose(el, 'fr');
            expect(chosen().getAttribute('aria-label')).toBe(
                'Accueil — Accord'
            );
            expect(chosen().getAttribute('aria-checked')).toBe('true');
            await choose(el, 'en_US');
            expect(chosen().getAttribute('aria-label')).toBe(
                'Welcome quality — Agree'
            );
            expect(chosen().getAttribute('aria-checked')).toBe('true');
            expect(
                s.pages[0].sections[0].elements[0].config.points
            ).toBeUndefined();
        }
    );

    describe('tells screen readers its language', () => {
        const canadian = (extra) =>
            spec({
                languages: { default: 'en_US', available: ['en_US', 'fr_CA'] },
                translations: { fr_CA: { 'el:el_name.label': 'Votre nom' } },
                ...extra
            });

        it('from the link, and it follows the menu', async () => {
            window.history.replaceState({}, '', '/?lang=fr_CA');
            const el = mount(canadian());
            await settle();
            expect(el.getAttribute('lang')).toBe('fr-CA');
            // the page around the form keeps its own
            expect(document.documentElement.lang).not.toBe('fr-CA');
            await choose(el, 'en_US');
            expect(el.getAttribute('lang')).toBe('en-US');
        });

        it('the default when nothing else fits, also after sending', async () => {
            window.history.replaceState({}, '', '/?lang=de');
            const el = mount(
                canadian({
                    languages: { default: 'es', available: ['es', 'fr_CA'] }
                })
            );
            await settle();
            expect(el.getAttribute('lang')).toBe('es');
            el.completeSubmit();
            await settle();
            expect(el.getAttribute('lang')).toBe('es');
        });

        it('nothing when the author set no languages, even with a link', async () => {
            window.history.replaceState({}, '', '/?lang=fr');
            const el = mount(canadian());
            await settle();
            expect(el.getAttribute('lang')).toBe('fr-CA');
            // the words of this one could be in any language
            el.spec = spec({ languages: undefined });
            await settle();
            expect(el.hasAttribute('lang')).toBe(false);
        });

        it('switching back before the first language arrived goes back', async () => {
            const arrive = {};
            const el = mount(canadian(), { authoring: true });
            await settle();
            expect(deepText(el.shadowRoot)).toContain('Your name');
            runtimeLabels.mockImplementation(
                ({ lang }) =>
                    new Promise((resolve) => {
                        arrive[lang] = () =>
                            resolve({ Final_Run_Next: `Next in ${lang}` });
                    })
            );
            const next = () =>
                deepQuery(el.shadowRoot, 'c-final-submit-bar')
                    .shadowRoot.querySelector('.next')
                    .textContent.trim();
            await choose(el, 'fr_CA'); // still loading
            await choose(el, 'en_US');
            // the slow one arrives last
            arrive.en_US();
            await settle();
            arrive.fr_CA();
            await settle();
            expect(el.getAttribute('lang')).toBe('en-US');
            expect(deepText(el.shadowRoot)).toContain('Your name');
            expect(t('Final_Run_Next')).toBe('Next in en_US');
            expect(next()).not.toMatch(/fr_CA/);
        });

        it('the last of two quick switches wins, and two forms keep their own', async () => {
            const one = mount(canadian(), { authoring: true });
            const two = mount(canadian(), { authoring: true });
            await settle();
            const select = selectOf(one);
            for (const code of ['fr_CA', 'en_US', 'fr_CA']) {
                select.value = code;
                select.dispatchEvent(new Event('change'));
            }
            await settle();
            expect(one.getAttribute('lang')).toBe('fr-CA');
            expect(two.getAttribute('lang')).toBe('en-US');
            expect(deepText(one.shadowRoot)).toContain('Votre nom');
        });
    });

    it('shows in the Studio preview too', async () => {
        const el = mount(spec(), { authoring: true });
        await settle();
        expect(menuOf(el)).not.toBeNull();
        expect(deepText(el.shadowRoot)).toContain('Your name');
        await choose(el, 'fr');
        expect(deepText(el.shadowRoot)).toContain('Votre nom');
    });

    it('choosing French re-renders in French, keeping the answer and the page', async () => {
        const el = mount(spec());
        await settle();
        const nav = findNav(el.shadowRoot);
        nav.dispatchEvent(
            new CustomEvent('valuechange', {
                detail: { elementId: 'el_name', value: 'Ada' }
            })
        );
        nav.dispatchEvent(
            new CustomEvent('pagechange', { detail: { index: 1 } })
        );
        await settle();
        expect(findNav(el.shadowRoot).currentPageIndex).toBe(1);

        await choose(el, 'fr');

        expect(findNav(el.shadowRoot).currentPageIndex).toBe(1);
        const text = deepText(el.shadowRoot);
        expect(text).toContain('Remarque');
        expect(text).toContain('Supplements');
        expect(text).not.toContain('Extras');
        // the first page's typed answer is still there, by value
        expect(el.answers.el_name).toBe('Ada');
    });

    it.each(['stepper', 'splitHero'])(
        '%s keeps a signed-in save pending across a language change and honors its reply',
        async (type) => {
            let confirmSave;
            submitForm.mockReturnValueOnce(
                new Promise((resolve) => {
                    confirmSave = resolve;
                })
            );
            const published = spec({ layout: { type, options: {} } });
            published.pages = [published.pages[0]];
            getSpecEnvelope.mockResolvedValueOnce({
                versionId: 'a0Vpublished',
                spec: JSON.stringify(published)
            });
            const el = createElement('c-final-form-viewer', {
                is: FinalFormViewer
            });
            el.versionId = 'a0Vpublished';
            document.body.appendChild(el);
            await settle();
            const submit = () =>
                deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
                    new CustomEvent('submit')
                );
            submit();
            expect(submitForm).toHaveBeenCalledTimes(1);

            await choose(el, 'fr');
            expect(deepText(el.shadowRoot)).toContain('Votre nom');
            const nav = findNav(el.shadowRoot);
            const surface = el.shadowRoot.querySelector('.viewer-surface');
            expect(surface.getAttribute('aria-busy')).toBe('true');
            const split = type === 'splitHero';
            expect(surface.hasAttribute('inert')).toBe(!split);
            const lockedPanes = nav.shadowRoot.querySelectorAll(
                'aside[inert], .form > div[inert]'
            );
            expect(lockedPanes).toHaveLength(split ? 2 : 0);
            expect(menuOf(el).closest('[inert]')).toBeNull();
            nav.dispatchEvent(
                new CustomEvent('valuechange', {
                    detail: { elementId: 'el_name', value: 'Late' }
                })
            );
            expect(el.answers.el_name).toBeUndefined();
            submit();
            expect(submitForm).toHaveBeenCalledTimes(1);

            confirmSave({ recordId: '003000000000001AAA', childCount: 0 });
            await settle();
            expect(
                deepQuery(el.shadowRoot, 'c-final-after-submit')
            ).not.toBeNull();
            expect(menuOf(el)).toBeNull();
        }
    );

    it('meta.lang follows the chosen language on submit', async () => {
        const el = mount(spec());
        const handler = jest.fn();
        el.addEventListener('submitrequest', handler);
        await settle();
        await choose(el, 'fr');
        deepQuery(el.shadowRoot, 'c-final-submit-bar').dispatchEvent(
            new CustomEvent('submit')
        );
        await flush();
        expect(handler.mock.calls[0][0].detail.payload.meta.lang).toBe('fr');
    });

    it('the choice lasts for the visit (sessionStorage)', async () => {
        const el = mount(spec());
        await settle();
        await choose(el, 'fr');
        expect(window.sessionStorage.getItem('final-lang:inline')).toBe('fr');
        document.body.removeChild(el);

        const again = mount(spec());
        await settle();
        expect(deepText(again.shadowRoot)).toContain('Votre nom');
        expect(selectOf(again).value).toBe('fr');
    });

    it('still works when storage is blocked', async () => {
        const set = jest
            .spyOn(Storage.prototype, 'setItem')
            .mockImplementation(() => {
                throw new Error('blocked');
            });
        const el = mount(spec());
        await settle();
        await choose(el, 'fr');
        expect(deepText(el.shadowRoot)).toContain('Votre nom');
        set.mockRestore();
    });

    it('sits on the form side of a split hero, not over the picture', async () => {
        const el = mount(
            spec({
                layout: { type: 'splitHero', options: {} },
                header: { style: 'standard', title: 'Welcome' }
            })
        );
        await settle();
        const menu = menuOf(el);
        expect(menu).not.toBeNull();
        expect(menu.parentElement.getAttribute('slot')).toBe('corner');
    });
});
