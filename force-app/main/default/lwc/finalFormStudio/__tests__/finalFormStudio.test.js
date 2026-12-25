import lookParity from '../../../../../../scripts/qa/ai-look-parity.json';
import { createElement } from 'lwc';
import FinalFormStudio from 'c/finalFormStudio';
import { evaluateVisibility } from 'c/finalExpressionEngine';
import { CurrentPageReference } from 'lightning/navigation';
import loadStudio from '@salesforce/apex/FinalStudioController.loadStudio';
import saveDraft from '@salesforce/apex/FinalStudioController.saveDraftChecked';
import publishSpec from '@salesforce/apex/FinalSpecController.publishSpecChecked';
import getCustomTheme from '@salesforce/apex/FinalThemeController.getCustomTheme';
import discardDraft from '@salesforce/apex/FinalStudioController.discardDraft';
import LightningConfirm from 'lightning/confirm';
import FinalPublishDialog from 'c/finalPublishDialog';
import publishWarnings from '@salesforce/apex/FinalPublishWarnings.forPublish';
import listVersions from '@salesforce/apex/FinalStudioController.listVersions';
import getSpec from '@salesforce/apex/FinalSpecController.getSpec';
import setGuestAccess from '@salesforce/apex/FinalStudioController.setGuestAccess';
import setContextObject from '@salesforce/apex/FinalStudioController.setContextObject';
import describeFieldsForRules from '@salesforce/apex/FinalStudioController.describeFields';
import cloneForm from '@salesforce/apex/FinalFormActionsController.cloneForm';
import exportForm from '@salesforce/apex/FinalFormActionsController.exportForm';
import inspectImport from '@salesforce/apex/FinalFormActionsController.inspectImport';
import importForm from '@salesforce/apex/FinalFormActionsController.importForm';
import getActionSummary from '@salesforce/apex/FinalFormActionsController.getActionSummary';
import archiveForm from '@salesforce/apex/FinalFormActionsController.archiveForm';
import deleteForm from '@salesforce/apex/FinalFormActionsController.deleteForm';
import restoreForm from '@salesforce/apex/FinalFormActionsController.restoreForm';
import mintRecordLink from '@salesforce/apex/FinalStudioController.mintRecordLink';
import mintTrackedLink from '@salesforce/apex/FinalStudioController.mintTrackedLink';
import invalidateLinks from '@salesforce/apex/FinalStudioController.invalidateLinks';
import listLanguages from '@salesforce/apex/FinalStudioController.listLanguages';
import saveLinkName from '@salesforce/apex/FinalStudioController.saveLinkName';
import getAddressSettings from '@salesforce/apex/FinalSettingsController.getAddressSettings';

