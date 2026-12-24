/**
 * FinalGuestController — the guest delivery family for the final* viewer
 * (Phase A, slice A1). The ONLY Apex a public/guest site profile is granted.
 *
 * Runs `without sharing` so an unauthenticated visitor can read a published
 * form and file a response — but EVERY method opens with the same HARD GATE
 * (legacy FormViewerGuest pattern, proven): the form must exist, be
 * `Status__c = 'Published'`, AND have `Is_Public__c` checked,
 * with an active version carrying a spec. Any failure returns ONE generic
 * message — never which gate failed (RUNTIME_NOTES: no gate oracle).
 *
 * Two guarantees beyond the gate:
 *  - DELIVERY IS A PROJECTION. getGuestSpec strips binding field API names, the
 *    target/child object names, and prefill config server-side before the spec
 *    ever reaches the browser — a guest never learns the schema behind the form.
 *  - SUBMIT IS SPEC-BOUND. submitGuest runs the shared FinalSubmitService in
 *    GUEST posture: the published spec IS the allow-list, so a crafted payload
 *    can't name an object or field; the insert is system-mode; guests never
 *    update (a saveMode='update' spec is refused).
 *
 * Availability windows (status/opensAt/closesAt) + honeypot spam check are
 * enforced here (A3). Invisible bot checks (FinalGuestTicket): every submit
 * must carry a signed load ticket (meta.tk) with its proof-of-work nonce
 * (meta.pow), old enough and not already used by a saved submit. These are
 * friction, not a rate limiter: Apex cannot see a guest's IP, so there is no
 * per-visitor limit. Refusals use the stable FINAL_BOT:* codes.
 */
