import uploadRequest from '@salesforce/apex/FinalUploadController.uploadRequest';
import { createFileUploadSession } from './fileUploadSession';
import { LightningElement, api, wire } from 'lwc';
import { focusTarget, targetTop } from 'c/finalViewDestination';
import { revealStatus, submissionFailure } from 'c/finalSubmitFeedback';
import {
    t,
    tn,
    resolveLanguage,
    loadLanguage,
    pickLanguage,
    normalizeLanguage,
    htmlLanguage,
    localizeSpec
} from 'c/finalTranslate';
import { CurrentPageReference, NavigationMixin } from 'lightning/navigation';
import { getRecord, notifyRecordUpdateAvailable } from 'lightning/uiRecordApi';
import { getObjectInfo } from 'lightning/uiObjectInfoApi';
import USER_ID from '@salesforce/user/Id';
import IS_GUEST from '@salesforce/user/isGuest';
import { usesAnswerStore } from 'c/finalFormTypes';
import LOCALE from '@salesforce/i18n/locale';
import CURRENCY from '@salesforce/i18n/currency';
import TIME_ZONE from '@salesforce/i18n/timeZone';
import {
    answerWords,
    fillHtml,
    fillText,
    readsOf,
    RECORD,
    recordWords
} from 'c/finalAnswerWords';
import { formatResult } from 'c/finalFormulaEngine';
import {
    calculate,
    formulaPlan,
    isFormula,
    payloadCalculated,
    ruleTypeOf,
    ruleValues,
    sameValues,
    withoutHelpers
} from 'c/finalFormulaRuntime';

/** Calculated answers wait this long after typing pauses (#78, §9.1). */
const RECALC_MS = 150;
const NO_CALC = Object.freeze({ results: {}, ruleValues: {} });
/** Blocks whose text can show answers (#80). */
const ANSWER_TEXTS = new Set(['richText', 'callout']);
import USER_OBJECT from '@salesforce/schema/User';
import getSpecEnvelope from '@salesforce/apex/FinalRuntimeController.getSpecEnvelope';
import submitForm from '@salesforce/apex/FinalSubmitController.submitForm';
import loadRelatedLists from '@salesforce/apex/FinalRelatedListService.load';
import getCustomTheme from '@salesforce/apex/FinalThemeController.getCustomTheme';
import getRecordContext from '@salesforce/apex/FinalSurveyObjectController.getRecordContext';
import getLinkContext from '@salesforce/apex/FinalAutofillController.getLinkContext';
import getUserValues from '@salesforce/apex/FinalAutofillController.getUserValues';
import getUserPreviewValues from '@salesforce/apex/FinalAutofillController.getUserPreviewValues';
import { resolveTokens, fontManifest } from 'c/finalThemeEngine';
import { localizeAssetUrls } from 'c/finalThemeAssets';
import {
    neutralFocusTokens,
    openPageTokens,
    sectionFocusStyle
} from 'c/finalFocusTreatment';
import {
    openPageTextTokens,
    sectionTextStyle,
    withErrorText,
    withFillPair
} from 'c/finalReadableText';
import {
    getLayout,
    isOnePerScreen,
    layoutNamesPages
} from 'c/finalLayoutRegistry';
import { ensureFontRefs } from 'c/finalFontBundle';
import {
    evaluateVisibility,
    ruleResult,
    conditionResult,
    whenApplies,
    isUnboundEmail,
    validateElement,
    isEmailAddress
} from 'c/finalExpressionEngine';
import { sampleAnswer } from 'c/finalSampleAnswers';
import {
    EVERYONE_ELSE,
    outcomesOf,
    pickOutcome,
    webAddress
} from 'c/finalOutcomes';
import { reconcileAnswers, pageAnchor, restorePage } from './previewSession';
import { repeatsPageName } from 'c/finalPageName';
import {
    repeatLimits,
    isAnswerable,
    isBlankAnswer,
    minimumMessage
} from 'c/finalRepeatGroups';
import { headerFade, headerHasSurface, paneFadeEligible } from './headerFade';
import {
    isPlainSectionStyle,
    flatSection,
    ownStylesShow,
    plainStart,
    startsPlain
} from './plainSections';
import {
    // The engine's two-argument reconcile, as the call below always meant:
    // previewSession's three-argument copy was imported by mistake and,
    // called with two, saw no next spec and dropped every rule.
    reconcileAutofillSession,
    extractDestinations,
    createAutofillSession,
    extractAutofillRules,
    computeRulesFingerprint,
    seedStaticDefaults,
    onManualEdit,
    onSourceChanged,
    onResult,
    isRequestCurrent,
    onRequestFailure,
    isEmptyAnswer,
    sameAnswer,
    isUntouchedStartingValue,
    clearStartingMarker
} from './autofillEngine';
import {
    normalizeParams,
    readUtm,
    linkDescriptors,
    buildLinkPlan,
    linkValues
} from './linkPrefill';
import recordNames from '@salesforce/apex/FinalLookupController.recordNames';
import resolveLinked from '@salesforce/apex/FinalLookupController.resolveLinked';

/** How long a link fill (member plan, lookup check) may hold the form. */
const LINK_WAIT_MS = 10000;

/** The address bar's query, decoded the standard way (first value wins). */
function rawQuery() {
    const out = {};
    try {
        const search = window.location && window.location.search;
        if (search) {
            new URLSearchParams(search).forEach((v, k) => {
                if (!Object.prototype.hasOwnProperty.call(out, k)) {
                    out[k] = v;
                }
            });
        }
    } catch {
        // no readable location (a locked-down host): the page state serves
    }
    return out;
}

/** Numbers each blocked click's jump to the first red question. Module-level,
 *  so two viewers on one page never hand out the same number — the renderers
 *  remember the numbers they already acted on (IMPL_PLAN_BLOCKED_MESSAGE §3). */
let focusSeq = 0;

/** The header's colours and plate on the open page (kept on completion). */
const HEADER_PAGE_KEYS = [
    '--c-header-text',
    '--c-header-text-weak',
    '--c-header-plate'
];

/**
 * One-question-per-screen auto-split (SURVEY_PLAN §10 Q4, ruled 2026-07-27,
 * built 2026-07-31). RENDER-TIME only — the authored spec keeps its pages and
 * sections; each question becomes its own virtual page whose single section
 * inherits the parent's title/style/visibility, so section theming, rules and
 * OneAtATime's section-label eyebrow keep working. The in-card section header
 * renders only on the section's FIRST question (the renderer's existing
 * `showHeader !== false` escape — this is its first writer). Repeat sections
 * stay ATOMIC: one screen for the whole repeater. Virtual pages drop `name`
 * so steppers/tabs fall back to honest numbering (Step 1…N).
 */
/** True when an enabled Autofill rule fills from the survey's record
 *  ("The record this survey is about"): it gates the record-context call. */
function specHasLinkAutofill(spec) {
    const rules =
        (spec.settings &&
            spec.settings.prefill &&
            spec.settings.prefill.autofillRules) ||
        [];
    return rules.some(
        (r) => r && r.enabled === true && r.source && r.source.type === 'link'
    );
}

/** SO-3: any record-sourced rule row anywhere a rules config can live —
 *  page/section/element visibility plus validation `when` gates. */
/**
 * D55: every Current user field a rule reads — page, section and element
 * visibility plus validation `when` gates — as paths ('Title',
 * 'Profile.Name'), sorted and de-duplicated.
 */
function collectUserPaths(pages) {
    const paths = new Set();
    const scan = (config) => {
        for (const r of (config && config.rules) || []) {
            if (typeof r.source === 'string' && r.source.startsWith('user:')) {
                paths.add(r.source.slice(5));
            }
        }
    };
    for (const page of pages || []) {
        scan(page.visibility);
        for (const sec of page.sections || []) {
            scan(sec.visibility);
            for (const el of sec.elements || []) {
                scan(el.visibility);
                for (const v of el.validation || []) {
                    scan(v.when);
                }
            }
        }
    }
    return [...paths].sort();
}

/** A field from a getRecord reply, one hop deep ('Profile.Name'). */
function readUserField(record, path) {
    const [first, second] = path.split('.');
    const field = record.fields && record.fields[first];
    if (!field) {
        return undefined; // not readable: optionalFields left it out
    }
    if (!second) {
        return field.value;
    }
    const parent = field.value;
    const inner = parent && parent.fields && parent.fields[second];
    return inner ? inner.value : null; // no role → blank, not unreadable
}

function specHasRecordRules(spec) {
    const inConfig = (config) =>
        (config && config.rules ? config.rules : []).some(
            (r) =>
                typeof r.source === 'string' && r.source.startsWith('record:')
        );
    for (const page of spec.pages || []) {
        if (inConfig(page.visibility)) {
            return true;
        }
        for (const sec of page.sections || []) {
            if (inConfig(sec.visibility)) {
                return true;
            }
            for (const el of sec.elements || []) {
                if (inConfig(el.visibility)) {
                    return true;
                }
                for (const v of el.validation || []) {
                    if (inConfig(v.when)) {
                        return true;
                    }
                }
            }
        }
    }
    return false;
}

// Theme tokens the engine emits ONLY when the author picked a global Section
// style or a section color/border (token contract v1, the conditional trio).
const SECTION_STYLE_TOKENS = [
    '--c-section-bg',
    '--c-section-border',
    '--c-section-shadow'
];

function splitOnePerScreen(pages) {
    const out = [];
    const pageId = (page, suffix) => `${page.id || page.key || 'p'}~${suffix}`;
    for (const page of pages) {
        (page.sections || []).forEach((section, si) => {
            // Builder specs always carry ids; positional fallbacks guard
            // hand-authored JSON from `p~undefined` LWC key collisions.
            const secId = section.id || `s${si}`;
            // repeaters are atomic by nature; keepTogether is the AUTHORED
            // version of the same promise (Card Deck multi-input step,
            // owner 2026-08-01) — the whole section rides one screen
            if (section.repeat || section.keepTogether) {
                out.push({
                    ...page,
                    name: undefined,
                    id: pageId(page, secId),
                    key: pageId(page, secId),
                    sections: [section]
                });
                return;
            }
            (section.elements || []).forEach((el, i) => {
                const elKey = el.id || `${secId}e${i}`;
                out.push({
                    ...page,
                    name: undefined,
                    id: pageId(page, elKey),
                    key: pageId(page, elKey),
                    sections: [
                        {
                            ...section,
                            id: `${secId}~${elKey}`,
                            showHeader: i === 0 ? section.showHeader : false,
                            // reviewer blocker B2 (2026-07-31): a one-question
                            // screen is never an accordion — inherited
                            // collapse flags left screen 1 EMPTY behind a
                            // chevron while Next walked right past it
                            collapsible: false,
                            defaultCollapsed: false,
                            // conversational scale (owner 2026-07-31): a lone
                            // question is a HEADLINE, not a 13px form label —
                            // the section renderer promotes the type tiers
                            convo: true,
                            elements: [el]
                        }
                    ]
                });
            });
        });
    }
    return out;
}

/** A server message about a related-list row itself, not one of its
 *  questions (Part 2: "no longer exists", "changed in two lists"). */
const ROW_ERROR = '__row';

/** The list by Submit shows this many questions, then "and N more". */
const BLOCKED_LIST_MAX = 5;

/** How long a submit may be in flight before the bar says "Still sending...". */
const STILL_SENDING_MS = 5000;

/**
 * finalFormViewer — P0 minimal viewer: fetches one published Spec_JSON__c blob,
 * parses it (FORM_SPEC_SCHEMA v1), resolves tokens, lazy-loads the nav primitive
 * from the registry, and hands everything to finalPageFrame.
 *
 * Token source (ARCH §5): a published `resolved.tokens` snapshot wins; otherwise
 * the engine runs live (builder-preview semantics — fine for internal P0).
 * `?c__formId=` / `?c__versionId=` URL params override the configured properties.
 */
/**
 * A fingerprint of everything a lookup's filter depends on.
 *
 * The server owns the real filter; this is only here so the control can notice
 * that the ground moved under a selection the respondent already made. When
 * this string changes and a record is still held, that record may no longer
 * qualify and the respondent is told so immediately rather than at submit.
 */
/** A question answered by picking a record. */
export function isLookupInput(el) {
    const input = el && el.config && el.config.inputType;
    return input === 'reference' || input === 'lookup';
}

/**
 * What the Studio preview searches: the question's own lookup config, or for
 * a plain lookup the object it points at (the server's minimal config,
 * FinalLookupController.configFor). Null when neither is known.
 */
export function previewLookupConfig(el) {
    if (el && el.lookupConfig) {
        return el.lookupConfig;
    }
    const ref = el && el.config && el.config.referenceTo;
    return typeof ref === 'string' && ref ? { targetObject: ref } : null;
}

/**
 * A site guest can't search this lookup: the server answers a guest only
 * when the author switched "Allow guests" on (FinalLookupController
 * .guestSearch), so the box shows a note instead. Signed-in people and the
 * Studio are never blocked.
 */
export function guestCannotSearch(el, isGuest = IS_GUEST) {
    if (!isGuest || !el || !(el.lookupConfig || isLookupInput(el))) {
        return false;
    }
    return !(el.lookupConfig && el.lookupConfig.allowGuest === true);
}

export function lookupFilterKey(el, answers) {
    const rows =
        el && el.lookupConfig && el.lookupConfig.filter
            ? el.lookupConfig.filter.rows
            : null;
    if (!Array.isArray(rows)) {
        return '';
    }
    const parts = [];
    for (const row of rows) {
        const raw = row && row.value;
        if (typeof raw === 'string' && raw.indexOf('$field.') === 0) {
            const id = raw.slice(7);
            const v = answers ? answers[id] : undefined;
            parts.push(id + '=' + JSON.stringify(v === undefined ? null : v));
        }
    }
    return parts.join('|');
}

export default class FinalFormViewer extends NavigationMixin(LightningElement) {
    @api formId;
    @api versionId;
    /** Guest hosts only: the page's signed bot-check ticket, which address
     *  search sends with every call. Ignored for signed-in users. */
    @api guestTicket;
    @api uploadContextVersion;
    _uploadEpoch = 0;
    _uploadSpecIdentity;
    _fileUploadSession;
    _fileUploadKey;
    _pendingFileReads = [];

    async handleFileReadStart(event) {
        event.stopPropagation();
        const read = event.detail;
        this._pendingFileReads = [...this._pendingFileReads, read];
        try {
            await read.settled;
        } finally {
            this._pendingFileReads = this._pendingFileReads.filter(
                (pending) => pending !== read
            );
        }
    }

    // A stepper can unmount the picker while keeping the same answers.
    // Retire its read only when the viewer abandons that answer session.
    _cancelFileReads() {
        for (const read of this._pendingFileReads) read.cancel();
        this._pendingFileReads = [];
    }
    get stagedUploads() {
        return this._editSpec?.settings?.uploads?.transport === 'stagedV1';
    }
    get uploadPreview() {
        return (
            this.authoring ||
            this.preservePreview ||
            (!!this._inlineSpec && !this.delegateSubmit)
        );
    }
    _uploadIdentity() {
        return [
            this.effectiveFormId,
            this.effectiveVersionId,
            this.uploadContextVersion,
            this._urlLinkToken
        ].join('|');
    }
    _uploadCall(operation) {
        if (!this.delegateSubmit)
            return uploadRequest({ requestJson: JSON.stringify(operation) });
        return new Promise((resolve, reject) =>
            this.dispatchEvent(
                new CustomEvent('uploadrequest', {
                    detail: { operation, resolve, reject }
                })
            )
        );
    }
    _uploads() {
        const key = this._uploadIdentity();
        if (this._fileUploadKey !== key) {
            this._fileUploadSession?.dispose();
            this._fileUploadSession = createFileUploadSession(
                (operation) => this._uploadCall(operation),
                {
                    formId: this.effectiveFormId,
                    versionId: this.effectiveVersionId
                }
            );
            this._fileUploadKey = key;
        }
        return this._fileUploadSession;
    }
    _hasUploads() {
        return (
            !!this._uploads().token ||
            Object.entries(this.answers).some(
                ([id, rows]) =>
                    this._ruleTypeIndex.get(id) === 'file' &&
                    Array.isArray(rows) &&
                    rows.length > 0
            )
        );
    }
    async handleUploadOperation(event) {
        event.stopPropagation();
        const { operation, resolve, reject } = event.detail;
        const identity = this._uploadIdentity();
        let session;
        try {
            if (this._submitting || !this.stagedUploads || this.uploadPreview)
                throw new Error(t('Final_Run_UploadUnavailable'));
            session = this._uploads();
            const result = await session.run(operation);
            if (identity !== this._uploadIdentity())
                throw new Error(t('Final_Run_UploadUnavailable'));
            if (operation.action === 'remove')
                this._finishRemoval(operation, true);
            resolve(result);
        } catch (error) {
            if (
                operation.action === 'remove' &&
                session &&
                session === this._fileUploadSession &&
                identity === this._uploadIdentity()
            )
                this._finishRemoval(operation, false);
            reject(error);
        }
    }

    // A step change can unmount the picker before deletion settles. Update
    // the viewer's answer even then. An unconfirmed result enables Retry.
    _finishRemoval({ elementId, fileKey }, confirmed) {
        const rows = this.answers[elementId];
        if (
            !Array.isArray(rows) ||
            !rows.some((row) => row.key === fileKey && row.state === 'removing')
        )
            return;
        const value = confirmed
            ? rows.filter((row) => row.key !== fileKey)
            : rows.map((row) => {
                  return row.key === fileKey
                      ? { ...row, state: 'pending' }
                      : row;
              });
        this._applyValueChange({ elementId, value });
    }

    /**
     * Builder-preview mode: clicks on rendered elements re-emit as
     * `elementselect` {elementId} so the studio can sync its selection
     * (P3 preview-click requirement). The section renderer announces the
     * clicked element with a COMPOSED `elementclick` (synthetic shadow
     * retargets composedPath, so the viewer cannot resolve it from here) —
     * no nav primitive knows. Never set on published/guest renders.
     */
    @api authoring = false;

    /** Opt-in only from the Studio stage; guest inline-spec semantics stay unchanged. */
    @api preservePreview = false;
    @api previewState;
    @api buildPreview = false;
    @api explainRules = false;
    @api previewReasons;
    _helpTarget;
    @api
    get helpTarget() {
        return this._helpTarget;
    }
    set helpTarget(value) {
        if (
            this._helpTarget?.id === value?.id &&
            this._helpTarget?.topic === value?.topic &&
            this._helpTarget?.trial === value?.trial
        )
            return;
        this._helpTarget = value;
        this._spot = null;
        // Changing the selected guide need not redraw the form. Send its
        // initial result even if the admin has yet to edit any answer.
        Promise.resolve().then(() => {
            if (this.isConnected && this._helping && this.model)
                this._sendPreviewValues();
        });
    }
    _spot;
    _spotSequence = 0;

    _helpRow(id) {
        if (!this._helping || !this.model || !id) return null;
        for (const page of this._inlineSpec.pages || []) {
            for (const section of page.sections || []) {
                const el = section.elements?.find((q) => q.id === id);
                if (el) return { page, section, el };
            }
        }
        return null;
    }

    @api
    checkPreviewAnswer(id, value) {
        return this.testing ? this._checkAnswer(id, value) : null;
    }

    _checkAnswer(id, value) {
        const row = this._helpRow(id);
        if (!row || row.section.repeat) return null;
        const ctx = this._ruleCtx();
        if (ctx.isHidden?.(id)) return 'This question is hidden.';
        const checks = (row.el.validation || []).filter(
            (v) => v.type !== 'required'
        );
        if (!checks.some((v) => whenApplies(v.when, ctx)))
            return 'These checks do not apply yet.';
        if (isBlankAnswer(value)) return 'Enter an answer to test the check.';
        return validateElement(row.el, value, ctx)[0] || 'Passes';
    }

    _helpState() {
        const row = this._helpRow(this.helpTarget?.id);
        if (!row) return null;
        const { el, page, section } = row;
        const id = el.id;
        const checking = this.helpTarget.topic === 'checks';
        const trial = this.helpTarget.trial;
        const ctx = this._ruleCtx();
        const rules = el.visibility?.rules || [];
        const source = checking ? id : rules[0]?.source;
        const parent = [page, section].find(
            (o) => !evaluateVisibility(o.visibility, ctx)
        );
        const repeated =
            !!section.repeat ||
            rules.some((r) => this._helpRow(r.source)?.section.repeat);
        const hidden =
            !!parent ||
            !!ctx.isHidden?.(id) ||
            !evaluateVisibility(el.visibility, ctx);
        const editable =
            !repeated &&
            !!source &&
            this._testableFields().some((f) => f.id === source);
        return {
            id,
            source,
            parent: parent?.id,
            hidden,
            repeated,
            editable,
            results: repeated ? [] : rules.map((rule) => ruleResult(rule, ctx)),
            combined:
                !repeated && rules.length
                    ? conditionResult(el.visibility, ctx)
                    : null,
            check: checking ? this._checkAnswer(id, this.answers[id]) : null,
            // Re-evaluate an unapplied trial with each change in rule context.
            // Keep the actual answer's check separate for Apply and navigation.
            trial:
                checking && trial !== undefined
                    ? {
                          value: trial,
                          check: this._checkAnswer(id, trial)
                      }
                    : undefined
        };
    }

    @api
    showPreviewTarget(id) {
        if (!this.testing) return null;
        const row = this._helpRow(id);
        if (!row || row.section.repeat) return null;
        const ctx = this._ruleCtx();
        const parent = [row.page, row.section].find(
            (o) => !evaluateVisibility(o.visibility, ctx)
        );
        const hidden =
            !!parent ||
            !!ctx.isHidden?.(id) ||
            !evaluateVisibility(row.el.visibility, ctx);
        if (hidden && !this.explaining) return 'Hidden';
        const summary = parent || (hidden && this._onePerScreen);
        if (!summary) {
            const at = this.visiblePages.findIndex((p) =>
                p.sections.some(
                    (s) =>
                        s.elements.some((q) => q.id === id) ||
                        (hidden && s.id === row.section.id)
                )
            );
            if (at >= 0 && this.model.paginates) this.pageIndex = at;
        }
        this._spot = {
            id: parent?.id || id,
            summary: !!summary,
            n: ++this._spotSequence
        };
        return hidden ? 'Hidden' : 'Visible';
    }
    _tested = {};
    _previewEdits = {};

    get testing() {
        return (
            this.authoring &&
            this.buildPreview &&
            this.preservePreview &&
            !!this._inlineSpec &&
            !this.delegateSubmit
        );
    }

    /** Can answer Nosy's questions about a rule. Design's preview can too: it
     *  only reads, so none of Build's testing tools come with it. */
    get _helping() {
        return (
            this.testing ||
            (!!this.helpTarget &&
                this.preservePreview &&
                !!this._inlineSpec &&
                !this.delegateSubmit)
        );
    }

    _testableFields() {
        return this.visiblePages.flatMap((p) =>
            (p.sections || [])
                .filter((s) => !s.repeat)
                .flatMap((s) =>
                    (s.elements || []).filter(
                        (el) =>
                            isAnswerable(el) &&
                            !el.readOnly &&
                            !el.disabled &&
                            !el.config?.readOnly &&
                            !el.config?.disabled &&
                            !['formula', 'file', 'consent'].includes(el.type) &&
                            !el.lookupConfig &&
                            !isLookupInput(el)
                    )
                )
        );
    }

    _tryAnswer(el, value) {
        // Refresh only the changed widget's local state. Remounting the
        // preview would lose unrelated edits, including local upload picks.
        this._previewEdits = {
            ...this._previewEdits,
            [el.id]: (this._previewEdits[el.id] || 0) + 1
        };
        this._cancelViewMove();
        this._applyValueChange({ elementId: el.id, value }, true);
    }

    @api
    setPreviewAnswer(id, value) {
        if (!this.testing || !this.model || this._submitting || this.completed)
            return false;
        this._releaseCalc();
        const el = this._testableFields().find((field) => field.id === id);
        if (!el) return false;
        this._tryAnswer(el, value);
        return true;
    }

    @api
    fillSampleAnswers() {
        if (!this.testing || !this.model || this._submitting || this.completed)
            return 0;
        this._releaseCalc();
        const targets = new Set(
            extractAutofillRules(this._inlineSpec).flatMap((rule) =>
                (rule.mappings || []).map((m) => m.to)
            )
        );
        let count = 0;
        // Snapshot eligibility once. Newly revealed questions wait for the
        // next click. An earlier answer can also hide a later question.
        for (const el of this._testableFields()) {
            if (targets.has(el.id) || !isBlankAnswer(this.answers[el.id]))
                continue;
            const value = sampleAnswer(el);
            if (
                value === undefined ||
                (this._hasRules && this._ruleCtx().isHidden?.(el.id))
            )
                continue;
            this._tryAnswer(el, value);
            count++;
        }
        return count;
    }

    get explaining() {
        return (
            this.testing && this.explainRules && this.model && this._hasRules
        );
    }

    _hiddenLine(owner, label) {
        const reason = this.previewReasons?.[owner.id];
        return (
            (label || 'Question') +
            ' is hidden' +
            (reason ? ' · ' + reason : '')
        );
    }

    // The nav receives presentation hints only. visiblePages is still the
    // authority for progression, validation, focus and the outgoing payload.
    get displayPages() {
        const visible = this.visiblePages;
        const spot = this.testing && this._spot;
        const explain = this.explaining && !this._onePerScreen;
        if (!explain && !spot) return visible;
        const sources = new Map(
            this.model.pages.flatMap((p) =>
                (p.sections || []).map((s) => [s.id, s])
            )
        );
        return visible.map((p) => ({
            ...p,
            sections: p.sections.map((s) => {
                if (s.repeat) return s;
                const shown = new Set(s.elements.map((el) => el.id));
                const hidden = [];
                if (explain)
                    (sources.get(s.id)?.elements || []).forEach((el, index) => {
                        if (!shown.has(el.id))
                            hidden.push({
                                id: el.id,
                                index,
                                text: this._hiddenLine(el, el.label)
                            });
                    });
                const focus =
                    spot &&
                    !spot.summary &&
                    (shown.has(spot.id) ||
                        hidden.some((h) => h.id === spot.id));
                return hidden.length || focus
                    ? {
                          ...s,
                          previewHidden: hidden,
                          previewSpot: focus ? spot : undefined
                      }
                    : s;
            })
        }));
    }

    get hiddenSummary() {
        if (!this.explaining) return [];
        const ctx = this._ruleCtx();
        const lines = new Map();
        const include = (item, label, prefix = '') => {
            const text = prefix + this._hiddenLine(item, label);
            lines.set(prefix + item.id, { key: prefix + item.id, text });
        };
        // A virtual one-question screen has a synthetic id and no title.
        // Describe each original parent once using its authored name and rule.
        const pages = this._onePerScreen
            ? this._inlineSpec.pages
            : this.model.pages;
        for (const page of pages || []) {
            if (!evaluateVisibility(page.visibility, ctx)) {
                include(page, page.name || 'Page');
                continue;
            }
            for (const s of page.sections || []) {
                if (!evaluateVisibility(s.visibility, ctx)) {
                    include(s, s.title || 'Section');
                } else if (s.repeat && !s.repeat.readOnly) {
                    this._groupEntries(s, ctx, false).entries.forEach(
                        (entry, i) => {
                            for (const el of s.elements || []) {
                                if (entry.hidden.includes(el.id))
                                    include(
                                        el,
                                        el.label,
                                        (s.title || 'Group') +
                                            ' · Entry ' +
                                            (i + 1) +
                                            ' · '
                                    );
                            }
                        }
                    );
                } else if (this._onePerScreen) {
                    for (const el of s.elements || []) {
                        if (!evaluateVisibility(el.visibility, ctx))
                            include(el, el.label);
                    }
                }
            }
        }
        return [...lines.values()];
    }
    _previewSpec;
    _previewRevision = 0;

    @api
    getPreviewState() {
        if (!this.preservePreview) return undefined;
        if (!this._previewSpec) return this.previewState;
        return {
            spec: this._previewSpec,
            answers: { ...this.answers },
            repeatKeys: JSON.parse(JSON.stringify(this._repeatKeys || {})),
            anchor: pageAnchor(this.visiblePages[this.pageIndex]),
            pageIndex: this.pageIndex,
            startedAt: this._startedAt
        };
    }

