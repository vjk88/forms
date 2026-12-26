import uploadRequest from '@salesforce/apex/FinalGuestController.uploadRequest';
import { LightningElement, api, wire } from 'lwc';
import { CurrentPageReference } from 'lightning/navigation';
import getGuestRuntimeSpec from '@salesforce/apex/FinalGuestController.getGuestRuntimeSpecForLangs';
import getGuestAutofillContext from '@salesforce/apex/FinalGuestController.getGuestAutofillContext';
import submitGuest from '@salesforce/apex/FinalGuestController.submitGuest';
import resolveLinkName from '@salesforce/apex/FinalGuestController.resolveLinkName';
import guestTicket from '@salesforce/apex/FinalGuestController.guestTicket';
import getLookupPlan from '@salesforce/apex/FinalAutofillController.getLookupPlan';
import getLinkPlan from '@salesforce/apex/FinalAutofillController.getLinkPlan';
import isGuest from '@salesforce/user/isGuest';
import { t } from 'c/finalTranslate';
import { submissionFailure } from 'c/finalSubmitFeedback';
import { solveTicket } from 'c/finalProofOfWork';

/** The server refuses a submit whose ticket is younger than this. The wait is
 *  measured on the monotonic clock from the moment the ticket ARRIVED, so a
 *  wrong device clock cannot shorten or stretch it (the server's own clock
 *  does the real check). */
const MIN_TICKET_AGE_MS = 2000;
const BOT_PREFIX = 'FINAL_BOT:';
/** After a submit the website frame never shrinks below this (or below the
 *  form's own height, if that was smaller), so the page under it barely moves
 *  when the short thank-you replaces a long form. */
const THANKS_FLOOR_PX = 600;

function monotonicNow() {
    return typeof performance !== 'undefined' && performance.now
        ? performance.now()
        : Date.now();
}

