import { LightningElement, api, track, wire } from 'lwc';
import { canMoveElement } from 'c/finalBuilderCanvas';
import { CurrentPageReference, NavigationMixin } from 'lightning/navigation';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import loadStudio from '@salesforce/apex/FinalStudioController.loadStudio';
import getAddressSettings from '@salesforce/apex/FinalSettingsController.getAddressSettings';
import saveDraft from '@salesforce/apex/FinalStudioController.saveDraftChecked';
import setContextObject from '@salesforce/apex/FinalStudioController.setContextObject';
import listVersions from '@salesforce/apex/FinalStudioController.listVersions';
import saveLinkName from '@salesforce/apex/FinalStudioController.saveLinkName';
import setGuestAccess from '@salesforce/apex/FinalStudioController.setGuestAccess';
import {
    createLink,
    stopLinks,
    watchLinkActions
} from 'c/finalStudioLinkActions';
import publishSpec from '@salesforce/apex/FinalSpecController.publishSpecChecked';
import { emailsStatus } from 'c/finalFormEmails';
import publishWarnings from '@salesforce/apex/FinalPublishWarnings.forPublish';
import FinalPublishDialog from 'c/finalPublishDialog';
import describeFields from '@salesforce/apex/FinalStudioController.describeFields';
import getSpec from '@salesforce/apex/FinalSpecController.getSpec';
import getCustomTheme from '@salesforce/apex/FinalThemeController.getCustomTheme';
import cloneForm from '@salesforce/apex/FinalFormActionsController.cloneForm';
import exportForm from '@salesforce/apex/FinalFormActionsController.exportForm';
import inspectImport from '@salesforce/apex/FinalFormActionsController.inspectImport';
import importForm from '@salesforce/apex/FinalFormActionsController.importForm';
import getActionSummary from '@salesforce/apex/FinalFormActionsController.getActionSummary';
import archiveForm from '@salesforce/apex/FinalFormActionsController.archiveForm';
import deleteForm from '@salesforce/apex/FinalFormActionsController.deleteForm';
import restoreForm from '@salesforce/apex/FinalFormActionsController.restoreForm';
import { resolveSpecForPublish } from 'c/finalThemeCatalog';
import { studioUrl } from 'c/finalStudioLink';
import { pruneRecordRules } from 'c/finalSurveyMapping';
import { actionsOf, searchUsesLink } from 'c/finalMappingModel';
import { createHistory } from 'c/finalHistoryManager';
import {
    usesQuestions,
    usesMappingSteps,
    FORM,
    FREEFORM
} from 'c/finalFormTypes';
import {
    getLayout,
    isOnePerScreen,
    layoutNamesPages
} from 'c/finalLayoutRegistry';
import { repeatsPageName } from 'c/finalPageName';
import {
    FORMULA_TYPE,
    idsRead,
    kindOf,
    makeName,
    readableQuestions,
    takenNames
} from 'c/finalFormulaAuthoring';
import {
    answerQuestions,
    recordFieldsIn,
    recordSource,
    textsReading,
    textsReadingRecord,
    withRecordField
} from 'c/finalTextAnswers';
import { RECORD } from 'c/finalAnswerWords';
import { recordFieldNames } from 'c/finalRecordFieldEditor';
import { toSchemaOptions, ruleChoicesFor } from 'c/finalChoiceLook';
import { goneValues, goneValueEffect } from 'c/finalExpressionEngine';
import { outcomeName, outcomesOf, outcomesReading } from 'c/finalOutcomes';
import { ensureRuleIds, mintRuleId, pruneTranslations } from 'c/finalTranslate';
import { tabFlag } from 'c/finalSampleAnswers';
import { exampleFor, suggested } from 'c/finalNosyGuides';
import listLanguages from '@salesforce/apex/FinalStudioController.listLanguages';

/**
 * finalFormStudio — the builder shell (FORM_STUDIO_IA §2–4, P3 slice 1).
 *
 * URL contract (locked): the form comes from the URL, nothing else —
 * `c__formId` via CurrentPageReference. No id → redirect to the Forms tab
 * (the library IS the picker). Bad id → friendly not-found, never a spinner.
 *
 * Draft model (spec-first ruling, DATA_MODEL_DELTA §2): the working spec is
 * a Form_Version__c row; edits autosave it (debounced); Publish resolves
 * tokens client-side (builder MAY import the catalog — the published path
 * never does). FinalSpecController.publishSpecChecked promotes the saved draft.
 *
 * This slice ships the shell + Design mode (the P2 panel over real drafts).
 * Build mode is a placeholder until the canvas slice; undo/redo until the
 * history slice. All chrome classes st-prefixed (the LEX .stage leak).
 */

const FORMS_TAB = 'Final_Forms';
const SAVE_DEBOUNCE_MS = 900;
/** saveDraft / publishSpec refuse an archived form with exactly this text
 *  (FinalStudioController.ARCHIVED_REFUSAL, review 7-5); change both. */
const ARCHIVED_REFUSAL =
    'This form was archived, so it can’t be saved or published. Restore it to keep editing.';
const isArchivedRefusal = (error) => error?.body?.message === ARCHIVED_REFUSAL;
/** saveDraftChecked refuses a stale tab with exactly this text
 *  (FinalStudioController.STALE_REFUSAL, review 7-2); change both. */
const STALE_REFUSAL =
    'This form was changed in another tab. Reload to see the latest; edits made here since then weren’t saved.';
const isStaleRefusal = (error) => error?.body?.message === STALE_REFUSAL;
/** Workspace width under which Build and Design show Editor / Preview tabs. */
const NARROW_WORKSPACE_PX = 700;
/** Under this, an open Nosy is a tab instead of a panel beside the work. */
const NOSY_DOCK_PX = 1280;
/** Under this, Design > Finish side by side plus Nosy leaves no preview. */
const NOSY_FINISH_PX = 1760;
/** The guide Nosy opens on in each mode; Build follows the selection. */
const MODE_GUIDE = { design: 'look', translate: 'translate' };

/** Schema §6: prefixed, crypto-random, client-minted, 8+ chars. */
/** renderAs lives INSIDE config - the renderer reads cfg.renderAs and the
 *  property panel writes there too. An element-level renderAs is silently
 *  ignored (a checkbox group rendered as a dropdown; caught in the org).
 *  Tokens are Dropdown | Radio_Buttons | Checkbox_Group. */

/** Starter choices for a new choice question. Three is enough to show the
 *  shape without the author having to delete a crowd. The value starts as
 *  the label (owner 2026-09-27: never option-1): Autofill matches values
 *  only, so a value must mean something. */
function starterOptions() {
    return [
        { value: 'First choice', label: 'First choice' },
        { value: 'Second choice', label: 'Second choice' },
        { value: 'Third choice', label: 'Third choice' }
    ];
}

/** Questions whose answer is a number a rule can compare (DEFERRED 79). */
const SCORE_TYPES = new Set(['nps', 'rating', 'scale', 'emojiScale', 'likert']);

/** The question types a condition can read: one plain value each. Ranking and
 *  Matrix answers hold several, so no comparison fits them. */
const RULE_SOURCE_TYPES = new Set([
    'field',
    'yesNo',
    'imageChoice',
    FORMULA_TYPE,
    ...SCORE_TYPES
]);

/** Which operators and value box a rule on this question gets. */
function ruleInputType(el, input) {
    if (el.type === 'yesNo') return 'yesNo';
    if (SCORE_TYPES.has(el.type)) return 'number';
    if (el.type === 'imageChoice') return 'picklist';
    return input || null;
}

function mintId(prefix) {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    let suffix = '';
    for (const b of bytes) {
        suffix += (b % 36).toString(36);
    }
    return `${prefix}_${suffix}`;
}

export default class FinalFormStudio extends NavigationMixin(LightningElement) {
    @track spec;
    formId;
    formName = '';
    draftVersionId = null;
    versionNumber;
    activeVersionNumber;
    activeVersionId = null;

    /** Top-bar picker rows ({id, versionNumber, isPublished, isDraft}). */
    versions = [];
    /** Non-null = viewing that version READ-ONLY; `spec` stays the draft. */
    viewVersionId = null;
    viewSpec = null;
    viewEntry = null;
    _versionRequest = null;

    mode = 'design';
    /** Translate mode (translations 3B): the language the screen shows
     *  ({ code, label }, reported by the pane), whether the expanded preview
     *  of it is open, and the org's active languages (loaded once). Workspace
     *  state only: never the spec, history or autosave. */
    translateLang = null;
    translatePreview = false;
    orgLanguages = [];
    _languagesRequested = false;
    /**
     * The Mapping dialog (IMPL_PLAN_F2_AUTOFILL 5.2): open, the spec it
     * edits (a copy — nothing reaches the form until Done), the step to open
     * ({ actionId, section, n }), and whether anything changed.
     */
    mappingOpen = false;
    mappingDraft = null;
    /** Where the Autofill rule stands, said in its dialog's footer. */
    autofillStatus = '';
    autofillStatusTone = '';
    /** What's left in the mapping, said in the dialog's footer. */
    mappingStatus = '';
    mappingStatusWarn = false;
    mappingFocus = null;
    mappingDirty = false;
    _mappingOriginal = null;
    /** The Autofill rule dialog (Freeform, IMPL_PLAN_F2_AUTOFILL 6.1). */
    autofillOpen = false;
    /** The calculated answer open in the Edit formula dialog (#78). */
    formulaEditId = null;
    formulaDirty = false;
    /** After a delete that breaks calculated answers: { text } (#78, §6). */
    removedNotice = null;
    /** The Build preview's answers and worked-out results (#78). */
    previewValues = { answers: {}, calculated: {} };
    autofillDraft = null;
    autofillDirty = false;
    _autofillOriginal = null;
    _autofillIsNew = false;
    /** Build-mode state: what's selected + which page the blueprint shows. */
    selection = null;
    buildPageIndex = 0;
    objectApi = null;
    saveState = 'saved'; // saved | dirty | saving | error
    notFound = false;
    archived = false;
    /** The form was archived while open here: the unsaved edits stay in
     *  memory and Restore saves them (review 7-5). */
    keptEdits = false;
    loading = true;
    publishing = false;
    publishError = '';
    _publishBlockedBySave = false;
    _confirmingPublish = false;

    /** Public-link (guest access) state, A1.5b — a Form-record field, NOT part
     *  of the versioned spec, so it lives in the chrome next to Publish rather
     *  than the spec-driven Design panel. */
    @track isPublic = false;
    isPublished = false;
    publicPage;
    linkName;
    linkSuffix;
    shortLinks = false;
    everPublished = false;
    savingLinkName = false;
    settingsUrl;
    copyStatus = '';
    showCopyAddress = false;
    justPublishedPrivate = false;
    _openedSiteSettings = false;

    handleOpenSiteSettings() {
        this._openedSiteSettings = true;
    }

    _refreshPublicPage = async () => {
        if (!this._openedSiteSettings) return;
        try {
            const site = await getAddressSettings();
            this.publicPage = site.publicPage;
            this.shortLinks = Boolean(site.shortLinks);
            // built by the server for the old setting; publicUrl rebuilds it
            this.linkSuffix = undefined;
            // the admin may come back between saving the page and ticking
            // short links, so keep looking until both are in place
            this._openedSiteSettings = !(this.publicPage && this.shortLinks);
        } catch {
            this.copyStatus =
                'Could not refresh the public link. Reopen Studio to try again.';
        }
    };

    get canSharePublic() {
        return this.isPublic && this.isPublished && !this.archived;
    }

    get publicUrl() {
        if (!this.canSharePublic || !this.publicPage) return '';
        if (!this.linkName) {
            return (
                this.publicPage +
                '?c__formId=' +
                encodeURIComponent(this.formId)
            );
        }
        return (
            this.publicBase +
            (this.linkSuffix || (this.shortLinks ? '/' : '?f=') + this.linkName)
        );
    }

    get publicBase() {
        return (this.publicPage || '').replace(/\/+$/, '');
    }

    get linkPrefix() {
        if (!this.publicBase) return '';
        return this.publicBase + (this.shortLinks ? '/' : '?f=');
    }

    /** Short links need the site's Error page set up; until then, say so. */
    get showShortLinksHint() {
        return (
            Boolean(this.publicUrl) &&
            !this.shortLinks &&
            Boolean(this.linkName)
        );
    }

    get shortLinkExample() {
        return this.publicBase + '/' + this.linkName;
    }

    /**
     * The link-name dialog: rename question, takeover question or notice.
     * Studio owns it, not the settings drawer, so it survives the drawer
     * closing (leaving the field by clicking X does both at once).
     */
    linkAsk = null;
    linkAskError = '';
    _linkRequest = null;
    _linkPanel = null;

    handleLinkNameSave(event) {
        if (this.savingLinkName || this.linkAsk) return;
        this._linkPanel = event.target;
        this._linkRequest = { name: event.detail.name, takeOver: false };
        if (this.everPublished && this.linkName) {
            this.linkAsk = {
                heading: 'Change link name?',
                message: `Links you've already shared with ${this.linkName} will stop working.`,
                confirmLabel: 'Change link',
                cancelLabel: 'Keep old name'
            };
            return;
        }
        this._saveLinkName();
    }

    async _saveLinkName() {
        const session = this._saveSession;
        const { name, takeOver } = this._linkRequest;
        this.savingLinkName = true;
        this.linkAskError = '';
        try {
            const result = await saveLinkName({
                formId: session.formId,
                name,
                takeOver
            });
            if (session !== this._saveSession) return;
            const conflict = result.conflict;
            if (result.ok) {
                this.linkName = result.linkName;
                this.linkSuffix = result.linkSuffix;
                this.copyStatus = '';
                this.showCopyAddress = false;
                this.mintedLink = null;
                this._finishLinkName({ ok: true });
            } else if (conflict?.status === 'Archived') {
                this._linkRequest = { name, takeOver: true };
                this.linkAsk = {
                    heading: 'Take over this link name?',
                    message: `${name} belongs to ${conflict.title} (archived). Links already sent will open this form.`,
                    confirmLabel: 'Take it over',
                    cancelLabel: 'Cancel'
                };
            } else {
                this._finishLinkName({
                    error: conflict
                        ? `That name is already used by ${conflict.title}.`
                        : result.error
                });
            }
        } catch (error) {
            if (session !== this._saveSession) return;
            const message =
                error?.body?.message ||
                'Could not save the link name. Try again.';
            // a question already open keeps its buttons, to try again
            if (this.linkAsk) this.linkAskError = message;
            else this._finishLinkName({ error: message });
        } finally {
            if (session === this._saveSession) this.savingLinkName = false;
        }
    }

    /** Close the question and report back: in the drawer if it is still
     *  there, otherwise as a notice when the name was not changed. */
    _finishLinkName(result) {
        const asked = Boolean(this.linkAsk);
        const panel = this._linkPanel;
        this._clearLinkAsk();
        if (panel?.isConnected) {
            panel.finishLinkSave({ ...result, refocus: asked });
        } else if (result.error) {
            this._showLinkNotice(result.error);
        } else if (asked) {
            this._focusSettingsTrigger();
        }
    }

    _showLinkNotice(message) {
        this.linkAsk = {
            heading: 'Link name not changed',
            message,
            confirmLabel: 'OK'
        };
    }

    _clearLinkAsk() {
        this.linkAsk = null;
        this.linkAskError = '';
        this._linkRequest = null;
        this._linkPanel = null;
    }

    handleLinkAskConfirm() {
        if (this.savingLinkName) return;
        if (this._linkRequest) this._saveLinkName();
        else this.handleLinkAskCancel();
    }

    handleLinkAskCancel() {
        if (!this.savingLinkName) this._finishLinkName({ cancelled: true });
    }

    _focusSettingsTrigger() {
        Promise.resolve().then(() => {
            this.template
                .querySelector('[data-id="settings-trigger"]')
                ?.focus();
        });
    }

    async copyPublicLink() {
        try {
            await navigator.clipboard.writeText(this.publicUrl);
            this.copyStatus = 'Link copied.';
        } catch {
            this.showCopyAddress = true;
            this.copyStatus = 'Select and copy the public address.';
            await Promise.resolve();
            this.template.querySelector('.st-copy-address')?.select();
        }
    }
    // Only pending writes are retained. A reopened form may have read its
    // previous access setting before its write committed.
    _publicWrites = new Map();
    togglingPublic = false;
    publicError = '';
    publicSaved = false;

    /** Global settings entry point. A menu chooses one focused drawer. */
    settingsMenuOpen = false;
    settingsDrawerOpen = false;
    settingsSection = 'availability';
    objectSaving = false;

    /** One focused modal hosts the fully wired Studio Actions program. */
    actionDialogOpen = false;
    studioAction = 'clone';
    actionBusy = false;
    actionError = '';
    actionStatus = '';
    exportResult;
    exportFallbackText = '';
    importInspection;
    importPackageJson = '';
    actionSummary;
    actionLoadFailed = false;
    restoreBusy = false;
    restoreError = '';

    _saveTimer;
    // the form id a route switch is still saving towards (review 7-8)
    _routeTarget = null;
    _saveSession;
    _redirected = false;

    /** True while the top bar's "Back to forms" finishes saving. UI lock only:
     *  see controlsLocked for why it is not part of editorLocked. */
    exiting = false;
    _onPageShow = (event) => {
        // Visualforce can restore this page from the back/forward cache with
        // the lock still set; the page is live again, so unlock it.
        if (event.persisted) {
            this.exiting = false;
        }
    };

    /** Undo/redo (slice 6): in-memory snapshot history per loaded form.
     *  The manager isn't reactive — these mirrored flags drive the bar. */
    _history = createHistory();
    canUndo = false;
    canRedo = false;

    /** Hosted mode (the FinalStudio VF full-page host via Lightning Out):
     *  CurrentPageReference never emits outside LEX, so the host seeds the
     *  form id and supplies an absolute exit URL. In LEX both stay unset
     *  and the URL contract below is untouched. */
    @api hostFormId;
    @api exitUrl;

    connectedCallback() {
        window.addEventListener('pageshow', this._onPageShow);
        // from any Insert answer menu or guest tick, however deep it sits
        this.template.addEventListener('pickrecordfield', (e) =>
            this.handlePickRecordField(e)
        );
        this.template.addEventListener('recordguests', (e) =>
            this.handleRecordGuests(e)
        );
        window.addEventListener('focus', this._refreshPublicPage);
        if (this.formId) this._watchLinks();
        if (this.hostFormId && !this.formId) {
            this.formId = this.hostFormId;
            this._load();
        }
    }

    /** A pending autosave debounce at unmount is the draft's LAST keystrokes
     *  — flush it, never just clear it (dropping would silently lose the
     *  edit; a post-unmount timer would fire on a dead component). _save's
     *  own catch owns failures. */
    disconnectedCallback() {
        this._unwatchLinks?.();
        this._unwatchLinks = null;
        window.removeEventListener('pageshow', this._onPageShow);
        window.removeEventListener('focus', this._refreshPublicPage);
        this._unobserveWorkspace();
        clearTimeout(this._saveTimer);
        if (this.saveState === 'dirty') {
            this._save();
        }
    }

    _syncHistoryFlags() {
        this.canUndo = this._history.canUndo;
        this.canRedo = this._history.canRedo;
    }

    /**
     * LEX CACHES nav-item component instances — a one-shot guard here left a
     * reused instance stuck on the pre-redirect state forever. React to every
     * emission: a (new) id loads; no id with nothing loaded redirects ONCE
     * (the library IS the picker). Emissions for other pages while this
     * instance stays alive fall through harmlessly.
     */
    @wire(CurrentPageReference)
    routed(ref) {
        if (!ref) {
            return;
        }
        const id = ref.state && ref.state.c__formId;
        if (id) {
            this._redirected = false;
            if (id !== (this._routeTarget || this.formId)) {
                this._switchForm(id);
            }
            return;
        }
        if (!this.formId && !this._redirected) {
            this._redirected = true;
            this[NavigationMixin.Navigate]({
                type: 'standard__navItemPage',
                attributes: { apiName: FORMS_TAB }
            });
        }
    }