    /**
     * Embedded-surface override forwarded to the page frame (tri-state:
     * undefined = frame auto-detects from the URL). The studio's preview
     * stage forces true so embedded-only page treatments render in previews
     * hosted outside /lightning/ (the VF full-page studio).
     */
    @api embedded;
    @api contentSized = false;

    get navOptions() {
        // Only the host can opt in. Never take this flag from a saved layout.
        return { ...this.model.layoutOptions, contentSized: this.contentSized };
    }

    /**
     * Delegated submit (guest host, Phase A2). When true, a validated submit
     * does NOT call internal Apex or simulate — it emits `submitrequest`
     * {payload} and waits for the host to resolve it via `completeSubmit()` or
     * `failSubmit(message)`. The host owns the guest Apex call; the viewer stays
     * a pure renderer that never imports the guest controller. Wins over the
     * inline-spec simulate below (the host feeds the viewer an inline spec).
     */
    @api delegateSubmit = false;

    /**
     * Inline spec (pre-save preview — creation flow step 3, builder preview
     * later). When set, it wins over formId/versionId and no Apex load runs.
     * Re-setting it re-applies; navigation position survives when the layout
     * and page count are unchanged (so live-typing the title doesn't yank the
     * preview back to page 1).
     */
    @api
    get spec() {
        return this._inlineSpec;
    }
    set spec(value) {
        this._inlineSpec = value;
        if (value) {
            this._apply(value, { preserveNav: true });
        }
    }

    /**
     * Studio only: the language the author asked to preview (the Translate
     * screen's "Preview in French"). Honoured only while `authoring` is true,
     * and it wins over `?lang=`. Ignored when the form does not offer it.
     */
    @api
    get previewLanguage() {
        return this._previewLanguage;
    }
    set previewLanguage(value) {
        const next = value || null;
        if (next === this._previewLanguage) {
            return;
        }
        this._previewLanguage = next;
        // the Translate screen's choice replaces a pick made from the menu
        this._chosenLang = null;
        if (this._inlineSpec) {
            this._apply(this._inlineSpec, { preserveNav: true });
        }
    }
    _previewLanguage = null;

    model;
    tokens = {};
    /** One at a time open page: the card-scope tokens, kept for the
     *  completion screen, which draws a card (IMPL_PLAN_TEXT_CONTRAST §4.7). */
    _cardTokens = null;
    navCtor;
    error;

    /** Step-flow state (paginated layouts). The viewer is the engine for now. */
    pageIndex = 0;

    /** Pages whose validation failures are SHOWN (a blocked advance or
     *  submit reveals them; before that a half-typed form stays quiet).
     *  Reassigned wholesale so the getters recompute. */
    _revealed = [];

    /** Where the last blocked click sends the cursor:
     *  `{ n, elementId, sectionIds }`. Fixed AT the click and never
     *  recomputed — fixing the first red question must not hand the number
     *  to the next one and pull the cursor away mid-typing. */
    _focusTarget = null;

    /** Post-submit: true renders c/finalAfterSubmit instead of the nav.
     *  MUST be a declared field — undeclared assignments aren't reactive. */
    completed = false;

    /** The after-submit outcome this submission got (DEFERRED 79): an outcome
     *  id, or null for the setup everyone else gets. Decided once, from the
     *  answers being sent: nothing that changes afterwards may swap it. */
    _outcomeId = null;

    /**
     * Studio previews only: show this outcome's ending without filling the
     * form in (an outcome id, or 'else' for everyone else's). Cleared, the
     * preview goes back to the form.
     */
    _previewOutcome = null;
    @api
    get previewOutcome() {
        return this._previewOutcome;
    }
    set previewOutcome(value) {
        const was = this._previewOutcome;
        this._previewOutcome = value || null;
        if (!this.completionPreview || this._previewOutcome === was) return;
        this.completed = Boolean(this._previewOutcome);
    }

    /** Studio previews only: from the ending back to the form, answers kept. */
    @api
    returnToForm() {
        if (!this.completionPreview) return;
        this._previewOutcome = null;
        this.completed = false;
    }

    /**
     * The page frame's tokens. On the One at a time open page the page's
     * colours are swapped in while the questions show; the completion screen
     * draws a CARD, so it gets the card's colours (text, focus and backing)
     * back. Only under the text marker: a form published before keeps its
     * page swap through completion, exactly as before.
     */
    get frameTokens() {
        if (
            this.completed &&
            this._cardTokens &&
            this.tokens['--c-text-treatment']
        ) {
            // the header still sits on the page above the thank-you card,
            // so it keeps the page's header colours and plate
            const header = {};
            HEADER_PAGE_KEYS.forEach((key) => {
                if (this.tokens[key] !== undefined) {
                    header[key] = this.tokens[key];
                }
            });
            return { ...this._cardTokens, ...header };
        }
        return this.tokens;
    }

    /** Submit-engine state (slice 7).
     *
     *  Exposed READ-ONLY. This was briefly `@api submitError`, which made every
     *  one of the component's own assignments an `@lwc/lwc/no-api-reassignments`
     *  violation — a component may not reassign its own public property, and
     *  LWC's one-way data flow says the owner writes it. Nothing outside ever
     *  set it (only Studio/tests READ it), so a getter over private state gives
     *  the same access without breaking the contract. */
    _submitError;

    @api
    get submitError() {
        return this._submitError;
    }

    /** Autofill could not fill a question. Its own store since the Submit
     *  failure moved down by the button: nobody clicked a button to cause
     *  this one, so it stays at the top (IMPL_PLAN_BLOCKED_MESSAGE §5). */
    _autofillError;

    @api
    get autofillError() {
        return this._autofillError;
    }

    /** The step-flow layouts (One at a time, Split's One at a time pane)
     *  have no line by the button, so their Submit failure keeps the top
     *  banner it always had (IMPL_PLAN_BLOCKED_MESSAGE §3a). */
    get topSubmitError() {
        const banner = this.topBanner;
        return banner ? banner.text : undefined;
    }
    submittedRecordId = null;
    _submittingFlag = false;
    /** True once a submit has been in flight for STILL_SENDING_MS: the submit
     *  bar then swaps "Sending..." for "Still sending..." (a slow connection
     *  or the guest bot check still working). Cleared with the flag. */
    _stillSending = false;
    _stillSendingTimer = null;
    /** The host said this page's response is already in: Submit stays off for
     *  the rest of the visit (failSubmit(message, { locked: true })). */
    _submitLocked = false;
    get _submitting() {
        return this._submittingFlag;
    }
    set _submitting(value) {
        const on = Boolean(value);
        if (on === this._submittingFlag) {
            return;
        }
        this._submittingFlag = on;
        // LWC cannot bind inert declaratively. Apply it immediately, including
        // removing it before a server-rejected field renders and takes focus.
        this._lockSubmissionSurface(on);
        clearTimeout(this._stillSendingTimer);
        this._stillSendingTimer = null;
        this._stillSending = false;
        if (on) {
            // eslint-disable-next-line @lwc/lwc/no-async-operation
            this._stillSendingTimer = setTimeout(() => {
                this._stillSendingTimer = null;
                if (this._submittingFlag) {
                    this._stillSending = true;
                }
            }, STILL_SENDING_MS);
        }
    }
    _startedAt = null;

    /** Live answers keyed by element id (schema §8) — fed by the valuechange
     *  re-emit chain; drives rule evaluation now, submission in the P3
     *  submit slice. Replaced wholesale so getters recompute.
     *
     *  Exposed READ-ONLY for the same reason as submitError above: this is the
     *  component's own state, reassigned constantly, so `@api answers` made
     *  every assignment an LWC violation. Reassigning the private field is
     *  still reactive, and external callers (Studio, tests) only read. */
    _answers = {};

    // ---- calculated answers (#78, CALCULATED_ANSWERS_SPEC §9) ----
    /** formulaPlan() of the loaded spec; null when it has none. */
    _formulaPlan = null;
    /** While typing pauses: the answers the shown results were worked out
     *  from. Released 150 ms after the last change, or by Next and Submit. */
    _calcHold = null;
    _calcTimer;
    /** Not reactive: a cache the getters fill (mutated, never reassigned). */
    _calcMemo = { key: null, value: null };
    /** TODAY()'s time zone from the spec envelope (C4). */
    _servedTimeZone = null;
    /** What the Studio was last told (previewvalues). */
    _sentPreviewValues;

    @api
    get answers() {
        return this._answers;
    }

    /** SO-3 record-rule verdicts from getRecordContext ({factKey: boolean}).
     *  DECLARED (reactive) — visibility getters recompute when facts land;
     *  null = no record context, record rows read "no match". */
    _ruleFacts = null;
    /** Whether _ruleFacts came from an injected (guest/link/preview) context. */
    _factsInjected = false;

    _inlineSpec;
    _urlFormId;
    _urlVersionId;
    _loadedKey;
    /** SO-4: guest-host-injected {ruleFacts, prefill} (see recordContext). */
    _injectedCtx;
    /** Personalized link token from `?c__rt=` (signed-in hosts only; the guest
     *  host reads its own and delegates submit). */
    _urlLinkToken;
    /** The language whose built-in words are loaded (null = defaults). */
    _languageLoaded = null;
    /** The language chosen for this visit (null = none asked for). */
    _lang = null;
    /** The language the visitor picked from the menu (null = none yet). */
    _chosenLang = null;
    /** `formId|token` whose link context was requested — one fetch per link. */
    _linkCtxKey;
    /** True while the link's values load: shows the spinner, holds Submit. */
    _linkLoading = false;

    /** Explicit host inputs. Blank means create / no survey context. */
    _existingRecordId;
    _surveyContextRecordId;
    _pageRef;
    _urlExistingRecordId;
    _urlSurveyContextRecordId;
    _surveyContextKey;
    _surveyLoading = false;
    _editConfigurationError;

    @api
    get existingRecordId() {
        return this._existingRecordId;
    }
    set existingRecordId(value) {
        this._existingRecordId = value;
        this._recordInputsChanged();
    }

    @api
    get surveyContextRecordId() {
        return this._surveyContextRecordId;
    }
    set surveyContextRecordId(value) {
        this._surveyContextRecordId = value;
        this._recordInputsChanged();
    }

    _recordInput(property, urlValue) {
        return String(property || '').trim() || String(urlValue || '').trim();
    }

    _isPageRecordExpression(value) {
        return value === 'recordId' || value === '{!recordId}';
    }

    _resolveRecordInput(value) {
        const candidate = this._isPageRecordExpression(value)
            ? this._pageRef?.type === 'standard__recordPage'
                ? this._pageRef.attributes?.recordId
                : null
            : value;
        return /^(?:[a-zA-Z0-9]{15}|[a-zA-Z0-9]{18})$/.test(candidate || '')
            ? candidate
            : null;
    }

    get _existingInput() {
        return this._recordInput(
            this._existingRecordId,
            this._urlExistingRecordId
        );
    }

    get _surveyInput() {
        return this._recordInput(
            this._surveyContextRecordId,
            this._urlSurveyContextRecordId
        );
    }

    _surveyKey() {
        return JSON.stringify([
            this._surveyInput,
            this._resolveRecordInput(this._surveyInput)
        ]);
    }

    _recordInputsChanged() {
        if (
            !this._editSpec ||
            this.authoring ||
            this.preservePreview ||
            this.delegateSubmit
        )
            return;
        if (this.error && !this.model) {
            this._apply(this._editSpec);
        } else if (this._editSpec.form?.type === 'survey') {
            if (this._surveyKey() !== this._surveyContextKey) {
                // Invalidate the old response before the next asynchronous apply.
                this.model = null;
                this._answers = {};
                this._recordCtx = null;
                this._ruleFacts = null;
                this._injectedCtx = null;
                this._apply(this._editSpec);
            }
        } else {
            this._prepareEditMode(this._editSpec);
            // a new record means a new session: the signed-in person fills again
            this._loadUserValues(this._applySeq, this._editSpec);
        }
    }

    /** The hosting record page's object, injected by the platform on
     *  `lightning__RecordPage` ONLY. Undefined on every other host, which is
     *  what keeps the placement guard in `_apply` inert everywhere else. */
    _objectApiName;
    @api
    get objectApiName() {
        return this._objectApiName;
    }
    set objectApiName(value) {
        if (value === this._objectApiName) return;
        this._objectApiName = value;
        if (this._editSpec) this._apply(this._editSpec);
    }

    /** Edit mode (IMPL_PLAN_RECORD_PAGE_EDIT Slice 2): the record this form
     *  edits, the bound fields to read off it, and the element↔field map used
     *  to seed answers. Set only when existingRecordId is explicitly configured. */
    _editRecordId = null;

    /** elementId → message, for lookups whose filter moved under them. */
    _lookupStale = {};
    /** elementId → the resolved name of a restored selection. */
    _lookupLabels = {};
    _lookupSelections = {};
    // ---- DEFERRED 56: fill from a link (IMPL_PLAN_LINK_PREFILL §5) ----
    /** The page state: lower-cased keys, one `c__` stripped. */
    _urlParams = {};
    /** `{ source, medium, campaign }` from the link, or null. */
    _utm = null;
    /** The members-only plan from the site host (field names, lookup tags). */
    _memberLinkPlan = null;
    /** True while the site host fetches that plan (capped at LINK_WAIT_MS). */
    _linkPlanWaiting = false;
    _linkPlanTimer;
    /** Link lookups being checked on the server: elementId → { gen, timer }. */
    _linkLookups = {};
    _linkLookupGen = 0;
    /** Lookups the current link fills, kept for the step after seeding. */
    _seededLinkLookups = {};
    /** Record-page Autofill replies that arrived before the record did. */
    _heldOpening = [];
    _editObject = null;
    _editFields = [];
    _editFieldByElement = [];
    _editSpec;
    _editContextKey;
    _editState = 'inactive';
    _editGeneration = 0;
    _editReaders = [];
    _editStartedRevisions = {};
    _submitGeneration = 0;
    /** elementId -> [message] from the SERVER's rejection of the last submit.
     *  Separate from client validation so the two can coexist on one field. */
    _serverFieldErrors = {};

    /** Repeating groups (IMPL_PLAN_RELATED_RECORDS §3): per group, the entry
     *  keys in order and the next key number — `{ keys: ['en_0'], seq: 1 }`.
     *  Parallel to the answer list `repeat:{sectionId}`; never sent. Mutated
     *  in place when it is only being made consistent with the answers
     *  (no render needed), replaced wholesale when a group changes. */
    _repeatKeys = {};
    /** sectionId -> entry key -> elementId -> [message]: the server's
     *  refusal of one related record, kept by KEY so removing an earlier
     *  entry can't slide it onto a neighbour (§4). */
    _serverEntryErrors = {};
    /** What the server refused, as the list by Submit shows it (DEFERRED
     *  #68): `{ key, text, elementIds, group, target }` per refusal, built
     *  by _applyServerErrors. Empty for any other failure. An item leaves
     *  the list when the respondent edits the question it names. */
    _serverItems = [];
    /** sectionId -> the key order as it was sent, to turn the server's
     *  zero-based entryIndex back into an entry key. */
    _submitEntryKeys = {};

    /** Related lists on a record page (IMPL_PLAN_RELATED_RECORDS Part 2,
     *  slice 1): sectionId -> { state: 'loading' | 'ready' | 'failed',
     *  rows, total, error, childLabel, childLabelPlural, childObject }.
     *  null when the form is not editing a record. */
    _relatedLists = null;
    _listsGeneration = 0;
    /** sectionId -> recordId -> the row's values as loaded: what "changed"
     *  is measured against, so only changed fields are sent (slice 2). */
    _listBaseline = {};
    /** sectionId -> record ids marked "Will be deleted when you save"
     *  (slice 3); deleted at Save, never before. */
    _listDeletes = {};
    /** sectionId -> the entry keys in the order they were last sent. */
    _sentKeys = {};

    /** Autofill state machine and active lookup queries (IMPL_PLAN_AUTOFILL_RULES §6). */
    _autofillSession = null;
    activeAutofillRequests = [];
    _autofillTimers = new Map();
    /** Signed-in-person reads in flight: [{ ruleId, generation }] (7.2). */
    userAutofillPending = [];
    _userRulesKey = null;

    @wire(CurrentPageReference)
    wiredPageRef(ref) {
        this._urlFormId = ref && ref.state ? ref.state.c__formId : undefined;
        this._urlVersionId =
            ref && ref.state ? ref.state.c__versionId : undefined;
        this._pageRef = ref;
        this._urlExistingRecordId = ref?.state?.c__existingRecordId;
        this._urlSurveyContextRecordId = ref?.state?.c__surveyContextRecordId;
        this._urlLinkToken = ref?.state?.c__rt || undefined;
        // DEFERRED 56: what the link carries, read once per load. The
        // address bar's own query wins over the page state: the public
        // site hands `+` through undecoded (`Hello+from+a+link`, org-proven
        // 2026-12-01) while LEX decodes it to a space, so only the standard
        // decoder (`+` = space, `%2B` = a literal plus) gives both hosts the
        // same value.
        this._urlParams = normalizeParams({
            ...(ref?.state || {}),
            ...rawQuery()
        });
        this._utm = readUtm(this._urlParams);
        this._recordInputsChanged();
        this._load();
    }

    connectedCallback() {
        // A composed, bubbling event from the lookup reaches the host. The
        // listener goes here rather than in the constructor: under Lightning
        // Web Security a constructor-time template listener never fires.
        if (!this._lookupListenerBound) {
            this._lookupListenerBound = true;
            this.addEventListener('lookupinvalid', (e) =>
                this.handleLookupInvalid(e)
            );
            this.addEventListener('lookupselection', (e) =>
                this.handleLookupSelection(e)
            );
            // Owner 2026-09-27: while Autofill fills the form, nothing can be
            // typed, tabbed to or pasted (the cover takes the clicks). Focus
            // stays where it was, so the person carries on from the lookup.
            const guard = (e) => {
                if (this.isAutofillPending) {
                    e.preventDefault();
                }
            };
            this.addEventListener('keydown', (e) => {
                // Shortcuts (copy, find, reload), Escape and the F-keys
                // change nothing on the form, so they still work. Arrows
                // stay blocked: they change radios, sliders and pick-lists.
                if (
                    e.ctrlKey ||
                    e.metaKey ||
                    e.altKey ||
                    e.key === 'Escape' ||
                    /^F\d{1,2}$/.test(e.key || '')
                ) {
                    return;
                }
                guard(e);
            });
            this.addEventListener('beforeinput', guard);
            this.addEventListener('paste', guard);
        }
        if (this._connectedOnce) {
            this._refreshNavCtor();
            if (this._surveyLoading && this._editSpec)
                this._apply(this._editSpec);
            if (
                this._editState === 'loading' &&
                this._editRecordId &&
                this._autofillSession
            )
                this._beginEditRead();
        }
        this._connectedOnce = true;
        this._load();
    }

    /** Timers and reads must die with the component. Completion state
     *  survives an LWR reconnect, with the completion screen's own controls. */
    disconnectedCallback() {
        this._cancelViewMove();
        clearTimeout(this._calcTimer);
        this._cancelFileReads();
        this._fileUploadSession?.dispose();
        this._fileUploadSession = undefined;
        this._fileUploadKey = undefined;
        this._editGeneration += 1;
        this._editReaders = [];
        this._submitGeneration += 1;
        this._submitting = false;
        clearTimeout(this._linkPlanTimer);
        this._cancelLinkLookups();
        this._heldOpening = [];
        for (const timerId of this._autofillTimers.values()) {
            clearTimeout(timerId);
        }
        this._autofillTimers.clear();
    }

    /**
     * LWR page caching (Experience Cloud) can reconnect a SURVIVING viewer
     * instance into a freshly rebuilt Locker realm (tab-away/tab-back). The
     * statically imported children re-upgrade fine, but the `lwc:is` ctor
     * cached on this instance still points at the OLD realm's class — the new
     * realm's registry refuses it ("Illegal constructor" /
     * "getDefinition of undefined") and the page goes blank. `_load()` can't
     * help: the `_loadedKey` guard short-circuits on an unchanged form. So on
     * every reconnect, drop the cached ctor and re-resolve it through the
     * registry so the CURRENT realm supplies the class. Spec, answers, and
     * page position all survive — only the nav element remounts.
     * (FINALFORMVIEWER_EXPERIENCE_CLOUD_BLANK_PAGE.md, Option B.)
     */
    async _refreshNavCtor() {
        if (!this._appliedLayoutType && !this.navCtor) {
            return; // nothing applied yet — first _load/_apply owns it
        }
        this.navCtor = undefined; // unmount the stale element first
        try {
            const module = await getLayout(this._appliedLayoutType).load();
            this.navCtor = module.default;
        } catch {
            // chunk load failed at reconnect — say so instead of a blank page
            this.error = t('Final_Run_FormCouldNotLoad');
        }
    }

    get effectiveFormId() {
        return this._urlFormId || this.formId || this._servedFormId;
    }

    /**
     * The published version on screen. Loaded by form id alone, it is the one
     * the server served (getSpecEnvelope): lookup search and signed-in
     * Autofill both need it (IMPL_PLAN_F2_AUTOFILL 6.0).
     */
    get effectiveVersionId() {
        return this._urlVersionId || this.versionId || this._servedVersionId;
    }

    _servedVersionId = null;
    _servedFormId = null;

    async _load() {
        if (this._inlineSpec) {
            return;
        }
        // What was ASKED for, never what came back: keying on the served
        // ids would make the next wire tick look like a new form and reload
        // it, wiping what the person had typed.
        const formId = this._urlFormId || this.formId;
        const versionId = this._urlVersionId || this.versionId;
        if (!formId && !versionId) {
            return;
        }
        const key = `${formId}|${versionId}`;
        if (key === this._loadedKey) {
            return;
        }
        this._loadedKey = key;
        this._cancelFileReads();
        this._servedVersionId = null;
        this._servedFormId = null;
        this._submitGeneration += 1;
        this._submitting = false;
        this._editSpec = null;
        this._editGeneration += 1;
        this._editReaders = [];
        this.model = null;
        try {
            const served = await getSpecEnvelope({
                formId: formId || null,
                versionId: versionId || null
            });
            if (key !== this._loadedKey) return;
            this._servedVersionId = (served && served.versionId) || null;
            this._servedFormId = (served && served.formId) || null;
            this._servedTimeZone = (served && served.timeZone) || null;
            await this._apply(JSON.parse(served.spec));
        } catch (e) {
            if (key !== this._loadedKey) return;
            this.model = null;
            this.error =
                (e && e.body && e.body.message) ||
                t('Final_Run_FormCouldNotLoad');
        }
    }

    /** The language the link asks for (`?lang=` or `?c__lang=`), or null. */
    _wantedLanguage() {
        const state = (this._pageRef && this._pageRef.state) || {};
        return resolveLanguage({ param: state.c__lang || state.lang });
    }

    /** sessionStorage key for the language the visitor chose (this form). */
    _langStorageKey() {
        return `final-lang:${this.effectiveFormId || 'inline'}`;
    }

    /** The language the visitor picked from the menu, this visit; else null. */
    _chosenLanguage() {
        if (this._chosenLang) {
            return this._chosenLang;
        }
        // An explicit ?lang= link beats a remembered pick; authoring never
        // reads storage (the Studio must not inherit a visitor's choice).
        if (this.authoring || this._wantedLanguage()) {
            return null;
        }
        try {
            return (
                window.sessionStorage.getItem(this._langStorageKey()) || null
            );
        } catch {
            return null;
        }
    }

    /** Screen readers pronounce the form by the `lang` on this component; the
     *  page around it keeps its own. A form without language settings gets
     *  none: nobody told us what language its words are in. */
    _sayLanguage(code) {
        const lang = htmlLanguage(code);
        if (lang) {
            this.setAttribute('lang', lang);
        } else {
            this.removeAttribute('lang');
        }
    }

    /**
     * The menu's data, or null when it must not show: needs 2+ offered
     * languages and the author's switch left on. Record-edit forms never show
     * it (a re-apply there would re-read the record over the typed answers).
     */
    _languageMenuFor(spec, wanted) {
        const langs = spec && spec.languages;
        if (!langs || langs.showSwitcher === false) {
            return null;
        }
        if (this._requiresEditRecord(spec)) {
            return null;
        }
        const seen = new Set();
        const list = (Array.isArray(langs.available) ? langs.available : [])
            .map((code) => normalizeLanguage(code))
            .filter((code) => {
                if (!code || seen.has(code)) {
                    return false;
                }
                seen.add(code);
                return true;
            });
        return list.length > 1 ? { languages: list, value: wanted } : null;
    }

    handleLanguageChange(event) {
        const code = normalizeLanguage(event.detail && event.detail.language);
        if (!code || !this._editSpec || code === this._lang) {
            return;
        }
        this._chosenLang = code;
        if (!this.authoring) {
            try {
                window.sessionStorage.setItem(this._langStorageKey(), code);
            } catch {
                // storage blocked: the choice lasts until the page reloads
            }
        }
        // From the author's ORIGINAL spec, keeping answers and the page.
        this._apply(this._editSpec, { preserveNav: true, keepSession: true });
    }

    get showCornerMenu() {
        return Boolean(
            this.model &&
            this.model.languageMenu &&
            !this.completed &&
            !this.model.splitCorner
        );
    }

    get showSplitMenu() {
        return Boolean(
            this.model &&
            this.model.languageMenu &&
            !this.completed &&
            this.model.splitCorner
        );
    }

    get cornerClass() {
        return this.model && this.model.bleed
            ? 'viewer-corner viewer-corner--bleed'
            : 'viewer-corner';
    }

    get menuLanguages() {
        return this.model.languageMenu.languages;
    }

    get menuValue() {
        return this.model.languageMenu.value;
    }