jest.mock(
    '@salesforce/apex/FinalStudioController.saveLinkName',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalSettingsController.getAddressSettings',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
// capture NavigationMixin.Navigate calls (lwc-recipes pattern)
const NAVIGATE = [];
jest.mock(
    '@salesforce/apex/FinalMappingController.listCreatableObjects',
    () => ({ default: jest.fn(() => Promise.resolve([])) }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalMappingController.compatibility',
    () => ({ default: jest.fn(() => Promise.resolve({})) }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalMappingController.describeQuestions',
    () => ({ default: jest.fn(() => Promise.resolve([])) }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalStudioController.listLanguages',
    () => ({ default: jest.fn(() => Promise.resolve([])) }),
    { virtual: true }
);
jest.mock('lightning/confirm', () => ({
    __esModule: true,
    default: { open: jest.fn() }
}));
// Publish has its own dialog now: LightningConfirm takes a plain string, so
// several warnings ran together into one unreadable paragraph.
jest.mock('c/finalPublishDialog', () => ({
    __esModule: true,
    default: { open: jest.fn() }
}));
jest.mock(
    'lightning/navigation',
    () => {
        const {
            createTestWireAdapter
        } = require('@salesforce/wire-service-jest-util');
        const Navigate = Symbol('Navigate');
        const NavigationMixin = (Base) =>
            class extends Base {
                [Navigate](pageRef) {
                    NAVIGATE.push(pageRef);
                }
            };
        NavigationMixin.Navigate = Navigate;
        return {
            CurrentPageReference: createTestWireAdapter(jest.fn()),
            NavigationMixin
        };
    },
    { virtual: true }
);

jest.mock(
    '@salesforce/apex/FinalPublishWarnings.forPublish',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalStudioController.loadStudio',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalStudioController.saveDraftChecked',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalStudioController.discardDraft',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalStudioController.listVersions',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalSpecController.publishSpecChecked',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalSpecController.getSpec',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalStudioController.setContextObject',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalStudioController.setGuestAccess',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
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
jest.mock(
    '@salesforce/apex/FinalThemeController.getCustomTheme',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalFormActionsController.cloneForm',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalFormActionsController.exportForm',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalFormActionsController.inspectImport',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalFormActionsController.importForm',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalFormActionsController.getActionSummary',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalFormActionsController.archiveForm',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalFormActionsController.deleteForm',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalFormActionsController.restoreForm',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const SPEC = {
    specVersion: 1,
    form: { name: 'T' },
    layout: { type: 'scroll', options: {} },
    header: { style: 'none' },
    theme: { source: 'builtin', name: 'editorialIvory', overrides: {} },
    pages: [],
    submit: { label: 'Submit' }
};

const VERSIONS = [
    { id: 'a0V2', versionNumber: 2, isPublished: false, isDraft: true },
    { id: 'a0V1', versionNumber: 1, isPublished: true, isDraft: false }
];

/** What saveDraftChecked returns (review 7-2). */
const savedDraft = (draftVersionId, versionNumber = 2) => ({
    draftVersionId,
    versionNumber,
    stamp: `stamp-${draftVersionId}`
});

function mount() {
    const el = createElement('c-final-form-studio', { is: FinalFormStudio });
    document.body.appendChild(el);
    return el;
}

// previews render through the device stage now — drill into its shadow
function previewViewer(el) {
    const stage = el.shadowRoot.querySelector('c-final-preview-stage');
    return stage && stage.shadowRoot.querySelector('c-final-form-viewer');
}

const flush = () => new Promise((r) => setTimeout(r, 0));
// fake-timer flush: n sequential microtask ticks without touching the clock
const micro = (n) => {
    return n ? Promise.resolve().then(() => micro(n - 1)) : Promise.resolve();
};

function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

// The preview's device and zoom rows are c-final-button-group (DESIGN_SYSTEM 5.7).
function stageButton(stageEl, group, value) {
    return stageEl.shadowRoot
        .querySelector(`c-final-button-group[data-group="${group}"]`)
        .shadowRoot.querySelector(`button[data-value="${value}"]`);
}

describe('c-final-form-studio', () => {
    it('opens the Forest Mist draft from the Apex Look regression in Studio', async () => {
        loadStudio.mockResolvedValue({
            name: 'Intake',
            specJson: JSON.stringify(lookParity.expected),
            draftVersionId: 'a0V2',
            versionNumber: 2,
            activeVersionNumber: 1,
            formType: 'Survey'
        });
        listVersions.mockResolvedValue(VERSIONS);
        const studio = mount();
        try {
            CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
            await flush();
            await flush();
            const opened = previewViewer(studio).spec;
            expect(opened.theme).toEqual(lookParity.expected.theme);
            expect(opened.header.logo).toEqual(
                lookParity.published.header.logo
            );
            expect(opened.pages[0].sections[0].elements[1]).toMatchObject(
                lookParity.published.pages[0].sections[0].elements[1]
            );
            expect(opened.translations).toEqual(
                lookParity.published.translations
            );
            expect(opened.unknown).toEqual(lookParity.published.unknown);
        } finally {
            studio.remove();
        }
    });
    describe('builder keyboard and move actions', () => {
        afterEach(async () => {
            // Let the real preview's lazy layout render finish before teardown.
            jest.useRealTimers();
            await flush();
            await flush();
        });
        async function setup() {
            jest.useFakeTimers();
            const spec = {
                ...SPEC,
                pages: [
                    {
                        id: 'p1',
                        name: 'Details',
                        sections: [
                            {
                                id: 's1',
                                title: 'Contact',
                                elements: [
                                    { id: 'q1', type: 'field', label: 'Email' },
                                    { id: 'q2', type: 'field', label: 'Phone' }
                                ]
                            },
                            { id: 's2', title: 'Other', elements: [] },
                            {
                                id: 'r1',
                                title: 'Contacts',
                                repeat: { childObject: 'Contact' },
                                elements: [
                                    {
                                        id: 'child',
                                        type: 'field',
                                        label: 'Child name'
                                    }
                                ]
                            }
                        ]
                    },
                    { id: 'p2', name: 'Empty page', sections: [] },
                    {
                        id: 'p3',
                        name: 'Related',
                        sections: [
                            {
                                id: 'r2',
                                title: 'More contacts',
                                repeat: { childObject: 'Contact' },
                                elements: []
                            },
                            {
                                id: 'r3',
                                title: 'Cases',
                                repeat: { childObject: 'Case' },
                                elements: []
                            },
                            {
                                id: 'block',
                                block: true,
                                elements: [{ id: 'text', type: 'richText' }]
                            }
                        ]
                    }
                ]
            };
            loadStudio.mockResolvedValue({
                name: 'Keyboard',
                specJson: JSON.stringify(spec),
                draftVersionId: 'a0V2',
                versionNumber: 2
            });
            listVersions.mockResolvedValue([]);
            saveDraft.mockResolvedValue(savedDraft('a0V2'));
            const el = mount();
            CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
            await micro(25);
            el.shadowRoot.querySelector('.st-mode').click();
            await micro(20);
            return {
                el,
                canvas: el.shadowRoot.querySelector('c-final-builder-canvas')
            };
        }
        /** Selection is a plain click now — the context menu was removed
         *  (owner 2026-09-06); Alt+Arrow is the only reorder shortcut. */
        const selectItem = (canvas, id) =>
            canvas.shadowRoot
                .querySelector(`[data-nav][data-id="${id}"]`)
                .click();
        const altMove = (canvas, id, key) => {
            const node = canvas.shadowRoot.querySelector(
                `[data-nav][data-id="${id}"]`
            );
            node.focus();
            node.dispatchEvent(
                new KeyboardEvent('keydown', {
                    key,
                    altKey: true,
                    bubbles: true,
                    cancelable: true
                })
            );
        };

        it('Alt+Arrow reorders a question, preserving selection/focus, with undo and autosave', async () => {
            const { el, canvas } = await setup();
            selectItem(canvas, 'q1');
            await micro(10);
            altMove(canvas, 'q1', 'ArrowDown');
            await micro(20);
            expect(
                canvas.spec.pages[0].sections[0].elements.map((q) => q.id)
            ).toEqual(['q2', 'q1']);
            expect(canvas.selection).toEqual({ kind: 'element', id: 'q1' });
            expect(canvas.shadowRoot.activeElement.dataset.id).toBe('q1');
            expect(
                canvas.shadowRoot.querySelector('[role="status"]').textContent
            ).toContain('position 2 of 2');

            el.shadowRoot.querySelector('.st-undo').click();
            await micro(20);
            expect(
                canvas.spec.pages[0].sections[0].elements.map((q) => q.id)
            ).toEqual(['q1', 'q2']);

            jest.advanceTimersByTime(1000);
            await micro(20);
            const saved = JSON.parse(saveDraft.mock.calls.at(-1)[0].specJson);
            expect(
                saved.pages[0].sections[0].elements.map((q) => q.id)
            ).toEqual(['q1', 'q2']);
            // the live-region string is chrome, never persisted
            expect(JSON.stringify(saved)).not.toContain('announcement');
        });

        it('enforces object context and standalone-block rules at the mutation boundary', async () => {
            // These are the DRAG intents — the canvas emits the same events on
            // drop, so the Studio-side guards still need to hold with the
            // context menu gone.
            const { canvas } = await setup();
            const before = canvas.spec;
            for (const detail of [
                { id: 'q1', sectionId: 'r1' },
                { id: 'child', sectionId: 's1' },
                { id: 'child', sectionId: 'r3' },
                { id: 'child', pageId: 'p2' },
                { id: 'q1', sectionId: 'block' }
            ])
                canvas.dispatchEvent(
                    new CustomEvent('moveelement', { detail })
                );
            await micro(20);
            expect(canvas.spec).toBe(before);
        });

        it('Alt+Arrow reorders sections within a page and pages within the form', async () => {
            const { canvas } = await setup();
            selectItem(canvas, 's2');
            await micro(10);
            altMove(canvas, 's2', 'ArrowUp');
            await micro(20);
            expect(canvas.spec.pages[0].sections[0].id).toBe('s2');
            expect(canvas.shadowRoot.activeElement.dataset.id).toBe('s2');

            altMove(canvas, 'p2', 'ArrowUp');
            await micro(20);
            expect(canvas.spec.pages.map((page) => page.id)).toEqual([
                'p2',
                'p1',
                'p3'
            ]);
            expect(canvas.currentPageIndex).toBe(0);
            expect(canvas.shadowRoot.activeElement.dataset.id).toBe('p2');
        });

        it('restores focus to next, previous and parent items after deleting', async () => {
            const { canvas } = await setup();
            const remove = (id) =>
                canvas.shadowRoot
                    .querySelector(`.bc-x[data-id="${id}"]`)
                    .click();
            remove('q1');
            await micro(20);
            expect(canvas.shadowRoot.activeElement.dataset.id).toBe('q2');
            remove('q2');
            await micro(20);
            expect(canvas.shadowRoot.activeElement.dataset.id).toBe('s1');
            expect(canvas.selection).toEqual({ kind: 'section', id: 's1' });
            remove('s1');
            await micro(20);
            expect(canvas.shadowRoot.activeElement.dataset.id).toBe('s2');
            remove('r1');
            await micro(20);
            expect(canvas.shadowRoot.activeElement.dataset.id).toBe('s2');
            remove('s2');
            await micro(20);
            expect(canvas.shadowRoot.activeElement.dataset.id).toBe('p1');
            remove('p1');
            await micro(20);
            expect(canvas.shadowRoot.activeElement.dataset.id).toBe('p2');
            expect(canvas.selection).toEqual({ kind: 'page', id: 'p2' });
        });
    });
    it('labels the lone working version as v1 Draft', async () => {
        loadStudio.mockResolvedValue({
            name: 'Unpublished form',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V1',
            versionNumber: 1,
            activeVersionNumber: null
        });
        listVersions.mockResolvedValue([
            { id: 'a0V1', versionNumber: 1, isPublished: false, isDraft: true }
        ]);
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await flush();
        await flush();

        const option = el.shadowRoot.querySelector('.st-verselect option');
        expect(option.textContent).toBe('v1 · Draft');
    });

    it('loads an Apex-authored draft with a required currency question and standalone consent', async () => {
        const question = {
            id: 'el_6ff71b61f51abe46',
            type: 'field',
            binding: null,
            label: 'Quoted price',
            required: true,
            visibility: null,
            config: { inputType: 'currency' },
            validation: [
                {
                    id: 'vr_k6sd3vf8',
                    type: 'required',
                    message: 'Quoted price is required.'
                }
            ]
        };
        const consent = {
            id: 'el_63d53ee987ad37aa',
            type: 'consent',
            binding: null,
            label: 'Accept terms',
            required: true,
            visibility: null,
            config: { html: '<p>Confirm terms.</p>' },
            validation: [
                {
                    id: 'vr_di1xz624',
                    type: 'required',
                    message: 'Please accept to continue.'
                }
            ]
        };
        const spec = {
            ...SPEC,
            form: { type: 'freeform', name: 'Quote request' },
            pages: [
                {
                    id: 'pg_27477bcbb956f206',
                    name: 'Quote',
                    sections: [
                        {
                            id: 'sec_1e8294a2e7d80111',
                            title: 'Price',
                            columns: 1,
                            elements: [question]
                        },
                        {
                            id: 'sec_8f69eca12bdf76ac',
                            title: '',
                            style: 'plain',
                            columns: 1,
                            block: true,
                            elements: [consent]
                        }
                    ]
                }
            ]
        };
        loadStudio.mockResolvedValue({
            name: 'Quote request',
            specJson: JSON.stringify(spec),
            stamp: 'apex-draft-stamp',
            draftVersionId: 'a0V1',
            versionNumber: 1
        });
        listVersions.mockResolvedValue([]);
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await flush();
        await flush();

        let viewer = previewViewer(el);
        expect(viewer.spec.pages[0].sections[0].elements[0]).toMatchObject(
            question
        );
        el.shadowRoot.querySelector('.st-mode').click();
        await flush();
        await flush();
        const canvas = el.shadowRoot.querySelector('c-final-builder-canvas');
        expect(canvas.spec.pages[0].sections[1]).toMatchObject({
            block: true,
            elements: [consent]
        });
        expect(loadStudio).toHaveBeenCalledWith({ formId: 'a0F1' });
    });

    it('loads authored conditions in Studio preview and evaluates both answer branches', async () => {
        const visibility = {
            action: 'show',
            logic: 'custom',
            customLogic: '1 AND NOT (2)',
            rules: [
                { source: 'el_age', operator: 'greaterThan', value: 17 },
                { source: 'el_age', operator: 'isBlank' }
            ]
        };
        const fixture = {
            ...SPEC,
            form: { type: 'freeform', name: 'Rules fixture' },
            pages: [
                {
                    id: 'pg_rules',
                    name: 'Eligibility',
                    sections: [
                        {
                            id: 'sec_rules',
                            title: 'Questions',
                            elements: [
                                {
                                    id: 'el_age',
                                    type: 'field',
                                    label: 'Age',
                                    config: { inputType: 'number' }
                                },
                                {
                                    id: 'el_notes',
                                    type: 'field',
                                    label: 'Notes',
                                    visibility
                                }
                            ]
                        }
                    ]
                }
            ]
        };
        loadStudio.mockResolvedValue({
            name: 'Rules fixture',
            specJson: JSON.stringify(fixture),
            draftVersionId: 'a0V1',
            versionNumber: 1
        });
        listVersions.mockResolvedValue([]);
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await flush();
        await flush();

        const condition =
            previewViewer(el).spec.pages[0].sections[0].elements[1].visibility;
        const context = (value) => ({
            getValue: () => value,
            getType: () => 'number'
        });
        expect(condition).toEqual(visibility);
        expect(evaluateVisibility(condition, context(15))).toBe(false);
        expect(evaluateVisibility(condition, context(20))).toBe(true);
    });

    it('shares editable preview answers and device across Build/Design, isolates history, and resets on form load', async () => {
        const spec = {
            ...SPEC,
            pages: [
                {
                    id: 'p',
                    sections: [
                        {
                            id: 's',
                            elements: [
                                {
                                    id: 'q',
                                    type: 'field',
                                    config: { inputType: 'text' }
                                }
                            ]
                        }
                    ]
                }
            ]
        };
        loadStudio.mockResolvedValue({
            name: 'Session',
            specJson: JSON.stringify(spec),
            draftVersionId: 'a0V2',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        listVersions.mockResolvedValue(VERSIONS);
        getSpec.mockResolvedValue(JSON.stringify(spec));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await flush();
        await flush();
        const stage = () =>
            el.shadowRoot.querySelector('c-final-preview-stage');
        stageButton(stage(), 'devices', 'tablet').click();
        previewViewer(el)
            .shadowRoot.querySelector('x-test')
            .dispatchEvent(
                new CustomEvent('valuechange', {
                    detail: { elementId: 'q', value: 'Draft answer' }
                })
            );
        for (const mode of [0, 1, 0]) {
            el.shadowRoot.querySelectorAll('.st-mode')[mode].click();
            // Each mode must finish mounting before the next user interaction.
            // eslint-disable-next-line no-await-in-loop
            await flush();
            expect(stage().getSession().viewer.answers.q).toBe('Draft answer');
            expect(stage().getSession().device).toBe('tablet');
            expect(stage().session).toBeUndefined(); // consumed snapshots do not retain files
        }
        const picker = el.shadowRoot.querySelector('.st-verselect');
        picker.value = 'a0V1';
        picker.dispatchEvent(new CustomEvent('change'));
        await flush();
        expect(previewViewer(el).preservePreview).toBe(false);
        picker.value = 'a0V2';
        picker.dispatchEvent(new CustomEvent('change'));
        await flush();
        expect(stage().getSession().viewer.answers.q).toBe('Draft answer');
        CurrentPageReference.emit({ state: { c__formId: 'a0F2' } });
        await flush();
        await flush();
        expect(stage().getSession().viewer.answers).toEqual({});
    });
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        NAVIGATE.length = 0;
        jest.clearAllMocks();
        jest.useRealTimers(); // a failed fake-timer test must not starve the next
    });

    it('URL contract: no c__formId → redirect to the Forms tab', async () => {
        mount();
        CurrentPageReference.emit({ state: {} });
        await flush();
        expect(NAVIGATE).toHaveLength(1);
        expect(NAVIGATE[0].attributes.apiName).toBe('Final_Forms');
        expect(loadStudio).not.toHaveBeenCalled();
    });

    it('hosted mode (VF full page): hostFormId seeds the load, Exit uses exitUrl', async () => {
        loadStudio.mockResolvedValue({
            name: 'Hosted',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V9',
            versionNumber: 1,
            activeVersionNumber: null
        });
        listVersions.mockResolvedValue([]);
        const orig = window.location;
        const assign = jest.fn();
        delete window.location;
        window.location = { assign };

        const el = createElement('c-final-form-studio', {
            is: FinalFormStudio
        });
        el.hostFormId = 'a0F7';
        el.exitUrl = 'https://org.my.salesforce.com/lightning/n/Final_Forms';
        document.body.appendChild(el);
        await flush();
        await flush();

        // no CurrentPageReference emission anywhere — the seed did the load
        expect(loadStudio).toHaveBeenCalledWith({ formId: 'a0F7' });
        el.shadowRoot.querySelector('.st-exit').click();
        await flush(); // exit now finishes any save first
        expect(assign).toHaveBeenCalledWith(
            'https://org.my.salesforce.com/lightning/n/Final_Forms'
        );
        expect(NAVIGATE).toHaveLength(0);

        window.location = orig;
    });

    it('loads the draft, shows the chip fallback (no version list), renders panel + live preview', async () => {
        loadStudio.mockResolvedValue({
            name: 'Contact us',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        listVersions.mockRejectedValue(new Error('down'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await flush();
        await flush();
        expect(loadStudio).toHaveBeenCalledWith({ formId: 'a0F1' });
        expect(el.shadowRoot.querySelector('.st-chip').textContent).toBe(
            'v2 · Draft'
        );
        expect(
            el.shadowRoot.querySelector('c-final-design-panel')
        ).not.toBeNull();
        expect(previewViewer(el)).not.toBeNull();
        // the mode toggle lives in the LEFT cluster — before the spacer
        const bar = el.shadowRoot.querySelector('.st-bar');
        const kids = Array.from(bar.children);
        expect(kids.indexOf(bar.querySelector('.st-modes'))).toBeLessThan(
            kids.indexOf(bar.querySelector('.st-spacer'))
        );
    });

    it('Design pane: search is navigation only; Colors tab edits update preview, autosave and undo', async () => {
        jest.useFakeTimers();
        loadStudio.mockResolvedValue({
            name: 'Rail',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V1',
            versionNumber: 1
        });
        listVersions.mockResolvedValue([]);
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(40);
        const root = el.shadowRoot;
        // the old strip above the preview is gone in every mode
        expect(root.querySelector('c-final-design-toolbar')).toBeNull();
        const panel = root.querySelector('c-final-design-panel');
        panel.shadowRoot
            .querySelector('c-final-button-group.lens')
            .dispatchEvent(
                new CustomEvent('change', { detail: { value: 'advanced' } })
            );
        await micro(20);
        expect(root.querySelector('c-final-design-toolbar')).toBeNull();
        panel.shadowRoot.querySelector('c-final-design-search').dispatchEvent(
            new CustomEvent('settingselect', {
                detail: { key: 'typography' }
            })
        );
        await micro(20);
        expect(
            panel.shadowRoot
                .querySelector('[data-control="typography"]')
                .closest('details').open
        ).toBe(true);
        expect(root.querySelector('.st-undo').disabled).toBe(true);
        expect(saveDraft).not.toHaveBeenCalled();
        panel.shadowRoot
            .querySelector('c-final-studio-rail')
            .dispatchEvent(
                new CustomEvent('select', { detail: { key: 'colors' } })
            );
        await micro(20);
        panel.shadowRoot
            .querySelector(
                '.colors-tab c-final-color-control[data-key="labelColor"]'
            )
            .dispatchEvent(
                new CustomEvent('change', { detail: { value: '#123456' } })
            );
        await micro(20);
        expect(previewViewer(el).spec.theme.overrides.palette.labelColor).toBe(
            '#123456'
        );
        jest.advanceTimersByTime(1000);
        await micro(30);
        expect(saveDraft).toHaveBeenCalledTimes(1);
        expect(
            JSON.parse(saveDraft.mock.calls[0][0].specJson).theme.overrides
                .palette.labelColor
        ).toBe('#123456');
        root.querySelector('.st-undo').click();
        await micro(20);
        expect(
            previewViewer(el).spec.theme.overrides.palette?.labelColor
        ).toBeUndefined();
        root.querySelectorAll('.st-mode')[0].click();
        await micro(20);
        expect(root.querySelector('c-final-design-panel')).toBeNull();
        expect(root.querySelector('c-final-builder-canvas')).not.toBeNull();
    });

    it('keeps a Nosy trial live through rule edits and restart without applying it', async () => {
        const makeSpec = (min) => ({
            ...SPEC,
            form: { name: 'Intake', type: 'freeform' },
            pages: [
                {
                    id: 'p',
                    sections: [
                        {
                            id: 's',
                            elements: [
                                {
                                    id: 'el_ref',
                                    type: 'field',
                                    label: 'Reference',
                                    config: { inputType: 'text' },
                                    validation: [
                                        {
                                            id: 'v1',
                                            type: 'pattern',
                                            pattern: '^.{' + min + ',}$',
                                            message: 'Minimum ' + min
                                        }
                                    ]
                                }
                            ]
                        }
                    ]
                }
            ]
        });
        loadStudio.mockResolvedValue({
            name: 'Intake',
            formType: 'Freeform',
            specJson: JSON.stringify(makeSpec(3)),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        const studio = mount();
        const root = studio.shadowRoot;
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await flush();
        root.querySelector('.st-mode').click();
        await flush();
        root.querySelector('.st-nosy').click();
        await flush();
        const panel = root.querySelector('c-final-nosy-panel');
        panel.dispatchEvent(
            new CustomEvent('guide', { detail: { id: 'checks' } })
        );
        await flush();
        const box = () => panel.shadowRoot.querySelector('.ny-input input');
        const status = () =>
            panel.shadowRoot.querySelector('.ny-result').textContent;
        const trial = (value) => {
            box().value = value;
            box().dispatchEvent(new CustomEvent('input'));
        };
        trial('abcd');
        await flush();
        expect(status()).toContain('Passes');
        expect(saveDraft).not.toHaveBeenCalled();
        root.querySelector('c-final-field-palette').dispatchEvent(
            new CustomEvent('specchange', { detail: { spec: makeSpec(5) } })
        );
        await flush();
        expect(status()).toContain('Minimum 5');
        const stage = root.querySelector('c-final-preview-stage');
        stage.shadowRoot.querySelector('.ps-refresh').click();
        await flush();
        expect(box().value).toBe('abcd');
        expect(status()).toContain('Minimum 5');
        expect(
            previewViewer(studio).getPreviewState().answers.el_ref
        ).toBeUndefined();
        trial('abcde');
        await flush();
        expect(status()).toContain('Passes');
        panel.shadowRoot.querySelector('.ny-apply').click();
        await flush();
        expect(previewViewer(studio).getPreviewState().answers.el_ref).toBe(
            'abcde'
        );
        expect(stage.helpTarget.trial).toBeUndefined();
        root.querySelector('.st-nosy').click();
    });

    it('opens Emails from Nosy and comes back to Nosy when it closes', async () => {
        loadStudio.mockResolvedValue({
            name: 'Intake',
            formType: 'Freeform',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        const root = mount().shadowRoot;
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await flush();
        root.querySelector('.st-mode').click();
        await flush();
        root.querySelector('.st-nosy').click();
        await flush();
        const panel = root.querySelector('c-final-nosy-panel');
        panel.dispatchEvent(
            new CustomEvent('showguide', { detail: { topic: 'emails' } })
        );
        await flush();
        expect(
            root.querySelector('c-final-studio-settings-panel')
        ).not.toBeNull();
        const back = jest.spyOn(panel, 'focusGuide');
        root.querySelector('[data-id="settings-close"]').click();
        await flush();
        expect(root.querySelector('c-final-studio-settings-panel')).toBeNull();
        expect(back).toHaveBeenCalledTimes(1);
        root.querySelector('.st-nosy').click();
    });

    it('opens Nosy on looks from Design, and the theme picker from Nosy', async () => {
        loadStudio.mockResolvedValue({
            name: 'Intake',
            formType: 'Freeform',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        const root = mount().shadowRoot;
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await flush();
        if (!root.querySelector('c-final-design-panel')) {
            root.querySelectorAll('.st-mode')[1].click();
            await flush();
        }
        root.querySelector('.st-nosy').click();
        await flush();
        const panel = root.querySelector('c-final-nosy-panel');
        expect(panel.topic).toBe('look');
        expect(root.querySelector('c-final-design-panel')).toBeNull();
        panel.dispatchEvent(
            new CustomEvent('showguide', { detail: { topic: 'look' } })
        );
        await flush();
        const design = root.querySelector('c-final-design-panel');
        const picker = design.shadowRoot.querySelector(
            'c-final-gallery-picker'
        );
        expect(picker.mode).toBe('theme');
        root.querySelector('.st-nosy').click();
        await flush();
        root.querySelector('.st-nosy').click();
    });

    it('follows a selected text block in Nosy, and opens it at Insert answer', async () => {
        const text = (elements) => ({
            ...SPEC,
            form: { name: 'Intake', type: 'freeform' },
            pages: [{ id: 'p', sections: [{ id: 's', elements }] }]
        });
        const load = (elements) =>
            loadStudio.mockResolvedValue({
                name: 'Intake',
                formType: 'Freeform',
                specJson: JSON.stringify(text(elements)),
                draftVersionId: 'a0V1',
                versionNumber: 2,
                activeVersionNumber: 1
            });
        load([
            {
                id: 'el_q',
                type: 'field',
                label: 'First name',
                config: { inputType: 'text' }
            },
            {
                id: 'el_t',
                type: 'richText',
                label: 'Hello',
                config: { html: '<p>Hi {!el_q|there}</p>' }
            }
        ]);
        const root = mount().shadowRoot;
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await flush();
        root.querySelector('.st-mode').click();
        await flush();
        root.querySelector('.st-nosy').click();
        await flush();
        root.querySelector('c-final-preview-stage').dispatchEvent(
            new CustomEvent('elementselect', { detail: { elementId: 'el_t' } })
        );
        await flush();
        const nosy = root.querySelector('c-final-nosy-panel');
        expect(nosy.topic).toBe('textAnswers');
        expect(nosy.shadowRoot.querySelector('.ny-card').textContent).toContain(
            'First name'
        );
        const reveal = jest.spyOn(
            root.querySelector('c-final-property-panel'),
            'reveal'
        );
        nosy.shadowRoot.querySelector('.ny-action').click();
        await flush();
        expect(reveal).toHaveBeenCalledWith('textAnswers');
        root.querySelector('.st-nosy').click();
    });

    it('specchange autosaves ONCE after the debounce window', async () => {
        jest.useFakeTimers();
        loadStudio.mockResolvedValue({
            name: 'Contact us',
            specJson: JSON.stringify(SPEC),
            draftVersionId: null,
            versionNumber: 1,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V9'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();

        const panel = el.shadowRoot.querySelector('c-final-design-panel');
        const edited = JSON.parse(JSON.stringify(SPEC));
        edited.submit.label = 'Send';
        panel.dispatchEvent(
            new CustomEvent('specchange', { detail: { spec: edited } })
        );
        panel.dispatchEvent(
            new CustomEvent('specchange', { detail: { spec: edited } })
        );
        await Promise.resolve(); // LWC re-render is microtask-based
        expect(el.shadowRoot.querySelector('.st-saved').textContent).toBe(
            'Unsaved changes'
        );
        jest.advanceTimersByTime(1000);
        expect(saveDraft).toHaveBeenCalledTimes(1);
        expect(
            JSON.parse(saveDraft.mock.calls[0][0].specJson).submit.label
        ).toBe('Send');
        jest.useRealTimers();
    });

    describe('switching forms by URL saves the one you leave (review 7-8)', () => {
        const loadA = {
            name: 'Form A',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1,
            stamp: 'stamp-A'
        };
        const loadB = { ...loadA, name: 'Form B', stamp: 'stamp-B' };
        const editA = (el, label) => {
            const edited = JSON.parse(JSON.stringify(SPEC));
            edited.submit.label = label;
            el.shadowRoot
                .querySelector('c-final-design-panel')
                .dispatchEvent(
                    new CustomEvent('specchange', { detail: { spec: edited } })
                );
        };
        const openA = async () => {
            loadStudio.mockResolvedValueOnce(loadA).mockResolvedValue(loadB);
            listVersions.mockResolvedValue([]);
            const el = mount();
            CurrentPageReference.emit({ state: { c__formId: 'a0FA' } });
            await flush();
            await flush();
            return el;
        };

        it('saves the last edit to form A before form B loads', async () => {
            saveDraft.mockResolvedValue(savedDraft('a0V1'));
            const el = await openA();
            editA(el, 'Send A');
            // navigate inside the 900 ms autosave wait
            CurrentPageReference.emit({ state: { c__formId: 'a0FB' } });
            await flush();
            await flush();
            expect(saveDraft).toHaveBeenCalledTimes(1);
            const call = saveDraft.mock.calls[0][0];
            expect(call.formId).toBe('a0FA');
            expect(call.baseStamp).toBe('stamp-A');
            expect(JSON.parse(call.specJson).submit.label).toBe('Send A');
            // A was saved first, then B loaded
            expect(loadStudio.mock.calls.map((c) => c[0].formId)).toEqual([
                'a0FA',
                'a0FB'
            ]);
            expect(
                saveDraft.mock.invocationCallOrder[0] <
                    loadStudio.mock.invocationCallOrder[1]
            ).toBe(true);
            // the cancelled debounce never fires a save into B
            await new Promise((r) => setTimeout(r, 1000));
            expect(saveDraft).toHaveBeenCalledTimes(1);
        });

        it('finishes an edit made while a save was already running', async () => {
            let release;
            saveDraft
                .mockImplementationOnce(
                    () =>
                        new Promise((r) => {
                            release = () => r(savedDraft('a0V1'));
                        })
                )
                .mockResolvedValue(savedDraft('a0V1'));
            const el = await openA();
            editA(el, 'First');
            await new Promise((r) => setTimeout(r, 1000)); // autosave starts
            expect(saveDraft).toHaveBeenCalledTimes(1);
            editA(el, 'Second'); // lands while the first save is in flight
            CurrentPageReference.emit({ state: { c__formId: 'a0FB' } });
            await flush();
            expect(loadStudio).toHaveBeenCalledTimes(1); // B waits
            release();
            await flush();
            await flush();
            expect(saveDraft).toHaveBeenCalledTimes(2);
            const second = saveDraft.mock.calls[1][0];
            expect(second.formId).toBe('a0FA');
            expect(JSON.parse(second.specJson).submit.label).toBe('Second');
            expect(loadStudio.mock.calls[1][0].formId).toBe('a0FB');
        });

        it.each([
            'boom',
            'This form was archived, so it can’t be saved or published. Restore it to keep editing.',
            'This form was changed in another tab. Reload to see the latest; edits made here since then weren’t saved.'
        ])(
            'warns when leaving form A after a save refusal (%s)',
            async (message) => {
                saveDraft.mockRejectedValue({ body: { message } });
                const el = await openA();
                const toasts = [];
                el.addEventListener('lightning__showtoast', (e) =>
                    toasts.push(e.detail)
                );
                editA(el, 'Lost?');
                CurrentPageReference.emit({ state: { c__formId: 'a0FB' } });
                await flush();
                await flush();
                expect(toasts).toHaveLength(1);
                expect(toasts[0].title).toBe(
                    'Couldn’t save your last change to Form A.'
                );
                expect(toasts[0].variant).toBe('error');
                expect(loadStudio.mock.calls[1][0].formId).toBe('a0FB');
            }
        );

        it('A → B → C quickly: only C loads', async () => {
            let release;
            saveDraft.mockImplementationOnce(
                () =>
                    new Promise((r) => {
                        release = () => r(savedDraft('a0V1'));
                    })
            );
            const el = await openA();
            editA(el, 'Edit');
            CurrentPageReference.emit({ state: { c__formId: 'a0FB' } });
            await flush();
            CurrentPageReference.emit({ state: { c__formId: 'a0FC' } });
            await flush();
            release();
            await flush();
            await flush();
            expect(saveDraft).toHaveBeenCalledTimes(1);
            expect(loadStudio.mock.calls.map((c) => c[0].formId)).toEqual([
                'a0FA',
                'a0FC'
            ]);
        });

        it('nothing unsaved: the next form loads straight away', async () => {
            const el = await openA();
            expect(el).toBeTruthy();
            CurrentPageReference.emit({ state: { c__formId: 'a0FB' } });
            await flush();
            expect(saveDraft).not.toHaveBeenCalled();
            expect(loadStudio.mock.calls[1][0].formId).toBe('a0FB');
        });
    });

    it('Build mode: palette click-add mints an element with id/binding/validation and autosaves', async () => {
        jest.useFakeTimers();
        loadStudio.mockResolvedValue({
            name: 'Contact us',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();

        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await Promise.resolve();
        const palette = el.shadowRoot.querySelector('c-final-field-palette');
        expect(palette).not.toBeNull();
        expect(
            el.shadowRoot.querySelector('c-final-builder-canvas')
        ).not.toBeNull();

        palette.dispatchEvent(
            new CustomEvent('addfield', {
                detail: {
                    field: {
                        apiName: 'Email',
                        label: 'Email',
                        inputType: 'email',
                        required: true
                    }
                }
            })
        );
        jest.advanceTimersByTime(1000);
        expect(saveDraft).toHaveBeenCalledTimes(1);
        const saved = JSON.parse(saveDraft.mock.calls[0][0].specJson);
        const added = saved.pages[0].sections[0].elements.at(-1);
        expect(added.id).toMatch(/^el_[a-z0-9]{8,}$/);
        expect(added.binding.field).toBe('Email');
        expect(added.config.inputType).toBe('email');
        expect(added.validation[0].type).toBe('required');
        jest.useRealTimers();
    });

    it('keeps languages and translations through an edit and a save (translations PR 2)', async () => {
        jest.useFakeTimers();
        const translated = {
            ...SPEC,
            languages: {
                default: 'en_US',
                available: ['en_US', 'fr'],
                showSwitcher: true
            },
            translations: {
                fr: { 'el:el_1.label': 'Votre nom', 'el:q.opt:yes': 'Oui' }
            }
        };
        loadStudio.mockResolvedValue({
            name: 'Contact us',
            specJson: JSON.stringify(translated),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();

        // a Studio-built edit (Build mode palette)
        el.shadowRoot.querySelectorAll('.st-mode')[0].click();
        await Promise.resolve();
        el.shadowRoot.querySelector('c-final-field-palette').dispatchEvent(
            new CustomEvent('addfield', {
                detail: {
                    field: {
                        apiName: 'Email',
                        label: 'Email',
                        inputType: 'email',
                        required: false
                    }
                }
            })
        );
        jest.advanceTimersByTime(1000);
        expect(saveDraft).toHaveBeenCalledTimes(1);
        let saved = JSON.parse(saveDraft.mock.calls[0][0].specJson);
        expect(saved.languages).toEqual(translated.languages);
        expect(saved.translations).toEqual(translated.translations);

        // and a panel-built edit, which hands the whole spec back
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        el.shadowRoot.querySelectorAll('.st-mode')[1].click(); // Design
        await Promise.resolve();
        const panel = el.shadowRoot.querySelector('c-final-design-panel');
        const edited = JSON.parse(JSON.stringify(panel.spec));
        edited.submit.label = 'Send';
        panel.dispatchEvent(
            new CustomEvent('specchange', { detail: { spec: edited } })
        );
        jest.advanceTimersByTime(1000);
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        expect(saveDraft).toHaveBeenCalledTimes(2);
        saved = JSON.parse(saveDraft.mock.calls.at(-1)[0].specJson);
        expect(saved.submit.label).toBe('Send');
        expect(saved.languages).toEqual(translated.languages);
        expect(saved.translations).toEqual(translated.translations);
        jest.useRealTimers();
    });

    it('Build mode: a polymorphic lookup is minted flagged, with no single target', async () => {
        jest.useFakeTimers();
        loadStudio.mockResolvedValue({
            name: 'Contact us',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();

        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await Promise.resolve();
        el.shadowRoot.querySelector('c-final-field-palette').dispatchEvent(
            new CustomEvent('addfield', {
                detail: {
                    field: {
                        apiName: 'WhatId',
                        label: 'Related To',
                        inputType: 'reference',
                        polymorphic: true,
                        required: false
                    }
                }
            })
        );
        jest.advanceTimersByTime(1000);
        const saved = JSON.parse(saveDraft.mock.calls[0][0].specJson);
        const added = saved.pages[0].sections[0].elements.at(-1);
        expect(added.binding.field).toBe('WhatId');
        expect(added.config.inputType).toBe('reference');
        expect(added.config.polymorphic).toBe(true);
        expect(added.config.referenceTo).toBeUndefined();
        jest.useRealTimers();
    });

    it("Build mode: a picklist starts on Default to schema with Salesforce's choices kept apart", async () => {
        jest.useFakeTimers();
        loadStudio.mockResolvedValue({
            name: 'Contact us',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();

        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await Promise.resolve();
        const describeRows = [
            { value: 'Electrical', label: 'Electrical' },
            { value: 'Other', label: 'Other' }
        ];
        el.shadowRoot.querySelector('c-final-field-palette').dispatchEvent(
            new CustomEvent('addfield', {
                detail: {
                    field: {
                        apiName: 'Type',
                        label: 'Case Type',
                        inputType: 'picklist',
                        options: describeRows,
                        required: false
                    }
                }
            })
        );
        jest.advanceTimersByTime(1000);
        const saved = JSON.parse(saveDraft.mock.calls[0][0].specJson);
        const added = saved.pages[0].sections[0].elements.at(-1);
        expect(added.config.renderAs).toBe('Default');
        expect(added.config.schemaOptions).toEqual(describeRows);
        expect(added.config.options).toEqual(describeRows);
        jest.useRealTimers();
    });

    it('Build mode: freeform choice questions mint renderAs INSIDE config', async () => {
        // Caught in the org, not by a test: renderAs at the element root is
        // silently ignored - the renderer reads cfg.renderAs - so a
        // Multiple choice rendered as a dropdown. The tokens matter too:
        // Radio_Buttons, not Radio_Group.
        jest.useFakeTimers();
        const freeform = JSON.parse(JSON.stringify(SPEC));
        freeform.form = { id: 'a0F1', name: 'Freeform', type: 'freeform' };
        loadStudio.mockResolvedValue({
            name: 'Freeform',
            specJson: JSON.stringify(freeform),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();

        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await Promise.resolve();
        const palette = el.shadowRoot.querySelector('c-final-field-palette');
        for (const questionType of [
            'questionDropdown',
            'questionChoice',
            'questionMultiChoice',
            'questionEmail',
            'questionLookup'
        ]) {
            palette.dispatchEvent(
                new CustomEvent('addquestion', { detail: { questionType } })
            );
        }
        jest.advanceTimersByTime(1000);
        const saved = JSON.parse(
            saveDraft.mock.calls[saveDraft.mock.calls.length - 1][0].specJson
        );
        const added = saved.pages[0].sections[0].elements.slice(-5);
        expect(added.map((e) => e.config.renderAs)).toEqual([
            'Dropdown',
            'Radio_Buttons',
            'Checkbox_Group',
            undefined,
            'Filtered_Search'
        ]);
        // and nothing stray at the element root, where it would be ignored
        expect(added.every((e) => e.renderAs === undefined)).toBe(true);
        // choice questions arrive with real options; an empty one looks broken
        expect(added[2].config.options).toHaveLength(3);
        expect(added[3].config.inputType).toBe('email');
        // a record lookup: unbound, our search box, its object still to pick
        expect(added[4]).toMatchObject({
            type: 'field',
            binding: null,
            config: { inputType: 'reference', referenceTo: null },
            lookupConfig: { targetObject: null }
        });
        jest.useRealTimers();
    });

    it('an Address question mints a field with search on by default', async () => {
        jest.useFakeTimers();
        const survey = JSON.parse(JSON.stringify(SPEC));
        survey.form = { id: 'a0F1', name: 'Survey', type: 'survey' };
        loadStudio.mockResolvedValue({
            name: 'Survey',
            specJson: JSON.stringify(survey),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();

        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await Promise.resolve();
        el.shadowRoot.querySelector('c-final-field-palette').dispatchEvent(
            new CustomEvent('addquestion', {
                detail: { questionType: 'questionAddress' }
            })
        );
        jest.advanceTimersByTime(1000);
        const saved = JSON.parse(
            saveDraft.mock.calls[saveDraft.mock.calls.length - 1][0].specJson
        );
        const added = saved.pages[0].sections[0].elements.slice(-1)[0];
        expect(added).toMatchObject({
            type: 'field',
            label: 'Your address',
            binding: null,
            config: { inputType: 'address', addressSearch: true }
        });
        jest.useRealTimers();
    });

    it('a new matrix question carries the balanced 5-point agree scale', async () => {
        // DEFERRED #27: the renderer fallback is 4 points with no "Strongly
        // disagree"; new matrices write the likert's agree-5 on themselves
        jest.useFakeTimers();
        const survey = JSON.parse(JSON.stringify(SPEC));
        survey.form = { id: 'a0F1', name: 'Survey', type: 'survey' };
        loadStudio.mockResolvedValue({
            name: 'Survey',
            specJson: JSON.stringify(survey),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await Promise.resolve();
        el.shadowRoot.querySelector('c-final-field-palette').dispatchEvent(
            new CustomEvent('addquestion', {
                detail: { questionType: 'matrix' }
            })
        );
        jest.advanceTimersByTime(1000);
        const saved = JSON.parse(
            saveDraft.mock.calls[saveDraft.mock.calls.length - 1][0].specJson
        );
        const matrix = saved.pages[0].sections[0].elements.slice(-1)[0];
        expect(matrix.type).toBe('matrix');
        expect(matrix.config.points.map((p) => p.label)).toEqual([
            'Strongly disagree',
            'Disagree',
            'Neutral',
            'Agree',
            'Strongly agree'
        ]);
        expect(matrix.analytics).toMatchObject({ scaleMin: 1, scaleMax: 5 });
        jest.useRealTimers();
    });

    it('Autofill in Build mode: palette specchange records history and autosaves', async () => {
        jest.useFakeTimers();
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await Promise.resolve();

        const palette = el.shadowRoot.querySelector('c-final-field-palette');
        expect(palette).not.toBeNull();

        // Dispatch specchange
        const nextSpec = JSON.parse(JSON.stringify(SPEC));
        nextSpec.settings = {
            prefill: {
                rulesVersion: 1,
                autofillRules: [{ id: 'af_1', name: 'Rule 1', enabled: true }]
            }
        };
        palette.dispatchEvent(
            new CustomEvent('specchange', {
                bubbles: true,
                composed: true,
                detail: { spec: nextSpec }
            })
        );
        jest.advanceTimersByTime(1000);
        expect(saveDraft).toHaveBeenCalledTimes(1);
        const saved = JSON.parse(saveDraft.mock.calls[0][0].specJson);
        expect(saved.settings.prefill.autofillRules[0].id).toBe('af_1');
        jest.useRealTimers();
    });

    it('DnD intents: dropfield at position, moveelement across sections, movepage keeps the active page', async () => {
        jest.useFakeTimers();
        const structured = JSON.parse(JSON.stringify(SPEC));
        structured.pages = [
            {
                id: 'pg_1',
                name: 'One',
                sections: [
                    {
                        id: 'sec_1',
                        title: 'A',
                        elements: [
                            { id: 'el_1', type: 'field', label: 'First' },
                            { id: 'el_2', type: 'field', label: 'Second' }
                        ]
                    },
                    { id: 'sec_2', title: 'B', elements: [] }
                ]
            },
            { id: 'pg_2', name: 'Two', sections: [] }
        ];
        loadStudio.mockResolvedValue({
            name: 'Contact us',
            specJson: JSON.stringify(structured),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await Promise.resolve();
        const canvas = el.shadowRoot.querySelector('c-final-builder-canvas');

        // palette field dropped BEFORE el_2
        canvas.dispatchEvent(
            new CustomEvent('dropfield', {
                detail: {
                    field: {
                        apiName: 'Email',
                        label: 'Email',
                        inputType: 'email'
                    },
                    sectionId: 'sec_1',
                    beforeId: 'el_2'
                }
            })
        );
        // el_1 moved to the empty section
        canvas.dispatchEvent(
            new CustomEvent('moveelement', {
                detail: { id: 'el_1', sectionId: 'sec_2', beforeId: null }
            })
        );
        // pg_2 reordered before pg_1 — the active page (pg_1) stays shown
        canvas.dispatchEvent(
            new CustomEvent('movepage', {
                detail: { id: 'pg_2', beforeId: 'pg_1' }
            })
        );
        jest.advanceTimersByTime(1000);
        expect(saveDraft).toHaveBeenCalledTimes(1);
        const saved = JSON.parse(saveDraft.mock.calls[0][0].specJson);
        expect(saved.pages.map((p) => p.id)).toEqual(['pg_2', 'pg_1']);
        const pg1 = saved.pages[1];
        expect(pg1.sections[0].elements.map((e) => e.label)).toEqual([
            'Email',
            'Second'
        ]);
        expect(pg1.sections[1].elements.map((e) => e.id)).toEqual(['el_1']);
        // blueprint still shows pg_1 (index followed the page across the move)
        await Promise.resolve();
        await Promise.resolve();
        const chips = el.shadowRoot
            .querySelector('c-final-builder-canvas')
            .shadowRoot.querySelectorAll('.bc-chip');
        expect(chips[1].classList.contains('on')).toBe(true);
        jest.useRealTimers();
    });

    it('content blocks: standalone wrapper in a gap, element into a section, click-add appends (§3/§6)', async () => {
        jest.useFakeTimers();
        const structured = JSON.parse(JSON.stringify(SPEC));
        structured.pages = [
            {
                id: 'pg_1',
                name: 'One',
                sections: [
                    {
                        id: 'sec_1',
                        title: 'A',
                        elements: [
                            { id: 'el_1', type: 'field', label: 'First' }
                        ]
                    }
                ]
            }
        ];
        loadStudio.mockResolvedValue({
            name: 'Contact us',
            specJson: JSON.stringify(structured),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await Promise.resolve();
        const canvas = el.shadowRoot.querySelector('c-final-builder-canvas');
        const palette = el.shadowRoot.querySelector('c-final-field-palette');

        // standalone divider dropped in the gap BEFORE sec_1
        canvas.dispatchEvent(
            new CustomEvent('dropblock', {
                detail: {
                    blockType: 'divider',
                    beforeSectionId: 'sec_1',
                    pageId: 'pg_1'
                }
            })
        );
        // display text dropped INTO sec_1 before el_1
        canvas.dispatchEvent(
            new CustomEvent('dropblock', {
                detail: {
                    blockType: 'richText',
                    sectionId: 'sec_1',
                    beforeId: 'el_1'
                }
            })
        );
        // click-add a spacer → standalone at the page's end
        palette.dispatchEvent(
            new CustomEvent('addblock', { detail: { blockType: 'spacer' } })
        );
        jest.advanceTimersByTime(1000);
        expect(saveDraft).toHaveBeenCalledTimes(1);
        const saved = JSON.parse(saveDraft.mock.calls[0][0].specJson);
        const pg = saved.pages[0];
        expect(pg.sections.map((s) => Boolean(s.block))).toEqual([
            true,
            false,
            true
        ]);
        // §6 shape: wrapper carries ONE content element, chromeless
        expect(pg.sections[0].style).toBe('plain');
        expect(pg.sections[0].elements).toHaveLength(1);
        expect(pg.sections[0].elements[0].type).toBe('divider');
        expect(pg.sections[0].elements[0].binding).toBeNull();
        // in-section drop landed before el_1
        expect(pg.sections[1].elements.map((e) => e.type)).toEqual([
            'richText',
            'field'
        ]);
        expect(pg.sections[2].elements[0].type).toBe('spacer');
        jest.useRealTimers();
    });

    it('preview click selects the element and opens properties (authoring sync)', async () => {
        loadStudio.mockResolvedValue({
            name: 'Contact us',
            specJson: JSON.stringify({
                ...SPEC,
                pages: [
                    {
                        id: 'pg_1',
                        name: 'One',
                        sections: [
                            {
                                id: 'sec_1',
                                title: 'A',
                                elements: [
                                    {
                                        id: 'el_9',
                                        type: 'field',
                                        label: 'Nickname'
                                    }
                                ]
                            }
                        ]
                    }
                ]
            }),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await Promise.resolve();

        const stage = el.shadowRoot.querySelector(
            '.st-buildpreview c-final-preview-stage'
        );
        const preview = stage.shadowRoot.querySelector('c-final-form-viewer');
        expect(preview.authoring).toBe(true);
        preview.dispatchEvent(
            new CustomEvent('elementselect', {
                detail: { elementId: 'el_9' }
            })
        );
        await Promise.resolve();
        const panel = el.shadowRoot.querySelector('c-final-property-panel');
        expect(panel).not.toBeNull();
        expect(panel.kind).toBe('element');
        expect(panel.node.label).toBe('Nickname');
    });

    it('property intents: required sugar syncs the validation entry; rebind rewires config (§5)', async () => {
        jest.useFakeTimers();
        const structured = JSON.parse(JSON.stringify(SPEC));
        structured.pages = [
            {
                id: 'pg_1',
                name: 'One',
                sections: [
                    {
                        id: 'sec_1',
                        title: 'A',
                        elements: [
                            {
                                id: 'el_1',
                                type: 'field',
                                label: 'First',
                                required: false,
                                validation: [],
                                config: { inputType: 'text' }
                            }
                        ]
                    }
                ]
            }
        ];
        loadStudio.mockResolvedValue({
            name: 'Contact us',
            objectApi: 'Contact',
            specJson: JSON.stringify(structured),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(4);
        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await Promise.resolve();
        const canvas = el.shadowRoot.querySelector('c-final-builder-canvas');
        canvas.dispatchEvent(
            new CustomEvent('select', {
                detail: { kind: 'element', id: 'el_1' }
            })
        );
        await Promise.resolve();
        const panel = el.shadowRoot.querySelector('c-final-property-panel');

        panel.dispatchEvent(
            new CustomEvent('propchange', {
                detail: { patch: { required: true } }
            })
        );
        jest.advanceTimersByTime(1000);
        const saved = JSON.parse(saveDraft.mock.calls[0][0].specJson);
        const elx = saved.pages[0].sections[0].elements[0];
        expect(elx.required).toBe(true);
        expect(elx.validation).toEqual([
            {
                id: expect.stringMatching(/^vr_[0-9a-z]{8}$/),
                type: 'required',
                message: 'First is required.'
            }
        ]);
        jest.useRealTimers();
    });

    it('DEFERRED 56: starting value and link tracking land on the spec in one edit each', async () => {
        jest.useFakeTimers();
        const structured = JSON.parse(JSON.stringify(SPEC));
        structured.pages = [
            {
                id: 'pg_1',
                name: 'One',
                sections: [
                    {
                        id: 'sec_1',
                        title: 'A',
                        columns: 1,
                        elements: [
                            {
                                id: 'el_1',
                                type: 'field',
                                label: 'First',
                                binding: {
                                    object: 'Contact',
                                    field: 'FirstName'
                                },
                                config: {
                                    inputType: 'text',
                                    defaultValue: 'Legacy'
                                }
                            },
                            {
                                id: 'el_2',
                                type: 'field',
                                label: 'Second',
                                config: { inputType: 'text' },
                                linkPrefill: { enabled: true, tag: 'q-Team' }
                            }
                        ]
                    },
                    {
                        // a repeating group saves to ITS object: its fields
                        // never count against the form's tracking fields
                        id: 'sec_rep',
                        title: 'Cases',
                        columns: 1,
                        repeat: {
                            childObject: 'Case',
                            relationshipField: 'ContactId'
                        },
                        elements: [
                            {
                                id: 'el_rep',
                                type: 'field',
                                label: 'Case subject',
                                binding: { object: 'Case', field: 'Subject' },
                                config: { inputType: 'text' }
                            }
                        ]
                    }
                ]
            }
        ];
        loadStudio.mockResolvedValue({
            name: 'Contact us',
            objectApi: 'Contact',
            specJson: JSON.stringify(structured),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(4);
        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await Promise.resolve();
        el.shadowRoot.querySelector('c-final-builder-canvas').dispatchEvent(
            new CustomEvent('select', {
                detail: { kind: 'element', id: 'el_1' }
            })
        );
        await Promise.resolve();
        const panel = el.shadowRoot.querySelector('c-final-property-panel');
        // the OTHER questions' tags reach the inspector, lower-cased
        expect(panel.linkTags).toEqual(['q-team']);

        // clearing the default also removes the legacy config default
        panel.dispatchEvent(
            new CustomEvent('startingvaluechange', {
                detail: { defaultValue: undefined }
            })
        );
        jest.advanceTimersByTime(1000);
        await micro(4);
        let elx = JSON.parse(saveDraft.mock.calls.at(-1)[0].specJson).pages[0]
            .sections[0].elements[0];
        expect('defaultValue' in elx).toBe(false);
        expect('defaultValue' in elx.config).toBe(false);

        // false is a real default; the link switch writes enabled + tag
        panel.dispatchEvent(
            new CustomEvent('startingvaluechange', {
                detail: { defaultValue: false }
            })
        );
        panel.dispatchEvent(
            new CustomEvent('startingvaluechange', {
                detail: { linkPrefill: { enabled: true, tag: 'q-k7q2' } }
            })
        );
        jest.advanceTimersByTime(1000);
        await micro(4);
        elx = JSON.parse(saveDraft.mock.calls.at(-1)[0].specJson).pages[0]
            .sections[0].elements[0];
        expect(elx.defaultValue).toBe(false);
        expect(elx.linkPrefill).toEqual({ enabled: true, tag: 'q-k7q2' });

        // Where people came from: a row writes; clearing the last row
        // removes the whole block
        const drawer = () =>
            el.shadowRoot.querySelector('c-final-studio-settings-panel');
        el.shadowRoot.querySelector('[data-id="settings-trigger"]').click();
        await Promise.resolve();
        el.shadowRoot.querySelector('[data-section="access"]').click();
        await Promise.resolve();
        expect(drawer()).not.toBeNull();
        {
            expect(drawer().boundFields).toEqual(['firstname']);
            drawer().dispatchEvent(
                new CustomEvent('linktrackingchange', {
                    detail: { key: 'source', field: 'Department' }
                })
            );
            jest.advanceTimersByTime(1000);
            await micro(4);
            let saved = JSON.parse(saveDraft.mock.calls.at(-1)[0].specJson);
            expect(saved.settings.linkTracking).toEqual({
                source: 'Department'
            });
            drawer().dispatchEvent(
                new CustomEvent('linktrackingchange', {
                    detail: { key: 'source', field: null }
                })
            );
            jest.advanceTimersByTime(1000);
            await micro(4);
            saved = JSON.parse(saveDraft.mock.calls.at(-1)[0].specJson);
            expect('linkTracking' in saved.settings).toBe(false);
        }
        jest.useRealTimers();
    });

    it('FormStudio port intents: Empty space routes INSIDE (never a wrapper); block style patches the wrapper; consent mints required', async () => {
        jest.useFakeTimers();
        const structured = JSON.parse(JSON.stringify(SPEC));
        structured.pages = [
            {
                id: 'pg_1',
                name: 'One',
                sections: [
                    {
                        id: 'sec_1',
                        title: 'A',
                        columns: 2,
                        elements: [
                            { id: 'el_1', type: 'field', label: 'First' }
                        ]
                    }
                ]
            }
        ];
        loadStudio.mockResolvedValue({
            name: 'Port',
            objectApi: 'Contact',
            specJson: JSON.stringify(structured),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(4);
        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await Promise.resolve();
        const palette = el.shadowRoot.querySelector('c-final-field-palette');
        const canvas = el.shadowRoot.querySelector('c-final-builder-canvas');

        // Empty space click-add: joins the page's LAST SECTION
        palette.dispatchEvent(
            new CustomEvent('addblock', {
                detail: { blockType: 'emptySpace' }
            })
        );
        // consent standalone block: wrapper section + required entry
        palette.dispatchEvent(
            new CustomEvent('addblock', { detail: { blockType: 'consent' } })
        );
        jest.advanceTimersByTime(1000);
        const draft1 = JSON.parse(saveDraft.mock.calls.at(-1)[0].specJson);
        const wrapId = draft1.pages[0].sections.find((s) => s.block).id;

        // a canvas click on the block section resolves to its element —
        // the panel exposes the WRAPPER style (consent is NOT plain-only)
        canvas.dispatchEvent(
            new CustomEvent('select', {
                detail: { kind: 'section', id: wrapId }
            })
        );
        await Promise.resolve();
        const panel = el.shadowRoot.querySelector('c-final-property-panel');
        expect(panel.kind).toBe('element');
        expect(panel.blockStyle).toBe('plain');
        expect(panel.sectionColumns).toBe(1);
        panel.dispatchEvent(
            new CustomEvent('blockstylechange', {
                detail: { style: 'card' }
            })
        );

        // width patch flows through propchange like any other prop
        canvas.dispatchEvent(
            new CustomEvent('select', {
                detail: { kind: 'element', id: 'el_1' }
            })
        );
        await Promise.resolve();
        el.shadowRoot.querySelector('c-final-property-panel').dispatchEvent(
            new CustomEvent('propchange', {
                detail: { patch: { width: 2 } }
            })
        );

        jest.advanceTimersByTime(1000);
        const saved = JSON.parse(saveDraft.mock.calls.at(-1)[0].specJson);
        const pg = saved.pages[0];
        expect(pg.sections.map((s) => Boolean(s.block))).toEqual([false, true]);
        const sec1 = pg.sections[0];
        // Empty space landed INSIDE sec_1, never as a wrapper
        expect(sec1.elements.map((e) => e.type)).toEqual([
            'field',
            'emptySpace'
        ]);
        expect(sec1.elements[0].width).toBe(2);
        const consentWrap = pg.sections[1];
        expect(consentWrap.style).toBe('card');
        expect(consentWrap.elements[0].type).toBe('consent');
        expect(consentWrap.elements[0].required).toBe(true);
        expect(consentWrap.elements[0].validation[0].type).toBe('required');
        jest.useRealTimers();
    });

    describe('the heading a layout tucks away is explained to the author (DEFERRED 37)', () => {
        afterEach(async () => {
            jest.useRealTimers();
            await flush();
            await flush();
        });

        // page "Details" + ONE section "Contact details"; page two has two sections
        const build = (layout, extra = {}) => {
            const structured = JSON.parse(JSON.stringify(SPEC));
            structured.layout = layout;
            Object.assign(structured, extra);
            structured.pages = [
                {
                    id: 'pg_1',
                    name: 'Details',
                    sections: [
                        {
                            id: 'sec_1',
                            title: 'Contact details',
                            elements: []
                        }
                    ]
                },
                {
                    id: 'pg_2',
                    name: 'Preferences',
                    sections: [
                        { id: 'sec_2', title: 'Mail', elements: [] },
                        { id: 'sec_3', title: 'Phone', elements: [] }
                    ]
                }
            ];
            return structured;
        };

        async function panelFor(structured, sectionId) {
            jest.useFakeTimers();
            loadStudio.mockResolvedValue({
                name: 'Headings',
                objectApi: 'Contact',
                specJson: JSON.stringify(structured),
                draftVersionId: 'a0V1',
                versionNumber: 2,
                activeVersionNumber: 1
            });
            saveDraft.mockResolvedValue(savedDraft('a0V1'));
            const el = mount();
            CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
            await micro(4);
            el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
            await Promise.resolve();
            el.shadowRoot.querySelector('c-final-builder-canvas').dispatchEvent(
                new CustomEvent('select', {
                    detail: { kind: 'section', id: sectionId }
                })
            );
            await Promise.resolve();
            return el.shadowRoot.querySelector('c-final-property-panel');
        }

        it.each([
            ['rail', {}, { by: 'side rail', always: false }],
            [
                'rail',
                { narrowBehavior: 'drawer' },
                { by: 'side rail', always: true }
            ],
            ['stepper', {}, { by: 'step bar', always: false }],
            ['tabs', {}, { by: 'tab', always: true }],
            ['accordion', {}, { by: 'panel title', always: true }],
            [
                'scroll',
                { showDividers: true },
                { by: 'page divider', always: true }
            ]
        ])(
            '%s %j: the panel is told the page name, what shows it, and whether it is there at every width',
            async (type, options, expected) => {
                const panel = await panelFor(build({ type, options }), 'sec_1');
                expect(panel.headerRepeat).toEqual({
                    pageName: 'Details',
                    ...expected
                });
            }
        );

        it.each([
            [
                'a page with two sections',
                { type: 'tabs', options: {} },
                'sec_2'
            ],
            [
                'a layout that names no page',
                { type: 'oneAtATime', options: {} },
                'sec_1'
            ],
            [
                'scroll without dividers',
                { type: 'scroll', options: {} },
                'sec_1'
            ],
            [
                'a wizard strip set to dots',
                { type: 'stepper', options: { mode: 'dots' } },
                'sec_1'
            ]
        ])('%s: nothing to explain', async (_label, layout, sectionId) => {
            const panel = await panelFor(build(layout), sectionId);
            expect(panel.headerRepeat).toBeNull();
        });

        it('one question per screen is left alone (its section title is the context line)', async () => {
            const panel = await panelFor(
                build(
                    { type: 'stepper', options: {} },
                    {
                        form: { name: 'S', type: 'survey' },
                        settings: { onePerScreen: true }
                    }
                ),
                'sec_1'
            );
            expect(panel.headerRepeat).toBeNull();
        });

        it('a header the author switched on by hand is not "tucked away"', async () => {
            const structured = build({ type: 'tabs', options: {} });
            structured.pages[0].sections[0].showHeader = true;
            const panel = await panelFor(structured, 'sec_1');
            expect(panel.headerRepeat).toBeNull();
        });

        it('the explanation goes away the moment a description brings the heading back', async () => {
            const panel = await panelFor(
                build({ type: 'tabs', options: {} }),
                'sec_1'
            );
            expect(panel.headerRepeat).not.toBeNull();
            panel.dispatchEvent(
                new CustomEvent('propchange', {
                    detail: { patch: { description: 'How we reach you' } }
                })
            );
            await Promise.resolve();
            const again = document.body
                .querySelector('c-final-form-studio')
                .shadowRoot.querySelector('c-final-property-panel');
            expect(again.headerRepeat).toBeNull();
        });
    });

    it('indexes page, section and question once per category and returns to the same group after Checks', async () => {
        const visibility = {
            action: 'show',
            logic: 'all',
            rules: [{ source: 'start', operator: 'isNotBlank' }]
        };
        const child = {
            id: 'q',
            type: 'field',
            label: 'Callback',
            config: { inputType: 'text' },
            visibility,
            validation: [
                { type: 'required' },
                { type: 'pattern', pattern: 'a' },
                { type: 'pattern', pattern: 'b' }
            ]
        };
        const spec = {
            ...SPEC,
            pages: [
                {
                    id: 'p1',
                    sections: [
                        {
                            id: 's1',
                            elements: [
                                {
                                    id: 'start',
                                    type: 'field',
                                    label: 'Reply by'
                                }
                            ]
                        }
                    ]
                },
                {
                    id: 'p2',
                    name: 'Two',
                    visibility,
                    sections: [
                        {
                            id: 's2',
                            title: 'Contact',
                            visibility,
                            elements: [child]
                        }
                    ]
                }
            ]
        };
        loadStudio.mockResolvedValue({
            name: 'Rules',
            objectApi: 'Contact',
            specJson: JSON.stringify(spec),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(4);
        const root = el.shadowRoot;
        root.querySelectorAll('.st-mode')[0].click();
        await micro(3);
        const palette = () => root.querySelector('c-final-field-palette');
        const list = palette().logicIndex;
        expect(list.map((x) => [x.id, x.category])).toEqual([
            ['p2', 'visibility'],
            ['s2', 'visibility'],
            ['q', 'visibility'],
            ['q', 'checks']
        ]);
        expect(list[3]).toMatchObject({
            pageLabel: 'Page 2',
            summary: '2 checks'
        });
        palette().dispatchEvent(
            new CustomEvent('logicjump', {
                detail: { ...list[3], groups: { checks: true } }
            })
        );
        await micro(3);
        expect(
            root.querySelector('c-final-builder-canvas').currentPageIndex
        ).toBe(1);
        expect(root.querySelector('c-final-property-panel').node.id).toBe('q');
        root.querySelector('[data-id="back-to-fields"]').click();
        await micro(4);
        expect(
            palette()
                .shadowRoot.querySelector('[data-group=checks]')
                .getAttribute('aria-expanded')
        ).toBe('true');
        expect(palette().shadowRoot.activeElement.dataset.id).toBe('q');
    });
    it('rules slice: Logic index aggregates rules + checks; jump selects and opens props; checks merge keeps required', async () => {
        jest.useFakeTimers();
        const structured = JSON.parse(JSON.stringify(SPEC));
        structured.pages = [
            {
                id: 'pg_1',
                name: 'One',
                sections: [
                    {
                        id: 'sec_1',
                        title: 'A',
                        elements: [
                            {
                                id: 'el_1',
                                type: 'field',
                                label: 'Email',
                                required: true,
                                validation: [
                                    { type: 'required', message: 'Need it.' }
                                ],
                                config: { inputType: 'email' }
                            }
                        ]
                    }
                ]
            },
            {
                id: 'pg_2',
                name: 'Two',
                visibility: {
                    action: 'show',
                    logic: 'all',
                    rules: [
                        { source: 'el_1', operator: 'isNotBlank', value: null }
                    ]
                },
                sections: []
            }
        ];
        loadStudio.mockResolvedValue({
            name: 'Rules',
            objectApi: 'Contact',
            specJson: JSON.stringify(structured),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(4);
        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await Promise.resolve();

        // the palette's Logic tab receives the aggregate index
        const palette = el.shadowRoot.querySelector('c-final-field-palette');
        expect(palette.logicIndex).toHaveLength(1);
        expect(palette.logicIndex[0]).toMatchObject({
            kind: 'page',
            id: 'pg_2',
            label: 'Two',
            summary: 'Shown by 1 rule'
        });

        // jump → page selected on ITS page index, props open
        palette.dispatchEvent(
            new CustomEvent('logicjump', {
                detail: { kind: 'page', id: 'pg_2' }
            })
        );
        await Promise.resolve();
        const panel = el.shadowRoot.querySelector('c-final-property-panel');
        expect(panel.kind).toBe('page');
        expect(panel.node.id).toBe('pg_2');
        // rule plumbing reaches the panel
        expect(panel.ruleSources).toEqual([{ id: 'el_1', label: 'Email' }]);
        expect(panel.ruleIndex.get('el_1').type).toBe('field');

        // checks editor emission merges UNDER the required entry — select
        // the field first (checks belong to elements)
        const canvas = el.shadowRoot.querySelector('c-final-builder-canvas');
        canvas.dispatchEvent(
            new CustomEvent('pagechange', { detail: { index: 0 } })
        );
        canvas.dispatchEvent(
            new CustomEvent('select', {
                detail: { kind: 'element', id: 'el_1' }
            })
        );
        await Promise.resolve();
        // a question's rule never offers the question itself
        expect(
            el.shadowRoot.querySelector('c-final-property-panel').ruleSources
        ).toEqual([]);
        el.shadowRoot.querySelector('c-final-property-panel').dispatchEvent(
            new CustomEvent('validationchange', {
                detail: {
                    entries: [{ type: 'range', min: 1, max: 9, message: '1-9' }]
                }
            })
        );
        jest.advanceTimersByTime(1000);
        const saved = JSON.parse(saveDraft.mock.calls.at(-1)[0].specJson);
        expect(saved.pages[0].sections[0].elements[0].validation).toEqual([
            {
                id: expect.stringMatching(/^vr_[0-9a-z]{8}$/),
                type: 'required',
                message: 'Need it.'
            },
            {
                id: expect.stringMatching(/^vr_[0-9a-z]{8}$/),
                type: 'range',
                min: 1,
                max: 9,
                message: '1-9'
            }
        ]);
        jest.useRealTimers();
    });

    it('repeater flow (§4): drop opens the picker, pick mints the section AT the position, child fields bind to the child', async () => {
        jest.useFakeTimers();
        const structured = JSON.parse(JSON.stringify(SPEC));
        structured.form.targetObject = 'Account';
        structured.pages = [
            {
                id: 'pg_1',
                name: 'One',
                sections: [
                    { id: 'sec_1', title: 'A', elements: [] },
                    { id: 'sec_2', title: 'B', elements: [] }
                ]
            }
        ];
        loadStudio.mockResolvedValue({
            name: 'Accounts',
            objectApi: 'Account',
            specJson: JSON.stringify(structured),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(4);
        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await Promise.resolve();
        const canvas = el.shadowRoot.querySelector('c-final-builder-canvas');

        // nothing mints before a child object is picked
        canvas.dispatchEvent(
            new CustomEvent('droprepeater', {
                detail: { beforeSectionId: 'sec_2', pageId: 'pg_1' }
            })
        );
        await Promise.resolve();
        const picker = el.shadowRoot.querySelector(
            'c-final-relationship-picker'
        );
        expect(picker).not.toBeNull();
        expect(saveDraft).not.toHaveBeenCalled();

        picker.dispatchEvent(
            new CustomEvent('pick', {
                detail: {
                    relationship: {
                        relationshipName: 'Contacts',
                        childObject: 'Contact',
                        childObjectLabel: 'Contact',
                        linkingField: 'AccountId'
                    }
                }
            })
        );
        await Promise.resolve();
        // picker gone, inspector open on the new group
        expect(
            el.shadowRoot.querySelector('c-final-relationship-picker')
        ).toBeNull();
        const panel = el.shadowRoot.querySelector('c-final-property-panel');
        expect(panel.kind).toBe('section');
        expect(panel.node.repeat.childObject).toBe('Contact');

        // §4.4: the inspector's child list adds CHILD-bound elements
        panel.dispatchEvent(
            new CustomEvent('addchildfield', {
                detail: {
                    field: {
                        apiName: 'LastName',
                        label: 'Last Name',
                        inputType: 'text',
                        required: true
                    }
                }
            })
        );
        panel.dispatchEvent(
            new CustomEvent('repeatchange', {
                detail: { patch: { style: 'table' } }
            })
        );
        jest.advanceTimersByTime(1000);
        const saved = JSON.parse(saveDraft.mock.calls.at(-1)[0].specJson);
        const pg = saved.pages[0];
        // minted AT the drop position: between sec_1 and sec_2
        expect(pg.sections.map((s) => s.title)).toEqual(['A', 'Contact', 'B']);
        const rep = pg.sections[1];
        expect(rep.repeat.relationshipField).toBe('AccountId');
        expect(rep.repeat.style).toBe('table');
        expect(rep.repeat.entryLabel).toBe('Contact {index}');
        expect(rep.elements[0].binding).toEqual({
            object: 'Contact',
            field: 'LastName'
        });
        expect(rep.elements[0].validation[0].type).toBe('required');
        jest.useRealTimers();
    });

    it('strips the resolved publish artifact so theme picks repaint the preview', async () => {
        jest.useFakeTimers();
        const published = JSON.parse(JSON.stringify(SPEC));
        published.resolved = {
            tokens: { '--c-page-bg': '#111' },
            engineVersion: 1,
            resolvedAt: '2026-07-08T00:00:00.000Z'
        };
        loadStudio.mockResolvedValue({
            name: 'Contact us',
            specJson: JSON.stringify(published),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();

        // the live preview must get a spec WITHOUT the frozen snapshot,
        // otherwise the viewer never runs the theme engine again
        const viewer = previewViewer(el);
        expect(viewer.spec.resolved).toBeUndefined();
        expect(viewer.spec.theme.name).toBe('editorialIvory');

        // and the draft autosaved after an edit stays clean of it too
        const panel = el.shadowRoot.querySelector('c-final-design-panel');
        const edited = JSON.parse(JSON.stringify(viewer.spec));
        edited.theme.name = 'neonNights';
        panel.dispatchEvent(
            new CustomEvent('specchange', { detail: { spec: edited } })
        );
        jest.advanceTimersByTime(1000);
        expect(saveDraft).toHaveBeenCalledTimes(1);
        const saved = JSON.parse(saveDraft.mock.calls[0][0].specJson);
        expect(saved.resolved).toBeUndefined();
        expect(saved.theme.name).toBe('neonNights');
        jest.useRealTimers();
    });

    it('versions dropdown replaces the chip, newest first, draft selected', async () => {
        loadStudio.mockResolvedValue({
            name: 'Contact us',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V2',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        listVersions.mockResolvedValue(VERSIONS);
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await flush();
        await flush();
        expect(el.shadowRoot.querySelector('.st-chip')).toBeNull();
        const options = Array.from(
            el.shadowRoot.querySelectorAll('.st-verselect option')
        );
        expect(options.map((o) => o.textContent)).toEqual([
            'v2 · Draft',
            'v1 · Published'
        ]);
        expect(el.shadowRoot.querySelector('.st-verselect').value).toBe('a0V2');
    });

    it('viewing a published version is read-only: notice, publish disabled, autosave NEVER fires', async () => {
        jest.useFakeTimers();
        loadStudio.mockResolvedValue({
            name: 'Contact us',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V2',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        listVersions.mockResolvedValue(VERSIONS);
        saveDraft.mockResolvedValue(savedDraft('a0V2'));
        const published = JSON.parse(JSON.stringify(SPEC));
        published.resolved = {
            tokens: { '--c-page-bg': '#111' },
            engineVersion: 1
        };
        getSpec.mockResolvedValue(JSON.stringify(published));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(8);

        // a pending edit is flushed ONCE on the way out — never lost
        const panel = el.shadowRoot.querySelector('c-final-design-panel');
        const edited = JSON.parse(JSON.stringify(SPEC));
        edited.submit.label = 'Send';
        panel.dispatchEvent(
            new CustomEvent('specchange', { detail: { spec: edited } })
        );
        const select = el.shadowRoot.querySelector('.st-verselect');
        select.value = 'a0V1';
        select.dispatchEvent(new CustomEvent('change'));
        await micro(8);
        expect(saveDraft).toHaveBeenCalledTimes(1);

        // panel replaced by the notice; publish belongs to the draft only
        expect(el.shadowRoot.querySelector('c-final-design-panel')).toBeNull();
        expect(
            el.shadowRoot.querySelector('.st-notice-title').textContent
        ).toBe('Viewing v1 (published) — read-only.');
        expect(el.shadowRoot.querySelector('.st-saved')).toBeNull();
        expect(
            el.shadowRoot.querySelector('[data-id="actions-trigger"]')
        ).toBeNull();
        expect(
            el.shadowRoot.querySelector('.st-bar .st-primary').disabled
        ).toBe(true);
        // read-only viewing keeps `resolved` — the frozen tokens ARE what
        // was published
        const viewer = previewViewer(el);
        expect(viewer.spec.resolved).toBeDefined();

        jest.advanceTimersByTime(5000);
        expect(saveDraft).toHaveBeenCalledTimes(1); // no autosave while viewing
        jest.useRealTimers();
    });

    it('read-only covers Build mode too; Back to draft restores editing', async () => {
        loadStudio.mockResolvedValue({
            name: 'Contact us',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V2',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        listVersions.mockResolvedValue(VERSIONS);
        const published = JSON.parse(JSON.stringify(SPEC));
        published.resolved = { tokens: { '--c-page-bg': '#111' } };
        getSpec.mockResolvedValue(JSON.stringify(published));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await flush();
        await flush();

        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await flush();
        const select = el.shadowRoot.querySelector('.st-verselect');
        select.value = 'a0V1';
        select.dispatchEvent(new CustomEvent('change'));
        await flush();
        expect(el.shadowRoot.querySelector('c-final-field-palette')).toBeNull();
        expect(
            el.shadowRoot.querySelector('c-final-builder-canvas')
        ).toBeNull();
        expect(el.shadowRoot.querySelector('.st-notice')).not.toBeNull();

        el.shadowRoot.querySelector('[data-id="back-to-editable"]').click();
        await flush();
        expect(el.shadowRoot.querySelector('.st-notice')).toBeNull();
        expect(
            el.shadowRoot.querySelector('c-final-field-palette')
        ).not.toBeNull();
        expect(
            el.shadowRoot.querySelector('c-final-builder-canvas')
        ).not.toBeNull();
        expect(
            el.shadowRoot.querySelector('.st-bar .st-primary').disabled
        ).toBe(false);
        // the select's LIVE value snaps back to the draft (selectedness is
        // a dirty flag — the attribute alone won't move it)
        expect(el.shadowRoot.querySelector('.st-verselect').value).toBe('a0V2');
        // and the draft spec is intact, publish-artifact free
        const viewer = previewViewer(el);
        expect(viewer.spec.resolved).toBeUndefined();
    });

    describe('workspace layout (preview expansion and tools panel)', () => {
        const FIELD_SPEC = {
            ...SPEC,
            pages: [
                {
                    id: 'p',
                    sections: [
                        {
                            id: 's',
                            elements: [
                                {
                                    id: 'q',
                                    type: 'field',
                                    config: { inputType: 'text' }
                                }
                            ]
                        }
                    ]
                }
            ]
        };

        async function open(mode) {
            loadStudio.mockResolvedValue({
                name: 'Expand',
                specJson: JSON.stringify(FIELD_SPEC),
                draftVersionId: 'a0V2',
                versionNumber: 2,
                activeVersionNumber: 1
            });
            listVersions.mockResolvedValue(VERSIONS);
            getSpec.mockResolvedValue(JSON.stringify(FIELD_SPEC));
            saveDraft.mockResolvedValue(savedDraft('a0V2'));
            const el = mount();
            CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
            await flush();
            await flush();
            if (mode === 'build') {
                el.shadowRoot.querySelectorAll('.st-mode')[0].click();
                await flush();
            }
            return el;
        }
        const stage = (el) =>
            el.shadowRoot.querySelector('c-final-preview-stage');
        const isExpanded = (el) =>
            el.shadowRoot
                .querySelector('.st-body')
                .classList.contains('st-body--expanded');
        async function setExpanded(el, expanded) {
            stage(el).dispatchEvent(
                new CustomEvent('previewexpand', { detail: { expanded } })
            );
            await flush();
        }

        it.each(['build', 'design'])(
            '%s: expanding changes layout state only',
            async (mode) => {
                const el = await open(mode);
                const before = stage(el);
                const viewer = previewViewer(el);
                expect(before.expandable).toBe(true);
                expect(before.expanded).toBe(false);

                await setExpanded(el, true);
                expect(isExpanded(el)).toBe(true);
                expect(before.expanded).toBe(true);
                expect(stage(el)).toBe(before);
                expect(previewViewer(el)).toBe(viewer);

                await setExpanded(el, false);
                expect(isExpanded(el)).toBe(false);
                expect(before.expanded).toBe(false);
                expect(stage(el)).toBe(before);
                expect(previewViewer(el)).toBe(viewer);

                // never an edit: no save, no undo entry
                expect(saveDraft).not.toHaveBeenCalled();
                expect(el.shadowRoot.querySelector('.st-undo').disabled).toBe(
                    true
                );
            }
        );

        it('keeps preview answers, device and zoom across expand and collapse', async () => {
            const el = await open('build');
            stageButton(stage(el), 'devices', 'tablet').click();
            stageButton(stage(el), 'zooms', 'actual').click();
            previewViewer(el)
                .shadowRoot.querySelector('x-test')
                .dispatchEvent(
                    new CustomEvent('valuechange', {
                        detail: { elementId: 'q', value: 'Draft answer' }
                    })
                );

            await setExpanded(el, true);
            await setExpanded(el, false);

            const session = stage(el).getSession();
            expect(session.device).toBe('tablet');
            expect(session.zoom).toBe('actual');
            expect(session.viewer.answers.q).toBe('Draft answer');
        });

        it('leaves expanded mode on a Build/Design switch and when another form loads', async () => {
            const el = await open('build');
            await setExpanded(el, true);
            el.shadowRoot.querySelectorAll('.st-mode')[1].click(); // Design
            await flush();
            expect(isExpanded(el)).toBe(false);
            expect(stage(el).expanded).toBe(false);

            await setExpanded(el, true);
            el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
            await flush();
            expect(isExpanded(el)).toBe(false);
            expect(stage(el).expanded).toBe(false);

            await setExpanded(el, true);
            CurrentPageReference.emit({ state: { c__formId: 'a0F2' } });
            await flush();
            await flush();
            expect(isExpanded(el)).toBe(false);
        });

        it('read-only: entering history collapses, the read-only view expands, leaving history collapses', async () => {
            const el = await open('design');
            await setExpanded(el, true);
            const select = el.shadowRoot.querySelector('.st-verselect');
            select.value = 'a0V1';
            select.dispatchEvent(new CustomEvent('change'));
            await flush();

            // the read-only notice must be visible on arrival
            expect(el.shadowRoot.querySelector('.st-notice')).not.toBeNull();
            expect(isExpanded(el)).toBe(false);
            expect(stage(el).expandable).toBe(true);
            expect(stage(el).expanded).toBe(false);

            await setExpanded(el, true);
            expect(isExpanded(el)).toBe(true);
            expect(stage(el).expanded).toBe(true);
            // the badge stays in the top bar and the same version stays open
            expect(el.shadowRoot.querySelector('.st-robadge')).not.toBeNull();
            expect(el.shadowRoot.querySelector('.st-verselect').value).toBe(
                'a0V1'
            );

            el.shadowRoot.querySelector('.st-rolink').click(); // Back to draft
            await flush();
            expect(el.shadowRoot.querySelector('.st-robadge')).toBeNull();
            expect(isExpanded(el)).toBe(false);
            expect(saveDraft).not.toHaveBeenCalled();
        });

        it('a failed version load leaves the current expanded preview usable', async () => {
            const el = await open('design');
            await setExpanded(el, true);
            getSpec.mockRejectedValue(new Error('boom'));
            const select = el.shadowRoot.querySelector('.st-verselect');
            select.value = 'a0V1';
            select.dispatchEvent(new CustomEvent('change'));
            await flush();

            expect(el.shadowRoot.querySelector('.st-robadge')).toBeNull();
            expect(isExpanded(el)).toBe(true);
            expect(stage(el).expanded).toBe(true);
        });

        it('a click in the expanded Build preview selects the element without collapsing', async () => {
            const el = await open('build');
            await setExpanded(el, true);
            stage(el).dispatchEvent(
                new CustomEvent('elementselect', {
                    detail: { elementId: 'q' }
                })
            );
            await flush();

            expect(
                el.shadowRoot.querySelector('c-final-builder-canvas').selection
            ).toEqual({ kind: 'element', id: 'q' });
            expect(isExpanded(el)).toBe(true);
            expect(stage(el).expanded).toBe(true);
        });

        // ---- collapsible tools panel (Studio UX plan, Task 2) ----
        const toggle = (el) => el.shadowRoot.querySelector('.st-tools-toggle');
        const toolsPanel = (el) =>
            el.shadowRoot.querySelector('.st-tools-panel');
        const canvas = (el) =>
            el.shadowRoot.querySelector('c-final-builder-canvas');
        const propertyPanel = (el) =>
            el.shadowRoot.querySelector('c-final-property-panel');
        const canvasSelect = (el, detail) =>
            canvas(el).dispatchEvent(new CustomEvent('select', { detail }));
        const previewSelect = (el, elementId) =>
            stage(el).dispatchEvent(
                new CustomEvent('elementselect', { detail: { elementId } })
            );

        it('tools: the toggle collapses and reopens the panel without touching selection, spec or save', async () => {
            const el = await open('build');
            canvasSelect(el, { kind: 'element', id: 'q' });
            await flush();
            const button = toggle(el);
            expect(button.getAttribute('aria-expanded')).toBe('true');
            expect(button.getAttribute('aria-controls')).toBe(
                toolsPanel(el).getAttribute('id')
            );
            expect(button.getAttribute('aria-label')).toBe('Collapse tools');
            expect(toolsPanel(el).hidden).toBe(false);

            button.click();
            await flush();
            // the SAME button, so keyboard focus survives the state change
            expect(toggle(el)).toBe(button);
            expect(button.getAttribute('aria-expanded')).toBe('false');
            expect(button.getAttribute('aria-label')).toBe('Show tools');
            expect(button.getAttribute('title')).toBe('Show tools');
            expect(toolsPanel(el).hidden).toBe(true);
            // hidden, not unmounted: the properties panel keeps its state
            expect(propertyPanel(el)).not.toBeNull();
            expect(canvas(el).selection).toEqual({
                kind: 'element',
                id: 'q'
            });

            button.click();
            await flush();
            expect(button.getAttribute('aria-expanded')).toBe('true');
            expect(toolsPanel(el).hidden).toBe(false);
            expect(saveDraft).not.toHaveBeenCalled();
            expect(el.shadowRoot.querySelector('.st-undo').disabled).toBe(true);
        });

        it('tools: selecting from the preview, the canvas or the logic rail reopens a collapsed panel', async () => {
            const el = await open('build');
            toggle(el).click();
            await flush();
            expect(toolsPanel(el).hidden).toBe(true);

            previewSelect(el, 'q');
            await flush();
            expect(toolsPanel(el).hidden).toBe(false);
            expect(propertyPanel(el).node.id).toBe('q');

            toggle(el).click();
            await flush();
            canvasSelect(el, { kind: 'section', id: 's' });
            await flush();
            expect(toolsPanel(el).hidden).toBe(false);
            expect(propertyPanel(el).node.id).toBe('s');

            // back to the palette, collapse again, then jump from the logic rail
            el.shadowRoot.querySelector('[data-id="back-to-fields"]').click();
            await flush();
            toggle(el).click();
            await flush();
            el.shadowRoot.querySelector('c-final-field-palette').dispatchEvent(
                new CustomEvent('logicjump', {
                    detail: { kind: 'element', id: 'q' }
                })
            );
            await flush();
            expect(toolsPanel(el).hidden).toBe(false);
            expect(propertyPanel(el).node.id).toBe('q');
        });

        it('tools: in an expanded preview a click selects but leaves the collapse preference alone', async () => {
            const el = await open('build');
            toggle(el).click();
            await flush();
            await setExpanded(el, true);

            previewSelect(el, 'q');
            await flush();
            expect(isExpanded(el)).toBe(true);
            expect(toggle(el).getAttribute('aria-expanded')).toBe('false');
            expect(canvas(el).selection).toEqual({
                kind: 'element',
                id: 'q'
            });

            // returning restores the collapsed strip and keeps the selection
            await setExpanded(el, false);
            expect(toolsPanel(el).hidden).toBe(true);
            expect(canvas(el).selection).toEqual({
                kind: 'element',
                id: 'q'
            });
            toggle(el).click();
            await flush();
            expect(propertyPanel(el).node.id).toBe('q');
        });

        it('tools: an open panel stays open through an expanded preview', async () => {
            const el = await open('build');
            await setExpanded(el, true);
            previewSelect(el, 'q');
            await flush();
            await setExpanded(el, false);
            expect(toggle(el).getAttribute('aria-expanded')).toBe('true');
            expect(toolsPanel(el).hidden).toBe(false);
            expect(propertyPanel(el).node.id).toBe('q');
        });

        it('tools: the preference survives Build/Design switches and resets when another form loads', async () => {
            const el = await open('build');
            toggle(el).click();
            await flush();
            el.shadowRoot.querySelectorAll('.st-mode')[1].click(); // Design
            await flush();
            el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
            await flush();
            expect(toggle(el).getAttribute('aria-expanded')).toBe('false');
            expect(toolsPanel(el).hidden).toBe(true);

            CurrentPageReference.emit({ state: { c__formId: 'a0F2' } });
            await flush();
            await flush();
            el.shadowRoot.querySelectorAll('.st-mode')[0].click();
            await flush();
            expect(toggle(el).getAttribute('aria-expanded')).toBe('true');
        });

        it('tools: only Build has the tools column and the build layout class; the wrapper holds nothing but the body', async () => {
            const el = await open('build');
            const wrapper = el.shadowRoot.querySelector(
                '.st-workspace-container'
            );
            const body = el.shadowRoot.querySelector('.st-body');
            expect(body.classList.contains('st-body--build')).toBe(true);
            expect([...wrapper.children]).toEqual([body]);
            expect(
                wrapper.contains(el.shadowRoot.querySelector('.st-bar'))
            ).toBe(false);

            // the settings drawer is an overlay: it must live OUTSIDE the wrapper
            el.shadowRoot.querySelector('[data-id="settings-trigger"]').click();
            await flush();
            [...el.shadowRoot.querySelectorAll('.st-settings-item')]
                .find((item) => item.dataset.section === 'availability')
                .click();
            await flush();
            const drawer = el.shadowRoot.querySelector('.st-drawer-shell');
            expect(drawer).not.toBeNull();
            expect(wrapper.contains(drawer)).toBe(false);

            el.shadowRoot.querySelectorAll('.st-mode')[1].click(); // Design
            await flush();
            expect(
                el.shadowRoot
                    .querySelector('.st-body')
                    .classList.contains('st-body--build')
            ).toBe(false);
            expect(toggle(el)).toBeNull();

            const select = el.shadowRoot.querySelector('.st-verselect');
            select.value = 'a0V1';
            select.dispatchEvent(new CustomEvent('change'));
            await flush();
            expect(toggle(el)).toBeNull(); // read-only history has no tools
            expect(
                el.shadowRoot
                    .querySelector('.st-body')
                    .classList.contains('st-body--build')
            ).toBe(false);
        });
    });

    it('undo/redo (slice 6): steps restore, persist via autosave, and never re-record', async () => {
        jest.useFakeTimers();
        loadStudio.mockResolvedValue({
            name: 'History',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(4);

        // fresh load: nothing to step through
        expect(el.shadowRoot.querySelector('.st-undo').disabled).toBe(true);
        expect(el.shadowRoot.querySelector('.st-redo').disabled).toBe(true);

        const panel = el.shadowRoot.querySelector('c-final-design-panel');
        const edit = (label) => {
            const spec = JSON.parse(JSON.stringify(SPEC));
            spec.submit.label = label;
            panel.dispatchEvent(
                new CustomEvent('specchange', { detail: { spec } })
            );
        };
        edit('One');
        jest.advanceTimersByTime(2000); // past coalescing AND the autosave
        edit('Two');
        jest.advanceTimersByTime(2000);
        await Promise.resolve();
        expect(el.shadowRoot.querySelector('.st-undo').disabled).toBe(false);

        el.shadowRoot.querySelector('.st-undo').click();
        await Promise.resolve();
        const viewer = previewViewer(el);
        expect(viewer.spec.submit.label).toBe('One');
        // the restored state autosaves like any edit
        jest.advanceTimersByTime(1000);
        expect(
            JSON.parse(saveDraft.mock.calls.at(-1)[0].specJson).submit.label
        ).toBe('One');

        // one more step back reaches the loaded state; redo walks forward
        el.shadowRoot.querySelector('.st-undo').click();
        await Promise.resolve();
        expect(viewer.spec.submit.label).toBe('Submit');
        expect(el.shadowRoot.querySelector('.st-undo').disabled).toBe(true);
        el.shadowRoot.querySelector('.st-redo').click();
        await Promise.resolve();
        expect(viewer.spec.submit.label).toBe('One');

        // a NEW edit kills the redo branch (undo never re-records)
        edit('Three');
        await Promise.resolve();
        expect(el.shadowRoot.querySelector('.st-redo').disabled).toBe(true);
        jest.useRealTimers();
    });

    it('bad id → friendly not-found with a way back, never a spinner', async () => {
        loadStudio.mockRejectedValue(new Error('nope'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'BAD' } });
        await flush();
        await flush();
        expect(
            el.shadowRoot.querySelector('.st-notfound h2').textContent
        ).toContain("isn't available");
        expect(el.shadowRoot.querySelector('lightning-spinner')).toBeNull();
    });

    it('opens a focused settings drawer and autosaves availability through the spec path', async () => {
        jest.useFakeTimers();
        const surveySpec = JSON.parse(JSON.stringify(SPEC));
        surveySpec.form.type = 'survey';
        surveySpec.settings = {};
        loadStudio.mockResolvedValue({
            name: 'Event feedback',
            specJson: JSON.stringify(surveySpec),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1,
            isPublic: false
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(4);

        expect(el.shadowRoot.querySelector('.st-public')).toBeNull();
        el.shadowRoot.querySelector('[data-id="settings-trigger"]').click();
        await Promise.resolve();
        const availabilityItem = [
            ...el.shadowRoot.querySelectorAll('.st-settings-item')
        ].find((item) => item.dataset.section === 'availability');
        availabilityItem.click();
        await Promise.resolve();

        const panel = el.shadowRoot.querySelector(
            'c-final-studio-settings-panel'
        );
        expect(panel.section).toBe('availability');
        expect(el.shadowRoot.querySelector('.st-drawer')).not.toBeNull();
        panel.dispatchEvent(
            new CustomEvent('settingschange', {
                detail: {
                    availability: {
                        status: 'closed',
                        opensAt: null,
                        closesAt: null,
                        responseCap: 100,
                        closedMessage: 'Registration is closed.'
                    }
                }
            })
        );
        jest.advanceTimersByTime(1000);
        const saved = JSON.parse(saveDraft.mock.calls[0][0].specJson);
        expect(saved.settings.availability.status).toBe('closed');
        expect(saved.settings.availability.responseCap).toBe(100);
        jest.useRealTimers();
    });

    it('saves public access immediately from Access & invitations', async () => {
        const surveySpec = JSON.parse(JSON.stringify(SPEC));
        surveySpec.form.type = 'survey';
        loadStudio.mockResolvedValue({
            name: 'Event feedback',
            specJson: JSON.stringify(surveySpec),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1,
            isPublic: true
        });
        setGuestAccess.mockResolvedValue(false);
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(4);

        el.shadowRoot.querySelector('[data-id="settings-trigger"]').click();
        await Promise.resolve();
        [...el.shadowRoot.querySelectorAll('.st-settings-item')]
            .find((item) => item.dataset.section === 'access')
            .click();
        await Promise.resolve();
        const panel = el.shadowRoot.querySelector(
            'c-final-studio-settings-panel'
        );
        panel.dispatchEvent(
            new CustomEvent('publicchange', {
                detail: { checked: false }
            })
        );
        await micro(3);

        expect(setGuestAccess).toHaveBeenCalledWith({
            formId: 'a0F1',
            enabled: false
        });
        expect(panel.publicSaveText).toBe('✓ Access saved immediately');
    });

    it('keeps link creation available on a published form when the version picker fails to load', async () => {
        const spec = {
            ...SPEC,
            form: { ...SPEC.form, type: 'survey', targetObject: 'Contact' }
        };
        loadStudio.mockResolvedValue({
            name: 'Event feedback',
            specJson: JSON.stringify(spec),
            draftVersionId: null,
            versionNumber: 1,
            activeVersionNumber: 1,
            activeVersionId: 'a0V1'
        });
        listVersions.mockRejectedValue(new Error('down'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await flush();
        await flush();

        el.shadowRoot.querySelector('[data-id="settings-trigger"]').click();
        await flush();
        el.shadowRoot.querySelector('[data-section="access"]').click();
        await flush();
        const settings = el.shadowRoot.querySelector(
            'c-final-studio-settings-panel'
        );
        expect(
            settings.shadowRoot.querySelector('c-final-record-link-panel')
                .activeVersionId
        ).toBe('a0V1');
    });

    it('refreshes invitation availability after first Publish and blocks direct mint events before it', async () => {
        const spec = {
            ...SPEC,
            form: { ...SPEC.form, type: 'survey', targetObject: 'Contact' }
        };
        const draft = {
            name: 'Event feedback',
            specJson: JSON.stringify(spec),
            draftVersionId: 'v1',
            versionNumber: 1,
            activeVersionNumber: null
        };
        loadStudio.mockResolvedValueOnce(draft).mockResolvedValueOnce({
            ...draft,
            draftVersionId: null,
            activeVersionNumber: 1,
            isPublished: true
        });
        listVersions.mockResolvedValue([
            { id: 'v1', versionNumber: 1, isDraft: true, isPublished: false }
        ]);
        publishWarnings.mockResolvedValue({ warnings: [], items: [] });
        FinalPublishDialog.open.mockResolvedValue(true);
        saveDraft.mockResolvedValue(savedDraft('v1', 1));
        publishSpec.mockImplementationOnce(async () => {
            listVersions.mockResolvedValue([
                {
                    id: 'v1',
                    versionNumber: 1,
                    isDraft: false,
                    isPublished: true
                }
            ]);
        });
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await flush();

        const openAccess = async () => {
            el.shadowRoot.querySelector('[data-id="settings-trigger"]').click();
            await flush();
            el.shadowRoot.querySelector('[data-section="access"]').click();
            await flush();
            return el.shadowRoot.querySelector('c-final-studio-settings-panel');
        };
        const recordId = '003000000000123AAA';
        const mint = (panel, tracked) =>
            panel.dispatchEvent(
                new CustomEvent('mintlink', { detail: { recordId, tracked } })
            );

        let settings = await openAccess();
        expect(
            settings.shadowRoot.querySelector('c-final-record-link-panel')
                .activeVersionId
        ).toBeNull();
        mint(settings, false);
        mint(settings, true);
        expect(mintRecordLink).not.toHaveBeenCalled();
        expect(mintTrackedLink).not.toHaveBeenCalled();

        el.shadowRoot.querySelector('.st-bar > .st-primary').click();
        await flush();
        await flush();
        expect(publishSpec).toHaveBeenCalledTimes(1);
        settings = await openAccess();
        expect(
            settings.shadowRoot.querySelector('c-final-record-link-panel')
                .activeVersionId
        ).toBe('v1');
        mint(settings, false);
        await flush();
        mint(settings, true);
        await flush();
        expect(mintRecordLink).toHaveBeenCalledWith({
            formId: 'a0F1',
            recordId
        });
        expect(mintTrackedLink).toHaveBeenCalledWith(
            expect.objectContaining({
                formId: 'a0F1',
                recordId
            })
        );
    });

    it('stops earlier links without lightning/confirm (the panel asked inline)', async () => {
        const surveySpec = JSON.parse(JSON.stringify(SPEC));
        surveySpec.form.type = 'survey';
        loadStudio.mockResolvedValue({
            name: 'Event feedback',
            specJson: JSON.stringify(surveySpec),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        invalidateLinks.mockResolvedValue({ ok: true });
        LightningConfirm.open.mockReset();
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(4);

        el.shadowRoot.querySelector('[data-id="settings-trigger"]').click();
        await Promise.resolve();
        [...el.shadowRoot.querySelectorAll('.st-settings-item')]
            .find((item) => item.dataset.section === 'access')
            .click();
        await Promise.resolve();
        const panel = el.shadowRoot.querySelector(
            'c-final-studio-settings-panel'
        );
        panel.dispatchEvent(new CustomEvent('invalidatelinks'));
        await micro(3);

        expect(LightningConfirm.open).not.toHaveBeenCalled();
        expect(invalidateLinks).toHaveBeenCalledWith({ formId: 'a0F1' });
        expect(panel.linkNotice).toBe(
            'Earlier links are stopped. Links you make from now on will work.'
        );
        expect(panel.linkBusy).toBe(false);
        expect(panel.linkAction).toBe('');
    });

    it('shows all wired actions and sends the live spec to Clone Apex', async () => {
        loadStudio.mockResolvedValue({
            name: 'Event feedback',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        listVersions.mockResolvedValue([]);
        cloneForm.mockResolvedValue({ formId: 'a0FCLONE' });
        const originalLocation = window.location;
        const assign = jest.fn();
        delete window.location;
        window.location = {
            assign,
            hostname: 'example.my.salesforce.com'
        };

        try {
            const element = mount();
            CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
            await micro(4);

            const liveSpec = JSON.parse(JSON.stringify(SPEC));
            liveSpec.submit.label = 'Send feedback now';
            element.shadowRoot
                .querySelector('c-final-design-panel')
                .dispatchEvent(
                    new CustomEvent('specchange', {
                        detail: { spec: liveSpec }
                    })
                );

            const actions = element.shadowRoot.querySelector(
                '[data-id="actions-trigger"]'
            );
            expect(actions).not.toBeNull();
            expect(
                actions.querySelectorAll('lightning-menu-item')
            ).toHaveLength(4);
            actions.dispatchEvent(
                new CustomEvent('select', {
                    detail: { value: 'clone' }
                })
            );
            await flush();

            const dialog = element.shadowRoot.querySelector(
                'c-final-studio-action-dialog'
            );
            dialog.dispatchEvent(
                new CustomEvent('confirm', {
                    detail: { name: 'Event feedback — Copy' }
                })
            );
            await micro(3);

            expect(cloneForm).toHaveBeenCalledWith({
                formId: 'a0F1',
                currentSpecJson: JSON.stringify(liveSpec),
                requestedName: 'Event feedback — Copy'
            });
            expect(assign).toHaveBeenCalledWith(
                '/apex/FinalStudio?c__formId=a0FCLONE'
            );
        } finally {
            window.location = originalLocation;
        }
    });

    it('keeps the clone dialog open and shows the sanitized Apex error', async () => {
        loadStudio.mockResolvedValue({
            name: 'Event feedback',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        cloneForm.mockRejectedValue({
            body: { message: 'Restore the archived form before cloning it.' }
        });
        const element = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(4);
        element.shadowRoot
            .querySelector('[data-id="actions-trigger"]')
            .dispatchEvent(
                new CustomEvent('select', {
                    detail: { value: 'clone' }
                })
            );
        await flush();
        element.shadowRoot
            .querySelector('c-final-studio-action-dialog')
            .dispatchEvent(
                new CustomEvent('confirm', {
                    detail: { name: 'Event feedback — Copy' }
                })
            );
        await micro(3);

        const dialog = element.shadowRoot.querySelector(
            'c-final-studio-action-dialog'
        );
        expect(dialog).not.toBeNull();
        expect(dialog.error).toBe(
            'Restore the archived form before cloning it.'
        );
        expect(dialog.busy).toBe(false);
    });

    it('restores focus to Actions when the clone dialog is cancelled', async () => {
        loadStudio.mockResolvedValue({
            name: 'Event feedback',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        const element = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(4);
        const actions = element.shadowRoot.querySelector(
            '[data-id="actions-trigger"]'
        );
        actions.focus = jest.fn();
        actions.dispatchEvent(
            new CustomEvent('select', {
                detail: { value: 'clone' }
            })
        );
        await flush();

        element.shadowRoot
            .querySelector('c-final-studio-action-dialog')
            .dispatchEvent(new CustomEvent('cancel'));
        await flush();

        expect(
            element.shadowRoot.querySelector('c-final-studio-action-dialog')
        ).toBeNull();
        expect(actions.focus).toHaveBeenCalledTimes(1);
    });

    it('prepares Export from the current in-memory spec', async () => {
        loadStudio.mockResolvedValue({
            name: 'Event feedback',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        listVersions.mockResolvedValue([]);
        exportForm.mockResolvedValue({
            fileName: 'event-feedback.finalform.json',
            packageJson: '{"kind":"final-form-package"}',
            warnings: []
        });
        const element = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(4);

        element.shadowRoot
            .querySelector('[data-id="actions-trigger"]')
            .dispatchEvent(
                new CustomEvent('select', { detail: { value: 'export' } })
            );
        await micro(4);

        expect(exportForm).toHaveBeenCalledWith({
            formId: 'a0F1',
            currentSpecJson: JSON.stringify(SPEC)
        });
        const dialog = element.shadowRoot.querySelector(
            'c-final-studio-action-dialog'
        );
        expect(dialog.action).toBe('export');
        expect(dialog.exportResult.fileName).toBe(
            'event-feedback.finalform.json'
        );

        dialog.dispatchEvent(new CustomEvent('confirm'));
        await flush();
        const retainedDialog = element.shadowRoot.querySelector(
            'c-final-studio-action-dialog'
        );
        expect(retainedDialog).not.toBeNull();
        expect(retainedDialog.exportFallbackText).toBe(
            '{"kind":"final-form-package"}'
        );
    });

    it('inspects and imports a package as a new form', async () => {
        loadStudio.mockResolvedValue({
            name: 'Event feedback',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        listVersions.mockResolvedValue([]);
        inspectImport.mockResolvedValue({
            valid: true,
            name: 'Imported survey',
            type: 'survey',
            warnings: []
        });
        importForm.mockResolvedValue({ formId: 'a0FIMPORT' });
        const originalLocation = window.location;
        const assign = jest.fn();
        delete window.location;
        window.location = {
            assign,
            hostname: 'example.my.salesforce.com'
        };
        try {
            const element = mount();
            CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
            await micro(4);
            element.shadowRoot
                .querySelector('[data-id="actions-trigger"]')
                .dispatchEvent(
                    new CustomEvent('select', {
                        detail: { value: 'import' }
                    })
                );
            await flush();
            const dialog = element.shadowRoot.querySelector(
                'c-final-studio-action-dialog'
            );
            dialog.dispatchEvent(
                new CustomEvent('inspect', {
                    detail: { packageJson: '{"packageVersion":1}' }
                })
            );
            await micro(4);
            expect(inspectImport).toHaveBeenCalledWith({
                packageJson: '{"packageVersion":1}'
            });
            dialog.dispatchEvent(
                new CustomEvent('confirm', {
                    detail: {
                        name: 'Imported survey',
                        acceptedWarningCodes: []
                    }
                })
            );
            await micro(4);
            expect(importForm).toHaveBeenCalledWith({
                packageJson: '{"packageVersion":1}',
                requestedName: 'Imported survey',
                acceptedWarningCodes: []
            });
            expect(assign).toHaveBeenCalledWith(
                '/apex/FinalStudio?c__formId=a0FIMPORT'
            );
        } finally {
            window.location = originalLocation;
        }
    });

    it('uses response-aware preflight and archives when deletion is blocked', async () => {
        loadStudio.mockResolvedValue({
            name: 'Event feedback',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        listVersions.mockResolvedValue([]);
        getActionSummary.mockResolvedValue({
            formName: 'Event feedback',
            responseCount: 4,
            hardDeleteAllowed: false
        });
        archiveForm.mockResolvedValue();
        const element = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(4);
        element.shadowRoot
            .querySelector('[data-id="actions-trigger"]')
            .dispatchEvent(
                new CustomEvent('select', { detail: { value: 'delete' } })
            );
        await micro(4);
        const dialog = element.shadowRoot.querySelector(
            'c-final-studio-action-dialog'
        );
        expect(dialog.actionSummary.hardDeleteAllowed).toBe(false);
        dialog.dispatchEvent(
            new CustomEvent('confirm', {
                detail: { operation: 'archive' }
            })
        );
        await micro(4);
        expect(archiveForm).toHaveBeenCalledWith({ formId: 'a0F1' });
        expect(deleteForm).not.toHaveBeenCalled();
    });

    it('hard deletes only after the dialog supplies the exact name', async () => {
        loadStudio.mockResolvedValue({
            name: 'Disposable form',
            specJson: JSON.stringify(SPEC),
            draftVersionId: 'a0V1',
            versionNumber: 1,
            activeVersionNumber: 1
        });
        listVersions.mockResolvedValue([]);
        getActionSummary.mockResolvedValue({
            formName: 'Disposable form',
            responseCount: 0,
            hardDeleteAllowed: true
        });
        deleteForm.mockResolvedValue();
        const element = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(4);
        element.shadowRoot
            .querySelector('[data-id="actions-trigger"]')
            .dispatchEvent(
                new CustomEvent('select', { detail: { value: 'delete' } })
            );
        await micro(4);
        element.shadowRoot
            .querySelector('c-final-studio-action-dialog')
            .dispatchEvent(
                new CustomEvent('confirm', {
                    detail: {
                        operation: 'delete',
                        confirmationName: 'Disposable form'
                    }
                })
            );
        await micro(4);
        expect(deleteForm).toHaveBeenCalledWith({
            formId: 'a0F1',
            confirmationName: 'Disposable form'
        });
    });

    describe('delayed Studio actions', () => {
        const route = async (id) => {
            CurrentPageReference.emit({ state: { c__formId: id } });
            await flush();
        };

        async function settings(element, section) {
            element.shadowRoot
                .querySelector('[data-id="settings-trigger"]')
                .click();
            await flush();
            element.shadowRoot
                .querySelector(`[data-section="${section}"]`)
                .click();
            await flush();
            return element.shadowRoot.querySelector(
                'c-final-studio-settings-panel'
            );
        }

        function chooseVersion(element, id) {
            const picker = element.shadowRoot.querySelector('.st-verselect');
            picker.value = id;
            picker.dispatchEvent(new Event('change'));
            return picker;
        }

        function mint(panel) {
            panel.dispatchEvent(
                new CustomEvent('mintlink', {
                    detail: { recordId: '003000000000123AAA' }
                })
            );
        }

        const invitation = (panel) =>
            panel.shadowRoot
                .querySelector('c-final-record-link-panel')
                .shadowRoot.querySelector('[aria-label="Invitation link"]');

        beforeEach(() => {
            loadStudio.mockImplementation(async ({ formId }) => ({
                name: formId,
                specJson: JSON.stringify({
                    ...SPEC,
                    form: {
                        name: formId,
                        type: 'survey',
                        targetObject: 'Account'
                    }
                }),
                draftVersionId: 'a0V2',
                versionNumber: 2,
                activeVersionNumber: 1
            }));
            listVersions.mockResolvedValue(VERSIONS);
            describeFieldsForRules.mockReset().mockResolvedValue([]);
        });

        it('discards a connected-object choice when its field list arrives on another survey', async () => {
            const element = mount();
            await route('a0F1');
            const panel = await settings(element, 'connection');
            const fields = deferred();
            describeFieldsForRules.mockReturnValueOnce(fields.promise);
            panel.dispatchEvent(
                new CustomEvent('objectpick', {
                    detail: { objectApi: 'Contact' }
                })
            );
            expect(describeFieldsForRules).toHaveBeenCalledWith({
                objectApi: 'Contact'
            });
            await route('a0F2');
            fields.resolve([]);
            await flush();
            expect(setContextObject).not.toHaveBeenCalled();
            expect(previewViewer(element).spec.form.targetObject).toBe(
                'Account'
            );
        });

        it('saves the outgoing connection and draft before loading the latest requested survey', async () => {
            const element = mount();
            await route('a0F1');
            const panel = await settings(element, 'connection');
            const write = deferred();
            const draft = deferred();
            saveDraft.mockReturnValueOnce(draft.promise);
            setContextObject.mockReturnValueOnce(write.promise);
            panel.dispatchEvent(
                new CustomEvent('objectpick', {
                    detail: { objectApi: 'Contact' }
                })
            );
            await flush();
            expect(setContextObject).toHaveBeenCalledWith({
                formId: 'a0F1',
                objectApi: 'Contact'
            });
            await route('a0F2');
            await route('a0F3');
            expect(loadStudio).toHaveBeenCalledTimes(1);
            expect(saveDraft).not.toHaveBeenCalled();
            write.resolve();
            await flush();
            expect(saveDraft).toHaveBeenCalledTimes(1);
            const saved = saveDraft.mock.calls[0][0];
            expect(saved.formId).toBe('a0F1');
            expect(JSON.parse(saved.specJson).form.targetObject).toBe(
                'Contact'
            );
            expect(loadStudio).toHaveBeenCalledTimes(1);
            draft.resolve(savedDraft('a0V2'));
            await flush();
            expect(
                loadStudio.mock.calls.map(([input]) => input.formId)
            ).toEqual(['a0F1', 'a0F3']);
            expect(previewViewer(element).spec.form.targetObject).toBe(
                'Account'
            );
        });

        it('fades the locked editing area only while the connection saves', async () => {
            const element = mount();
            await route('a0F1');
            const panel = await settings(element, 'connection');
            const body = () => element.shadowRoot.querySelector('.st-body');
            const write = deferred();
            setContextObject.mockReturnValueOnce(write.promise);
            expect(body().classList.contains('st-body--busy')).toBe(false);
            panel.dispatchEvent(
                new CustomEvent('objectpick', {
                    detail: { objectApi: 'Contact' }
                })
            );
            await flush();
            expect(setContextObject).toHaveBeenCalledTimes(1);
            expect(body().classList.contains('st-body--busy')).toBe(true);
            expect(body().hasAttribute('inert')).toBe(true);
            write.resolve();
            await flush();
            expect(body().classList.contains('st-body--busy')).toBe(false);
            expect(body().hasAttribute('inert')).toBe(false);
            const css = require('fs').readFileSync(
                require('path').join(__dirname, '..', 'finalFormStudio.css'),
                'utf8'
            );
            expect(css).toMatch(/\.st-body--busy \{\s*opacity: 0\.6;/);
        });

        it('writes only the latest object picked when two field lists arrive out of order', async () => {
            const element = mount();
            await route('a0F1');
            const panel = await settings(element, 'connection');
            const fields = deferred();
            describeFieldsForRules.mockReturnValueOnce(fields.promise);
            setContextObject.mockResolvedValueOnce();
            saveDraft.mockResolvedValueOnce(savedDraft('a0V2'));
            for (const objectApi of ['Contact', 'Lead']) {
                panel.dispatchEvent(
                    new CustomEvent('objectpick', { detail: { objectApi } })
                );
            }
            await flush();
            fields.resolve([]);
            await flush();
            expect(setContextObject.mock.calls).toEqual([
                [{ formId: 'a0F1', objectApi: 'Lead' }]
            ]);
            await route('a0F2');
            expect(
                JSON.parse(saveDraft.mock.calls[0][0].specJson).form
                    .targetObject
            ).toBe('Lead');
        });

        it('clears the displayed invitation on navigation and ignores a late stop response', async () => {
            const element = mount();
            await route('a0F1');
            const first = await settings(element, 'access');
            mintRecordLink.mockResolvedValueOnce({
                url: 'https://example.test/first'
            });
            mint(first);
            await flush();
            expect(invitation(first).value).toBe('https://example.test/first');
            const stop = deferred();
            invalidateLinks.mockReturnValueOnce(stop.promise);
            first.dispatchEvent(new CustomEvent('invalidatelinks'));
            expect(invalidateLinks).toHaveBeenCalledWith({ formId: 'a0F1' });
            await route('a0F2');
            const second = await settings(element, 'access');
            expect(invitation(second)).toBeNull();
            mintRecordLink.mockResolvedValueOnce({
                url: 'https://example.test/second'
            });
            mint(second);
            await flush();
            stop.resolve();
            await flush();
            expect(invitation(second).value).toBe(
                'https://example.test/second'
            );
            expect(second.linkNotice).toBe('');
        });

        it.each(['resolve', 'reject'])(
            'ignores a late mint %s while the next survey makes its invitation',
            async (outcome) => {
                const element = mount();
                await route('a0F1');
                const oldMint = deferred();
                const nextMint = deferred();
                mintRecordLink
                    .mockReturnValueOnce(oldMint.promise)
                    .mockReturnValueOnce(nextMint.promise);
                mint(await settings(element, 'access'));
                await route('a0F2');
                const second = await settings(element, 'access');
                mint(second);
                expect(mintRecordLink).toHaveBeenCalledTimes(2);
                if (outcome === 'resolve')
                    oldMint.resolve({ url: 'https://example.test/first' });
                else oldMint.reject(new Error('old request failed'));
                await flush();
                expect(invitation(second)).toBeNull();
                expect(second.linkError).toBe('');
                expect(second.linkBusy).toBe(true);
                nextMint.resolve({ url: 'https://example.test/second' });
                await flush();
                expect(invitation(second).value).toBe(
                    'https://example.test/second'
                );
            }
        );

        it('reconciles reopened public access without clearing the new invitation', async () => {
            const element = mount();
            await route('a0F1');
            const previous = await settings(element, 'access');
            const access = deferred();
            setGuestAccess.mockReturnValueOnce(access.promise);
            previous.dispatchEvent(
                new CustomEvent('publicchange', { detail: { checked: true } })
            );
            expect(setGuestAccess).toHaveBeenCalledWith({
                formId: 'a0F1',
                enabled: true
            });
            await route('a0F2');
            await route('a0F1');
            const current = await settings(element, 'access');
            expect(current.publicBusy).toBe(true);
            current.dispatchEvent(
                new CustomEvent('publicchange', { detail: { checked: false } })
            );
            expect(setGuestAccess).toHaveBeenCalledTimes(1);
            mintRecordLink.mockResolvedValueOnce({
                url: 'https://example.test/current'
            });
            mint(current);
            await flush();
            access.resolve(true);
            await flush();
            expect(invitation(current).value).toBe(
                'https://example.test/current'
            );
            expect(current.isPublic).toBe(true);
            expect(current.publicBusy).toBe(false);
        });

        it.each(['success', 'failure'])(
            'uses the access write %s when the reopened form read finishes last',
            async (outcome) => {
                const element = mount();
                await route('a0F1');
                const first = await settings(element, 'access');
                const access = deferred();
                setGuestAccess.mockReturnValueOnce(access.promise);
                first.dispatchEvent(
                    new CustomEvent('publicchange', {
                        detail: { checked: true }
                    })
                );
                await route('a0F2');
                const reread = deferred();
                const snapshot = loadStudio.mock.results[0].value;
                loadStudio.mockReturnValueOnce(reread.promise);
                await route('a0F1');
                if (outcome === 'success') access.resolve(true);
                else access.reject({ body: { message: 'Access refused' } });
                await flush();
                reread.resolve({ ...(await snapshot), isPublic: false });
                await flush();
                const panel = await settings(element, 'access');
                expect(panel.isPublic).toBe(outcome === 'success');
                expect(panel.publicBusy).toBe(false);
                expect(panel.publicSaveText).toContain(
                    outcome === 'failure' ? 'Access refused' : 'Access saved'
                );
            }
        );

        async function openAutofill(element) {
            element.shadowRoot.querySelector('.st-mode').click();
            await flush();
            const palette = element.shadowRoot.querySelector(
                'c-final-field-palette'
            );
            palette.shadowRoot
                .querySelector('c-final-studio-rail')
                .shadowRoot.querySelector('[data-tab="autofill"]')
                .click();
            await flush();
            return palette.shadowRoot.querySelector('c-final-autofill-panel');
        }

        it.each(['access', 'autofill'])(
            'holds a stop from %s across reopening and both mint surfaces',
            async (origin) => {
                const loadForm = loadStudio.getMockImplementation();
                loadStudio.mockImplementation(async (input) => {
                    const form = await loadForm(input);
                    const spec = JSON.parse(form.specJson);
                    spec.settings = {
                        prefill: {
                            autofillRules: [
                                {
                                    id: 'a1',
                                    enabled: true,
                                    source: { type: 'link' }
                                }
                            ]
                        }
                    };
                    return { ...form, specJson: JSON.stringify(spec) };
                });
                const element = mount();
                await route('a0F1');
                const stop = deferred();
                invalidateLinks.mockReturnValueOnce(stop.promise);
                if (origin === 'access') {
                    const panel = await settings(element, 'access');
                    panel.dispatchEvent(new CustomEvent('invalidatelinks'));
                } else {
                    const panel = await openAutofill(element);
                    panel.shadowRoot.querySelector('.ap-stop-trigger').click();
                    await flush();
                    panel.shadowRoot.querySelector('.ap-stop-confirm').click();
                }
                await route('a0F2');
                await route('a0F1');
                const autofill = await openAutofill(element);
                const record = autofill.shadowRoot.querySelector(
                    '.ap-mint-form lightning-input'
                );
                record.value = '003000000000123AAA';
                record.dispatchEvent(new Event('change'));
                await flush();
                const create = autofill.shadowRoot.querySelector(
                    '.ap-mint-actions .ap-btn-primary'
                );
                expect(create.disabled).toBe(true);
                create.dispatchEvent(new Event('click'));
                const access = await settings(element, 'access');
                expect(access.linkAction).toBe('stop');
                mint(access);
                expect(mintRecordLink).not.toHaveBeenCalled();
                expect(invalidateLinks).toHaveBeenCalledTimes(1);
                if (origin === 'access') stop.resolve();
                else stop.reject({ body: { message: 'Stop refused' } });
                await flush();
                expect(access.linkBusy).toBe(false);
                expect(create.disabled).toBe(false);
                expect(access.linkError).toBe(
                    origin === 'autofill' ? 'Stop refused' : ''
                );
                expect(
                    access.linkNotice.includes('Earlier links are stopped')
                ).toBe(origin === 'access');
                mintRecordLink.mockResolvedValueOnce({
                    url: 'https://example.test/new'
                });
                mint(access);
                await flush();
                expect(invitation(access).value).toBe(
                    'https://example.test/new'
                );
            }
        );

        it('keeps Draft selected and editable when the previous Published read returns', async () => {
            const element = mount();
            await route('a0F1');
            const history = deferred();
            getSpec.mockReturnValueOnce(history.promise);
            chooseVersion(element, 'a0V1');
            await flush();
            expect(getSpec).toHaveBeenCalledWith({ versionId: 'a0V1' });
            const picker = element.shadowRoot.querySelector('.st-verselect');
            expect(picker.value).toBe('a0V2');
            const cancel =
                element.shadowRoot.querySelector('.st-bar .st-rolink');
            expect(cancel.textContent.trim()).toBe('Cancel');
            cancel.click();
            history.resolve(JSON.stringify(SPEC));
            await flush();
            expect(picker.value).toBe('a0V2');
            expect(
                element.shadowRoot.querySelector('c-final-design-panel')
            ).not.toBeNull();
        });

        it('keeps the newest history choice when the previous version fails to load', async () => {
            listVersions.mockResolvedValue([
                ...VERSIONS,
                { id: 'archived', versionNumber: 0 }
            ]);
            const element = mount();
            await route('a0F1');
            const older = deferred();
            getSpec
                .mockReturnValueOnce(older.promise)
                .mockResolvedValueOnce(JSON.stringify(SPEC));
            chooseVersion(element, 'archived');
            const picker = chooseVersion(element, 'a0V1');
            await flush();
            older.reject(new Error('archived read failed'));
            await flush();
            expect(picker.value).toBe('a0V1');
            expect(
                element.shadowRoot.querySelector('c-final-design-panel')
            ).toBeNull();
        });
    });

    describe('draft and publish recovery', () => {
        async function ready() {
            const element = mount();
            CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
            await micro(12);
            return element;
        }

        function edit(element, label) {
            const spec = JSON.parse(JSON.stringify(SPEC));
            spec.submit.label = label;
            element.shadowRoot
                .querySelector('c-final-design-panel')
                .dispatchEvent(
                    new CustomEvent('specchange', { detail: { spec } })
                );
        }

        const status = (element) =>
            element.shadowRoot.querySelector('.st-saved').textContent;
        const publish = (element) =>
            element.shadowRoot.querySelector('.st-bar > .st-primary').click();

        beforeEach(() => {
            jest.useFakeTimers();
            loadStudio.mockReset().mockResolvedValue({
                name: 'Recovery test',
                specJson: JSON.stringify(SPEC),
                draftVersionId: 'a0V2',
                versionNumber: 2,
                activeVersionNumber: 1,
                stamp: 'stamp-load'
            });
            listVersions.mockReset().mockResolvedValue(VERSIONS);
            saveDraft.mockReset().mockResolvedValue(savedDraft('a0V2'));
            publishSpec.mockReset().mockResolvedValue('a0V3');
            discardDraft.mockReset().mockResolvedValue();
            LightningConfirm.open.mockReset().mockResolvedValue(true);
            FinalPublishDialog.open.mockReset().mockResolvedValue(true);
            publishWarnings
                .mockReset()
                .mockResolvedValue({ blockers: [], warnings: [] });
        });

        it('uses the readable name on the customer page with one separator', async () => {
            loadStudio.mockResolvedValueOnce({
                name: 'Feedback',
                specJson: JSON.stringify(SPEC),
                stamp: 'stamp-load',
                publicPage: 'https://customer.example/site/forms/',
                isPublished: true,
                isPublic: true,
                linkName: 'feedback',
                linkSuffix: '/feedback',
                everPublished: true
            });
            const element = await ready();
            expect(
                element.shadowRoot.querySelector('.st-share-bar a').href
            ).toBe('https://customer.example/site/forms/feedback');
        });

        it('nudges toward short links until an admin sets them up', async () => {
            loadStudio.mockResolvedValueOnce({
                name: 'Feedback',
                specJson: JSON.stringify(SPEC),
                stamp: 'stamp-load',
                publicPage: 'https://customer.example/site/forms',
                isPublished: true,
                isPublic: true,
                linkName: 'feedback',
                linkSuffix: '?f=feedback',
                shortLinks: false,
                everPublished: true
            });
            const element = await ready();
            const bar = element.shadowRoot.querySelector('.st-share-bar');
            expect(bar.querySelector('a').href).toBe(
                'https://customer.example/site/forms?f=feedback'
            );
            expect(bar.querySelector('.st-share-hint').textContent).toContain(
                'https://customer.example/site/forms/feedback'
            );
        });

        it('picks up short links when the admin comes back from Form Settings', async () => {
            loadStudio.mockResolvedValueOnce({
                name: 'Feedback',
                specJson: JSON.stringify(SPEC),
                stamp: 'stamp-load',
                publicPage: 'https://customer.example/forms',
                isPublished: true,
                isPublic: true,
                linkName: 'feedback',
                linkSuffix: '?f=feedback',
                shortLinks: false,
                everPublished: true
            });
            getAddressSettings
                .mockResolvedValueOnce({
                    publicPage: 'https://customer.example/forms',
                    shortLinks: false
                })
                .mockResolvedValueOnce({
                    publicPage: 'https://customer.example/forms',
                    shortLinks: true
                });
            const element = await ready();
            const bar = element.shadowRoot.querySelector('.st-share-bar');
            const settings = bar.querySelector('.st-share-hint + a');
            settings.addEventListener('click', (e) => e.preventDefault());
            settings.click();
            // back once before ticking, then again after
            window.dispatchEvent(new Event('focus'));
            await micro(5);
            expect(bar.querySelector('a').href).toBe(
                'https://customer.example/forms?f=feedback'
            );
            window.dispatchEvent(new Event('focus'));
            await micro(5);
            expect(bar.querySelector('a').href).toBe(
                'https://customer.example/forms/feedback'
            );
            expect(bar.querySelector('.st-share-hint')).toBeNull();
        });

        describe('changing the link name', () => {
            const LIVE = {
                name: 'Feedback',
                specJson: JSON.stringify(SPEC),
                stamp: 'stamp-load',
                publicPage: 'https://customer.example/forms',
                isPublished: true,
                isPublic: true,
                linkName: 'old-name',
                linkSuffix: '/old-name',
                shortLinks: true,
                everPublished: true
            };
            const SAVED = {
                ok: true,
                linkName: 'new-name',
                linkSuffix: '/new-name'
            };
            const $ = (el, sel) => el.shadowRoot.querySelector(sel);
            const panelOf = (el) => $(el, 'c-final-studio-settings-panel');
            const dialogOf = (el) => $(el, '[data-id="link-ask"]');
            const inDialog = (el, sel) =>
                dialogOf(el).shadowRoot.querySelector(sel);
            const press = async (el, id) => {
                inDialog(el, `[data-id="${id}"]`).click();
                await micro(8);
            };

            beforeEach(() => saveLinkName.mockReset());

            /** Types a name, leaves the field, and optionally clicks X. */
            async function rename(name, { loaded = LIVE, close = false } = {}) {
                loadStudio.mockResolvedValueOnce(loaded);
                const el = await ready();
                $(el, '[data-id="settings-trigger"]').click();
                await micro(4);
                $(el, '[data-section="access"]').click();
                await micro(4);
                const field =
                    panelOf(el).shadowRoot.querySelector('.sp-link-name');
                field.value = name;
                field.dispatchEvent(new CustomEvent('change'));
                field.dispatchEvent(new CustomEvent('blur'));
                if (close) $(el, '[data-id="settings-close"]').click();
                await micro(8);
                return el;
            }

            it('asks even when X closed the drawer, then saves', async () => {
                saveLinkName.mockResolvedValue(SAVED);
                const el = await rename('new-name', { close: true });
                expect(panelOf(el)).toBeNull();
                expect(saveLinkName).not.toHaveBeenCalled();
                expect(
                    inDialog(el, '[data-id="action-dialog"]').textContent
                ).toContain('old-name will stop working');
                expect(inDialog(el, '[data-id="action-cancel"]').label).toBe(
                    'Keep old name'
                );
                await press(el, 'action-confirm');
                expect(saveLinkName).toHaveBeenCalledWith({
                    formId: 'a0F1',
                    name: 'new-name',
                    takeOver: false
                });
                expect(dialogOf(el)).toBeNull();
                expect($(el, '.st-share-bar a').href).toBe(
                    'https://customer.example/forms/new-name'
                );
            });

            it('keeps the old name without saving', async () => {
                const el = await rename('new-name');
                await press(el, 'action-cancel');
                expect(saveLinkName).not.toHaveBeenCalled();
                expect(dialogOf(el)).toBeNull();
                expect(
                    panelOf(el).shadowRoot.querySelector('.sp-link-name').value
                ).toBe('old-name');
            });

            it('saves a never-published name without asking', async () => {
                saveLinkName.mockResolvedValue(SAVED);
                const el = await rename('new-name', {
                    loaded: {
                        ...LIVE,
                        isPublished: false,
                        everPublished: false
                    }
                });
                expect(saveLinkName).toHaveBeenCalledTimes(1);
                expect(dialogOf(el)).toBeNull();
            });

            it('asks before taking a name over from an archived form', async () => {
                saveLinkName
                    .mockResolvedValueOnce({
                        ok: false,
                        conflict: { title: 'Retired', status: 'Archived' }
                    })
                    .mockResolvedValueOnce(SAVED);
                const el = await rename('new-name');
                await press(el, 'action-confirm');
                expect(
                    inDialog(el, '[data-id="action-dialog"]').textContent
                ).toContain('Retired (archived)');
                await press(el, 'action-confirm');
                expect(saveLinkName).toHaveBeenLastCalledWith(
                    expect.objectContaining({ takeOver: true })
                );
                expect(dialogOf(el)).toBeNull();
            });

            it('puts a taken name under the field while the drawer is open', async () => {
                saveLinkName.mockResolvedValue({
                    ok: false,
                    conflict: { title: 'First', status: 'Published' }
                });
                const el = await rename('new-name');
                await press(el, 'action-confirm');
                expect(dialogOf(el)).toBeNull();
                expect(
                    panelOf(el).shadowRoot.querySelector('[role="alert"]')
                        .textContent
                ).toContain('First');
            });

            it('says so in a notice when the drawer has already closed', async () => {
                saveLinkName.mockResolvedValue({
                    ok: false,
                    conflict: { title: 'First', status: 'Published' }
                });
                const el = await rename('new-name', {
                    loaded: { ...LIVE, everPublished: false },
                    close: true
                });
                expect(
                    inDialog(el, '[data-id="action-dialog"]').textContent
                ).toContain('First');
                expect(inDialog(el, '[data-id="action-cancel"]')).toBeNull();
                await press(el, 'action-confirm');
                expect(dialogOf(el)).toBeNull();
                expect(saveLinkName).toHaveBeenCalledTimes(1);
            });

            it('does not drop an invalid name silently on X', async () => {
                const el = await rename('Bad Name', { close: true });
                expect(
                    inDialog(el, '[data-id="action-dialog"]').textContent
                ).toContain('Link name not changed');
                expect(saveLinkName).not.toHaveBeenCalled();
            });

            it('keeps the question open to retry when the save fails', async () => {
                saveLinkName
                    .mockRejectedValueOnce({ body: { message: 'Row locked.' } })
                    .mockResolvedValueOnce(SAVED);
                const el = await rename('new-name');
                await press(el, 'action-confirm');
                expect(inDialog(el, '[role="alert"]').textContent).toBe(
                    'Row locked.'
                );
                await press(el, 'action-confirm');
                expect(dialogOf(el)).toBeNull();
            });
        });

        it('hides the short-links nudge once short links are on', async () => {
            loadStudio.mockResolvedValueOnce({
                name: 'Feedback',
                specJson: JSON.stringify(SPEC),
                stamp: 'stamp-load',
                publicPage: 'https://customer.example/site/forms',
                isPublished: true,
                isPublic: true,
                linkName: 'feedback',
                linkSuffix: '/feedback',
                shortLinks: true,
                everPublished: true
            });
            const element = await ready();
            expect(
                element.shadowRoot.querySelector('.st-share-hint')
            ).toBeNull();
        });

        it('shows the public link immediately after publishing a public draft', async () => {
            const publicPage = 'https://example.com/forms';
            const draft = {
                name: 'Public form',
                specJson: JSON.stringify(SPEC),
                draftVersionId: 'a0V2',
                versionNumber: 2,
                stamp: 'stamp-load',
                publicPage,
                isPublic: true,
                isPublished: false
            };
            loadStudio
                .mockResolvedValueOnce(draft)
                .mockResolvedValueOnce({ ...draft, isPublished: true });
            const element = await ready();
            expect(
                element.shadowRoot.querySelector('.st-share-bar')
            ).toBeNull();

            publish(element);
            await micro(30);

            const share = element.shadowRoot.querySelector('.st-share-bar');
            expect(share.querySelector('a').href).toBe(
                publicPage + '?c__formId=a0F1'
            );
            share.querySelector('lightning-button').click();
            await micro(4);
            expect(share.querySelector('[role="status"]').textContent).toBe(
                'Select and copy the public address.'
            );
            expect(share.querySelector('input[readonly]').value).toBe(
                publicPage + '?c__formId=a0F1'
            );
        });

        it('keeps the share bar hidden for a private published form', async () => {
            loadStudio.mockResolvedValue({
                specJson: JSON.stringify(SPEC),
                isPublic: false,
                isPublished: true,
                publicPage: 'https://example.com/forms'
            });
            const element = await ready();
            expect(
                element.shadowRoot.querySelector('.st-share-bar')
            ).toBeNull();
        });

        it('links to org settings when the public form page has not been set', async () => {
            const settingsUrl =
                'https://org.example.com/lightning/n/Final_Settings';
            loadStudio.mockResolvedValue({
                specJson: JSON.stringify(SPEC),
                isPublic: true,
                isPublished: true,
                settingsUrl
            });
            const element = await ready();
            const share = element.shadowRoot.querySelector('.st-share-bar');
            expect(share.textContent).toContain('set the public form page');
            expect(share.querySelector('a').href).toBe(settingsUrl);
            expect(share.querySelector('lightning-button')).toBeNull();
        });

        it('serializes saves and never acknowledges newer edits with an older response', async () => {
            const first = deferred();
            const second = deferred();
            saveDraft
                .mockReturnValueOnce(first.promise)
                .mockReturnValueOnce(second.promise);
            const element = await ready();
            edit(element, 'First');
            jest.advanceTimersByTime(900);
            edit(element, 'Latest');
            jest.advanceTimersByTime(900);
            expect(saveDraft).toHaveBeenCalledTimes(1);
            first.resolve(savedDraft('a0V2'));
            await micro(12);
            expect(saveDraft).toHaveBeenCalledTimes(2);
            expect(
                JSON.parse(saveDraft.mock.calls[1][0].specJson).submit.label
            ).toBe('Latest');
            expect(status(element)).not.toContain('All changes saved');
            second.resolve(savedDraft('a0V2'));
            await micro(12);
            expect(status(element)).toBe('✓ All changes saved');
            jest.advanceTimersByTime(2000);
            expect(saveDraft).toHaveBeenCalledTimes(2);
        });

        it('retains edits after failure and retries the latest version exactly once', async () => {
            saveDraft.mockRejectedValueOnce(new Error('offline'));
            const retry = deferred();
            saveDraft.mockReturnValueOnce(retry.promise);
            const element = await ready();
            edit(element, 'Before failure');
            jest.advanceTimersByTime(900);
            await micro(12);
            expect(status(element)).toContain('Draft couldn’t be saved');
            expect(
                element.shadowRoot
                    .querySelector('.st-saved')
                    .getAttribute('role')
            ).toBe('status');
            edit(element, 'Latest after failure');
            await micro(6);
            const retryButton = element.shadowRoot.querySelector(
                '.st-save-status .st-retry'
            );
            retryButton.click();
            retryButton.click();
            await micro(6);
            expect(saveDraft).toHaveBeenCalledTimes(2);
            expect(
                JSON.parse(saveDraft.mock.calls[1][0].specJson).submit.label
            ).toBe('Latest after failure');
            expect(
                element.shadowRoot.querySelector('c-final-design-panel').spec
                    .submit.label
            ).toBe('Latest after failure');
            retry.resolve(savedDraft('a0V2'));
            await micro(12);
            expect(status(element)).toBe('✓ All changes saved');
            jest.advanceTimersByTime(2000);
            expect(saveDraft).toHaveBeenCalledTimes(2);
        });

        it('stops after a failed in-flight save and keeps its queued edits for Retry', async () => {
            const first = deferred();
            saveDraft.mockReturnValueOnce(first.promise);
            const element = await ready();
            edit(element, 'First');
            jest.advanceTimersByTime(900);
            edit(element, 'Queued');
            first.reject(new Error('offline'));
            await micro(12);
            jest.advanceTimersByTime(2000);
            expect(saveDraft).toHaveBeenCalledTimes(1);
            element.shadowRoot
                .querySelector('.st-save-status .st-retry')
                .click();
            await micro(12);
            expect(
                JSON.parse(saveDraft.mock.calls[1][0].specJson).submit.label
            ).toBe('Queued');
            expect(status(element)).toBe('✓ All changes saved');
        });

        // review 7-5: the exact text FinalStudioController.ARCHIVED_REFUSAL sends
        const archivedRefusal = () => ({
            body: {
                message:
                    'This form was archived, so it can’t be saved or published. Restore it to keep editing.'
            }
        });

        it('switches to the archived screen when a save is refused, stops autosaving, and Restore saves the kept edits', async () => {
            saveDraft.mockRejectedValueOnce(archivedRefusal());
            restoreForm.mockReset().mockResolvedValue();
            const element = await ready();
            edit(element, 'Typed after archive');
            jest.advanceTimersByTime(900);
            await micro(12);
            expect(
                element.shadowRoot.querySelector('.st-notfound h2').textContent
            ).toContain('archived');
            expect(
                element.shadowRoot.querySelector(
                    '[data-id="archived-kept-edits"]'
                )
            ).not.toBeNull();
            // no retry loop: nothing else is sent while archived
            jest.advanceTimersByTime(5000);
            await micro(6);
            expect(saveDraft).toHaveBeenCalledTimes(1);

            element.shadowRoot
                .querySelector('[data-id="restore-form"]')
                .click();
            await micro(24);
            expect(restoreForm).toHaveBeenCalledWith({ formId: 'a0F1' });
            expect(saveDraft).toHaveBeenCalledTimes(2);
            expect(
                JSON.parse(saveDraft.mock.calls[1][0].specJson).submit.label
            ).toBe('Typed after archive');
            expect(restoreForm.mock.invocationCallOrder[0]).toBeLessThan(
                saveDraft.mock.invocationCallOrder[1]
            );
            // then the Studio reloads the (now restored) form
            expect(loadStudio).toHaveBeenCalledTimes(2);
            expect(element.shadowRoot.querySelector('.st-notfound')).toBeNull();
        });

        it('a plain save failure still shows the retry banner, not the archived screen', async () => {
            saveDraft.mockRejectedValueOnce({ body: { message: 'offline' } });
            const element = await ready();
            edit(element, 'Offline edit');
            jest.advanceTimersByTime(900);
            await micro(12);
            expect(status(element)).toContain('Draft couldn’t be saved');
            expect(element.shadowRoot.querySelector('.st-notfound')).toBeNull();
        });

        // review 7-2: the exact text FinalStudioController.STALE_REFUSAL sends
        const staleRefusal = () => ({
            body: {
                message:
                    'This form was changed in another tab. Reload to see the latest; edits made here since then weren’t saved.'
            }
        });

        it('sends the loaded stamp, then the stamp each save returns', async () => {
            const element = await ready();
            edit(element, 'One');
            jest.advanceTimersByTime(900);
            await micro(12);
            saveDraft.mockResolvedValueOnce(savedDraft('a0V2-next'));
            edit(element, 'Two');
            jest.advanceTimersByTime(900);
            await micro(12);
            edit(element, 'Three');
            jest.advanceTimersByTime(900);
            await micro(12);
            expect(saveDraft.mock.calls.map((c) => c[0].baseStamp)).toEqual([
                'stamp-load',
                'stamp-a0V2',
                'stamp-a0V2-next'
            ]);
        });

        it('a stale tab stops autosaving, says so, and Reload loads the latest', async () => {
            saveDraft.mockRejectedValueOnce(staleRefusal());
            const element = await ready();
            edit(element, 'Old tab edit');
            jest.advanceTimersByTime(900);
            await micro(12);
            expect(status(element)).toContain(
                'This form was changed in another tab'
            );
            const button = element.shadowRoot.querySelector(
                '.st-save-status .st-retry'
            );
            expect(button.textContent.trim()).toBe('Reload');
            // more typing never sends the old copy again
            edit(element, 'Still typing');
            jest.advanceTimersByTime(5000);
            await micro(6);
            expect(saveDraft).toHaveBeenCalledTimes(1);

            button.click();
            await micro(12);
            expect(loadStudio).toHaveBeenCalledTimes(2);
            expect(status(element)).toBe('✓ All changes saved');
            // the fresh load re-arms autosave with the fresh stamp
            edit(element, 'After reload');
            jest.advanceTimersByTime(900);
            await micro(12);
            expect(saveDraft).toHaveBeenCalledTimes(2);
            expect(saveDraft.mock.calls[1][0].baseStamp).toBe('stamp-load');
        });

        it('Publish saves first even with nothing pending, and a stale tab never publishes', async () => {
            saveDraft.mockRejectedValueOnce(staleRefusal());
            const element = await ready();
            publish(element);
            await micro(24);
            expect(saveDraft).toHaveBeenCalledTimes(1);
            expect(publishSpec).not.toHaveBeenCalled();
            expect(status(element)).toContain(
                'This form was changed in another tab'
            );
            expect(element.shadowRoot.textContent).not.toContain(
                'Publishing didn’t start'
            );
        });

        it('hands Publish the acknowledged stamp and opens Reload on a stale refusal', async () => {
            saveDraft.mockResolvedValueOnce({
                ...savedDraft('a0V2'),
                stamp: 'stamp-final-save'
            });
            publishSpec.mockRejectedValueOnce(staleRefusal());
            const element = await ready();
            edit(element, 'Checked draft');
            publish(element);
            await micro(30);

            const [request] = publishSpec.mock.calls[0];
            expect(request.formId).toBe('a0F1');
            expect(request.baseStamp).toBe('stamp-final-save');
            expect(JSON.parse(request.specJson).submit.label).toBe(
                'Checked draft'
            );
            expect(status(element)).toContain(
                'This form was changed in another tab'
            );
            expect(
                element.shadowRoot.querySelector('.st-publish-error')
            ).toBeNull();

            loadStudio.mockResolvedValueOnce({
                name: 'Recovery test',
                specJson: JSON.stringify({
                    ...SPEC,
                    submit: { label: 'Saved by the other editor' }
                }),
                draftVersionId: 'a0V2',
                versionNumber: 2,
                stamp: 'stamp-other-editor'
            });
            const reload = element.shadowRoot.querySelector(
                '.st-save-status .st-retry'
            );
            expect(reload.textContent.trim()).toBe('Reload');
            reload.click();
            await micro(16);
            expect(
                element.shadowRoot.querySelector('c-final-design-panel').spec
                    .submit.label
            ).toBe('Saved by the other editor');
            expect(saveDraft).toHaveBeenCalledTimes(1);
        });

        it('stops publishing the old form when its custom theme resolves after a route change', async () => {
            const theme = deferred();
            getCustomTheme.mockReturnValueOnce(theme.promise);
            loadStudio.mockResolvedValueOnce({
                name: 'Custom theme form',
                specJson: JSON.stringify({
                    ...SPEC,
                    theme: { source: 'custom', name: 'theme-id' }
                }),
                draftVersionId: 'a0V2',
                versionNumber: 2,
                stamp: 'stamp-load'
            });
            const element = await ready();
            publish(element);
            await micro(20);
            expect(getCustomTheme).toHaveBeenCalledWith({
                themeId: 'theme-id'
            });

            CurrentPageReference.emit({ state: { c__formId: 'a0F2' } });
            await micro(16);
            theme.resolve('{}');
            await micro(16);
            expect(loadStudio).toHaveBeenLastCalledWith({ formId: 'a0F2' });
            expect(publishSpec).not.toHaveBeenCalled();
        });

        it('switches to the archived screen when Publish is refused as archived', async () => {
            publishSpec.mockReset().mockRejectedValue(archivedRefusal());
            const element = await ready();
            publish(element);
            await micro(24);
            expect(publishSpec).toHaveBeenCalledTimes(1);
            expect(discardDraft).not.toHaveBeenCalled();
            expect(
                element.shadowRoot.querySelector('.st-notfound h2').textContent
            ).toContain('archived');
        });

        it('waits for the current and queued saves before publishing, then reloads without deleting the draft', async () => {
            const first = deferred();
            const second = deferred();
            saveDraft
                .mockReturnValueOnce(first.promise)
                .mockReturnValueOnce(second.promise);
            const element = await ready();
            edit(element, 'First');
            jest.advanceTimersByTime(900);
            edit(element, 'Latest');
            publish(element);
            await micro(12);
            expect(publishSpec).not.toHaveBeenCalled();
            expect(
                element.shadowRoot
                    .querySelector('.st-body')
                    .hasAttribute('inert')
            ).toBe(true);
            expect(element.shadowRoot.querySelector('.st-undo').disabled).toBe(
                true
            );
            first.resolve(savedDraft('a0V2'));
            await micro(12);
            expect(publishSpec).not.toHaveBeenCalled();
            second.resolve(savedDraft('a0V2'));
            await micro(24);
            expect(publishSpec).toHaveBeenCalledTimes(1);
            expect(
                JSON.parse(publishSpec.mock.calls[0][0].specJson).submit.label
            ).toBe('Latest');
            // publish promotes the draft row itself (review 7-1)
            expect(discardDraft).not.toHaveBeenCalled();
            expect(loadStudio.mock.invocationCallOrder[1]).toBeGreaterThan(
                publishSpec.mock.invocationCallOrder[0]
            );
            expect(
                element.shadowRoot
                    .querySelector('.st-body')
                    .hasAttribute('inert')
            ).toBe(false);
        });

        it('keeps publish failure separate from saved status and retries with confirmation', async () => {
            publishSpec.mockRejectedValueOnce(new Error('publish refused'));
            const element = await ready();
            publish(element);
            await micro(24);
            expect(status(element)).toBe('✓ All changes saved');
            expect(
                element.shadowRoot.querySelector('.st-publish-error')
                    .textContent
            ).toContain('Publishing failed');
            expect(discardDraft).not.toHaveBeenCalled();
            edit(element, 'Changed after publish failure');
            expect(
                element.shadowRoot
                    .querySelector('.st-body')
                    .hasAttribute('inert')
            ).toBe(false);
            element.shadowRoot
                .querySelector('.st-publish-error .st-retry')
                .click();
            await micro(24);
            expect(FinalPublishDialog.open).toHaveBeenCalledTimes(2);
            expect(publishSpec).toHaveBeenCalledTimes(2);
            expect(
                JSON.parse(publishSpec.mock.calls[1][0].specJson).submit.label
            ).toBe('Changed after publish failure');
            expect(
                element.shadowRoot.querySelector('.st-publish-error')
            ).toBeNull();
        });

        it('does not publish or discard anything when the draft save fails', async () => {
            saveDraft.mockRejectedValueOnce(new Error('offline'));
            const element = await ready();
            edit(element, 'Keep this');
            publish(element);
            await micro(24);
            expect(status(element)).toContain('Draft couldn’t be saved');
            expect(
                element.shadowRoot.querySelector('.st-publish-error')
                    .textContent
            ).toContain('Publishing didn’t start');
            expect(publishSpec).not.toHaveBeenCalled();
            expect(discardDraft).not.toHaveBeenCalled();
            element.shadowRoot
                .querySelector('.st-save-status .st-retry')
                .click();
            await micro(12);
            expect(status(element)).toBe('✓ All changes saved');
            expect(publishSpec).not.toHaveBeenCalled();
        });

        it('a reload failure after publish never publishes a second version', async () => {
            const element = await ready();
            loadStudio.mockRejectedValueOnce(new Error('offline'));
            publish(element);
            await micro(24);
            expect(publishSpec).toHaveBeenCalledTimes(1);
            expect(discardDraft).not.toHaveBeenCalled();
            expect(
                element.shadowRoot.querySelector('.st-notfound')
            ).not.toBeNull();
        });

        // Publish always asks the same way. Switching dialogs by warning
        // count would move the buttons and change the wording out from under
        // an author between two publishes of the same form.
        it('uses the publish dialog even when there is nothing to report', async () => {
            const element = await ready();
            publish(element);
            await micro(12);

            expect(FinalPublishDialog.open).toHaveBeenCalledTimes(1);
            expect(LightningConfirm.open).not.toHaveBeenCalled();
            const opened = FinalPublishDialog.open.mock.calls[0][0];
            expect(opened.label).toBe('Publish form');
            expect(opened.warnings).toEqual([]);
        });

        it('rechecks an edit made while publish warnings are pending', async () => {
            const first = deferred();
            publishWarnings
                .mockReturnValueOnce(first.promise)
                .mockResolvedValueOnce({
                    warnings: ['New warning']
                });
            const element = await ready();
            publish(element);
            await micro(4);
            edit(element, 'Edited during check');
            first.resolve({ warnings: [] });
            await micro(30);
            expect(publishWarnings).toHaveBeenCalledTimes(2);
            expect(FinalPublishDialog.open).toHaveBeenCalledTimes(1);
            expect(FinalPublishDialog.open.mock.calls[0][0].warnings).toEqual([
                'New warning'
            ]);
            expect(
                JSON.parse(publishSpec.mock.calls[0][0].specJson).submit.label
            ).toBe('Edited during check');
        });

        it('Publish later leaves a failed autosave visible for retry', async () => {
            const element = await ready();
            saveDraft.mockRejectedValueOnce(new Error('offline'));
            edit(element, 'Still unsaved');
            jest.advanceTimersByTime(900);
            await micro(12);
            expect(status(element)).toContain('Draft couldn’t be saved');
            publishWarnings.mockResolvedValueOnce({ recentActivity: true });
            FinalPublishDialog.open.mockResolvedValueOnce(false);
            publish(element);
            await micro(12);
            expect(FinalPublishDialog.open).toHaveBeenCalled();
            expect(status(element)).toContain('Draft couldn’t be saved');
            expect(
                element.shadowRoot.querySelector('.st-save-status .st-retry')
            ).not.toBeNull();
            expect(publishSpec).not.toHaveBeenCalled();
        });

        it('checks activity again when the author returns after choosing Publish later', async () => {
            const element = await ready();
            publishWarnings
                .mockResolvedValueOnce({
                    recentActivity: true,
                    lastActivityMinutes: 4,
                    fillingMinutes: 2
                })
                .mockResolvedValueOnce({ recentActivity: false });
            FinalPublishDialog.open
                .mockResolvedValueOnce(false)
                .mockResolvedValueOnce(true);
            publish(element);
            await micro(12);
            expect(FinalPublishDialog.open.mock.calls[0][0]).toMatchObject({
                recentActivity: true,
                lastActivityMinutes: 4,
                fillingMinutes: 2,
                republishing: true,
                label: 'Publish anyway?'
            });
            expect(publishSpec).not.toHaveBeenCalled();
            publish(element);
            await micro(15);
            expect(publishWarnings).toHaveBeenCalledTimes(2);
            expect(
                FinalPublishDialog.open.mock.calls[1][0].recentActivity
            ).toBe(false);
            expect(publishSpec).toHaveBeenCalledTimes(1);
        });

        it('hands consequences to the dialog that can list them', async () => {
            publishWarnings.mockResolvedValue({
                blockers: [],
                warnings: [
                    'You are removing "Phone number", which already has answers.',
                    '"File Upload" cannot take files from people who are not signed in: file uploads are switched off.'
                ]
            });
            const element = await ready();
            publish(element);
            await micro(12);

            expect(FinalPublishDialog.open).toHaveBeenCalledTimes(1);
            expect(LightningConfirm.open).not.toHaveBeenCalled();
            const opened = FinalPublishDialog.open.mock.calls[0][0];
            expect(opened.label).toBe('Publish anyway?');
            expect(opened.warnings).toHaveLength(2);
            // the warnings travel as a LIST, not pre-joined into a sentence
            expect(Array.isArray(opened.warnings)).toBe(true);
            expect(publishSpec).toHaveBeenCalledTimes(1);
        });

        it('passes blockers to the dialog', async () => {
            publishWarnings.mockResolvedValue({
                blockers: ['Step 1 (Contact) has no operation.'],
                warnings: []
            });
            const element = await ready();
            publish(element);
            await micro(12);

            const opened = FinalPublishDialog.open.mock.calls[0][0];
            expect(opened.label).toBe('Can’t publish yet');
            expect(opened.blockers).toEqual([
                'Step 1 (Contact) has no operation.'
            ]);
        });

        it('publishes nothing when the consequences dialog is cancelled', async () => {
            publishWarnings.mockResolvedValue({
                blockers: [],
                warnings: ['a consequence']
            });
            FinalPublishDialog.open.mockResolvedValue(false);
            const element = await ready();
            publish(element);
            await micro(12);

            expect(publishSpec).not.toHaveBeenCalled();
        });

        it('Go there publishes nothing and opens that mapping step', async () => {
            publishWarnings.mockResolvedValue({
                blockers: ['x'],
                warnings: [],
                items: [
                    {
                        severity: 'blocker',
                        area: 'data',
                        actionId: 'act_2',
                        text: 'x'
                    }
                ]
            });
            FinalPublishDialog.open.mockResolvedValue({
                goTo: { mode: 'data', actionId: 'act_2' }
            });
            // Mapping exists on a Freeform only
            const spec = JSON.parse(JSON.stringify(SPEC));
            spec.form = { id: 'a0F1', name: 'Mapped', type: 'freeform' };
            loadStudio.mockResolvedValue({
                name: 'Mapped',
                specJson: JSON.stringify(spec),
                draftVersionId: 'a0V1',
                versionNumber: 2,
                activeVersionNumber: 1
            });
            const element = await ready();
            publish(element);
            await micro(12);

            expect(FinalPublishDialog.open.mock.calls[0][0].items).toHaveLength(
                1
            );
            expect(publishSpec).not.toHaveBeenCalled();
            // Build, with the Mapping dialog open at that step
            const dialog = element.shadowRoot.querySelector(
                'c-final-studio-dialog'
            );
            expect(dialog).toBeTruthy();
            const editor = element.shadowRoot.querySelector(
                'c-final-mapping-editor'
            );
            expect(editor.focusAction.actionId).toBe('act_2');
        });

        it('still publishes when the warnings call fails', async () => {
            // a courtesy that cannot be computed must not block the act
            publishWarnings.mockRejectedValue(new Error('no class access'));
            const element = await ready();
            publish(element);
            await micro(12);

            expect(FinalPublishDialog.open).toHaveBeenCalledTimes(1);
            expect(publishSpec).toHaveBeenCalledTimes(1);
        });

        it('does not publish when confirmation is cancelled', async () => {
            FinalPublishDialog.open.mockResolvedValue(false);
            const element = await ready();
            publish(element);
            await micro(12);
            expect(publishSpec).not.toHaveBeenCalled();
            expect(
                element.shadowRoot.querySelector('.st-bar > .st-primary')
                    .disabled
            ).toBe(false);
        });

        it.each(['resolve', 'reject'])(
            'the next form loads only after the old save settles with %s (7-8)',
            async (outcome) => {
                const oldSave = deferred();
                saveDraft.mockReturnValueOnce(oldSave.promise);
                const element = await ready();
                edit(element, 'Old form');
                jest.advanceTimersByTime(900);
                CurrentPageReference.emit({ state: { c__formId: 'a0F2' } });
                await micro(12);
                expect(loadStudio).toHaveBeenCalledTimes(1); // still on A
                if (outcome === 'resolve')
                    oldSave.resolve(savedDraft('oldDraftId'));
                else oldSave.reject(new Error('Old form failed'));
                await micro(12);
                expect(loadStudio.mock.calls.at(-1)[0].formId).toBe('a0F2');
                edit(element, 'New form');
                await micro(4);
                expect(status(element)).toBe('Unsaved changes');
                jest.advanceTimersByTime(900);
                await micro(12);
                expect(saveDraft.mock.calls[1][0].formId).toBe('a0F2');
                expect(status(element)).toBe('✓ All changes saved');
            }
        );

        it('saves edits made during a history read before showing the version', async () => {
            const element = await ready();
            const pending = deferred();
            const write = deferred();
            getSpec.mockReturnValueOnce(pending.promise);
            saveDraft.mockReturnValueOnce(write.promise);
            const picker = element.shadowRoot.querySelector('.st-verselect');
            picker.value = 'a0V1';
            picker.dispatchEvent(new Event('change'));
            edit(element, 'Edited during load');
            await micro(12);
            expect(picker.value).toBe('a0V2');
            expect(status(element)).toBe('Unsaved changes');
            pending.resolve(JSON.stringify(SPEC));
            await micro(12);
            expect(picker.value).toBe('a0V2');
            expect(
                JSON.parse(saveDraft.mock.calls[0][0].specJson).submit.label
            ).toBe('Edited during load');
            write.resolve(savedDraft('a0V2'));
            await micro(12);
            expect(picker.value).toBe('a0V1');
            expect(
                element.shadowRoot.querySelector('c-final-design-panel')
            ).toBeNull();
        });

        it('disables both Retry save controls during an object write', async () => {
            const spec = { ...SPEC, form: { ...SPEC.form, type: 'survey' } };
            loadStudio.mockResolvedValueOnce({
                name: 'Survey',
                specJson: JSON.stringify(spec),
                draftVersionId: 'a0V2',
                versionNumber: 2
            });
            const element = await ready();
            saveDraft.mockRejectedValueOnce(
                new Error('temporary save failure')
            );
            const edited = { ...spec, submit: { label: 'Retry me' } };
            element.shadowRoot
                .querySelector('c-final-design-panel')
                .dispatchEvent(
                    new CustomEvent('specchange', { detail: { spec: edited } })
                );
            jest.advanceTimersByTime(900);
            await micro(12);
            const retry = element.shadowRoot.querySelector(
                '.st-save-status .st-retry'
            );
            expect(retry.disabled).toBe(false);
            element.shadowRoot
                .querySelector('[data-id="settings-trigger"]')
                .click();
            await micro(4);
            element.shadowRoot
                .querySelector('[data-section="connection"]')
                .click();
            await micro(4);
            const panel = element.shadowRoot.querySelector(
                'c-final-studio-settings-panel'
            );
            describeFieldsForRules.mockResolvedValueOnce([]);
            const write = deferred();
            setContextObject.mockReturnValueOnce(write.promise);
            panel.dispatchEvent(
                new CustomEvent('objectpick', {
                    detail: { objectApi: 'Contact' }
                })
            );
            await micro(12);
            expect(setContextObject).toHaveBeenCalledTimes(1);
            expect(
                element.shadowRoot.querySelector(
                    '[data-id="drawer-retry-save"]'
                ).disabled
            ).toBe(true);
            element.shadowRoot
                .querySelector('[data-id="settings-close"]')
                .click();
            await micro(4);
            expect(retry.disabled).toBe(true);
            retry.click();
            expect(saveDraft).toHaveBeenCalledTimes(1);
            write.resolve();
            await micro(12);
            expect(retry.disabled).toBe(false);
            retry.click();
            await micro(12);
            expect(saveDraft).toHaveBeenCalledTimes(2);
            expect(status(element)).toContain('All changes saved');
        });

        it('keeps the editable draft visible when saving before a history switch fails', async () => {
            saveDraft.mockRejectedValueOnce(new Error('offline'));
            const element = await ready();
            edit(element, 'Keep this draft');
            const picker = element.shadowRoot.querySelector('.st-verselect');
            picker.value = 'a0V1';
            picker.dispatchEvent(new Event('change'));
            await micro(24);
            expect(getSpec).not.toHaveBeenCalled();
            expect(
                element.shadowRoot.querySelector('c-final-design-panel')
            ).not.toBeNull();
            expect(status(element)).toContain('Draft couldn’t be saved');
        });

        describe('Back to forms (Studio UX plan, Task 6)', () => {
            const exitButton = (element) =>
                element.shadowRoot.querySelector('.st-bar .st-exit');
            const FORMS_URL =
                'https://org.my.salesforce.com/lightning/n/Final_Forms';

            it('is labelled "← Back to forms"', async () => {
                const element = await ready();
                expect(exitButton(element).textContent.trim()).toBe(
                    '← Back to forms'
                );
            });

            it('a clean draft leaves at once without a save request', async () => {
                const element = await ready();
                exitButton(element).click();
                await micro(12);
                expect(saveDraft).not.toHaveBeenCalled();
                expect(NAVIGATE.map((n) => n.attributes.apiName)).toEqual([
                    'Final_Forms'
                ]);
            });

            it('an edit inside the autosave debounce window is saved first, then it leaves', async () => {
                const pending = deferred();
                saveDraft.mockReturnValueOnce(pending.promise);
                const element = await ready();
                edit(element, 'Just typed');
                exitButton(element).click();
                await micro(12);

                expect(saveDraft).toHaveBeenCalledTimes(1);
                expect(
                    JSON.parse(saveDraft.mock.calls[0][0].specJson).submit.label
                ).toBe('Just typed');
                expect(NAVIGATE).toHaveLength(0); // still waiting for the save
                pending.resolve(savedDraft('a0V2'));
                await micro(12);
                expect(NAVIGATE).toHaveLength(1);
                expect(saveDraft).toHaveBeenCalledTimes(1);
            });

            it('joins a save that is already in flight instead of starting another', async () => {
                const first = deferred();
                saveDraft.mockReturnValueOnce(first.promise);
                const element = await ready();
                edit(element, 'In flight');
                jest.advanceTimersByTime(900);
                expect(saveDraft).toHaveBeenCalledTimes(1);

                exitButton(element).click();
                await micro(12);
                expect(saveDraft).toHaveBeenCalledTimes(1);
                expect(NAVIGATE).toHaveLength(0);
                first.resolve(savedDraft('a0V2'));
                await micro(12);
                expect(NAVIGATE).toHaveLength(1);
            });

            it('an edit that lands while the exit save runs is saved too, never dropped', async () => {
                const first = deferred();
                const second = deferred();
                saveDraft
                    .mockReturnValueOnce(first.promise)
                    .mockReturnValueOnce(second.promise);
                const element = await ready();
                edit(element, 'First');
                exitButton(element).click();
                await micro(12);

                edit(element, 'Late'); // mid-save: must still be recorded
                first.resolve(savedDraft('a0V2'));
                await micro(12);
                expect(saveDraft).toHaveBeenCalledTimes(2);
                expect(
                    JSON.parse(saveDraft.mock.calls[1][0].specJson).submit.label
                ).toBe('Late');
                expect(NAVIGATE).toHaveLength(0);
                second.resolve(savedDraft('a0V2'));
                await micro(12);
                expect(NAVIGATE).toHaveLength(1);
            });

            it('a failed save keeps the editor open, unlocks everything and can be retried', async () => {
                saveDraft.mockRejectedValueOnce(new Error('offline'));
                const element = await ready();
                edit(element, 'Keep me');
                exitButton(element).click();
                await micro(12);

                expect(NAVIGATE).toHaveLength(0);
                expect(status(element)).toContain('Draft couldn’t be saved');
                expect(exitButton(element).disabled).toBe(false);
                for (const mode of element.shadowRoot.querySelectorAll(
                    '.st-mode'
                )) {
                    expect(mode.disabled).toBe(false);
                }
                expect(
                    element.shadowRoot
                        .querySelector('.st-body')
                        .hasAttribute('inert')
                ).toBe(false);

                element.shadowRoot
                    .querySelector('.st-save-status .st-retry')
                    .click();
                await micro(12);
                expect(status(element)).toBe('✓ All changes saved');
                exitButton(element).click();
                await micro(12);
                expect(NAVIGATE).toHaveLength(1);
            });

            it('locks the conflicting controls while it saves and ignores a second click', async () => {
                const pending = deferred();
                saveDraft.mockReturnValueOnce(pending.promise);
                const element = await ready();
                edit(element, 'Saving');
                exitButton(element).click();
                await micro(6);

                const root = element.shadowRoot;
                expect(exitButton(element).disabled).toBe(true);
                for (const mode of root.querySelectorAll('.st-mode')) {
                    expect(mode.disabled).toBe(true);
                }
                expect(root.querySelector('.st-verselect').disabled).toBe(true);
                expect(
                    root.querySelector('[data-id="settings-trigger"]').disabled
                ).toBe(true);
                expect(
                    root.querySelector('[data-id="actions-trigger"]').disabled
                ).toBe(true);
                expect(
                    root.querySelector('.st-bar > .st-primary').disabled
                ).toBe(true);
                expect(root.querySelector('.st-undo').disabled).toBe(true);
                expect(
                    root.querySelector('.st-body').hasAttribute('inert')
                ).toBe(true);

                exitButton(element).click();
                pending.resolve(savedDraft('a0V2'));
                await micro(12);
                expect(saveDraft).toHaveBeenCalledTimes(1);
                expect(NAVIGATE).toHaveLength(1);
            });

            it('a different form loading meanwhile means the old exit never navigates', async () => {
                const pending = deferred();
                saveDraft.mockReturnValueOnce(pending.promise);
                const element = await ready();
                edit(element, 'Old form');
                exitButton(element).click();
                await micro(6);

                CurrentPageReference.emit({ state: { c__formId: 'a0F2' } });
                await micro(12);
                pending.resolve(savedDraft('oldDraftId'));
                await micro(12);
                expect(NAVIGATE).toHaveLength(0);
                expect(exitButton(element).disabled).toBe(false);
            });

            it('read-only history leaves without saving', async () => {
                getSpec.mockResolvedValue(JSON.stringify(SPEC));
                const element = await ready();
                const picker =
                    element.shadowRoot.querySelector('.st-verselect');
                picker.value = 'a0V1';
                picker.dispatchEvent(new Event('change'));
                await micro(24);
                expect(
                    element.shadowRoot.querySelector('.st-robadge')
                ).not.toBeNull();

                exitButton(element).click();
                await micro(12);
                expect(saveDraft).not.toHaveBeenCalled();
                expect(NAVIGATE).toHaveLength(1);
            });

            it('Lightning: the lock clears after navigating, since the page instance can be reused', async () => {
                const element = await ready();
                exitButton(element).click();
                await micro(12);
                expect(NAVIGATE).toHaveLength(1);
                expect(exitButton(element).disabled).toBe(false);
            });

            it('Visualforce: the lock holds until the page unloads and clears if it is restored from the back/forward cache', async () => {
                const orig = window.location;
                const assign = jest.fn();
                delete window.location;
                window.location = { assign };
                try {
                    const element = await ready();
                    element.exitUrl = FORMS_URL;
                    await micro(2);
                    exitButton(element).click();
                    await micro(12);
                    expect(assign).toHaveBeenCalledWith(FORMS_URL);
                    expect(exitButton(element).disabled).toBe(true);

                    const restored = new Event('pageshow');
                    restored.persisted = true;
                    window.dispatchEvent(restored);
                    await micro(4);
                    expect(exitButton(element).disabled).toBe(false);
                } finally {
                    window.location = orig;
                }
            });
        });
    });

    it('blocks archived Studio editing and restores as a draft', async () => {
        loadStudio
            .mockResolvedValueOnce({
                name: 'Archived survey',
                isArchived: true
            })
            .mockResolvedValueOnce({
                name: 'Archived survey',
                isArchived: false,
                specJson: JSON.stringify(SPEC),
                draftVersionId: 'a0V1',
                versionNumber: 1,
                activeVersionNumber: 1
            });
        listVersions.mockResolvedValue([]);
        restoreForm.mockResolvedValue();
        const element = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(4);
        expect(
            element.shadowRoot.querySelector('.st-notfound h2').textContent
        ).toContain('archived');
        expect(
            element.shadowRoot.querySelector('[data-id="actions-trigger"]')
        ).toBeNull();
        element.shadowRoot.querySelector('[data-id="restore-form"]').click();
        await micro(6);
        expect(restoreForm).toHaveBeenCalledWith({ formId: 'a0F1' });
        expect(
            element.shadowRoot.querySelector('[data-id="actions-trigger"]')
        ).not.toBeNull();
    });
});

describe('Mapping in the Build rail (no Data tab)', () => {
    async function open(type, mapping) {
        const spec = JSON.parse(JSON.stringify(SPEC));
        spec.form = { id: 'a0F1', name: 'Mapped', type };
        if (mapping) spec.mapping = mapping;
        loadStudio.mockResolvedValue({
            name: 'Mapped',
            specJson: JSON.stringify(spec),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await flush();
        // the rail lives on Build
        const build = [...el.shadowRoot.querySelectorAll('.st-mode')].find(
            (b) => b.textContent.trim() === 'Build'
        );
        build.click();
        await flush();
        return el;
    }
    const modes = (el) => [...el.shadowRoot.querySelectorAll('.st-mode')];
    const palette = (el) =>
        el.shadowRoot.querySelector('c-final-field-palette');
    const dialog = (el) => el.shadowRoot.querySelector('c-final-studio-dialog');
    const editor = (el) =>
        el.shadowRoot.querySelector('c-final-mapping-editor');
    const openMapping = async (el) => {
        palette(el).dispatchEvent(
            new CustomEvent('openmapping', { detail: { target: null } })
        );
        await flush();
    };

    it.each(['freeform', 'form'])('has no Data button (%s)', async (type) => {
        const el = await open(type);
        expect(modes(el).map((b) => b.textContent.trim())).toEqual([
            'Build',
            'Design',
            'Translate'
        ]);
    });

    it('opens the mapping screen in a window-filling dialog, on a copy', async () => {
        const el = await open('freeform');
        await openMapping(el);
        expect(dialog(el).size).toBe('full');
        expect(dialog(el).dirty).toBe(false);
        expect(editor(el).spec.form.name).toBe('Mapped');
        // the editor keeps the context the Data tab gave it
        expect(editor(el).isPublic).toBe(false);
        expect(editor(el).readOnly).toBe(false);
    });

    it.each(['freeform', 'survey'])(
        'opens ordered actions and types from the Apex mapping authoring action (%s)',
        async (kind) => {
            const actions = [
                {
                    id: 'act_first',
                    object: 'Contact',
                    operation: 'findOrCreate',
                    match: {
                        onMatch: 'update',
                        filterMode: 'rows',
                        filter: {
                            logic: 'all',
                            rows: [
                                {
                                    fieldPath: 'Email',
                                    operator: 'eq',
                                    value: '$field.el_email'
                                }
                            ]
                        }
                    },
                    fields: [
                        {
                            field: 'LastName',
                            source: { kind: 'literal', value: 'Sample' },
                            writeOnMatch: true
                        }
                    ]
                },
                {
                    id: 'act_followup',
                    object: 'Contact',
                    operation: 'create',
                    fields: [
                        {
                            field: 'ReportsToId',
                            source: {
                                kind: 'recordRef',
                                ref: 'action:act_first'
                            }
                        }
                    ]
                }
            ];
            const el = await open(kind, { actions });
            try {
                await openMapping(el);
                expect(editor(el).spec.mapping.actions).toEqual(actions);
            } finally {
                el.remove();
            }
        }
    );

    it('Cancel leaves the form as it was', async () => {
        const el = await open('freeform');
        await openMapping(el);
        const changed = JSON.parse(JSON.stringify(editor(el).spec));
        changed.mapping = { actions: [{ id: 'act_x', object: 'Contact' }] };
        editor(el).dispatchEvent(
            new CustomEvent('specchange', { detail: { spec: changed } })
        );
        await flush();
        expect(dialog(el).dirty).toBe(true);
        dialog(el).dispatchEvent(new CustomEvent('dismiss'));
        await flush();
        expect(dialog(el)).toBeNull();
        await openMapping(el);
        expect(editor(el).spec.mapping).toBeUndefined();
    });

    it('Done makes the draft the form', async () => {
        const el = await open('freeform');
        await openMapping(el);
        const changed = JSON.parse(JSON.stringify(editor(el).spec));
        changed.mapping = { actions: [{ id: 'act_x', object: 'Contact' }] };
        editor(el).dispatchEvent(
            new CustomEvent('specchange', { detail: { spec: changed } })
        );
        await flush();
        dialog(el).dispatchEvent(new CustomEvent('confirm'));
        await flush();
        expect(dialog(el)).toBeNull();
        await openMapping(el);
        expect(editor(el).spec.mapping.actions[0].id).toBe('act_x');
    });

    it('an Autofill rule opens in a large dialog; Apply waits for its problems', async () => {
        const el = await open('freeform');
        palette(el).dispatchEvent(
            new CustomEvent('editautofillrule', { detail: { rule: null } })
        );
        await flush();
        const d = el.shadowRoot.querySelector('c-final-studio-dialog');
        expect(d.size).toBe('large');
        expect(d.confirmLabel).toBe('Apply');
        expect(
            el.shadowRoot.querySelector('c-final-autofill-rule-editor').formType
        ).toBe('freeform');
        // a new rule has no object yet: Apply keeps the dialog open
        d.dispatchEvent(new CustomEvent('confirm'));
        await flush();
        expect(
            el.shadowRoot.querySelector('c-final-studio-dialog')
        ).toBeTruthy();
        d.dispatchEvent(new CustomEvent('dismiss'));
        await flush();
        expect(el.shadowRoot.querySelector('c-final-studio-dialog')).toBeNull();
    });

    it.each(['form', 'survey'])(
        'a %s rule opens in the same dialog (IMPL_PLAN_F2_AUTOFILL 8)',
        async (formType) => {
            const el = await open(formType);
            palette(el).dispatchEvent(
                new CustomEvent('editautofillrule', { detail: { rule: null } })
            );
            await flush();
            expect(
                el.shadowRoot.querySelector('c-final-autofill-rule-editor')
                    .formType
            ).toBe(formType);
        }
    );

    it('never opens on a Form', async () => {
        const el = await open('form');
        await openMapping(el);
        expect(dialog(el)).toBeNull();
    });
});

describe('Validation rule ids on load', () => {
    afterEach(() => {
        jest.useRealTimers();
    });

    it('gives id-less rules ids, renames msg:<index> keys, and saves them on the next edit', async () => {
        jest.useFakeTimers();
        const spec = JSON.parse(JSON.stringify(SPEC));
        spec.pages = [
            {
                id: 'pg1',
                name: 'One',
                sections: [
                    {
                        id: 'sec1',
                        elements: [
                            {
                                id: 'q1',
                                type: 'field',
                                label: 'Email',
                                validation: [
                                    { type: 'required', message: 'Need it' },
                                    { type: 'pattern', message: 'Bad shape' }
                                ]
                            }
                        ]
                    }
                ]
            }
        ];
        spec.languages = { default: 'en_US', available: ['en_US', 'fr'] };
        spec.translations = {
            fr: { 'el:q1.msg:0': 'Requis', 'el:q1.msg:1': 'Mauvais' }
        };
        spec.translationSources = { fr: { 'el:q1.msg:1': 'abcd1234' } };
        loadStudio.mockResolvedValue({
            name: 'Ids',
            specJson: JSON.stringify(spec),
            draftVersionId: 'a0V1',
            versionNumber: 1
        });
        listVersions.mockResolvedValue([]);
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(40);

        const panel = el.shadowRoot.querySelector('c-final-design-panel');
        const edited = JSON.parse(JSON.stringify(panel.spec));
        edited.submit.label = 'Send';
        panel.dispatchEvent(
            new CustomEvent('specchange', { detail: { spec: edited } })
        );
        jest.advanceTimersByTime(1000);
        const saved = JSON.parse(saveDraft.mock.calls.at(-1)[0].specJson);
        const rules = saved.pages[0].sections[0].elements[0].validation;
        expect(rules[0].id).toMatch(/^vr_[0-9a-z]{8}$/);
        expect(rules[1].id).toMatch(/^vr_[0-9a-z]{8}$/);
        expect(rules[0].id).not.toBe(rules[1].id);
        expect(saved.translations.fr).toEqual({
            [`el:q1.msg:${rules[0].id}`]: 'Requis',
            [`el:q1.msg:${rules[1].id}`]: 'Mauvais'
        });
        expect(saved.translationSources.fr).toEqual({
            [`el:q1.msg:${rules[1].id}`]: 'abcd1234'
        });
    });
});

describe('c-final-form-studio Translate mode', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
        jest.useRealTimers();
    });

    function translateSpec(extra = {}) {
        return {
            ...SPEC,
            languages: { default: 'en_US', available: ['en_US', 'fr'] },
            pages: [
                {
                    id: 'pg1',
                    name: 'One',
                    sections: [
                        {
                            id: 's1',
                            title: 'Details',
                            elements: [
                                { id: 'q1', type: 'field', label: 'Your name' }
                            ]
                        }
                    ]
                }
            ],
            ...extra
        };
    }

    async function open(spec) {
        jest.useFakeTimers();
        listLanguages.mockResolvedValue([{ code: 'fr', label: 'French' }]);
        loadStudio.mockResolvedValue({
            name: 'Tr',
            specJson: JSON.stringify(spec),
            draftVersionId: 'a0V1',
            versionNumber: 1
        });
        listVersions.mockResolvedValue([]);
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(40);
        el.shadowRoot.querySelector('[data-id="mode-translate"]').click();
        await micro(20);
        return el;
    }

    it('adds Translate next to Build and Design and shows the pane full width', async () => {
        const el = await open(translateSpec());
        const modes = [...el.shadowRoot.querySelectorAll('.st-mode')].map((b) =>
            b.textContent.trim()
        );
        expect(modes).toEqual(['Build', 'Design', 'Translate']);
        const pane = el.shadowRoot.querySelector('c-final-translate-pane');
        expect(pane).not.toBeNull();
        expect(pane.spec.languages.available).toEqual(['en_US', 'fr']);
        expect(
            el.shadowRoot.querySelector('c-final-builder-canvas')
        ).toBeNull();
        expect(el.shadowRoot.querySelector('c-final-design-panel')).toBeNull();
        expect(listLanguages).toHaveBeenCalledTimes(1);
        await micro(10);
        expect(pane.languages).toEqual([{ code: 'fr', label: 'French' }]);
    });

    it('a pane edit goes through the normal edit path: autosave and undo', async () => {
        const el = await open(translateSpec());
        const pane = el.shadowRoot.querySelector('c-final-translate-pane');
        const edited = JSON.parse(JSON.stringify(pane.spec));
        edited.translations = { fr: { 'el:q1.label': 'Votre nom' } };
        edited.translationSources = { fr: { 'el:q1.label': 'abcd1234' } };
        pane.dispatchEvent(
            new CustomEvent('specchange', { detail: { spec: edited } })
        );
        await micro(20);
        expect(
            el.shadowRoot.querySelector('c-final-translate-pane').spec
                .translations.fr['el:q1.label']
        ).toBe('Votre nom');
        const undo = el.shadowRoot.querySelector('.st-undo');
        expect(undo.disabled).toBe(false);
        jest.advanceTimersByTime(1000);
        await micro(30);
        expect(
            JSON.parse(saveDraft.mock.calls.at(-1)[0].specJson).translations.fr[
                'el:q1.label'
            ]
        ).toBe('Votre nom');
        undo.click();
        await micro(20);
        expect(
            el.shadowRoot.querySelector('c-final-translate-pane').spec
                .translations
        ).toBeUndefined();
    });

    it('opening Translate prunes translations of deleted texts as one undoable edit', async () => {
        const spec = translateSpec({
            translations: {
                fr: { 'el:q1.label': 'Votre nom', 'el:gone.label': 'Perdu' }
            },
            translationSources: {
                fr: { 'el:q1.label': 'abcd1234', 'el:gone.label': 'ffff0000' }
            }
        });
        const el = await open(spec);
        const pane = el.shadowRoot.querySelector('c-final-translate-pane');
        expect(Object.keys(pane.spec.translations.fr)).toEqual(['el:q1.label']);
        expect(Object.keys(pane.spec.translationSources.fr)).toEqual([
            'el:q1.label'
        ]);
        expect(el.shadowRoot.querySelector('.st-undo').disabled).toBe(false);
        el.shadowRoot.querySelector('.st-undo').click();
        await micro(20);
        expect(
            el.shadowRoot.querySelector('c-final-translate-pane').spec
                .translations.fr['el:gone.label']
        ).toBe('Perdu');
    });

    it('a clean spec is not touched when Translate opens', async () => {
        const el = await open(translateSpec());
        expect(el.shadowRoot.querySelector('.st-undo').disabled).toBe(true);
    });

    it('has no Preview button while no language is added', async () => {
        const el = await open(translateSpec({ languages: undefined }));
        expect(
            el.shadowRoot.querySelector('[data-id="preview-in-language"]')
        ).toBeNull();
    });

    it('Preview in <language> opens the expanded preview showing that language', async () => {
        const el = await open(translateSpec());
        await micro(20);
        const button = el.shadowRoot.querySelector(
            '[data-id="preview-in-language"]'
        );
        expect(button.label).toBe('Preview in French');
        button.click();
        await micro(30);
        expect(
            el.shadowRoot.querySelector('c-final-translate-pane')
        ).toBeNull();
        const stage = el.shadowRoot.querySelector('c-final-preview-stage');
        expect(stage.previewLanguage).toBe('fr');
        expect(stage.expanded).toBe(true);
        expect(
            stage.shadowRoot.querySelector('c-final-form-viewer')
                .previewLanguage
        ).toBe('fr');
        expect(
            el.shadowRoot.querySelector('[data-id="preview-in-language"]')
        ).toBeNull();
        // Collapse preview comes back to the Translate screen, language kept
        stage.dispatchEvent(
            new CustomEvent('previewexpand', { detail: { expanded: false } })
        );
        await micro(20);
        const pane = el.shadowRoot.querySelector('c-final-translate-pane');
        expect(pane).not.toBeNull();
        expect(pane.selectedLanguage).toBe('fr');
    });

    it('Build replaces the Translate screen', async () => {
        const el = await open(translateSpec());
        el.shadowRoot.querySelectorAll('.st-mode')[0].click();
        await micro(20);
        expect(
            el.shadowRoot.querySelector('c-final-translate-pane')
        ).toBeNull();
        expect(
            el.shadowRoot.querySelector('c-final-builder-canvas')
        ).not.toBeNull();
    });
});

// ---- DEFERRED 29: choice lists reach the rule editor, and gone values warn ----

// Imperative AND wired: the palette wires it, the Studio calls it.
jest.mock(
    '@salesforce/apex/FinalStudioController.describeFields',
    () => {
        const {
            createApexTestWireAdapter
        } = require('@salesforce/sfdx-lwc-jest');
        return {
            default: createApexTestWireAdapter(
                jest.fn(() => Promise.resolve([]))
            )
        };
    },
    { virtual: true }
);

describe('rule values: live choice lists (DEFERRED 29)', () => {
    const FIELDS = [
        {
            apiName: 'Tier__c',
            label: 'Tier',
            inputType: 'picklist',
            options: [
                { value: 'Gold', label: 'Gold tier' },
                { value: 'Silver', label: 'Silver tier' }
            ]
        }
    ];

    function specWith(extraRule) {
        const s = JSON.parse(JSON.stringify(SPEC));
        s.form.targetObject = 'Contact';
        s.pages = [
            {
                id: 'pg_1',
                name: 'One',
                sections: [
                    {
                        id: 'sec_1',
                        title: 'A',
                        elements: [
                            {
                                id: 'el_tier',
                                type: 'field',
                                label: 'Tier',
                                binding: {
                                    object: 'Contact',
                                    field: 'Tier__c'
                                },
                                config: {
                                    inputType: 'picklist',
                                    renderAs: 'Default',
                                    // the copy saved when the question was added
                                    schemaOptions: [
                                        { value: 'Gold', label: 'Gold' },
                                        { value: 'Bronze', label: 'Bronze' }
                                    ]
                                }
                            },
                            {
                                id: 'el_note',
                                type: 'field',
                                label: 'Note',
                                config: { inputType: 'text' },
                                visibility: extraRule
                                    ? {
                                          action: 'show',
                                          logic: 'all',
                                          rules: [extraRule]
                                      }
                                    : null
                            },
                            {
                                id: 'el_pick',
                                type: 'imageChoice',
                                label: 'Pick',
                                config: {
                                    options: [{ value: 'a', label: 'A' }]
                                }
                            }
                        ]
                    }
                ]
            },
            {
                id: 'pg_2',
                name: 'Two',
                visibility: {
                    action: 'show',
                    logic: 'all',
                    rules: [
                        {
                            source: 'el_tier',
                            operator: 'equals',
                            value: 'Bronze'
                        }
                    ]
                },
                sections: []
            }
        ];
        return s;
    }

    async function open(spec) {
        loadStudio.mockResolvedValue({
            name: 'Rules',
            objectApi: 'Contact',
            specJson: JSON.stringify(spec),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        listVersions.mockResolvedValue(VERSIONS);
        publishWarnings.mockResolvedValue({ blockers: [], warnings: [] });
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(12);
        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await Promise.resolve();
        return el;
    }

    const panelIndex = async (el) => {
        el.shadowRoot.querySelector('c-final-field-palette').dispatchEvent(
            new CustomEvent('logicjump', {
                detail: { kind: 'page', id: 'pg_2' }
            })
        );
        await Promise.resolve();
        return el.shadowRoot.querySelector('c-final-property-panel').ruleIndex;
    };

    beforeEach(() => {
        jest.useFakeTimers();
        describeFieldsForRules.mockReset().mockResolvedValue(FIELDS);
        FinalPublishDialog.open.mockReset().mockResolvedValue(false);
    });

    afterEach(async () => {
        jest.useRealTimers();
        await flush();
        describeFieldsForRules.mockReset().mockResolvedValue([]);
    });

    it('a picklist question offers Salesforce’s values as they are now, not its saved copy', async () => {
        const el = await open(specWith());
        await micro(12);
        const index = await panelIndex(el);
        expect(index.get('el_tier')).toMatchObject({
            inputType: 'picklist',
            options: [
                { value: 'Gold', label: 'Gold tier' },
                { value: 'Silver', label: 'Silver tier' }
            ],
            optionsLive: true,
            multi: false
        });
        // one describe for the object, however many questions
        expect(
            describeFieldsForRules.mock.calls.filter(
                ([args]) => args && args.objectApi === 'Contact'
            ).length
        ).toBeGreaterThanOrEqual(1);
    });

    it('until Salesforce answers it offers the saved copy, marked not live', async () => {
        describeFieldsForRules
            .mockReset()
            .mockReturnValue(new Promise(() => {}));
        const el = await open(specWith());
        await micro(12);
        const index = await panelIndex(el);
        expect(index.get('el_tier')).toMatchObject({
            options: [
                { value: 'Gold', label: 'Gold' },
                { value: 'Bronze', label: 'Bronze' }
            ],
            optionsLive: false
        });
    });

    it('a failed describe leaves the saved copy, still never called out of date', async () => {
        describeFieldsForRules
            .mockReset()
            .mockRejectedValue(new Error('no access'));
        const el = await open(specWith());
        await micro(12);
        const index = await panelIndex(el);
        expect(index.get('el_tier').optionsLive).toBe(false);
    });

    it('a text question has no list; a choice question carries its own', async () => {
        const el = await open(specWith());
        await micro(12);
        const index = await panelIndex(el);
        expect(index.get('el_note').options).toBeUndefined();
        expect(index.get('el_pick')).toMatchObject({
            options: [{ value: 'a', label: 'A' }],
            optionsLive: true
        });
    });

    it('publish warns, without blocking, about a value its question no longer offers', async () => {
        const el = await open(
            specWith({ source: 'el_tier', operator: 'equals', value: 'Bronze' })
        );
        await micro(12);
        el.shadowRoot.querySelector('.st-bar > .st-primary').click();
        await micro(12);

        const opened = FinalPublishDialog.open.mock.calls[0][0];
        expect(opened.blockers).toEqual([]);
        expect(opened.label).toBe('Publish anyway?');
        const texts = opened.items.map((i) => i.text);
        expect(texts).toContain(
            'Its visibility rule: condition 1 checks for “Bronze”, which “Tier” no longer offers, so it can never match.'
        );
        expect(texts).toContain(
            'The visibility rule on the page “Two”: condition 1 checks for “Bronze”, which “Tier” no longer offers, so it can never match.'
        );
        const onNote = opened.items.find((i) => i.elementId === 'el_note');
        expect(onNote).toMatchObject({
            severity: 'warning',
            area: 'build',
            elementLabel: 'Note'
        });
        // the plain sentences travel too
        expect(opened.warnings).toHaveLength(2);
    });

    it('publish stays quiet when every rule value is still offered', async () => {
        const spec = specWith({
            source: 'el_tier',
            operator: 'equals',
            value: 'Gold'
        });
        spec.pages[1].visibility.rules[0].value = 'Silver';
        const el = await open(spec);
        await micro(12);
        el.shadowRoot.querySelector('.st-bar > .st-primary').click();
        await micro(12);
        const opened = FinalPublishDialog.open.mock.calls[0][0];
        expect(opened.warnings).toEqual([]);
        expect(opened.label).toBe('Publish form');
    });

    it('the server’s own warnings stay alongside it', async () => {
        publishWarnings.mockReset();
        const el = await open(
            specWith({ source: 'el_tier', operator: 'equals', value: 'Bronze' })
        );
        publishWarnings.mockResolvedValue({
            blockers: [],
            warnings: ['You are removing "Phone".']
        });
        await micro(12);
        el.shadowRoot.querySelector('.st-bar > .st-primary').click();
        await micro(12);
        const opened = FinalPublishDialog.open.mock.calls[0][0];
        expect(opened.warnings[0]).toBe('You are removing "Phone".');
        expect(opened.items[0]).toMatchObject({
            severity: 'warning',
            text: 'You are removing "Phone".'
        });
        expect(opened.items).toHaveLength(3);
    });
});

describe('c-final-form-studio narrow Editor / Preview tabs (DEFERRED 49)', () => {
    const FIELD_SPEC = {
        ...SPEC,
        pages: [
            {
                id: 'p',
                sections: [
                    {
                        id: 's',
                        elements: [
                            {
                                id: 'q',
                                type: 'field',
                                config: { inputType: 'text' }
                            }
                        ]
                    }
                ]
            }
        ]
    };
    let callbacks;
    let disconnects;
    let originalResizeObserver;

    beforeEach(() => {
        callbacks = [];
        disconnects = [];
        originalResizeObserver = global.ResizeObserver;
        global.ResizeObserver = jest.fn().mockImplementation((callback) => {
            callbacks.push(callback);
            return {
                observe: jest.fn(),
                disconnect: jest.fn(() => disconnects.push(callback))
            };
        });
    });

    afterEach(() => {
        global.ResizeObserver = originalResizeObserver;
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
    });

    async function open(mode = 'build') {
        loadStudio.mockResolvedValue({
            name: 'Narrow',
            specJson: JSON.stringify(FIELD_SPEC),
            draftVersionId: 'a0V2',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        listVersions.mockResolvedValue(VERSIONS);
        getSpec.mockResolvedValue(JSON.stringify(FIELD_SPEC));
        saveDraft.mockResolvedValue(savedDraft('a0V2'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await flush();
        await flush();
        if (mode === 'build') {
            el.shadowRoot.querySelectorAll('.st-mode')[0].click();
            await flush();
        }
        return el;
    }

    // The preview stage makes its own observers; the Studio's is the one
    // created for the workspace box, so fire every Studio-level callback.
    async function resizeTo(width) {
        callbacks.forEach((cb) => cb([{ contentRect: { width } }]));
        await flush();
    }

    const tabs = (el) => [...el.shadowRoot.querySelectorAll('[role="tab"]')];
    const body = (el) => el.shadowRoot.querySelector('.st-body');
    const stage = (el) => el.shadowRoot.querySelector('c-final-preview-stage');
    const palette = (el) =>
        el.shadowRoot.querySelector('c-final-field-palette');

    function key(tab, k) {
        tab.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: k,
                bubbles: true,
                composed: true
            })
        );
        return flush();
    }

    it('shows no tab bar and the usual layout at 700px and wider', async () => {
        const el = await open();
        await resizeTo(700);
        expect(tabs(el)).toHaveLength(0);
        expect(body(el).classList.contains('st-body--narrow')).toBe(false);
        expect(stage(el).expandable).toBe(true);
        expect(palette(el).narrow).toBe(false);
    });

    it('shows the tab bar under 700px with Editor selected', async () => {
        const el = await open();
        await resizeTo(699);
        const list = el.shadowRoot.querySelector('[role="tablist"]');
        expect(list.getAttribute('aria-label')).toBe('Editor or preview');
        expect(tabs(el).map((t) => t.textContent.trim())).toEqual([
            'Editor',
            'Preview'
        ]);
        expect(tabs(el).map((t) => t.getAttribute('aria-selected'))).toEqual([
            'true',
            'false'
        ]);
        expect(tabs(el).map((t) => t.getAttribute('tabindex'))).toEqual([
            '0',
            '-1'
        ]);
        expect(tabs(el).every((t) => t.hasAttribute('aria-controls'))).toBe(
            true
        );
        expect(body(el).classList.contains('st-body--np-editor')).toBe(true);
        // Expand means "hide the editing panes": the Preview tab does that
        expect(stage(el).expandable).toBe(false);
    });

    it('switches panes without unmounting either one', async () => {
        const el = await open();
        await resizeTo(600);
        const theStage = stage(el);
        const thePalette = palette(el);
        const viewer = previewViewer(el);

        tabs(el)[1].click();
        await flush();
        expect(body(el).classList.contains('st-body--np-preview')).toBe(true);
        expect(body(el).classList.contains('st-body--np-editor')).toBe(false);
        expect(tabs(el)[1].getAttribute('aria-selected')).toBe('true');

        tabs(el)[0].click();
        await flush();
        expect(body(el).classList.contains('st-body--np-editor')).toBe(true);
        expect(stage(el)).toBe(theStage);
        expect(palette(el)).toBe(thePalette);
        expect(previewViewer(el)).toBe(viewer);
    });

    it('keeps typed test answers across a tab switch', async () => {
        const el = await open();
        await resizeTo(600);
        previewViewer(el)
            .shadowRoot.querySelector('x-test')
            .dispatchEvent(
                new CustomEvent('valuechange', {
                    detail: { elementId: 'q', value: 'Typed' }
                })
            );
        tabs(el)[1].click();
        await flush();
        tabs(el)[0].click();
        await flush();
        expect(stage(el).getSession().viewer.answers.q).toBe('Typed');
    });

    it('moves and selects with Left / Right / Home / End and keeps one tab stop', async () => {
        const el = await open();
        await resizeTo(600);
        await key(tabs(el)[0], 'ArrowRight');
        expect(tabs(el)[1].getAttribute('aria-selected')).toBe('true');
        expect(tabs(el)[1].getAttribute('tabindex')).toBe('0');
        expect(tabs(el)[0].getAttribute('tabindex')).toBe('-1');
        expect(el.shadowRoot.activeElement).toBe(tabs(el)[1]);

        await key(tabs(el)[1], 'ArrowRight'); // wraps
        expect(tabs(el)[0].getAttribute('aria-selected')).toBe('true');
        await key(tabs(el)[0], 'ArrowLeft'); // wraps back
        expect(tabs(el)[1].getAttribute('aria-selected')).toBe('true');
        await key(tabs(el)[1], 'Home');
        expect(tabs(el)[0].getAttribute('aria-selected')).toBe('true');
        await key(tabs(el)[0], 'End');
        expect(tabs(el)[1].getAttribute('aria-selected')).toBe('true');
    });

    it('keeps the current tab when switching Build and Design', async () => {
        const el = await open();
        await resizeTo(600);
        tabs(el)[1].click();
        await flush();

        el.shadowRoot.querySelectorAll('.st-mode')[1].click(); // Design
        await flush();
        expect(tabs(el)[1].getAttribute('aria-selected')).toBe('true');
        expect(body(el).classList.contains('st-body--np-preview')).toBe(true);
        const panel = el.shadowRoot.querySelector('c-final-design-panel');
        expect(panel.narrow).toBe(true);

        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await flush();
        expect(tabs(el)[1].getAttribute('aria-selected')).toBe('true');
    });

    it('turns the rail into a horizontal strip while narrow', async () => {
        const el = await open();
        await resizeTo(600);
        expect(palette(el).narrow).toBe(true);
        const rail = palette(el).shadowRoot.querySelector(
            'c-final-studio-rail'
        );
        expect(rail.orientation).toBe('horizontal');
        await resizeTo(1000);
        expect(rail.orientation).toBe('vertical');
    });

    it('selecting a question in the preview keeps you on Preview and updates the selection', async () => {
        const el = await open();
        await resizeTo(600);
        tabs(el)[1].click();
        await flush();
        stage(el).dispatchEvent(
            new CustomEvent('elementselect', { detail: { elementId: 'q' } })
        );
        await flush();
        expect(tabs(el)[1].getAttribute('aria-selected')).toBe('true');
        tabs(el)[0].click();
        await flush();
        expect(
            el.shadowRoot.querySelector('c-final-property-panel')
        ).not.toBeNull();
    });

    it('restores the usual layout when widened, with nothing lost', async () => {
        const el = await open();
        await resizeTo(600);
        tabs(el)[1].click();
        await flush();
        const theStage = stage(el);
        await resizeTo(1200);
        expect(tabs(el)).toHaveLength(0);
        expect(body(el).classList.contains('st-body--narrow')).toBe(false);
        expect(stage(el)).toBe(theStage);
        expect(stage(el).expandable).toBe(true);
    });

    it('does not apply to Translate, and ignores a 0-width (hidden) host', async () => {
        const el = await open();
        await resizeTo(600);
        el.shadowRoot.querySelector('[data-id="mode-translate"]').click();
        await flush();
        expect(tabs(el)).toHaveLength(0);
        el.shadowRoot.querySelectorAll('.st-mode')[0].click();
        await flush();
        expect(tabs(el)).toHaveLength(2);
        await resizeTo(0);
        expect(tabs(el)).toHaveLength(2);
    });

    describe('narrow UX-review fixes', () => {
        let raf;
        let scrollTo;
        let scrollY;
        const fs = require('fs');
        const path = require('path');
        const readCss = (...parts) =>
            fs.readFileSync(path.join(__dirname, '..', ...parts), 'utf8');

        beforeEach(() => {
            raf = jest
                .spyOn(window, 'requestAnimationFrame')
                .mockImplementation((cb) => {
                    cb();
                    return 0;
                });
            scrollTo = jest.fn();
            window.scrollTo = scrollTo;
            scrollY = 0;
            Object.defineProperty(window, 'scrollY', {
                configurable: true,
                get: () => scrollY
            });
        });
        afterEach(() => {
            raf.mockRestore();
        });

        it('gives the tabs a sticky bar whose height the preview toolbar offsets by', async () => {
            const el = await open();
            await resizeTo(600);
            const css = readCss('finalFormStudio.css');
            expect(css).toMatch(/\.st-np-bar \{\s*position: sticky;\s*top: 0;/);
            expect(css).toMatch(
                /\.st-body--narrow\.st-body--build \{\s*--st-sticky-top: var\(--st-np-bar-h\)/
            );
            expect(
                readCss('..', 'finalPreviewStage', 'finalPreviewStage.css')
            ).toMatch(/top: var\(--st-sticky-top, 0\)/);
            // no guessed top-bar height any more
            expect(css).not.toMatch(/118px - 44px/);
            expect(body(el).classList.contains('st-body--narrow')).toBe(true);
        });

        it('saves and restores the scroll position per tab', async () => {
            const el = await open();
            await resizeTo(600);
            scrollY = 250;
            tabs(el)[1].click();
            await flush();
            expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
            scrollY = 90;
            tabs(el)[0].click();
            await flush();
            expect(scrollTo).toHaveBeenLastCalledWith(0, 250);
            tabs(el)[1].click();
            await flush();
            expect(scrollTo).toHaveBeenLastCalledWith(0, 90);
        });

        it('hides Collapse tools and ignores a collapsed state while narrow', async () => {
            const el = await open();
            el.shadowRoot.querySelector('.st-tools-toggle').click();
            await flush();
            expect(
                el.shadowRoot.querySelector('.st-left--collapsed')
            ).not.toBeNull();
            await resizeTo(600);
            expect(el.shadowRoot.querySelector('.st-tools-toggle')).toBeNull();
            expect(
                el.shadowRoot.querySelector('.st-left--collapsed')
            ).toBeNull();
            expect(el.shadowRoot.querySelector('.st-tools-panel').hidden).toBe(
                false
            );
            await resizeTo(1000);
            expect(
                el.shadowRoot.querySelector('.st-left--collapsed')
            ).not.toBeNull();
        });

        it('puts a dot on Editor when a preview click selects, and clears it on Editor', async () => {
            const el = await open();
            await resizeTo(600);
            const dot = () => el.shadowRoot.querySelector('.st-np-dot');
            const status = () =>
                el.shadowRoot.querySelector('.st-np-bar [role="status"]');
            expect(dot()).toBeNull();
            tabs(el)[1].click();
            await flush();
            stage(el).dispatchEvent(
                new CustomEvent('elementselect', {
                    detail: { elementId: 'q' }
                })
            );
            await flush();
            expect(dot()).not.toBeNull();
            expect(tabs(el)[0].textContent).toContain('question selected');
            expect(status().textContent.trim()).toBe(
                'Question selected. Open Editor to change it.'
            );
            tabs(el)[0].click();
            await flush();
            expect(dot()).toBeNull();
            expect(tabs(el)[0].textContent).not.toContain('question selected');
            expect(status().textContent.trim()).toBe('');
        });

        it('makes the body a tabpanel named by the selected tab', async () => {
            const el = await open();
            expect(body(el).getAttribute('role')).toBeNull();
            await resizeTo(600);
            expect(body(el).getAttribute('role')).toBe('tabpanel');
            const label = () =>
                [...el.shadowRoot.querySelectorAll('span')].find(
                    (n) =>
                        n.id &&
                        n.id === body(el).getAttribute('aria-labelledby')
                );
            expect(label().textContent.trim()).toBe('Editor');
            tabs(el)[1].click();
            await flush();
            expect(label().textContent.trim()).toBe('Preview');
        });

        it('marks the top bar narrow only while narrow', async () => {
            const el = await open();
            const bar = () => el.shadowRoot.querySelector('.st-bar');
            expect(bar().classList.contains('st-bar--narrow')).toBe(false);
            await resizeTo(600);
            expect(bar().classList.contains('st-bar--narrow')).toBe(true);
            expect(bar().querySelector('.st-primary')).not.toBeNull();
        });

        it('makes Design a filling column on the host', async () => {
            const el = await open();
            await resizeTo(600);
            expect(el.classList.contains('st-host--fill')).toBe(false);
            el.shadowRoot.querySelectorAll('.st-mode')[1].click();
            await flush();
            expect(el.classList.contains('st-host--fill')).toBe(true);
        });
    });

    it('disconnects the workspace observer on removal', async () => {
        const el = await open();
        const before = disconnects.length;
        document.body.removeChild(el);
        expect(disconnects.length).toBeGreaterThan(before);
    });
});

describe('Calculated answers in the Studio (#78)', () => {
    const calcSpec = (type = 'freeform') => {
        const spec = JSON.parse(JSON.stringify(SPEC));
        spec.form = { id: 'a0F1', name: 'Calc', type };
        spec.pages = [
            {
                id: 'pg_1',
                name: 'One',
                sections: [
                    {
                        id: 'sec_1',
                        title: 'A',
                        elements: [
                            {
                                id: 'el_a',
                                type: 'field',
                                label: 'Ticket type',
                                config: { inputType: 'text' }
                            },
                            {
                                id: 'el_b',
                                type: 'yesNo',
                                label: 'Ticket type',
                                config: {}
                            },
                            {
                                id: 'el_c',
                                type: 'field',
                                label: 'Where',
                                config: { inputType: 'address' }
                            },
                            {
                                id: 'el_d',
                                type: 'field',
                                label: 'Named already',
                                formulaName: 'Mine',
                                config: { inputType: 'number' }
                            }
                        ]
                    },
                    {
                        id: 'sec_r',
                        title: 'Rows',
                        repeat: { childObject: 'Item__c' },
                        elements: [
                            {
                                id: 'el_r',
                                type: 'field',
                                label: 'Item',
                                config: { inputType: 'text' }
                            }
                        ]
                    }
                ]
            },
            { id: 'pg_2', name: 'Two', sections: [] }
        ];
        return spec;
    };

    async function openBuild(spec) {
        jest.useFakeTimers();
        loadStudio.mockResolvedValue({
            name: 'Calc',
            specJson: JSON.stringify(spec),
            draftVersionId: 'a0V1',
            versionNumber: 2,
            activeVersionNumber: 1
        });
        saveDraft.mockResolvedValue(savedDraft('a0V1'));
        const el = mount();
        CurrentPageReference.emit({ state: { c__formId: 'a0F1' } });
        await micro(4);
        el.shadowRoot.querySelectorAll('.st-mode')[0].click(); // Build
        await Promise.resolve();
        return el;
    }

    const addQuestion = (el, questionType) =>
        el.shadowRoot
            .querySelector('c-final-field-palette')
            .dispatchEvent(
                new CustomEvent('addquestion', { detail: { questionType } })
            );

    const lastSaved = () => JSON.parse(saveDraft.mock.calls.at(-1)[0].specJson);

    const elementsOf = (spec) =>
        spec.pages.flatMap((p) =>
            p.sections.flatMap((s) => s.elements.map((e) => e))
        );

    afterEach(() => {
        jest.useRealTimers();
        saveDraft.mockReset();
    });

    it('mints a Calculated answer with exactly the spec shape', async () => {
        const spec = calcSpec();
        const el = await openBuild(spec);
        addQuestion(el, 'calculated');
        jest.advanceTimersByTime(1000);
        const formula = elementsOf(lastSaved()).find(
            (e) => e.type === 'formula'
        );
        expect(Object.keys(formula).sort()).toEqual(
            [
                'binding',
                'config',
                'formulaName',
                'help',
                'id',
                'label',
                'type',
                'visibility'
            ].sort()
        );
        expect(formula).toMatchObject({
            binding: null,
            label: 'Calculated answer',
            help: null,
            formulaName: 'Calculated_Answer',
            visibility: null,
            config: {
                resultType: 'number',
                decimals: 2,
                blanks: 'zero',
                formula: '',
                showOnForm: true
            }
        });
    });

    it('names a new Freeform question from its label, unique', async () => {
        const el = await openBuild(calcSpec());
        addQuestion(el, 'surveyShortText'); // "Your answer"
        addQuestion(el, 'surveyShortText');
        jest.advanceTimersByTime(1000);
        const added = elementsOf(lastSaved()).filter(
            (e) => e.label === 'Your answer'
        );
        expect(added.map((e) => e.formulaName)).toEqual([
            'Your_Answer',
            'Your_Answer_2'
        ]);
    });

    it('leaves a question the formulas cannot read unnamed', async () => {
        const el = await openBuild(calcSpec());
        addQuestion(el, 'questionAddress');
        jest.advanceTimersByTime(1000);
        const addr = elementsOf(lastSaved()).find(
            (e) => e.label === 'Your address'
        );
        expect(addr.formulaName).toBeUndefined();
    });

    it('adding a Calculated answer names older questions, in order, outside repeating groups', async () => {
        const el = await openBuild(calcSpec());
        addQuestion(el, 'calculated');
        jest.advanceTimersByTime(1000);
        const byId = Object.fromEntries(
            elementsOf(lastSaved()).map((e) => [e.id, e])
        );
        expect(byId.el_a.formulaName).toBe('Ticket_Type');
        expect(byId.el_b.formulaName).toBe('Ticket_Type_2');
        // not readable, already named, and inside a repeating group
        expect(byId.el_c.formulaName).toBeUndefined();
        expect(byId.el_d.formulaName).toBe('Mine');
        expect(byId.el_r.formulaName).toBeUndefined();
    });

    it('the add and the names are ONE undo step', async () => {
        const el = await openBuild(calcSpec());
        addQuestion(el, 'calculated');
        jest.advanceTimersByTime(2000);
        await Promise.resolve();
        el.shadowRoot.querySelector('.st-undo').click();
        await Promise.resolve();
        const after = elementsOf(previewViewer(el).spec);
        expect(after.some((e) => e.type === 'formula')).toBe(false);
        expect(after.some((e) => e.formulaName === 'Ticket_Type')).toBe(false);
        // and nothing earlier to undo
        expect(el.shadowRoot.querySelector('.st-undo').disabled).toBe(true);
    });

    it('does not name questions on a Form', async () => {
        const el = await openBuild(calcSpec('form'));
        addQuestion(el, 'calculated');
        jest.advanceTimersByTime(1000);
        const byId = Object.fromEntries(
            elementsOf(lastSaved()).map((e) => [e.id, e])
        );
        expect(byId.el_a.formulaName).toBeUndefined();
    });

    it('click-add with a repeating group selected puts the Calculated answer in an ordinary section', async () => {
        const el = await openBuild(calcSpec());
        const palette = el.shadowRoot.querySelector('c-final-field-palette');
        el.shadowRoot.querySelector('c-final-builder-canvas').dispatchEvent(
            new CustomEvent('select', {
                detail: { kind: 'section', id: 'sec_r' }
            })
        );
        await Promise.resolve();
        // the rail stays on screen in the real Studio: add from it
        palette.dispatchEvent(
            new CustomEvent('addquestion', {
                detail: { questionType: 'calculated' }
            })
        );
        jest.advanceTimersByTime(1000);
        const saved = lastSaved();
        const rows = saved.pages[0].sections.find((s) => s.id === 'sec_r');
        expect(rows.elements.map((e) => e.type)).toEqual(['field']);
        const first = saved.pages[0].sections.find((s) => s.id === 'sec_1');
        expect(first.elements.at(-1).type).toBe('formula');
    });

    it('lets rules read a Calculated answer, typed by its result', async () => {
        const spec = calcSpec();
        const sec = spec.pages[0].sections[0];
        const calc = (id, resultType) => ({
            id,
            type: 'formula',
            binding: null,
            label: `Calc ${id}`,
            formulaName: `Calc_${id}`,
            config: { resultType, showOnForm: id === 'el_x1' }
        });
        sec.elements.push(
            calc('el_x1', 'currency'),
            calc('el_x2', 'date'),
            calc('el_x3', 'checkbox'),
            calc('el_x4', 'text'),
            calc('el_x5', 'percent'),
            calc('el_x6', 'number')
        );
        spec.pages[1].visibility = {
            action: 'show',
            logic: 'all',
            rules: [{ source: 'el_x1', operator: 'isNotBlank', value: null }]
        };
        const el = await openBuild(spec);
        el.shadowRoot.querySelector('c-final-field-palette').dispatchEvent(
            new CustomEvent('logicjump', {
                detail: { kind: 'page', id: 'pg_2' }
            })
        );
        await Promise.resolve();
        const panel = el.shadowRoot.querySelector('c-final-property-panel');
        const ids = panel.ruleSources.map((s) => s.id);
        // shown or hidden alike
        expect(ids).toEqual(
            expect.arrayContaining([
                'el_x1',
                'el_x2',
                'el_x3',
                'el_x4',
                'el_x5',
                'el_x6'
            ])
        );
        const kind = (id) => panel.ruleIndex.get(id);
        expect(kind('el_x1')).toEqual({
            type: 'number',
            inputType: 'number',
            repeatSectionId: null
        });
        expect(kind('el_x5').type).toBe('number');
        expect(kind('el_x6').type).toBe('number');
        expect(kind('el_x2')).toMatchObject({
            type: 'date',
            inputType: 'date'
        });
        expect(kind('el_x3')).toMatchObject({
            type: 'checkbox',
            inputType: 'checkbox'
        });
        expect(kind('el_x4')).toMatchObject({
            type: 'text',
            inputType: 'text'
        });
    });

    describe('after-submit outcomes (DEFERRED 79)', () => {
        const outcomeSpec = () => {
            const spec = calcSpec('survey');
            spec.pages[0].sections[0].elements.push(
                { id: 'el_likert', type: 'likert', label: 'How likely?' },
                { id: 'el_rank', type: 'ranking', label: 'Order these' },
                {
                    id: 'el_pic',
                    type: 'imageChoice',
                    label: 'Pick one',
                    config: { options: [{ value: 'a', label: 'A' }] }
                }
            );
            spec.settings = {
                completion: {
                    outcomes: [
                        {
                            id: 'out_1',
                            name: 'Unhappy',
                            when: {
                                logic: 'all',
                                rules: [
                                    {
                                        source: 'el_likert',
                                        operator: 'lessThan',
                                        value: '7'
                                    }
                                ]
                            }
                        }
                    ]
                }
            };
            return spec;
        };

        it('Finish offers survey questions, but none from a repeating section', async () => {
            const el = await openBuild(outcomeSpec());
            el.shadowRoot.querySelectorAll('.st-mode')[1].click(); // Design
            await Promise.resolve();
            const panel = el.shadowRoot.querySelector('c-final-design-panel');
            const ids = panel.outcomeSources.map((s) => s.id);
            expect(ids).toEqual(
                expect.arrayContaining(['el_likert', 'el_pic'])
            );
            expect(ids).not.toContain('el_rank');
            expect(ids).not.toContain('el_r');
            const index = panel.outcomeSourceIndex;
            expect(index.get('el_likert').inputType).toBe('number');
            expect(index.get('el_pic').inputType).toBe('picklist');
        });

        it('the preview shows the outcome Finish asks for, until it is closed', async () => {
            const el = await openBuild(outcomeSpec());
            el.shadowRoot.querySelectorAll('.st-mode')[1].click();
            await Promise.resolve();
            el.shadowRoot.querySelector('c-final-design-panel').dispatchEvent(
                new CustomEvent('outcomepreview', {
                    detail: { id: 'out_1' }
                })
            );
            await Promise.resolve();
            const stage = el.shadowRoot.querySelector('c-final-preview-stage');
            expect(stage.previewOutcome).toBe('out_1');
            stage.dispatchEvent(new CustomEvent('outcomeclose'));
            await Promise.resolve();
            expect(stage.previewOutcome).toBeNull();
        });

        it('deleting a question an outcome reads says so, with Undo', async () => {
            const el = await openBuild(outcomeSpec());
            el.shadowRoot.querySelector('c-final-builder-canvas').dispatchEvent(
                new CustomEvent('removeelement', {
                    detail: { id: 'el_likert' }
                })
            );
            await Promise.resolve();
            expect(
                el.shadowRoot
                    .querySelector('.st-removed-text')
                    .textContent.trim()
            ).toBe(
                'The after-submit outcome “Unhappy” uses “How likely?”. Publish waits until you fix it in Design › Advanced design › Finish or undo.'
            );
        });
    });

    it('deleting a question a text shows says so, with Undo (#80)', async () => {
        const spec = calcSpec();
        spec.pages[0].sections[0].elements.push(
            {
                id: 'el_who',
                type: 'field',
                binding: null,
                label: 'First name',
                config: { inputType: 'text' }
            },
            {
                id: 'el_t1',
                type: 'richText',
                label: 'Summary',
                config: { html: '<p>Hi {!el_who|there}</p>' }
            }
        );
        const el = await openBuild(spec);
        const canvas = el.shadowRoot.querySelector('c-final-builder-canvas');
        canvas.dispatchEvent(
            new CustomEvent('select', {
                detail: { kind: 'element', id: 'el_t1' }
            })
        );
        await Promise.resolve();
        expect(
            el.shadowRoot.querySelector('c-final-property-panel')
                .answerQuestions
        ).toContainEqual({ id: 'el_who', name: 'First name' });
        canvas.dispatchEvent(
            new CustomEvent('removeelement', { detail: { id: 'el_who' } })
        );
        await Promise.resolve();
        expect(
            el.shadowRoot.querySelector('.st-removed-text').textContent.trim()
        ).toBe(
            '“Summary” used the answer to “First name”. People will now see the backup words, or nothing.'
        );
    });

    it('inserts a field of the record, with its guest tick (#80)', async () => {
        const spec = calcSpec();
        spec.pages[0].sections[0].elements.push({
            id: 'el_t1',
            type: 'richText',
            label: 'Summary',
            config: { html: '<p>Hi</p>' }
        });
        const el = await openBuild(spec);
        el.shadowRoot.querySelector('c-final-builder-canvas').dispatchEvent(
            new CustomEvent('select', {
                detail: { kind: 'element', id: 'el_t1' }
            })
        );
        await Promise.resolve();
        const panel = el.shadowRoot.querySelector('c-final-property-panel');
        const insert = jest.fn();
        const cancel = jest.fn();
        const open = async () => {
            panel.dispatchEvent(
                new CustomEvent('pickrecordfield', {
                    detail: { insert, cancel },
                    bubbles: true,
                    composed: true
                })
            );
            await Promise.resolve();
        };
        const dialog = () =>
            [...el.shadowRoot.querySelectorAll('c-final-studio-dialog')].find(
                (d) => d.label === 'Insert a field'
            );
        await open();
        dialog().dispatchEvent(new CustomEvent('dismiss'));
        jest.advanceTimersByTime(0);
        await Promise.resolve();
        expect(dialog()).toBeUndefined();
        expect(cancel).toHaveBeenCalledTimes(1);

        await open();
        const editor = el.shadowRoot.querySelector(
            'c-final-record-field-editor'
        );
        Object.defineProperty(editor, 'choice', {
            value: {
                objectApi: 'Contact',
                field: 'FirstName',
                name: 'Contact First Name',
                backup: 'there',
                guests: true
            }
        });
        editor.reportValidity = () => true;
        dialog().dispatchEvent(new CustomEvent('confirm'));
        jest.advanceTimersByTime(0);
        await Promise.resolve();
        expect(insert).toHaveBeenCalledWith(
            {
                id: '$link.FirstName',
                name: 'Contact First Name',
                record: true,
                guests: true
            },
            'there'
        );
        expect(
            el.shadowRoot.querySelector('c-final-record-field-editor')
        ).toBeNull();
        expect(panel.recordSource.label).toBe(
            calcSpec().form.type === 'survey'
                ? 'The record this survey is about'
                : 'The record in the link'
        );
    });

    it("a Calculated answer's own rule never offers itself", async () => {
        const spec = calcSpec();
        spec.pages[0].sections[0].elements.push({
            id: 'el_x1',
            type: 'formula',
            binding: null,
            label: 'Total',
            formulaName: 'Total',
            config: { resultType: 'number', showOnForm: true }
        });
        const el = await openBuild(spec);
        el.shadowRoot.querySelector('c-final-builder-canvas').dispatchEvent(
            new CustomEvent('select', {
                detail: { kind: 'element', id: 'el_x1' }
            })
        );
        await Promise.resolve();
        const panel = el.shadowRoot.querySelector('c-final-property-panel');
        expect(panel.ruleSources.map((s) => s.id)).not.toContain('el_x1');
    });
});