    /**
     * Opening another form by URL (Back, a link) while this one has an
     * unsaved edit: save it to THIS form first, then load the next (review
     * 7-8). LEX reuses this instance, so disconnectedCallback's flush never
     * runs here, and _load would cancel the pending autosave. The save loop
     * writes to the leaving session's form id and finishes every edit made
     * meanwhile. A failed save still moves on, with a toast naming the form:
     * by then it happened off-screen. Only the latest route finishes.
     */
    async _switchForm(id) {
        this._routeTarget = id;
        const leaving = this._saveSession;
        if (leaving?.objectWrite) {
            // A server write already started. Its spec edit belongs in the
            // outgoing draft before the route can replace this session.
            await leaving.objectWrite;
            if (this._routeTarget !== id) return;
        }
        if (
            leaving &&
            leaving.formId &&
            (leaving.inFlight || leaving.revision > leaving.savedRevision)
        ) {
            const name = this.formName;
            clearTimeout(this._saveTimer);
            const saved = await this._save();
            if (this._routeTarget !== id) {
                return;
            }
            if (!saved && leaving.revision > leaving.savedRevision) {
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: name
                            ? `Couldn’t save your last change to ${name}.`
                            : 'Couldn’t save your last change to the form you left.',
                        variant: 'error'
                    })
                );
            }
        }
        this._routeTarget = null;
        this.formId = id;
        this._load();
    }

    async _load() {
        this.justPublishedPrivate = false;
        this.showCopyAddress = false;
        this.previewSession = undefined;
        this.previewExpanded = false;
        this.toolsCollapsed = false;
        this.narrowTab = 'editor';
        this.guideId = null;
        this.guideTrial = null;
        this.guideTool = null;
        this._whenPreviewReady = null;
        this._helpOrigin = null;
        this.editorDot = false;
        this.narrowNote = '';
        this._narrowScroll = {};
        this.exiting = false;
        clearTimeout(this._saveTimer);
        const session = {
            formId: this.formId,
            revision: 0,
            savedRevision: 0,
            savedSpecJson: null,
            inFlight: null,
            // fingerprint of the stored spec this tab last saw (review 7-2)
            stamp: null
        };
        this._saveSession = session;
        this._versionRequest = null;
        this.handleObjectCancel();
        this.objectSaving = false;
        this.objectError = '';
        this.mappingFields = null;
        this.mintedLink = null;
        this._watchLinks();
        this.linkError = '';
        this.linkNotice = '';
        const pendingAccess = this._publicWrites.get(session.formId);
        this.togglingPublic = Boolean(pendingAccess);
        this.publicError = '';
        this.publicSaved = false;
        this.activeVersionId = null;
        this.publishError = '';
        this._publishBlockedBySave = false;
        this.closeSettings();
        this.closeActionDialog(false);
        this._clearLinkAsk();
        this.savingLinkName = false;
        this.loading = true;
        this.notFound = false;
        this.archived = false;
        this.keptEdits = false;
        this.restoreError = '';
        this.spec = undefined;
        try {
            const out = await loadStudio({ formId: session.formId });
            if (session !== this._saveSession) {
                return;
            }
            this.formName = out.name;
            if (out.isArchived) {
                this.archived = true;
                return;
            }
            session.stamp = out.stamp;
            this.draftVersionId = out.draftVersionId;
            this.versionNumber = out.versionNumber;
            this.activeVersionNumber = out.activeVersionNumber;
            // from the server, so a failed picker call cannot make a published
            // form look unpublished to the link panels
            this.activeVersionId = out.activeVersionId || null;
            // validation rules get stable ids (translation keys follow them);
            // the next autosave persists the migration
            const spec = ensureRuleIds(JSON.parse(out.specJson));
            // `resolved` is a publish artifact (ARCH §5) — a draft seeded
            // from a published version inherits the frozen token snapshot,
            // and the viewer then ignores every theme change (resolved wins
            // over the live engine by contract). Authoring always runs the
            // engine live; Publish re-stamps `resolved` fresh.
            delete spec.resolved;
            this.spec = spec;
            this._history.reset(JSON.stringify(spec));
            this._syncHistoryFlags();
            this.isPublic = pendingAccess?.committed ?? Boolean(out.isPublic);
            this.isPublished = Boolean(out.isPublished);
            this.publicPage = out.publicPage;
            this.linkName = out.linkName;
            this.linkSuffix = out.linkSuffix;
            this.shortLinks = Boolean(out.shortLinks);
            this.everPublished = Boolean(out.everPublished);
            this.savingLinkName = false;
            this.settingsUrl = out.settingsUrl;
            this.copyStatus = '';
            this.objectApi =
                (this.spec.form && this.spec.form.targetObject) ||
                out.objectApi ||
                null;
            this._loadMappingFields();
            this.selection = null;
            this.buildPageIndex = 0;
            this.viewVersionId = null;
            this.viewSpec = null;
            this.viewEntry = null;
            this.saveState = 'saved';
            // not awaited — the picker is chrome, never a gate on first paint
            this._refreshVersions();
        } catch {
            if (session === this._saveSession) {
                this.notFound = true;
            }
        } finally {
            if (session === this._saveSession) {
                this.loading = false;
            }
        }
    }

    /** The picker is optional chrome — on failure fall back to the chip. */
    async _refreshVersions() {
        const session = this._saveSession;
        try {
            const versions = await listVersions({ formId: this.formId });
            if (session !== this._saveSession) {
                return;
            }
            this.versions = versions || [];
        } catch {
            if (session !== this._saveSession) {
                return;
            }
            // keep the id loadStudio gave: the picker failing says nothing
            // about whether a version is published
            this.versions = [];
            return;
        }
        const active = this.versions.find((v) => v.isPublished);
        this.activeVersionId = active ? active.id : null;
    }

    /** Native <option selected> only sets DEFAULT selectedness — after the
     *  user touches the select, the live value must be forced back in sync
     *  (e.g. "Back to draft" from the notice). */
    renderedCallback() {
        this._loadRecordFieldNames();
        if (this._editorRequest) {
            const { category, id } = this._editorRequest;
            const panel = this.template.querySelector('c-final-property-panel');
            if (panel) {
                this._editorRequest = null;
                this.template
                    .querySelector('c-final-builder-canvas')
                    ?.scrollToOwner(id);
                const opened = panel.reveal(category);
                if (category === 'visibility')
                    Promise.resolve(opened).then(() => {
                        if (this._helpOrigin === 'logic')
                            this.handleBackToPalette();
                        else this._returnToSource();
                    });
            }
        }
        if (this._restoreOrigin) {
            this._restoreOrigin = false;
            this._returnToSource();
        }
        if (this._focusAfterNotice !== undefined) {
            const id = this._focusAfterNotice;
            this._focusAfterNotice = undefined;
            const canvas = this.template.querySelector(
                'c-final-builder-canvas'
            );
            if (canvas) canvas.focusElement(id);
        }
        this._ensureLiveChoices();
        this._ensureObjectFields();
        this._observeWorkspace();
        // Design at narrow is a column filling the host (no guessed top-bar
        // height); the host class lets the stylesheet say so.
        this.classList.toggle(
            'st-host--fill',
            this.isNarrowEditing && this.isDesign
        );
        // The current LWC template compiler does not recognize inert yet.
        // Apply it to our own DOM so publishing blocks both pointer and keyboard edits.
        this.template
            .querySelector('.st-body')
            ?.toggleAttribute('inert', this.controlsLocked || this.mappingOpen);
        // The Mapping dialog is modal for screen readers too, not only for
        // the mouse and Tab.
        this.template
            .querySelector('.st-bar')
            ?.toggleAttribute('inert', this.mappingOpen);
        const sel = this.template.querySelector('.st-verselect');
        const current = this.selectedVersionId;
        if (sel && current && sel.value !== current) {
            sel.value = current;
        }
    }

    // ----- top bar -----

    /** Fallback when the versions list is unavailable. */
    get versionChip() {
        if (this.draftVersionId) {
            return `v${this.versionNumber} · Draft`;
        }
        return this.activeVersionNumber
            ? `v${this.activeVersionNumber} · Published`
            : 'Draft';
    }

    get hasVersions() {
        return this.versions.length > 0;
    }

    /** The one selectable state that edits: the draft, else the active. */
    get editableVersionId() {
        return this.draftVersionId || this.activeVersionId;
    }

    get selectedVersionId() {
        return this.viewVersionId || this.editableVersionId;
    }

    get loadingVersionText() {
        return this._versionRequest
            ? `Opening v${this._versionRequest.versionNumber}…`
            : '';
    }

    get versionOptions() {
        const current = this.selectedVersionId;
        return this.versions.map((v) => {
            let label = `v${v.versionNumber}`;
            if (v.isDraft) {
                label += ' · Draft';
            } else if (v.isPublished) {
                label += ' · Published';
            } else {
                // same word the read-only notice uses — one vocabulary
                label += ' · Archived';
            }
            return { id: v.id, label, selected: v.id === current };
        });
    }

    // ----- read-only version viewing -----

    get isReadOnly() {
        return Boolean(this.viewVersionId);
    }

    get isEditable() {
        return !this.isReadOnly;
    }

    get publishDisabled() {
        return (
            this.publishing ||
            this._confirmingPublish ||
            this.isReadOnly ||
            this.actionBusy ||
            this.objectSaving ||
            this.exiting
        );
    }

    get editorLocked() {
        return this.publishing;
    }

    /** UI-only lock for the controls that would conflict with "Back to forms"
     *  while it saves. Deliberately NOT part of editorLocked, which also guards
     *  _mutate and handleSpecChange: an edit that lands mid-exit must still be
     *  recorded so the exit's revision check can see it, not be dropped. */
    get settingsDisabled() {
        return this.editorLocked || this.exiting;
    }

    get controlsLocked() {
        return this.settingsDisabled || this.objectSaving;
    }

    get modeDisabled() {
        return this.isReadOnly || this.controlsLocked;
    }

    get actionsDisabled() {
        return this.actionBusy || this.controlsLocked;
    }

    get exitDisabled() {
        return this.controlsLocked || this.actionBusy;
    }

    get publishLabel() {
        return this.publishing ? 'Publishing…' : 'Publish';
    }

    get readOnlyTitle() {
        const v = this.viewEntry;
        if (!v) {
            return '';
        }
        const kind = v.isPublished ? 'published' : 'archived';
        return `Viewing v${v.versionNumber} (${kind}) — read-only.`;
    }

    get readOnlyText() {
        const target = this.draftVersionId ? 'draft' : 'current version';
        return `Switch to the ${target} to edit.`;
    }

    get backToEditableLabel() {
        return this.draftVersionId
            ? 'Back to draft'
            : 'Back to current version';
    }

    async handleVersionChange(event) {
        if (this.controlsLocked) {
            return;
        }
        this.handleObjectCancel();
        this.closeSettings();
        const picker = event.target;
        const id = picker.value;
        if (!id || id === this.editableVersionId) {
            this.handleBackToEditable();
            return;
        }
        const entry = this.versions.find((v) => v.id === id);
        if (!entry) {
            return;
        }
        // Native selects change immediately. Keep the visible option paired
        // with the spec on screen until the requested version can be shown.
        picker.value = this.selectedVersionId;
        const request = { versionNumber: entry.versionNumber };
        this._versionRequest = request;
        // flush a pending edit BEFORE the read-only guards arm — switching
        // to view history must never eat the draft's last keystrokes
        if (this.saveState !== 'saved') {
            const saved = await this._save();
            if (request !== this._versionRequest) return;
            if (!saved) {
                this._versionRequest = null;
                return;
            }
        }
        try {
            const json = await getSpec({ versionId: id });
            if (request !== this._versionRequest) return;
            // The author can still edit while the history read is pending.
            if (this.isEditable && this.saveState !== 'saved') {
                const saved = await this._save();
                if (request !== this._versionRequest) return;
                if (!saved) {
                    this._versionRequest = null;
                    return;
                }
            }
            this.capturePreviewSession();
            // read-only viewing KEEPS `resolved` — the frozen tokens ARE the
            // published render; stripping is only for specs re-entering the
            // editor (see _load)
            const arriving = !this.viewVersionId;
            this.viewSpec = JSON.parse(json);
            this.viewEntry = entry;
            this.viewVersionId = id;
            this._versionRequest = null;
            this.selection = null;
            this.propsOpen = false;
            // Arriving from the draft shows the read-only notice, not a hidden
            // pane; hopping between two history versions keeps the layout.
            if (arriving) {
                this.previewExpanded = false;
            }
        } catch {
            if (request !== this._versionRequest) return;
            this._versionRequest = null;
        }
    }

    cancelVersionRequest() {
        this._versionRequest = null;
    }

    handleBackToEditable() {
        this._versionRequest = null;
        // Only leaving a displayed history version collapses the preview.
        if (this.viewVersionId) {
            this.previewExpanded = false;
        }
        this.viewVersionId = null;
        this.viewSpec = null;
        this.viewEntry = null;
    }

    get savedText() {
        return {
            saved: '✓ All changes saved',
            dirty: 'Unsaved changes',
            saving: 'Saving…',
            error: 'Draft couldn’t be saved. Your edits are still here.',
            stale: STALE_REFUSAL
        }[this.saveState];
    }

    /** Covers a stale tab too: both show the error style and one button. */
    get saveFailed() {
        return this.saveState === 'error' || this.isStale;
    }

    /** Another tab saved or published since this one loaded (review 7-2).
     *  Autosave stays off until Reload: saving would replace their work. */
    get isStale() {
        return this.saveState === 'stale';
    }

    get retrySaveLabel() {
        return this.isStale ? 'Reload' : 'Retry save';
    }

    get saveStatusClass() {
        return this.saveFailed
            ? 'st-save-status st-save-status--error'
            : 'st-save-status';
    }

    get publishRetryLabel() {
        return 'Retry publishing';
    }

    handleRetrySave() {
        if (this.controlsLocked) {
            return;
        }
        if (this.isStale) {
            this._load();
        } else {
            this._save();
        }
    }

    get isDesign() {
        return this.mode === 'design';
    }

    get isTranslate() {
        return this.mode === 'translate';
    }

    get showTranslatePane() {
        return !this.translatePreview;
    }

    get translateClass() {
        return this.mode === 'translate' ? 'st-mode on' : 'st-mode';
    }

    get isTranslatePressed() {
        return String(this.mode === 'translate');
    }

    /** "Preview in French": only in Translate mode, with a language picked,
     *  while the pane (not the preview) is showing. */
    get showPreviewInLanguage() {
        return (
            this.isTranslate &&
            !this.isReadOnly &&
            Boolean(this.translateLang && this.translateLang.code) &&
            !this.translatePreview
        );
    }

    get previewInLanguageLabel() {
        return `Preview in ${this.translateLang ? this.translateLang.label : ''}`;
    }

    get translatePreviewLanguage() {
        return this.translateLang ? this.translateLang.code : null;
    }

    get translateLanguageCode() {
        return this.translateLang ? this.translateLang.code : undefined;
    }

    get stagedUploads() {
        return this.spec?.settings?.uploads?.transport === 'stagedV1';
    }

    get availability() {
        return this.spec?.settings?.availability || {};
    }

    get availabilityStatus() {
        const availability = this.availability;
        if (availability.status === 'closed') {
            return 'Closed';
        }
        if (availability.opensAt || availability.closesAt) {
            return 'Scheduled';
        }
        return 'Accepting responses';
    }

    get accessStatus() {
        return this.isPublic ? 'Public access on' : 'Public access off';
    }

    get emailsStatus() {
        return emailsStatus(this.spec);
    }

    get connectionStatus() {
        if (!this.objectApi) {
            return 'Not connected';
        }
        return this.objectApi;
    }

    get settingsTitle() {
        return {
            connection: 'Connected object',
            availability: 'Availability',
            access: 'Access & invitations',
            emails: 'Emails'
        }[this.settingsSection];
    }

    get surveyContextTitle() {
        return this.objectApi || 'No object connected';
    }

    get surveyContextDetail() {
        if (!this.objectApi) {
            return 'Connect an object to unlock Autofill, mapping steps and invitations.';
        }
        return this.objectUsesText;
    }

    get objectSaveText() {
        if (this.objectSaving) {
            return 'Saving connection…';
        }
        if (this.objectError) {
            return 'Connection not saved.';
        }
        return this.savedText;
    }

    get publicSaveText() {
        if (this.togglingPublic) {
            return 'Saving access…';
        }
        if (this.publicError) {
            return `Access not saved — ${this.publicError}`;
        }
        return this.publicSaved
            ? '✓ Access saved immediately'
            : 'Changes here save immediately';
    }

    get buildClass() {
        return this.mode === 'build' ? 'st-mode on' : 'st-mode';
    }

    get designClass() {
        return this.mode === 'design' ? 'st-mode on' : 'st-mode';
    }

    get isBuildPressed() {
        return String(this.mode === 'build');
    }

    get isDesignPressed() {
        return String(this.mode === 'design');
    }

    /** Top-bar read-only pill — the left notice alone was too easy to miss. */
    get readOnlyBadge() {
        const v = this.viewEntry;
        return v ? `Read-only · viewing v${v.versionNumber}` : 'Read-only';
    }

    previewSession;

    // ----- narrow workspace: Editor / Preview tabs (DEFERRED 49) -----

    /** True while the WORKSPACE box (not the window: the Studio also runs in
     *  a VF page and a LEX tab narrower than the screen) is under
     *  NARROW_WORKSPACE_PX wide. Layout only, like previewExpanded: never the
     *  spec, undo history, autosave or storage. */
    narrow = false;

    /** What the narrow workspace shows: 'editor' | 'preview' | 'nosy'. Kept
     *  across mode switches (shownTab covers a mode without that tab);
     *  resets when another form loads. */
    narrowTab = 'editor';
    nosyOpen = tabFlag('nosyOpen');
    guideId;
    guideTrial;
    guideTool;
    workspaceWidth = 0;
    guideAnnouncement = '';
    get showNosy() {
        return this.nosyOpen && !this.isReadOnly;
    }
    get showNosyButton() {
        return !this.isReadOnly;
    }
    get guideTopic() {
        return (
            this.guideId ||
            MODE_GUIDE[this.mode] ||
            suggested(this.spec, this.selectedQuestionId, this.guideTool)
        );
    }
    get helpTarget() {
        if (
            !this.showNosy ||
            !['visibility', 'checks'].includes(this.guideTopic)
        )
            return null;
        const row = exampleFor(
            this.spec,
            this.selectedQuestionId,
            this.guideTopic
        );
        if (!row) return null;
        const target = { topic: this.guideTopic, id: row.el.id };
        if (target.topic === 'checks' && this.guideTrial?.id === target.id)
            target.trial = this.guideTrial.value;
        return target;
    }
    get nosyTabSelected() {
        return String(this.shownTab === 'nosy');
    }
    get nosyTabIndex() {
        return this.shownTab === 'nosy' ? '0' : '-1';
    }
    get finishCompact() {
        return this.showNosy && this.workspaceWidth < NOSY_FINISH_PX;
    }
    get guideCanPublish() {
        return !this.publishDisabled;
    }
    get nosyStage() {
        return this.template.querySelector('c-final-preview-stage');
    }
    get nosyPanel() {
        return this.template.querySelector('c-final-nosy-panel');
    }
    _openNosy() {
        if (this.isReadOnly) return;
        this.nosyOpen = tabFlag('nosyOpen', true);
        this.previewExpanded = false;
        Promise.resolve().then(() =>
            this.template
                .querySelector('c-final-builder-canvas')
                ?.scrollToOwner(this.selectedQuestionId)
        );
    }
    toggleNosy() {
        if (
            this.showNosy &&
            (!this.isNarrowEditing || this.narrowTab === 'nosy')
        ) {
            this.closeNosy();
            return;
        }
        this._openNosy();
        if (this.isNarrowEditing) this._setNarrowTab('nosy');
        Promise.resolve().then(() => this.nosyPanel?.focusGuide());
    }
    closeNosy() {
        if (this.narrowTab === 'nosy') this._setNarrowTab('editor');
        this.nosyOpen = tabFlag('nosyOpen', false);
        this.guideTrial = null;
        this.guideId = null;
        this.template.querySelector('.st-nosy')?.focus();
    }
    handleGuide(event) {
        this.guideTrial = null;
        this.guideId = event.detail.id || null;
    }
    handleGuideTool(event) {
        this.guideId = null;
        this.guideTool =
            event.detail.key === 'logic' ? 'testing' : event.detail.key;
    }
    handleTryCheck(event) {
        // A trial belongs to this guide only. The viewer evaluates it with
        // the live rules without changing answers or the draft.
        this.guideTrial = event.detail;
    }
    /** Runs `then` in Build: now, or once its preview has the form in it. */
    _inBuild(then) {
        if (this.mode === 'build') {
            then();
            return;
        }
        this.handleModeBuild();
        this._whenPreviewReady = then;
    }
    handleTryAnswer(event) {
        this._inBuild(() => this._tryAnswer(event.detail));
    }
    _tryAnswer({ source, id, value }) {
        const stage = this.nosyStage;
        if (!stage?.setPreviewAnswer(source, value)) {
            this.nosyPanel?.showResult('This input is unavailable in Preview.');
            return;
        }
        this.guideTrial = null;
        if (this.isNarrowEditing) this._setNarrowTab('preview');
        Promise.resolve().then(() => {
            const result = stage.showPreviewTarget(id);
            const row = exampleFor(this.spec, id, this.guideTopic);
            const message =
                this.guideTopic === 'checks'
                    ? stage.checkPreviewAnswer(id, value)
                    : result;
            this.guideAnnouncement =
                (row?.el.label || 'Question') +
                ' · ' +
                (message || 'Preview updated');
            if (this.isNarrowEditing)
                this.template.querySelector('[data-np="preview"]')?.focus();
        });
    }
    handleShowGuide(event) {
        const { topic, id, mapping } = event.detail;
        if (this.isReadOnly || this.controlsLocked) return;
        if (topic === 'publish') {
            this.handlePublish();
            return;
        }
        if (topic === 'emails') {
            this._openSettings('emails');
            this._settingsFromNosy = true;
            return;
        }
        if (topic === 'translate') {
            this._setNarrowTab('editor');
            this.handleModeTranslate();
            // the full preview may be covering the pane
            this.translatePreview = false;
            Promise.resolve().then(() =>
                this.template
                    .querySelector('c-final-translate-pane')
                    ?.focusLanguage()
            );
            return;
        }
        if (topic === 'look') {
            this._setNarrowTab('editor');
            this.handleModeDesign();
            // the picker lives in the settings an expanded preview hides
            this.previewExpanded = false;
            Promise.resolve().then(() =>
                this.template
                    .querySelector('c-final-design-panel')
                    ?.openThemeGallery()
            );
            return;
        }
        // Everything else is edited or tried in Build.
        this.handleModeBuild();
        if (topic === 'testing') {
            if (this.isNarrowEditing) this._setNarrowTab('preview');
            Promise.resolve().then(() => this.nosyStage?.focusTesting());
            return;
        }
        this.previewExpanded = false;
        if (this.isNarrowEditing) this._setNarrowTab('editor');
        if (topic === 'mapping' && usesMappingSteps(this.formType)) {
            this._helpOrigin = 'nosy';
            this._openMapping(mapping);
            return;
        }
        if (!id || topic === 'autofill') {
            this.toolsCollapsed = false;
            this.propsOpen = false;
            const source = this.spec.settings?.prefill?.autofillRules?.find(
                (r) => r.mappings?.some((a) => a.to === id)
            );
            Promise.resolve().then(() =>
                this.template
                    .querySelector('c-final-field-palette')
                    ?.showGuideTool(topic, source?.id)
            );
            return;
        }
        this._helpOrigin = 'nosy';
        this.handleLogicJump({
            detail: {
                kind: 'element',
                id,
                category: topic === 'mapping' ? 'binding' : topic
            }
        });
    }

    /** A change-dot on the Editor tab: the selection changed while the
     *  Preview tab was showing, and the inspector is waiting on Editor. */
    editorDot = false;

    /** Polite live-region line for that same change. */
    narrowNote = '';

    /** Page scroll remembered per tab: { editor: y, preview: y }. */
    _narrowScroll = {};

    /** One ResizeObserver on `.st-workspace-container`. That box has
     *  `container-type: inline-size`, so its width never depends on its
     *  content and the observer can't feed back into itself. */
    _observeWorkspace() {
        const box = this.template.querySelector('.st-workspace-container');
        if (box === this._workspaceBox) {
            return;
        }
        this._unobserveWorkspace();
        this._workspaceBox = box || undefined;
        if (!box || typeof ResizeObserver === 'undefined') {
            return;
        }
        this._workspaceRO = new ResizeObserver((entries) => {
            const rect = entries && entries[0] && entries[0].contentRect;
            const width = rect ? rect.width : box.clientWidth;
            // a hidden host (background LEX tab) reports 0: keep the layout
            if (width > 0) {
                this.workspaceWidth = width;
                this.narrow = width < NARROW_WORKSPACE_PX;
            }
        });
        this._workspaceRO.observe(box);
    }

    _unobserveWorkspace() {
        if (this._workspaceRO) {
            this._workspaceRO.disconnect();
            this._workspaceRO = undefined;
        }
        this._workspaceBox = undefined;
    }

    /** Narrow applies to Build and Design; Translate keeps its own layout
     *  until Nosy needs a tab there. Read-only history keeps its notice +
     *  preview. */
    get isNarrowEditing() {
        const nosyTab =
            this.showNosy &&
            this.workspaceWidth > 0 &&
            this.workspaceWidth < NOSY_DOCK_PX;
        return (
            (nosyTab || (this.narrow && !this.isTranslate)) && !this.isReadOnly
        );
    }

    /** The tabs on screen. Translate has its preview inside its own pane. */
    get _tabOrder() {
        return [
            'editor',
            ...(this.isTranslate ? [] : ['preview']),
            ...(this.showNosy ? ['nosy'] : [])
        ];
    }

    /** The selected tab, or Editor while this mode has no such tab. */
    get shownTab() {
        return this._tabOrder.includes(this.narrowTab)
            ? this.narrowTab
            : 'editor';
    }

    get showPreviewTab() {
        return !this.isTranslate;
    }

    get narrowTabsLabel() {
        return this.isTranslate ? 'Editor or Nosy' : 'Editor or preview';
    }

    get showNarrowTabs() {
        return this.isNarrowEditing;
    }

    /** The preview's Expand control means "hide the editing panes", which the
     *  Preview tab already does: no control while narrow. The flag itself is
     *  kept, so widening restores an expanded preview untouched. */
    get previewExpandable() {
        return !this.isNarrowEditing;
    }

    get editorTabSelected() {
        return String(this.shownTab === 'editor');
    }

    get previewTabSelected() {
        return String(this.shownTab === 'preview');
    }

    // roving tabindex: ONE tab stop, the selected tab
    get editorTabIndex() {
        return this.shownTab === 'editor' ? '0' : '-1';
    }

    get previewTabIndex() {
        return this.shownTab === 'preview' ? '0' : '-1';
    }

    get barClass() {
        return this.isNarrowEditing ? 'st-bar st-bar--narrow' : 'st-bar';
    }

    /** Names the tabpanel (a static id, so LWC can scope it; the text follows
     *  the selected tab). */
    get narrowPanelLabel() {
        if (this.shownTab === 'nosy') return 'Nosy';
        return this.isNarrowEditing
            ? this.shownTab === 'preview'
                ? 'Preview'
                : 'Editor'
            : '';
    }

    get bodyRole() {
        return this.isNarrowEditing ? 'tabpanel' : undefined;
    }

    /** The element that scrolls the page: the nearest scrolling ancestor
     *  (LEX scrolls a div, not the window), else the window. */
    _scroller() {
        let node = this.template.host.parentNode;
        while (node && node.nodeType === 1) {
            const oy = window.getComputedStyle(node).overflowY;
            if (
                (oy === 'auto' || oy === 'scroll') &&
                node.scrollHeight > node.clientHeight
            ) {
                return node;
            }
            node = node.parentNode || node.host;
        }
        return null;
    }

    _readScroll() {
        const box = this._scroller();
        return box ? box.scrollTop : window.scrollY || 0;
    }

    _writeScroll(y) {
        const box = this._scroller();
        if (box) {
            box.scrollTop = y;
        } else {
            window.scrollTo(0, y);
        }
    }

    /** Switch halves: remember where the leaving tab was scrolled and put the
     *  arriving one back once it has rendered. */
    _setNarrowTab(next) {
        if (next === this.narrowTab) {
            return;
        }
        this._narrowScroll[this.narrowTab] = this._readScroll();
        this.narrowTab = next;
        if (next === 'editor') {
            this.editorDot = false;
            this.narrowNote = '';
        }
        const y = this._narrowScroll[next] || 0;
        // eslint-disable-next-line @lwc/lwc/no-async-operation -- must wait for the re-render that shows the other half
        requestAnimationFrame(() => this._writeScroll(y));
    }

    handleNarrowTab(event) {
        this._setNarrowTab(event.currentTarget.dataset.np);
    }

    /** Tabs pattern: Left/Right wrap, Home/End jump; moving selects. The
     *  tabs stay mounted, so focus can move before the re-render. */
    handleNarrowTabKeydown(event) {
        const order = this._tabOrder;
        const at = order.indexOf(this.shownTab);
        let next;
        if (event.key === 'ArrowRight') {
            next = order[(at + 1) % order.length];
        } else if (event.key === 'ArrowLeft') {
            next = order[(at + order.length - 1) % order.length];
        } else if (event.key === 'Home') {
            next = order[0];
        } else if (event.key === 'End') {
            next = order[order.length - 1];
        } else {
            return;
        }
        event.preventDefault();
        this._setNarrowTab(next);
        this.template.querySelector(`[data-np="${next}"]`)?.focus();
    }

    /** Workspace layout only — never the spec, undo history, autosave or
     *  storage. The ONE preview stage stays mounted (its answers, device and
     *  zoom live there); the flag just hides the editing panes around it. */
    previewExpanded = false;

    /** The Build tools column (palette ⇄ properties) can fold into a narrow
     *  strip. Same rules as previewExpanded: a workspace preference, never the
     *  spec, undo history, autosave or storage; it resets when another form
     *  loads and survives Build/Design switches for the same form. */
    toolsCollapsed = false;

    /** Mirrors the template's branch order (read-only → Design → Build) so
     *  the Build sizing rules never touch Design or history. */
    get bodyClass() {
        let cls = 'st-body';
        if (this.showNosy) cls += ' st-body--nosy';
        if (this.isTranslate) cls += ' st-body--translate';
        if (!this.isReadOnly && !this.isDesign && !this.isTranslate) {
            cls += ' st-body--build';
        }
        if (this.isNarrowEditing) {
            // Both halves stay MOUNTED; CSS hides the other one (never
            // lwc:if), so typed test answers, the selection and unapplied
            // inspector edits survive switching. Expanded has no meaning here.
            // Translate has one pane or its full preview, so its Editor tab
            // must not wear np-editor, which hides previews.
            const tab =
                this.isTranslate && this.shownTab === 'editor'
                    ? 'translate'
                    : this.shownTab;
            cls += ` st-body--narrow st-body--np-${tab}`;
        } else if (this.previewExpanded) {
            cls += ' st-body--expanded';
        }
        if (this.objectSaving) {
            // inert while the object saves (controlsLocked); the fade shows it
            cls += ' st-body--busy';
        }
        return cls;
    }

    /** The folded state only applies to the wide workspace: while narrow the
     *  Editor tab must always show its content. The flag itself is kept. */
    get toolsFolded() {
        return this.toolsCollapsed && !this.isNarrowEditing;
    }

    get toolsToggleVisible() {
        return !this.isNarrowEditing;
    }

    get toolsClass() {
        return this.toolsFolded
            ? 'st-left st-left--build st-left--collapsed'
            : 'st-left st-left--build';
    }

    get toolsOpen() {
        return !this.toolsFolded;
    }

    get toolsExpandedAria() {
        return String(!this.toolsFolded);
    }

    get toolsToggleLabel() {
        return this.toolsFolded ? 'Show tools' : 'Collapse tools';
    }

    get toolsGlyph() {
        return this.toolsFolded ? '»' : '«';
    }

    handleToolsToggle() {
        this.toolsCollapsed = !this.toolsCollapsed;
    }

    handlePreviewExpand(event) {
        this.previewExpanded = Boolean(event.detail?.expanded);
    }

    /** Show the properties for the current selection. In the normal workspace
     *  that also reopens a collapsed tools column. While the preview is
     *  expanded the panes stay hidden and the collapse preference is left
     *  alone; it comes back with the layout. */
    _revealProperties() {
        this.propsOpen = true;
        if (!this.previewExpanded) {
            this.toolsCollapsed = false;
        }
    }

    /** Design › Finish: the after-submit outcome the preview is showing
     *  (an id, or 'else'), or null while it shows the form. */
    previewOutcome = null;

    handleOutcomePreview(event) {
        this.previewOutcome = event.detail.id;
    }

    handleOutcomeClose() {
        this.previewOutcome = null;
    }

    handlePreviewSessionConsumed() {
        this.previewSession = undefined;
        const then = this._whenPreviewReady;
        this._whenPreviewReady = null;
        if (!then) return;
        // The form reports in while it is still setting itself up.
        Promise.resolve().then(() => {
            if (this.mode === 'build' && this.nosyStage) then();
        });
    }

    capturePreviewSession() {
        this._whenPreviewReady = null; // the person moved on
        if (!this.isReadOnly) {
            this.previewSession = this.template
                .querySelector('c-final-preview-stage')
                ?.getSession();
        }
        this.previewOutcome = null;
    }

    handleModeBuild() {
        if (this.isReadOnly) {
            return;
        }
        if (this.mode !== 'build') {
            this.capturePreviewSession();
            this.previewExpanded = false;
        }
        this.translatePreview = false;
        this.mode = 'build';
        this.settingsMenuOpen = false;
    }

    handleModeDesign() {
        if (this.isReadOnly) {
            return;
        }
        if (this.mode !== 'design') {
            this.capturePreviewSession();
            this.previewExpanded = false;
        }
        this.translatePreview = false;
        this.mode = 'design';
        this.settingsMenuOpen = false;
    }

    handleModeTranslate() {
        if (this.isReadOnly) {
            return;
        }
        if (this.mode !== 'translate') {
            this.capturePreviewSession();
            this.previewExpanded = false;
            this.translatePreview = false;
            this.mode = 'translate';
            this._loadLanguages();
            // Texts of deleted questions, options and rules leave the
            // translation tables here, as one normal (undoable) edit.
            const pruned = pruneTranslations(this.spec);
            if (JSON.stringify(pruned) !== JSON.stringify(this.spec)) {
                this.handleSpecChange({ detail: { spec: pruned } });
            }
        }
        this.settingsMenuOpen = false;
    }

    /** The org's active languages, asked for once; the pane falls back to a
     *  short built-in list if this fails. */
    _loadLanguages() {
        if (this._languagesRequested) {
            return;
        }
        this._languagesRequested = true;
        Promise.resolve(listLanguages())
            .then((list) => {
                this.orgLanguages = Array.isArray(list) ? list : [];
            })
            .catch(() => {
                this._languagesRequested = false;
            });
    }

    handleTranslateLanguage(event) {
        const { code, label } = event.detail || {};
        this.translateLang = code ? { code, label } : null;
    }

    handlePreviewInLanguage() {
        if (this.showPreviewInLanguage) {
            this.translatePreview = true;
        }
    }

    handleTranslatePreviewExpand(event) {
        // the stage's "Collapse preview" goes back to the Translate screen
        if (!event.detail?.expanded) {
            this.translatePreview = false;
        }
    }

    // ----- the Autofill rule dialog (IMPL_PLAN_F2_AUTOFILL 6.1, D65) -----

    get _autofillRules() {
        return this.spec?.settings?.prefill?.autofillRules || [];
    }

    /** From the rail: a rule to edit, or null for a new one. */
    handleEditAutofillRule(event) {
        event.stopPropagation();
        const rule = event.detail && event.detail.rule;
        this._autofillIsNew = !rule;
        this.autofillDraft = rule || null;
        this._autofillOriginal = rule ? JSON.stringify(rule) : null;
        this.autofillDirty = false;
        this.autofillOpen = true;
    }

    /** Another enabled link rule besides this one (a link carries one record). */
    get autofillHasOtherLinkRule() {
        const id = this.autofillDraft && this.autofillDraft.id;
        return this._autofillRules.some(
            (r) => r.enabled && r.source?.type === 'link' && r.id !== id
        );
    }

    handleAutofillDraft(event) {
        event.stopPropagation();
        this.autofillDraft = event.detail.rule;
        this.autofillDirty = this._autofillIsNew
            ? true
            : JSON.stringify(this.autofillDraft) !== this._autofillOriginal;
    }

    /** Apply: problems stop it and show; otherwise the rule joins the form. */
    handleAutofillApply() {
        const editor = this.template.querySelector(
            'c-final-autofill-rule-editor'
        );
        if (editor && editor.reportProblems().length) {
            return;
        }
        const rule = editor ? editor.rule : this.autofillDraft;
        if (rule && !this.isReadOnly) {
            const rules = JSON.parse(JSON.stringify(this._autofillRules));
            const at = rules.findIndex((r) => r.id === rule.id);
            if (at >= 0) {
                rules[at] = rule;
            } else {
                rules.push(rule);
            }
            const next = JSON.parse(JSON.stringify(this.spec));
            next.settings = next.settings || {};
            next.settings.prefill = next.settings.prefill || {};
            next.settings.prefill.rulesVersion = 1;
            next.settings.prefill.autofillRules = rules;
            this.handleSpecChange({ detail: { spec: next } });
        }
        this._closeAutofill();
    }

    handleAutofillDismiss() {
        this._closeAutofill();
    }

    _closeAutofill() {
        this.autofillOpen = false;
        this.autofillDraft = null;
        this.autofillDirty = false;
        this._autofillOriginal = null;
    }

    // ----- calculated answers (#78, CALCULATED_ANSWERS_SPEC §11) -----

    /** What the inspector needs to show a formula and check names. */
    get formulaContext() {
        const selfId = this.selectedNode && this.selectedNode.id;
        return {
            questions: readableQuestions(this.spec),
            taken: [...takenNames(this.spec, selfId)],
            // on Forms a calculated answer can't take a field's name (§6)
            objectFields: this.formObjectFields.map((f) =>
                f.apiName.toLowerCase()
            ),
            calculated: this.previewValues.calculated || {}
        };
    }

    /** What Insert answer offers under a text box (DEFERRED 80). */
    get answerQuestions() {
        return answerQuestions(this.spec, this.recordFieldNames);
    }

    // ----- fields of the record in the link, inside text (DEFERRED 80) -----

    /** What each one reads as: { FirstName: 'Contact First Name' }. */
    recordFieldNames = {};
    _namesFor = '';
    /** The text box the field dialog is open for: { insert, cancel }. */
    recordFieldFor = null;

    get recordSource() {
        return recordSource(this.spec);
    }

    get recordGuestFields() {
        return this.spec?.settings?.linkRecord?.guestFields || [];
    }

    get recordFieldAbout() {
        if (this.isSurvey) {
            return 'Show a field of the record this survey is about, from a personal link or a record page.';
        }
        const record =
            this.formType === FORM
                ? 'the record this form is editing, or the one a personal link is made for'
                : 'the record a personal link is made for';
        return `Show a field of ${record}. You make the links in Build › Autofill.`;
    }

    async _loadRecordFieldNames() {
        const fields = recordFieldsIn(this.spec);
        const { objectApi } = this.recordSource;
        const key = `${objectApi}|${fields}`;
        if (!fields.length || !objectApi || key === this._namesFor) return;
        this._namesFor = key;
        const names = await recordFieldNames(objectApi, fields);
        if (key === this._namesFor) this.recordFieldNames = names;
    }

    handlePickRecordField(event) {
        event.stopPropagation();
        if (this.isReadOnly || this.editorLocked) return;
        this.recordFieldFor = event.detail;
    }

    handleRecordFieldDismiss() {
        const { cancel } = this.recordFieldFor;
        this.recordFieldFor = null;
        // back to Insert answer, once the dialog is gone
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        setTimeout(() => cancel?.(), 0);
    }

    handleRecordFieldInsert() {
        const editor = this.template.querySelector(
            'c-final-record-field-editor'
        );
        if (!editor.reportValidity()) return;
        const { objectApi, field, name, backup, guests } = editor.choice;
        const { insert } = this.recordFieldFor;
        this.recordFieldFor = null;
        this.recordFieldNames = { ...this.recordFieldNames, [field]: name };
        this._allowGuests(field, guests, objectApi);
        // once the panels hold the form with the tick in it: the text change
        // they send next is built on their copy
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        setTimeout(
            () =>
                insert(
                    { id: RECORD + field, name, record: true, guests },
                    backup
                ),
            0
        );
    }

    handleRecordGuests(event) {
        event.stopPropagation();
        const { field, allowed } = event.detail;
        this._allowGuests(field, allowed);
    }

    /** A survey's object is its own setting; other links carry this one. */
    _allowGuests(field, allowed, objectApi) {
        this.handleSpecChange({
            detail: {
                spec: withRecordField(
                    this.spec,
                    field,
                    allowed,
                    this.isSurvey ? '' : objectApi
                )
            }
        });
    }

    /** A Form's object fields, for formula names (#78 §6): [{apiName, label}]. */
    formObjectFields = [];
    _objectFieldsFor = null;

    _ensureObjectFields() {
        const objectApi = this.formType === FORM ? this.objectApi : null;
        if (!objectApi || objectApi === this._objectFieldsFor) {
            return;
        }
        this._objectFieldsFor = objectApi;
        describeFields({ objectApi })
            .then((fields) => {
                if (this._objectFieldsFor !== objectApi) return;
                this.formObjectFields = (fields || [])
                    .filter((f) => f && f.apiName)
                    .map((f) => ({ apiName: f.apiName, label: f.label }));
            })
            .catch(() => {
                this.formObjectFields = [];
            });
    }

    /** The Build preview worked something out (Studio only). */
    handlePreviewValues(event) {
        this.previewValues = event.detail || { answers: {}, calculated: {} };
    }

    get previewAnswers() {
        return this.previewValues.answers || {};
    }

    handleEditFormula(event) {
        this.formulaEditId = event.detail && event.detail.id;
        this.formulaDirty = false;
    }

    get formulaEditElement() {
        if (!this.formulaEditId || !this.spec) return null;
        const found = this._findElement(this.spec, this.formulaEditId);
        return found ? found.element : null;
    }

    get formulaDialogLabel() {
        const el = this.formulaEditElement;
        return `Edit formula: ${(el && el.label) || 'Calculated answer'}`;
    }

    get formulaDialogDescription() {
        const config = (this.formulaEditElement || {}).config || {};
        const words = {
            checkbox: 'Checkbox',
            currency: 'Currency',
            date: 'Date',
            number: 'Number',
            percent: 'Percent',
            text: 'Text'
        };
        const parts = [`Result type: ${words[config.resultType] || 'Number'}`];
        if (['number', 'currency', 'percent'].includes(config.resultType)) {
            const places = Number.isInteger(config.decimals)
                ? config.decimals
                : 2;
            parts.push(`${places} decimal place${places === 1 ? '' : 's'}`);
            parts.push(
                config.blanks === 'blank'
                    ? 'blank answers stay blank'
                    : 'blank answers count as zero'
            );
        }
        return parts.join(' · ');
    }

    handleFormulaDraft(event) {
        event.stopPropagation();
        this.formulaDirty = true;
    }

    /** Apply: a formula that can't be read (an unclosed quote) stays open. */
    handleFormulaApply() {
        const editor = this.template.querySelector('c-final-formula-editor');
        const result = editor ? editor.storedFormula() : null;
        if (!result || !result.ok) {
            return;
        }
        const id = this.formulaEditId;
        this._mutate((spec) => {
            const found = this._findElement(spec, id);
            const el = found && found.element;
            if (!el) return false;
            el.config = { ...(el.config || {}), formula: result.value };
            return true;
        });
        this._closeFormulaEditor();
    }

    handleFormulaDismiss() {
        this._closeFormulaEditor();
    }

    _closeFormulaEditor() {
        this.formulaEditId = null;
        this.formulaDirty = false;
    }

    // ----- the Mapping dialog (IMPL_PLAN_F2_AUTOFILL 5.2, D64) -----

    /** From the rail's "Open mapping", or Go there with a step to show. */
    handleOpenMapping(event) {
        if (event) {
            event.stopPropagation();
        }
        this._openMapping(null);
    }

    _openMapping(target) {
        if (!usesMappingSteps(this.formType)) {
            return;
        }
        this._mappingOriginal = JSON.stringify(this.spec);
        this.mappingDraft = JSON.parse(this._mappingOriginal);
        this.mappingDirty = false;
        this.mappingFocus = target
            ? {
                  actionId: target.actionId,
                  section: target.section || null,
                  field: target.field,
                  n: (this.mappingFocus ? this.mappingFocus.n : 0) + 1
              }
            : null;
        this.mappingOpen = true;
    }

    handleMappingDraft(event) {
        event.stopPropagation();
        this.mappingDraft = event.detail.spec;
        this.mappingDirty =
            JSON.stringify(this.mappingDraft) !== this._mappingOriginal;
    }

    handleAutofillStatus(event) {
        event.stopPropagation();
        this.autofillStatus = event.detail.text || '';
        this.autofillStatusTone = event.detail.tone || '';
    }

    get autofillStatusClass() {
        return this.autofillStatusTone
            ? `st-map-status st-map-status--${this.autofillStatusTone}`
            : 'st-map-status';
    }

    handleMappingStatus(event) {
        event.stopPropagation();
        this.mappingStatus = event.detail.text || '';
        this.mappingStatusWarn = Boolean(event.detail.warn);
    }

    get mappingStatusClass() {
        return this.mappingStatusWarn
            ? 'st-map-status st-map-status--warn'
            : 'st-map-status';
    }

    /** Done: the draft becomes the form, as one undo step. */
    handleMappingDone() {
        const changed = this.mappingDirty && !this.isReadOnly;
        const draft = this.mappingDraft;
        this._closeMapping();
        if (changed) {
            this.handleSpecChange({ detail: { spec: draft } });
        }
    }

    handleMappingDismiss() {
        this._closeMapping();
    }

    _closeMapping() {
        this.mappingOpen = false;
        this.mappingDraft = null;
        this.mappingFocus = null;
        this.mappingDirty = false;
        this._mappingOriginal = null;
        if (this._helpOrigin) {
            this._restoreOrigin = true;
            return;
        }
        const palette = this.template.querySelector('c-final-field-palette');
        if (palette) {
            palette.focusMappingButton();
        }
    }

    handleSettingsToggle() {
        if (this.controlsLocked) return;
        this.closeActionDialog(false);
        this.settingsMenuOpen = !this.settingsMenuOpen;
        if (this.settingsMenuOpen) {
            Promise.resolve().then(() => {
                this.template.querySelector('.st-settings-item')?.focus();
            });
        }
    }

    handleSettingsKeydown(event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            this.closeSettings();
            return;
        }
        if (!this.settingsMenuOpen) {
            return;
        }
        const items = [...this.template.querySelectorAll('.st-settings-item')];
        if (!items.length) {
            return;
        }
        const current = event.target.closest?.('.st-settings-item');
        const currentIndex = Math.max(0, items.indexOf(current));
        let nextIndex;
        if (event.key === 'ArrowDown') {
            nextIndex = (currentIndex + 1) % items.length;
        } else if (event.key === 'ArrowUp') {
            nextIndex = (currentIndex - 1 + items.length) % items.length;
        } else if (event.key === 'Home') {
            nextIndex = 0;
        } else if (event.key === 'End') {
            nextIndex = items.length - 1;
        } else {
            return;
        }
        event.preventDefault();
        items[nextIndex].focus();
    }

    handleOpenSettings(event) {
        this._openSettings(event.currentTarget.dataset.section);
    }

    _openSettings(section) {
        this.settingsSection = section;
        this.settingsMenuOpen = false;
        this.settingsDrawerOpen = true;
        Promise.resolve().then(() => {
            this.template.querySelector('[data-id="settings-close"]')?.focus();
        });
    }

    closeSettings() {
        const wasOpen = this.settingsDrawerOpen;
        this.settingsMenuOpen = false;
        this.settingsDrawerOpen = false;
        const toNosy = this._settingsFromNosy && this.showNosy;
        this._settingsFromNosy = false;
        if (wasOpen) {
            Promise.resolve().then(() => {
                if (toNosy) {
                    this.nosyPanel?.focusGuide();
                    return;
                }
                this.template
                    .querySelector('[data-id="settings-trigger"]')
                    ?.focus();
            });
        }
    }

    handleCloseSettings() {
        const problem = this.template.querySelector(
            'c-final-studio-settings-panel'
        )?.linkProblem;
        this.closeSettings();
        if (problem && !this.linkAsk) this._showLinkNotice(problem);
    }

    handleDrawerFocusTrap() {
        this.template.querySelector('[data-id="settings-close"]')?.focus();
    }

    handleSettingsChange(event) {
        const changedSettings = event.detail || {};
        this._mutate((spec) => {
            spec.settings = {
                ...(spec.settings || {}),
                ...changedSettings
            };
        });
    }

    /**
     * DEFERRED 56: Settings › Access & invitations › Where people came from.
     * One row per utm value; null removes it, and an empty set removes the
     * whole `linkTracking` block so an untouched form's spec stays as it was.
     */
    handleLinkTrackingChange(event) {
        const { key, field } = event.detail || {};
        if (!['source', 'medium', 'campaign'].includes(key)) {
            return;
        }
        this._mutate((spec) => {
            const settings = { ...(spec.settings || {}) };
            const tracking = { ...(settings.linkTracking || {}) };
            if (field) {
                tracking[key] = field;
            } else {
                delete tracking[key];
            }
            if (Object.keys(tracking).length) {
                settings.linkTracking = tracking;
            } else {
                delete settings.linkTracking;
            }
            spec.settings = settings;
        });
    }

    get linkTracking() {
        return (
            (this.spec &&
                this.spec.settings &&
                this.spec.settings.linkTracking) ||
            {}
        );
    }

    /** Every field a question binds on the form's own object (lower-cased),
     *  for the tracking rows. A repeating group saves to its own object, so
     *  its fields are left out (publish and submit skip them too). */
    get boundFieldNames() {
        const out = [];
        for (const page of (this.spec && this.spec.pages) || []) {
            for (const section of page.sections || []) {
                if (section.repeat) continue;
                for (const el of section.elements || []) {
                    const field = el && el.binding && el.binding.field;
                    if (field) out.push(String(field).toLowerCase());
                }
            }
        }
        return out;
    }

    handleOpenConnectionFromContext() {
        this.settingsSection = 'connection';
        this.settingsDrawerOpen = true;
        Promise.resolve().then(() => {
            this.template.querySelector('[data-id="settings-close"]')?.focus();
        });
    }

    handleManageInvitations() {
        this[NavigationMixin.Navigate]({
            type: 'standard__objectPage',
            attributes: {
                objectApiName: 'Survey_Invitation__c',
                actionName: 'list'
            },
            state: { filterName: 'Recent' }
        });
    }

    // ----- Studio actions -----

    async handleActionSelect(event) {
        if (this.isReadOnly || this.actionBusy) return;
        const action = event.detail.value;
        if (!['clone', 'export', 'import', 'delete'].includes(action)) return;
        this.closeSettings();
        this.openActionDialog(action);
        if (action === 'export') await this.prepareExport();
        if (action === 'delete') await this.prepareDelete();
    }

    openActionDialog(action) {
        this.studioAction = action;
        this.actionDialogOpen = true;
        this.actionBusy = false;
        this.actionError = '';
        this.actionStatus = '';
        this.exportResult = undefined;
        this.exportFallbackText = '';
        this.importInspection = undefined;
        this.importPackageJson = '';
        this.actionSummary = undefined;
        this.actionLoadFailed = false;
    }

    handleActionCancel() {
        if (!this.actionBusy) this.closeActionDialog(true);
    }

    closeActionDialog(restoreFocus = true) {
        const wasOpen = this.actionDialogOpen;
        this.actionDialogOpen = false;
        this.actionBusy = false;
        this.actionError = '';
        this.actionStatus = '';
        if (wasOpen && restoreFocus) {
            Promise.resolve().then(() => {
                this.template
                    .querySelector('[data-id="actions-trigger"]')
                    ?.focus();
            });
        }
    }

    async prepareExport() {
        this.actionBusy = true;
        this.actionLoadFailed = false;
        this.actionError = '';
        this.actionStatus = 'Preparing the package…';
        try {
            this.exportResult = await exportForm({
                formId: this.formId,
                currentSpecJson: JSON.stringify(this.spec)
            });
        } catch (error) {
            this.actionLoadFailed = true;
            this.actionError =
                error?.body?.message || 'The form could not be exported.';
        } finally {
            this.actionBusy = false;
            this.actionStatus = '';
        }
    }

    async prepareDelete() {
        this.actionBusy = true;
        this.actionLoadFailed = false;
        this.actionError = '';
        this.actionStatus = 'Checking responses and related data…';
        try {
            this.actionSummary = await getActionSummary({
                formId: this.formId
            });
        } catch (error) {
            this.actionLoadFailed = true;
            this.actionError =
                error?.body?.message || 'Form details could not be loaded.';
        } finally {
            this.actionBusy = false;
            this.actionStatus = '';
        }
    }

    async handleActionRetry() {
        this.actionError = '';
        if (this.studioAction === 'export') await this.prepareExport();
        if (this.studioAction === 'delete') await this.prepareDelete();
    }

    async handleImportInspect(event) {
        if (this.actionBusy) return;
        this.importPackageJson = event.detail.packageJson;
        this.importInspection = undefined;
        this.actionError = '';
        this.actionBusy = true;
        this.actionStatus = 'Inspecting package…';
        try {
            this.importInspection = await inspectImport({
                packageJson: this.importPackageJson
            });
        } catch (error) {
            this.actionError =
                error?.body?.message || 'The package could not be inspected.';
        } finally {
            this.actionBusy = false;
            this.actionStatus = '';
        }
    }

    handleActionConfirm(event) {
        if (this.studioAction === 'clone') this.handleCloneConfirm(event);
        if (this.studioAction === 'export') this.handleExportConfirm();
        if (this.studioAction === 'import') this.handleImportConfirm(event);
        if (this.studioAction === 'delete') this.handleDeleteConfirm(event);
    }

    async handleCloneConfirm(event) {
        if (this.actionBusy || this.isReadOnly) return;
        this.actionBusy = true;
        this.actionError = '';
        try {
            const result = await cloneForm({
                formId: this.formId,
                currentSpecJson: JSON.stringify(this.spec),
                requestedName: event.detail.name
            });
            window.location.assign(studioUrl(result.formId));
        } catch (error) {
            this.actionError =
                error?.body?.message ||
                'The form could not be cloned. Try again.';
        } finally {
            this.actionBusy = false;
        }
    }

    handleExportConfirm() {
        if (!this.exportResult?.packageJson) return;
        this.actionError = '';
        // Always keep the raw package available to copy — some hosts (the VF
        // iframe) block the download silently, with no error to catch.
        this.exportFallbackText = this.exportResult.packageJson;
        try {
            const blob = new Blob([this.exportResult.packageJson], {
                type: 'application/json;charset=utf-8'
            });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = this.exportResult.fileName;
            anchor.style.display = 'none';
            document.body.appendChild(anchor);
            anchor.click();
            document.body.removeChild(anchor);
            // revoke only after the click has had time to start the download
            // eslint-disable-next-line @lwc/lwc/no-async-operation
            setTimeout(() => URL.revokeObjectURL(url), 10000);
        } catch {
            this.actionError =
                'This host blocked the download. Use "Copy the package" below.';
        }
    }

    async handleImportConfirm(event) {
        if (this.actionBusy) return;
        this.actionBusy = true;
        this.actionError = '';
        try {
            const result = await importForm({
                packageJson: this.importPackageJson,
                requestedName: event.detail.name,
                acceptedWarningCodes: event.detail.acceptedWarningCodes
            });
            window.location.assign(studioUrl(result.formId));
        } catch (error) {
            this.actionError =
                error?.body?.message || 'The form could not be imported.';
        } finally {
            this.actionBusy = false;
        }
    }

    async handleDeleteConfirm(event) {
        if (this.actionBusy) return;
        this.actionBusy = true;
        this.actionError = '';
        try {
            if (event.detail.operation === 'archive') {
                await archiveForm({ formId: this.formId });
            } else {
                await deleteForm({
                    formId: this.formId,
                    confirmationName: event.detail.confirmationName
                });
            }
            this.exitAfterLifecycleAction();
        } catch (error) {
            this.actionError =
                error?.body?.message ||
                'The form action could not be completed.';
        } finally {
            this.actionBusy = false;
        }
    }

    exitAfterLifecycleAction() {
        this.closeActionDialog(false);
        this.handleExit();
    }

    /**
     * Another tab (or person) archived this form while it was open here, and
     * a save or publish was refused. Autosave stops - no retry loop - and the
     * archived screen takes over. The spec stays in memory, still marked
     * unsaved, so Restore can save it (review 7-5).
     */
    _showArchivedKeepingEdits() {
        clearTimeout(this._saveTimer);
        this.saveState = 'dirty';
        this.keptEdits = true;
        this.closeSettings();
        this.closeActionDialog(false);
        this.archived = true;
    }

    async handleRestoreArchived() {
        if (this.restoreBusy) return;
        this.restoreBusy = true;
        this.restoreError = '';
        try {
            await restoreForm({ formId: this.formId });
        } catch (error) {
            this.restoreError =
                error?.body?.message || 'The form could not be restored.';
            this.restoreBusy = false;
            return;
        }
        try {
            if (this.keptEdits && this.spec) {
                // the edits made after the archive go into the draft first
                this.archived = false;
                this.keptEdits = false;
                const saved = await this._save();
                if (!saved) {
                    // Restored, but the save failed: the editor stays open
                    // with the usual "Your edits are still here" + Retry.
                    // Restore always lands a private draft.
                    this.isPublic = false;
                    this.isPublished = false;
                    return;
                }
            }
            await this._load();
        } finally {
            this.restoreBusy = false;
        }
    }

    handleExit() {
        if (this.exitUrl) {
            // VF host: NavigationMixin has no runtime outside LEX
            window.location.assign(this.exitUrl);
            return;
        }
        this[NavigationMixin.Navigate]({
            type: 'standard__navItemPage',
            attributes: { apiName: FORMS_TAB }
        });
    }

    /**
     * The top bar's "Back to forms" (Studio UX plan, Task 6): finish saving,
     * THEN leave. handleExit stays the plain navigation used after lifecycle
     * actions and from the not-found and archived screens.
     */
    async handleBackToForms() {
        if (this.exitDisabled) {
            return;
        }
        // History (any read-only view) has nothing to save, and a stale tab
        // has nothing it may save (review 7-2): saving would never settle.
        if (this.isReadOnly || this.isStale) {
            this.handleExit();
            return;
        }
        const session = this._saveSession;
        this.closeSettings();
        this.exiting = true;
        // Even when the bar already says "saved": a clean drain makes no
        // request, and awaiting it also joins a save that is in flight.
        const saved = await this._save();
        const settled =
            saved &&
            session === this._saveSession &&
            session.revision === session.savedRevision &&
            // another form was opened meanwhile: that newer move wins (7-8)
            !this._routeTarget;
        if (!settled) {
            // Stay: the normal save state (error + Retry, or "Unsaved changes")
            // says why. Loading another form already reset the lock itself.
            if (session === this._saveSession) {
                this.exiting = false;
            }
            return;
        }
        this.handleExit();
        if (!this.exitUrl) {
            // Lightning reuses this page instance: leaving does not unload it.
            this.exiting = false;
        }
    }

    // ----- Build mode: the studio owns every structural mutation -----

    get usedFields() {
        const out = [];
        for (const page of (this.spec && this.spec.pages) || []) {
            for (const section of page.sections || []) {
                if (section.repeat) {
                    // child-object bindings live in the repeater's scope —
                    // they must never mark PARENT palette fields as used
                    continue;
                }
                for (const el of section.elements || []) {
                    if (el.binding && el.binding.field) {
                        out.push(el.binding.field);
                    }
                }
            }
        }
        return out;
    }

    /** Labels of UNBOUND field elements (legacy/demo specs carry no
     *  binding) — the palette dedupes those by label so its ADDED state
     *  always agrees with what the canvas shows (owner rule: a field on
     *  the canvas can never be added again). */
    get usedLabels() {
        const out = [];
        for (const page of (this.spec && this.spec.pages) || []) {
            for (const section of page.sections || []) {
                if (section.repeat) {
                    continue;
                }
                for (const el of section.elements || []) {
                    if (
                        el.type === 'field' &&
                        el.label &&
                        !(el.binding && el.binding.field)
                    ) {
                        out.push(el.label.toLowerCase());
                    }
                }
            }
        }
        return out;
    }

    /** The left column swaps to properties on an explicit CANVAS click only —
     *  palette click-add selects (highlight) but keeps the palette, so bulk
     *  adding never becomes add → back → add. */
    propsOpen = false;

    get showProperties() {
        return (
            this.mode === 'build' &&
            this.propsOpen &&
            Boolean(this.selectedTarget)
        );
    }

    /**
     * The selection resolved against a spec (CANVAS_RULES §5): the panel's
     * inspectors are per-type, and a BLOCK wrapper section is edited as its
     * one content element — the wrapper is serialization plumbing (§3), not
     * something an author should ever see properties for. The same resolver
     * runs on the live spec (getters below) and inside _mutate's copy
     * (patch application), so the panel and the patch always agree on the
     * target.
     */
    _selectionTarget(spec) {
        const sel = this.selection;
        if (!sel || !spec) {
            return null;
        }
        for (const page of spec.pages || []) {
            if (sel.kind === 'page' && page.id === sel.id) {
                return { kind: 'page', node: page, section: null };
            }
            for (const section of page.sections || []) {
                if (sel.kind === 'section' && section.id === sel.id) {
                    if (section.block && !sel.wrapperRule) {
                        const el = (section.elements || [])[0];
                        return el
                            ? { kind: 'element', node: el, section }
                            : null;
                    }
                    return { kind: 'section', node: section, section };
                }
                for (const el of section.elements || []) {
                    if (sel.kind === 'element' && el.id === sel.id) {
                        return { kind: 'element', node: el, section };
                    }
                }
            }
        }
        return null;
    }

    get selectedTarget() {
        return this.spec ? this._selectionTarget(this.spec) : null;
    }

    get selectedNode() {
        const t = this.selectedTarget;
        return t ? t.node : null;
    }

    get selectedKind() {
        const t = this.selectedTarget;
        return t ? t.kind : null;
    }

    /** What a field element binds against: the repeater's child object when
     *  it lives inside one, else the form's primary object. */
    get selectionBindingObject() {
        const t = this.selectedTarget;
        if (t && t.section && t.section.repeat) {
            return t.section.repeat.childObject;
        }
        return this.objectApi;
    }

    /**
     * Why the selected section's heading is not on the preview (DEFERRED 37).
     * A lone section whose title would repeat a page name that the layout
     * already shows is tucked away by the viewer; without this the panel says
     * "Header shown" next to a preview with no header. Asks the viewer's own
     * three questions of the authored spec (isOnePerScreen, layoutNamesPages,
     * repeatsPageName) and answers `{ pageName, by, always }` or null.
     */
    get selectionHeaderRepeat() {
        const t = this.selectedTarget;
        const spec = this.spec;
        if (!t || t.kind !== 'section' || !spec || isOnePerScreen(spec)) {
            return null;
        }
        const pages = spec.pages || [];
        const page = pages.find((p) =>
            (p.sections || []).some((s) => s.id === t.node.id)
        );
        const layout = spec.layout || {};
        const names = layoutNamesPages(
            layout.type,
            layout.options,
            pages.length
        );
        if (!page || !names || !repeatsPageName(page)) {
            return null;
        }
        return {
            pageName: String(page.name).trim(),
            by: getLayout(layout.type).pageNameBy || 'layout',
            always: names === 'always'
        };
    }

    /** The hosting section's column count — the panel's Width control scope
     *  (legacy showWidth: only meaningful past one column). */
    get selectionSectionColumns() {
        const t = this.selectedTarget;
        const s = t && t.section;
        return s && [1, 2, 3, 4].includes(s.columns) ? s.columns : 1;
    }

    /** The form's per-field-type "Display as" defaults, so the inspector's
     *  Appearance tiles show what the viewer actually draws (it reads the
     *  same `settings.fieldDefaults`). */
    get fieldDefaults() {
        return (
            (this.spec &&
                this.spec.settings &&
                this.spec.settings.fieldDefaults) ||
            {}
        );
    }

    /** Standalone block framing (legacy): only when the element is alone in
     *  its block wrapper AND not a plain-only type (divider/callout/spacer —
     *  their frame is meaningless). Null hides the control. */
    get selectionBlockStyle() {
        const t = this.selectedTarget;
        if (
            t &&
            t.kind === 'element' &&
            t.section &&
            t.section.block &&
            !['divider', 'callout', 'spacer'].includes(t.node.type)
        ) {
            return t.section.style || 'plain';
        }
        return null;
    }

    handleBlockStyleChange(event) {
        const style = event.detail.style;
        this._patchSelection((t) => {
            if (t.section && t.section.block) {
                t.section.style = style;
            }
        });
    }

    /**
     * Rule sources for the selected node (§7 scoping): every question with
     * one plain answer, excluding elements in OTHER repeat sections —
     * a repeater's elements may only drive rules inside their own section.
     */
    get selectionRuleSources() {
        const t = this.selectedTarget;
        const hostRepeat =
            t && t.section && t.section.repeat ? t.section.id : null;
        const selfId = t && t.kind === 'element' && t.node ? t.node.id : null;
        return this._ruleSources(hostRepeat, selfId);
    }

    /** What an after-submit outcome may read: every question that has one
     *  answer per form, so none inside a repeating section. */
    get outcomeSources() {
        return this._ruleSources(null, null);
    }

    _ruleSources(hostRepeat, selfId) {
        const out = [];
        for (const page of (this.spec && this.spec.pages) || []) {
            for (const section of page.sections || []) {
                const repeatId = section.repeat ? section.id : null;
                if (repeatId && repeatId !== hostRepeat) {
                    continue;
                }
                for (const el of section.elements || []) {
                    // a rule never reads the question it sits on
                    // calculated answers are readable too (shown or not)
                    if (RULE_SOURCE_TYPES.has(el.type) && el.id !== selfId) {
                        out.push({ id: el.id, label: el.label || el.id });
                    }
                }
            }
        }
        return out;
    }

    /** The linked record's object whenever record fields are offered. */
    /**
     * The linked record's object, whenever the form can have one: a Survey
     * with a connected object, or an ordinary Form — the record it edits
     * (D56). Freeform has no object.
     */
    get recordRuleObject() {
        if (this.isSurvey) {
            return this.recordRuleSources.length ? this.objectApi : null;
        }
        return !this.isFreeform && this.objectApi ? this.objectApi : null;
    }

    /** SO-3: record fields the rule editor may offer as sources (surveys
     *  with a connected object only) — the same describe roster mapping
     *  uses, so the two rosters can never disagree. */
    get recordRuleSources() {
        if (!this.isSurvey || !this.objectApi || !this.mappingFields) {
            return [];
        }
        return this.mappingFields.map((f) => ({
            id: `record:${f.apiName}`,
            label: f.label || f.apiName
        }));
    }

    /** Map(id → {type, inputType, repeatSectionId}) — lintVisibility's element
     *  index. Date subtypes pass through on `type` so gt/lt lint matches
     *  runtime coercion.
     *
     *  `type` stays COLLAPSED ('date'/'datetime' else el.type) on purpose: the
     *  runtime builds the same collapse in finalFormViewer's _ruleTypeIndex,
     *  and the engine's whole promise is that build-time lint and runtime
     *  evaluation can never disagree. `inputType` is an ADDITIVE, editor-only
     *  key for typed operators and value controls — lintVisibility ignores it,
     *  so widening it here can't drift the two apart. */
    get ruleIndexMap() {
        const map = new Map();
        const defaults = this.fieldDefaults;
        for (const page of (this.spec && this.spec.pages) || []) {
            for (const section of page.sections || []) {
                for (const el of section.elements || []) {
                    if (el.type === FORMULA_TYPE) {
                        // a calculated answer reads as its result type
                        const result = el.config && el.config.resultType;
                        const kind = ['number', 'currency', 'percent'].includes(
                            result
                        )
                            ? 'number'
                            : ['date', 'checkbox'].includes(result)
                              ? result
                              : 'text';
                        map.set(el.id, {
                            type: kind,
                            inputType: kind,
                            repeatSectionId: section.repeat ? section.id : null
                        });
                        continue;
                    }
                    const input = el.config && el.config.inputType;
                    // DEFERRED 29: a question with a fixed list of values
                    // tells the rule editor what they are. Also additive and
                    // editor-only (the engine's lint reads `options` only to
                    // warn about a value that has gone).
                    const live =
                        el.binding && el.binding.field && el.binding.object
                            ? (this._liveChoices[el.binding.object] || {})[
                                  el.binding.field
                              ]
                            : undefined;
                    const choices = ruleChoicesFor(el, live, defaults[input]);
                    map.set(el.id, {
                        type:
                            input === 'date' || input === 'datetime'
                                ? input
                                : el.type,
                        inputType: ruleInputType(el, input),
                        repeatSectionId: section.repeat ? section.id : null,
                        ...(choices
                            ? {
                                  options: choices.options,
                                  optionsLive: choices.live,
                                  multi: choices.multi
                              }
                            : {})
                    });
                }
            }
        }
        return map;
    }

    /**
     * Salesforce's active picklist values, read live for every picklist-bound
     * question (DEFERRED 29): { [objectApi]: { [fieldApi]: [{value, label}] } }.
     * One describeFields per object for the whole session (the call is
     * cacheable, so the palette's own read shares it); a survey's connected
     * object reuses the list it already holds.
     */
    _liveChoices = {};
    _liveAsked = new Set();
    _liveScannedSpec = null;

    _ensureLiveChoices() {
        const spec = this.spec;
        if (!spec || spec === this._liveScannedSpec) {
            return;
        }
        this._liveScannedSpec = spec;
        const wanted = new Set();
        for (const page of spec.pages || []) {
            for (const section of page.sections || []) {
                for (const el of section.elements || []) {
                    const b = el.binding;
                    if (
                        b &&
                        b.object &&
                        b.field &&
                        el.config &&
                        el.config.inputType === 'picklist'
                    ) {
                        wanted.add(b.object);
                    }
                }
            }
        }
        wanted.forEach((objectApi) => {
            if (this._liveAsked.has(objectApi)) {
                return;
            }
            this._liveAsked.add(objectApi);
            const held =
                objectApi === this.objectApi &&
                Array.isArray(this.mappingFields)
                    ? Promise.resolve(this.mappingFields)
                    : Promise.resolve(describeFields({ objectApi }));
            held.then((fields) => {
                const byField = {};
                (fields || []).forEach((f) => {
                    if (f && Array.isArray(f.options)) {
                        byField[f.apiName] = f.options;
                    }
                });
                this._liveChoices = {
                    ...this._liveChoices,
                    [objectApi]: byField
                };
            }).catch(() => {
                // The saved copy of the list keeps working, marked as such;
                // nothing is called "no longer a choice" on a guess.
            });
        });
    }

    /**
     * Rules that compare with a choice their question no longer offers, as
     * publish warnings (never blockers: the runtime just never matches).
     * Computed here because only the Studio holds Salesforce's list as it is
     * now; the server-side check cannot see it. [{ text, item }].
     */
    _goneValueWarnings() {
        const index = this.ruleIndexMap;
        const found = [];
        const labelOf = new Map();
        for (const page of (this.spec && this.spec.pages) || []) {
            for (const section of page.sections || []) {
                for (const el of section.elements || []) {
                    labelOf.set(el.id, el.label || el.id);
                }
            }
        }
        const scan = (visibility, owner) => {
            goneValues(visibility, index).forEach((g) => {
                const sentence = `condition ${g.ruleIndex + 1} checks for “${g.value}”, which “${labelOf.get(g.source)}” no longer offers, so ${goneValueEffect(g.operator)}.`;
                found.push({ owner, sentence });
            });
        };
        for (const page of (this.spec && this.spec.pages) || []) {
            scan(page.visibility, {
                kind: 'page',
                name: page.name || 'Page'
            });
            for (const section of page.sections || []) {
                scan(section.visibility, {
                    kind: 'section',
                    name: section.title || 'Section'
                });
                for (const el of section.elements || []) {
                    scan(el.visibility, {
                        kind: 'element',
                        id: el.id,
                        name: el.label || el.type
                    });
                }
            }
        }
        outcomesOf(this.spec?.settings?.completion).forEach((outcome, i) =>
            scan(outcome.when, {
                kind: 'outcome',
                name: outcomeName(outcome, i)
            })
        );
        return found.map(({ owner, sentence }) => {
            const place =
                owner.kind === 'outcome'
                    ? `Design › Advanced design › Finish, outcome “${owner.name}”:`
                    : `The visibility rule on the ${owner.kind} “${owner.name}”:`;
            const where =
                owner.kind === 'element' ? 'Its visibility rule:' : place;
            const text = `${where} ${sentence}`;
            return {
                text:
                    owner.kind === 'element'
                        ? `“${owner.name}”: ${text}`
                        : text,
                item: {
                    severity: 'warning',
                    // an outcome's text names its own place
                    area: owner.kind === 'outcome' ? '' : 'build',
                    elementId: owner.kind === 'element' ? owner.id : null,
                    elementLabel: owner.kind === 'element' ? owner.name : null,
                    text
                }
            };
        });
    }

    get selectionHostRepeat() {
        const t = this.selectedTarget;
        return t && t.section && t.section.repeat ? t.section.id : null;
    }

    /** The Logic rail's aggregate index: every visibility rule and every
     *  extra check on the form, labeled by its owner. */
    get selectedQuestionId() {
        return this.selection?.kind === 'element' ? this.selection.id : null;
    }
    get logicIndex() {
        const out = [];
        let pageNumber = 0;
        const add = (kind, id, label, summary, category = 'visibility') => {
            out.push({
                key: `${kind}_${id}_${category}`,
                category,
                pageLabel: 'Page ' + pageNumber,
                kind,
                id,
                label,
                summary
            });
        };
        const visSummary = (v) => {
            const n = (v.rules || []).length;
            return `${v.action === 'hide' ? 'Hidden' : 'Shown'} by ${n} rule${n === 1 ? '' : 's'}`;
        };
        for (const page of (this.spec && this.spec.pages) || []) {
            pageNumber++;
            if (page.visibility?.rules?.length) {
                add(
                    'page',
                    page.id,
                    page.name || 'Page',
                    visSummary(page.visibility)
                );
            }
            for (const section of page.sections || []) {
                if (section.visibility?.rules?.length) {
                    add(
                        'section',
                        section.id,
                        section.title || 'Section',
                        visSummary(section.visibility)
                    );
                }
                for (const el of section.elements || []) {
                    if (el.visibility?.rules?.length) {
                        add(
                            'element',
                            el.id,
                            el.label || el.type,
                            visSummary(el.visibility)
                        );
                    }
                    const checks = (el.validation || []).filter(
                        (v) => v.type !== 'required'
                    );
                    if (checks.length) {
                        add(
                            'element',
                            el.id,
                            el.label || el.type,
                            `${checks.length} check${checks.length === 1 ? '' : 's'}`,
                            'checks'
                        );
                    }
                }
            }
        }
        return out;
    }

    handleBuildNote(event) {
        this._helpOrigin = 'note';
        if (event.detail.category === 'mapping')
            this._openMapping(event.detail);
        else this.handleLogicJump(event);
    }

    handleTestRules() {
        this._openNosy();
        this.guideId = 'testing';
        if (this.isNarrowEditing) this._setNarrowTab('preview');
        Promise.resolve().then(() =>
            this.template.querySelector('c-final-preview-stage')?.testRules()
        );
    }

    _returnToSource() {
        if (this._helpOrigin === 'nosy' && this.showNosy) {
            if (this.isNarrowEditing) this._setNarrowTab('nosy');
            Promise.resolve().then(() => this.nosyPanel?.focusGuide());
        }
        if (this._helpOrigin === 'logic') {
            this.template
                .querySelector('c-final-field-palette')
                ?.restoreLogic(this._logicOrigin);
            this._logicOrigin = null;
        }
        if (this._helpOrigin === 'note')
            this.template
                .querySelector('c-final-builder-canvas')
                ?.returnToNote();
        this._helpOrigin = null;
    }

    /** Logic-rail jump: land on the owner's page, select it, open props. */
    handleLogicJump(event) {
        const { kind, id } = event.detail;
        if (event.detail.groups) {
            this._helpOrigin = 'logic';
            this._logicOrigin = event.detail;
        }
        if (this.isNarrowEditing) this._setNarrowTab('editor');
        (this.spec.pages || []).forEach((page, i) => {
            if (kind === 'page' && page.id === id) {
                this.buildPageIndex = i;
            }
            for (const section of page.sections || []) {
                if (kind === 'section' && section.id === id) {
                    this.buildPageIndex = i;
                }
                if (
                    kind === 'element' &&
                    (section.elements || []).some((el) => el.id === id)
                ) {
                    this.buildPageIndex = i;
                }
            }
        });
        this.selection =
            kind === 'section' && event.detail.category === 'visibility'
                ? { kind, id, wrapperRule: true }
                : { kind, id };
        if (event.detail.category) this._editorRequest = { ...event.detail };
        this._revealProperties();
    }

    /** Checks editor emission: the toggle's required entry survives.
     *  Elements only — validation means nothing on pages/sections. */
    handleValidationChange(event) {
        const entries = event.detail.entries || [];
        this._patchSelection((t) => {
            if (t.kind !== 'element') {
                return;
            }
            const required = (t.node.validation || []).filter(
                (v) => v.type === 'required'
            );
            // new rules (added in the editor) get their id here, the one
            // place every Checks edit passes through
            const ruled = entries.map((e) => {
                return e && !e.id ? { ...e, id: mintRuleId() } : e;
            });
            t.node.validation = [...required, ...ruled];
        });
    }

    /** Apply a panel intent to the selected node via the ONE mutate path. */
    _patchSelection(fn) {
        this._mutate((spec) => {
            const t = this._selectionTarget(spec);
            if (!t) {
                return false;
            }
            fn(t);
            return undefined;
        });
    }

    handlePropChange(event) {
        const patch = event.detail.patch || {};
        this._patchSelection((t) => {
            Object.assign(t.node, patch);
            // schema §4: `required` is authoring sugar — the validation
            // entry is the one truth the runtime evaluates
            if ('required' in patch && t.kind === 'element') {
                const entries = (t.node.validation || []).filter(
                    (v) => v.type !== 'required'
                );
                if (patch.required) {
                    entries.push({
                        id: mintRuleId(),
                        type: 'required',
                        message: `${t.node.label || 'This field'} is required.`
                    });
                }
                t.node.validation = entries;
            }
        });
    }

    handleConfigChange(event) {
        const patch = event.detail.patch || {};
        this._patchSelection((t) => {
            t.node.config = { ...(t.node.config || {}), ...patch };
        });
    }

    /**
     * DEFERRED 56: the inspector's Starting value group. One atomic write:
     * a default lands on the element's own `defaultValue` (undefined clears
     * it), and any legacy `config.defaultValue` goes in the same edit so a
     * cleared default can never revive it; `false` and `0` are kept. The
     * link switch + tag land on `linkPrefill`.
     */
    handleStartingValueChange(event) {
        const detail = event.detail || {};
        this._patchSelection((t) => {
            if (t.kind !== 'element') {
                return;
            }
            if (Object.prototype.hasOwnProperty.call(detail, 'defaultValue')) {
                if (t.node.config && 'defaultValue' in t.node.config) {
                    const config = { ...t.node.config };
                    delete config.defaultValue;
                    t.node.config = config;
                }
                if (
                    detail.defaultValue === undefined ||
                    detail.defaultValue === null
                ) {
                    delete t.node.defaultValue;
                } else {
                    t.node.defaultValue = detail.defaultValue;
                }
            }
            if (detail.linkPrefill) {
                t.node.linkPrefill = {
                    enabled: Boolean(detail.linkPrefill.enabled),
                    tag: detail.linkPrefill.tag
                };
            }
        });
    }

    /** The link tags every OTHER question uses, lower-cased (the inspector
     *  refuses a duplicate on the spot; publish refuses it again). */
    get selectionOtherLinkTags() {
        const selectedId =
            this.selection && this.selection.kind === 'element'
                ? this.selection.id
                : null;
        const tags = [];
        const walk = (elements) => {
            for (const el of elements || []) {
                if (!el) continue;
                walk(el.elements);
                const tag = el.linkPrefill && el.linkPrefill.tag;
                if (el.id !== selectedId && typeof tag === 'string' && tag) {
                    tags.push(tag.toLowerCase());
                }
            }
        };
        for (const page of (this.spec && this.spec.pages) || []) {
            for (const section of page.sections || []) {
                walk(section.elements);
            }
        }
        return tags;
    }

    // ---- SO-4: record link mint / invalidate (card actions) ----

    async handleMintLink(event) {
        const detail = event.detail || {};
        const recordId = detail.recordId;
        if (!this.activeVersionId || !recordId || this.linkBusy) {
            return;
        }
        const session = this._saveSession;
        try {
            const res = await createLink(session.formId, detail, () => {
                this.mintedLink = null;
            });
            if (session !== this._saveSession || !res) return;
            this.mintedLink = res.url || res.query || null;
        } catch (e) {
            if (session !== this._saveSession) return;
            this.linkError =
                (e && e.body && e.body.message) || "Couldn't create that link.";
        }
    }

    // c/finalRecordLinkPanel has already asked "Stop every link made so
    // far?" inline (lightning/confirm never settles after Cancel in the
    // VF-hosted Studio), so this only does the stopping.
    handleInvalidateLinks() {
        return stopLinks(this.formId);
    }

    _watchLinks() {
        this._unwatchLinks?.();
        this._unwatchLinks = watchLinkActions(this.formId, (state) =>
            Object.assign(this, state)
        );
    }

    handleRepeatChange(event) {
        const patch = event.detail.patch || {};
        this._patchSelection((t) => {
            if (!t.node.repeat) {
                return;
            }
            t.node.repeat = { ...t.node.repeat, ...patch };
        });
    }

    /** Repeater inspector (§4.4): child fields join the section bound to
     *  the CHILD object — ordinary elements otherwise (schema §4.1). */
    handleAddChildField(event) {
        const field = event.detail.field;
        this._patchSelection((t) => {
            if (!t.node.repeat) {
                return;
            }
            const element = this._mintElement(
                null,
                field,
                t.node.repeat.childObject
            );
            t.node.elements = t.node.elements || [];
            t.node.elements.push(element);
        });
    }

    /** Mutate via a deep copy, then reuse the ONE autosave path. */
    _mutate(fn) {
        if (this.isReadOnly || this.editorLocked) {
            return;
        }
        const next = JSON.parse(JSON.stringify(this.spec));
        if (fn(next) === false) {
            return;
        }
        this.handleSpecChange({ detail: { spec: next } });
    }

    _currentBuildPage(spec) {
        return (spec.pages || [])[this.buildPageIndex] || null;
    }

    /** Palette field payload → spec element (click-add AND drag-drop). Also
     *  heals pre-creation-controller specs: the first bound field records
     *  the target object the binding belongs to. `objectApi` overrides the
     *  binding object for repeater child fields (spec may be null then —
     *  child bindings never heal the form's target). */
    _mintElement(spec, field, objectApi) {
        if (spec && spec.form && !spec.form.targetObject && this.objectApi) {
            spec.form.targetObject = this.objectApi;
        }
        const element = {
            id: mintId('el'),
            type: 'field',
            binding: {
                object: objectApi || this.objectApi,
                field: field.apiName
            },
            label: field.label,
            required: Boolean(field.required),
            // schema §4: `required` is authoring sugar — the validation
            // entry is what the runtime evaluates
            validation: field.required
                ? [
                      {
                          id: mintRuleId(),
                          type: 'required',
                          message: `${field.label} is required.`
                      }
                  ]
                : [],
            config: { inputType: field.inputType },
            visibility: null
        };
        if (field.options) {
            element.config.options = field.options;
        }
        // A picklist starts on Default to schema, saved explicitly so a
        // form-level default can't quietly restyle it, with Salesforce's own
        // choices kept apart from the author's rows (IMPL_PLAN_APPEARANCE_PICKER).
        if (field.inputType === 'picklist') {
            element.config.renderAs = 'Default';
            element.config.schemaOptions = toSchemaOptions(field.options);
        }
        if (field.referenceTo) {
            // R5a — the lookup element's target object, so the record picker
            // knows what to search. describeFields only emits this for
            // single-target references. It is an authoring CONVENIENCE copy:
            // the validator and the runtime plan both re-derive the target from
            // Describe, so a tampered spec cannot widen what a lookup reads.
            element.config.referenceTo = field.referenceTo;
        }
        if (field.polymorphic) {
            // Can point at several objects (Task "Related To"). Only the
            // platform's own field can render that, so the property panel never
            // offers our search box and the renderer always goes native.
            element.config.polymorphic = true;
        }
        return element;
    }

    _mintSection(title) {
        return { id: mintId('sec'), title, columns: 1, elements: [] };
    }

    _findSection(spec, sectionId) {
        for (const page of spec.pages || []) {
            const section = (page.sections || []).find(
                (s) => s.id === sectionId
            );
            if (section) {
                return { page, section };
            }
        }
        return null;
    }

    _findElement(spec, elId) {
        for (const page of spec.pages || []) {
            for (const section of page.sections || []) {
                const index = (section.elements || []).findIndex(
                    (el) => el.id === elId
                );
                if (index >= 0) {
                    return {
                        page,
                        section,
                        index,
                        element: section.elements[index]
                    };
                }
            }
        }
        return null;
    }

    /** A page's last section, minted if the page has none (the legacy
     *  _ensureSectionOnPage behavior for chip drops). */
    _lastSectionOf(page) {
        page.sections = page.sections || [];
        let section = page.sections[page.sections.length - 1];
        if (!section) {
            section = this._mintSection('Section');
            page.sections.push(section);
        }
        return section;
    }

    handleAddField(event) {
        const field = event.detail.field;
        this._addElementToCanvas((spec) => this._mintElement(spec, field));
    }

    /** Survey question click-add (S2b): same placement rules as fields, a
     *  different mint — questions are unbound (SURVEY_PLAN §2). */
    handleAddQuestion(event) {
        const questionType = event.detail.questionType;
        this._addElementToCanvas((spec) => {
            const element = this._mintQuestion(questionType, spec);
            if (element && element.type === FORMULA_TYPE) {
                // one undo step: the add and the names it hands out
                this._nameReadableQuestions(spec, element);
            }
            return element;
        });
    }

    /** Spec §6: a Calculated answer needs every readable question named, so
     *  older questions that predate names get one now, in form order, each
     *  unique against the names in use (the new answer's included). Repeating
     *  groups are never readable, so they stay unnamed. */
    _nameReadableQuestions(spec, minted) {
        if (!usesQuestions(spec && spec.form && spec.form.type)) {
            return;
        }
        const taken = takenNames(spec);
        if (minted && minted.formulaName) {
            taken.add(minted.formulaName.toLowerCase());
        }
        for (const page of spec.pages || []) {
            for (const section of page.sections || []) {
                if (section.repeat) continue;
                for (const el of section.elements || []) {
                    if (el && el.id && !el.formulaName && kindOf(el)) {
                        el.formulaName = makeName(el.label || el.id, taken);
                        taken.add(el.formulaName.toLowerCase());
                    }
                }
            }
        }
    }

    /** Shared click-add placement: current page (minted if none), the
     *  selected section (or the selection's host section), else the page's
     *  last section (minted if none). */
    _addElementToCanvas(mint) {
        this._mutate((spec) => {
            const element = mint(spec);
            if (!element) {
                return false;
            }
            let page = this._currentBuildPage(spec);
            if (!page) {
                page = { id: mintId('pg'), name: 'Page 1', sections: [] };
                spec.pages = spec.pages || [];
                spec.pages.push(page);
                this.buildPageIndex = 0;
            }
            let section = null;
            const sel = this.selection || {};
            if (sel.kind === 'section' || sel.kind === 'element') {
                for (const s of page.sections || []) {
                    if (
                        s.id === sel.id ||
                        (s.elements || []).some((el) => el.id === sel.id)
                    ) {
                        section = s;
                    }
                }
            }
            if (!section) {
                section = (page.sections || [])[page.sections.length - 1];
            }
            if (!section) {
                section = this._mintSection('Section');
                page.sections = page.sections || [];
                page.sections.push(section);
            }
            if (
                element.type === FORMULA_TYPE &&
                (section.repeat || section.block)
            ) {
                // like a file, a calculated answer never sits in a repeating
                // group, nor in a block wrapper (it couldn't be selected
                // there): it goes to the page's last ordinary section instead
                const ordinary = (page.sections || []).filter(
                    (s) => !s.repeat && !s.block
                );
                section = ordinary[ordinary.length - 1];
                if (!section) {
                    section = this._mintSection('Section');
                    page.sections.push(section);
                }
            }
            section.elements = section.elements || [];
            section.elements.push(element);
            this.selection = { kind: 'element', id: element.id };
            return undefined;
        });
    }

    /** The connected object's describe roster (surveys with an object only):
     *  record rules offer its fields as sources. Forms and object-less
     *  surveys keep null. */
    mappingFields = null;

    // ---- SO-1: Connected object card (SURVEY_OBJECT_SPEC V2) ----

    /** Card confirm state: {objectApi|null, casualties, survivors} | null. */
    objectPending = null;
    objectError = '';
    _pendingCommit = null;
    _objectChoice = null;

    /** SO-4: last minted record-link query string (shown on the card). */
    mintedLink = null;
    /** SO-4: a mint / invalidate call is in flight. */
    get linkBusy() {
        return Boolean(this.linkAction);
    }
    /** What the busy link call is: 'mint', 'stop' or ''. */
    linkAction = '';
    /** SO-4: a mint failure, shown IN the record-links block (not the card top). */
    linkError = '';
    /** SO-4: a transient confirmation after Invalidate all links. */
    linkNotice = '';

    /** Link Autofill rules and mapping steps that use the survey's record:
     *  the card says how many, and the change-object dialog lists them. */
    _objectUses(spec) {
        const rules = (
            (spec &&
                spec.settings &&
                spec.settings.prefill &&
                spec.settings.prefill.autofillRules) ||
            []
        ).filter((r) => r && r.source && r.source.type === 'link');
        const steps = actionsOf(spec)
            .map((a, i) => ({ a, i }))
            .filter(({ a }) => searchUsesLink(a.match));
        return [
            ...rules.map((r) => `Autofill rule “${r.name || 'Untitled rule'}”`),
            ...textsReadingRecord(spec).map((name) => `Text ${name}`),
            ...steps.map(
                ({ a, i }) =>
                    `Mapping step ${i + 1} (${a.object || 'no object'})`
            )
        ];
    }

    /** The card's line under the object: what uses the survey's record. */
    get objectUsesText() {
        const uses = this.spec ? this._objectUses(this.spec) : [];
        if (!uses.length) {
            return 'Nothing uses it yet. Add an Autofill rule to prefill from it, or a mapping step to update it.';
        }
        return uses.length === 1
            ? `Used by ${uses[0]}.`
            : `Used in ${uses.length} places: Autofill rules, mapping steps or text.`;
    }

    /** Rule casualties WITHOUT touching the live spec: prune runs on a
     *  clone; the commit repeats the same walk for real. */
    _previewRuleCasualties(liveFields) {
        return pruneRecordRules(
            JSON.parse(JSON.stringify(this.spec)),
            liveFields
        );
    }

    /** New object picked in the card: nothing depends on the object → commit
     *  straight away; otherwise preview the record-rule rows that die and
     *  name the Autofill rules and mapping steps still pointing at the old
     *  object, and ask. */
    async handleObjectPick(event) {
        const objectApi = event.detail.objectApi;
        const session = this._saveSession;
        if (this.controlsLocked || this._versionRequest) return;
        this.handleObjectCancel();
        this.objectError = '';
        if (!objectApi || objectApi === this.objectApi) {
            return;
        }
        const choice = { objectApi };
        this._objectChoice = choice;
        try {
            const fields = await describeFields({ objectApi });
            if (choice !== this._objectChoice || this._routeTarget) return;
            const liveFields = new Set((fields || []).map((f) => f.apiName));
            this._askOrCommit(session, objectApi, liveFields);
        } catch {
            if (choice === this._objectChoice && !this._routeTarget) {
                this.objectError = "Couldn't inspect that object — try again.";
            }
        }
    }

    handleObjectClear() {
        if (this.controlsLocked || this._versionRequest) return;
        this.handleObjectCancel();
        this.objectError = '';
        this._askOrCommit(this._saveSession, null, null);
    }

    _askOrCommit(session, objectApi, liveFields) {
        const casualties = this._previewRuleCasualties(liveFields);
        const affected = this._objectUses(this.spec);
        if (!casualties.length && !affected.length) {
            this._commitObject(session, objectApi, liveFields);
            return;
        }
        this._pendingCommit = { session, objectApi, liveFields };
        this.objectPending = {
            objectApi,
            casualties,
            affected,
            published: this.isPublished
        };
    }

    handleObjectConfirm() {
        const p = this._pendingCommit;
        this.objectPending = null;
        this._pendingCommit = null;
        if (p) {
            this._commitObject(p.session, p.objectApi, p.liveFields);
        }
    }

    handleObjectCancel() {
        this._objectChoice = null;
        this.objectPending = null;
        this._pendingCommit = null;
    }

    /** Server first (it owns validation + Form__c.Primary_Context_Object__c),
     *  then the spec: prune record rules that no longer resolve (SO-3 × SO-1).
     *  Autofill rules and mapping steps stay as they are: Publish names the
     *  ones that no longer fit. */
    _commitObject(session, objectApi, liveFields) {
        if (
            session !== this._saveSession ||
            this._routeTarget ||
            this.controlsLocked
        ) {
            return;
        }
        this._objectChoice = null;
        this.objectSaving = true;
        session.objectWrite = this._persistObject(
            session,
            objectApi,
            liveFields
        ).finally(() => {
            session.objectWrite = null;
            if (session === this._saveSession) this.objectSaving = false;
        });
    }

    async _persistObject(session, objectApi, liveFields) {
        this.objectError = '';
        try {
            await setContextObject({ formId: session.formId, objectApi });
        } catch (e) {
            if (session !== this._saveSession) return;
            this.objectError =
                (e && e.body && e.body.message) ||
                'The org refused that object — nothing was changed.';
            return;
        }
        if (session !== this._saveSession) return;
        this._mutate((spec) => {
            if (objectApi) {
                spec.form.targetObject = objectApi;
            } else {
                delete spec.form.targetObject;
            }
            pruneRecordRules(spec, objectApi ? liveFields : null);
        });
        this.objectApi = objectApi || null;
        this._loadMappingFields();
    }

    async _loadMappingFields() {
        const session = this._saveSession;
        const objectApi = this.objectApi;
        this.mappingFields = null;
        if (!this.isSurvey || !objectApi) return;
        try {
            const fields = await describeFields({ objectApi });
            if (session === this._saveSession && objectApi === this.objectApi) {
                this.mappingFields = fields;
            }
        } catch {
            // A failed describe leaves the field list unavailable.
        }
    }

    /** Survey mode: the palette's first tab serves questions, not describe
     *  fields (spec.form.type is the ONE truth — never Form_Type__c). */
    get isSurvey() {
        return Boolean(
            this.spec && this.spec.form && this.spec.form.type === 'survey'
        );
    }

    /** The spec's form type, or undefined before the spec loads. */
    get formType() {
        return this.spec && this.spec.form ? this.spec.form.type : undefined;
    }

    /** Survey AND Freeform author questions; a Form binds object fields. */
    get usesQuestions() {
        return usesQuestions(this.formType);
    }

    get isFreeform() {
        return this.formType === FREEFORM;
    }

    /** Question defaults (SURVEY_PLAN §2.2): analytics scale bounds ship
     *  locked to the widget's own bounds so Normalized_Score__c is never a
     *  backfill; topics start empty (picker = S2c). */
    _mintQuestion(questionType, spec = this.spec) {
        const element = this._questionDefaults(questionType);
        if (!element) {
            return null;
        }
        // spec §6: every question of a Survey or Freeform gets a name to be
        // read by in formulas; a calculated answer always has one
        if (
            element.type === FORMULA_TYPE ||
            (usesQuestions(spec && spec.form && spec.form.type) &&
                kindOf(element))
        ) {
            const taken = takenNames(spec);
            for (const f of this.formObjectFields) {
                taken.add(f.apiName.toLowerCase());
            }
            element.formulaName = makeName(element.label, taken);
        }
        return element;
    }

    _questionDefaults(questionType) {
        const base = {
            id: mintId('el'),
            binding: null,
            required: false,
            validation: [],
            visibility: null
        };
        const score = (min, max) => ({
            role: 'score',
            scaleMin: min,
            scaleMax: max,
            topics: []
        });
        switch (questionType) {
            case 'nps':
                return {
                    ...base,
                    type: 'nps',
                    label: 'How likely are you to recommend us?',
                    config: {
                        leftLabel: 'Not likely',
                        rightLabel: 'Extremely likely'
                    },
                    analytics: score(0, 10)
                };
            case 'rating':
                return {
                    ...base,
                    type: 'rating',
                    label: 'How would you rate it?',
                    config: { max: 5, icon: 'star' },
                    analytics: score(1, 5)
                };
            case 'scale':
                return {
                    ...base,
                    type: 'scale',
                    label: 'How strongly do you agree?',
                    config: { size: 5 },
                    analytics: score(1, 5)
                };
            case 'emojiScale':
                return {
                    ...base,
                    type: 'emojiScale',
                    label: 'How do you feel about it?',
                    config: {},
                    analytics: score(1, 5)
                };
            case 'likert':
                return {
                    ...base,
                    type: 'likert',
                    label: 'How much do you agree?',
                    config: {},
                    analytics: score(1, 5)
                };
            case 'ranking':
                return {
                    ...base,
                    type: 'ranking',
                    label: 'Order these by importance',
                    config: {
                        options: [
                            { value: 'opt1', label: 'First option' },
                            { value: 'opt2', label: 'Second option' },
                            { value: 'opt3', label: 'Third option' }
                        ]
                    }
                };
            case 'matrix':
                return {
                    ...base,
                    type: 'matrix',
                    label: 'How much do you agree with the following?',
                    config: {
                        rows: [
                            { value: 'row1', label: 'First statement' },
                            { value: 'row2', label: 'Second statement' }
                        ],
                        // the likert's balanced agree-5, written on the
                        // question (DEFERRED #27). Older matrices keep the
                        // renderer's 4-point fallback, so their saved
                        // answers keep their meaning.
                        points: [
                            { value: 1, label: 'Strongly disagree' },
                            { value: 2, label: 'Disagree' },
                            { value: 3, label: 'Neutral' },
                            { value: 4, label: 'Agree' },
                            { value: 5, label: 'Strongly agree' }
                        ]
                    },
                    analytics: score(1, 5)
                };
            case 'yesNo':
                return {
                    ...base,
                    type: 'yesNo',
                    label: 'Is that a yes?',
                    config: { yesLabel: 'Yes', noLabel: 'No' }
                };
            case 'imageChoice':
                return {
                    ...base,
                    type: 'imageChoice',
                    label: 'Which do you prefer?',
                    config: { multiple: false, options: [] }
                };
            // General inputs (FREEFORM_SPEC D4). Each is an unbound `field`
            // element whose config.inputType the renderer already knows -
            // no new widgets, just defaults worth typing into.
            case 'questionEmail':
                return {
                    ...base,
                    type: 'field',
                    label: 'Your email',
                    config: { inputType: 'email' }
                };
            case 'questionPhone':
                return {
                    ...base,
                    type: 'field',
                    label: 'Phone number',
                    config: { inputType: 'phone' }
                };
            case 'questionDate':
                return {
                    ...base,
                    type: 'field',
                    label: 'Pick a date',
                    config: { inputType: 'date' }
                };
            // An address: five parts, with optional address search. Search is
            // ON by default; it only runs when the org has a provider set up
            // (the inspector says so when it does not).
            case 'questionAddress':
                return {
                    ...base,
                    type: 'field',
                    label: 'Your address',
                    config: { inputType: 'address', addressSearch: true }
                };
            case 'questionUrl':
                return {
                    ...base,
                    type: 'field',
                    label: 'Website',
                    config: { inputType: 'url' }
                };
            // The three choice types ship with real starter options: an
            // empty dropdown renders an empty control, and empty checkboxes
            // render nothing at all - an author would think it was broken.
            // A record lookup on a form with no object of its own: the
            // author picks the object in the inspector. Unbound, so it is
            // always our search box (the platform's needs a bound field),
            // and search reads `lookupConfig.targetObject` from the
            // published element (IMPL_PLAN_F2_AUTOFILL 6.0).
            case 'questionLookup':
                return {
                    ...base,
                    type: 'field',
                    label: 'Choose a record',
                    config: {
                        inputType: 'reference',
                        referenceTo: null,
                        renderAs: 'Filtered_Search'
                    },
                    lookupConfig: { targetObject: null }
                };
            case 'questionDropdown':
                return {
                    ...base,
                    type: 'field',
                    label: 'Choose one',
                    config: {
                        inputType: 'picklist',
                        renderAs: 'Dropdown',
                        options: starterOptions()
                    }
                };
            case 'questionChoice':
                return {
                    ...base,
                    type: 'field',
                    label: 'Choose one',
                    config: {
                        inputType: 'picklist',
                        renderAs: 'Radio_Buttons',
                        options: starterOptions()
                    }
                };
            case 'questionMultiChoice':
                return {
                    ...base,
                    type: 'field',
                    label: 'Choose any that apply',
                    config: {
                        inputType: 'picklist',
                        renderAs: 'Checkbox_Group',
                        options: starterOptions()
                    }
                };
            case 'surveyShortText':
                return {
                    ...base,
                    type: 'field',
                    label: 'Your answer',
                    config: { inputType: 'text' }
                };
            case 'surveyLongText':
                return {
                    ...base,
                    type: 'field',
                    label: 'Tell us more',
                    config: { inputType: 'textarea' }
                };
            case 'surveyNumber':
                return {
                    ...base,
                    type: 'field',
                    label: 'A number',
                    config: { inputType: 'number' }
                };
            // read-only by nature: none of required, validation, placeholder,
            // defaultValue, readOnly or inputStyle (CALCULATED_ANSWERS §4)
            case 'calculated':
                return {
                    id: base.id,
                    type: FORMULA_TYPE,
                    binding: null,
                    label: 'Calculated answer',
                    help: null,
                    formulaName: null,
                    visibility: null,
                    config: {
                        resultType: 'number',
                        decimals: 2,
                        blanks: 'zero',
                        formula: '',
                        showOnForm: true
                    }
                };
            default:
                return null;
        }
    }

    // ----- DnD intents (slice 3b — the canvas validated, the studio moves) -----

    /** Palette field dropped at a position: into a section (before an
     *  element or appended), or onto a page chip (that page's last section). */
    handleDropField(event) {
        const { field, sectionId, beforeId, pageId } = event.detail;
        this._mutate((spec) => {
            let section = null;
            if (sectionId) {
                const hit = this._findSection(spec, sectionId);
                section = hit && hit.section;
            } else if (pageId) {
                const page = (spec.pages || []).find((p) => p.id === pageId);
                if (!page) {
                    return false;
                }
                section = this._lastSectionOf(page);
                // a drop onto a page chip means "work there now"
                this.buildPageIndex = spec.pages.indexOf(page);
            }
            if (!section) {
                return false;
            }
            const element = this._mintElement(spec, field);
            section.elements = section.elements || [];
            const at = beforeId
                ? section.elements.findIndex((el) => el.id === beforeId)
                : -1;
            if (at >= 0) {
                section.elements.splice(at, 0, element);
            } else {
                section.elements.push(element);
            }
            this.selection = { kind: 'element', id: element.id };
            return undefined;
        });
    }

    /** Schema §4: content elements always carry binding null. Labels feed
     *  the blueprint; config defaults keep a fresh block visibly useful.
     *  Roster = BUILDER_SURFACES §1 (the FormStudio set, minus Hero). */
    _mintBlockElement(blockType) {
        const defaults = {
            richText: { label: 'Display text', config: { html: '' } },
            image: { label: 'Image', config: {} },
            callout: {
                label: 'Callout',
                config: { variant: 'info', html: '' }
            },
            divider: { label: 'Divider', config: {} },
            spacer: { label: 'Spacer', config: { size: 'medium' } },
            consent: { label: 'Consent', config: { html: '' } },
            file: { label: 'File Upload', config: {} },
            emptySpace: { label: 'Empty space', config: {} }
        };
        const d = defaults[blockType] || { label: blockType, config: {} };
        const element = {
            id: mintId('el'),
            type: blockType,
            binding: null,
            label: d.label,
            required: false,
            validation: [],
            config: d.config,
            visibility: null
        };
        if (blockType === 'consent') {
            // legacy default: acceptance required (a false answer fails the
            // required entry — engine §7)
            element.required = true;
            element.validation = [
                {
                    id: mintRuleId(),
                    type: 'required',
                    message: 'Please accept to continue.'
                }
            ];
        }
        return element;
    }

    /**
     * Content block placed (CANVAS_RULES §1/§3): INTO a field section
     * ({sectionId, beforeId}) as an ordinary element, or STANDALONE
     * ({pageId, beforeSectionId}) as a marked wrapper section — the legacy
     * serialization invariant, spec-shaped.
     */
    handleDropBlock(event) {
        const { blockType, sectionId, beforeId, beforeSectionId, pageId } =
            event.detail;
        this._mutate((spec) => {
            const element =
                blockType === 'calculated'
                    ? this._mintQuestion('calculated', spec)
                    : this._mintBlockElement(blockType);
            if (!element) {
                return false;
            }
            if (sectionId) {
                const hit = this._findSection(spec, sectionId);
                if (!hit || hit.section.block) {
                    return false; // §3: blocks hold nothing
                }
                if (element.type === FORMULA_TYPE && hit.section.repeat) {
                    return false; // C12: never in a repeating group
                }
                const els = (hit.section.elements = hit.section.elements || []);
                const at = beforeId
                    ? els.findIndex((el) => el.id === beforeId)
                    : -1;
                if (at >= 0) {
                    els.splice(at, 0, element);
                } else {
                    els.push(element);
                }
            } else {
                if (element.type === FORMULA_TYPE) {
                    return false; // inside a section only (the canvas asks)
                }
                const page =
                    (spec.pages || []).find((p) => p.id === pageId) ||
                    this._currentBuildPage(spec);
                if (!page) {
                    return false;
                }
                if (blockType === 'emptySpace') {
                    // BUILDER_SURFACES §1: Empty space is INSIDE-only — a
                    // pageless placement joins the page's last section, it
                    // never becomes a standalone wrapper
                    const section = this._lastSectionOf(page);
                    section.elements = section.elements || [];
                    section.elements.push(element);
                    if (pageId) {
                        this.buildPageIndex = spec.pages.indexOf(page);
                    }
                    this.selection = { kind: 'element', id: element.id };
                    return undefined;
                }
                const wrapper = {
                    id: mintId('sec'),
                    title: '',
                    style: 'plain',
                    columns: 1,
                    block: true,
                    elements: [element]
                };
                page.sections = page.sections || [];
                const at = beforeSectionId
                    ? page.sections.findIndex((s) => s.id === beforeSectionId)
                    : -1;
                if (at >= 0) {
                    page.sections.splice(at, 0, wrapper);
                } else {
                    page.sections.push(wrapper);
                }
                if (pageId) {
                    this.buildPageIndex = spec.pages.indexOf(page);
                }
            }
            this.selection = { kind: 'element', id: element.id };
            return undefined;
        });
    }

    /** Palette click-add: a standalone block at the end of the current
     *  page (palette stays — same bulk-add ruling as fields). */
    handleAddBlock(event) {
        if (event.detail.blockType === 'calculated') {
            // a Form's calculated answer (#78) is added like a question:
            // into the selected or last ordinary section, never a block
            this._addElementToCanvas((spec) =>
                this._mintQuestion('calculated', spec)
            );
            return;
        }
        this.handleDropBlock({
            detail: { blockType: event.detail.blockType }
        });
    }

    // ----- the Repeating Group flow (CANVAS_RULES §4) -----

    /** Non-null while the relationship picker is open: where the group
     *  lands once a child object is picked. Nothing is minted before then —
     *  Cancel simply abandons the drop. */
    relPickerOpen = false;
    _pendingRepeat = null;

    handleAddRepeater() {
        const page = this._currentBuildPage(this.spec);
        this._pendingRepeat = {
            pageId: (page && page.id) || null,
            beforeSectionId: null
        };
        this.relPickerOpen = true;
    }

    handleDropRepeater(event) {
        const { beforeSectionId, pageId } = event.detail;
        this._pendingRepeat = {
            beforeSectionId: beforeSectionId || null,
            pageId: pageId || null
        };
        this.relPickerOpen = true;
    }

    /** §4.3: picking mints the repeatable section AT the drop position,
     *  titled by the child object, selected, inspector open (its child-field
     *  list is how fields get in — the parent palette never feeds it). */
    handleRelPick(event) {
        const rel = event.detail.relationship;
        const at = this._pendingRepeat || {};
        this.relPickerOpen = false;
        this._pendingRepeat = null;
        this._mutate((spec) => {
            const page =
                (spec.pages || []).find((p) => p.id === at.pageId) ||
                this._currentBuildPage(spec);
            if (!page) {
                return false;
            }
            const section = {
                id: mintId('sec'),
                title: rel.childObjectLabel,
                columns: 1,
                elements: [],
                repeat: {
                    childObject: rel.childObject,
                    relationshipField: rel.linkingField,
                    relationshipName: rel.relationshipName,
                    style: 'stacked',
                    addLabel: `Add ${rel.childObjectLabel}`,
                    removeLabel: 'Remove',
                    entryLabel: `${rel.childObjectLabel} {index}`,
                    min: 1,
                    max: null
                }
            };
            page.sections = page.sections || [];
            const at2 = at.beforeSectionId
                ? page.sections.findIndex((s) => s.id === at.beforeSectionId)
                : -1;
            if (at2 >= 0) {
                page.sections.splice(at2, 0, section);
            } else {
                page.sections.push(section);
            }
            this.buildPageIndex = spec.pages.indexOf(page);
            this.selection = { kind: 'section', id: section.id };
            this._revealProperties();
            return undefined;
        });
    }

    handleRelCancel() {
        this.relPickerOpen = false;
        this._pendingRepeat = null;
    }

    handleMoveElement(event) {
        const { id, sectionId, beforeId, pageId } = event.detail;
        if (beforeId === id) {
            return; // dropped on itself
        }
        this._mutate((spec) => {
            const src = this._findElement(spec, id);
            if (!src) {
                return false;
            }
            let target = null;
            if (sectionId) {
                const hit = this._findSection(spec, sectionId);
                target = hit && hit.section;
            } else if (pageId) {
                const page = (spec.pages || []).find((p) => p.id === pageId);
                if (!page) {
                    return false;
                }
                target = [...(page.sections || [])]
                    .reverse()
                    .find((section) =>
                        canMoveElement(src.element, src.section, section)
                    );
                if (!target && !src.section.repeat) {
                    target = this._mintSection('Section');
                    page.sections = [...(page.sections || []), target];
                }
            }
            if (!canMoveElement(src.element, src.section, target)) {
                return false;
            }
            src.section.elements.splice(src.index, 1);
            target.elements = target.elements || [];
            const at = beforeId
                ? target.elements.findIndex((el) => el.id === beforeId)
                : -1;
            if (at >= 0) {
                target.elements.splice(at, 0, src.element);
            } else {
                target.elements.push(src.element);
            }
            this.selection = { kind: 'element', id };
            this.buildPageIndex = spec.pages.findIndex((page) =>
                (page.sections || []).includes(target)
            );
            return undefined;
        });
    }

    handleMoveSection(event) {
        const { id, beforeSectionId, pageId } = event.detail;
        if (id === beforeSectionId) {
            return;
        }
        this._mutate((spec) => {
            let srcPage = null;
            let srcIdx = -1;
            for (const p of spec.pages || []) {
                const i = (p.sections || []).findIndex((s) => s.id === id);
                if (i >= 0) {
                    srcPage = p;
                    srcIdx = i;
                    break;
                }
            }
            const target = (spec.pages || []).find((p) => p.id === pageId);
            if (!srcPage || !target) {
                return false;
            }
            const [section] = srcPage.sections.splice(srcIdx, 1);
            target.sections = target.sections || [];
            const at = beforeSectionId
                ? target.sections.findIndex((s) => s.id === beforeSectionId)
                : -1;
            if (at >= 0) {
                target.sections.splice(at, 0, section);
            } else {
                target.sections.push(section);
            }
            this.selection = { kind: 'section', id };
            this.buildPageIndex = spec.pages.indexOf(target);
            return undefined;
        });
    }

    handleMovePage(event) {
        const { id, beforeId } = event.detail;
        if (id === beforeId) {
            return;
        }
        this._mutate((spec) => {
            const pages = spec.pages || [];
            const activeId = (pages[this.buildPageIndex] || {}).id;
            const from = pages.findIndex((p) => p.id === id);
            if (from < 0) {
                return false;
            }
            const [page] = pages.splice(from, 1);
            const at = beforeId
                ? pages.findIndex((p) => p.id === beforeId)
                : -1;
            if (at >= 0) {
                pages.splice(at, 0, page);
            } else {
                pages.push(page);
            }
            // the blueprint keeps showing the page the user was on
            const keep = pages.findIndex((p) => p.id === activeId);
            this.buildPageIndex = keep >= 0 ? keep : 0;
            this.selection = { kind: 'page', id };
            return undefined;
        });
    }

    /** Preview-click selection sync (P3 requirement): a click on an element
     *  in the live preview selects it on the blueprint + opens properties. */
    handlePreviewSelect(event) {
        const id = event.detail.elementId;
        if (
            this.showNosy &&
            this.previewValues.help?.source === id &&
            this.helpTarget?.id !== id
        )
            return;
        this.guideId = null;
        this.guideTool = null;
        (this.spec.pages || []).forEach((p, i) => {
            for (const s of p.sections || []) {
                if ((s.elements || []).some((el) => el.id === id)) {
                    this.buildPageIndex = i;
                }
            }
        });
        const changed = !(
            this.selection &&
            this.selection.kind === 'element' &&
            this.selection.id === id
        );
        this.selection = { kind: 'element', id };
        this._revealProperties();
        // Narrow mode: a click in the preview deliberately keeps you on the
        // Preview tab. The selection still updates; the inspector is waiting
        // on the Editor tab when you go back. (narrowTab is left alone.) The
        // dot + one live line tell you so, once per change.
        if (this.isNarrowEditing && this.narrowTab === 'preview' && changed) {
            const node = this.selectedNode;
            const label = node && node.label ? node.label : 'Question';
            this.editorDot = true;
            this.narrowNote = `${label} selected. Open Editor to change it.`;
        }
    }

    handleAddPage() {
        this._mutate((spec) => {
            spec.pages = spec.pages || [];
            const page = {
                id: mintId('pg'),
                name: `Page ${spec.pages.length + 1}`,
                sections: []
            };
            spec.pages.push(page);
            this.buildPageIndex = spec.pages.length - 1;
            this.selection = { kind: 'page', id: page.id };
        });
    }

    handleAddSection(event) {
        const pageId = event.detail.pageId;
        this._mutate((spec) => {
            const page =
                (spec.pages || []).find((p) => p.id === pageId) ||
                this._currentBuildPage(spec);
            if (!page) {
                return false;
            }
            const section = {
                id: mintId('sec'),
                title: `Section ${(page.sections || []).length + 1}`,
                columns: 1,
                elements: []
            };
            page.sections = page.sections || [];
            page.sections.push(section);
            this.selection = { kind: 'section', id: section.id };
            return undefined;
        });
    }

    handleRemoveElement(event) {
        const id = event.detail.id;
        const found = this._findElement(this.spec || {}, id);
        const before = this.spec;
        this._mutate((spec) => {
            for (const page of spec.pages || []) {
                for (const section of page.sections || []) {
                    const i = (section.elements || []).findIndex(
                        (el) => el.id === id
                    );
                    if (i >= 0) {
                        section.elements.splice(i, 1);
                        const next =
                            section.elements[i] || section.elements[i - 1];
                        this.selection = next
                            ? { kind: 'element', id: next.id }
                            : { kind: 'section', id: section.id };
                        this.buildPageIndex = spec.pages.indexOf(page);
                        return undefined;
                    }
                }
            }
            return false;
        });
        if (this.spec !== before && found) {
            this._noteBrokenReaders(
                [id],
                `“${found.element.label || 'that question'}”`
            );
        }
    }

    handleRemoveSection(event) {
        const id = event.detail.id;
        const before = this.spec;
        const ids = [];
        for (const page of (before && before.pages) || []) {
            for (const section of page.sections || []) {
                if (section.id === id) {
                    (section.elements || []).forEach((el) => ids.push(el.id));
                }
            }
        }
        this._mutate((spec) => {
            for (const page of spec.pages || []) {
                const i = (page.sections || []).findIndex((s) => s.id === id);
                if (i >= 0) {
                    page.sections.splice(i, 1);
                    const next = page.sections[i] || page.sections[i - 1];
                    this.selection = next
                        ? { kind: 'section', id: next.id }
                        : { kind: 'page', id: page.id };
                    this.buildPageIndex = spec.pages.indexOf(page);
                    return undefined;
                }
            }
            return false;
        });
        if (this.spec !== before) {
            this._noteBrokenReaders(ids, 'a question in that section');
        }
    }

    handleRemovePage(event) {
        const id = event.detail.id;
        const before = this.spec;
        const ids = [];
        for (const page of (before && before.pages) || []) {
            if (page.id === id) {
                for (const section of page.sections || []) {
                    (section.elements || []).forEach((el) => ids.push(el.id));
                }
            }
        }
        this._mutate((spec) => {
            const i = (spec.pages || []).findIndex((p) => p.id === id);
            if (i < 0 || spec.pages.length < 2) {
                return false; // never delete the only page
            }
            spec.pages.splice(i, 1);
            this.buildPageIndex = Math.min(i, spec.pages.length - 1);
            this.selection = {
                kind: 'page',
                id: spec.pages[this.buildPageIndex].id
            };
            return undefined;
        });
        if (this.spec !== before) {
            this._noteBrokenReaders(ids, 'a question on that page');
        }
    }

    /**
     * Remove stays one click with Undo (DESIGN_SYSTEM §5.0). When the
     * deleted questions fed calculated answers that are still on the form, or
     * an after-submit outcome's conditions, a warning notice (5.19) names
     * them, with Undo (spec §6). Both hold Publish until fixed. Text that
     * shows the deleted answers is named too, but Publish goes ahead.
     */
    _noteBrokenReaders(removedIds, what) {
        const removed = new Set(removedIds);
        const names = [];
        for (const page of (this.spec && this.spec.pages) || []) {
            for (const section of page.sections || []) {
                for (const el of section.elements || []) {
                    if (
                        el &&
                        el.type === FORMULA_TYPE &&
                        !removed.has(el.id) &&
                        idsRead((el.config && el.config.formula) || '').some(
                            (read) => removed.has(read)
                        )
                    ) {
                        names.push(
                            `“${el.label || el.formulaName || 'Calculated answer'}”`
                        );
                    }
                }
            }
        }
        const outcomes = outcomesReading(
            this.spec?.settings?.completion,
            removedIds
        ).map((name) => `“${name}”`);
        const listOf = (all) => {
            const last = all[all.length - 1];
            if (all.length === 1) return last;
            return `${all.slice(0, -1).join(', ')} and ${last}`;
        };
        const sentences = [];
        if (names.length) {
            const one = names.length === 1;
            sentences.push(
                `${listOf(names)} ${one ? 'reads' : 'read'} ${what}. ${
                    one ? 'It shows' : 'They show'
                } #Error! and Publish waits until you fix ${
                    one ? 'it' : 'them'
                } or undo.`
            );
        }
        if (outcomes.length) {
            const one = outcomes.length === 1;
            sentences.push(
                `The after-submit ${one ? 'outcome' : 'outcomes'} ${listOf(
                    outcomes
                )} ${one ? 'uses' : 'use'} ${what}. Publish waits until you fix ${
                    one ? 'it' : 'them'
                } in Design › Advanced design › Finish or undo.`
            );
        }
        const texts = textsReading(this.spec, removedIds);
        if (texts.length) {
            const named = listOf(texts);
            sentences.push(
                `${named[0].toUpperCase()}${named.slice(1)} used the answer to ${what}. People will now see the backup words, or nothing.`
            );
        }
        this.removedNotice = sentences.length
            ? { focusId: removedIds[0], text: sentences.join(' ') }
            : null;
    }

    handleRemovedUndo() {
        // focus goes back to what Undo brings back, not to the page body
        this._focusAfterNotice = (this.removedNotice || {}).focusId || '';
        this.removedNotice = null;
        this.handleUndo();
    }

    handleRemovedDismiss() {
        this._focusAfterNotice = (this.selection && this.selection.id) || '';
        this.removedNotice = null;
    }

    handleSelect(event) {
        this.guideId = null;
        this.guideTool = null;
        this.selection = event.detail;
        this._revealProperties();
    }

    handleBuildPageChange(event) {
        this.buildPageIndex = event.detail.index;
    }

    handleBackToPalette() {
        this.propsOpen = false;
        if (this._helpOrigin) this._restoreOrigin = true;
    }

    // ----- edit → autosave -----

    handleSpecChange(event) {
        if (this.isReadOnly || this.editorLocked) {
            return; // viewing history is inert — autosave must never arm
        }
        this.spec = event.detail.spec;
        this.removedNotice = null;
        this._history.record(JSON.stringify(this.spec));
        this._syncHistoryFlags();
        this._queueSave();
    }

    // ----- undo / redo (slice 6: restored states persist like edits,
    // WITHOUT re-recording — the manager already holds them) -----

    get undoDisabled() {
        return !this.canUndo || this.modeDisabled;
    }

    get redoDisabled() {
        return !this.canRedo || this.modeDisabled;
    }

    handleUndo() {
        if (this.undoDisabled) return;
        this.removedNotice = null;
        this._applyHistory(this._history.undo());
    }

    handleRedo() {
        if (this.redoDisabled) return;
        this._applyHistory(this._history.redo());
    }

    _applyHistory(snapshot) {
        this._syncHistoryFlags();
        if (!snapshot || this.modeDisabled) {
            return;
        }
        this.spec = JSON.parse(snapshot);
        this._queueSave();
        // a restored state may not contain the selection or the shown page
        if (this.selection && !this._selectionTarget(this.spec)) {
            this.selection = null;
        }
        const last = (this.spec.pages || []).length - 1;
        if (this.buildPageIndex > last) {
            this.buildPageIndex = Math.max(last, 0);
        }
        // undo/redo across a Connected-object commit: resync the derived
        // state AND the Form__c mirror (the server write isn't in the
        // snapshot — without this the mirror silently diverges, SO review)
        const restored =
            (this.spec.form && this.spec.form.targetObject) || null;
        if (restored !== this.objectApi) {
            this.objectApi = restored;
            this._loadMappingFields();
            setContextObject({
                formId: this.formId,
                objectApi: restored
            }).catch(() => {
                // best-effort: the next explicit card action re-syncs
            });
        }
    }

    _queueSave() {
        this._saveSession.revision += 1;
        // a stale tab never saves again: Reload is the only way on
        if (this.isStale) return;
        // Keep a failure actionable until an actual retry begins.
        if (!this.saveFailed) this.saveState = 'dirty';
        clearTimeout(this._saveTimer);
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        this._saveTimer = setTimeout(() => this._save(), SAVE_DEBOUNCE_MS);
    }

    _save() {
        clearTimeout(this._saveTimer);
        const session = this._saveSession;
        if (
            !session ||
            this.isReadOnly ||
            !this.spec ||
            this.archived ||
            this.isStale
        ) {
            return Promise.resolve(false);
        }
        if (!session.inFlight) {
            session.inFlight = this._drainSaves(session).finally(() => {
                session.inFlight = null;
            });
        }
        return session.inFlight;
    }

    /** One request at a time; edits arriving during a save are coalesced into
     *  the next request. Only the latest acknowledged revision may say saved. */
    async _drainSaves(session) {
        while (session.revision > session.savedRevision) {
            const revision = session.revision;
            const hadDraft = Boolean(this.draftVersionId);
            this.saveState = 'saving';
            try {
                // Serialization is deliberate: concurrent requests can overwrite newer edits.
                const specJson = JSON.stringify(this.spec);
                // eslint-disable-next-line no-await-in-loop
                const out = await saveDraft({
                    formId: session.formId,
                    specJson,
                    baseStamp: session.stamp
                });
                if (session !== this._saveSession) return false;
                session.stamp = out.stamp;
                session.savedSpecJson = specJson;
                this.draftVersionId = out.draftVersionId;
                session.savedRevision = revision;
                if (!hadDraft) {
                    this.versionNumber = out.versionNumber;
                    this._refreshVersions();
                }
            } catch (error) {
                if (session === this._saveSession) {
                    clearTimeout(this._saveTimer);
                    if (isArchivedRefusal(error)) {
                        this._showArchivedKeepingEdits();
                    } else if (isStaleRefusal(error)) {
                        this.saveState = 'stale';
                    } else {
                        this.saveState = 'error';
                    }
                }
                return false;
            }
            clearTimeout(this._saveTimer);
        }
        this.saveState = 'saved';
        if (this._publishBlockedBySave) {
            this.publishError = '';
            this._publishBlockedBySave = false;
        }
        return true;
    }

    // ----- public link / guest access (A1.5b) -----

    get publicHelp() {
        // pair the term with plain meaning (owner: explain fancy terms)
        return this.isPublished
            ? 'Anyone with the public link can open and submit this form without a Salesforce login.'
            : 'Turn on guest access to share a public link after you publish.';
    }

    async handleTogglePublic(event) {
        if (this.togglingPublic) return;
        const next = event.detail?.checked ?? event.target.checked;
        const session = this._saveSession;
        this.publicError = '';
        this.publicSaved = false;
        // Turning it ON was already asked inline by the settings panel
        // (lightning/confirm never settles after Cancel in the VF Studio).
        const write = {};
        this._publicWrites.set(session.formId, write);
        this.togglingPublic = true;
        try {
            const result = await setGuestAccess({
                formId: session.formId,
                enabled: next
            });
            write.committed = Boolean(result);
            if (session.formId !== this.formId) return;
            this.isPublic = write.committed;
            this.publicSaved = true;
            if (session !== this._saveSession) return;
            this.justPublishedPrivate = false;
            this.mintedLink = null;
            this.copyStatus = '';
            this.showCopyAddress = false;
        } catch (error) {
            if (session.formId !== this.formId) return;
            this.publicError =
                error?.body?.message || "Couldn't save public access.";
        } finally {
            this._publicWrites.delete(session.formId);
            if (session.formId === this.formId) this.togglingPublic = false;
        }
    }

    // ----- publish (resolve-at-publish, P2 contract) -----

    /**
     * Publish-time warnings, or nothing.
     *
     * A failure here must never stop a publish: the warnings are a courtesy,
     * and refusing to publish because we could not compute them would be a
     * worse outcome than publishing without them.
     *
     * But it is logged, because the failure mode is indistinguishable from
     * "nothing to warn about" — a missing Apex class grant would quietly turn
     * the whole feature off and read as reassurance. The console is the only
     * place that difference can show without nagging the author.
     */
    async _publishCheck() {
        let check;
        let activity;
        let lastActivityMinutes;
        let fillingMinutes;
        try {
            const found = await publishWarnings({
                formId: this.formId,
                specJson: JSON.stringify(this.spec)
            });
            activity = found?.recentActivity;
            lastActivityMinutes = found?.lastActivityMinutes;
            fillingMinutes = found?.fillingMinutes;
            check = {
                blockers: (found && found.blockers) || [],
                warnings: (found && found.warnings) || [],
                items: (found && found.items) || []
            };
        } catch (e) {
            // publishSpec is the gate (F2 D38), so a failed check only costs
            // the author the preview of what publish would refuse.
            console.error('Publish warnings unavailable:', e);
            check = { blockers: [], warnings: [], items: [] };
        }
        // Choices a rule still checks for but the question dropped (DEFERRED
        // 29): warnings only, worked out here where the live list is held.
        const gone = this._goneValueWarnings();
        if (gone.length) {
            // The dialog shows the placed items when there are any, so the
            // server's plain sentences must go in with them, not vanish.
            const items = check.items.length
                ? check.items
                : [
                      ...check.blockers.map((text) => ({
                          severity: 'blocker',
                          text
                      })),
                      ...check.warnings.map((text) => ({
                          severity: 'warning',
                          text
                      }))
                  ];
            check = {
                blockers: check.blockers,
                warnings: [...check.warnings, ...gone.map((g) => g.text)],
                items: [...items, ...gone.map((g) => g.item)]
            };
        }
        // Preserve the general interruption notice even if the preflight fails.
        return {
            ...check,
            republishing: this.isPublished || typeof activity === 'boolean',
            recentActivity: activity === true,
            lastActivityMinutes,
            fillingMinutes
        };
    }

    /** "Go there" from the publish dialog: the tab, then the thing on it. */
    _goTo(goTo) {
        if (this.isReadOnly) {
            return;
        }
        if (goTo.mode === 'data' && usesMappingSteps(this.formType)) {
            // A mapping step: Build, the rail on Mapping, and the dialog open
            // at that step (the target keeps its old 'data' name).
            this.handleModeBuild();
            this._openMapping(goTo);
            // eslint-disable-next-line @lwc/lwc/no-async-operation
            requestAnimationFrame(() => {
                const palette = this.template.querySelector(
                    'c-final-field-palette'
                );
                if (palette) {
                    palette.showMapping();
                }
            });
        } else if (goTo.mode === 'build' && goTo.id) {
            this.handleModeBuild();
            this.handleLogicJump({
                detail: { kind: goTo.kind || 'element', id: goTo.id }
            });
        }
    }

    async _confirmPublish(session) {
        while (session === this._saveSession) {
            const revision = session.revision;
            const publicAccess = this.isPublic;
            const stillCurrent = () =>
                session === this._saveSession &&
                revision === session.revision &&
                publicAccess === this.isPublic;
            // Edits can land while Apex calculates the warnings. Only present
            // and accept a confirmation for the revision that was checked.
            // Sequential on purpose: each pass re-checks the newest revision.
            // eslint-disable-next-line no-await-in-loop
            const check = await this._publishCheck();
            const {
                blockers,
                warnings,
                items,
                republishing,
                recentActivity,
                lastActivityMinutes,
                fillingMinutes
            } = check;
            if (!stillCurrent()) continue;
            // eslint-disable-next-line no-await-in-loop
            const choice = await FinalPublishDialog.open({
                size: 'small',
                label: blockers.length
                    ? 'Can’t publish yet'
                    : warnings.length || recentActivity
                      ? 'Publish anyway?'
                      : 'Publish form',
                formName: this.formName,
                republishing,
                recentActivity,
                lastActivityMinutes,
                fillingMinutes,
                blockers,
                warnings,
                items
            });
            if (session !== this._saveSession) return false;
            if (choice && choice.goTo) {
                this._goTo(choice.goTo);
                return false;
            }
            if (choice !== true) return false;
            if (stillCurrent()) return true;
        }
        return false;
    }

    async handlePublish() {
        if (this.publishDisabled) return;
        const session = this._saveSession;
        this._confirmingPublish = true;
        try {
            if (!(await this._confirmPublish(session))) return;
        } catch {
            this.publishError = 'Publishing couldn’t start. Try again.';
            return;
        } finally {
            this._confirmingPublish = false;
        }
        if (session !== this._saveSession) return;
        this.publishing = true;
        this.publishError = '';
        this._publishBlockedBySave = false;
        this.closeSettings();
        try {
            clearTimeout(this._saveTimer);
            // Always save first, even with nothing pending: the save's stale
            // check stops a tab left open from publishing its old copy over
            // newer work (review 7-2). It also means a save can't finish
            // after publish and recreate its draft.
            if (!this.isStale) session.revision += 1;
            const saved = await this._save();
            if (session !== this._saveSession) return;
            if (!saved) {
                // archived and stale each already say what happened
                if (this.archived || this.isStale) return;
                this._publishBlockedBySave = true;
                this.publishError =
                    'Publishing didn’t start because the draft couldn’t be saved. Retry saving your draft first.';
                return;
            }
            // Keep the acknowledged spec and its stamp together across the theme fetch.
            const { formId, stamp, savedSpecJson } = session;
            const savedSpec = JSON.parse(savedSpecJson);
            let customProps = null;
            const theme = savedSpec.theme || {};
            if (theme.source === 'custom' && theme.name) {
                const json = await getCustomTheme({ themeId: theme.name });
                customProps = json ? JSON.parse(json) : null;
            }
            if (session !== this._saveSession) return;
            const resolved = resolveSpecForPublish(savedSpec, customProps);
            await publishSpec({
                formId,
                specJson: JSON.stringify(resolved),
                baseStamp: stamp
            });
            // The draft row IS the published version now (review 7-1):
            // there is no draft to delete, so a reload finishes publishing.
            if (session !== this._saveSession) return;
            await this._load();
            this.justPublishedPrivate =
                this.formId === session.formId &&
                this.isPublished &&
                !this.isPublic;
        } catch (error) {
            if (session === this._saveSession) {
                if (isArchivedRefusal(error)) {
                    this._showArchivedKeepingEdits();
                    return;
                }
                if (isStaleRefusal(error)) {
                    this.saveState = 'stale';
                    return;
                }
                this.publishError =
                    'Publishing failed. Your form is still open for editing.';
            }
        } finally {
            this.publishing = false;
        }
    }

    // ----- custom-theme editor (same wiring as the P2 harness) -----

    @track editorOpen = false;
    editorThemeId = null;
    editorStartFrom = null;
    editorThemeName = null;
    /** 'brand' opens a new theme on "Your brand" (the gallery's card). */
    editorStartMode = null;
    // where the dialog was opened from, so Cancel goes back there
    _editorOrigin = null;

    handleThemeEdit(event) {
        this.editorThemeId = event.detail.themeId;
        this.editorStartFrom = event.detail.startFrom;
        this.editorThemeName = event.detail.themeName || null;
        this.editorStartMode = null;
        this._editorOrigin = 'panel';
        this.editorOpen = true;
    }

    /** The gallery's "Create from your brand" card: the same ONE theme
     *  dialog, opened on "Your brand" (IMPL_PLAN_THEME_CREATOR). */
    handleBrandCreate() {
        this.editorThemeId = null;
        this.editorStartFrom = null;
        this.editorThemeName = null;
        this.editorStartMode = 'brand';
        this._editorOrigin = 'gallery';
        this.editorOpen = true;
    }

    handleEditorCancel() {
        this.editorOpen = false;
        if (this._editorOrigin === 'gallery') {
            const panel = this.template.querySelector('c-final-design-panel');
            if (panel) {
                panel.openThemeGallery();
            }
        }
        this._editorOrigin = null;
    }

    // ----- what the theme dialog needs to know about this form -----

    get brandLayout() {
        return (
            (this.spec && this.spec.layout && this.spec.layout.type) || 'scroll'
        );
    }

    /** The form's layout block: the brand preview draws its width and bleed. */
    get brandFormLayout() {
        return (this.spec && this.spec.layout) || null;
    }

    get brandPaneFlow() {
        const o =
            (this.spec && this.spec.layout && this.spec.layout.options) || {};
        return o.paneFlow || '';
    }

    get brandLogoUrl() {
        const h = (this.spec && this.spec.header) || {};
        return (h.logo && h.logo.url) || '';
    }

    get brandHeaderArrangement() {
        return ((this.spec && this.spec.header) || {}).arrangement || '';
    }

    /** Saved: the form takes the org theme (and the logo, if asked). */
    async handleThemeSaved(event) {
        this.editorOpen = false;
        this._editorOrigin = null;
        const { id, logo } = event.detail || {};
        const next = JSON.parse(JSON.stringify(this.spec));
        next.theme = { source: 'custom', name: id, overrides: {} };
        if (logo && logo.url) {
            next.header = {
                ...(next.header || {}),
                logo: { url: logo.url, versionId: logo.versionId }
            };
        }
        this.handleSpecChange({ detail: { spec: next } });
        const panel = this.template.querySelector('c-final-design-panel');
        if (panel) {
            await panel.refreshThemes(id);
        }
    }
}