    async _apply(incoming, { preserveNav, keepSession } = {}) {
        this._cancelViewMove();
        const seq = (this._applySeq = (this._applySeq || 0) + 1);
        if (!keepSession) {
            this._cancelFileReads();
            this._submitGeneration += 1;
            this._submitting = false;
        }
        // The language for this visit (link, user, browser, form default; see
        // pickLanguage). Built-in words must be in place before any child
        // renders; with no language block and no param nothing is awaited.
        // In the Studio (authoring) the preview shows the form's default
        // language unless the URL asks for one: the author's own Salesforce or
        // browser language must not flip the text they are editing.
        // The visitor's own pick from the language menu beats all of it.
        const chosen = this._chosenLanguage();
        const wanted = pickLanguage(
            this.authoring
                ? {
                      spec: incoming,
                      param:
                          chosen ||
                          this._previewLanguage ||
                          this._wantedLanguage(),
                      userLang: null,
                      browserLangs: []
                  }
                : { spec: incoming, param: chosen || this._wantedLanguage() }
        );
        this._lang = wanted;
        if (wanted !== this._languageLoaded) {
            this._languageLoaded = wanted;
            await loadLanguage(wanted);
        }
        if (seq !== this._applySeq) {
            return;
        }
        // Everything below (render, rules, messages, header/pane copy) reads
        // the swapped copy. `incoming` stays the author's default-language
        // spec: it is what a re-apply starts from, and nothing is ever saved
        // or emitted from the copy.
        const spec = localizeSpec(incoming, wanted);
        this._sayLanguage(incoming.languages ? wanted : null);
        if (
            !keepSession &&
            (this._requiresEditRecord(spec) || this._editState !== 'inactive')
        ) {
            this.model = null;
        }
        this._editSpec = incoming;
        const uploadIdentity = this._uploadIdentity();
        if (this._uploadSpecIdentity !== uploadIdentity) {
            this._fileUploadSession?.dispose();
            this._fileUploadSession = undefined;
            this._fileUploadKey = undefined;
            this._uploadSpecIdentity = uploadIdentity;
            this._uploadEpoch += 1;
        }

        this._editGeneration += 1;
        this._editReaders = [];
        if (this._requiresEditRecord(spec)) this._editState = 'loading';
        if (!spec || spec.specVersion !== 1) {
            this.error = t('Final_Run_UnsupportedSpec');
            this.model = null;
            return;
        }
        // Creating on a record page does not consume that page's record.
        // Explicit IDs are validated by LDS/Apex against the form target.
        const placementTarget = spec.form && spec.form.targetObject;
        if (
            this._isPageRecordExpression(
                spec.form?.type === 'survey'
                    ? this._surveyInput
                    : this._existingInput
            ) &&
            this.objectApiName &&
            placementTarget &&
            this.objectApiName !== placementTarget
        ) {
            this.error = t(
                'Final_Run_WrongPageCreate',
                placementTarget,
                this.objectApiName
            );
            this.model = null;
            return;
        }
        // The P2 gate, by construction: a PUBLISHED spec carries resolved
        // tokens and must never fetch the theme catalog (managed recipes stay
        // out of the delivered bundle). Only the draft/preview path — no
        // `resolved` block — lazy-loads the catalog to run the engine live.
        let theme = null;
        if (!(spec.resolved && spec.resolved.tokens) && spec.theme) {
            if (spec.theme.source === 'builtin') {
                const catalog = await import('c/finalThemeCatalog');
                if (seq !== this._applySeq) {
                    return; // a newer spec landed while the catalog loaded
                }
                theme = catalog.getBuiltinTheme(spec.theme.name);
            } else if (spec.theme.source === 'custom' && spec.theme.name) {
                // draft-path only; a deleted record degrades to overrides +
                // engine defaults (guests stay safe via `resolved` — schema §3)
                try {
                    const json = await getCustomTheme({
                        themeId: spec.theme.name
                    });
                    theme = JSON.parse(json);
                } catch {
                    theme = null;
                }
                if (seq !== this._applySeq) {
                    return;
                }
            }
        }
        // Theme photos are stored by their portable address; swap in this
        // org's real one before painting (namespace, site prefix). Published
        // snapshots are fixed too, with no republish.
        let drawn =
            spec.resolved && spec.resolved.tokens
                ? spec.resolved.tokens
                : resolveTokens(
                      theme,
                      spec.theme ? spec.theme.overrides : null,
                      spec.layout ? spec.layout.sectionDefault : null
                  );
        // No theme and no overrides: the engine returns nothing and the page
        // frame's own defaults paint the form. Their focus glow is faint, so
        // new and draft forms get the focus tokens for those neutral colours
        // (IMPL_PLAN_FOCUS_CONTRAST v5 §6b). A published snapshot is used as
        // frozen, even an empty one.
        if (!(spec.resolved && spec.resolved.tokens)) {
            if (Object.keys(drawn).length === 0) {
                drawn = neutralFocusTokens();
            }
        }
        // a snapshot from before DEFERRED 44 gets its chosen-fill pair (a
        // no-op on anything newer, and on one from before the text marker)
        this.tokens = withErrorText(withFillPair(localizeAssetUrls(drawn)));

        // Surveys are ALWAYS top-labeled (owner 2026-07-31): a theme carrying
        // labelPosition 'left' must not sneak sideways labels in. Patched on
        // the token bag so published resolved specs are clamped too. The
        // values mirror the engine's LABEL_FLOWS.top (mb by var reference so
        // density still decides the actual gap).
        if (spec.form && spec.form.type === 'survey') {
            this.tokens = {
                ...this.tokens,
                '--c-label-flow': 'column',
                '--c-label-basis': 'none',
                '--c-label-mb': 'var(--c-space-1)',
                '--c-label-gap': '0px',
                '--c-label-align': 'stretch'
            };
        }

        // Label looks are STYLE only; their size is a ratio of the layout's
        // question size (type scale spec rule 6). Snapshots published before
        // the engine emitted --c-label-scale derive it from the transform they
        // already carry: the two uppercase looks sit at 0.875, the rest at 1.
        if (this.tokens['--c-label-scale'] === undefined) {
            this.tokens = {
                ...this.tokens,
                '--c-label-scale':
                    this.tokens['--c-label-transform'] === 'uppercase'
                        ? '0.875'
                        : '1'
            };
        }

        // Fonts: tokens only TYPESET a family — its @font-face must be
        // registered globally (CUSTOM_FONTS.md). Loaded ONLY from explicit
        // references, never guessed from a family name in the tokens:
        // - published with a manifest → resolved.fonts (the theme recipe is
        //   never fetched here, so it must carry every font);
        // - published before the manifest → the form's own customFont, exactly
        //   as before fonts A1 (no bundled font can be in such a snapshot);
        // - draft → the engine's live manifest. Idempotent.
        let fontRefs;
        if (spec.resolved && spec.resolved.tokens) {
            const legacy =
                spec.theme &&
                spec.theme.overrides &&
                spec.theme.overrides.customFont;
            fontRefs = Array.isArray(spec.resolved.fonts)
                ? spec.resolved.fonts
                : [legacy && { ...legacy, source: 'uploaded' }];
        } else {
            fontRefs = fontManifest(
                theme,
                spec.theme ? spec.theme.overrides : null
            );
        }
        ensureFontRefs(fontRefs.filter(Boolean));

        const layout = getLayout(spec.layout ? spec.layout.type : undefined);
        const module = await layout.load();
        if (seq !== this._applySeq) {
            return; // a newer spec landed while the primitive loaded
        }
        this.navCtor = module.default;
        // Capture after async theme/layout work: answers entered while it was
        // loading belong to this session too. Stale applies exit above.
        const preview = this.preservePreview ? this.getPreviewState() : null;
        // A language switch keeps this visit going: the same answers, repeat
        // keys, start time and idempotency key, on the same page.
        const kept =
            keepSession && !preview
                ? {
                      answers: { ...this._answers },
                      repeatKeys: JSON.parse(
                          JSON.stringify(this._repeatKeys || {})
                      ),
                      startedAt: this._startedAt,
                      submissionKey: this._submissionKeyValue
                  }
                : null;
        // One question per screen (Design → Paging, surveys only): the split
        // rides paginating layouts — scroll has no paging machinery to ride.
        const onePerScreen = isOnePerScreen(spec);
        this._onePerScreen = onePerScreen;
        // Calculated answers (#78): one plan for the whole form; a helper is
        // worked out and sent but never drawn, never a screen of its own and
        // never in progress (§9.2).
        const plan = formulaPlan(spec);
        this._formulaPlan = plan.order.length ? plan : null;
        this._releaseCalc();
        this._indexAnswerTexts(spec);
        const plainByDefault = startsPlain(spec);
        const specPages = plainByDefault
            ? plainStart(spec.pages)
            : spec.pages || [];
        const drawnPages = this._formulaPlan
            ? withoutHelpers(specPages)
            : specPages;
        const effectivePages = onePerScreen
            ? splitOnePerScreen(drawnPages)
            : drawnPages;
        // A published group whose entry limits can't be met (Min 51, Min
        // above Max, a fractional Max) does not open: the visitor can do
        // nothing about it, so no Retry (§5). The Studio keeps showing the
        // draft; its inspector and Publish name the problem.
        if (!this.authoring && !this.preservePreview) {
            const bad = this._badRepeatGroup(spec);
            if (bad) {
                this.error = `The entry limits for ${
                    bad.title || 'a repeating group'
                } need to be corrected by the form owner.`;
                this.model = null;
                return;
            }
        }
        // Same layout + page count (a live-preview retint/retitle) keeps the
        // visitor's place; anything structural restarts at page 1.
        const keepNav =
            preserveNav &&
            this.model &&
            this.model.pages.length === effectivePages.length &&
            this._appliedLayoutType === (spec.layout && spec.layout.type);
        if (!keepNav) {
            this.pageIndex = 0;
        }
        this._appliedLayoutType = spec.layout ? spec.layout.type : undefined;

        const header = spec.header || {};
        const hasLockup = Boolean(
            header.title ||
            header.description ||
            header.brandName ||
            (header.logo && header.logo.url) ||
            (header.highlight && header.highlight.text) ||
            // a banner alone still earns the band (owner 2026-07-18: surface
            // config must never silently paint nothing)
            (header.bgImage && header.bgImage.url)
        );
        const zonesDefault = (spec.layout && spec.layout.zonesDefault) || {};
        let options = (spec.layout && spec.layout.options) || {};
        if (onePerScreen && options.showStepCount === undefined) {
            // long flows are the NORM in split mode; without the counter a
            // 20-question stepper is unlabeled dots (reviewer 2026-07-31).
            // An explicit authored false still wins.
            options = { ...options, showStepCount: true };
        }
        // One at a time: the screen IS the section, so the section's own box
        // goes away by default (a box inside the page or card was the "double
        // box" look), on the open page AND inside the card panel. Only a
        // DELIBERATE global Section style (the engine emits these tokens only
        // when the author picked one) keeps its boxes.
        if (layout.ownsAdvance) {
            options = {
                ...options,
                openSections: !SECTION_STYLE_TOKENS.some(
                    (key) => this.tokens[key] !== undefined
                )
            };
        }
        // splitHero's brand pane replaces formHeader (registry: ownsHeader);
        // its Pane Flow = One at a Time also owns the advance, like oneAtATime.
        const ownsAdvance = Boolean(
            layout.ownsAdvance ||
            (layout.ownsHeader && options.paneFlow === 'oneAtATime')
        );

        // ownsHeader layouts: the pane IS the header (catalog §2). A spec with
        // no explicit pane config — every form the creation flow makes — must
        // render its header lockup IN the pane, never on the form side (owner
        // 2026-07-06: "header on the right" bug). Explicit pane config wins
        // untouched, and only then does the form side keep the minimal lockup.
        let paneLockup = null;
        // NOTE: no header.style gate here — the pane always shows its lockup.
        // 'none' can't be chosen on splitHero (control hidden 2026-07-18) and
        // a stale value set on another layout must not blank the pane.
        if (layout.ownsHeader) {
            // Surface mapping (sweep slice 3): the Banner image is header
            // surface, and on ownsHeader layouts the pane IS the header —
            // independent of the lockup mapping below.
            if (header.bgImage && header.bgImage.url) {
                options = { ...options, paneImage: header.bgImage };
            }
            const paneConfigured = Boolean(
                options.paneTitle ||
                options.paneSubtitle ||
                options.paneBrandName ||
                (options.paneLogo && options.paneLogo.url) ||
                (options.paneHighlight && options.paneHighlight.text)
            );
            if (!paneConfigured && hasLockup) {
                options = {
                    ...options,
                    paneTitle: header.title,
                    paneSubtitle: header.description,
                    paneBrandName: header.brandName,
                    paneLogo: header.logo,
                    paneHighlight: header.highlight
                };
            } else if (paneConfigured && (header.title || header.description)) {
                paneLockup = {
                    title: header.title,
                    description: header.description
                };
            }
        }
        // Any spec change resets the post-submit state — the Design preview
        // returns to the form the moment a control is touched.
        if (!keepSession) {
            this.completed = Boolean(
                this._previewOutcome && this.completionPreview
            );
            this._emailCopyFor = null;
        }
        // ...and drops the idempotency key. The viewer is REUSED IN PLACE
        // when it switches form, version or record, and a key carried across
        // that switch makes the server answer this submit with the PREVIOUS
        // submission — reporting success while storing nothing. Guest mode
        // makes this the only workable place: there the viewer is handed a
        // spec and never learns a formId or versionId at all.
        this._submissionKeyValue = kept ? kept.submissionKey : undefined;
        this._answers = preview
            ? reconcileAnswers(preview.answers, preview.spec, spec)
            : kept
              ? kept.answers
              : {};
        // The key counter lives as long as the answers do: a fresh form
        // session starts at en_0, the Studio preview keeps its counter.
        this._repeatKeys = preview?.repeatKeys
            ? JSON.parse(JSON.stringify(preview.repeatKeys))
            : kept
              ? kept.repeatKeys
              : {};
        if (!keepSession) {
            this._serverEntryErrors = {};
            this._serverItems = [];
            this._submitEntryKeys = {};
        }
        // R6 — preservation mode must still CREATE a session when there is not
        // one yet. Studio sets preserve-session, so on the first mount this took
        // the reconcile branch with a null session, reconcile returned null
        // immediately, and the preview never got an Autofill session at all.
        // (The old call also passed `preview?.spec` — the OLD spec — as the
        // reconcile target; the engine takes exactly two arguments, so the new
        // spec in the third was silently dropped.)
        if (this.preservePreview && this._autofillSession) {
            this._autofillSession = reconcileAutofillSession(
                this._autofillSession,
                spec
            );
            this._dropCancelledAutofillRequests();
        } else {
            // A language switch (keepSession) is the same visit: the
            // person's edits, who owns each answer and which answers are
            // still untouched starting values all carry over, or a late
            // plan or Autofill would treat an old default as a typed answer
            // (independent review, finding 1).
            const previous = kept ? this._autofillSession : null;
            this._autofillSession = createAutofillSession({
                specVersionId: this.effectiveVersionId || null,
                rules: extractAutofillRules(spec),
                initialAnswers: this.answers,
                destinations: extractDestinations(spec),
                restoredSession: previous
            });
            if (previous) {
                this._autofillSession.staticDefaults = {
                    ...(previous.staticDefaults || {})
                };
            }
        }
        // Starting values (DEFERRED 56): the author's defaults, then what the
        // link carries — a link value beats a default. Both fill only answers
        // that don't exist yet, and both stay marked as starting values until
        // Autofill, a stored record or the person replaces them.
        const defaults = seedStaticDefaults(spec, this.answers);
        const link = this._linkFill(spec);
        // Like every other link value, a lookup only fills a question that
        // has no answer yet: a lookup the person CLEARED holds null, so a
        // language switch must not check (and re-fill) it again.
        this._seededLinkLookups = Object.fromEntries(
            Object.entries(link.lookups).filter(
                ([elId]) => this.answers[elId] === undefined
            )
        );
        const starting = {};
        const sources = {};
        for (const [elId, v] of Object.entries(defaults)) {
            starting[elId] = v;
            sources[elId] = 'default';
        }
        for (const [elId, v] of Object.entries(link.values)) {
            if (this.answers[elId] === undefined) {
                starting[elId] = v;
                sources[elId] = 'link';
            }
        }
        if (this._autofillSession) {
            // A same-session reapply (the Studio preview) keeps the markers
            // of answers that still hold their starting value.
            const session = this._autofillSession;
            const keptValues = {};
            const keptSources = {};
            for (const [elId, v] of Object.entries(
                session.staticDefaults || {}
            )) {
                if (sameAnswer(this.answers[elId], v)) {
                    keptValues[elId] = v;
                    keptSources[elId] =
                        (session.startingSource || {})[elId] || 'default';
                }
            }
            session.staticDefaults = { ...keptValues, ...starting };
            session.startingSource = { ...keptSources, ...sources };
        }
        let defaultsApplied = false;
        const seededAnswers = { ...this.answers };
        for (const [elId, value] of Object.entries(starting)) {
            if (seededAnswers[elId] === undefined) {
                seededAnswers[elId] = value;
                defaultsApplied = true;
            }
        }
        if (defaultsApplied) {
            this._answers = seededAnswers;
        }
        this._revealed = [];
        this._focusTarget = null;
        // A locked Submit (this page's response was already received: the only
        // reason the host locks it) keeps its explanation across a re-apply,
        // e.g. a language switch, now in the new language. Otherwise the
        // respondent would face a greyed Submit with no message.
        if (this._submitLocked) {
            this._submitError = t('Final_Run_AlreadySent');
        } else if (!keepSession) {
            this._submitError = undefined;
        }
        this._autofillError = undefined;
        if (!keepSession) {
            this.submittedRecordId = null;
        }
        this._startedAt =
            preview?.startedAt ||
            (kept && kept.startedAt) ||
            new Date().toISOString();
        if (this.preservePreview) {
            this._previewSpec = spec;
            this._previewRevision += 1;
        }
        // Rule support (schema §7): one walk indexes element types for the
        // engine's date coercion and flags whether ANY rule exists — the
        // no-rules fast path skips per-keystroke filtering entirely.
        this._ruleTypeIndex = new Map();
        this._hasRules = false;
        this._hasValidation = false;
        for (const page of effectivePages) {
            if (page.visibility) {
                this._hasRules = true;
            }
            for (const section of page.sections || []) {
                if (section.visibility) {
                    this._hasRules = true;
                }
                // A group's minimum is a check in its own right: a form
                // whose only rule is "Min 2" must still block (§5).
                if (section.repeat && repeatLimits(section.repeat).min > 0) {
                    this._hasValidation = true;
                }
                for (const el of section.elements || []) {
                    if (el.visibility) {
                        this._hasRules = true;
                    }
                    if ((el.validation || []).length || isUnboundEmail(el)) {
                        this._hasValidation = true;
                    }
                    // render = publish-compiled; config = the draft-side hint
                    // the renderer itself reads (canvas writes config.inputType)
                    const input =
                        (el.render && el.render.inputType) ||
                        (el.config && el.config.inputType);
                    // a checkbox is named as one, so rules can read an
                    // untouched box as false (review 2026-12-01, 6-3)
                    this._ruleTypeIndex.set(
                        el.id,
                        input === 'date' ||
                            input === 'datetime' ||
                            input === 'number' ||
                            input === 'checkbox'
                            ? input
                            : el.type
                    );
                }
            }
        }
        // Rules read a calculated answer as its result type (§9.2) — helpers
        // too, which the drawn pages above leave out.
        if (this._formulaPlan) {
            for (const f of this._formulaPlan.formulas.values()) {
                this._ruleTypeIndex.set(f.id, ruleTypeOf(f.resultType));
            }
        }
        // D55: the Current user fields any rule reads, so the viewer asks for
        // exactly those — and nothing at all when there are none.
        const userPaths = collectUserPaths(effectivePages);
        if (userPaths.join('|') !== this._userPaths.join('|')) {
            this._userPaths = userPaths;
            this._userValues = null;
            this._userTypes = null;
            this._userFailed = false;
        }
        // Focus (IMPL_PLAN_FOCUS_CONTRAST v5 Part B). On the One at a time
        // open page the controls sit on the page, not a card, so the page's
        // focus treatment replaces the card's. A section with its own
        // background gets its own treatment, computed here from the token
        // bag (the section renderer paints it). Both are no-ops on an old
        // snapshot, which carries none of the focus tokens.
        // Readable text (IMPL_PLAN_TEXT_CONTRAST v7, PR B) swaps the page's
        // own colours in the same place, and is a no-op without its marker.
        if (layout.ownsAdvance && layout.bleed && options.fullBleed !== false) {
            this._cardTokens = this.tokens;
            this.tokens = openPageTextTokens(openPageTokens(this.tokens));
        } else {
            this._cardTokens = null;
        }
        const withFocus = (page) => {
            if (!Array.isArray(page.sections)) {
                return page.sections;
            }
            let changed = false;
            const sections = page.sections.map((sec) => {
                const bg = sec && sec.surface && sec.surface.bg;
                const focusStyle = sectionFocusStyle(this.tokens, bg);
                const textStyle = sectionTextStyle(this.tokens, bg);
                if (!focusStyle && !textStyle) {
                    return sec;
                }
                changed = true;
                return { ...sec, focusStyle, textStyle };
            });
            return changed ? sections : page.sections;
        };
        const bleedOn = Boolean(layout.bleed) && options.fullBleed !== false;
        const headerFlush = Boolean(layout.ownsAdvance) && bleedOn;
        // Section style: Plain, finished (owner 2026-12-24). Nothing is painted
        // around a section, so nothing is inset for it either: the header, the
        // page navigation and the questions share one left edge, and a thin
        // line parts the sections. Split Hero and One at a time have their own
        // rules, "One question per page" is a centred stage, and sections side
        // by side need their padding to stay apart.
        const flatSections =
            !layout.ownsHeader &&
            !ownsAdvance &&
            !onePerScreen &&
            (!zonesDefault.arrangement ||
                zonesDefault.arrangement === 'single') &&
            isPlainSectionStyle(this.tokens, plainByDefault);
        const ownStyles = plainByDefault && ownStylesShow(this.tokens);
        if (flatSections) {
            options = { ...options, flat: true };
        }
        // Header text fade (IMPL_PLAN_HEADER_FADE): decided from the resolved
        // tokens, never measured. The Split pane is the header there, so it
        // follows the same switch, mapped every time (with or without its own
        // words), and picks its own plate scope.
        const paneOptions = layout.ownsHeader
            ? {
                  ...options,
                  paneTextFade: header.textFade !== false,
                  paneFadeEligible: paneFadeEligible({
                      tokens: this.tokens,
                      paneBanner: Boolean(
                          options.paneImage && options.paneImage.url
                      ),
                      bleed: bleedOn
                  })
              }
            : options;
        this.model = {
            // RAW (may be undefined): pageFrame falls back to medium for the
            // carded panel, while bleed layouts keep their locked column
            // width unless the user chose explicitly (--frame-max).
            maxWidth: spec.layout && spec.layout.maxWidth,
            // After Submit config (owner FormBuilder port; SCHEMA §3
            // settings.completion) — rendered by c/finalAfterSubmit on submit.
            afterSubmit: (spec.settings && spec.settings.completion) || {},
            // Form-level "Display as" default per field type (SCHEMA §3
            // settings.fieldDefaults). An element's own choice still wins.
            fieldDefaults: (spec.settings && spec.settings.fieldDefaults) || {},
            header:
                !layout.ownsHeader && header.style !== 'none' && hasLockup
                    ? header
                    : null,
            // Each page carries the layout's zonesDefault. (The per-page
            // sparse override was deleted 2026-07-18 — sweep DELETE ruling:
            // schema'd but no writer ever existed.)
            pages: effectivePages.map((page, i) => ({
                ...page,
                sections: flatSections
                    ? (withFocus(page) || []).map((section) =>
                          flatSection(section, ownStyles)
                      )
                    : withFocus(page),
                // Reveal identity: authored id / split key, else full-list
                // position. Reveal bookkeeping must never use the FILTERED
                // index — visibility rules renumber that list live and
                // index-keyed reveals drifted onto neighboring pages.
                revealKey: page.id || page.key || `pg_${i}`,
                zones: flatSections
                    ? { ...zonesDefault, flat: true }
                    : { ...zonesDefault }
            })),
            submit: spec.submit || {},
            // Action-row arrangement (LAYOUT_REFINEMENTS §3): form override wins,
            // else the layout's registry default, else split. Honored by the
            // shared submitBar AND oneAtATime's own action row.
            buttonArrangement:
                (spec.submit && spec.submit.buttonArrangement) ||
                layout.buttonArrangement ||
                'split',
            layoutOptions: paneOptions,
            languageMenu: this._languageMenuFor(spec, wanted),
            // splitHero hosts the chip on its FORM side, not over the picture
            splitCorner: Boolean(
                spec.layout && spec.layout.type === 'splitHero'
            ),
            paginates: Boolean(layout.paginates),
            ownsAdvance,
            // Text-size set (type scale spec section 6): layouts that show one
            // section at a time get the larger set; "One question per page"
            // surveys additionally step the form title down. The page frame
            // publishes both as attributes; the numbers live in its CSS.
            sizeSet: ownsAdvance ? 'section' : 'standard',
            single: onePerScreen,
            // Immersive full-bleed: only bleed-capable layouts (splitHero,
            // oneAtATime), ON by default, reverted with fullBleed === false —
            // the toggle restores the carded render exactly.
            bleed: bleedOn,
            // One at a time on the open page: a progress strip follows the
            // header, so the header runs flush with it (finalFormHeader).
            headerFlush,
            // Plain sections: the header's words start on the questions' edge.
            // A header with a fill or photo of its own keeps its padding.
            headerAligned:
                flatSections &&
                !headerHasSurface({ tokens: this.tokens, header }),
            // ...and when that header is a filled band, the strip's progress
            // line becomes the band's bottom edge (DEFERRED #16)
            // ("banner" when the band is the form's own photo, whose words
            // use the banner text colour; "" when there is no band)
            headerBand:
                headerFlush &&
                !layout.ownsHeader &&
                header.style !== 'none' &&
                hasLockup &&
                headerHasSurface({ tokens: this.tokens, header })
                    ? header.bgImage && header.bgImage.url
                        ? 'banner'
                        : 'fill'
                    : '',
            headerFade: headerFade({
                tokens: this.tokens,
                header,
                flush: headerFlush
            }),
            // Only set when the spec configures the pane EXPLICITLY (above) —
            // then the form side keeps a minimal title lockup for context.
            paneLockup
        };
        this.error = undefined;
        this._prepareEditMode(spec, !keepSession);
        this._executeLookupRulesFromAnswers();
        // Link lookups go last: every other link value is already placed, so
        // a dependent lookup filter sees the answers the same link filled.
        this._startLinkLookups(this._seededLinkLookups, seq);

        if (preview) {
            this.pageIndex = restorePage(
                this.visiblePages,
                preview.anchor,
                preview.pageIndex
            );
        }
        if (this.preservePreview) {
            this.dispatchEvent(new CustomEvent('previewready'));
        }

        // The record this survey is about, from the record page (or the
        // App Builder setting / c__surveyContextRecordId). One round trip
        // freezes record-rule verdicts and fills Autofill rules that read it
        // (IMPL_PLAN_SURVEY_MAPPING_STEPS). Authenticated renders only:
        // authoring previews simulate, guests come by personal link.
        // _recordCtx also goes to submit, where the server keeps it only if
        // the person can see the record, for mapping steps to update.
        this._recordCtx = null;
        this._ruleFacts = null;
        this._editedRecordText = null;
        const rid = this._resolveRecordInput(this._surveyInput);
        this._surveyContextKey = this._surveyKey();
        this._surveyLoading = false;
        if (
            spec.form?.type === 'survey' &&
            this._surveyInput &&
            !rid &&
            !this.authoring &&
            !this.preservePreview &&
            !this.delegateSubmit
        ) {
            this.error = t('Final_Run_SurveyNeedsRecord');
            this.model = null;
            return;
        }
        if (
            rid &&
            !this.authoring &&
            !this.preservePreview &&
            !this.delegateSubmit &&
            spec.form &&
            spec.form.type === 'survey' &&
            spec.form.targetObject
        ) {
            this._recordCtx = rid;
        }
        if (
            this._recordCtx &&
            (specHasLinkAutofill(spec) ||
                specHasRecordRules(spec) ||
                this._textShowsRecord)
        ) {
            this._surveyLoading = true;
            getRecordContext({
                versionId: this.effectiveVersionId || null,
                formId: this.effectiveFormId || null,
                recordId: rid
            })
                .then((res) => {
                    if (seq !== this._applySeq || !this.isConnected) {
                        return;
                    }
                    // Clearing this is what re-enables Submit. Only the catch
                    // used to do it, so a survey whose record context loaded
                    // SUCCESSFULLY stayed blocked forever — the failure path
                    // recovered and the happy path did not. Caught in a
                    // browser 2026-09-09; 843 green tests did not see it.
                    this._surveyLoading = false;
                    // A personal link's context wins (the server does the
                    // same at submit); otherwise the page's record feeds the
                    // same path a link does: verdicts + Autofill rules.
                    if (this._injectedCtx && !this._injectedFromPage) {
                        return;
                    }
                    this._injectedFromPage = true;
                    this._injectedCtx = {
                        ruleFacts: (res && res.ruleFacts) || null,
                        autofill: (res && res.autofill) || [],
                        recordText: res && res.recordText
                    };
                    this._applyInjectedContext();
                })
                .catch(() => {
                    if (seq !== this._applySeq || !this.isConnected) return;
                    this._surveyLoading = false;
                    // best-effort: an unreadable record must never block the
                    // survey itself from rendering — record rules read "no
                    // match" exactly like a plain no-context link
                });
        }
        // D56: a Form's linked record is the record it edits. Its conditions
        // are judged on the server — verdicts only; the values already load
        // through the edit path. Until they arrive, or if the read fails,
        // they're unknown, so nothing shows that shouldn't (decision 18).
        // _requiresEditRecord already refuses authoring and previews.
        if (
            this._editRecordId &&
            this._requiresEditRecord(spec) &&
            (specHasRecordRules(spec) || this._textShowsRecord)
        ) {
            getRecordContext({
                versionId: this.effectiveVersionId || null,
                formId: this.effectiveFormId || null,
                recordId: this._editRecordId
            })
                .then((res) => {
                    if (seq === this._applySeq && this.isConnected) {
                        this._ruleFacts = (res && res.ruleFacts) || {};
                        this._editedRecordText = res && res.recordText;
                    }
                })
                .catch(() => {
                    // stays unavailable: the conditions count as not met
                });
        }
        // SO-4 guest path: re-seed any injected record context. The guest host
        // owns the Apex fetch (the viewer never calls survey-object Apex on a
        // delegated submit); it feeds verdicts + opted prefill in via the
        // `recordContext` property. Runs after the reset above so a spec
        // re-apply can't wipe it.
        this._applyInjectedContext();
        this._loadLinkContext(seq);
        this._loadUserValues(seq, spec);
    }