function wait(ms) {
    // eslint-disable-next-line @lwc/lwc/no-async-operation
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/** The FINAL_BOT:* code in an Apex error, or null (a network failure, or a
 *  message meant for the respondent). Never shown as text. */
function botCode(error) {
    const message = error && error.body && error.body.message;
    return typeof message === 'string' && message.startsWith(BOT_PREFIX)
        ? message
        : null;
}

/**
 * finalGuestHost — the guest-site page component (Phase A2).
 *
 * The ONLY thing that touches the guest Apex family. It fetches the projected
 * spec from FinalGuestController and feeds it to the EXISTING
 * c-final-form-viewer via the `spec` @api — no fork of the viewer, no guest
 * code inside the viewer. The viewer renders and, on submit, emits
 * `submitrequest` (delegateSubmit); the host calls `submitGuest` and resolves
 * it back through the viewer's completeSubmit/failSubmit API.
 *
 * Placed on an LWR Experience Cloud page. `formId` comes from the Experience
 * Builder property or a legacy URL ID. An explicit ID wins over a link name.
 * An Error page host handles only a single segment below its configured path.
 * A gate failure renders a standalone
 * "not available" message and the viewer never mounts.
 */
export default class FinalGuestHost extends LightningElement {
    @api autoHeightEmbed = false;

    get contentSized() {
        return (
            this.autoHeightEmbed &&
            window.parent !== window &&
            typeof ResizeObserver !== 'undefined'
        );
    }

    get rootClass() {
        return this.contentSized
            ? 'guest-root guest-root--sized'
            : 'guest-root';
    }

    /** Experience Builder property (fallback when no URL param is present). */
    _configuredFormId;
    @api get formId() {
        return this._configuredFormId;
    }
    set formId(value) {
        this._configuredFormId = value;
        if (this.isConnected) this._load();
    }

    spec;
    error;
    /** SO-4: record-context verdicts + author-opted prefill (from the ?c__rt=
     *  link token, resolved server-side) fed into the viewer. */
    recordContext;
    versionId;
    /** R4: authenticated Autofill plan (source object/field names), fetched
     *  only for a logged-in respondent — never for an anonymous one. */
    autofillPlan;
    /** DEFERRED 56: the members-only link plan, and whether it's on its way. */
    linkPlan;
    linkPlanPending = false;
    // Set ONLY on an LWR Error page. Unrelated URLs keep the Invalid Page notice.
    @api linkPagePath;
    invalidPage = false;
    _urlFormId;
    _resolvedFormId;
    _linkName;
    /** The page state as the wire gave it (link parameters included). */
    _pageState;
    _token;
    _langParam;
    _loadedKey;
    _loadGen = 0;
    _reloadedForVersion = false;
    /** The guest bot-check ticket and its puzzle: { ticket, receivedAt (the
     *  monotonic clock), controller, promise }. See _startTicket. */
    _entry;
    /** The one submit sequence in flight, or null. */
    _activeSend = null;

    /** The live ticket string, handed to the viewer so address search can
     *  prove the page is real. `_entry` is a class field, so reassigning it
     *  (a refreshed ticket) re-renders and the viewer sees the new text. */
    get uploadContextVersion() {
        return this._loadGen;
    }

    get currentTicket() {
        return this._entry?.ticket || null;
    }

    @wire(CurrentPageReference)
    wiredPageRef(ref) {
        if (!ref) return;
        this._pageState = ref.state || {};
        this._load();
    }

    async handleUploadRequest(event) {
        const { operation, resolve, reject } = event.detail;
        try {
            resolve(await this._runUpload(operation, this._loadGen));
        } catch (error) {
            // a bot code is NEVER shown raw (see _failureFor)
            reject(
                botCode(error)
                    ? new Error(t('Final_Run_UploadUnavailable'))
                    : error
            );
        }
    }

    /** Send one upload step. Starting an upload proves the page ticket like a
     *  submit does, so an EXPIRED one is renewed and the start is sent ONCE
     *  more. Without that, a file question first reached after two hours could
     *  never take a file: its Retry sent the same dead ticket. */
    async _runUpload(operation, gen, renewed = false) {
        const assertCurrent = () => {
            if (gen !== this._loadGen)
                throw new Error(t('Final_Run_UploadUnavailable'));
        };
        const request = { ...operation };
        const starting = request.action === 'create' && isGuest;
        const entry = this._entry;
        if (starting) {
            if (!entry) throw new Error(t('Final_Run_UploadUnavailable'));
            request.ticket = entry.ticket;
            request.nonce = await this._nonceFor(entry);
            await this._waitForTicketAge(entry);
        }
        assertCurrent();
        let result;
        try {
            result = await uploadRequest({
                requestJson: JSON.stringify(request)
            });
        } catch (error) {
            assertCurrent();
            if (
                !starting ||
                renewed ||
                botCode(error) !== BOT_PREFIX + 'EXPIRED'
            )
                throw error;
            await this._renewTicket(entry, gen);
            return this._runUpload(operation, gen, true);
        }
        assertCurrent();
        return result;
    }

    // ----- redraw a form wiped from the page -----
    // Seen live (2026-12-19): with a password-manager extension installed, a
    // form loaded in a background tab came back as an empty wrapper. The
    // extension's own element crashed inside the site's sandbox while the form
    // drew, and the form's element was dropped. Rebuilding the form recovers.
    // Only that exact state is detected: the form is loaded, nothing else
    // replaced it, yet its element is missing.
    _redrawing = false;
    _redrawn = false;
    offerReload = false;

    get mounted() {
        return !this._redrawing;
    }

    get tryAgainLabel() {
        return t('Final_Run_TryAgain');
    }

    handleReload() {
        window.location.reload();
    }

    _onVisibility = () => {
        if (document.visibilityState !== 'hidden') this._checkViewer();
    };

    _checkViewer() {
        const root = this.refs?.root;
        if (
            !this.isConnected ||
            !root ||
            !this.spec ||
            this.error ||
            this._redrawing ||
            root.querySelector('c-final-form-viewer')
        )
            return;
        const giveUp = this._redrawn;
        this._redrawn = true;
        // The whole root is swapped out: patching inside it would try to
        // remove the viewer element that is already gone.
        this._redrawing = true;
        const generation = this._loadGen;
        // A later task, so the empty render lands before the root returns.
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        setTimeout(() => {
            if (generation !== this._loadGen) return;
            if (giveUp) {
                // Wiped again: say so instead of leaving an empty page.
                this._dropTicket();
                this.spec = undefined;
                this.error = t('Final_Run_FormCouldNotLoad');
                this.offerReload = true;
            }
            this._redrawing = false;
        }, 0);
    }

    connectedCallback() {
        document.addEventListener('visibilitychange', this._onVisibility);
        this._load();
        // A page the platform kept alive across a tab switch comes back with
        // its puzzle cancelled; start it again (same ticket, same age).
        if (this._entry && this._entry.controller.signal.aborted) {
            this._solveEntry(this._entry);
        }
    }

    // ----- iframe embed height bridge (A4) -----

    renderedCallback() {
        this._checkViewer();
        if (typeof ResizeObserver === 'undefined' || window.parent === window) {
            return;
        }
        const root = this.refs.root;
        if (!root) {
            return;
        }
        if (!this._ro) {
            this._ro = new ResizeObserver(() => this._scheduleHeight());
        }
        if (this._observedRoot !== root) {
            // A redraw replaces the root element.
            if (this._observedRoot) this._ro.unobserve(this._observedRoot);
            this._observedRoot = root;
            this._ro.observe(root, { box: 'border-box' });
        }
        // A ready form or closed notice can occupy exactly the loading box.
        this._scheduleHeight();
    }

    disconnectedCallback() {
        document.removeEventListener('visibilitychange', this._onVisibility);
        if (this._entry) {
            this._entry.controller.abort();
        }
        if (this._ro) {
            this._ro.disconnect();
            this._ro = null;
            this._observedRoot = null;
        }
        this._resetHeight();
    }

    _resetHeight() {
        if (this._heightFrame !== undefined) {
            cancelAnimationFrame(this._heightFrame);
            this._heightFrame = undefined;
        }
        this._lastHeight = undefined;
    }

    _viewerReady = false;
    /** The smallest height reported to the website; see THANKS_FLOOR_PX. */
    _heightFloor = 0;
    /** Open floating lists (lookup, address): their page bottoms, from the
     *  controls' `floatextent` trackers (c/finalViewDestination). */
    _floats = new Set();

    handleFloatExtent(event) {
        const extent = event.detail;
        if (!extent || typeof extent.bottom !== 'number') return;
        this._floats.add(extent);
        this._scheduleHeight();
    }

    /** How far below the form's top the lowest open list reaches, or 0. */
    _floatReach(rootTop) {
        let reach = 0;
        const pageTop = rootTop + (window.scrollY || 0);
        for (const extent of this._floats) {
            if (extent.gone || !extent.bottom) {
                this._floats.delete(extent);
            } else {
                // a little room so the list's shadow is not cut off
                reach = Math.max(reach, Math.ceil(extent.bottom - pageTop) + 8);
            }
        }
        return reach;
    }

    handleViewerReady() {
        if (!this.spec) return;
        this._viewerReady = true;
        this._scheduleHeight();
    }

    _scheduleHeight() {
        if (
            !this.isConnected ||
            !this._ro ||
            (!this._viewerReady && !this.error) ||
            this._heightFrame !== undefined
        )
            return;
        const generation = this._loadGen;
        // A single read after the children's render, even on a burst of resizes.
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        this._heightFrame = requestAnimationFrame(() => {
            if (generation !== this._loadGen || !this.isConnected) return;
            this._heightFrame = undefined;
            this._postHeight();
        });
    }

    handleViewScroll(event) {
        const top = event.detail?.top;
        if (
            this.isConnected &&
            this.contentSized &&
            this._viewerReady &&
            event.target === this.refs.viewer &&
            Number.isFinite(top)
        ) {
            this._postHeight(top, event.detail.extent);
        }
    }

    // Measure once. A new height always precedes the requested offset, even
    // when the observer callback for this render hasn't fired yet.
    _postHeight(viewportTop, extent) {
        const root = this.refs.root;
        if (!root) {
            return;
        }
        // Measure the form's natural height, without the stretch below.
        root.style.removeProperty('--c-embed-min-h');
        const box = root.getBoundingClientRect();
        const measured = Math.ceil(box.height);
        if (!Number.isFinite(measured) || measured < 0) return;
        if (measured === 0 || box.width === 0) {
            // Reopening a hidden container needs a fresh report at the same size.
            this._lastHeight = undefined;
            return;
        }
        const height = Math.max(
            measured,
            this._heightFloor,
            this._floatReach(box.top)
        );
        if (height > measured) {
            // The form's own background fills the extra space.
            root.style.setProperty('--c-embed-min-h', `${height}px`);
        }
        if (height !== this._lastHeight) {
            this._lastHeight = height;
            window.parent.postMessage(
                { type: 'finalforms:height', height },
                '*'
            );
        }
        if (Number.isFinite(viewportTop) && Number.isFinite(box.top)) {
            const top = Math.min(
                height - 1,
                Math.max(0, Math.round(viewportTop - box.top))
            );
            window.parent.postMessage(
                {
                    type: 'finalforms:scrollto',
                    top,
                    ...(Number.isSafeInteger(extent) && extent > 0
                        ? { extent: Math.min(height - top, extent) }
                        : {})
                },
                '*'
            );
        }
    }

    get loadingText() {
        return t('Final_Run_LoadingForm');
    }

    /** The visitor's languages in order of preference: the link's `lang`,
     *  then the browser's. Only the closed message is chosen from them on the
     *  server; the viewer picks its own language for the form itself. */
    _languageCandidates() {
        const browser =
            typeof navigator === 'undefined'
                ? []
                : navigator.languages || [navigator.language];
        return [this._langParam, ...browser].filter(Boolean);
    }

    get effectiveFormId() {
        if (this.invalidPage) return null;
        if (this._urlFormId) return this._urlFormId;
        return this._linkName != null ? this._resolvedFormId : this.formId;
    }

    // Error views can omit the original query from the page reference. Read
    // the address too, including on first render before the wire is ready.
    _readAddress() {
        const state = this._pageState || {};
        const query = new URLSearchParams(window.location.search);
        const param = (key) => state[key] ?? query.get(key);
        this._urlFormId = param('c__formId') || param('formId');
        this._token = param('c__rt') || param('rt');
        this._langParam = param('c__lang') || param('lang');
        this.invalidPage = false;
        let name = param('f');
        if (this.linkPagePath) {
            // Typed by hand in Experience Builder: `form`, `/form/` and the
            // full address all mean the same page.
            const page = this.linkPagePath
                .trim()
                .replace(/^https?:\/\/[^/]*/i, '')
                .replace(/^\/+|\/+$/g, '');
            const prefix = page ? '/' + page.toLowerCase() + '/' : '/';
            const path = window.location.pathname.replace(/\/$/, '');
            name = path.toLowerCase().startsWith(prefix)
                ? path.slice(prefix.length)
                : '';
            this.invalidPage = !name || name.includes('/');
        }
        // Names are stored lowercase; a hand-typed link may carry capitals.
        this._linkName =
            this._urlFormId || name == null ? null : String(name).toLowerCase();
    }

    /**
     * DEFERRED 56: does the link carry anything a question could take? The
     * host's own parameters (form, personal-link token, language) and the
     * utm_* tracking values never fill a question, so a link with only those
     * skips the members-only plan: no Apex call, and Submit isn't held for
     * it (independent review, finding 3).
     */
    _linkCarriesValues() {
        const own = new Set(['formid', 'rt', 'lang', 'f']);
        const keys = new Set(Object.keys(this._pageState || {}));
        try {
            const search = window.location && window.location.search;
            if (search) {
                new URLSearchParams(search).forEach((v, k) => keys.add(k));
            }
        } catch {
            // no readable location: the page state alone decides
        }
        for (const raw of keys) {
            let key = String(raw).toLowerCase();
            if (key.startsWith('c__')) key = key.slice(3);
            if (key && !own.has(key) && !key.startsWith('utm_')) {
                return true;
            }
        }
        return false;
    }

    /**
     * DEFERRED 56: the members-only link plan (field names, lookup tags).
     * `isGuest` only ROUTES; getLinkPlan refuses an anonymous caller on the
     * server regardless. A failure just means the link fills by tag only.
     */
    async _fetchLinkPlan(formId, gen) {
        this.linkPlanPending = true;
        try {
            const plan = await getLinkPlan({
                formId,
                versionId: this.versionId
            });
            if (this._loadGen === gen) {
                this.linkPlan = plan || undefined;
            }
        } catch {
            if (this._loadGen === gen) {
                this.linkPlan = undefined;
            }
        } finally {
            if (this._loadGen === gen) {
                this.linkPlanPending = false;
            }
        }
    }

    async _load() {
        this._readAddress();
        const name = this._linkName;
        const token = this._token;
        let formId = name == null ? this.effectiveFormId : null;
        const loadKey = JSON.stringify([
            formId,
            name,
            token,
            this._langParam,
            this.invalidPage
        ]);
        if (
            (!formId && name == null && !this._pageState) ||
            loadKey === this._loadedKey
        ) {
            return;
        }
        this._loadedKey = loadKey;
        this._resolvedFormId = null;
        const currentGen = ++this._loadGen;
        this._viewerReady = false;
        this._redrawing = false;
        this._redrawn = false;
        this.offerReload = false;
        this._heightFloor = 0;
        this._floats.clear();
        this._resetHeight();
        // Anything started for the previous form / respondent is dead: its
        // puzzle stops and its submit sequence (if any) is released.
        this._dropTicket();
        this._activeSend = null;

        // R7 — tear the previous respondent's session down BEFORE awaiting
        // anything. The generation guard alone only discards late RESULTS; the
        // old spec and recordContext stayed bound to the viewer for the whole
        // round trip, so token B could seed its session from token A's values,
        // and that stale viewer remained submittable during the gap. Clearing
        // the spec also drops the form until the new one arrives, which is what
        // makes submission unavailable across the transition. An empty or
        // unavailable new context therefore cannot leave A's values behind:
        // there is nothing left to retain.
        this.spec = undefined;
        this.recordContext = undefined;
        this.versionId = undefined;
        this.autofillPlan = undefined;
        this.linkPlan = undefined;
        this.linkPlanPending = false;
        this.error = undefined;

        if (this.invalidPage) return;
        if (name != null) {
            try {
                formId = await resolveLinkName({ name });
            } catch {
                formId = null;
            }
            if (this._loadGen !== currentGen) return;
            if (!formId) {
                this.error = t('Final_Run_FormUnavailable');
                return;
            }
            this._resolvedFormId = formId;
        }
        if (!formId) {
            const preview =
                /\.(?:live-)?preview\.salesforce-experience\.com$/i.test(
                    window.location.hostname
                );
            this.error = preview
                ? 'Set Form Id in the component properties, or open the published page with a formId URL parameter.'
                : t('Final_Run_IncompleteFormLink');
            return;
        }

        try {
            const runtimeRes = await getGuestRuntimeSpec({
                formId,
                langs: this._languageCandidates()
            });
            if (this._loadGen !== currentGen) {
                return;
            }
            if (runtimeRes && runtimeRes.closed) {
                this.spec = undefined;
                this.error =
                    runtimeRes.closedMessage || t('Final_Run_FormClosed');
                return;
            }
            this.versionId = runtimeRes.versionId;
            // Guest bot check: keep the ticket that rode with the spec and
            // start its puzzle right away, while the person fills the form in.
            this._startTicket(runtimeRes.ticket);
            this.spec =
                typeof runtimeRes.spec === 'string'
                    ? JSON.parse(runtimeRes.spec)
                    : runtimeRes.spec;
            this.error = undefined;

            // DEFERRED 56: a signed-in member's link may fill by field name
            // and fill lookups, which the projected spec withholds. Started
            // without awaiting: the viewer is already up and waits for it
            // (Submit off, at most 10s) via `link-plan-pending`.
            if (!isGuest && this._linkCarriesValues()) {
                this._fetchLinkPlan(formId, currentGen);
            }

            // R4 — a LOGGED-IN respondent can be sitting on this public host,
            // and they read source records through LDS with their own access.
            // The projected spec deliberately withholds source object/field API
            // names from anonymous clients, so without this the customer's
            // lookup rules had destination ids only and never executed.
            // `isGuest` only ROUTES; the endpoint re-checks identity server-side
            // and refuses an anonymous caller regardless of this flag.
            if (!isGuest) {
                try {
                    const plan = await getLookupPlan({
                        formId,
                        versionId: this.versionId
                    });
                    if (this._loadGen !== currentGen) {
                        return;
                    }
                    this.autofillPlan = plan || undefined;
                } catch {
                    // A missing plan must not block the form: every destination
                    // stays manually editable and normal validation still runs.
                    if (this._loadGen === currentGen) {
                        this.autofillPlan = undefined;
                    }
                }
            }

            if (token) {
                try {
                    const ctx = await getGuestAutofillContext({
                        formId,
                        versionId: this.versionId,
                        token
                    });
                    if (this._loadGen !== currentGen) {
                        return;
                    }
                    if (
                        ctx &&
                        ctx.status === 'versionChanged' &&
                        !this._reloadedForVersion
                    ) {
                        this._reloadedForVersion = true;
                        this._loadedKey = null;
                        this._load();
                        return;
                    }
                    this.recordContext = ctx || undefined;
                } catch {
                    if (this._loadGen === currentGen) {
                        this.recordContext = undefined;
                    }
                }
            } else {
                this.recordContext = undefined;
            }
        } catch (e) {
            if (this._loadGen !== currentGen) {
                return;
            }
            this.spec = undefined;
            this.error =
                (e && e.body && e.body.message) ||
                t('Final_Run_FormUnavailable');
        }
    }

    /** Honeypot (A3): render the bait field only when the form opts in. */
    get showHoneypot() {
        return Boolean(
            this.spec &&
            this.spec.settings &&
            this.spec.settings.spamProtection === 'honeypot'
        );
    }

    // ----- guest bot check: ticket, puzzle, minimum age -----

    /** Forget the current ticket and stop its puzzle. */
    _dropTicket() {
        if (this._entry) {
            this._entry.controller.abort();
        }
        this._entry = undefined;
    }

    /** Adopt a ticket (null/empty = none) and start solving it. The monotonic
     *  clock is read at receipt for the 2 s minimum age. */
    _startTicket(ticket) {
        this._dropTicket();
        if (!ticket) {
            return undefined;
        }
        const entry = { ticket, receivedAt: monotonicNow() };
        this._entry = entry;
        this._solveEntry(entry);
        return entry;
    }

    /** (Re)start the puzzle for an entry; its promise resolves with the nonce.
     *  A rejection nobody awaits yet (a cancel, or an unreadable ticket) is
     *  swallowed here and surfaces to whoever awaits entry.promise later. */
    _solveEntry(entry) {
        entry.controller = new AbortController();
        entry.promise = solveTicket(entry.ticket, {
            signal: entry.controller.signal
        });
        entry.promise.catch(() => {});
        return entry.promise;
    }

    /** The puzzle's nonce for an entry, restarting it if it was cancelled
     *  (a disconnect) or had failed. */
    _nonceFor(entry) {
        if (!entry.promise || entry.controller.signal.aborted) {
            this._solveEntry(entry);
        }
        return entry.promise;
    }

    /** Wait out whatever is left of the 2 s minimum ticket age. */
    async _waitForTicketAge(entry) {
        const left = MIN_TICKET_AGE_MS - (monotonicNow() - entry.receivedAt);
        if (left > 0) {
            await wait(left);
        }
    }

    /** Fetch a brand-new ticket (expiry, or a server that sent none) and start
     *  its puzzle. */
    async _refreshTicket(formId, gen) {
        const ticket = await guestTicket({ formId });
        if (this._loadGen !== gen) {
            return null;
        }
        return this._startTicket(ticket);
    }

    /** Replace this expired ticket, once however many uploads ask: the first
     *  asks the server, the rest wait for it or find it already replaced. A
     *  failed renewal is forgotten, so Retry can ask again. */
    _renewTicket(entry, gen) {
        if (this._entry !== entry) return undefined;
        if (!entry.renewal) {
            entry.renewal = this._refreshTicket(
                this.effectiveFormId,
                gen
            ).finally(() => {
                entry.renewal = undefined;
            });
        }
        return entry.renewal;
    }

    // ----- submit -----

    /**
     * One submit sequence at a time: solve (usually long done), wait out the
     * minimum ticket age, send with meta.tk / meta.pow. An EXPIRED ticket is
     * refreshed and the SAME payload (same submissionKey, version, link)
     * is sent once more. Nothing is resent after a network failure, and
     * the load generation is rechecked after every await so a late result can
     * never touch another respondent's viewer.
     */
    async handleSubmitRequest(event) {
        if (this._activeSend) {
            return; // the viewer already holds the one-click guard; belt and braces
        }
        const send = {};
        this._activeSend = send;
        const gen = this._loadGen;
        const viewer = this.refs.viewer;
        const formId = this.effectiveFormId;
        const payload = (event.detail && event.detail.payload) || {};
        // Merge the honeypot value into meta.hp — the viewer builds the payload
        // and knows nothing of the bait; the host owns it (server checks it).
        const hpField = this.refs.honeypot;
        const baseMeta = {
            ...(payload.meta || {}),
            hp: hpField ? hpField.value : '',
            ...(this.versionId ? { specVersionId: this.versionId } : {}),
            // SO-4: the link token rides meta.rt (same channel as hp); the
            // server re-validates it and stamps the record ref from the
            // TOKEN, never a raw client recordId.
            ...(this._token ? { rt: this._token } : {})
        };
        const live = () => this._loadGen === gen && this._activeSend === send;
        const fail = (message, options) => {
            if (live() && viewer) {
                if (options) {
                    viewer.failSubmit(message, options);
                } else {
                    viewer.failSubmit(message);
                }
            }
        };

        try {
            let refreshed = false;
            for (;;) {
                let entry = this._entry;
                if (!entry) {
                    // no ticket (an older server, or a refresh that never
                    // landed): ask for one once, then carry on as normal
                    // eslint-disable-next-line no-await-in-loop
                    entry = await this._refreshTicket(formId, gen);
                    if (!live()) {
                        return;
                    }
                    if (!entry) {
                        // never leave Submit spinning: no ticket, no send
                        fail(t('Final_Run_SaveFailed'));
                        return;
                    }
                }
                // eslint-disable-next-line no-await-in-loop
                const nonce = await this._nonceFor(entry);
                if (!live()) {
                    return;
                }
                // eslint-disable-next-line no-await-in-loop
                await this._waitForTicketAge(entry);
                if (!live()) {
                    return;
                }
                let result;
                try {
                    // eslint-disable-next-line no-await-in-loop
                    result = await submitGuest({
                        formId,
                        payloadJson: JSON.stringify({
                            ...payload,
                            meta: { ...baseMeta, tk: entry.ticket, pow: nonce }
                        })
                    });
                } catch (e) {
                    if (!live()) {
                        return;
                    }
                    const code = botCode(e);
                    if (code === BOT_PREFIX + 'EXPIRED' && !refreshed) {
                        refreshed = true;
                        try {
                            // eslint-disable-next-line no-await-in-loop
                            await this._refreshTicket(formId, gen);
                        } catch (refreshError) {
                            // a form that closed or filled up meanwhile says
                            // so (the server's own message), not "try again"
                            fail(
                                ...this._failureFor(
                                    refreshError,
                                    botCode(refreshError)
                                )
                            );
                            return;
                        }
                        if (!live()) {
                            return;
                        }
                        continue; // resend ONCE with a fresh ticket
                    }
                    fail(...this._failureFor(e, code));
                    return;
                }
                if (live() && viewer) {
                    if (result && result.success === false) {
                        // The server refused (nothing saved, ticket unspent):
                        // never the thank-you. Answers stay, the list by
                        // Submit names what to fix (DEFERRED #68).
                        viewer.failSubmit(null, {
                            errors: result.errors || []
                        });
                    } else if (result?.success === true) {
                        this._heightFloor = Math.min(
                            THANKS_FLOOR_PX,
                            this._lastHeight || 0
                        );
                        viewer.completeSubmit();
                    } else {
                        // An HTTP failure can resolve without an Apex result.
                        viewer.failSubmit(t('Final_Run_SaveFailed'));
                    }
                }
                return;
            }
        } catch {
            // the puzzle itself failed (never a give-up timer: only a real
            // error or a cancel lands here); answers stay on screen
            fail(t('Final_Run_SaveFailed'));
        } finally {
            if (this._activeSend === send) {
                this._activeSend = null;
            }
        }
    }

    /** [message, options] for the viewer after a refused/failed submit. A bot
     *  code is NEVER shown raw: each maps to respondent wording. */
    _failureFor(error, code) {
        switch (code) {
            case BOT_PREFIX + 'TOO_FAST':
                return [t('Final_Run_TooFast')];
            case BOT_PREFIX + 'USED':
                // this page's response is already in; answers stay on screen
                // but Submit is off for the rest of the visit
                return [t('Final_Run_AlreadySent'), { locked: true }];
            case null:
                return [submissionFailure(error)];
            default:
                // INVALID, PROOF, a second EXPIRED, or a code from a newer server
                return [t('Final_Run_SaveFailed')];
        }
    }
}