public without sharing class FinalGuestController {
    private static final String UNAVAILABLE = 'This form is not available.';

    // BEGIN RUNTIME_LABEL_NAMES
    // The Custom Labels the respondent runtime reads (labels/
    // CustomLabels.labels-meta.xml). A jest test keeps this list in sync with
    // the metadata file and c/finalTranslate/defaults.js.
    @TestVisible
    private static final List<String> RUNTIME_LABEL_NAMES = new List<String>{
        'Final_Run_Submit',
        'Final_Run_Next',
        'Final_Run_Back',
        'Final_Run_Continue',
        'Final_Run_Submitting',
        'Final_Run_Retry',
        'Final_Run_TryAgain',
        'Final_Run_Cancel',
        'Final_Run_Delete',
        'Final_Run_Undo',
        'Final_Run_Required',
        'Final_Run_Logo',
        'Final_Run_PageOf',
        'Final_Run_StepOf',
        'Final_Run_StepN',
        'Final_Run_Pages',
        'Final_Run_FormPages',
        'Final_Run_FormSteps',
        'Final_Run_FormProgress',
        'Final_Run_Consent',
        'Final_Run_PressCtrlEnter',
        'Final_Run_PressReturn',
        'Final_Run_ExpandCollapse',
        'Final_Run_LoadingForm',
        'Final_Run_NoQuestionsApply',
        'Final_Run_LoadingRecord',
        'Final_Run_FillingDetails',
        'Final_Run_FormCouldNotLoad',
        'Final_Run_FormUnavailable',
        'Final_Run_IncompleteFormLink',
        'Final_Run_FormClosed',
        'Final_Run_UnsupportedSpec',
        'Final_Run_WrongPageCreate',
        'Final_Run_WrongPageEdit',
        'Final_Run_SurveyNeedsRecord',
        'Final_Run_EditNeedsRecord',
        'Final_Run_RecordLoadFailed',
        'Final_Run_AutofillFailed',
        'Final_Run_SaveFailed',
        'Final_Run_AnswersRejected',
        'Final_Run_AnswerRejected',
        'Final_Run_CheckSelection',
        'Final_Run_FixFieldsContinueOne',
        'Final_Run_FixFieldsContinueMany',
        'Final_Run_FixFieldsSubmitOne',
        'Final_Run_FixFieldsSubmitMany',
        'Final_Run_AndMore',
        'Final_Run_EntryN',
        'Final_Run_NameColon',
        'Final_Run_EmailFormat',
        'Final_Run_ValueNotValid',
        'Final_Run_PleaseAnswer',
        'Final_Run_MinEntriesOne',
        'Final_Run_MinEntriesMany',
        'Final_Run_Success',
        'Final_Run_ThankYou',
        'Final_Run_Redirecting',
        'Final_Run_RedirectIn',
        'Final_Run_RecordNoun',
        'Final_Run_PluralOf',
        'Final_Run_ListNoYet',
        'Final_Run_ListLoading',
        'Final_Run_ListLoadFailed',
        'Final_Run_ListHoldsUpTo',
        'Final_Run_ListShowingAdd',
        'Final_Run_ListShowing',
        'Final_Run_OpenRecord',
        'Final_Run_OpenOne',
        'Final_Run_OpensNewTab',
        'Final_Run_NoValue',
        'Final_Run_ViewAll',
        'Final_Run_Row',
        'Final_Run_Actions',
        'Final_Run_New',
        'Final_Run_NewEntry',
        'Final_Run_ViewOnly',
        'Final_Run_ViewOnlySr',
        'Final_Run_Open',
        'Final_Run_EntryDefault',
        'Final_Run_AddAnother',
        'Final_Run_RemoveEntry',
        'Final_Run_RowN',
        'Final_Run_NameN',
        'Final_Run_DeleteConflict',
        'Final_Run_WillBeDeleted',
        'Final_Run_DeleteRowAria',
        'Final_Run_DeleteRowConfirm',
        'Final_Run_UndoDeleteAria',
        'Final_Run_OwnAnswerPlaceholder',
        'Final_Run_Other',
        'Final_Run_ThisQuestion',
        'Final_Run_OtherAria',
        'Final_Run_Untitled',
        'Final_Run_UnsupportedElement',
        'Final_Run_Yes',
        'Final_Run_No',
        'Final_Run_VeryUnhappy',
        'Final_Run_Unhappy',
        'Final_Run_Neutral',
        'Final_Run_Happy',
        'Final_Run_VeryHappy',
        'Final_Run_StronglyDisagree',
        'Final_Run_Disagree',
        'Final_Run_Agree',
        'Final_Run_StronglyAgree',
        'Final_Run_EmojiOf',
        'Final_Run_ScaleEnd',
        'Final_Run_ScaleRange',
        'Final_Run_SliderRange',
        'Final_Run_MoveUp',
        'Final_Run_MoveDown',
        'Final_Run_RankMoved',
        'Final_Run_AddFile',
        'Final_Run_AddFiles',
        'Final_Run_FileUpTo',
        'Final_Run_FileHintAny',
        'Final_Run_FileHintAccept',
        'Final_Run_RemoveFile',
        'Final_Run_FileReadFailed',
        'Final_Run_FileTooLarge',
        'Final_Run_SearchPlaceholder',
        'Final_Run_LookupSignIn',
        'Final_Run_ClearNamed',
        'Final_Run_ClearSelection',
        'Final_Run_ResultsNamed',
        'Final_Run_SearchResults',
        'Final_Run_ThisSelection',
        'Final_Run_SelectionStale',
        'Final_Run_Searching',
        'Final_Run_TypeMore',
        'Final_Run_NoMatches',
        'Final_Run_ResultOne',
        'Final_Run_ResultsMany',
        'Final_Run_Language',
        'Final_Run_TooFast',
        'Final_Run_StillSending',
        'Final_Run_AlreadySent',
        'Final_Run_AddressStreet',
        'Final_Run_AddressCity',
        'Final_Run_AddressProvince',
        'Final_Run_AddressPostalCode',
        'Final_Run_AddressCountry',
        'Final_Run_AddressSearch',
        'Final_Run_AddressNoMatches',
        'Final_Run_AddressSearchDown',
        'Final_Run_AddressPartRequired',
        'Final_Run_AddressSearchHint',
        'Final_Run_AddressFilled',
        'Final_Run_AddressGroupMore',
        'Final_Run_AddressSearching',
        'Final_Run_UploadUnavailable',
        'Final_Run_UploadCount',
        'Final_Run_UploadSize',
        'Final_Run_UploadType',
        'Final_Run_UploadCapacity',
        'Final_Run_UploadRequired',
        'Final_Run_UploadChecking',
        'Final_Run_UploadPreparing',
        'Final_Run_UploadReady',
        'Final_Run_UploadPending',
        'Final_Run_UploadPreview',
        'Final_Run_UploadCancel',
        'Final_Run_UploadStatusFailed',
        'Final_Run_EmailCopy',
        'Final_Run_EmailCopyTo',
        'Final_Run_EmailCopyToYou',
        'Final_Run_EmailCopyToFile',
        'Final_Run_EmailSubject',
        'Final_Run_EmailIntro'
    };
    // END RUNTIME_LABEL_NAMES

    /**
     * The built-in respondent words (Custom Labels named Final_Run_*) in ONE
     * language, for guests and ?lang= links. A Custom Label resolves to the
     * RUNNING user's language, and a guest is the site's guest user, so the
     * browser could never change them; this reads each label in the asked
     * language instead. Only names that have a translation are returned, so the
     * English imports in the browser stay the fallback. Touches no data.
     */
    @AuraEnabled(cacheable=true)
    public static Map<String, String> runtimeLabels(String lang) {
        return translatedLabels(lang, RUNTIME_LABEL_NAMES);
    }

    public static Map<String, String> translatedLabels(
        String lang,
        List<String> names
    ) {
        Map<String, String> out = new Map<String, String>();
        String code = normalizeLang(lang);
        if (code == null) {
            return out;
        }
        String ns = labelNamespace();
        try {
            for (String name : names) {
                if (System.Label.translationExists(ns, name, code)) {
                    out.put(name, System.Label.get(ns, name, code));
                }
            }
        } catch (Exception e) {
            // a language the org does not support: no translations, no error
            return new Map<String, String>();
        }
        return out;
    }

    /** "fr", "fr_CA" or "fr-CA" -> "fr" / "fr_CA"; anything else -> null. */
    @TestVisible
    private static String normalizeLang(String lang) {
        if (
            String.isBlank(lang) ||
            !Pattern.matches('^[a-z]{2,3}([_-][A-Za-z]{2})?$', lang.trim())
        ) {
            return null;
        }
        List<String> parts = lang.trim().split('[_-]');
        return parts.size() > 1
            ? parts[0] + '_' + parts[1].toUpperCase()
            : parts[0];
    }

    /** The package namespace ('' when unmanaged), from this class's own name. */
    public static String labelNamespace() {
        String full = FinalGuestController.class.getName();
        Integer dot = full.indexOf('.');
        return dot > 0 ? full.substring(0, dot) : '';
    }

    @AuraEnabled(cacheable=true)
    public static String getGuestSpec(Id formId) {
        Form__c f = gate(formId);
        Form_Version__c version = activeVersion(f.Id);
        Map<String, Object> spec = guestForm(version);
        // Availability (A3, helpers now shared via FinalSubmitService — one
        // truth for both controllers; S1 ruling 7-1 adds the response cap):
        // a closed / not-yet-open / past-window / capped form returns ONLY
        // the closed flag + message — never the form structure. NOTE:
        // cacheable, so a transition can serve a stale open/closed state to a
        // cached client — submitGuest re-checks server-side, the real guard.
        if (
            FinalSubmitService.isClosed(spec) ||
            FinalSubmitService.responseCapReached(spec, version.Id)
        ) {
            return JSON.serialize(
                new Map<String, Object>{
                    'closed' => true,
                    'closedMessage' => FinalSubmitService.closedMessage(spec)
                }
            );
        }
        projectForGuest(spec);
        rewriteImageUrls(spec);
        return JSON.serialize(spec);
    }

    /**
     * Imperative, non-cacheable runtime spec endpoint.
     * Returns { versionId, spec, closed, closedMessage }.
     */
    @AuraEnabled
    public static Map<String, Object> getGuestRuntimeSpec(Id formId) {
        return getGuestRuntimeSpecForLangs(formId, null);
    }

    /**
     * getGuestRuntimeSpec plus the visitor's language candidates, in order
     * (link param first, then browser languages). Only the closed message
     * uses them: the first language the form offers decides which
     * translation of `closed.message` comes back (FinalSpecLanguage). A
     * separate method because an @AuraEnabled method cannot be overloaded.
     */
    @AuraEnabled
    public static Map<String, Object> getGuestRuntimeSpecForLangs(
        Id formId,
        List<String> langs
    ) {
        Form__c f = gate(formId);
        Form_Version__c version = activeVersion(f.Id);
        Map<String, Object> spec = guestForm(version);
        if (
            FinalSubmitService.isClosed(spec) ||
            FinalSubmitService.responseCapReached(spec, version.Id)
        ) {
            return new Map<String, Object>{
                'versionId' => version.Id,
                'closed' => true,
                'closedMessage' => FinalSpecLanguage.text(
                    spec,
                    FinalSpecLanguage.pick(spec, langs),
                    'closed.message',
                    FinalSubmitService.closedMessage(spec)
                )
            };
        }
        projectForGuest(spec);
        rewriteImageUrls(spec);
        FinalFormActivity.recordActivity(version.Id);
        return new Map<String, Object>{
            'versionId' => version.Id,
            'spec' => spec,
            'ticket' => newTicket(f.Id),
            // TODAY() in calculated answers: the server's date is the one
            // saved, so the browser works it out in this zone (#78 C4).
            'timeZone' => UserInfo.getTimeZone().getID()
        };
    }

    /**
     * A fresh bot-check ticket for the host's automatic refresh (an expired
     * ticket on Submit). Same gates as the spec endpoint: a form a guest can
     * not load, or one that is closed or full, hands out nothing.
     */
    @AuraEnabled
    public static String guestTicket(Id formId) {
        Form__c f = gate(formId);
        Form_Version__c version = activeVersion(f.Id);
        Map<String, Object> spec = parseSpec(FinalSpecStore.read(version));
        if (
            FinalSubmitService.isClosed(spec) ||
            FinalSubmitService.responseCapReached(spec, version.Id)
        ) {
            throw refuse(FinalSubmitService.closedMessage(spec));
        }
        return newTicket(f.Id);
    }

    // ----- address search (guests): ticket-checked, capped -----

    /** Whether the guest page should show the address search box. Gated like
     *  every guest method; says nothing about any particular question. */
    @AuraEnabled(cacheable=true)
    public static FinalAddressService.Status addressStatus(Id formId) {
        gate(formId);
        return FinalAddressService.status();
    }

    /**
     * Address suggestions for a guest. Order: gate, the question must have
     * search switched on in the active spec, the page's ticket must be signed
     * and current (no proof-of-work: this is not a submit), then the spend caps
     * (FinalAddressGuestGuard, fail closed), then the provider. Text too short
     * to reach the provider spends nothing. Failures: FINAL_ADDR:<code> for
     * address problems, FINAL_BOT:<code> for a bad ticket.
     */
    @AuraEnabled
    public static List<FinalAddress.Suggestion> addressSuggest(
        Id formId,
        String elementId,
        String text,
        String sessionToken,
        String container,
        String ticket,
        Id servedVersionId
    ) {
        try {
            Form__c f = gate(formId);
            Id versionId = requireAddressQuestion(f.Id, elementId);
            FinalGuestTicket.verifySigned(ticket, f.Id);
            if (FinalAddressService.willCallProvider(text, container)) {
                FinalAddressGuestGuard.spend(ticket, false);
                FinalFormActivity.recordAddressActivity(
                    versionId,
                    servedVersionId
                );
            }
            return FinalAddressService.suggest(text, sessionToken, container);
        } catch (FinalAddressService.AddressException e) {
            throw FinalAddressService.toAura(e);
        }
    }

    /** The picked address for a guest. Validate the request after the ticket
     *  check and before counting it against the details cap. */
    @AuraEnabled
    public static FinalAddress.Result addressDetails(
        Id formId,
        String elementId,
        String placeId,
        String sessionToken,
        String ticket,
        Id servedVersionId
    ) {
        try {
            Form__c f = gate(formId);
            Id versionId = requireAddressQuestion(f.Id, elementId);
            FinalGuestTicket.verifySigned(ticket, f.Id);
            FinalAddressService.validateDetailsInput(placeId, sessionToken);
            FinalAddressGuestGuard.spend(ticket, true);
            FinalFormActivity.recordAddressActivity(versionId, servedVersionId);
            return FinalAddressService.details(placeId, sessionToken);
        } catch (FinalAddressService.AddressException e) {
            throw FinalAddressService.toAura(e);
        }
    }

    // ----- lookup search (guests) -----

    /**
     * A guest's lookup search. The lookup box can't call FinalLookupController
     * itself: the guest profile reaches this class only, and the published
     * spec is read here in system mode after the public-form gate (a guest
     * can't read form versions). Only lookups with "Allow guests" answer;
     * anything else, or a page from an older version, gets an empty list.
     */
    @AuraEnabled
    public static List<FinalLookupService.Row> lookupSearch(
        Id formId,
        Id versionId,
        String elementId,
        String term,
        String answersJson
    ) {
        Form__c f = gate(formId);
        Form_Version__c version = activeVersion(f.Id);
        if (versionId == null || versionId != version.Id) {
            return new List<FinalLookupService.Row>();
        }
        return FinalLookupController.guestSearch(
            version.Id,
            parseSpec(FinalSpecStore.read(version)),
            elementId,
            term,
            answersJson
        );
    }

    /** NOT_ALLOWED unless the elementId is an address question with search on
     *  in the form's active spec. */
    private static Id requireAddressQuestion(Id formId, String elementId) {
        Form_Version__c version = activeVersion(formId);
        Map<String, Object> spec = parseSpec(FinalSpecStore.read(version));
        FinalAddressService.requireSearchQuestion(spec, elementId);
        return version.Id;
    }

    /** Mint a ticket; missing signing keys read as the normal "unavailable"
     *  message, never an unsigned ticket (guests never provision keys). */
    private static String newTicket(Id formId) {
        try {
            return FinalGuestTicket.mint(formId);
        } catch (FinalGuestTicket.NoKeysException e) {
            throw refuse(UNAVAILABLE);
        }
    }

    /** An AuraHandledException whose getMessage() carries the text (tests and
     *  the browser both read it). */
    private static AuraHandledException refuse(String message) {
        AuraHandledException e = new AuraHandledException(message);
        e.setMessage(message);
        return e;
    }

    /** Published-form upload operations. Actor and public gates are enforced server side. */
    @AuraEnabled
    public static Map<String, Object> uploadRequest(String requestJson) {
        return FinalUploadService.handle(requestJson, true);
    }

    public class GuestSubmitResult {
        @AuraEnabled
        public Boolean success;
        @AuraEnabled
        public Integer childCount;
        /** Set only when success is false: the refusals the form can show
         *  (our own answer checks keep the author's message and question;
         *  lookup refusals are already the generic guest message). Same shape
         *  the signed-in result carries, so the browser routes both alike. */
        @AuraEnabled
        public List<FinalSubmitService.FieldError> errors;
        // deliberately NO recordId — a guest gets no record access, so the
        // client is never handed the created Id (data-oracle avoidance).
    }

    @AuraEnabled
    public static GuestSubmitResult submitGuest(Id formId, String payloadJson) {
        if (String.isBlank(payloadJson)) {
            throw refuse('A submission payload is required.');
        }
        Form__c f = gate(formId);
        Form_Version__c version = activeVersion(f.Id);
        Map<String, Object> spec = parseSpec(FinalSpecStore.read(version));

        Map<String, Object> payload;
        try {
            payload = (Map<String, Object>) JSON.deserializeUntyped(
                payloadJson
            );
        } catch (Exception e) {
            throw new AuraHandledException('The payload is not valid JSON.');
        }
        if (payload == null) {
            throw refuse('A submission payload is required.');
        }
        Map<String, Object> meta = asMap(payload.get('meta'));
        String claimedVersionId = getStr(meta, 'specVersionId');
        FinalSubmitReceipt receipt = new FinalSubmitReceipt(
            f.Id,
            version.Id,
            payload,
            true
        );
        FinalSubmitService.SubmitOutcome stored = receipt.replayBeforeUpload(
            spec
        );
        if (stored != null) {
            return savedResult(stored.childCount);
        }
        FinalUploadFinalizeService.Context upload = FinalUploadFinalizeService.prepare(
            f.Id,
            version.Id,
            spec,
            payload,
            true
        );
        if (upload != null && upload.replayed) {
            return savedResult(
                upload.attempt.Result_Child_Count__c == null
                    ? 0
                    : Integer.valueOf(upload.attempt.Result_Child_Count__c)
            );
        }

        // Retain the upload-first lock order, then serialize new submissions
        // with publish, archive, and other attempts against the same form.
        FinalSubmitService.lockFormForAcceptance(f.Id);
        gate(f.Id);
        stored = receipt.replay(spec);
        if (stored != null) {
            return savedResult(stored.childCount);
        }
        // Same system read as activeVersion. Recheck the server-selected
        // version under the form lock without granting guests object access.
        Integer isCurrent = [
            SELECT COUNT()
            FROM Form_Version__c
            WHERE Id = :version.Id AND Status__c = 'Published'
            WITH SYSTEM_MODE
        ];
        if (isCurrent == 0) {
            throw refuse(FinalSubmitService.VERSION_CHANGED);
        }

        // Invisible bot checks (FinalGuestTicket): signed load ticket,
        // proof-of-work, minimum age, replay marker. After the Freeform retry
        // answer above (a resend of a saved attempt keeps its thank-you) and
        // before anything is judged or written. Refusals throw FINAL_BOT:*.
        String ticket = getStr(meta, 'tk');
        FinalGuestTicket.verify(ticket, getStr(meta, 'pow'), f.Id);

        // Availability (A3 + S1 cap): a closed/expired/capped form rejects
        // even a replayed POST server-side (the closed-screen client can't
        // reach here anyway). Cap re-checks HERE too — surveys go guest.
        if (
            FinalSubmitService.isClosed(spec) ||
            FinalSubmitService.responseCapReached(spec, version.Id)
        ) {
            throw refuse(FinalSubmitService.closedMessage(spec));
        }

        // Guests never update — a saveMode='update' spec is refused with the
        // same generic message (RUNTIME_NOTES: guest+update waits for tokens).
        Map<String, Object> form = asMap(spec.get('form'));
        String saveMode = form == null ? null : (String) form.get('saveMode');
        if (saveMode == 'update') {
            throw refuse(UNAVAILABLE);
        }

        // The browser tells us which version it rendered. When that is not
        // the version now live, the questions on screen were a DIFFERENT set:
        // storing those answers against the live spec drops the ones it no
        // longer declares, re-types the ones whose type changed, and stamps
        // the submission with a version the person never saw - so the reader
        // would later replay it in wording they were never asked.
        //
        // This used to run only when Autofill rules were enabled. Freeform
        // has no Autofill in F1, so on a Freeform it never ran at all.
        if (
            String.isNotBlank(claimedVersionId) &&
            claimedVersionId != version.Id
        ) {
            throw refuse(FinalSubmitService.VERSION_CHANGED);
        }
        // Autofill additionally REQUIRES the client to say which version it
        // had: a stale prefill can carry values the live spec never authorized.
        if (String.isBlank(claimedVersionId) && hasEnabledAutofill(spec)) {
            throw refuse(FinalSubmitService.VERSION_CHANGED);
        }

        // Honeypot (A3): a filled hidden field means a bot. Return a FAKE
        // success (no record) so it learns nothing — the classic honeypot
        // posture (RUNTIME_NOTES spam layers). The host injects meta.hp.
        if (isHoneypotTripped(spec, payload)) {
            GuestSubmitResult fake = new GuestSubmitResult();
            fake.success = true;
            fake.childCount = 0;
            return fake;
        }

        // The link token rides `meta.rt` (same channel as the honeypot). All
        // link checks live in FinalLinkService, shared with signed-in submits:
        // a revoked/expired/used tracked link is refused BEFORE anything saves,
        // a single-use link burns, and the response gets the link's record.
        String token = getStr(meta, 'rt');
        Savepoint checkpoint = receipt.begin(spec, upload);
        FinalLinkService.LinkSubmit link;
        try {
            link = FinalLinkService.beginSubmit(formId, spec, token);
        } catch (FinalLinkService.LinkException e) {
            throw new AuraHandledException(UNAVAILABLE);
        }

        FinalSubmitService.SubmitOutcome outcome;
        try {
            outcome = FinalSubmitService.run(
                spec,
                payload,
                version.Id, // the SERVER-loaded version identity (never client-claimed)
                FinalSubmitService.Posture.GUEST,
                link.verifiedRecordId()
            );
        } catch (Exception e) {
            if (checkpoint == null) {
                link.rollback();
            } else {
                FinalSubmitReceipt.rollback(checkpoint);
            }
            throw e;
        }
        // A refused submit saved nothing (DEFERRED #68): it is NOT a success.
        // Undo any link work (a single-use link must not burn), keep the bot
        // ticket unspent so the person can fix and resend, and hand the
        // refusals back so the form can list them by the Submit button.
        if (outcome.errors != null && !outcome.errors.isEmpty()) {
            link.rollback();
            GuestSubmitResult refused = new GuestSubmitResult();
            refused.success = false;
            refused.childCount = outcome.childCount;
            // A guest never learns field API names (projectForGuest strips
            // them from the spec): each refusal names its QUESTION by id and
            // nothing else. One without a question stays a plain message.
            for (FinalSubmitService.FieldError fe : outcome.errors) {
                fe.fields = new List<String>();
            }
            refused.errors = outcome.errors;
            return refused;
        }
        try {
            receipt.complete(checkpoint, outcome);
            link.finish(outcome.recordId);
            FinalUploadFinalizeService.complete(outcome.childCount);
        } catch (FinalLinkService.LinkException e) {
            FinalSubmitReceipt.rollback(checkpoint);
            throw new AuraHandledException(UNAVAILABLE);
        } catch (Exception e) {
            FinalSubmitReceipt.rollback(checkpoint);
            throw e;
        }

        // The ticket is spent only by a SAVED submit (the refused case
        // returned above). The cache call fails open.
        FinalGuestTicket.markUsed(ticket);
        FinalEmailService.afterSave(
            f.Id,
            version.Id,
            spec,
            payload,
            outcome,
            link.verifiedRecordId()
        );

        return savedResult(outcome.childCount);
    }

    private static GuestSubmitResult savedResult(Integer childCount) {
        GuestSubmitResult res = new GuestSubmitResult();
        res.success = true;
        res.childCount = childCount;
        return res;
    }

    /**
     * SO-4 guest record context: verdicts + author-opted prefill for a
     * link-holder. Any failure (no token, forged/expired/revoked, wrong form,
     * wrong object) degrades to an EMPTY context — the survey still renders and
     * record rows read "no match", indistinguishable from a plain link. The
     * survey must never break because a link went stale.
     */
    @AuraEnabled
    public static Map<String, Object> getGuestRecordContext(
        Id formId,
        String token
    ) {
        Map<String, Object> empty = new Map<String, Object>{
            'prefill' => new Map<String, Object>(),
            'ruleFacts' => new Map<String, Boolean>()
        };
        try {
            gate(formId); // published + guest-enabled, same hard gate
            Form_Version__c version = activeVersion(formId);
            Map<String, Object> spec = parseSpec(FinalSpecStore.read(version));
            String targetObject = FinalLinkService.surveyTargetObject(spec);
            if (String.isBlank(targetObject)) {
                return empty;
            }
            FinalSurveyTokenService.Claims c = FinalLinkService.validClaims(
                formId,
                token,
                targetObject
            );
            if (c == null) {
                return empty;
            }
            // guests see aliased record sources, never field names
            return aliasRuleFacts(
                spec,
                FinalGuestContextService.compute(spec, targetObject, c.recordId)
            );
        } catch (Exception e) {
            return empty; // never leak why; never block the render
        }
    }

    /**
     * Version-aware guest autofill context endpoint (IMPL_PLAN_AUTOFILL_RULES §7).
     * Non-cacheable. Returns { versionId, status, prefill, ruleFacts, autofill }.
     * Statuses: 'applied', 'empty', 'unavailable', 'versionChanged'.
     */
    @AuraEnabled
    public static Map<String, Object> getGuestAutofillContext(
        Id formId,
        Id versionId,
        String token
    ) {
        try {
            Form__c f = gate(formId);
            Form_Version__c version = activeVersion(f.Id);
            if (versionId == null || versionId != version.Id) {
                return new Map<String, Object>{
                    'versionId' => version.Id,
                    'status' => 'versionChanged',
                    'prefill' => new Map<String, Object>(),
                    'ruleFacts' => new Map<String, Boolean>(),
                    'autofill' => new List<Object>()
                };
            }

            // Links are shared with signed-in users: FinalLinkService. The
            // fact keys follow the projected spec's aliased record sources.
            return aliasRuleFacts(
                parseSpec(FinalSpecStore.read(version)),
                FinalLinkService.contextFor(f.Id, version, token)
            );
        } catch (Exception e) {
            return new Map<String, Object>{
                'versionId' => versionId,
                'status' => 'unavailable',
                'prefill' => new Map<String, Object>(),
                'ruleFacts' => new Map<String, Boolean>(),
                'autofill' => new List<Object>()
            };
        }
    }

    // ----- spam (A3) — availability helpers moved to FinalSubmitService
    // (S1 ruling 7-1: ONE truth shared by both controllers) -----

    /** True only when the form opts into honeypot AND the bait field carries a
     *  value (real users never see or fill it). */
    private static Boolean isHoneypotTripped(
        Map<String, Object> spec,
        Map<String, Object> payload
    ) {
        Map<String, Object> settings = asMap(spec.get('settings'));
        Object mode = settings == null ? null : settings.get('spamProtection');
        if (mode != 'honeypot') {
            return false;
        }
        Map<String, Object> meta = asMap(payload.get('meta'));
        Object hp = meta == null ? null : meta.get('hp');
        return hp instanceof String && String.isNotBlank((String) hp);
    }

    /** Resolve a public name without disclosing private, draft or archived forms. */
    // Only the ID is read in system mode. The normal guest gate still decides.
    @SuppressWarnings('PMD.ApexCRUDViolation')
    @AuraEnabled
    public static Id resolveLinkName(String name) {
        // Links typed by hand (from a poster, say) often carry capitals.
        name = name?.trim().toLowerCase();
        if (!FinalLinkName.valid(name))
            throw refuse(UNAVAILABLE);
        List<Form__c> forms = [
            SELECT Id
            FROM Form__c
            WHERE Link_Name__c = :name
            LIMIT 1
        ];
        return gate(forms.isEmpty() ? null : forms[0].Id).Id;
    }

    // ----- gate + spec load -----

    /** The hard gate. Returns the gated Form or throws the generic message. */
    // System read is the public/published authorization gate; guests have no authoring CRUD.
    @SuppressWarnings('PMD.ApexCRUDViolation')
    private static Form__c gate(Id formId) {
        if (formId == null) {
            throw refuse(UNAVAILABLE);
        }
        List<Form__c> forms = [
            // Form_Type__c + Primary_Context_Object__c feed the Autofill link
            // contract, which the guest path must resolve from THIS gated read
            // rather than re-querying in user mode (review R2).
            SELECT
                Id,
                Status__c,
                Is_Public__c,
                Form_Type__c,
                Primary_Context_Object__c
            FROM Form__c
            WHERE Id = :formId
            LIMIT 1
        ];
        if (forms.isEmpty()) {
            throw refuse(UNAVAILABLE);
        }
        Form__c f = forms[0];
        Boolean isPublic = f.Is_Public__c == true;
        if (f.Status__c != 'Published' || !isPublic) {
            throw refuse(UNAVAILABLE);
        }
        return f;
    }

    /** Active version (Id + spec) — read in system context (a guest can't
     *  see Form_Version__c via sharing; the gate above is the trust check).
     *  Returns the RECORD so submits anchor to the SERVER-loaded version. */
    // Only server-selected active specs behind the public gate; never expose authoring records.
    @SuppressWarnings('PMD.ApexCRUDViolation')
    private static Form_Version__c activeVersion(Id formId) {
        List<Form_Version__c> versions = [
            SELECT Id, Spec_JSON__c, Spec_JSON_2__c, Spec_JSON_3__c
            FROM Form_Version__c
            WHERE Form__c = :formId AND Status__c = 'Published'
            ORDER BY Version_Number__c DESC
            LIMIT 1
        ];
        if (
            versions.isEmpty() ||
            String.isBlank(FinalSpecStore.read(versions[0]))
        ) {
            throw refuse(UNAVAILABLE);
        }
        return versions[0];
    }

    private static Map<String, Object> parseSpec(String specJson) {
        try {
            return (Map<String, Object>) JSON.deserializeUntyped(specJson);
        } catch (Exception e) {
            throw refuse(UNAVAILABLE);
        }
    }

    // ----- projection: strip everything a guest must not see -----

    /** The published form before projectForGuest, with the Salesforce fields
     *  its text shows already behind codes (FinalRecordText). */
    private static Map<String, Object> guestForm(Form_Version__c version) {
        return parseSpec(
            FinalRecordText.forGuest(FinalSpecStore.read(version))
        );
    }

    /**
     * Mutates the spec in place, removing the binding-layer vocabulary before
     * it reaches the client: field API names (`element.binding`), the target
     * and repeat-child object names, and prefill config. Display keys, layout,
     * theme tokens, header, and completion copy all stay.
     */
    @TestVisible
    private static void projectForGuest(Map<String, Object> spec) {
        // Which objects and fields a form writes, and how it searches for
        // records, are never a guest's business (F2 plan, decision 2).
        spec.remove('mapping');
        // A calculated answer's server formula stays on the server (#78 §11).
        FinalFormulaSpec.stripCompiled(spec);
        Boolean classic =
            FinalFormTypes.fromSpecOrDefault(spec, FinalFormTypes.FORM) ==
            FinalFormTypes.FORM;
        // Rules that read the linked record name its fields
        // (`record:Applicant_Name__c`). The guest gets an alias instead
        // (`record:r1`); the verdicts the server sends use the same alias
        // (aliasRuleFacts), so the rules still match (review 1-2).
        Map<String, String> aliases = recordSourceAliases(spec);
        for (
            Map<String, Object> row : FinalSurveyObjectController.recordRuleRows(
                spec
            )
        ) {
            row.put('source', aliases.get((String) row.get('source')));
        }
        // Rules on the signed-in person (`user:Title`) name User fields. A
        // guest has no user details, so the browser treats every such row as
        // unknown whatever it is called; the alias keeps the rows distinct
        // and the field names home (guest leaks round 2).
        Map<String, String> userAliases = new Map<String, String>();
        for (
            Map<String, Object> row : FinalSurveyObjectController.ruleRowsWithSource(
                spec,
                'user:'
            )
        ) {
            String source = (String) row.get('source');
            if (!userAliases.containsKey(source)) {
                userAliases.put(source, 'user:u' + (userAliases.size() + 1));
            }
            row.put('source', userAliases.get(source));
        }
        Map<String, Object> form = asMap(spec.get('form'));
        if (form != null) {
            form.remove('targetObject');
            form.remove('updateTarget');
        }
        Map<String, Object> settings = asMap(spec.get('settings'));
        if (settings != null) {
            Map<String, Object> prefill = asMap(settings.get('prefill'));
            List<Object> rules = prefill != null
                ? asList(prefill.get('autofillRules'))
                : null;
            if (rules != null && !rules.isEmpty()) {
                List<Map<String, Object>> sanitizedRules = new List<Map<String, Object>>();
                for (Object rObj : rules) {
                    Map<String, Object> rule = asMap(rObj);
                    if (rule == null || rule.get('enabled') != true)
                        continue;
                    Map<String, Object> source = asMap(rule.get('source'));
                    String sType = source != null
                        ? (String) source.get('type')
                        : null;
                    List<String> dests = new List<String>();
                    for (Object mObj : asList(rule.get('mappings'))) {
                        Map<String, Object> m = asMap(mObj);
                        if (m == null)
                            continue;
                        if (sType == 'link') {
                            if (
                                m.get('guestAllowed') == true &&
                                m.get('to') != null
                            ) {
                                dests.add((String) m.get('to'));
                            }
                        } else {
                            if (m.get('to') != null) {
                                dests.add((String) m.get('to'));
                            }
                        }
                    }
                    sanitizedRules.add(
                        new Map<String, Object>{
                            'ruleId' => (String) rule.get('id'),
                            'sourceType' => sType,
                            'policy' => rule.get('policy') != null
                                ? (String) rule.get('policy')
                                : 'preserveEdits',
                            'destinationElementIds' => dests
                        }
                    );
                }
                if (!sanitizedRules.isEmpty()) {
                    Map<String, Object> runtime = asMap(spec.get('runtime'));
                    if (runtime == null) {
                        runtime = new Map<String, Object>();
                        spec.put('runtime', runtime);
                    }
                    runtime.put('autofill', sanitizedRules);
                }
            }
            settings.remove('prefill');
            // the record's object, and which fields a guest may see (#80)
            settings.remove('linkRecord');
            // availability is SERVER-enforced (getGuestSpec/submitGuest); the
            // client never needs the window/cap. spamProtection STAYS — the
            // host reads it to render the honeypot.
            settings.remove('availability');
            // DEFERRED 56: which fields a link's utm values land in are field
            // API names, never a guest's business; the server reads them from
            // the published spec on submit.
            settings.remove('linkTracking');
            // Who on the team is told is nobody else's business. A guest
            // gets only what the "Email me a copy" box needs.
            Map<String, Object> emails = asMap(settings.get('emails'));
            Map<String, Object> copy = asMap(
                emails == null ? null : emails.get('copy')
            );
            settings.remove('emails');
            if (copy != null && copy.get('enabled') == true) {
                settings.put(
                    'emails',
                    new Map<String, Object>{
                        'copy' => new Map<String, Object>{
                            'enabled' => true,
                            'elementId' => copy.get('elementId'),
                            'destination' => copy.get('destination')
                        }
                    }
                );
            }
        }
        for (Object pageObj : asList(spec.get('pages'))) {
            Map<String, Object> page = asMap(pageObj);
            if (page == null) {
                continue;
            }
            for (Object secObj : asList(page.get('sections'))) {
                Map<String, Object> sec = asMap(secObj);
                if (sec == null) {
                    continue;
                }
                Map<String, Object> repeat = asMap(sec.get('repeat'));
                if (repeat != null) {
                    repeat.remove('childObject');
                    repeat.remove('relationshipField');
                }
                for (Object elObj : asList(sec.get('elements'))) {
                    Map<String, Object> el = asMap(elObj);
                    if (el != null) {
                        if (classic && repeat != null) {
                            Map<String, Object> binding = asMap(
                                el.get('binding')
                            );
                            el.put(
                                'countsTowardRepeatMinimum',
                                binding != null && binding.get('field') != null
                            );
                        }
                        el.remove('binding');
                        // A survey question's "Map to field" names an object
                        // and field. Guests never write back (DEFERRED 28)
                        // and their prefill comes from the server, so they
                        // need none of it (review 1-1).
                        el.remove('mapping');
                        // A lookup's object, display/search fields and filter
                        // fields stay on the server, which re-reads the real
                        // config by question id. The guest keeps only what
                        // the viewer reads: that it IS our lookup, and which
                        // answers its filter follows (review 1-3).
                        if (el.containsKey('lookupConfig')) {
                            el.put(
                                'lookupConfig',
                                guestLookupStub(asMap(el.get('lookupConfig')))
                            );
                        }
                        // DEFERRED 56: guests never fill a lookup from a link
                        // (a record Id would reveal a record's name), so a
                        // lookup's tag never reaches them. Other tags stay.
                        Map<String, Object> cfg = asMap(el.get('config'));
                        if (cfg != null) {
                            // The older lookup shape kept inside config
                            // (searched object + search field); nothing in
                            // the browser reads it at run time.
                            cfg.remove('lookupConfig');
                            cfg.remove('searchField');
                            // The object a lookup searches. A guest's search
                            // runs on the server, which re-reads the published
                            // config by question id (FinalLookupController),
                            // and guests get no Autofill plan, so nothing in
                            // the browser needs it (guest leaks round 2).
                            cfg.remove('referenceTo');
                            cfg.remove('targetObject');
                        }
                        Object input = cfg == null
                            ? null
                            : cfg.get('inputType');
                        if (input == 'reference' || input == 'lookup') {
                            el.remove('linkPrefill');
                        }
                    }
                }
            }
        }
    }

    /**
     * `record:<FieldPath>` → `record:r<n>`, numbered in the order the rule
     * rows appear in the PUBLISHED spec. The projection and the fact keys
     * both build it from that same spec, so they always agree.
     */
    @TestVisible
    private static Map<String, String> recordSourceAliases(
        Map<String, Object> spec
    ) {
        Map<String, String> out = new Map<String, String>();
        for (
            Map<String, Object> row : FinalSurveyObjectController.recordRuleRows(
                spec
            )
        ) {
            String source = (String) row.get('source');
            if (!out.containsKey(source)) {
                out.put(source, 'record:r' + (out.size() + 1));
            }
        }
        return out;
    }

    /**
     * Renames a context's `ruleFacts` keys (`source|operator|value`) to the
     * aliased source the guest's spec carries. A key that matches no rule row
     * is dropped, never sent under its field name. Mutates and returns ctx.
     * @param spec the PUBLISHED (unprojected) spec the context was built from
     */
    @TestVisible
    private static Map<String, Object> aliasRuleFacts(
        Map<String, Object> spec,
        Map<String, Object> ctx
    ) {
        if (ctx == null || ctx.get('ruleFacts') == null) {
            return ctx;
        }
        Map<String, Object> facts = (Map<String, Object>) ctx.get('ruleFacts');
        Map<String, String> aliases = recordSourceAliases(spec);
        Map<String, Boolean> renamed = new Map<String, Boolean>();
        for (
            Map<String, Object> row : FinalSurveyObjectController.recordRuleRows(
                spec
            )
        ) {
            String source = (String) row.get('source');
            String operator = (String) row.get('operator');
            Object value = row.get('value');
            String key = FinalSurveyObjectController.factKey(
                source,
                operator,
                value
            );
            if (facts.containsKey(key)) {
                renamed.put(
                    FinalSurveyObjectController.factKey(
                        aliases.get(source),
                        operator,
                        value
                    ),
                    (Boolean) facts.get(key)
                );
            }
        }
        ctx.put('ruleFacts', renamed);
        return ctx;
    }

    /**
     * What a guest's lookup question keeps of its config: a marker that it is
     * our filtered search, the guest switch, and each filter row's `$field.`
     * value (the question whose answer it follows). No object or field names.
     */
    private static Map<String, Object> guestLookupStub(
        Map<String, Object> cfg
    ) {
        Map<String, Object> stub = new Map<String, Object>();
        if (cfg == null) {
            return stub;
        }
        if (cfg.get('allowGuest') == true) {
            stub.put('allowGuest', true);
        }
        Map<String, Object> filter = asMap(cfg.get('filter'));
        List<Object> rows = new List<Object>();
        for (
            Object rowObj : asList(filter == null ? null : filter.get('rows'))
        ) {
            Map<String, Object> row = asMap(rowObj);
            Object value = row == null ? null : row.get('value');
            if (
                value instanceof String &&
                ((String) value).startsWith('$field.')
            ) {
                rows.add(new Map<String, Object>{ 'value' => value });
            }
        }
        if (!rows.isEmpty()) {
            stub.put('filter', new Map<String, Object>{ 'rows' => rows });
        }
        return stub;
    }

    // ----- serve-time image URL rewrite (IMPL_PLAN find #4) -----

    /**
     * Config images freeze their public-ness at UPLOAD time
     * (FinalAssetController): a logo uploaded while the form was private
     * carries an internal shepherd URL that 403s for guests. Here, for every
     * spec image that stored a `contentVersionId`, swap in that version's
     * public ContentDistribution URL when one exists. Read-only (cacheable-
     * safe). A missing distribution passes the URL through unchanged — it
     * renders broken until the A1.5 Public-link toggle re-mints it.
     */
    // Read only public distribution URLs for image IDs from the already-gated published spec.
    @SuppressWarnings('PMD.ApexCRUDViolation')
    private static void rewriteImageUrls(Map<String, Object> spec) {
        Set<Id> cvIds = new Set<Id>();
        collectCvIds(spec, cvIds);
        if (cvIds.isEmpty()) {
            return;
        }
        Map<Id, String> publicUrl = new Map<Id, String>();
        for (ContentDistribution cd : [
            SELECT ContentVersionId, ContentDownloadUrl
            FROM ContentDistribution
            WHERE ContentVersionId IN :cvIds
        ]) {
            if (String.isNotBlank(cd.ContentDownloadUrl)) {
                publicUrl.put(cd.ContentVersionId, cd.ContentDownloadUrl);
            }
        }
        if (!publicUrl.isEmpty()) {
            applyImageUrls(spec, publicUrl);
        }
    }

    /** Recursively gather every `contentVersionId` value in the spec tree. */
    private static void collectCvIds(Object node, Set<Id> out) {
        if (node instanceof Map<String, Object>) {
            Map<String, Object> m = (Map<String, Object>) node;
            Object cv = m.get('contentVersionId');
            if (cv instanceof String && String.isNotBlank((String) cv)) {
                try {
                    out.add((Id) (String) cv);
                } catch (Exception ignored) {
                    // a malformed id is simply not rewritten
                }
            }
            for (Object v : m.values()) {
                collectCvIds(v, out);
            }
        } else if (node instanceof List<Object>) {
            for (Object v : (List<Object>) node) {
                collectCvIds(v, out);
            }
        }
    }

    /** Recursively replace `url` on any node that carries a known cv id. */
    private static void applyImageUrls(Object node, Map<Id, String> publicUrl) {
        if (node instanceof Map<String, Object>) {
            Map<String, Object> m = (Map<String, Object>) node;
            Object cv = m.get('contentVersionId');
            if (cv instanceof String) {
                Id cvId = null;
                try {
                    cvId = (Id) (String) cv;
                } catch (Exception ignored) {
                    cvId = null;
                }
                if (cvId != null && publicUrl.containsKey(cvId)) {
                    m.put('url', publicUrl.get(cvId));
                }
            }
            for (Object v : m.values()) {
                applyImageUrls(v, publicUrl);
            }
        } else if (node instanceof List<Object>) {
            for (Object v : (List<Object>) node) {
                applyImageUrls(v, publicUrl);
            }
        }
    }

    // ----- helpers -----

    /** A string field of an untyped map, or null - never a cast error. */
    private static String getStr(Map<String, Object> m, String key) {
        Object v = m == null ? null : m.get(key);
        return v instanceof String ? (String) v : null;
    }

    /** Does the published spec turn on at least one Autofill rule? */
    private static Boolean hasEnabledAutofill(Map<String, Object> spec) {
        Map<String, Object> settings = asMap(spec.get('settings'));
        Map<String, Object> prefill = settings == null
            ? null
            : asMap(settings.get('prefill'));
        if (prefill == null) {
            return false;
        }
        for (Object rObj : asList(prefill.get('autofillRules'))) {
            Map<String, Object> r = asMap(rObj);
            if (r != null && r.get('enabled') == true) {
                return true;
            }
        }
        return false;
    }

    private static Map<String, Object> asMap(Object o) {
        return o instanceof Map<String, Object>
            ? (Map<String, Object>) o
            : null;
    }

    private static List<Object> asList(Object o) {
        return o instanceof List<Object>
            ? (List<Object>) o
            : new List<Object>();
    }
}