    /**
     * Autofill from the signed-in person (IMPL_PLAN_F2_AUTOFILL 7.2).
     *
     * Decided by who is signed in, not by which host shows the form: a guest
     * never asks. Published forms read the version on screen (getUserValues);
     * the Studio preview reads its draft (getUserPreviewValues). With neither
     * a version nor a preview it skips, never guesses. Each rule goes through
     * the engine's request identity, so a late reply is dropped, Submit waits
     * while it's pending, and a timeout says so like any other source.
     */
    _loadUserValues(seq, spec) {
        const session = this._autofillSession;
        if (IS_GUEST || !session) {
            return;
        }
        const rules = (session.rules || []).filter(
            (r) => r && r.source && r.source.type === 'user'
        );
        if (!rules.length) {
            this._userRulesKey = null;
            return;
        }
        const preview = Boolean(this.preservePreview || this.authoring);
        const formId = this.effectiveFormId;
        const versionId = this.effectiveVersionId;
        if (!preview && !(formId && versionId)) {
            return;
        }
        // Once per session and rules contract: a new session (a record
        // switch, edit mode) or a plan upgrade asks again; nothing else does.
        const key = JSON.stringify({
            sessionId: session.sessionId,
            fingerprint: session.rulesFingerprint,
            versionId,
            preview
        });
        if (key === this._userRulesKey) {
            return;
        }
        this._userRulesKey = key;

        // On a record page the signed-in person's values are an OPENING
        // fill: they never replace what the record stores (rule 9).
        const opening = this._isRecordPage();
        const identities = rules
            .map(
                (r) =>
                    onSourceChanged(session, r.id, USER_ID, { opening })
                        .requestIdentity
            )
            .filter(Boolean);
        if (!identities.length) {
            return;
        }
        for (const identity of identities) {
            this._startUserRequest(identity);
        }
        const call = preview
            ? getUserPreviewValues({ specJson: JSON.stringify(spec || {}) })
            : getUserValues({ formId, versionId });
        call.then((byRule) => {
            const stale = seq !== this._applySeq || !this.isConnected;
            for (const identity of identities) {
                // a replaced request still gives back its timer and pending entry
                this._finishUserRequest(identity);
                if (
                    stale ||
                    !isRequestCurrent(this._autofillSession, identity)
                ) {
                    continue;
                }
                const apply = () => {
                    // rechecked: a record switch or a newer request since the
                    // reply was held makes it stale
                    if (
                        seq !== this._applySeq ||
                        !this.isConnected ||
                        !isRequestCurrent(this._autofillSession, identity)
                    ) {
                        return;
                    }
                    // replies are keyed by question; the engine reads by source
                    const values = this._toSourceKeyed(
                        identity.ruleId,
                        (byRule && byRule[identity.ruleId]) || {}
                    );
                    const res = onResult(
                        this._autofillSession,
                        identity,
                        values,
                        this.answers
                    );
                    if (
                        res.applied &&
                        res.patch &&
                        Object.keys(res.patch).length
                    ) {
                        this._applyAutofillPatch(res.patch);
                    }
                };
                // Arrived before the record: hold it until hydration, so the
                // stored values are in place when it decides (review 1).
                if (this._isRecordPage() && this._editState === 'loading') {
                    this._heldOpening.push(apply);
                } else {
                    apply();
                }
            }
        }).catch(() => {
            for (const identity of identities) {
                this._finishUserRequest(identity);
                if (isRequestCurrent(this._autofillSession, identity)) {
                    this._userRulesKey = null; // a later apply may retry
                    this._finishUserRequest(identity);
                    this._handleAutofillTimeout(identity);
                }
            }
        });
    }

    /** Pending like a lookup read: Submit waits, a timeout says so. */
    _startUserRequest(identity) {
        const reqKey = `${identity.ruleId}_${identity.generation}`;
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        const timerId = setTimeout(() => {
            this._finishUserRequest(identity);
            // never report on a request something newer replaced
            if (isRequestCurrent(this._autofillSession, identity)) {
                this._userRulesKey = null;
                this._handleAutofillTimeout(identity);
            }
        }, 10000);
        for (const old of this.userAutofillPending) {
            if (old.ruleId === identity.ruleId) {
                this._clearAutofillTimeout(old.ruleId, old.generation);
            }
        }
        this._autofillTimers.set(reqKey, timerId);
        this.userAutofillPending = [
            ...this.userAutofillPending.filter(
                (r) => r.ruleId !== identity.ruleId
            ),
            { ruleId: identity.ruleId, generation: identity.generation }
        ];
    }

    _finishUserRequest(identity) {
        this._clearAutofillTimeout(identity.ruleId, identity.generation);
        this.userAutofillPending = this.userAutofillPending.filter(
            (r) =>
                !(
                    r.ruleId === identity.ruleId &&
                    r.generation === identity.generation
                )
        );
    }

    /**
     * Personalized link inside Salesforce (owner 2026-09-15: links work for
     * everyone, not just guests). No guest host sits here, so the viewer reads
     * `?c__rt=` itself and feeds the result through the SAME injected-context
     * path the guest host uses. The server resolves the token; a dead link
     * fills nothing and never blocks the form.
     */
    _loadLinkContext(seq) {
        const token = this._urlLinkToken;
        const formId = this.effectiveFormId;
        if (
            !token ||
            !formId ||
            this.delegateSubmit ||
            this.authoring ||
            this.preservePreview ||
            this._inlineSpec
        ) {
            return;
        }
        const key = `${formId}|${token}`;
        if (key === this._linkCtxKey) {
            return; // already loaded; the call above re-applied it
        }
        this._linkCtxKey = key;
        this._linkLoading = true;
        // Never lock the form longer than any other Autofill source: a late
        // answer still fills, but the person isn't kept waiting past 10s.
        clearTimeout(this._linkTimer);
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        this._linkTimer = setTimeout(() => {
            if (key === this._linkCtxKey && this._linkLoading) {
                this._linkLoading = false;
            }
        }, 10000);
        getLinkContext({ formId, token })
            .then((ctx) => {
                if (seq !== this._applySeq || !this.isConnected) {
                    return;
                }
                if (ctx && ctx.status === 'applied') {
                    this._injectedFromPage = false;
                    this._injectedCtx = ctx;
                    this._applyInjectedContext();
                }
            })
            .catch(() => {
                // a stale or forged link renders the plain form
            })
            .finally(() => {
                if (key === this._linkCtxKey) {
                    clearTimeout(this._linkTimer);
                    this._linkLoading = false;
                }
            });
    }

    /**
     * SO-4: record context injected by the guest host ({ruleFacts, prefill}).
     * Guests can't call FinalSurveyObjectController; the host resolves the URL
     * token server-side and hands the verdicts + author-opted prefill here.
     */
    @api
    get recordContext() {
        return this._injectedCtx;
    }
    set recordContext(value) {
        this._injectedFromPage = false;
        this._injectedCtx = value;
        this._applyInjectedContext();
    }

    /**
     * R4 — the authenticated Autofill plan from FinalAutofillController.
     *
     * A logged-in respondent reads source records through LDS with their OWN
     * access, so they need the source object and field API names. The guest
     * projection deliberately strips those (an anonymous client must never see
     * them), which left a logged-in customer on the public host with rules that
     * carried destination ids only — `_handleSourceLookupChange` could never
     * match a source element, so lookup Autofill silently did nothing.
     *
     * Shape: { versionId, lookups: [{elementId, objectApiName}], rules: [...] }.
     * The server validated every name against the authorized published version,
     * so this upgrades the session rather than being merely trusted decoration.
     */
    @api
    get autofillPlan() {
        return this._autofillPlan;
    }
    set autofillPlan(value) {
        this._autofillPlan = value;
        this._applyAutofillPlan();
    }

    _autofillPlan;
    /** elementId → source object, for rendering the picker and reading via LDS. */
    _lookupObjects = {};

    _applyAutofillPlan() {
        const plan = this._autofillPlan;
        if (!plan || !this._autofillSession) {
            return;
        }
        // A plan for a different published version must never be applied — the
        // element ids it names may not mean the same thing here.
        if (
            plan.versionId &&
            this._autofillSession.specVersionId &&
            plan.versionId !== this._autofillSession.specVersionId
        ) {
            return;
        }

        const objects = {};
        for (const l of plan.lookups || []) {
            if (l && l.elementId && l.objectApiName) {
                objects[l.elementId] = l.objectApiName;
            }
        }
        this._lookupObjects = objects;

        // Upgrade each projected rule with the source identity and real field
        // names the plan supplies. Destinations still come from the rule the
        // runtime already had.
        const byId = new Map(
            (plan.rules || [])
                .filter((r) => r && r.ruleId)
                .map((r) => [r.ruleId, r])
        );
        const upgraded = (this._autofillSession.rules || []).map((rule) => {
            const p = byId.get(rule.id);
            if (!p) {
                return rule;
            }
            return {
                ...rule,
                policy: p.policy || rule.policy,
                source: {
                    ...(rule.source || {}),
                    type: 'lookup',
                    elementId: p.sourceElementId,
                    objectApiName: p.objectApiName,
                    // What lets a rule on a polymorphic lookup refuse a record
                    // of another object (see _handleSourceLookupChange).
                    keyPrefix: p.keyPrefix || rule.source?.keyPrefix
                },
                mappings: Array.isArray(p.mappings) ? p.mappings : rule.mappings
            };
        });
        this._autofillSession.rules = upgraded;
        // The fingerprint guards request identity, so it must move with the
        // rules or a later result would be judged against a stale contract.
        this._autofillSession.rulesFingerprint =
            computeRulesFingerprint(upgraded);

        // A restored or pre-selected lookup answer must fire without waiting for
        // a DOM change event (§6 initialization order).
        this._executeLookupRulesFromAnswers();
        // the moved fingerprint made any signed-in request stale: ask again
        this._loadUserValues(this._applySeq, this._editSpec);
    }

    /**
     * Edit mode setup (IMPL_PLAN_RECORD_PAGE_EDIT Slice 2).
     *
     * An explicit edit target requires a successful read before saving;
     * an unresolved expression is an explicit blocked state. The exclusions are deliberate:
     * noise: the STUDIO PREVIEW and authoring canvas must never load — or
     * later save over — a real customer record, and `delegateSubmit` is the
     * guest host, which the server refuses for update specs anyway.
     */
    _requiresEditRecord(spec) {
        return (
            Boolean(this._existingInput) &&
            spec?.form &&
            spec.form.type !== 'survey' &&
            !this.authoring &&
            !this.preservePreview &&
            !this.delegateSubmit
        );
    }

    _prepareEditMode(spec, force = false) {
        const form = spec.form || {};
        const rid = this._resolveRecordInput(this._existingInput);
        if (!this._requiresEditRecord(spec)) {
            const wasEditing = this._editContextKey;
            this._editGeneration += 1;
            this._editConfigurationError = null;
            this._editState = 'inactive';
            this._editRecordId = null;
            this._relatedLists = null;
            this._listsGeneration += 1;
            this._editContextKey = null;
            this._editReaders = [];
            if (wasEditing && !force) {
                this.model = null;
                this._answers = {};
                this._apply(spec);
            }
            return;
        }
        const key = JSON.stringify([
            this.effectiveFormId,
            this.effectiveVersionId,
            rid,
            this._existingInput,
            form.targetObject,
            this.objectApiName
        ]);
        if (!force && key === this._editContextKey) return;
        const switching = this._editContextKey && key !== this._editContextKey;
        this._editContextKey = key;
        this._editGeneration += 1;
        this._submitGeneration += 1;
        this._submitting = false;
        this._editReaders = [];
        this._editConfigurationError = null;
        this._editState = rid ? 'loading' : 'missingRecord';
        this._editRecordId = rid;
        this._editObject = form.targetObject;
        for (const timer of this._autofillTimers.values()) clearTimeout(timer);
        this._autofillTimers.clear();
        this.activeAutofillRequests = [];
        this.userAutofillPending = [];
        this._userRulesKey = null;
        this._autofillSession = createAutofillSession({
            specVersionId: this.effectiveVersionId || null,
            rules: extractAutofillRules(spec),
            destinations: extractDestinations(spec)
        });
        const defaults = seedStaticDefaults(spec);
        this._autofillSession.staticDefaults = defaults;
        this._autofillSession.startingSource = Object.fromEntries(
            Object.keys(defaults).map((k) => [k, 'default'])
        );
        this._answers = { ...defaults };
        // A record page never takes link values (rule 9), and Autofill
        // replies held for the previous record must not reach this one.
        this._heldOpening = [];
        this._cancelLinkLookups();
        if (switching) {
            this._injectedCtx = null;
            this._resetRecordSession();
        }
        this._ruleFacts = null;
        this._recordCtx = null;
        this._revealed = [];
        this._focusTarget = null;
        this.pageIndex = 0;
        this.completed = false;
        this._emailCopyFor = null;
        this.submittedRecordId = null;
        this._submitError = undefined;
        this._autofillError = undefined;
        this._startedAt = new Date().toISOString();
        // Revision baseline belongs to the record session, not each retry.
        this._editStartedRevisions = {};

        // Same walk the server does: only elements the SPEC binds. Repeat
        // sections are skipped here: on a record page they are related
        // lists, loaded on their own (_loadRelatedLists).
        const pairs = [];
        const fields = new Set();
        for (const page of spec.pages || []) {
            for (const section of page.sections || []) {
                if (section.repeat) {
                    continue;
                }
                for (const el of section.elements || []) {
                    const field = el && el.binding && el.binding.field;
                    if (!field || !el.id) {
                        continue;
                    }
                    pairs.push({ elementId: el.id, field });
                    fields.add(field);
                }
            }
        }
        this._editFields = Array.from(fields);
        this._editFieldByElement = pairs;
        const hasRepeats = (spec.pages || []).some((page) =>
            (page.sections || []).some((section) => section.repeat)
        );
        const pageObject =
            this.objectApiName || this._pageRef?.attributes?.objectApiName;
        // Each repeating group becomes a related list of this record's
        // existing children, read-only in slice 1 (owner D2's refusal is
        // lifted: nothing is saved for them, so nothing can be duplicated).
        this._relatedLists = null;
        if (
            this._isPageRecordExpression(this._existingInput) &&
            pageObject &&
            form.targetObject &&
            pageObject !== form.targetObject
        ) {
            this._editConfigurationError = t(
                'Final_Run_WrongPageEdit',
                form.targetObject,
                pageObject
            );
        }
        if (this._editConfigurationError) this._editState = 'error';
        else if (rid && form.targetObject) this._beginEditRead();
        else if (rid) this._editState = 'error';
        // guests never see existing records (owner 2026-11-13), and the
        // server refuses them anyway: don't even ask
        if (hasRepeats && rid && !this._editConfigurationError && !IS_GUEST) {
            this._loadRelatedLists();
        }
    }

    /**
     * The same viewer moved to ANOTHER record (review 6-1): everything kept
     * about the previous record's lists, lookups and server refusals goes.
     * Without this, rows marked "Will be deleted" on record A were sent as
     * deletes when saving record B, which failed against a row not on screen
     * until a reload. A re-render on the same record keeps them.
     */
    _resetRecordSession() {
        this._cancelFileReads();
        this._listDeletes = {};
        this._listBaseline = {};
        this._sentKeys = {};
        this._repeatKeys = {};
        this._lookupStale = {};
        this._lookupLabels = {};
        this._lookupSelections = {};
        this._serverFieldErrors = {};
        this._serverEntryErrors = {};
        this._serverItems = [];
        this._submitEntryKeys = {};
    }

    /** Loads the lists of the record being edited: all of them at first,
     *  then (Try again) only the ones that failed, so a list that loaded
     *  never flashes back to "Loading". */
    async _loadRelatedLists() {
        const generation = ++this._listsGeneration;
        const rid = this._editRecordId;
        const before = this._relatedLists || {};
        const loading = {};
        for (const page of (this._editSpec && this._editSpec.pages) || []) {
            for (const section of page.sections || []) {
                if (section.repeat) {
                    loading[section.id] =
                        before[section.id] &&
                        before[section.id].state === 'ready'
                            ? before[section.id]
                            : { state: 'loading', rows: [] };
                }
            }
        }
        this._relatedLists = loading;
        let lists;
        try {
            lists = await loadRelatedLists({
                versionId: this.effectiveVersionId,
                parentRecordId: rid
            });
        } catch {
            lists = null;
        }
        if (generation !== this._listsGeneration || !this.isConnected) {
            return;
        }
        const next = {};
        Object.keys(loading).forEach((id) => {
            next[id] =
                loading[id].state === 'ready'
                    ? loading[id]
                    : { state: 'failed', rows: [] };
        });
        for (const l of lists || []) {
            if (next[l.sectionId] && next[l.sectionId].state === 'ready') {
                continue; // already on screen: keep it as it is
            }
            next[l.sectionId] = {
                state: l.error ? 'failed' : 'ready',
                error: l.error || '',
                rows: l.rows || [],
                total: l.total || 0,
                childObject: l.childObject,
                childLabel: l.childLabel,
                childLabelPlural: l.childLabelPlural,
                lockedQuestions: l.lockedQuestions || []
            };
        }
        this._relatedLists = next;
        this._seedEditableLists(next, generation);
    }

    /**
     * An editable list's loaded rows become its entries (slice 2): keyed by
     * record id, with their stored values as the answers, and a baseline to
     * tell what the person changed. New rows get the usual `en_N` keys.
     */
    _seedEditableLists(lists, generation) {
        const answers = { ...this._answers };
        const keys = { ...this._repeatKeys };
        let touched = false;
        for (const page of (this._editSpec && this._editSpec.pages) || []) {
            for (const section of page.sections || []) {
                const l = lists[section.id];
                if (
                    !section.repeat ||
                    section.repeat.readOnly ||
                    !l ||
                    l.state !== 'ready' ||
                    l.seeded === generation
                ) {
                    continue;
                }
                l.seeded = generation;
                l.generation = generation;
                const baseline = {};
                const values = l.rows.map((row) => {
                    baseline[row.id] = { ...(row.values || {}) };
                    return { ...(row.values || {}) };
                });
                this._listBaseline = {
                    ...this._listBaseline,
                    [section.id]: baseline
                };
                answers[`repeat:${section.id}`] = values;
                keys[section.id] = {
                    keys: l.rows.map((row) => row.id),
                    seq: 0
                };
                touched = true;
            }
        }
        if (touched) {
            this._repeatKeys = keys;
            this._answers = answers;
        }
    }

    /** Has the person changed this loaded row? (only changed rows are sent) */
    _changedFields(sectionId, key, values) {
        const base = (this._listBaseline[sectionId] || {})[key];
        if (!base) {
            return null; // a new row
        }
        const out = {};
        for (const id of Object.keys(values || {})) {
            const a = values[id];
            const b = base[id];
            const same =
                (isBlankAnswer(a) && isBlankAnswer(b)) ||
                JSON.stringify(a) === JSON.stringify(b);
            if (!same) {
                out[id] = a;
            }
        }
        return out;
    }

    /** A row's delete confirmed or undone (finalSectionRenderer
     *  `relatedrowdelete`). Only marks it: the one Save deletes. */
    handleRelatedRowDelete(event) {
        event.stopPropagation();
        if (this._submitting) return;
        const { sectionId, key, deleted } = event.detail || {};
        if (!sectionId || !key) {
            return;
        }
        const now = new Set(this._listDeletes[sectionId] || []);
        if (deleted) {
            now.add(key);
        } else {
            now.delete(key);
        }
        this._listDeletes = { ...this._listDeletes, [sectionId]: [...now] };
        // a message about the row (from a refused Save) no longer applies
        const errs = this._serverEntryErrors[sectionId];
        if (errs && errs[key]) {
            const rest = { ...errs };
            delete rest[key];
            this._serverEntryErrors = {
                ...this._serverEntryErrors,
                [sectionId]: rest
            };
        }
    }

    _isMarked(sectionId, key) {
        return (this._listDeletes[sectionId] || []).includes(key);
    }

    /**
     * One record changed in one list and deleted in another: refused,
     * never resolved silently, and both rows say so before Save (the server
     * checks again). id -> message.
     */
    _deleteConflicts() {
        const changedIn = {};
        const deletedIn = {};
        const nounOf = {};
        for (const page of (this._editSpec && this._editSpec.pages) || []) {
            for (const section of page.sections || []) {
                const base = this._listBaseline[section.id];
                if (!section.repeat || !base) {
                    continue;
                }
                const loaded = (this._relatedLists || {})[section.id] || {};
                const title =
                    section.title || loaded.childLabelPlural || 'a list';
                const store = this._groupStore(section);
                store.keys.forEach((key, i) => {
                    if (!base[key]) {
                        return;
                    }
                    nounOf[key] =
                        loaded.childLabel || t('Final_Run_RecordNoun');
                    if (this._isMarked(section.id, key)) {
                        deletedIn[key] = deletedIn[key] || title;
                        return;
                    }
                    const changed = this._changedFields(
                        section.id,
                        key,
                        store.values[i] || {}
                    );
                    if (changed && Object.keys(changed).length) {
                        changedIn[key] = changedIn[key] || title;
                    }
                });
            }
        }
        const out = {};
        Object.keys(deletedIn).forEach((id) => {
            if (changedIn[id]) {
                out[id] = t(
                    'Final_Run_DeleteConflict',
                    nounOf[id],
                    changedIn[id],
                    deletedIn[id]
                );
            }
        });
        return out;
    }

    /** A list's Retry (finalSectionRenderer `relatedlistretry`). */
    handleRelatedListRetry(event) {
        event.stopPropagation();
        if (this._submitting) return;
        if (this._relatedLists) {
            this._loadRelatedLists();
        }
    }

    /** On a record page the groups are related lists, not new entries. */
    get _onRecordPage() {
        return this._relatedLists !== null;
    }

    _beginEditRead() {
        this._editGeneration += 1;
        this._editState = 'loading';
        this._editReaders = [
            {
                key: this._editGeneration,
                generation: this._editGeneration,
                sessionId: this._autofillSession.sessionId,
                recordId: this._editRecordId,
                objectApiName: this._editObject,
                fields: this._editFields
            }
        ];
    }

    get isEditBlocked() {
        return this._editState !== 'inactive' && this._editState !== 'ready';
    }

    get isSubmitBlocked() {
        return (
            this.isEditBlocked ||
            this._surveyLoading ||
            this.isAutofillPending ||
            this._pendingFileReads.length > 0 ||
            this._submitting ||
            this._submitLocked
        );
    }

    /** Built-in words the template shows (Custom Labels). */
    get labels() {
        return {
            loadingRecord: t('Final_Run_LoadingRecord'),
            retry: t('Final_Run_Retry'),
            loadingForm: t('Final_Run_LoadingForm'),
            noQuestionsApply: t('Final_Run_NoQuestionsApply')
        };
    }

    get isEditLoading() {
        return this._editState === 'loading';
    }
    get canRetryEdit() {
        return this._editState === 'error' && !this._editConfigurationError;
    }
    get editError() {
        if (this._editConfigurationError) return this._editConfigurationError;
        if (this._editState === 'missingRecord')
            return t('Final_Run_EditNeedsRecord');
        if (this._editState === 'error') return t('Final_Run_RecordLoadFailed');
        return null;
    }

    _isCurrentEditResponse(detail) {
        return (
            this.isConnected &&
            this._editState === 'loading' &&
            detail?.recordId === this._editRecordId &&
            detail.generation === this._editGeneration &&
            detail.sessionId === this._autofillSession?.sessionId
        );
    }

    handleEditRecordError(event) {
        if (!this._isCurrentEditResponse(event.detail)) return;
        this._editState = 'error';
        // a record that never loaded must not receive held Autofill replies
        this._heldOpening = [];
    }

    async handleEditRetry() {
        if (!this.canRetryEdit) return;
        const generation = ++this._editGeneration;
        this._editState = 'loading';
        try {
            // Refresh LDS before remounting; remount alone can replay a cached failure.
            await notifyRecordUpdateAvailable([
                { recordId: this._editRecordId }
            ]);
            if (generation !== this._editGeneration || !this.isConnected)
                return;
            this._beginEditRead();
            // The failed load dropped any held reply for the signed-in
            // person, so ask again; the reply is held until this read lands
            // and then fills only what the record leaves empty (rule 9).
            this._userRulesKey = null;
            this._loadUserValues(this._applySeq, this._editSpec);
        } catch {
            if (generation === this._editGeneration && this.isConnected)
                this._editState = 'error';
        }
    }

    /**
     * Seeds the form from the record being edited. Runs ONCE — re-seeding
     * after the respondent has started typing would silently undo their work
     * every time LDS refreshed the record.
     *
     * A field present but null is written as null on purpose: on an edit form
     * the record is the truth, so an empty field on the record must show empty
     * rather than keep a static default. A field ABSENT from the payload was
     * unreadable to this user, and is left alone.
     */
    handleEditRecordLoad(event) {
        if (!this._isCurrentEditResponse(event.detail)) return;
        const values = (event.detail && event.detail.values) || {};
        const patch = {};
        for (const pair of this._editFieldByElement) {
            const revision =
                this._autofillSession.editRevision[pair.elementId] || 0;
            if (
                revision ===
                    (this._editStartedRevisions[pair.elementId] || 0) &&
                Object.prototype.hasOwnProperty.call(values, pair.field)
            ) {
                const v = values[pair.field];
                patch[pair.elementId] = v === undefined ? null : v;
            }
        }
        // A value the record supplies is stored data, never a starting value:
        // nothing may replace it as "an untouched default" (review 1).
        for (const elementId of Object.keys(patch)) {
            clearStartingMarker(this._autofillSession, elementId);
        }
        this._applyAutofillPatch(patch);
        this._editState = 'ready';
        // Replies that arrived while the record loaded (the signed-in person,
        // a personal link) apply now, under the same opening rule as a late
        // reply: they fill only what the record left empty (rule 9).
        const held = this._heldOpening;
        this._heldOpening = [];
        for (const apply of held) {
            apply();
        }
        this._applyInjectedContext();
        this._executeLookupRulesFromAnswers();
    }

    _applyInjectedContext() {
        const ctx = this._injectedCtx;
        if (!this.model || this.isEditBlocked) {
            return;
        }
        // R6 — a null context must actually REMOVE what Autofill applied.
        // "Clear test data" sets recordContext to null, and this returned early,
        // leaving the test values sitting in the preview.
        if (!ctx) {
            // Only verdicts that CAME from an injected context: a Form's own
            // linked-record verdicts (D56) may already be here, and this runs
            // again when the edited record finishes loading.
            if (this._factsInjected) {
                this._ruleFacts = null;
                this._factsInjected = false;
            }
            this._clearInjectedAutofill();
            return;
        }
        this._ruleFacts = ctx.ruleFacts || null;
        this._factsInjected = true;
        const values = ctx.prefill || {};
        const merged = { ...this.answers };
        let any = false;
        for (const k of Object.keys(values)) {
            // Record prefill outranks a starting value (rule 8, DEFERRED 56);
            // an empty record field leaves it alone
            if (
                merged[k] === undefined ||
                (this._isStartingValue(k) && !isEmptyAnswer(values[k]))
            ) {
                merged[k] = values[k];
                clearStartingMarker(this._autofillSession, k);
                any = true;
            }
        }
        if (any) {
            this._answers = merged;
        }

        // Autofill rules from guest context or injected link context. On a
        // record page this runs only once the record has loaded (the
        // isEditBlocked return above holds it), and it is an OPENING
        // request: it fills only what the record left empty (rule 9).
        if (Array.isArray(ctx.autofill) && this._autofillSession) {
            for (const item of ctx.autofill) {
                if (!item || !item.ruleId || !item.values) {
                    continue;
                }
                const { requestIdentity } = onSourceChanged(
                    this._autofillSession,
                    item.ruleId,
                    'injected_link',
                    { opening: this._isRecordPage() }
                );
                if (requestIdentity) {
                    const res = onResult(
                        this._autofillSession,
                        requestIdentity,
                        this._toSourceKeyed(item.ruleId, item.values),
                        this.answers
                    );
                    if (
                        res.applied &&
                        res.patch &&
                        Object.keys(res.patch).length > 0
                    ) {
                        this._applyAutofillPatch(res.patch);
                    }
                }
            }
        }
    }

    /**
     * R6 — injected contexts speak DESTINATION ids; the engine speaks SOURCE
     * field names.
     *
     * Both injection paths (the guest server's `autofill[].values` and the
     * Studio panel's test values) are keyed by element id, but `onResult` looks
     * each mapping up by `mapping.from`. For `{ from:'Email', to:'el_email' }`
     * a payload of `{ el_email: '…' }` therefore matched nothing and produced an
     * empty patch. LDS results arrive already source-keyed on a different path
     * (handleAutofillRecordSuccess) and must NOT be run through this.
     *
     * Only keys actually present are copied, which keeps "omitted" (unreadable)
     * distinct from an explicit null.
     *
     * A GUEST rule has no `from` at all. The guest projection strips source
     * field names on purpose, so `extractAutofillRules` rebuilds its mappings
     * from `destinationElementIds` as `{ to }` only. Keying on a bare `m.from`
     * therefore wrote every value to the single key `undefined`, and `onResult`
     * — which resolves its lookup key as `mapping.from || destId` — went looking
     * for `el_fn` and found nothing, so a personalized link filled NOTHING for
     * an anonymous respondent. Falling back to `m.to` here is the same identity
     * `onResult` already assumes; org-verified on the guest site 2026-09-07.
     */
    _toSourceKeyed(ruleId, values) {
        const rule = (this._autofillSession?.rules || []).find(
            (r) => r.id === ruleId
        );
        if (!rule || !values) {
            return {};
        }
        const out = {};
        for (const m of rule.mappings || []) {
            if (
                m &&
                m.to &&
                Object.prototype.hasOwnProperty.call(values, m.to)
            ) {
                out[m.from || m.to] = values[m.to];
            }
        }
        return out;
    }

    /** Clears values still owned by an injected (link or test) source. Manual
     *  edits are preserved — onSourceChanged only releases what Autofill owns. */
    _clearInjectedAutofill() {
        const session = this._autofillSession;
        if (!session) {
            return;
        }
        const patch = {};
        for (const rule of session.rules || []) {
            const req = session.requests?.[rule.id];
            if (!req || req.sourceKey !== 'injected_link') {
                continue;
            }
            const { clearedPatch } = onSourceChanged(session, rule.id, null);
            Object.assign(patch, clearedPatch);
        }
        if (Object.keys(patch).length > 0) {
            this._applyAutofillPatch(patch);
        }
    }

    /**
     * Rules read the form as the person sees it (owner ruling, review 6-2):
     * a question a rule hides keeps its answer in memory (#269: a mis-tap
     * flipped back keeps the typing), but to every OTHER rule it has no
     * answer, so its follow-ups hide too, down the chain. Hiding settles in
     * a few passes; a loop of rules that never settles hides every question
     * it flips.
     */
    _ruleCtx() {
        const base = this._baseRuleCtx();
        if (!this._hasRules || !this.model) {
            return base;
        }
        const hidden = this._ruleHiddenIds(base);
        return hidden.size ? this._maskedRuleCtx(base, hidden) : base;
    }

    _maskedRuleCtx(base, hidden) {
        return {
            ...base,
            getValue: (id) => (hidden.has(id) ? undefined : base.getValue(id)),
            isHidden: (id) => hidden.has(id)
        };
    }

    /** Ids of the flat questions a rule hides (its page, section or own rule).
     *  Repeat groups hide entry by entry and never key the flat answers. */
    _ruleHiddenIds(base) {
        const pages = this.model.pages || [];
        const walk = (ctx) => {
            const out = new Set();
            for (const page of pages) {
                const pageShown = evaluateVisibility(page.visibility, ctx);
                for (const s of page.sections || []) {
                    if (s.repeat) {
                        continue;
                    }
                    const shown =
                        pageShown && evaluateVisibility(s.visibility, ctx);
                    for (const el of s.elements || []) {
                        if (!shown || !evaluateVisibility(el.visibility, ctx)) {
                            out.add(el.id);
                        }
                    }
                }
            }
            return out;
        };
        const same = (a, b) =>
            a.size === b.size && [...a].every((id) => b.has(id));
        let prev = new Set();
        let hidden = walk(base);
        const limit =
            2 +
            pages.reduce(
                (n, p) =>
                    n +
                    (p.sections || []).reduce(
                        (m, s) => m + (s.elements || []).length,
                        0
                    ),
                0
            );
        for (let i = 0; i < limit; i++) {
            const next = walk(this._maskedRuleCtx(base, hidden));
            if (same(next, hidden)) {
                return hidden;
            }
            prev = hidden;
            hidden = next;
        }
        // never settled: rules that loop on each other hide what they flip
        return new Set([...prev, ...hidden]);
    }

    /** @param formulaValues what calculated answers read as (the fixpoint in
     *  _computeCalc); otherwise the current results. */
    _baseRuleCtx(formulaValues) {
        return {
            getValue: (id) => {
                if (typeof id === 'string' && id.startsWith('user:')) {
                    return this._userValue(id.slice(5));
                }
                if (this._formulaPlan && this._formulaPlan.formulas.has(id)) {
                    return (formulaValues || this._calc().ruleValues)[id];
                }
                return this.answers[id];
            },
            getType: (id) => {
                if (typeof id === 'string' && id.startsWith('user:')) {
                    const types = this._userTypes || {};
                    return types[id.slice(5)] || 'field';
                }
                return this._ruleTypeIndex.get(id);
            },
            // SO-3: server-frozen record-rule verdicts (null = no context)
            getRecordFacts: () => this._ruleFacts,
            // Decision 18: a condition on details that aren't here — no linked
            // record, still loading, a failed read — is unknown, not false,
            // so NOT can't turn "no record" into "show".
            isAvailable: (kind) => this._contextAvailable(kind)
        };
    }

    // ---- calculated answers (#78) ----

    /**
     * The worked-out answers for what's on screen: { results, ruleValues }.
     * A pure function of the answers, the rules' context and the form, kept
     * until one of them changes (the visibility getters ask many times per
     * render).
     */
    _calc() {
        const plan = this._formulaPlan;
        if (!plan) return NO_CALC;
        const input = this._calcHold || this._answers;
        const key = [
            input,
            this.model,
            this._ruleFacts,
            this._userValues,
            this._userTypes,
            this._userFailed,
            this._servedTimeZone
        ];
        const memo = this._calcMemo;
        if (memo.key && memo.key.every((v, i) => v === key[i])) {
            return memo.value;
        }
        const value = this._computeCalc(input);
        memo.key = key;
        memo.value = value;
        return value;
    }

    /**
     * Rules may read calculated answers, and a question a rule hides reads
     * as blank (C5), so the two settle together. Publish refuses a loop
     * through a calculated answer (§11), so this settles within one round
     * per answer.
     */
    _computeCalc(input) {
        const plan = this._formulaPlan;
        const timeZone = this._servedTimeZone || TIME_ZONE;
        let values = {};
        let results = {};
        for (let round = 0; round <= plan.order.length + 1; round++) {
            const hidden =
                this._hasRules && this.model
                    ? this._ruleHiddenIds(this._baseRuleCtx(values))
                    : new Set();
            results = calculate(plan, { answers: input, hidden, timeZone });
            const next = ruleValues(results);
            if (sameValues(next, values)) {
                return { results, ruleValues: next, hidden };
            }
            values = next;
        }
        return { results, ruleValues: values, hidden: new Set() };
    }

    /** Typing: the shown results wait until the typing pauses (§9.1). */
    _holdCalc(before) {
        if (!this._formulaPlan) return;
        if (!this._calcHold) this._calcHold = before;
        clearTimeout(this._calcTimer);
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        this._calcTimer = setTimeout(() => this._releaseCalc(), RECALC_MS);
    }

    /** Next, Submit and a page change finish any waiting recalculation
     *  first (review S10): a page is never checked against an old value. */
    _releaseCalc() {
        clearTimeout(this._calcTimer);
        this._calcTimer = undefined;
        if (this._calcHold) this._calcHold = null;
    }

    /** A shown calculated answer as the renderer draws it (§9.2). */
    _calcDisplay(el) {
        const result = this._calc().results[el.id];
        const config = el.config || {};
        if (!result || result.status === 'blank') {
            return { text: '', blank: true, checked: false };
        }
        if (result.status === 'error') {
            return { text: '#Error!', error: true, checked: false };
        }
        // a Checkbox result reads Yes or No (spec §5), in the form's language
        if (config.resultType === 'checkbox') {
            return {
                text: t(result.value ? 'Final_Run_Yes' : 'Final_Run_No'),
                checked: result.value === true
            };
        }
        return {
            text: formatResult(result, {
                resultType: config.resultType,
                decimals: config.decimals,
                currencyCode: (el.render && el.render.currencyCode) || CURRENCY,
                locale: this._readerLocale
            }),
            checked: result.value === true
        };
    }

    // ---- answers inside text (#80) ----

    /** Questions by id, in the language on screen; none in a repeating
     *  section, whose answers text can't show. */
    _questionById = new Map();
    /** Record lookups whose name a text shows. */
    _namedLookups = [];
    /** { record id: name }; '' while it is being read, or can't be. */
    _recordNames = {};
    /** A text shows a field of the record in the link. */
    _textShowsRecord = false;
    /** Those fields, from the record this Form is editing. */
    _editedRecordText = null;

    _indexAnswerTexts(spec) {
        const defaults = spec.settings?.fieldDefaults || {};
        const byId = new Map();
        const read = new Set();
        for (const page of spec.pages || []) {
            for (const section of page.sections || []) {
                for (const el of section.elements || []) {
                    if (ANSWER_TEXTS.has(el.type)) {
                        readsOf(el.config?.html).forEach((id) => read.add(id));
                    } else if (!section.repeat) {
                        byId.set(el.id, {
                            ...el,
                            renderDefault: defaults[el.config?.inputType]
                        });
                    }
                }
            }
        }
        const completion = spec.settings?.completion;
        for (const setup of [completion, ...outcomesOf(completion)]) {
            [setup?.title, setup?.message]
                .flatMap(readsOf)
                .forEach((id) => read.add(id));
        }
        this._questionById = byId;
        this._textShowsRecord = [...read].some((id) => id.startsWith(RECORD));
        this._namedLookups = [...read].filter((id) => {
            const el = byId.get(id);
            return Boolean(el) && isLookupInput(el);
        });
    }

    /** Dates and amounts follow the form's language. The person's own
     *  Salesforce locale wins when it is the same language (en-GB, en-IN). */
    get _readerLocale() {
        const tag = (this._lang || '').replace('_', '-');
        if (!tag) return LOCALE;
        const sameLanguage = tag.split('-')[0] === LOCALE.split('-')[0];
        return sameLanguage && !tag.includes('-') ? LOCALE : tag;
    }

    /** One answer in words, or '' for none. A question a rule hides has no
     *  answer, and neither has a formula that can't be worked out. The server
     *  sends only the record's fields this person may see. */
    _answerInWords(id, ctx) {
        if (id.startsWith(RECORD)) {
            const fields =
                this._editedRecordText || this._injectedCtx?.recordText;
            return recordWords(fields?.[id.slice(RECORD.length)], {
                locale: this._readerLocale,
                currency: CURRENCY,
                timeZone: this._servedTimeZone || TIME_ZONE,
                yes: t('Final_Run_Yes'),
                no: t('Final_Run_No')
            });
        }
        const el = this._questionById.get(id);
        if (!el || (ctx.isHidden && ctx.isHidden(id))) return '';
        if (isFormula(el)) {
            const shown = this._calcDisplay(el);
            return shown.error ? '' : shown.text;
        }
        return answerWords(el, ctx.getValue(id), {
            locale: this._readerLocale,
            currency: CURRENCY,
            timeZone: this._servedTimeZone || TIME_ZONE,
            recordName: (recordId) => this._recordNames[recordId]
        });
    }

    /** Display text or Callout with its answers in; anything else as it is. */
    _withAnswers(el, ctx) {
        if (!ANSWER_TEXTS.has(el.type) || !readsOf(el.config?.html).length) {
            return el;
        }
        return {
            ...el,
            hasAnswers: true,
            config: {
                ...el.config,
                html: fillHtml(el.config.html, (id) =>
                    this._answerInWords(id, ctx)
                )
            }
        };
    }

    _nameRecord(recordId, name) {
        if (recordId && name && this._recordNames[recordId] !== name) {
            this._recordNames = { ...this._recordNames, [recordId]: name };
        }
    }

    /**
     * Our own lookup says the name with the pick. Salesforce's lookup field,
     * Autofill and a saved record give only the id, so a signed-in person's
     * names are read here. A guest's stay unknown (the backup words show).
     */
    _loadRecordNames() {
        if (IS_GUEST || !this._namedLookups.length) return;
        const wanted = this._namedLookups
            .map((id) => this.answers[id])
            .filter(
                (v) =>
                    typeof v === 'string' &&
                    v !== '' &&
                    this._recordNames[v] === undefined
            );
        if (!wanted.length) return;
        const asked = Object.fromEntries(wanted.map((id) => [id, '']));
        this._recordNames = { ...this._recordNames, ...asked };
        recordNames({ recordIds: wanted })
            .then((names) => {
                this._recordNames = { ...this._recordNames, ...(names || {}) };
            })
            .catch(() => {
                // no name: the text shows its backup words
            });
    }

    /** The Studio's inspector and formula editor show the preview's values. */
    _sendPreviewValues() {
        if (!this.preservePreview && !this.authoring) return;
        const calculated = this._calc().results;
        const help =
            this._helping && this.helpTarget ? this._helpState() : null;
        const signature = help ? JSON.stringify(help) : '';
        const sent = this._sentPreviewValues;
        if (
            sent &&
            sent.answers === this._answers &&
            sent.calculated === calculated &&
            sent.help === signature
        ) {
            return;
        }
        this._sentPreviewValues = {
            answers: this._answers,
            calculated,
            help: signature
        };
        this.dispatchEvent(
            new CustomEvent('previewvalues', {
                detail: {
                    answers: { ...this._answers },
                    calculated,
                    ...(help ? { help } : {})
                }
            })
        );
    }

    _contextAvailable(kind) {
        if (kind === 'record') {
            return this._ruleFacts !== null;
        }
        if (kind === 'user') {
            // Values AND their types, or a date would compare as a number;
            // never for a guest, who has no user details (decision 18).
            return (
                !IS_GUEST &&
                !this._userFailed &&
                this._userValues !== null &&
                this._userTypes !== null
            );
        }
        return true;
    }

    /** A field this person couldn't read is blank: the user is there. */
    _userValue(path) {
        const v = this._userValues ? this._userValues[path] : undefined;
        return v === undefined ? null : v;
    }

    // ---- Current user (D55) ----

    /** Current user fields the rules read: 'Title', 'Profile.Name', … */
    _userPaths = [];
    /** { path: value } once read; null until then. */
    _userValues = null;
    /** { path: 'date' | 'datetime' | 'field' } once described; null until then. */
    _userTypes = null;
    _userFailed = false;

    /** Idle (undefined) unless a signed-in person's form has user rules. */
    get userWireId() {
        return !IS_GUEST && this._userPaths.length ? USER_ID : undefined;
    }

    get userFieldNames() {
        return this._userPaths.map((p) => `User.${p}`);
    }

    get userObjectApi() {
        return this.userWireId ? USER_OBJECT : undefined;
    }

    // optionalFields: a field this person can't read comes back missing — a
    // blank — instead of failing the whole read.
    @wire(getRecord, {
        recordId: '$userWireId',
        optionalFields: '$userFieldNames'
    })
    wiredUser({ data, error }) {
        if (data) {
            const values = {};
            for (const path of this._userPaths) {
                values[path] = readUserField(data, path);
            }
            this._userValues = values;
        } else if (error) {
            this._userFailed = true;
        }
    }

    @wire(getObjectInfo, { objectApiName: '$userObjectApi' })
    wiredUserInfo({ data, error }) {
        if (data) {
            const types = {};
            for (const path of this._userPaths) {
                const field = path.includes('.') ? null : data.fields[path];
                const kind = field ? String(field.dataType).toLowerCase() : '';
                types[path] =
                    kind === 'date' || kind === 'datetime' ? kind : 'field';
            }
            this._userTypes = types;
        } else if (error) {
            this._userFailed = true;
        }
    }

    /** The nav renders VISIBLE pages only — rules filter all three levels
     *  live against the answers, REVEALED pages carry their elements'
     *  validation failures inline (`el.errors`), and EVERY element is
     *  hydrated with its live answer. Hydration must never be skipped: the
     *  old no-rules fast path returned raw model pages, so native inputs
     *  remounted BLANK after Back on plain forms (ext audit 2026-08-02,
     *  org-repro'd) — only filtering and error work are gated now. */
    get visiblePages() {
        if (!this.model) {
            return [];
        }
        const needErrors =
            this._hasValidation && (this._revealed || []).length > 0;
        const fieldDefaults = this.model.fieldDefaults || {};
        const ctx = this._ruleCtx();
        let pages = this.model.pages;
        if (this._hasRules) {
            pages = pages.filter((page) =>
                evaluateVisibility(page.visibility, ctx)
            );
            if (this._onePerScreen) {
                // One-per-screen: a rule-hidden question must not leave a
                // blank screen — virtual pages whose only element (or whole
                // section) is hidden drop out HERE, so the nav never pages
                // onto an empty screen. (Reveals key by page identity, not
                // position, so this renumbering can't misplace errors.)
                // Repeaters never split; section visibility is their check.
                pages = pages.filter((page) =>
                    (page.sections || []).some(
                        (s) =>
                            evaluateVisibility(s.visibility, ctx) &&
                            (s.repeat ||
                                (s.elements || []).some((el) =>
                                    evaluateVisibility(el.visibility, ctx)
                                ))
                    )
                );
            }
        }
        // A layout that already names each page (rail, tabs, steps, accordion
        // panels, scroll dividers) does not need the lone section's title as a
        // second heading (c/finalPageName). The answer says WHEN the name is on
        // screen: 'always', or only while 'wide' (the rail and the wizard strip
        // drop their labels on a phone). Virtual one-question pages are left
        // alone: their section title is the context line.
        const namesPages =
            !this._onePerScreen &&
            layoutNamesPages(
                this._appliedLayoutType,
                this.model.layoutOptions,
                pages.length
            );
        // The last blocked click's jump: its number rides on that ONE question
        // and on the sections it named, never recomputed (see _focusTarget).
        const focus = this._focusTarget;
        return pages.map((page) => {
            const reveal =
                needErrors && this._revealed.includes(page.revealKey);
            // decided from the sections the author built, never the ones a rule
            // shows right now (a section that appears after an answer would make
            // the first one's title pop in)
            const titleRepeats = namesPages && repeatsPageName(page);
            return {
                ...page,
                sections: (page.sections || [])
                    .filter(
                        (s) =>
                            !this._hasRules ||
                            evaluateVisibility(s.visibility, ctx)
                    )
                    // a read-only list has nothing to show on a form that
                    // creates a record (Part 2 P2.1); the Studio preview
                    // still draws it, with its note
                    .filter(
                        (s) =>
                            !(s.repeat && s.repeat.readOnly) ||
                            this._onRecordPage ||
                            this.preservePreview ||
                            this.authoring
                    )
                    .map((s) =>
                        this._decorateGroup(
                            {
                                ...s,
                                previewHidden: undefined,
                                previewSpot: undefined,
                                ...(titleRepeats
                                    ? { titleRepeatsPage: namesPages }
                                    : {}),
                                ...(focus && focus.sectionIds.includes(s.id)
                                    ? { unfoldRequest: focus.n }
                                    : {}),
                                ...(focus && focus.sectionId === s.id
                                    ? {
                                          screenFocusRequest: focus.n,
                                          contentSized: this.contentSized,
                                          inlineIfVisible: focus.inlineIfVisible
                                      }
                                    : {}),
                                ...(this.preservePreview
                                    ? { previewRevision: this._previewRevision }
                                    : {}),
                                // a group's questions are hidden ENTRY BY ENTRY
                                // (_decorateGroup), never with the form-wide answers
                                elements: (s.elements || [])
                                    .filter(
                                        (el) =>
                                            s.repeat ||
                                            !this._hasRules ||
                                            evaluateVisibility(
                                                el.visibility,
                                                ctx
                                            )
                                    )
                                    .map((el) => {
                                        // hydrate the element with its live answer —
                                        // stateful widgets (S2 scale family) repaint
                                        // their selection from el.value after any
                                        // model rebuild; native inputs ignore it
                                        const answered = this.answers[el.id];
                                        let base =
                                            answered !== undefined && !s.repeat
                                                ? { ...el, value: answered }
                                                : this._withAnswers(el, ctx);
                                        if (isFormula(el)) {
                                            base = {
                                                ...base,
                                                calculated:
                                                    this._calcDisplay(el)
                                            };
                                        }
                                        if (el.type === 'file') {
                                            base = {
                                                ...base,
                                                upload: {
                                                    staged: this.stagedUploads,
                                                    preview: this.uploadPreview,
                                                    context: this._uploadEpoch
                                                }
                                            };
                                        }
                                        // R4 — on the guest host the projection strips
                                        // bindings, so a lookup element arrives with no
                                        // target object and the picker cannot render.
                                        // The server-validated plan supplies it.
                                        const planObject =
                                            this._lookupObjects[el.id];
                                        if (
                                            planObject &&
                                            !base.config?.referenceTo
                                        ) {
                                            base = {
                                                ...base,
                                                config: {
                                                    ...(base.config || {}),
                                                    referenceTo: planObject
                                                }
                                            };
                                        }
                                        // Form-level "Display as" default for this
                                        // field type. The element's own choice still
                                        // wins; this only fills the gap.
                                        const typeDefault =
                                            fieldDefaults[
                                                (base.config &&
                                                    base.config.inputType) ||
                                                    ''
                                            ];
                                        if (
                                            typeDefault &&
                                            !base.config?.renderAs
                                        ) {
                                            base = {
                                                ...base,
                                                renderDefault: typeDefault
                                            };
                                        }
                                        // Our lookup needs a little runtime context.
                                        // Stamping it on the element beats threading
                                        // four more props through every layout layer.
                                        // A plain lookup (no filter set up) needs it
                                        // too: on the site the binding is stripped,
                                        // so it draws as our search box, and the
                                        // server searches it by form, version and
                                        // question id (FinalLookupController.configFor).
                                        if (
                                            base.lookupConfig ||
                                            isLookupInput(base)
                                        ) {
                                            base = {
                                                ...base,
                                                contentSized: this.contentSized,
                                                lookup: {
                                                    formId:
                                                        this.effectiveFormId ||
                                                        null,
                                                    versionId:
                                                        this
                                                            .effectiveVersionId ||
                                                        null,
                                                    // the Studio preview searches
                                                    // the draft, not a published copy
                                                    previewConfig:
                                                        this.preservePreview ||
                                                        this.authoring
                                                            ? previewLookupConfig(
                                                                  base
                                                              )
                                                            : null,
                                                    answers: this.answers,
                                                    filterKey: lookupFilterKey(
                                                        base,
                                                        this.answers
                                                    ),
                                                    savedFilterKey:
                                                        this.lookupSavedFilterKey(
                                                            el.id,
                                                            this.answers[el.id]
                                                        ),
                                                    displayLabel:
                                                        this._lookupLabels[
                                                            el.id
                                                        ] || '',
                                                    error:
                                                        this._lookupStale[
                                                            el.id
                                                        ] || '',
                                                    // a site guest searches only a
                                                    // lookup with "Allow guests"
                                                    // on (the server's rule,
                                                    // FinalLookupController
                                                    // .guestSearch)
                                                    guestBlocked:
                                                        guestCannotSearch(base)
                                                }
                                            };
                                        }
                                        // An address question needs to know which form
                                        // to ask the server's address search about.
                                        // The Studio preview has an inline spec and no
                                        // form id of its own, so it reads it off the
                                        // spec. A guest searches with the page's
                                        // ticket, so with no ticket there is no box.
                                        if (
                                            base.config &&
                                            base.config.inputType === 'address'
                                        ) {
                                            const addressFormId =
                                                this.effectiveFormId ||
                                                this._inlineSpec?.form?.id ||
                                                null;
                                            base = {
                                                ...base,
                                                contentSized: this.contentSized,
                                                address: {
                                                    formId: addressFormId,
                                                    versionId:
                                                        this
                                                            .effectiveVersionId ||
                                                        null,
                                                    searchable:
                                                        base.config
                                                            .addressSearch ===
                                                            true &&
                                                        !!addressFormId &&
                                                        (!IS_GUEST ||
                                                            !!this.guestTicket),
                                                    guest: IS_GUEST === true,
                                                    ticket: IS_GUEST
                                                        ? this.guestTicket ||
                                                          null
                                                        : null
                                                }
                                            };
                                        }
                                        if (this.preservePreview) {
                                            base = {
                                                ...base,
                                                value: s.repeat
                                                    ? undefined
                                                    : answered,
                                                previewRevision:
                                                    this.testing &&
                                                    this._previewEdits[el.id]
                                                        ? this
                                                              ._previewRevision +
                                                          '-' +
                                                          this._previewEdits[
                                                              el.id
                                                          ]
                                                        : this._previewRevision
                                            };
                                        }
                                        // A group's question is a template: its value,
                                        // errors and focus are stamped per entry by
                                        // _decorateGroup and the section renderer.
                                        if (s.repeat) {
                                            return base;
                                        }
                                        // Server rejections bypass the reveal gate:
                                        // the respondent has already submitted, so
                                        // there is nothing left to "reveal", and a
                                        // form with no client validation at all must
                                        // still be able to show what the save refused.
                                        if (
                                            focus &&
                                            !focus.groupId &&
                                            el.id === focus.elementId
                                        ) {
                                            base = {
                                                ...base,
                                                focusRequest: focus.n,
                                                contentSized: this.contentSized,
                                                inlineIfVisible:
                                                    focus.inlineIfVisible
                                            };
                                        }
                                        if (focus) {
                                            base = {
                                                ...base,
                                                blockedClick: focus.n
                                            };
                                        }
                                        const fromServer =
                                            this._serverFieldErrors[el.id] ||
                                            [];
                                        if (
                                            !reveal &&
                                            !(
                                                this.testing &&
                                                this._tested[el.id]
                                            )
                                        ) {
                                            return fromServer.length
                                                ? {
                                                      ...base,
                                                      errors: fromServer
                                                  }
                                                : base;
                                        }
                                        const errors = [
                                            ...validateElement(
                                                base,
                                                this.answers[el.id],
                                                ctx
                                            ),
                                            ...fromServer
                                        ];
                                        return errors.length
                                            ? { ...base, errors }
                                            : base;
                                    })
                            },
                            ctx,
                            reveal,
                            focus
                        )
                    )
            };
        });
    }

    // ---- repeating groups (IMPL_PLAN_RELATED_RECORDS §3–§5) ----

    /** The first group whose published entry limits can't be met, or null. */
    _badRepeatGroup(spec) {
        for (const page of (spec && spec.pages) || []) {
            for (const section of page.sections || []) {
                if (section.repeat && !repeatLimits(section.repeat).ok) {
                    return section;
                }
            }
        }
        return null;
    }

    /** A group's entries as the form holds them: the stored answer list,
     *  or `min` untouched entries before anything is stored, with keys kept
     *  consistent (a list restored without keys gets fresh ones). */
    _groupStore(sec) {
        const limits = repeatLimits(sec.repeat);
        const stored = this.answers[`repeat:${sec.id}`];
        const values = Array.isArray(stored)
            ? stored
            : Array.from({ length: limits.min }, () => ({}));
        let rk = this._repeatKeys[sec.id];
        if (!rk || rk.keys.length !== values.length) {
            let seq = rk ? rk.seq : 0;
            const keys = values.map((v, i) => {
                return rk && i < rk.keys.length ? rk.keys[i] : `en_${seq++}`;
            });
            rk = { keys, seq: Math.max(seq, keys.length) };
            // consistency only — the same answers always give the same keys
            this._repeatKeys[sec.id] = rk;
        }
        return { limits, keys: rk.keys, seq: rk.seq, values };
    }

    /** One entry's rule context: its own answers for this group's
     *  questions, everything else as the rest of the form sees it. */
    _entryCtx(ctx, ids, values) {
        return {
            ...ctx,
            getValue: (id) => {
                return ids.has(id) ? (values || {})[id] : ctx.getValue(id);
            }
        };
    }

    /**
     * Each entry with its hidden questions, whether it is started, and its
     * failures (`withChecks`: checked whether or not the page is revealed,
     * for pageValidity). Untouched entries are never checked (§4).
     */
    _groupEntries(sec, ctx, withChecks) {
        const store = this._groupStore(sec);
        const els = sec.elements || [];
        const ids = new Set(els.map((el) => el.id));
        const serverErrors = this._serverEntryErrors[sec.id] || {};
        const conflicts = this._onRecordPage ? this._deleteConflicts() : {};
        const entries = store.keys.map((key, i) => {
            const values = store.values[i] || {};
            const ectx = this._entryCtx(ctx, ids, values);
            const hidden = this._hasRules
                ? els
                      .filter((el) => !evaluateVisibility(el.visibility, ectx))
                      .map((el) => el.id)
                : [];
            const hiddenSet = new Set(hidden);
            const shown = els.filter((el) => !hiddenSet.has(el.id));
            // A loaded row (record page) counts as started only once the
            // person changed it: an old Case with a gap never blocks someone
            // who came to fix something else (P2.4).
            const changed = this._changedFields(sec.id, key, values);
            // a row marked for delete is checked by nobody: it's going
            const marked = this._isMarked(sec.id, key);
            let started;
            if (marked) {
                started = false;
            } else if (changed) {
                started = shown.some((el) =>
                    Object.prototype.hasOwnProperty.call(changed, el.id)
                );
            } else {
                started = shown.some(
                    (el) => isAnswerable(el) && !isBlankAnswer(values[el.id])
                );
            }
            const errors = {};
            for (const el of shown) {
                const list = [];
                if (
                    (withChecks && started) ||
                    (this.testing && this._tested[el.id + '::' + key])
                ) {
                    list.push(
                        ...validateElement(
                            { ...el, value: values[el.id] },
                            values[el.id],
                            ectx
                        )
                    );
                }
                const lookupError = this._lookupStale[`${el.id}::${key}`];
                if (!marked && lookupError) {
                    list.push(lookupError);
                }
                list.push(...((serverErrors[key] || {})[el.id] || []));
                if (list.length) {
                    errors[el.id] = list;
                }
            }
            const rowErrors = [...((serverErrors[key] || {})[ROW_ERROR] || [])];
            if (conflicts[key] && !rowErrors.includes(conflicts[key])) {
                rowErrors.push(conflicts[key]);
            }
            if (rowErrors.length) {
                errors[ROW_ERROR] = rowErrors;
            }
            return { key, values, hidden, errors, started, shown };
        });
        const answerStore = usesAnswerStore(this._editSpec?.form?.type);
        const startedCount = entries.filter(
            (entry) =>
                entry.started &&
                (answerStore ||
                    entry.shown.some(
                        (el) =>
                            this._countsForMinimum(sec, el) &&
                            !isBlankAnswer(entry.values[el.id])
                    ))
        ).length;
        return {
            ...store,
            entries,
            // on a record page Min judges deletes only (none before slice 3)
            minUnmet: !this._onRecordPage && startedCount < store.limits.min
        };
    }

    // Choose the correction with the same eligibility as the count. Older
    // projected guest specs can omit the flag. The server checks bindings.
    _countsForMinimum(sec, el) {
        return (
            isAnswerable(el) &&
            (usesAnswerStore(this._editSpec?.form?.type) ||
                el.binding?.field != null ||
                (this.delegateSubmit &&
                    !sec.repeat.childObject &&
                    el.countsTowardRepeatMinimum !== false))
        );
    }

    _entryLookups(elements, values, key) {
        const lookupElements = elements.filter((el) => el.lookup);
        if (!lookupElements.length) {
            return {};
        }
        const answers = { ...this.answers };
        for (const el of elements) {
            answers[el.id] = values[el.id];
        }
        return Object.fromEntries(
            lookupElements.map((el) => [
                el.id,
                {
                    answers,
                    filterKey: lookupFilterKey(el, answers),
                    savedFilterKey: this.lookupSavedFilterKey(
                        `${el.id}::${key}`,
                        values[el.id]
                    )
                }
            ])
        );
    }

    /** Stamps a group section with what its renderer draws: `entries`
     *  ({ key, values, hidden, errors, focus }), `nextEntrySeq`,
     *  `repeatLimits`, `minMessage` and an Add-button focus request. */
    _decorateGroup(section, ctx, reveal, focus) {
        if (!section.repeat) {
            return section;
        }
        let listExtra = null;
        if (this._onRecordPage) {
            const loaded = (this._relatedLists || {})[section.id];
            if (
                section.repeat.readOnly ||
                !loaded ||
                loaded.state !== 'ready'
            ) {
                return this._decorateList(section, ctx);
            }
            listExtra = this._editableListExtra(section, loaded);
        }
        const preview = this.preservePreview || this.authoring;
        if (preview && section.repeat.readOnly) {
            return {
                ...section,
                entries: [],
                repeatLimits: { min: 0, max: 0 },
                listNote: this._previewListNote()
            };
        }
        const g = this._groupEntries(
            section,
            ctx,
            reveal && this._hasValidation
        );
        const mine = focus && focus.groupId === section.id ? focus : null;
        const decorated = {
            ...section,
            repeatLimits: { min: g.limits.min, max: g.limits.max },
            ...(focus ? { blockedClick: focus.n } : {}),
            nextEntrySeq: g.seq,
            minMessage:
                reveal && g.minUnmet ? minimumMessage(g.limits.min) : '',
            ...(mine && mine.add ? { focusAdd: mine.n } : {}),
            entries: g.entries.map((e) => ({
                lookups: this._entryLookups(section.elements, e.values, e.key),
                key: e.key,
                values: e.values,
                hidden: e.hidden,
                errors: e.errors,
                ...(listExtra && listExtra.existing[e.key]
                    ? { existing: listExtra.existing[e.key] }
                    : {}),
                ...(mine && mine.key === e.key
                    ? { focus: { n: mine.n, elementId: mine.elementId } }
                    : {})
            }))
        };
        if (!listExtra) {
            return decorated;
        }
        // a record page's editable list: its rows, room to add, its lines
        const newRows = g.keys.filter((k) => !listExtra.existing[k]).length;
        return {
            ...decorated,
            repeatLimits: {
                min: 0,
                max: g.keys.length - newRows + listExtra.room
            },
            listRevision: listExtra.revision,
            listNote: g.keys.length ? '' : listExtra.emptyText,
            listMore: listExtra.moreText,
            listMoreHref: listExtra.viewAllHref,
            listNoun: listExtra.noun
        };
    }

    /**
     * What an editable list adds to Part 1's entries (slice 2): each loaded
     * row's name, link and access, and how many new rows still fit. Max
     * judges additions only: members + new rows stay within it, and a list
     * that shows only 50 of more takes no new rows here.
     */
    _editableListExtra(section, loaded) {
        const cfg = section.repeat || {};
        const childObject = loaded.childObject || cfg.childObject;
        const one =
            loaded.childLabel || childObject || t('Final_Run_RecordNoun');
        const many = loaded.childLabelPlural || t('Final_Run_PluralOf', one);
        const locked = new Set(loaded.lockedQuestions || []);
        const existing = {};
        for (const row of loaded.rows || []) {
            existing[row.id] = {
                name: row.name || one,
                href:
                    cfg.link !== false
                        ? `/lightning/r/${childObject}/${row.id}/view`
                        : null,
                openSr: ` ${row.name || ''} ${t('Final_Run_OpensNewTab')}`.replace(
                    /\s+/g,
                    ' '
                ),
                canEdit: row.canEdit !== false,
                locked: Array.from(locked),
                labels: row.cells || {},
                // slice 3: the builder allows it AND Salesforce does
                canDelete: cfg.allowDelete === true && row.canDelete === true,
                deleted: this._isMarked(section.id, row.id),
                noun: one
            };
        }
        const total = loaded.total || 0;
        const shown = (loaded.rows || []).length;
        const max = repeatLimits(cfg).max;
        const truncated = total > shown;
        // rows marked for delete make room (the server counts the same way)
        const marked = (this._listDeletes[section.id] || []).length;
        const room = truncated ? 0 : Math.max(0, max - total + marked);
        let moreText = '';
        if (truncated) {
            moreText = t('Final_Run_ListShowingAdd', shown, total, many);
        } else if (room === 0) {
            moreText = t(
                'Final_Run_ListHoldsUpTo',
                max,
                max === 1 ? one : many
            );
        }
        return {
            existing,
            noun: loaded.childLabel || '',
            revision: loaded.generation,
            room,
            emptyText: t('Final_Run_ListNoYet', many),
            moreText,
            viewAllHref:
                truncated && cfg.relationshipName
                    ? `/lightning/r/${this._editObject}/${this._editRecordId}/related/${cfg.relationshipName}/view`
                    : null
        };
    }

    /** The Studio preview's line for a read-only list. Plain on purpose: a
     *  group title is singular or plural ("Case", "Open cases"), so it isn't
     *  built into the sentence. */
    _previewListNote() {
        return 'Existing records appear here on a record page.';
    }

    /**
     * A group on a record page: the record's existing children, read-only
     * (slice 1). Each row's cells follow the group's questions; a question a
     * rule hides for that row leaves its cell empty (rules read the row's
     * stored values, like an entry's answers).
     */
    _decorateList(section, ctx) {
        const loaded = (this._relatedLists || {})[section.id] || {
            state: 'loading',
            rows: []
        };
        const cfg = section.repeat || {};
        const questions = (section.elements || []).filter(
            (el) => isAnswerable(el) && el.binding && el.binding.field
        );
        const ids = new Set((section.elements || []).map((el) => el.id));
        const childObject = loaded.childObject || cfg.childObject;
        const one =
            loaded.childLabel || childObject || t('Final_Run_RecordNoun');
        const many = loaded.childLabelPlural || t('Final_Run_PluralOf', one);
        const showLink = cfg.link !== false;
        const rows = (loaded.rows || []).map((row) => {
            const values = row.values || {};
            const ectx = this._entryCtx(ctx, ids, values);
            // hidden (a rule) and blank (no value) are different things:
            // cards leave a hidden question out, the table leaves its cell
            // empty; a blank shows as "—" / "No value" in both
            const cells = questions.map((el) => {
                const hidden = !(
                    !this._hasRules || evaluateVisibility(el.visibility, ectx)
                );
                const text = hidden ? null : (row.cells || {})[el.id];
                return {
                    key: el.id,
                    label: el.label || '',
                    value: text === null || text === undefined ? '' : text,
                    hidden,
                    empty:
                        !hidden &&
                        (text === null || text === undefined || text === '')
                };
            });
            return {
                id: row.id,
                name: row.name || one,
                href: showLink
                    ? `/lightning/r/${childObject}/${row.id}/view`
                    : null,
                openLabel: t(
                    'Final_Run_OpenRecord',
                    one,
                    row.name || ''
                ).trim(),
                // after "Open Case", for screen readers: which one, and
                // that it opens a new tab
                openSr: ` ${row.name || ''} ${t('Final_Run_OpensNewTab')}`.replace(
                    /\s+/g,
                    ' '
                ),
                cells,
                cardCells: cells.filter((c) => !c.hidden)
            };
        });
        const total = loaded.total || 0;
        const relName = cfg.relationshipName;
        return {
            ...section,
            entries: [],
            repeatLimits: { min: 0, max: 0 },
            list: {
                state: loaded.state,
                loading: loaded.state === 'loading',
                failed: loaded.state === 'failed',
                ready: loaded.state === 'ready',
                errorText: loaded.error || t('Final_Run_ListLoadFailed', many),
                loadingText: t('Final_Run_ListLoading', many),
                emptyText: t('Final_Run_ListNoYet', many),
                empty: loaded.state === 'ready' && rows.length === 0,
                rows,
                columns: questions.map((el) => ({
                    key: el.id,
                    label: el.label || ''
                })),
                nameLabel: one,
                openText: t('Final_Run_OpenOne', one),
                moreText:
                    total > rows.length
                        ? t('Final_Run_ListShowing', rows.length, total)
                        : '',
                viewAllHref:
                    total > rows.length && relName
                        ? `/lightning/r/${this._editObject}/${this._editRecordId}/related/${relName}/view`
                        : null
            }
        };
    }

    /** Where a blocked click lands inside a decorated group (§4): a red
     *  question in a started entry; else, for an unmet minimum, the first
     *  question of the first untouched entry; else its Add button. */
    _groupFocusTarget(sec) {
        for (const e of sec.entries || []) {
            const order = (sec.elements || []).map((el) => el.id);
            const red = order.find((id) => (e.errors || {})[id]);
            if (red) {
                return { key: e.key, elementId: red };
            }
            if ((e.errors || {})[ROW_ERROR]) {
                // a row-level message: the cursor goes to the row's first
                // question it can take
                const hidden = new Set(e.hidden || []);
                const first = (sec.elements || []).find(
                    (el) => !hidden.has(el.id) && isAnswerable(el)
                );
                return first
                    ? { key: e.key, elementId: first.id }
                    : { add: true };
            }
        }
        if (!sec.minMessage) {
            return null;
        }
        const hiddenOf = (e) => new Set(e.hidden || []);
        for (const e of sec.entries || []) {
            const hidden = hiddenOf(e);
            const eligible = (sec.elements || []).filter(
                (el) => !hidden.has(el.id) && this._countsForMinimum(sec, el)
            );
            if (
                eligible.length &&
                !eligible.some((el) => !isBlankAnswer((e.values || {})[el.id]))
            ) {
                return { key: e.key, elementId: eligible[0].id };
            }
        }
        return { add: true };
    }

    handleElementClick(event) {
        event.stopPropagation(); // the announcement ends at the viewer
        if (!this.authoring || !event.detail || !event.detail.elementId) {
            return;
        }
        this.dispatchEvent(
            new CustomEvent('elementselect', {
                detail: { elementId: event.detail.elementId }
            })
        );
    }

    handleValueChange(event) {
        this._cancelViewMove();
        if (this._submitting) return;
        this._applyValueChange(event.detail);
    }

    _applyValueChange(detail, immediate = false) {
        const { elementId, value } = detail;
        this._nameRecord(value, detail.label);
        if (this.testing) {
            const ch = detail.change;
            const edited =
                ch?.kind === 'answer'
                    ? ch.elementId + '::' + ch.key
                    : elementId;
            this._tested = { ...this._tested, [edited]: true };
        }
        // A server rejection describes the value that was SENT. The moment the
        // respondent changes that field the message is about something that no
        // longer exists, so it goes — otherwise they fix the field and the
        // complaint stays on screen.
        if (this._serverFieldErrors[elementId]) {
            const next = { ...this._serverFieldErrors };
            delete next[elementId];
            this._serverFieldErrors = next;
        }
        if (this._autofillSession) {
            onManualEdit(this._autofillSession, elementId, value);
        }
        // The page under the user must stay THE SAME PAGE when this answer
        // flips a visibility rule — hiding/showing an EARLIER page renumbers
        // the filtered list, and a raw index would silently move the view
        // (same identity law as _revealed). Re-locate by revealKey; fall
        // back to the clamp only when the current page itself was hidden
        // (the next page slides into its place).
        const current = this.visiblePages[this.pageIndex];
        const key = current ? current.revealKey : undefined;
        // Explicit Preview actions need current formula results for page
        // position, the next eligible blank and the guide's announcement.
        if (!immediate) this._holdCalc(this._answers);
        this._answers = { ...this.answers, [elementId]: value };
        // A group's keys move WITH its answers, never before them: in
        // between, the store would see four keys for three answers.
        if (
            typeof elementId === 'string' &&
            elementId.indexOf('repeat:') === 0
        ) {
            this._groupChanged(elementId.slice(7), detail);
        }
        const pages = this.visiblePages;
        const at =
            key !== undefined
                ? pages.findIndex((p) => p.revealKey === key)
                : -1;
        if (at >= 0) {
            this.pageIndex = at;
        } else if (this.pageIndex > pages.length - 1) {
            this.pageIndex = Math.max(pages.length - 1, 0);
        }
        this._handleSourceLookupChange(elementId, value);
    }

    /** A group reported a change: keep its key order and counter (the
     *  counter never goes down), and drop only the server messages the
     *  change answers (IMPL_PLAN_RELATED_RECORDS §3, §4). */
    _groupChanged(sectionId, detail) {
        if (Array.isArray(detail.keys)) {
            const prev = this._repeatKeys[sectionId];
            const emitted = Number(detail.nextEntrySeq);
            const seq = Math.max(
                prev ? prev.seq : 0,
                Number.isInteger(emitted) ? emitted : detail.keys.length
            );
            this._repeatKeys = {
                ...this._repeatKeys,
                [sectionId]: { keys: [...detail.keys], seq }
            };
        }
        const change = detail.change;
        const group = this._serverEntryErrors[sectionId];
        if (!change || !group || !group[change.key]) {
            return;
        }
        const entry = { ...group[change.key] };
        if (change.kind === 'remove') {
            Object.keys(entry).forEach((id) => delete entry[id]);
        } else if (change.kind === 'answer') {
            delete entry[change.elementId];
        } else {
            return;
        }
        const nextGroup = { ...group };
        if (Object.keys(entry).length) {
            nextGroup[change.key] = entry;
        } else {
            delete nextGroup[change.key];
        }
        this._serverEntryErrors = {
            ...this._serverEntryErrors,
            [sectionId]: nextGroup
        };
    }

    get lastPageIndex() {
        return this.model ? this.visiblePages.length - 1 : 0;
    }

    /**
     * Per-page validity — the engine's truth the primitives render gating
     * from (F8): a page is valid when every visible element on it passes its
     * validation entries against the current answers. Specs without
     * validation are all-valid without recompute.
     */
    get pageValidity() {
        if (!this.model) {
            return [];
        }
        // a row changed in one list and deleted in another always waits
        // (slice 3), even on a form with no checks of its own
        const conflicts =
            this._onRecordPage &&
            Object.keys(this._deleteConflicts()).length > 0;
        if (!this._hasValidation && !conflicts && !this.hasStaleLookups) {
            return this.visiblePages.map(() => true);
        }
        const ctx = this._ruleCtx();
        // A group is valid when every STARTED entry passes its checks and
        // enough entries are started (§4, §5); untouched entries never fail.
        return this.visiblePages.map((page) =>
            (page.sections || []).every((s) => {
                if (s.repeat && s.repeat.readOnly) {
                    return true; // read-only: nothing to check
                }
                if (s.repeat && s.list) {
                    return true; // still loading, or failed: nothing typed
                }
                if (s.repeat) {
                    const g = this._groupEntries(s, ctx, true);
                    return (
                        !g.minUnmet &&
                        g.entries.every(
                            (e) => Object.keys(e.errors).length === 0
                        )
                    );
                }
                return (s.elements || []).every(
                    (el) =>
                        validateElement(el, this.answers[el.id], ctx).length ===
                        0
                );
            })
        );
    }

    get showBack() {
        return (
            this.model &&
            this.model.paginates &&
            !this.model.ownsAdvance &&
            this.pageIndex > 0
        );
    }

    get showNext() {
        return (
            this.model &&
            this.model.paginates &&
            !this.model.ownsAdvance &&
            this.pageIndex < this.lastPageIndex
        );
    }

    /** Submit ONLY on the final page (BUILD_PHASES checklist #1). */
    get showSubmit() {
        if (!this.model) {
            return false;
        }
        const lastIndex = this.lastPageIndex;
        return (
            lastIndex >= 0 &&
            (!this.model.paginates || this.pageIndex === lastIndex)
        );
    }

    get showNoQuestions() {
        const userContextPending =
            this._userPaths.length > 0 &&
            !IS_GUEST &&
            !this._userFailed &&
            !this._contextAvailable('user');
        return (
            !this.completed &&
            !this.isEditBlocked &&
            !this._surveyLoading &&
            !this.isAutofillPending &&
            !userContextPending &&
            this.lastPageIndex === -1
        );
    }

    // One action owns both focus and the website request. A focus handler can
    // trigger a newer action synchronously, so check ownership again on return.
    _viewSequence = 0;
    _pendingField;
    _viewFrame;
    _statusObserver;

    _cancelViewMove() {
        this._viewSequence += 1;
        this._statusObserver?.disconnect();
        this._statusObserver = undefined;
        this._pendingField = undefined;
        if (this._viewFrame !== undefined) {
            cancelAnimationFrame(this._viewFrame);
            this._viewFrame = undefined;
        }
    }

    // A blocked move supersedes any pending panel. Only its own renderer
    // can supply the field position, once the section is open.
    handleTargetReady(event) {
        const { n, top } = event.detail || {};
        if (
            !this.contentSized ||
            !this.isConnected ||
            this.completed ||
            event.target !== this.refs.navigation ||
            !Number.isFinite(n) ||
            n !== this._pendingField ||
            !Number.isFinite(top)
        )
            return;
        this._pendingField = undefined;
        this.dispatchEvent(new CustomEvent('viewscroll', { detail: { top } }));
    }

    // A cross-origin fixed iframe can be taller than the phone screen.
    // WebKit sometimes scrolls only the inner document, leaving a result
    // at its very top outside the visible part of the website. Use our own
    // intersection once after that scroll. No parent DOM access or listener.
    _revealLocalStatus(target, current) {
        revealStatus(target, false);
        if (
            !this.delegateSubmit ||
            window.parent === window ||
            typeof IntersectionObserver !== 'function' ||
            !this.hostElement
        )
            return;
        const observer = new IntersectionObserver(([entry]) => {
            observer.disconnect();
            if (observer !== this._statusObserver) return;
            this._statusObserver = undefined;
            if (!entry?.isIntersecting || !current() || !target.isConnected)
                return;
            const clip = entry.intersectionRect;
            const rect = target.getBoundingClientRect();
            if (clip.top <= 0 || rect.top >= clip.top || rect.height <= 0)
                return;
            const gap = Math.max(0, (clip.height - rect.height) / 2);
            target.style.marginBlockStart =
                Math.ceil(clip.top + gap - rect.top) + 'px';
        });
        this._statusObserver = observer;
        observer.observe(this.hostElement);
    }

    _queueViewMove(kind) {
        const confirmation = kind === 'confirmation';
        const failure = kind === 'submitError';
        const sized = this.contentSized;
        if (!this.isConnected || !this.model) return;
        this._cancelViewMove();
        const sequence = this._viewSequence;
        const nav = this.refs.navigation;
        const page = this.pageIndex;
        const section = this.model.ownsAdvance && nav?.currentSectionId;
        const current = () =>
            sequence === this._viewSequence &&
            this.contentSized === sized &&
            this.isConnected &&
            (confirmation
                ? this.completed
                : !this.completed &&
                  nav &&
                  nav === this.refs.navigation &&
                  page === this.pageIndex &&
                  (!section || section === nav.currentSectionId));
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        this._viewFrame = requestAnimationFrame(() => {
            if (sequence !== this._viewSequence) return;
            this._viewFrame = undefined;
            if (!current()) return;
            if (failure) {
                if (this._submitting || !this._submitError) return;
                const { submitBanner, submitBar } = this.refs;
                let destination;
                if (this.model.ownsAdvance) {
                    if (!focusTarget(submitBanner) || !current()) return;
                    if (!sized) {
                        this._revealLocalStatus(submitBanner, current);
                        return;
                    }
                    destination = revealStatus(submitBanner, true);
                } else {
                    destination = submitBar?.revealBlocked(sized);
                }
                if (destination && current()) {
                    this.dispatchEvent(
                        new CustomEvent('viewscroll', { detail: destination })
                    );
                }
                return;
            }
            const target = confirmation ? this.refs.confirmation : nav;
            if (!target) return;
            const focused = confirmation
                ? target.focusStatus()
                : nav.focusDestination(kind);
            if (!focused || !current()) return;
            if (confirmation && !sized) {
                this._revealLocalStatus(target, current);
                return;
            }
            if (!sized) {
                nav.showStart();
                return;
            }
            const top = confirmation
                ? targetTop(target)
                : nav.getPanelTop(kind);
            if (Number.isFinite(top) && current()) {
                this.dispatchEvent(
                    new CustomEvent('viewscroll', { detail: { top } })
                );
            }
        });
    }

    handleScreenChange() {
        // Outside a website frame these layouts move their own focus.
        if (this.contentSized && !this._submitting && this.model.ownsAdvance)
            this._queueViewMove('panel');
    }

    handlePageChange(event) {
        if (this._submitting) return;
        this._cancelViewMove();
        this._releaseCalc();
        const index = event.detail ? event.detail.index : undefined;
        if (
            Number.isInteger(index) &&
            index !== this.pageIndex &&
            index >= 0 &&
            index <= this.lastPageIndex
        ) {
            this.pageIndex = index;
            // Outside a website frame focus stays on the step, tab or page
            // name that was just picked.
            if (
                this.contentSized &&
                ['stepper', 'tabs', 'rail'].includes(this._appliedLayoutType)
            ) {
                this._queueViewMove(
                    this._appliedLayoutType === 'tabs' ? 'tab' : 'panel'
                );
            }
        }
    }

    /** A blocked advance shows the page's failures (before that, a
     *  half-typed form stays quiet); they live-update as answers change.
     *  Stored as page revealKeys, not indexes — a rule hiding an earlier
     *  page renumbers the visible list, and an index reveal would decorate
     *  whichever page inherited the position. */
    _reveal(pageIndex) {
        const page = this.visiblePages[pageIndex];
        const key = page ? page.revealKey : undefined;
        if (key !== undefined && !this._revealed.includes(key)) {
            this._revealed = [...this._revealed, key];
        }
    }

    /** The pages the line by the button speaks for: the current page, or
     *  the whole form in the layouts that show it all at once (Scroll,
     *  Accordion — registry `paginates: false`). Revealed pages only — a
     *  marked lookup is red before any click, and the line stays quiet
     *  until a click is blocked. */
    _pagesInView(pages) {
        const inView =
            this.model && this.model.paginates
                ? pages.slice(this.pageIndex, this.pageIndex + 1)
                : pages;
        return inView.filter((page) => this._revealed.includes(page.revealKey));
    }

    /** A question shows red: a failed rule, a missing answer, a server
     *  refusal (all `el.errors`) or a marked lookup. */
    _isRed(el) {
        return Boolean(
            (el.errors && el.errors.length) || this._lookupStale[el.id]
        );
    }

    /**
     * Fix the jump target for THIS blocked click: the first red question in
     * view, plus every section holding one (a folded section unfolds so each
     * counted question can be seen). Only the renderer knows if the field fits
     * in the current step after the errors appear.
     */
    _requestFocus() {
        if (!this.model) return;
        let target = null;
        const sectionIds = [];
        this._pagesInView(this.visiblePages).forEach((page) => {
            (page.sections || []).forEach((sec) => {
                if (sec.repeat) {
                    // inside a group the target names its entry too (§4)
                    const groupTarget = this._groupFocusTarget(sec);
                    if (groupTarget) {
                        target = target || {
                            ...groupTarget,
                            groupId: sec.id,
                            sectionId: sec.id
                        };
                        sectionIds.push(sec.id);
                    }
                    return;
                }
                const red = (sec.elements || []).filter((el) =>
                    this._isRed(el)
                );
                if (red.length) {
                    target = target || {
                        elementId: red[0].id,
                        sectionId: sec.id
                    };
                    sectionIds.push(sec.id);
                }
            });
        });
        const inlineIfVisible =
            this.model.ownsAdvance &&
            target?.sectionId === this.refs.navigation?.currentSectionId;
        focusSeq += 1;
        this._pendingField = target && this.contentSized ? focusSeq : undefined;
        this._focusTarget = target
            ? { n: focusSeq, ...target, sectionIds, inlineIfVisible }
            : null;
    }

    /** "References, entry 2": a repeat section's entry, by its place on
     *  the screen (the server's entryIndex is the fallback). */
    _entryName(sectionId, title, key, entryIndex) {
        const keys = (this._repeatKeys[sectionId] || {}).keys || [];
        const at = keys.indexOf(key);
        const n =
            at >= 0
                ? at + 1
                : Number.isInteger(entryIndex)
                  ? entryIndex + 1
                  : 0;
        const name = title || t('Final_Run_RecordNoun');
        return n ? t('Final_Run_EntryN', name, n) : name;
    }

    /** A question's name for the list; a label-less question falls back to
     *  its own red message so the bullet is never empty. */
    _questionName(el) {
        return (
            el.label ||
            el.title ||
            (el.errors && el.errors[0]) ||
            this._lookupStale[el.id] ||
            ''
        );
    }

    /** One bullet per red question in view (names only: each question
     *  already shows its own message). Same walk as _requestFocus. */
    _clientBlockedItems() {
        const items = [];
        this._pagesInView(this.visiblePages).forEach((page) => {
            (page.sections || []).forEach((sec) => {
                if (sec.repeat) {
                    this._groupBlockedItems(sec, items);
                    return;
                }
                (sec.elements || []).forEach((el) => {
                    if (this._isRed(el)) {
                        items.push({
                            key: `c:${el.id}`,
                            text: this._questionName(el),
                            target: { elementId: el.id, sectionId: sec.id }
                        });
                    }
                });
            });
        });
        return items;
    }

    _groupBlockedItems(sec, items) {
        const els = sec.elements || [];
        (sec.entries || []).forEach((e) => {
            const name = this._entryName(sec.id, sec.title, e.key);
            const errors = e.errors || {};
            els.forEach((el) => {
                if (errors[el.id]) {
                    items.push({
                        key: `c:${sec.id}:${e.key}:${el.id}`,
                        text: t(
                            'Final_Run_NameColon',
                            name,
                            this._questionName(el)
                        ),
                        target: {
                            key: e.key,
                            elementId: el.id,
                            groupId: sec.id,
                            sectionId: sec.id
                        }
                    });
                }
            });
            if (errors[ROW_ERROR]) {
                // a row-level message: named by its entry, and the cursor
                // goes to the first question the row can take
                const hidden = new Set(e.hidden || []);
                const first = els.find(
                    (el) => !hidden.has(el.id) && isAnswerable(el)
                );
                items.push({
                    key: `c:${sec.id}:${e.key}:row`,
                    text: name,
                    target: first
                        ? {
                              key: e.key,
                              elementId: first.id,
                              groupId: sec.id,
                              sectionId: sec.id
                          }
                        : { add: true, groupId: sec.id, sectionId: sec.id }
                });
            }
        });
        if (sec.minMessage) {
            items.push({
                key: `c:${sec.id}:min`,
                text: sec.title || t('Final_Run_RecordNoun'),
                target: {
                    ...(this._groupFocusTarget(sec) || { add: true }),
                    groupId: sec.id,
                    sectionId: sec.id
                }
            });
        }
    }

    /** The server's refusals that are still true: an item drops out once
     *  the respondent has changed the question it named. */
    _liveServerItems() {
        return this._serverItems.filter((item) => {
            if (item.group) {
                const entry =
                    (this._serverEntryErrors[item.group.sectionId] || {})[
                        item.group.key
                    ] || {};
                return item.elementIds.some((id) => entry[id]);
            }
            if (!item.elementIds.length) {
                return true; // names no question: stays until the next try
            }
            return item.elementIds.some((id) => this._serverFieldErrors[id]);
        });
    }

    /** The bar and the step banner announce only their message. Put general
     *  refusals there once and reserve the list for links to questions. */
    _listView(items, headingNext) {
        const shown = items.slice(0, BLOCKED_LIST_MAX);
        const more =
            items.length > shown.length
                ? t('Final_Run_AndMore', items.length - shown.length)
                : '';
        const messages = shown
            .filter((item) => item.plain)
            .map((item) => item.text);
        const links = shown.filter((item) => !item.plain);
        if (!links.length) {
            // With no list there is no separate "and N more" row.
            if (more) messages.push(more);
            return { message: messages.join(' '), items: [], more: '' };
        }
        const count =
            items.length > shown.length
                ? items.filter((item) => !item.plain).length
                : links.length;
        messages.push(
            headingNext
                ? tn(
                      'Final_Run_FixFieldsContinueOne',
                      'Final_Run_FixFieldsContinueMany',
                      count
                  )
                : tn(
                      'Final_Run_FixFieldsSubmitOne',
                      'Final_Run_FixFieldsSubmitMany',
                      count
                  )
        );
        return {
            message: messages.join(' '),
            items: links,
            more
        };
    }

    /**
     * The block above the buttons (COMPONENT_CATALOG §1 "Blocked Message",
     * IMPL_PLAN_BLOCKED_LIST). `message` is the one live-region line (the
     * heading, or a plain failure); `items` are the bullets, each a link
     * that jumps to its question. A refusal from the server lists
     * "Question: message"; the browser's own checks list names only, and
     * only after a blocked click (failures show on revealed pages only, so
     * a half-filled page stays quiet).
     */
    get blockedView() {
        const none = { message: '', items: [], more: '' };
        if (!this.model || this.model.ownsAdvance) {
            return none;
        }
        if (this._submitError) {
            const live = this._liveServerItems();
            if (live.length) {
                return this._listView(live, false);
            }
            if (!this._serverItems.length) {
                return { ...none, message: this._submitError };
            }
        }
        if (!this._revealed.length) {
            return none; // nothing blocked yet: skip the validation pass
        }
        const items = this._clientBlockedItems();
        return items.length ? this._listView(items, this.showNext) : none;
    }

    get blockedMessage() {
        return this.blockedView.message;
    }

    /** Step-flow layouts: the same list, in the banner at the top. */
    get topBanner() {
        if (!this.model || !this.model.ownsAdvance || !this._submitError) {
            return null;
        }
        const live = this._liveServerItems();
        if (live.length) {
            const view = this._listView(live, false);
            return { text: view.message, items: view.items, more: view.more };
        }
        return this._serverItems.length
            ? null
            : { text: this._submitError, items: [], more: '' };
    }

    /** A bullet was clicked: go to its question (the page first, where the
     *  layout shows one at a time) and put the cursor there. */
    handleBlockedJump(event) {
        if (this._submitting) return;
        const key =
            (event.detail && event.detail.key) ||
            (event.currentTarget && event.currentTarget.dataset.key);
        const view =
            this.model && this.model.ownsAdvance
                ? this.topBanner
                : this.blockedView;
        const item = ((view && view.items) || []).find((i) => i.key === key);
        if (!item || !item.target) {
            return;
        }
        this._cancelViewMove();
        const target = item.target;
        // Find the page by the QUESTION first: one-per-screen surveys rename
        // their screen sections (secId~elKey), so the spec's section id
        // matches no page there. The section id is the fallback (a group
        // target with no question, e.g. "add an entry").
        let sectionId = target.sectionId;
        let at = -1;
        if (target.elementId) {
            at = this.visiblePages.findIndex((page) =>
                (page.sections || []).some((sec) => {
                    const hit = (sec.elements || []).some(
                        (el) => el && el.id === target.elementId
                    );
                    if (hit) {
                        sectionId = sec.id;
                    }
                    return hit;
                })
            );
        }
        if (at < 0) {
            at = this.visiblePages.findIndex((page) =>
                (page.sections || []).some((sec) => sec.id === target.sectionId)
            );
        }
        if (at >= 0) {
            this.pageIndex = at;
            this._reveal(at);
        }
        focusSeq += 1;
        this._pendingField = this.contentSized ? focusSeq : undefined;
        this._focusTarget = {
            n: focusSeq,
            ...target,
            sectionId,
            sectionIds: sectionId ? [sectionId] : []
        };
    }

    handleNext() {
        if (this._submitting) return;
        this._cancelViewMove();
        this._releaseCalc();
        // F8 advance-denial: an invalid page refuses Next and shows why.
        if (this.pageValidity[this.pageIndex] === false) {
            this._reveal(this.pageIndex);
            this._requestFocus();
            return;
        }
        if (this.pageIndex < this.lastPageIndex) {
            this.pageIndex += 1;
            this._queueViewMove('panel');
        }
    }

    handleBack() {
        if (this._submitting) return;
        this._cancelViewMove();
        if (this.pageIndex > 0) {
            this.pageIndex -= 1;
            this._queueViewMove('panel');
        }
    }

    /** ownsAdvance primitives deny their own forward moves (same F8 rule)
     *  and announce the blocked page — the viewer reveals its failures. */
    handleAdvanceBlocked(event) {
        this._cancelViewMove();
        if (this._submitting) return;
        this._releaseCalc();
        const index = event.detail ? event.detail.pageIndex : undefined;
        this._reveal(typeof index === 'number' ? index : this.pageIndex);
        this._requestFocus();
    }

    /**
     * Server rejection -> the exact field that failed.
     *
     * The old build did this and the rebuild lost it: every save failure
     * collapsed into one sentence, so a validation rule on a single field told
     * the respondent nothing about which field, or which page it was on.
     *
     * `fields` comes from `DmlException.getDmlFields`, which is already the API
     * names the spec binds, so mapping is a straight lookup. Anything the
     * server blames on no field we render — an object-level or cross-field
     * rule — has nowhere to land and stays by the Save button.
     */
    /**
     * Field identity, normalised — because `DmlException.getDmlFieldNames`
     * does NOT answer consistently, and this cost a false-green Apex test:
     *
     *   anonymous Apex / Apex test  ->  "LastName"    (API name)
     *   live LWC request            ->  "Last Name"   (the LABEL)
     *
     * Verified in this org 2026-09-09 on the same failing insert. A test that
     * asserts the API name therefore passes while the real submit maps
     * nothing. Lowercasing, dropping a `__c`/`__r` suffix and stripping every
     * non-alphanumeric collapses both spellings — and collapses a custom
     * field's API name onto its label too (`Applicant_Name__c` and
     * `Applicant Name` both become `applicantname`).
     */
    _normalizeFieldKey(value) {
        return String(value || '')
            .toLowerCase()
            .replace(/__(c|r)$/, '')
            .replace(/[^a-z0-9]/g, '');
    }

    _applyServerErrors(errors) {
        const byField = new Map();
        const index = (key, id) => {
            if (!key) {
                return;
            }
            if (!byField.has(key)) {
                byField.set(key, []);
            }
            if (!byField.get(key).includes(id)) {
                byField.get(key).push(id);
            }
        };
        // A group's questions are indexed per group: an error that names a
        // group reaches only that group, one that names none reaches only
        // questions outside groups (IMPL_PLAN_RELATED_RECORDS §4).
        const groupFields = {};
        // for the list by Submit: each question's name, and where it lives
        const labelOf = {};
        const sectionOf = {};
        const groupInfo = {};
        const groupIndex = (sectionId, key, id) => {
            if (!key) {
                return;
            }
            const map = (groupFields[sectionId] = groupFields[sectionId] || {});
            map[key] = map[key] || [];
            if (!map[key].includes(id)) {
                map[key].push(id);
            }
        };
        for (const page of (this._editSpec && this._editSpec.pages) || []) {
            for (const section of page.sections || []) {
                if (section.repeat) {
                    groupInfo[section.id] = {
                        title: section.title,
                        first: ((section.elements || [])[0] || {}).id,
                        elementIds: new Set()
                    };
                    for (const el of section.elements || []) {
                        if (el && el.id) {
                            labelOf[el.id] = el.label || el.title || '';
                            groupInfo[section.id].elementIds.add(el.id);
                        }
                        const f = el && el.binding && el.binding.field;
                        if (!el || !el.id || !f) {
                            continue;
                        }
                        groupIndex(
                            section.id,
                            this._normalizeFieldKey(f),
                            el.id
                        );
                        groupIndex(
                            section.id,
                            this._normalizeFieldKey(el.label),
                            el.id
                        );
                    }
                    continue;
                }
                for (const el of section.elements || []) {
                    if (!el || !el.id) {
                        continue;
                    }
                    labelOf[el.id] = el.label || el.title || '';
                    sectionOf[el.id] = section.id;
                    // A classic form BINDS a field. (Surveys write through
                    // mapping steps in the background, so a refusal never
                    // reaches this screen.)
                    const field = el.binding && el.binding.field;
                    if (!field) {
                        continue;
                    }
                    // Indexed under BOTH the API name and the element's own
                    // wording, because the platform does not answer
                    // consistently — see `_normalizeFieldKey`.
                    index(this._normalizeFieldKey(field), el.id);
                    index(this._normalizeFieldKey(el.label), el.id);
                    index(this._normalizeFieldKey(el.title), el.id);
                }
            }
        }

        const mapped = {};
        const unmapped = [];
        const entryMapped = {};
        const items = [];
        const addItem = (label, message, elementIds, group, target) => {
            items.push({
                key: `s:${items.length}`,
                text: label
                    ? t('Final_Run_NameColon', label, message)
                    : message,
                elementIds,
                group,
                plain: !target,
                target
            });
        };
        for (const err of errors) {
            const message =
                (err && err.message) || t('Final_Run_AnswerRejected');
            if (err && err.sectionId) {
                // entryIndex is zero-based, counted in the list AS SENT; a
                // row marked for delete isn't sent, so it's named by record
                const key = err.recordId
                    ? err.recordId
                    : (this._submitEntryKeys[err.sectionId] || [])[
                          err.entryIndex
                      ];
                const byKey = groupFields[err.sectionId] || {};
                const info = groupInfo[err.sectionId] || {};
                const ids = info.elementIds?.has(err.elementId)
                    ? [err.elementId]
                    : [];
                for (const field of err.fields || []) {
                    for (const id of byKey[this._normalizeFieldKey(field)] ||
                        []) {
                        if (!ids.includes(id)) {
                            ids.push(id);
                        }
                    }
                }
                if (!key) {
                    unmapped.push(message);
                    addItem('', message, [], null, null);
                    continue;
                }
                if (!ids.length) {
                    // about the row itself ("no longer exists", "changed in
                    // two lists"): it shows on that row
                    ids.push(ROW_ERROR);
                }
                const named = ids.find((id) => id !== ROW_ERROR);
                const entryName = this._entryName(
                    err.sectionId,
                    info.title,
                    key,
                    err.entryIndex
                );
                const elementId = named || info.first;
                addItem(
                    named
                        ? t(
                              'Final_Run_NameColon',
                              entryName,
                              labelOf[named] || ''
                          )
                        : entryName,
                    message,
                    [...ids],
                    { sectionId: err.sectionId, key },
                    elementId
                        ? {
                              key,
                              elementId,
                              groupId: err.sectionId,
                              sectionId: err.sectionId
                          }
                        : {
                              add: true,
                              groupId: err.sectionId,
                              sectionId: err.sectionId
                          }
                );
                const group = (entryMapped[err.sectionId] =
                    entryMapped[err.sectionId] || {});
                const entry = (group[key] = group[key] || {});
                ids.forEach((id) => {
                    entry[id] = [...(entry[id] || []), message];
                });
                continue;
            }
            const targets = [];
            // Our own checks name the question itself (the only key a guest
            // gets: field API names are withheld from guests).
            if (err && err.elementId && labelOf[err.elementId] !== undefined) {
                targets.push(err.elementId);
            }
            for (const field of (err && err.fields) || []) {
                for (const id of byField.get(this._normalizeFieldKey(field)) ||
                    []) {
                    if (!targets.includes(id)) {
                        targets.push(id);
                    }
                }
            }
            if (!targets.length) {
                unmapped.push(message);
                addItem('', message, [], null, null);
                continue;
            }
            addItem(labelOf[targets[0]] || '', message, [...targets], null, {
                elementId: targets[0],
                sectionId: sectionOf[targets[0]]
            });
            for (const id of targets) {
                if (!mapped[id]) {
                    mapped[id] = [];
                }
                mapped[id].push(message);
            }
        }

        this._serverFieldErrors = mapped;
        this._serverEntryErrors = entryMapped;
        this._serverItems = items;
        const anyField =
            Object.keys(mapped).length > 0 ||
            Object.keys(entryMapped).length > 0;
        // Something ALWAYS shows next to Save, even when every message also
        // landed on a field — the respondent pressed a button there and needs
        // an answer there.
        this._submitError = unmapped.length
            ? unmapped.join(' ')
            : anyField
              ? t('Final_Run_AnswersRejected')
              : t('Final_Run_SaveFailed');

        // Land them on the first page that actually has a problem; a message
        // on a page they cannot see is no message at all.
        const pages = this.visiblePages;
        const bad = pages.findIndex((page) =>
            (page.sections || []).some((section) => {
                return section.repeat
                    ? (section.entries || []).some(
                          (e) => Object.keys(e.errors || {}).length > 0
                      )
                    : (section.elements || []).some(
                          (el) => el.errors && el.errors.length
                      );
            })
        );
        if (anyField && bad >= 0) {
            this.pageIndex = bad;
            this._reveal(bad);
            this._requestFocus();
            if (this._focusTarget) return;
        }
        this._queueViewMove('submitError');
    }

    /**
     * A lookup reports that the answers its filter depends on have changed
     * while it still holds a record. We keep the selection on screen and mark
     * it, rather than clearing it: the respondent chose that record on purpose,
     * and silently deleting their work to save them a correction is rude.
     * The server still has the final say at submit.
     */
    handleLookupInvalid(event) {
        if (this._submitting) return;
        const { elementId, invalid, message } = (event && event.detail) || {};
        if (!elementId) {
            return;
        }
        const next = { ...this._lookupStale };
        if (invalid) {
            next[elementId] = message || t('Final_Run_CheckSelection');
        } else {
            delete next[elementId];
        }
        this._lookupStale = next;
    }

    handleLookupSelection(event) {
        if (this._submitting) return;
        const { elementId, value, filterKey } = (event && event.detail) || {};
        if (!elementId) {
            return;
        }
        if (value) {
            this._lookupSelections[elementId] = { value, filterKey };
        } else {
            delete this._lookupSelections[elementId];
        }
    }

    lookupSavedFilterKey(elementId, value) {
        const selection = this._lookupSelections[elementId];
        return selection?.value === value ? selection?.filterKey : undefined;
    }

    get hasStaleLookups() {
        return Object.keys(this._lookupStale).length > 0;
    }

    async handleSubmit() {
        this._cancelViewMove();
        if (!this.model || this.error || this.isSubmitBlocked) return;
        this._releaseCalc();
        // Submit checks EVERY visible page. A page is bad when it fails
        // validation OR holds a marked lookup (letting one through would mean
        // a guaranteed server refusal and a round trip to learn what the form
        // already knew). One check for both: a marked lookup used to return
        // early and hide the missing answers on every other page.
        const pages = this.visiblePages;
        if (!pages.length) return;
        const validity = this.pageValidity;
        const stale = this._lookupStale;
        const bad = [];
        pages.forEach((page, i) => {
            const marked = (page.sections || []).some((sec) =>
                (sec.elements || []).some((el) => stale[el.id])
            );
            if (validity[i] === false || marked) {
                bad.push(i);
            }
        });
        if (bad.length) {
            // Paged layouts land on the first bad page; Scroll and Accordion
            // show the whole form at once, so every bad page shows its
            // failures and the count by the button covers them all.
            this.pageIndex = bad[0];
            (this.model.paginates ? bad.slice(0, 1) : bad).forEach((i) =>
                this._reveal(i)
            );
            // This click was blocked by the browser's own checks: an older
            // server list must not stand in for it (it would hide the newly
            // red question). Server-refused questions that are still red
            // stay in the list by name.
            this._submitError = undefined;
            this._serverItems = [];
            this._requestFocus();
            return;
        }
        // A marked lookup that no page shows was hidden by a rule. Its answer
        // never leaves the browser (_payload drops hidden answers, #269), so
        // it is no reason to refuse — refusing here was a Submit that did
        // nothing at all, with no line and no jump.
        const submitGeneration = ++this._submitGeneration;
        let confirmOnly = false;
        if (this.stagedUploads && !this.uploadPreview) {
            const pending = Object.entries(this.answers).some(
                ([id, rows]) =>
                    !this._hiddenAnswerKeys?.has(id) &&
                    this._ruleTypeIndex.get(id) === 'file' &&
                    Array.isArray(rows) &&
                    rows.some(
                        (file) =>
                            file.kind === 'stagedV1' && file.state !== 'ready'
                    )
            );
            if (pending) {
                // A corrected refusal can still have a list with no live items.
                // Retire it so the new upload message can reach the bar or banner.
                this._showSubmitMessage(t('Final_Run_UploadPending'));
                return;
            }
            this._submitting = true;
            try {
                // Nothing attached and no upload started: nothing to ask the
                // server for, so a site that can't take files still submits.
                if (this._hasUploads()) await this._uploads().ensure();
                if (submitGeneration !== this._submitGeneration) return;
            } catch (error) {
                if (submitGeneration !== this._submitGeneration) return;
                if (!this._submissionKeyValue) {
                    this._submitting = false;
                    this._showSubmitMessage(
                        submissionFailure(error, 'Final_Run_UploadUnavailable')
                    );
                    return;
                }
                // A saved submission may have spent the guest ticket or
                // taken the last slot. Only ask whether that attempt landed.
                confirmOnly = true;
            }
        }
        this._outcomeId =
            pickOutcome(this.model.afterSubmit, this._ruleCtx())?.id || null;
        // Delegated submit (guest host): validation passed — hand the payload
        // to the host, which owns the guest Apex call. MUST precede the
        // inline-spec simulate below, because the host feeds the viewer an
        // inline spec.
        if (this.delegateSubmit) {
            this._submitting = true;
            this._submitError = undefined;
            this._autofillError = undefined;
            this._serverFieldErrors = {};
            this._serverEntryErrors = {};
            this._serverItems = [];
            const delegated = this._payload(confirmOnly);
            // the server names a refused entry by its position in this list
            this._submitEntryKeys = this._entryKeySnapshot();
            this.dispatchEvent(
                new CustomEvent('submitrequest', {
                    detail: { payload: delegated }
                })
            );
            return;
        }
        // Previews SIMULATE: the studio's authoring/inline specs (and the
        // read-only history view) must never create records.
        if (this.authoring || this._inlineSpec) {
            this.completed = true;
            return;
        }
        this._submitting = true;
        this._submitError = undefined;
        this._autofillError = undefined;
        this._serverFieldErrors = {};
        this._serverEntryErrors = {};
        this._serverItems = [];
        try {
            const payload = this._payload(confirmOnly);
            this._submitEntryKeys = this._entryKeySnapshot();
            if (this._urlLinkToken) {
                payload.meta.rt = this._urlLinkToken;
            }
            const res = await submitForm({
                formId: this.effectiveFormId || null,
                versionId: this.effectiveVersionId || null,
                payloadJson: JSON.stringify(payload)
            });
            if (submitGeneration !== this._submitGeneration) return;
            if (res && res.errors && res.errors.length) {
                this._applyServerErrors(res.errors);
                return;
            }
            // Only an acknowledged write can finish the upload session or
            // trigger a redirect. Keep this attempt's key for a safe retry.
            if (typeof res?.recordId !== 'string' || !res.recordId.trim()) {
                this._showSubmitMessage(t('Final_Run_SaveFailed'));
                return;
            }
            this._fileUploadSession?.complete();
            this.submittedRecordId = res.recordId;
            this.completed = true;
            this._queueViewMove('confirmation');
            this._finish();
        } catch (e) {
            // A failure that belongs to a record the respondent has already
            // navigated away from cannot be shown on the form now on screen —
            // that form belongs to a different record, and annotating it would
            // blame the wrong one. It is dropped deliberately.
            //
            // This previously raised a sticky `lightning/toast`. Removed
            // 2026-09-09 (owner): that module is used by NOTHING else in this
            // codebase — the other seven components use ShowToastEvent — and
            // its rendering on a Lightning record page was never proven, so
            // the notice may never have appeared at all. Saving already shows
            // a spinner on the submit bar and reports failures inline next to
            // Save, which is where an error belongs.
            if (submitGeneration !== this._submitGeneration) {
                return;
            }
            this._showSubmitMessage(submissionFailure(e));
        } finally {
            if (submitGeneration === this._submitGeneration)
                this._submitting = false;
        }
    }

    /**
     * Host resolved the delegated submit successfully (Phase A2). Shows the
     * After-Submit surface. Guests can follow configured URLs and receive no
     * record id for a record destination.
     */
    @api
    completeSubmit() {
        this._fileUploadSession?.complete();
        this._submitting = false;
        this.submittedRecordId = null;
        this.completed = true;
        this._queueViewMove('confirmation');
        this._finish();
    }

    /** Host's delegated submit failed: surface the message and allow retry
     *  (the submit guard is released). `{ locked: true }` keeps Submit off for
     *  the rest of the visit (this page's response was already sent). */
    @api
    failSubmit(message, options) {
        this._cancelViewMove();
        this._submitting = false;
        if (options && options.locked) {
            this._submitLocked = true;
        }
        // The host's server refusals (a guest submit the server would not
        // save): routed to the questions exactly like the signed-in path.
        if (options && Array.isArray(options.errors) && options.errors.length) {
            this._applyServerErrors(options.errors);
            return;
        }
        this._showSubmitMessage(message || t('Final_Run_SaveFailed'));
    }

    _showSubmitMessage(message) {
        this._serverItems = [];
        this._submitError = message;
        this._queueViewMove('submitError');
    }

    /** Answer keys the rules currently HIDE. A hidden question keeps its
     *  answer in memory — a rule can flip back and the respondent must not
     *  lose their typing — but that answer is not an answer, so it never
     *  leaves the browser.
     *
     *  This subtracts the visible walk from the model walk rather than
     *  keeping only what is visible, so a key the spec does not know about
     *  (a stale answer, a host-seeded one) passes through untouched. Apex
     *  skips any element id it is not sent, so an omitted answer leaves the
     *  bound field alone instead of writing null over it — which is what
     *  makes hiding a field safe in record-edit mode. */
    get _hiddenAnswerKeys() {
        if (!this.model || !this._hasRules) {
            return null;
        }
        // Repeat sections answer as ONE consolidated entry, so they are kept
        // or dropped whole; their child element ids never key the flat store.
        const collect = (pages, into) => {
            for (const page of pages || []) {
                for (const section of page.sections || []) {
                    if (section.repeat) {
                        into.add(`repeat:${section.id}`);
                        continue;
                    }
                    for (const el of section.elements || []) {
                        into.add(el.id);
                    }
                }
            }
        };
        const shown = new Set();
        collect(this.visiblePages, shown);
        const all = new Set();
        collect(this.model.pages, all);
        const hidden = new Set();
        for (const key of all) {
            if (!shown.has(key)) {
                hidden.add(key);
            }
        }
        return hidden;
    }

    // ----- "Email me a copy of my responses" (IMPL_PLAN_FORM_EMAILS) -----

    /** The destination the person ticked the box for. A tick belongs to ONE
     *  destination: change the address and the box is unticked again. */
    _emailCopyFor = null;

    /** Where a copy would go, or null when none can be offered. The server
     *  decides the real address the same way; this only says it. */
    get _emailCopyTarget() {
        const copy = this._editSpec?.settings?.emails?.copy;
        if (copy?.enabled !== true || this._editRecordId) {
            return null;
        }
        const raw = this._hiddenAnswerKeys?.has(copy.elementId)
            ? ''
            : this.answers[copy.elementId];
        const text = typeof raw === 'string' ? raw.trim() : '';
        // The server's rule too: what's promised here is what gets sent.
        const typed =
            isEmailAddress(text) && text.length <= 80 && !/[,;<>"]/.test(text)
                ? text
                : '';
        const salesforceFirst = copy.destination === 'salesforce';
        if (!IS_GUEST && (salesforceFirst || !typed)) {
            return { key: 'you', hint: t('Final_Run_EmailCopyToYou') };
        }
        if (!typed) {
            return null;
        }
        const key = typed.toLowerCase();
        if (salesforceFirst && this._urlLinkToken) {
            // Never say which address is on file.
            return {
                key: `file:${key}`,
                hint: t('Final_Run_EmailCopyToFile')
            };
        }
        return { key, hint: t('Final_Run_EmailCopyTo', typed) };
    }

    get emailCopy() {
        const target = this._emailCopyTarget;
        return target
            ? { hint: target.hint, checked: target.key === this._emailCopyFor }
            : null;
    }

    handleEmailCopy(event) {
        this._emailCopyFor = event.detail.checked
            ? this._emailCopyTarget?.key || null
            : null;
    }

    /** Schema §8: answers keyed by element id; repeat sections answer as
     *  ONE consolidated `repeat:{sectionId}` entry → the repeats map; file
     *  answers lift OUT of `answers` into the top-level `files` array, since
     *  they become ContentVersion records rather than a field on the target
     *  object. `files` is omitted entirely when nothing was attached.
     *  Rule-hidden questions are dropped on the way out (see
     *  `_hiddenAnswerKeys`) — including their uploads. */
    /**
     * The idempotency key for THIS filled-in form.
     *
     * Minted once per loaded form and reused: a retry after a lost response
     * must carry the same key, or it would store a second submission.
     * `_apply` clears it whenever a different form, version or record loads,
     * so the key can never outlive the questions it was minted for.
     */
    _submissionKey() {
        if (!this._submissionKeyValue) {
            const bytes = new Uint8Array(16);
            crypto.getRandomValues(bytes);
            this._submissionKeyValue = Array.from(bytes)
                .map((b) => b.toString(16).padStart(2, '0'))
                .join('');
        }
        return this._submissionKeyValue;
    }

    /** Each group's key order as it was just sent (§4): the keys of the
     *  entries in the payload, so the server's entryIndex finds its entry. */
    _entryKeySnapshot() {
        return JSON.parse(JSON.stringify(this._sentKeys || {}));
    }

    /** A group's entries on the way out: a question a rule hides in THAT
     *  entry sends nothing for it (#269, per entry). Memory keeps it. */
    _groupPayload(sectionId, entryVisibility) {
        const list = this.answers[`repeat:${sectionId}`];
        let sec = null;
        for (const page of (this.model && this.model.pages) || []) {
            sec = (page.sections || []).find((x) => x.id === sectionId) || sec;
        }
        if (!Array.isArray(list) || !sec) {
            this._sentKeys = { ...this._sentKeys, [sectionId]: [] };
            return Array.isArray(list) ? list : [];
        }
        const g = this._groupEntries(sec, this._ruleCtx(), false);
        const sent = [];
        const keys = [];
        g.entries.forEach((e) => {
            if (this._isMarked(sectionId, e.key)) {
                return; // deleted at Save, not changed (repeatDeletes)
            }
            const hidden = this._hasRules ? e.hidden : [];
            const changed = this._changedFields(sectionId, e.key, e.values);
            let out;
            if (changed) {
                // a loaded row: only what the person changed, or nothing
                out = { ...changed };
                hidden.forEach((id) => delete out[id]);
                if (!Object.keys(out).length) {
                    return;
                }
                out.$id = e.key;
            } else {
                out = { ...e.values };
                hidden.forEach((id) => delete out[id]);
            }
            sent.push(out);
            keys.push(e.key);
            if (entryVisibility) {
                entryVisibility.push(hidden);
            }
        });
        this._sentKeys = { ...this._sentKeys, [sectionId]: keys };
        return sent;
    }

    _payload(confirmOnly = false) {
        const answers = {};
        const repeats = {};
        const files = [];
        const fileRefs = [];
        const hidden = this._hiddenAnswerKeys;
        const questionVisibility =
            this._editSpec?.form?.type === 'freeform'
                ? this._questionVisibility()
                : null;
        for (const key of Object.keys(this.answers)) {
            if (hidden && hidden.has(key)) {
                continue;
            }
            if (key.indexOf('repeat:') === 0) {
                const sectionId = key.slice(7);
                const sent = this._groupPayload(
                    sectionId,
                    questionVisibility?.repeats[sectionId]
                );
                if (!this._onRecordPage || sent.length) {
                    repeats[sectionId] = sent;
                }
            } else if (this._ruleTypeIndex.get(key) === 'file') {
                for (const f of this.answers[key] || []) {
                    if (f?.kind === 'stagedV1' && f.state === 'ready') {
                        fileRefs.push({
                            elementId: key,
                            fileKey: f.key
                        });
                    }
                    if (f && f.base64) {
                        files.push({
                            elementId: key,
                            name: f.name,
                            base64: f.base64
                        });
                    }
                }
            } else {
                answers[key] = this.answers[key];
            }
        }
        const meta = {
            startedAt: this._startedAt,
            submittedAt: new Date().toISOString(),
            // One key per filled-in form, kept across retries. If our answer
            // is lost in transit and the browser sends the same payload
            // again, the server recognises the repeat and returns the
            // submission it already stored instead of storing a second one
            // (FREEFORM_SPEC D15). A new key is minted only for a new form.
            submissionKey: this._submissionKey()
        };
        if (questionVisibility) {
            meta.questionVisibility = questionVisibility;
        }
        if (this._lang) {
            meta.lang = this._lang;
        }
        if (this.emailCopy?.checked) {
            meta.emailCopy = true;
        }
        // Where the click came from (DEFERRED 56): the server cuts each value
        // to its field's real length and writes it on create only.
        if (this._utm && !this.authoring && !this.preservePreview) {
            meta.utm = { ...this._utm };
        }
        if (this._recordCtx) {
            // The record this survey is about, for mapping steps. The server
            // keeps it only for the survey's object and only if the person
            // can see it; never guest (guard in _apply).
            meta.recordId = this._recordCtx;
        } else if (this._editRecordId) {
            // The explicit edit target selects update. Apex validates its
            // object and enforces the running user's access.
            meta.existingRecordId = this._editRecordId;
        }
        const payload = { answers, repeats, meta };
        // Freeform and Surveys: which calculated answers were in play (§9.3);
        // the server works the values out again. Forms send nothing (R2).
        if (this._formulaPlan && usesAnswerStore(this._editSpec?.form?.type)) {
            payload.calculated = payloadCalculated(
                this._formulaPlan,
                this._calc().results,
                hidden
            );
        }
        if (this.stagedUploads && !this.uploadPreview) {
            payload.fileRefs = fileRefs;
            if (confirmOnly) meta.confirmOnly = true;
            else meta.uploadSessionToken = this._fileUploadSession?.token;
            meta.specVersionId = this.effectiveVersionId;
        }

        if (this._onRecordPage) {
            const repeatDeletes = {};
            Object.keys(this._listDeletes).forEach((id) => {
                if ((this._listDeletes[id] || []).length) {
                    repeatDeletes[id] = [...this._listDeletes[id]];
                }
            });
            if (Object.keys(repeatDeletes).length) {
                payload.repeatDeletes = repeatDeletes;
            }
        }
        if (files.length) {
            payload.files = files;
        }
        return payload;
    }

    /** Which questions were visible when the submitted answers were collected. */
    _questionVisibility() {
        const shown = new Set();
        const repeatSections = new Set();
        for (const page of this.visiblePages) {
            for (const section of page.sections || []) {
                if (section.repeat) {
                    repeatSections.add(section.id);
                } else {
                    for (const element of section.elements || []) {
                        shown.add(element.id);
                    }
                }
            }
        }
        return {
            shown: [...shown],
            repeats: Object.fromEntries(
                [...repeatSections].map((id) => [id, []])
            )
        };
    }

    // ----- After Submit EXECUTION (settings.completion — display is
    // c/finalAfterSubmit's; navigation is ours) -----

    get completionPreview() {
        return Boolean(
            this.authoring ||
            this.preservePreview ||
            (this._inlineSpec && !this.delegateSubmit)
        );
    }

    /**
     * The setup to show and follow: the outcome this submission got, else
     * `settings.completion` itself. A preview picks again on every render, so
     * an author editing conditions sees the ending they now lead to.
     */
    get completionSetup() {
        const base = this.model?.afterSubmit || {};
        const outcomes = outcomesOf(base);
        if (!outcomes.length || !this.completed) return base;
        return (
            outcomes.find((o) => o.id === this._shownOutcomeId(base)) || base
        );
    }

    /** The same setup with the respondent's answers in its title and message
     *  (DEFERRED 80). The answers stay in this page after a submit. */
    get completionShown() {
        const setup = this.completionSetup;
        const { title, message } = setup;
        if (!readsOf(title).length && !readsOf(message).length) return setup;
        const ctx = this._ruleCtx();
        const wordsOf = (id) => this._answerInWords(id, ctx);
        return {
            ...setup,
            title: title && fillText(title, wordsOf).trim(),
            message: message && fillHtml(message, wordsOf),
            hasAnswers: true
        };
    }

    /** This form's translations of the built-in ending lines (localizeSpec
     *  writes them). One set for the form, whichever outcome shows. */
    get completionLabels() {
        return this.model?.afterSubmit?.questionLabels;
    }

    _shownOutcomeId(completion) {
        if (!this.completionPreview) return this._outcomeId;
        if (this._previewOutcome) return this._previewOutcome;
        return pickOutcome(completion, this._ruleCtx())?.id || null;
    }

    _outcomeSignature;

    /** Tells the preview stage which ending is on screen, so it can say so. */
    _sendShownOutcome() {
        if (!this.completionPreview || !this.model) return;
        const base = this.model.afterSubmit || {};
        const setup = this.completionSetup;
        const shown =
            this.completed && outcomesOf(base).length
                ? {
                      id: setup === base ? EVERYONE_ELSE : setup.id,
                      byAnswers: !this._previewOutcome
                  }
                : null;
        const signature = shown ? `${shown.id}|${shown.byAnswers}` : '';
        if (signature === (this._outcomeSignature || '')) return;
        this._outcomeSignature = signature;
        this.dispatchEvent(new CustomEvent('outcomeshown', { detail: shown }));
    }

    get completionButtonAvailable() {
        const c = this.completionSetup;
        return (
            this.completionPreview ||
            Boolean(this._completionDestination(c.buttonGoesTo, c.buttonUrl))
        );
    }

    get completionRedirectAvailable() {
        const c = this.completionSetup;
        return (
            this.completionPreview ||
            Boolean(this._completionDestination(c.redirectTo, c.redirectUrl))
        );
    }

    _completionDestination(dest, url) {
        if (dest === 'url') {
            const href = webAddress(url);
            return href ? { url: href } : null;
        }
        return (!dest || dest === 'record') && this.submittedRecordId
            ? { recordId: this.submittedRecordId }
            : null;
    }

    /** Toast & go opens the next page at once. A thank-you page never leaves
     *  by itself: people read it in their own time and press Continue. */
    _finish() {
        const c = this.completionSetup;
        if (c.mode === 'toast') this._navigate(c.redirectTo, c.redirectUrl);
    }

    handleAfterContinue(event) {
        this._cancelViewMove();
        const { goesTo, url } = event.detail || {};
        this._navigate(goesTo, url);
    }

    _navigate(dest, url) {
        if (this.completionPreview) {
            return;
        }
        const target = this._completionDestination(dest, url);
        if (target?.url) {
            window.location.assign(target.url);
        } else if (target?.recordId) {
            this[NavigationMixin.Navigate]({
                type: 'standard__recordPage',
                attributes: {
                    recordId: target.recordId,
                    actionName: 'view'
                }
            });
        }
    }

    // ----- Autofill Runtime (IMPL_PLAN_AUTOFILL_RULES §6) -----

    _guestReady = false;

    renderedCallback() {
        this._loadRecordNames();
        // A tick is for the address on screen now. Retyping an old address, or
        // showing a hidden question again, must not bring the tick back.
        if (
            this._emailCopyFor &&
            this._emailCopyTarget?.key !== this._emailCopyFor
        ) {
            this._emailCopyFor = null;
        }
        // The host can have a spec while the navigation module is still loading.
        // Signal the first real render even if it exactly matches the spinner size.
        if (
            this.delegateSubmit &&
            !this._guestReady &&
            (this.model || this.error)
        ) {
            this._guestReady = true;
            this.dispatchEvent(new CustomEvent('viewerready'));
        }
        // A language change may render a fresh surface while the save continues.
        if (this._submitting) this._lockSubmissionSurface(true);
        if (this._formulaPlan || this._helping) this._sendPreviewValues();
        this._sendShownOutcome();
        if (
            this.testing &&
            this._spot?.summary &&
            this._shownSummary !== this._spot.n
        ) {
            this._shownSummary = this._spot.n;
            [...this.template.querySelectorAll('[data-summary]')]
                .find((line) => line.dataset.summary === this._spot.id)
                ?.scrollIntoView?.({ block: 'nearest' });
        }
    }

    _lockSubmissionSurface(on) {
        const refs = this.refs;
        if (!refs?.surface) return;
        // Split Hero keeps its language chip inside the navigation component.
        // Leave the chip available while locking both panes around it.
        refs.surface.toggleAttribute('inert', on && !this.showSplitMenu);
        if (this.showSplitMenu) refs.navigation?.setPanesInert(on);
    }

    get busyCoverClass() {
        return this._submitting && this.showSplitMenu
            ? 'viewer-busy viewer-busy--split'
            : 'viewer-busy';
    }

    get surfaceBusy() {
        return this._submitting || this.isAutofillPending;
    }

    get surfaceBusyAttr() {
        return this.surfaceBusy ? 'true' : 'false';
    }

    get busyMessage() {
        if (!this._submitting) return t('Final_Run_FillingDetails');
        return this._stillSending
            ? t('Final_Run_StillSending')
            : t('Final_Run_Submitting');
    }

    get isAutofillPending() {
        return (
            this._linkLoading ||
            this._linkPlanWaiting ||
            Object.keys(this._linkLookups || {}).length > 0 ||
            (this.activeAutofillRequests || []).length > 0 ||
            (this.userAutofillPending || []).length > 0
        );
    }

    // ----- Fill from a link (DEFERRED 56, IMPL_PLAN_LINK_PREFILL §5) -----

    /** A record page that edits an existing record (rule 9). */
    _isRecordPage() {
        return Boolean(this._editRecordId) && this._editState !== 'inactive';
    }

    /** The answer is still the untouched default or link value placed on open. */
    _isStartingValue(elementId) {
        return isUntouchedStartingValue(
            this._autofillSession,
            elementId,
            this.answers
        );
    }

    /**
     * What the current link fills on this spec: `{ values, lookups }`.
     * Nothing in the Studio (authoring, preview) and nothing on a record
     * page (rule 9). Who may fill what depends only on whether the person
     * is signed in (rule 1); a site member's field names and lookup tags
     * come from the members-only plan (`linkPlan`).
     */
    _linkFill(spec) {
        const none = { values: {}, lookups: {} };
        const params = this._urlParams || {};
        if (
            !spec ||
            this.authoring ||
            this.preservePreview ||
            !Object.keys(params).length ||
            this._requiresEditRecord(spec)
        ) {
            return none;
        }
        const descriptors = linkDescriptors(spec);
        const memberPlan = this._currentMemberPlan();
        const plan = buildLinkPlan(spec, descriptors, {
            signedIn: !IS_GUEST,
            memberPlan
        });
        return linkValues(plan, params, descriptors);
    }

    /** The member plan, only when it belongs to the version on screen. */
    _currentMemberPlan() {
        const plan = this._memberLinkPlan;
        if (!plan) {
            return null;
        }
        const version = this.effectiveVersionId;
        if (plan.versionId && version && plan.versionId !== version) {
            return null;
        }
        return plan;
    }

    /**
     * The members-only link plan from the site host (`getLinkPlan`): field
     * names and lookup tags the projected spec withholds. It can arrive after
     * the form opened, so it is applied as a second pass (below).
     */
    @api
    get linkPlan() {
        return this._memberLinkPlan;
    }
    set linkPlan(value) {
        this._memberLinkPlan = value || null;
        this._applyLateLinkPlan();
    }

    /** Set by the site host while it fetches `linkPlan`: the form waits for
     *  it like any other Autofill, for at most LINK_WAIT_MS. */
    @api
    get linkPlanPending() {
        return this._linkPlanWaiting;
    }
    set linkPlanPending(value) {
        clearTimeout(this._linkPlanTimer);
        this._linkPlanWaiting = Boolean(value);
        if (this._linkPlanWaiting) {
            // eslint-disable-next-line @lwc/lwc/no-async-operation
            this._linkPlanTimer = setTimeout(() => {
                this._linkPlanWaiting = false;
            }, LINK_WAIT_MS);
        }
    }

    /**
     * A member plan that arrived after the form opened. It fills a question
     * only when that question is still unanswered and untouched, or still
     * holds its untouched AUTHOR default. It never replaces an Autofill
     * result, a person's edit (an explicit clear included), or a value a tag
     * already placed — so the same link gives the same answers whenever the
     * plan arrives (review 2, comment 2).
     */
    _applyLateLinkPlan() {
        const spec = this._editSpec;
        const session = this._autofillSession;
        if (!this.model || !session || !spec || this._isRecordPage()) {
            return;
        }
        // ids, option values and tags are the same in every language
        const link = this._linkFill(spec);
        const patch = {};
        const lookups = {};
        const fillable = (elId) => {
            if (session.touched[elId] || session.owner[elId]) {
                return false;
            }
            const current = this.answers[elId];
            if (isEmptyAnswer(current)) {
                return true;
            }
            return (
                (session.startingSource || {})[elId] === 'default' &&
                this._isStartingValue(elId)
            );
        };
        for (const [elId, v] of Object.entries(link.values)) {
            if (fillable(elId) && !sameAnswer(this.answers[elId], v)) {
                patch[elId] = v;
                session.staticDefaults[elId] = v;
                session.startingSource[elId] = 'link';
            }
        }
        for (const [elId, id] of Object.entries(link.lookups)) {
            if (fillable(elId)) {
                lookups[elId] = id;
            }
        }
        if (Object.keys(patch).length) {
            this._applyAutofillPatch(patch);
        }
        this._startLinkLookups(lookups, this._applySeq);
    }

    /**
     * Checks each link-filled lookup on the server (signed-in only) before
     * it is placed: the record must exist, be visible to this person, and
     * pass the lookup's filter judged on the answers the same link filled.
     * The form waits meanwhile (Submit off, at most LINK_WAIT_MS). A reply
     * that arrives after the PERSON changed anything on the form (that
     * lookup, or an answer its filter may read) is dropped; Autofill filling
     * other questions meanwhile is not a reason to drop it.
     */
    _startLinkLookups(lookups, seq) {
        const formId = this.effectiveFormId;
        const versionId = this.effectiveVersionId;
        if (IS_GUEST || !lookups || !formId || !versionId) {
            return;
        }
        for (const [elementId, recordId] of Object.entries(lookups)) {
            // a newer check replaces an older one for the same question
            const older = this._linkLookups[elementId];
            if (older) {
                clearTimeout(older.timer);
            }
            const gen = ++this._linkLookupGen;
            const editsBefore = this._personEdits();
            const revisionBefore =
                this._autofillSession?.editRevision?.[elementId] || 0;
            // eslint-disable-next-line @lwc/lwc/no-async-operation
            const timer = setTimeout(() => {
                this._finishLinkLookup(elementId, gen);
            }, LINK_WAIT_MS);
            this._linkLookups = {
                ...this._linkLookups,
                [elementId]: { gen, timer }
            };
            resolveLinked({
                formId,
                versionId,
                elementId,
                recordId,
                answersJson: JSON.stringify(this.answers)
            })
                .then((row) => {
                    if (!this._finishLinkLookup(elementId, gen)) return;
                    const session = this._autofillSession;
                    if (
                        !row ||
                        !row.id ||
                        seq !== this._applySeq ||
                        !this.isConnected ||
                        !session ||
                        (session.editRevision?.[elementId] || 0) !==
                            revisionBefore ||
                        !isEmptyAnswer(this.answers[elementId]) ||
                        this._personEdits() !== editsBefore
                    ) {
                        return;
                    }
                    this._lookupLabels = {
                        ...this._lookupLabels,
                        [elementId]: row.title || ''
                    };
                    this._nameRecord(row.id, row.title);
                    session.staticDefaults[elementId] = row.id;
                    session.startingSource[elementId] = 'link';
                    this._applyAutofillPatch({ [elementId]: row.id });
                    // an accepted record starts its Autofill rules like a pick
                    this._handleSourceLookupChange(elementId, row.id);
                })
                .catch(() => {
                    // unreadable, filtered out or refused: the lookup stays
                    // empty and editable
                    this._finishLinkLookup(elementId, gen);
                });
        }
    }

    /** Ends one lookup check; false when a newer check replaced it. */
    _finishLinkLookup(elementId, gen) {
        const entry = this._linkLookups[elementId];
        if (!entry || entry.gen !== gen) {
            return false;
        }
        clearTimeout(entry.timer);
        const next = { ...this._linkLookups };
        delete next[elementId];
        this._linkLookups = next;
        return true;
    }

    _cancelLinkLookups() {
        for (const entry of Object.values(this._linkLookups || {})) {
            clearTimeout(entry.timer);
        }
        this._linkLookups = {};
    }

    /**
     * How many edits the PERSON has made so far. Only a person's edits count
     * (onManualEdit); Autofill filling another question while a lookup is
     * checked must not drop the check — the signed-in person's values often
     * land in exactly that window (org-proven 2026-12-01: a snapshot of every
     * answer threw away a valid linked Account).
     */
    _personEdits() {
        const revisions = this._autofillSession?.editRevision || {};
        return Object.values(revisions).reduce((n, r) => n + (r || 0), 0);
    }

    get effectiveSubmitConfig() {
        const base = (this.model && this.model.submit) || {};
        if (this.isAutofillPending) {
            return {
                ...base,
                label: t('Final_Run_FillingDetails')
            };
        }
        return base;
    }

    get effectiveSubmitLabel() {
        if (this.isAutofillPending) {
            return t('Final_Run_FillingDetails');
        }
        return (
            (this.model && this.model.submit && this.model.submit.label) ||
            t('Final_Run_Submit')
        );
    }

    _executeLookupRulesFromAnswers() {
        if (this.isEditBlocked) return;
        if (!this._autofillSession || !this._autofillSession.rules) {
            return;
        }
        // On a record page the lookup's value came from the stored record,
        // not from the person: an OPENING fill (rule 9).
        const opening = this._isRecordPage();
        for (const rule of this._autofillSession.rules) {
            if (rule.source?.type === 'lookup' && rule.source?.elementId) {
                const val = this.answers[rule.source.elementId];
                if (val) {
                    this._handleSourceLookupChange(
                        rule.source.elementId,
                        val,
                        opening
                    );
                }
            }
        }
    }

    _handleSourceLookupChange(elementId, value, opening = false) {
        if (this.isEditBlocked) return;
        if (!this._autofillSession || !this._autofillSession.rules) {
            return;
        }
        const lookupRules = this._autofillSession.rules.filter(
            (r) =>
                r.source?.type === 'lookup' && r.source?.elementId === elementId
        );
        for (const rule of lookupRules) {
            // A rule on a polymorphic lookup (Task "Related To") reads ONE
            // object. A record of any other object means "no record" for this
            // rule: its old values are cleared and nothing is read, because LDS
            // would reject fields that belong to a different object.
            const prefix = rule.source?.keyPrefix;
            const matchesObject =
                !value || !prefix || String(value).slice(0, 3) === prefix;
            const sourceRecordId = matchesObject ? value || null : null;
            const { clearedPatch, requestIdentity } = onSourceChanged(
                this._autofillSession,
                rule.id,
                sourceRecordId,
                { opening }
            );
            if (clearedPatch && Object.keys(clearedPatch).length > 0) {
                this._applyAutofillPatch(clearedPatch);
            }
            if (requestIdentity && sourceRecordId) {
                const objectApiName = this._getLookupObjectApiName(
                    rule,
                    elementId
                );
                const fields = (rule.mappings || [])
                    .map((m) => m.from)
                    .filter(Boolean);
                if (objectApiName && fields.length > 0) {
                    this._startAutofillRequest(
                        requestIdentity,
                        objectApiName,
                        fields
                    );
                }
            }
        }
    }

    _getLookupObjectApiName(rule, elementId) {
        if (rule.source?.objectApiName) {
            return rule.source.objectApiName;
        }
        // R4 — the server-validated plan wins over anything in the spec, and is
        // the ONLY source of this on the guest host, where bindings are stripped.
        if (this._lookupObjects && this._lookupObjects[elementId]) {
            return this._lookupObjects[elementId];
        }
        if (!this.model || !this.model.pages) {
            return null;
        }
        for (const page of this.model.pages) {
            for (const sec of page.sections || []) {
                for (const el of sec.elements || []) {
                    if (el.id === elementId) {
                        return (
                            el.config?.referenceTo ||
                            el.config?.targetObject ||
                            el.lookupTargetObject ||
                            (el.binding && el.binding.object) ||
                            null
                        );
                    }
                }
            }
        }
        return null;
    }

    _startAutofillRequest(requestIdentity, objectApiName, fields) {
        const reqKey = `${requestIdentity.ruleId}_${requestIdentity.generation}`;
        for (const old of this.activeAutofillRequests) {
            if (old.ruleId === requestIdentity.ruleId) {
                this._clearAutofillTimeout(old.ruleId, old.generation);
            }
        }
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        const timerId = setTimeout(() => {
            if (isRequestCurrent(this._autofillSession, requestIdentity)) {
                this._handleAutofillTimeout(requestIdentity);
            }
        }, 10000);
        this._autofillTimers.set(reqKey, timerId);

        const requestItem = {
            key: reqKey,
            ruleId: requestIdentity.ruleId,
            recordId: requestIdentity.sourceKey,
            objectApiName,
            fields,
            generation: requestIdentity.generation,
            sessionId: requestIdentity.sessionId
        };

        this.activeAutofillRequests = [
            ...this.activeAutofillRequests.filter(
                (r) => r.ruleId !== requestIdentity.ruleId
            ),
            requestItem
        ];
    }

    _clearAutofillTimeout(ruleId, generation) {
        const reqKey = `${ruleId}_${generation}`;
        if (this._autofillTimers.has(reqKey)) {
            clearTimeout(this._autofillTimers.get(reqKey));
            this._autofillTimers.delete(reqKey);
        }
    }

    /**
     * R10 — after a builder edit, drop the viewer-side bookkeeping for requests
     * the engine just cancelled. Their results were already going to be
     * discarded (the fingerprint moved), but the pending entry kept Submit
     * showing "Finishing Autofill…" until the 10s timer fired, and that timer
     * then raised a fetch error for a rule the author may have just deleted.
     */
    _dropCancelledAutofillRequests() {
        const cancelled = this._autofillSession?.lastCancelledRuleIds || [];
        if (!cancelled.length) {
            return;
        }
        const gone = new Set(cancelled);
        for (const req of this.activeAutofillRequests) {
            if (gone.has(req.ruleId)) {
                this._clearAutofillTimeout(req.ruleId, req.generation);
            }
        }
        this.activeAutofillRequests = this.activeAutofillRequests.filter(
            (r) => !gone.has(r.ruleId)
        );
        for (const req of this.userAutofillPending) {
            if (gone.has(req.ruleId)) {
                this._clearAutofillTimeout(req.ruleId, req.generation);
            }
        }
        this.userAutofillPending = this.userAutofillPending.filter(
            (r) => !gone.has(r.ruleId)
        );
    }

    _handleAutofillTimeout(identity) {
        this._clearAutofillTimeout(identity.ruleId, identity.generation);
        this.activeAutofillRequests = this.activeAutofillRequests.filter(
            (r) =>
                !(
                    r.ruleId === identity.ruleId &&
                    r.generation === identity.generation
                )
        );
        if (this._autofillSession) {
            onRequestFailure(this._autofillSession, identity, 'timeout');
        }
        this._autofillError = t('Final_Run_AutofillFailed');
    }

    handleAutofillRecordSuccess(event) {
        const { ruleId, recordId, generation, sessionId, values } =
            event.detail;
        const identity = {
            sessionId,
            specVersionId: this._autofillSession?.specVersionId,
            rulesFingerprint: this._autofillSession?.rulesFingerprint,
            ruleId,
            generation,
            sourceKey: recordId
        };
        if (!isRequestCurrent(this._autofillSession, identity)) return;
        this._clearAutofillTimeout(ruleId, generation);
        this.activeAutofillRequests = this.activeAutofillRequests.filter(
            (r) => !(r.ruleId === ruleId && r.generation === generation)
        );
        const res = onResult(
            this._autofillSession,
            identity,
            values,
            this.answers,
            false
        );
        if (res.applied && res.patch && Object.keys(res.patch).length > 0) {
            this._applyAutofillPatch(res.patch);
        }
    }

    handleAutofillRecordError(event) {
        const { ruleId, recordId, generation, sessionId } = event.detail;
        const identity = {
            sessionId,
            specVersionId: this._autofillSession?.specVersionId,
            rulesFingerprint: this._autofillSession?.rulesFingerprint,
            ruleId,
            generation,
            sourceKey: recordId
        };
        if (!isRequestCurrent(this._autofillSession, identity)) return;
        this._clearAutofillTimeout(ruleId, generation);
        this.activeAutofillRequests = this.activeAutofillRequests.filter(
            (r) => !(r.ruleId === ruleId && r.generation === generation)
        );
        if (this._autofillSession) {
            onRequestFailure(this._autofillSession, identity, 'failed');
        }
        this._autofillError = t('Final_Run_AutofillFailed');
    }

    _applyAutofillPatch(patch) {
        const current = this.visiblePages[this.pageIndex];
        const key = current ? current.revealKey : undefined;
        this._answers = { ...this.answers, ...patch };
        const pages = this.visiblePages;
        const at =
            key !== undefined
                ? pages.findIndex((p) => p.revealKey === key)
                : -1;
        if (at >= 0) {
            this.pageIndex = at;
        } else if (this.pageIndex > pages.length - 1) {
            this.pageIndex = Math.max(pages.length - 1, 0);
        }
    }
}
