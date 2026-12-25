/**
 * FinalStudioController — the builder's draft plumbing (BUILD_PHASES P3,
 * spec-first ruling 2026-07-08 in DATA_MODEL_DELTA §2).
 *
 * The draft is a Form_Version__c row (Status__c = Draft)
 * whose Spec_JSON__c holds the complete working spec, numbered ABOVE the
 * live one. Publish promotes that same row to Published and the previous
 * live version becomes Archived (FormVersionTrigger, review 7-1). Archived
 * versions are history and are never touched.
 *
 * INTERNAL builders only: `with sharing` + USER_MODE everywhere. Publishing
 * stays FinalSpecController.publishSpec (the resolve-at-publish contract
 * lives there); this class only manages the working copy around it.
 */
public with sharing class FinalStudioController {
    /**
     * The refusal an archived form gets from saveDraft and publishSpec
     * (review 2026-12-01, 7-5). The Studio matches this exact text
     * (finalFormStudio.js ARCHIVED_REFUSAL) to switch to its archived
     * screen, so change both together.
     */
    public static final String ARCHIVED_REFUSAL = 'This form was archived, so it can’t be saved or published. Restore it to keep editing.';

    /**
     * The refusal saveDraftChecked gives a stale tab: the stored spec moved
     * since this tab loaded or last saved it (review 2026-12-01, 7-2). The
     * Studio matches this exact text (finalFormStudio.js STALE_REFUSAL);
     * change both together.
     */
    public static final String STALE_REFUSAL = 'This form was changed in another tab. Reload to see the latest; edits made here since then weren’t saved.';

    /**
     * Fingerprint of a stored spec. The Studio gets one from loadStudio and
     * from each save, and sends it back with the next save (review 7-2).
     */
    public static String stampOf(String specJson) {
        if (String.isBlank(specJson)) {
            return '';
        }
        return EncodingUtil.convertToHex(
            Crypto.generateDigest('SHA-256', Blob.valueOf(specJson))
        );
    }

    /** The stamp of what is stored on one version row right now. */
    private static String storedStamp(Id versionId) {
        List<Form_Version__c> rows = [
            SELECT Spec_JSON__c, Spec_JSON_2__c, Spec_JSON_3__c
            FROM Form_Version__c
            WHERE Id = :versionId
            WITH USER_MODE
            LIMIT 1
        ];
        return rows.isEmpty() ? '' : stampOf(FinalSpecStore.read(rows[0]));
    }

    /**
     * Refuses a draft or publish write on an archived form. A Studio left
     * open in another tab would otherwise keep autosaving, and Publish would
     * flip the form back to Published without the restore flow.
     */
    public static void refuseIfArchived(Id formId) {
        List<Form__c> forms = [
            SELECT Status__c
            FROM Form__c
            WHERE Id = :formId
            WITH USER_MODE
            LIMIT 1
        ];
        if (!forms.isEmpty() && forms[0].Status__c == 'Archived') {
            AuraHandledException refusal = new AuraHandledException(
                ARCHIVED_REFUSAL
            );
            refusal.setMessage(ARCHIVED_REFUSAL);
            throw refusal;
        }
    }

    /** Change only the form-level name, optionally transferring an archived name. */
    @AuraEnabled
    public static Map<String, Object> saveLinkName(
        Id formId,
        String name,
        Boolean takeOver
    ) {
        String requested = name?.trim().toLowerCase();
        if (!FinalLinkName.valid(requested)) {
            throw linkError(FinalLinkName.FORMAT_ERROR);
        }
        // Read and lock the target and any visible holder together. Never disclose
        // a hidden title. The unique index also covers hidden and concurrent writes.
        Form__c target;
        Form__c holder;
        for (Form__c record : [
            SELECT Id, Name, Status__c, Link_Name__c
            FROM Form__c
            WHERE Id = :formId OR Link_Name__c = :requested
            WITH USER_MODE
            FOR UPDATE
        ]) {
            if (record.Id == formId) {
                target = record;
            } else if (record.Link_Name__c == requested) {
                holder = record;
            }
        }
        if (target == null)
            throw linkError('The form could not be found.');
        if (target.Status__c == 'Archived')
            throw linkError(ARCHIVED_REFUSAL);
        if (
            holder != null &&
            (holder.Status__c != 'Archived' ||
            takeOver != true)
        ) {
            return new Map<String, Object>{
                'ok' => false,
                'conflict' => new Map<String, Object>{
                    'title' => holder.Name,
                    'status' => holder.Status__c
                }
            };
        }
        Savepoint checkpoint = Database.setSavepoint();
        try {
            if (holder != null) {
                update as user new Form__c(Id = holder.Id, Link_Name__c = null);
            }
            if (target.Link_Name__c != requested) {
                update as user new Form__c(
                    Id = formId,
                    Link_Name__c = requested
                );
            }
        } catch (DmlException err) {
            Database.rollback(checkpoint);
            throw linkError(
                err.getDmlType(0) == StatusCode.DUPLICATE_VALUE
                    ? 'That link name is already in use.'
                    : 'The link name could not be saved. Check your access and try again.'
            );
        }
        target.Link_Name__c = requested;
        return new Map<String, Object>{
            'ok' => true,
            'linkName' => requested,
            'linkSuffix' => FinalLinkName.publicPath('', target)
        };
    }

    private static AuraHandledException linkError(String message) {
        AuraHandledException refusal = new AuraHandledException(message);
        refusal.setMessage(message);
        return refusal;
    }

    /** Studio bootstrap: form identity + the spec to edit (draft, else active). */
    @AuraEnabled
    public static Map<String, Object> loadStudio(Id formId) {
        if (formId == null) {
            throw new AuraHandledException('A form Id is required.');
        }
        try {
            List<Form__c> forms = [
                SELECT
                    Id,
                    Name,
                    Primary_Context_Object__c,
                    Status__c,
                    Link_Name__c,
                    Published_Date__c,
                    Is_Public__c
                FROM Form__c
                WHERE Id = :formId
                WITH USER_MODE
                LIMIT 1
            ];
            if (forms.isEmpty()) {
                throw new AuraHandledException('FORM_NOT_FOUND');
            }
            if (forms[0].Status__c == 'Archived') {
                return new Map<String, Object>{
                    'formId' => forms[0].Id,
                    'name' => forms[0].Name,
                    'isArchived' => true,
                    'isPublic' => false,
                    'isPublished' => false
                };
            }
            WorkingCopy copy = readWorkingCopies(new Set<Id>{ formId })
                .get(formId);
            if (copy == null || String.isBlank(copy.specJson)) {
                throw new AuraHandledException(
                    'This form has no specification to edit.'
                );
            }
            Form_Version__c draft = copy.draft;
            Form_Version__c active = copy.published;
            Boolean isPublic = forms[0].Is_Public__c == true;
            return new Map<String, Object>{
                'formId' => forms[0].Id,
                'name' => forms[0].Name,
                // record-level fallback: pre-creation-controller specs may
                // lack form.targetObject; the palette needs SOME object
                'objectApi' => forms[0].Primary_Context_Object__c,
                'specJson' => withOrgUploads(copy.specJson),
                // sent back with each save to catch a stale tab (review 7-2)
                'stamp' => stampOf(copy.specJson),
                'draftVersionId' => draft != null ? (Object) draft.Id : null,
                'versionNumber' => copy.source.Version_Number__c,
                'activeVersionNumber' => active != null
                    ? (Object) active.Version_Number__c
                    : null,
                'activeVersionId' => active != null ? (Object) active.Id : null,
                // guest-access state for the studio's Public-link toggle (A1.5b)
                'isPublic' => isPublic,
                'publicPage' => FinalSettingsController.publicPage(),
                'linkName' => forms[0].Link_Name__c,
                'everPublished' => forms[0].Published_Date__c != null,
                'linkSuffix' => FinalLinkName.publicPath('', forms[0]),
                // false until an admin confirms the site's Error page is set up
                'shortLinks' => FinalLinkName.shortLinks(),
                'settingsUrl' => URL.getOrgDomainUrl().toExternalForm() +
                '/lightning/n/Final_Settings',
                'isPublished' => forms[0].Status__c == 'Published',
                'isArchived' => false
            };
        } catch (AuraHandledException e) {
            throw e;
        } catch (Exception e) {
            throw new AuraHandledException('The form could not be loaded.');
        }
    }

    /**
     * The design as Studio edits it: files travel the way this org takes them
     * (FinalUploadPolicy.followOrg), so the preview matches what Publish makes
     * live. Nothing is saved here, and the stamp stays the stored copy's.
     */
    private static String withOrgUploads(String specJson) {
        Object parsed = JSON.deserializeUntyped(specJson);
        if (!(parsed instanceof Map<String, Object>)) {
            return specJson;
        }
        Map<String, Object> spec = (Map<String, Object>) parsed;
        return FinalUploadPolicy.followOrg(spec)
            ? JSON.serialize(spec)
            : specJson;
    }

    /** The version rows and stored JSON that an editor can read. */
    public class WorkingCopy {
        public Form_Version__c published;
        public Form_Version__c draft;
        public Form_Version__c source;
        public String specJson;
    }

    /** Reads the version metadata used to select a working copy. */
    public static Map<Id, WorkingCopy> readVersionHeads(Set<Id> formIds) {
        Map<Id, WorkingCopy> copies = new Map<Id, WorkingCopy>();
        if (formIds == null || formIds.isEmpty()) {
            return copies;
        }

        Map<Id, List<Form_Version__c>> versionsByForm = new Map<Id, List<Form_Version__c>>();
        for (Form_Version__c version : [
            SELECT Id, Form__c, Version_Number__c, Status__c
            FROM Form_Version__c
            WHERE Form__c IN :formIds AND Status__c IN ('Draft', 'Published')
            WITH USER_MODE
            ORDER BY Version_Number__c DESC NULLS LAST
        ]) {
            if (!versionsByForm.containsKey(version.Form__c)) {
                versionsByForm.put(
                    version.Form__c,
                    new List<Form_Version__c>()
                );
            }
            versionsByForm.get(version.Form__c).add(version);
        }

        for (Id formId : versionsByForm.keySet()) {
            List<Form_Version__c> versions = versionsByForm.get(formId);
            WorkingCopy copy = new WorkingCopy();
            copy.published = liveOf(versions);
            copy.draft = draftOf(versions, copy.published);
            copy.source = copy.draft == null ? copy.published : copy.draft;
            if (copy.source != null) {
                copies.put(formId, copy);
            }
        }

        return copies;
    }

    /** Reads the stored JSON only from the selected draft or published fallback. */
    public static Map<Id, WorkingCopy> readWorkingCopies(Set<Id> formIds) {
        Map<Id, WorkingCopy> copies = readVersionHeads(formIds);
        Map<Id, WorkingCopy> copiesByVersion = new Map<Id, WorkingCopy>();
        for (WorkingCopy copy : copies.values()) {
            copiesByVersion.put(copy.source.Id, copy);
        }
        if (!copiesByVersion.isEmpty()) {
            for (Form_Version__c version : [
                SELECT
                    Id,
                    Status__c,
                    Version_Number__c,
                    Spec_JSON__c,
                    Spec_JSON_2__c,
                    Spec_JSON_3__c
                FROM Form_Version__c
                WHERE Id IN :copiesByVersion.keySet()
                WITH USER_MODE
            ]) {
                WorkingCopy copy = copiesByVersion.get(version.Id);
                if (
                    copy.source.Status__c == version.Status__c &&
                    copy.source.Version_Number__c == version.Version_Number__c
                ) {
                    copy.specJson = FinalSpecStore.read(version);
                }
            }
        }
        return copies;
    }

    /** Returns a Studio link suitable for opening from another app. */
    public static String studioUrl(Id formId) {
        return URL.getOrgDomainUrl().toExternalForm() +
            Page.FinalStudio.getUrl() +
            '?c__formId=' +
            EncodingUtil.urlEncode(String.valueOf(formId), 'UTF-8');
    }

    /** One row of the top-bar versions dropdown. */
    public class VersionEntry {
        @AuraEnabled
        public Id id;
        @AuraEnabled
        public Integer versionNumber;
        @AuraEnabled
        public Boolean isPublished;
        @AuraEnabled
        public Boolean isDraft;
    }

    /**
     * Version picker data: every version newest first, the draft flagged by
     * the same convention loadStudio uses (single inactive above the active).
     */
    @AuraEnabled
    public static List<VersionEntry> listVersions(Id formId) {
        if (formId == null) {
            throw new AuraHandledException('A form Id is required.');
        }
        try {
            List<Form_Version__c> versions = [
                SELECT Id, Version_Number__c, Status__c
                FROM Form_Version__c
                WHERE Form__c = :formId
                WITH USER_MODE
                ORDER BY Version_Number__c DESC NULLS LAST
            ];
            Form_Version__c active = liveOf(versions);
            Form_Version__c draft = draftOf(versions, active);
            List<VersionEntry> out = new List<VersionEntry>();
            for (Form_Version__c v : versions) {
                VersionEntry entry = new VersionEntry();
                entry.id = v.Id;
                entry.versionNumber = v.Version_Number__c == null
                    ? null
                    : v.Version_Number__c.intValue();
                entry.isPublished =
                    v.Status__c == FormVersionTriggerHandler.PUBLISHED;
                entry.isDraft = draft != null && v.Id == draft.Id;
                out.add(entry);
            }
            return out;
        } catch (AuraHandledException e) {
            throw e;
        } catch (Exception e) {
            throw new AuraHandledException('Versions could not be listed.');
        }
    }

    /**
     * Autosave without the stale-tab check: update the draft row, creating it
     * (max version + 1) on the first edit. Returns the draft version Id. The
     * Studio uses saveDraftChecked; this stays for Apex callers and for a
     * Studio tab still running the code from before review 7-2.
     */
    @AuraEnabled
    public static Id saveDraft(Id formId, String specJson) {
        return (Id) writeDraft(formId, specJson, null).get('draftVersionId');
    }

    /**
     * The Studio's autosave (review 2026-12-01, 7-2). `baseStamp` is the
     * stamp of the spec this tab loaded or last saved. If the stored draft
     * (or, with no draft, the live version) no longer matches it, another
     * tab or person saved or published since, and the save is refused with
     * STALE_REFUSAL instead of silently replacing their work.
     *
     * @return draftVersionId, versionNumber and the new stamp
     */
    @AuraEnabled
    public static Map<String, Object> saveDraftChecked(
        Id formId,
        String specJson,
        String baseStamp
    ) {
        if (String.isBlank(baseStamp)) {
            throw new AuraHandledException('A stamp is required.');
        }
        return writeDraft(formId, specJson, baseStamp);
    }

    /** `baseStamp` null skips the stale-tab check. */
    private static Map<String, Object> writeDraft(
        Id formId,
        String specJson,
        String baseStamp
    ) {
        if (formId == null || String.isBlank(specJson)) {
            throw new AuraHandledException('A form Id and spec are required.');
        }
        Object parsed;
        try {
            parsed = JSON.deserializeUntyped(specJson);
        } catch (Exception e) {
            throw new AuraHandledException('The spec is not valid JSON.');
        }
        if (!(parsed instanceof Map<String, Object>)) {
            throw new AuraHandledException('The spec must be a JSON object.');
        }
        Savepoint sp = Database.setSavepoint();
        try {
            // Same lock as publish: two first saves at once would each
            // create a draft (review 7-1).
            lockForm(formId);
            refuseIfArchived(formId);
            List<Form_Version__c> versions = [
                SELECT Id, Version_Number__c, Status__c
                FROM Form_Version__c
                WHERE Form__c = :formId
                WITH USER_MODE
                ORDER BY Version_Number__c DESC NULLS LAST
            ];
            Form_Version__c active = liveOf(versions);
            Form_Version__c draft = draftOf(versions, active);
            if (baseStamp != null) {
                // the row this tab's copy came from: the draft, else live
                Form_Version__c base = draft != null ? draft : active;
                String current = base == null ? '' : storedStamp(base.Id);
                if (current != baseStamp) {
                    AuraHandledException stale = new AuraHandledException(
                        STALE_REFUSAL
                    );
                    stale.setMessage(STALE_REFUSAL);
                    throw stale;
                }
            }
            Form_Version__c saved;
            if (draft != null) {
                FinalSpecStore.write(draft, specJson);
                update as user draft;
                saved = draft;
            } else {
                saved = new Form_Version__c(
                    Form__c = formId,
                    Version_Number__c = nextVersionNumber(versions),
                    Status__c = FormVersionTriggerHandler.DRAFT,
                    Engine_Version__c = 1
                );
                FinalSpecStore.write(saved, specJson);
                insert as user saved;
            }
            return new Map<String, Object>{
                'draftVersionId' => saved.Id,
                'versionNumber' => saved.Version_Number__c,
                // read back, so the next check compares like with like
                'stamp' => baseStamp == null ? null : storedStamp(saved.Id)
            };
        } catch (AuraHandledException e) {
            Database.rollback(sp);
            throw e;
        } catch (FinalSpecStore.TooLargeException e) {
            Database.rollback(sp);
            AuraHandledException tooLarge = new AuraHandledException(
                e.getMessage()
            );
            tooLarge.setMessage(e.getMessage());
            throw tooLarge;
        } catch (Exception e) {
            Database.rollback(sp);
            throw new AuraHandledException('The draft could not be saved.');
        }
    }

    /**
     * Guest access toggle (Phase A1.5 gate writer). Sets or clears
     * `Is_Public__c` on the form — the guest gate's SECOND condition
     * (FinalGuestController). Default posture is OFF: publishing alone never
     * exposes a form; a builder must deliberately turn this on.
     *
     * Enabling also RE-MINTS public links for images already uploaded while
     * the form was private (FinalAssetController freezes an image's public-ness
     * at upload time): any linked file lacking a public ContentDistribution
     * gets one, so the guest projection's serve-time URL rewrite can resolve
     * it. Re-mint is best-effort — it never blocks the toggle.
     *
     * @return the resulting public state (true = guest-accessible).
     */
    @AuraEnabled
    public static Boolean setGuestAccess(Id formId, Boolean enabled) {
        if (formId == null) {
            throw new AuraHandledException('A form Id is required.');
        }
        try {
            List<Form__c> forms = [
                SELECT Id, Is_Public__c
                FROM Form__c
                WHERE Id = :formId
                WITH USER_MODE
                LIMIT 1
            ];
            if (forms.isEmpty()) {
                throw new AuraHandledException('FORM_NOT_FOUND');
            }
            Form__c f = forms[0];
            Boolean target = enabled == true;
            if (f.Is_Public__c != target) {
                f.Is_Public__c = target;
                update as user f;
            }
            if (target) {
                remintPublicImages(formId);
            }
            return target;
        } catch (AuraHandledException e) {
            throw e;
        } catch (Exception e) {
            throw new AuraHandledException(
                'Guest access could not be updated.'
            );
        }
    }

    /**
     * SO-1 (SURVEY_OBJECT_SPEC V2): connect, change, or disconnect a survey's
     * context object. Null/blank objectApi = disconnect. Surveys only — a
     * form's target object is structural and never changes here. The spec's
     * `form.targetObject` is the studio's job; this keeps the Form__c mirror
     * (Primary_Context_Object__c) in step.
     */
    @AuraEnabled
    public static Boolean setContextObject(Id formId, String objectApi) {
        if (formId == null) {
            throw new AuraHandledException('A form Id is required.');
        }
        String clean = String.isBlank(objectApi) ? null : objectApi.trim();
        if (clean != null) {
            Schema.SObjectType t = Schema.getGlobalDescribe()
                .get(clean.toLowerCase());
            if (t == null) {
                throw new AuraHandledException('Unknown object.');
            }
            Schema.DescribeSObjectResult d = t.getDescribe();
            if (!d.isAccessible() || !d.isQueryable() || !d.isUpdateable()) {
                throw new AuraHandledException(
                    'That object cannot be used with surveys.'
                );
            }
            clean = d.getName(); // canonical casing
        }
        List<Form__c> forms = [
            SELECT Id, Form_Type__c
            FROM Form__c
            WHERE Id = :formId
            WITH USER_MODE
            LIMIT 1
        ];
        if (forms.isEmpty()) {
            throw new AuraHandledException('FORM_NOT_FOUND');
        }
        if (forms[0].Form_Type__c != 'Survey') {
            throw new AuraHandledException(
                'Only surveys can change their connected object.'
            );
        }
        forms[0].Primary_Context_Object__c = clean;
        update as user forms;
        return true;
    }

    /**
     * SO-4 Tier 1: mint a STATELESS guest record link for a specific record of
     * the survey's connected object. The minter must be able to READ the record
     * (USER_MODE) — you can't issue a link for data you can't see (spec
     * invariant 4). Returns the token + a ready-to-append query string; the
     * studio composes the full URL against the survey's public base.
     */
    @AuraEnabled
    public static Map<String, Object> mintRecordLink(Id formId, Id recordId) {
        return mintLinkInternal(formId, recordId, false, null, false);
    }

    /**
     * SO-4 Tier 2: mint a TRACKED invitation link — a Survey_Invitation__c row
     * (revocable, optionally single-use) whose Id rides the token as a nonce.
     * Opt-in per mint; everything else matches the stateless path.
     */
    @AuraEnabled
    public static Map<String, Object> mintTrackedLink(
        Id formId,
        Id recordId,
        String recipient,
        Boolean singleUse
    ) {
        return mintLinkInternal(
            formId,
            recordId,
            true,
            recipient,
            singleUse == true
        );
    }

    /**
     * Describe readable source fields for Autofill mapping (IMPL_PLAN_AUTOFILL_RULES §2, §5).
     * Unlike describeFields, this requires isAccessible() only, not isCreateable().
     */
    @AuraEnabled(cacheable=true)
    public static List<Map<String, Object>> describeSourceFields(
        Id formId,
        String objectApiName
    ) {
        if (String.isBlank(objectApiName)) {
            throw new AuraHandledException('An object API name is required.');
        }
        if (formId != null) {
            List<Form__c> forms = [
                SELECT Id
                FROM Form__c
                WHERE Id = :formId
                WITH USER_MODE
                LIMIT 1
            ];
            if (forms.isEmpty()) {
                throw new AuraHandledException('FORM_NOT_FOUND');
            }
        }
        Schema.SObjectType t = Schema.getGlobalDescribe()
            .get(objectApiName.toLowerCase());
        if (t == null || !t.getDescribe().isAccessible()) {
            throw new AuraHandledException(
                'You do not have access to ' + objectApiName + '.'
            );
        }
        List<Map<String, Object>> fields = new List<Map<String, Object>>();
        for (Schema.SObjectField f : t.getDescribe().fields.getMap().values()) {
            Schema.DescribeFieldResult fd = f.getDescribe();
            if (!fd.isAccessible()) {
                continue;
            }
            Schema.DisplayType dt = fd.getType();
            // What the in-rail Form/Survey editor may offer: it lists only
            // text-like destinations, so only sources that fit one
            // (FinalAutofillRules). The Freeform dialog reads the full table.
            if (FinalAutofillRules.fillsText(fd)) {
                fields.add(
                    new Map<String, Object>{
                        'apiName' => fd.getName(),
                        'label' => fd.getLabel(),
                        'type' => String.valueOf(dt).toLowerCase()
                    }
                );
            }
        }
        return fields;
    }

    private static Map<String, Object> mintLinkInternal(
        Id formId,
        Id recordId,
        Boolean tracked,
        String recipient,
        Boolean singleUse
    ) {
        if (formId == null || recordId == null) {
            throw new AuraHandledException('A form and record are required.');
        }

        FinalAutofillService.LinkSourceContract contract = FinalAutofillService.resolveLinkSourceForMinting(
            formId
        );
        // R8 — record access alone is not enough: the guest read runs in system
        // context once the token authorizes it, so the minter must be able to
        // read every field this link would disclose.
        FinalAutofillService.assertCanDiscloseFields(contract);
        String targetObject = contract.objectApiName;
        Schema.SObjectType t = Schema.getGlobalDescribe()
            .get(targetObject.toLowerCase());
        if (t == null || recordId.getSObjectType() != t) {
            throw new AuraHandledException(
                'That record does not belong to this form\'s link object (' +
                    targetObject +
                    ').'
            );
        }

        // USER_MODE read gate: the minter must actually be able to see it.
        List<SObject> visible = Database.queryWithBinds(
            'SELECT Id FROM ' + targetObject + ' WHERE Id = :rid LIMIT 1',
            new Map<String, Object>{ 'rid' => recordId },
            AccessLevel.USER_MODE
        );
        if (visible.isEmpty()) {
            throw new AuraHandledException(
                'You can\'t create a link for a record you don\'t have access to.'
            );
        }
        String canonical = t.getDescribe().getName();
        Id invitationId = null;
        if (tracked) {
            Datetime expiresOn = Datetime.now()
                .addDays(FinalSurveyTokenService.DEFAULT_TTL_DAYS);
            invitationId = FinalSurveyInvitationService.createInvitation(
                formId,
                recordId,
                canonical,
                expiresOn,
                recipient,
                singleUse
            );
            FinalSurveyInvitationService.publishEvent(
                'minted',
                formId,
                invitationId,
                recordId
            );
        }
        String token = FinalSurveyTokenService.mint(
            formId,
            recordId,
            canonical,
            FinalSurveyTokenService.DEFAULT_TTL_DAYS,
            invitationId
        );
        String query = '?c__formId=' + formId + '&c__rt=' + token;
        String page = contract.publicPublished
            ? FinalSettingsController.publicPage()
            : null;
        return new Map<String, Object>{
            'token' => token,
            'query' => query,
            'url' => page == null
                ? null
                : FinalLinkName.appendToken(
                      FinalLinkName.publicPath(
                          page,
                          [
                              SELECT Id, Link_Name__c
                              FROM Form__c
                              WHERE Id = :formId
                              WITH USER_MODE
                              LIMIT 1
                          ]
                      ),
                      token
                  )
        };
    }

    /**
     * SO-4 mass kill switch: stamp Links_Invalidated_On__c = NOW so every
     * record link ALREADY minted stops resolving its context. New links still
     * work (their issuedAt is after the cutoff). Surveys only.
     */
    @AuraEnabled
    public static Datetime invalidateLinks(Id formId) {
        if (formId == null) {
            throw new AuraHandledException('A form Id is required.');
        }
        List<Form__c> forms = [
            SELECT Id, Form_Type__c
            FROM Form__c
            WHERE Id = :formId
            WITH USER_MODE
            LIMIT 1
        ];
        if (forms.isEmpty()) {
            throw new AuraHandledException('FORM_NOT_FOUND');
        }
        // R11 — invalidation must accept exactly what minting accepts. Minting
        // gates on an eligible published link contract (mintRecordLink above),
        // so a classic form that CAN issue links could not revoke them: the
        // panel offered the action and the server answered "Record links are
        // for surveys." resolveLinkSource throws its own specific message when
        // the form has no eligible rule, which is the same gate minting uses.
        if (forms[0].Form_Type__c != 'Survey') {
            FinalAutofillService.resolveLinkSource(formId);
        }
        Datetime now = Datetime.now();
        forms[0].Links_Invalidated_On__c = now;
        update as user forms;
        return now;
    }

    /**
     * Ensure every file linked to the form has a public ContentDistribution
     * (idempotent). Best-effort: a failure here must never block enabling
     * guest access — an un-minted image simply stays internal-only until it is
     * re-uploaded (the guest projection passes its URL through unchanged).
     */
    private static void remintPublicImages(Id formId) {
        try {
            List<ContentDocumentLink> links = [
                SELECT ContentDocumentId
                FROM ContentDocumentLink
                WHERE LinkedEntityId = :formId
                WITH USER_MODE
            ];
            if (links.isEmpty()) {
                return;
            }
            Set<Id> docIds = new Set<Id>();
            for (ContentDocumentLink l : links) {
                docIds.add(l.ContentDocumentId);
            }
            Map<Id, ContentVersion> latestByDoc = new Map<Id, ContentVersion>();
            for (ContentVersion cv : [
                SELECT Id, ContentDocumentId, Title
                FROM ContentVersion
                WHERE ContentDocumentId IN :docIds AND IsLatest = TRUE
                WITH USER_MODE
            ]) {
                latestByDoc.put(cv.ContentDocumentId, cv);
            }
            if (latestByDoc.isEmpty()) {
                return;
            }
            Set<Id> cvIds = new Set<Id>();
            for (ContentVersion cv : latestByDoc.values()) {
                cvIds.add(cv.Id);
            }
            Set<Id> haveDistribution = new Set<Id>();
            for (ContentDistribution cd : [
                SELECT ContentVersionId
                FROM ContentDistribution
                WHERE ContentVersionId IN :cvIds
                WITH USER_MODE
            ]) {
                haveDistribution.add(cd.ContentVersionId);
            }
            List<ContentDistribution> toCreate = new List<ContentDistribution>();
            for (ContentVersion cv : latestByDoc.values()) {
                if (!haveDistribution.contains(cv.Id)) {
                    toCreate.add(
                        new ContentDistribution(
                            Name = cv.Title,
                            ContentVersionId = cv.Id,
                            PreferencesAllowViewInBrowser = true,
                            PreferencesAllowOriginalDownload = true,
                            PreferencesPasswordRequired = false,
                            PreferencesNotifyOnVisit = false
                        )
                    );
                }
            }
            if (!toCreate.isEmpty()) {
                insert as user toCreate;
            }
        } catch (Exception e) {
            System.debug(
                LoggingLevel.WARN,
                'remintPublicImages skipped: ' + e.getMessage()
            );
        }
    }

    /**
     * Deletes an unpublished working copy. Publish no longer calls this: it
     * promotes the draft row itself (review 7-1). An older Studio tab that
     * still calls it after publishing is harmless, because the promoted row
     * is live and live rows are refused here.
     */
    @AuraEnabled
    public static void discardDraft(Id draftVersionId) {
        if (draftVersionId == null) {
            return;
        }
        try {
            List<Form_Version__c> rows = [
                SELECT Id
                FROM Form_Version__c
                WHERE
                    Id = :draftVersionId
                    AND Status__c = :FormVersionTriggerHandler.DRAFT
                WITH USER_MODE
                LIMIT 1
            ];
            if (!rows.isEmpty()) {
                delete as user rows;
            }
        } catch (Exception e) {
            // Cleanup only: an orphaned draft below the published version
            // is inert by the draft convention, but the failure stays visible.
            System.debug(
                LoggingLevel.WARN,
                'Draft cleanup skipped: ' + e.getMessage()
            );
        }
    }

    /**
     * Palette data (P3 canvas): the target object's createable fields, mapped
     * to the spec's inputType vocabulary. Describe respects the running
     * user's FLS via isAccessible/isCreateable. Reference/compound/system
     * fields are excluded — lookups and files become widgets in P4.
     */
    @AuraEnabled(cacheable=true)
    public static List<Map<String, Object>> describeFields(String objectApi) {
        if (String.isBlank(objectApi)) {
            throw new AuraHandledException('An object API name is required.');
        }
        Schema.SObjectType t = Schema.getGlobalDescribe().get(objectApi);
        if (t == null) {
            throw new AuraHandledException('Unknown object: ' + objectApi);
        }
        Schema.DescribeSObjectResult d = t.getDescribe();
        if (!d.isAccessible() || !d.isCreateable()) {
            throw new AuraHandledException(
                'You do not have access to ' + objectApi + '.'
            );
        }
        List<Map<String, Object>> out = new List<Map<String, Object>>();
        for (Schema.SObjectField f : d.fields.getMap().values()) {
            Schema.DescribeFieldResult fd = f.getDescribe();
            if (!fd.isAccessible() || !fd.isCreateable()) {
                continue;
            }
            String inputType = inputTypeOf(fd.getType());
            if (inputType == null) {
                continue;
            }
            Map<String, Object> row = new Map<String, Object>{
                'apiName' => fd.getName(),
                'label' => fd.getLabel(),
                'inputType' => inputType,
                // The describe type itself, so the mapping source picker can
                // apply FinalMappingRules.COMPATIBLE exactly as publish does.
                'displayType' => String.valueOf(fd.getType()),
                // required at the DB = must be on the form (palette seeds
                // these dimmed + ADDED at creation, IA §4)
                'required' => !fd.isNillable() &&
                !fd.isDefaultedOnCreate() &&
                fd.getType() != Schema.DisplayType.BOOLEAN
            };
            if (inputType == 'reference') {
                // The target comes from Describe and is stamped onto the
                // element as config.referenceTo; the runtime and validator
                // re-derive it server-side rather than trusting that copy.
                List<Schema.SObjectType> refs = fd.getReferenceTo();
                if (refs == null || refs.isEmpty()) {
                    continue;
                }
                if (refs.size() > 1) {
                    // Polymorphic (WhatId, WhoId, OwnerId). Offered, but only
                    // the platform's own lightning-input-field can render it,
                    // because it lets the respondent choose the object first.
                    // Our search box needs exactly one object, so the element is
                    // flagged and "Search with filters" is never offered for it.
                    // Owner ruling 2026-09-13: a system limitation, not a gap.
                    // This used to `continue`, hiding every such field — a
                    // leftover from when lookups rendered lightning-record-picker.
                    Boolean anyReadable = false;
                    for (Schema.SObjectType target : refs) {
                        if (target.getDescribe().isAccessible()) {
                            anyReadable = true;
                            break;
                        }
                    }
                    if (!anyReadable) {
                        continue;
                    }
                    row.put('polymorphic', true);
                } else {
                    Schema.DescribeSObjectResult refDesc = refs[0]
                        .getDescribe();
                    if (!refDesc.isAccessible()) {
                        continue;
                    }
                    row.put('referenceTo', refDesc.getName());
                    row.put('referenceToLabel', refDesc.getLabel());
                }
            }
            if (
                fd.getType() == Schema.DisplayType.PICKLIST ||
                fd.getType() == Schema.DisplayType.MULTIPICKLIST
            ) {
                List<Map<String, String>> options = new List<Map<String, String>>();
                for (Schema.PicklistEntry pe : fd.getPicklistValues()) {
                    if (pe.isActive()) {
                        options.add(
                            new Map<String, String>{
                                'value' => pe.getValue(),
                                'label' => pe.getLabel()
                            }
                        );
                    }
                }
                row.put('options', options);
            }
            out.add(row);
        }
        return out;
    }

    /**
     * Fill on new records (P2.6): the main record's fields whose value may
     * fill `childField` on every new related record. Same rule as Publish
     * (`FinalRepeatFill.compatible`).
     */
    @AuraEnabled(cacheable=true)
    public static List<Map<String, Object>> describeFillSources(
        String parentObject,
        String childObject,
        String childField
    ) {
        if (
            String.isBlank(parentObject) ||
            String.isBlank(childObject) ||
            String.isBlank(childField)
        ) {
            throw new AuraHandledException(
                'An object and a field are required.'
            );
        }
        Schema.SObjectType p = Schema.getGlobalDescribe().get(parentObject);
        Schema.SObjectType c = Schema.getGlobalDescribe().get(childObject);
        if (
            p == null ||
            c == null ||
            !p.getDescribe().isAccessible() ||
            !c.getDescribe().isCreateable()
        ) {
            throw new AuraHandledException(
                'You do not have access to ' + childObject + '.'
            );
        }
        return FinalRepeatFill.sources(parentObject, childObject, childField);
    }

    /**
     * Repeater flow (CANVAS_RULES §4): the primary object's child
     * relationships — the candidates the relationship picker offers. Each
     * carries the child object + label and the child's lookup field back to
     * the parent (repeat.relationshipField — the linking field the submit
     * engine sets, never an authored element). Describe-level access checks
     * mirror describeFields; the linking field itself must be createable or
     * the submit engine could never populate it.
     */
    @AuraEnabled(cacheable=true)
    public static List<Map<String, Object>> describeChildRelationships(
        String objectApi
    ) {
        if (String.isBlank(objectApi)) {
            throw new AuraHandledException('An object API name is required.');
        }
        Schema.SObjectType t = Schema.getGlobalDescribe().get(objectApi);
        if (t == null) {
            throw new AuraHandledException('Unknown object: ' + objectApi);
        }
        List<Map<String, Object>> out = new List<Map<String, Object>>();
        for (
            Schema.ChildRelationship cr : t.getDescribe()
                .getChildRelationships()
        ) {
            if (cr.getRelationshipName() == null) {
                continue;
            }
            Schema.DescribeSObjectResult child = cr.getChildSObject()
                .getDescribe();
            if (
                !child.isAccessible() ||
                !child.isCreateable() ||
                !child.isQueryable() ||
                child.isDeprecatedAndHidden() ||
                isSystemOnlyChild(child)
            ) {
                continue;
            }
            Schema.DescribeFieldResult link = cr.getField().getDescribe();
            if (!link.isCreateable()) {
                continue;
            }
            out.add(
                new Map<String, Object>{
                    'relationshipName' => cr.getRelationshipName(),
                    'childObject' => child.getName(),
                    'childObjectLabel' => child.getLabel(),
                    'linkingField' => link.getName(),
                    'linkingFieldLabel' => link.getLabel()
                }
            );
        }
        return out;
    }

    /**
     * Objects nobody fills in on a form: feeds, history, sharing, change
     * events, custom settings and Salesforce's own plumbing
     * (IMPL_PLAN_RELATED_RECORDS §7). Only the picker hides them;
     * FinalSpecDescribeValidator.validateRepeat does not use this list, so a
     * spec that already names one is never refused because of it.
     */
    private static final Set<String> SYSTEM_ONLY_CHILDREN = new Set<String>{
        'Attachment',
        'Note',
        'NoteAndAttachment',
        'CombinedAttachment',
        'AttachedContentDocument',
        'ContentDocumentLink',
        'ContentVersion',
        'ContentDistribution',
        'EntitySubscription',
        'TopicAssignment',
        'ProcessInstance',
        'ProcessInstanceHistory',
        'RecordAction',
        'FlowRecordRelation',
        'ActivityHistory',
        'OpenActivity'
    };

    @TestVisible
    private static Boolean isSystemOnlyChild(
        Schema.DescribeSObjectResult child
    ) {
        String name = child.getName();
        return SYSTEM_ONLY_CHILDREN.contains(name) ||
            name.endsWith('Feed') ||
            name.endsWith('History') ||
            name.endsWith('Share') ||
            name.endsWith('ChangeEvent') ||
            child.isCustomSetting();
    }

    /** DisplayType → spec inputType; null = not palette material (v1). */
    public static String inputTypeOf(Schema.DisplayType t) {
        switch on t {
            when STRING {
                return 'text';
            }
            when EMAIL {
                return 'email';
            }
            when PHONE {
                return 'phone';
            }
            when URL {
                return 'url';
            }
            when DOUBLE, INTEGER, LONG, CURRENCY, PERCENT {
                return 'number';
            }
            when DATE {
                return 'date';
            }
            when DATETIME {
                return 'datetime';
            }
            when BOOLEAN {
                return 'checkbox';
            }
            when TEXTAREA {
                return 'textarea';
            }
            when PICKLIST, MULTIPICKLIST {
                return 'picklist';
            }
            when REFERENCE {
                // R5a — lookup fields are offerable destinations. Without this
                // branch describeFields dropped every reference field, so the
                // palette could not create the lookup element that lookup
                // Autofill needs as its source. Polymorphic targets are filtered
                // out by the caller: the record picker needs exactly one object.
                return 'reference';
            }
            when else {
                return null;
            }
        }
    }

    /** The Forms library listing. */
    @AuraEnabled(cacheable=true)
    public static List<Map<String, Object>> listForms(Boolean includeArchived) {
        try {
            List<Map<String, Object>> out = new List<Map<String, Object>>();
            List<Form__c> forms = includeArchived == true
                ? [
                      SELECT
                          Id,
                          Name,
                          Form_Type__c,
                          Status__c,
                          Primary_Context_Object__c,
                          LastModifiedDate,
                          OwnerId,
                          Owner.Name,
                          (
                              SELECT
                                  Version_Number__c,
                                  Status__c,
                                  LastModifiedDate
                              FROM Form_Versions__r
                              ORDER BY Version_Number__c DESC
                          )
                      FROM Form__c
                      WHERE Status__c = 'Archived'
                      WITH USER_MODE
                      ORDER BY LastModifiedDate DESC
                      LIMIT 200
                  ]
                : [
                      SELECT
                          Id,
                          Name,
                          Form_Type__c,
                          Status__c,
                          Primary_Context_Object__c,
                          LastModifiedDate,
                          OwnerId,
                          Owner.Name,
                          (
                              SELECT
                                  Version_Number__c,
                                  Status__c,
                                  LastModifiedDate
                              FROM Form_Versions__r
                              ORDER BY Version_Number__c DESC
                          )
                      FROM Form__c
                      WHERE Status__c != 'Archived'
                      WITH USER_MODE
                      ORDER BY LastModifiedDate DESC
                      LIMIT 200
                  ];
            Map<String, Schema.SObjectType> objectTypes = Schema.getGlobalDescribe();
            Map<String, String> pluralLabels = new Map<String, String>();
            for (Form__c f : forms) {
                String api = f.Primary_Context_Object__c;
                if (api != null && !pluralLabels.containsKey(api)) {
                    Schema.DescribeSObjectResult target = objectTypes.get(api)
                        ?.getDescribe();
                    pluralLabels.put(
                        api,
                        target != null && target.isAccessible()
                            ? target.getLabelPlural()
                            : null
                    );
                }
                VersionSummary state = summarize(f.Form_Versions__r);
                out.add(
                    new Map<String, Object>{
                        'id' => f.Id,
                        'name' => f.Name,
                        'formType' => f.Form_Type__c,
                        'status' => f.Status__c,
                        'objectApi' => f.Primary_Context_Object__c,
                        'objectDisplayLabel' => pluralLabels.get(api),
                        // A draft save writes only Form_Version__c, so the
                        // form's own date lags behind real edits. Say the
                        // later of the two.
                        'modified' => laterOf(
                            f.LastModifiedDate,
                            state.latestEdit
                        ),
                        'activeVersion' => state.activeNumber,
                        'hasDraft' => state.hasDraft,
                        'ownerId' => f.OwnerId,
                        'ownerName' => f.Owner?.Name
                    }
                );
            }
            out.sort(new NewestEditFirst());
            return out;
        } catch (Exception e) {
            throw new AuraHandledException('Forms could not be listed.');
        }
    }

    /** What a form's versions say: the live number, an open draft, the last edit. */
    public class VersionSummary {
        public Decimal activeNumber;
        public Boolean hasDraft = false;
        public Datetime latestEdit;
    }

    /** One pass over a form's versions (any order). Shared by the library, Home and Find a form. */
    public static VersionSummary summarize(List<Form_Version__c> versions) {
        VersionSummary out = new VersionSummary();
        Decimal maxNumber = 0;
        for (Form_Version__c v : versions) {
            if (v.Version_Number__c > maxNumber) {
                maxNumber = v.Version_Number__c;
            }
            if (
                v.Status__c == FormVersionTriggerHandler.PUBLISHED &&
                (out.activeNumber == null ||
                v.Version_Number__c > out.activeNumber)
            ) {
                out.activeNumber = v.Version_Number__c;
            }
            out.latestEdit = laterOf(out.latestEdit, v.LastModifiedDate);
        }
        out.hasDraft =
            maxNumber > 0 &&
            (out.activeNumber == null ||
            maxNumber > out.activeNumber);
        return out;
    }

    /** The later of two dates; either may be null. */
    @TestVisible
    private static Datetime laterOf(Datetime a, Datetime b) {
        return a == null ? b : (b == null || a >= b ? a : b);
    }

    /** Newest edit first; ties by name, then Id, so the order never wobbles. */
    private class NewestEditFirst implements System.Comparator<Map<String, Object>> {
        public Integer compare(Map<String, Object> a, Map<String, Object> b) {
            Datetime x = (Datetime) a.get('modified');
            Datetime y = (Datetime) b.get('modified');
            if (x != y) {
                return x == null ? 1 : (y == null || x > y ? -1 : 1);
            }
            Integer byName = String.valueOf(a.get('name'))
                .compareTo(String.valueOf(b.get('name')));
            return byName != 0
                ? byName
                : String.valueOf(a.get('id'))
                      .compareTo(String.valueOf(b.get('id')));
        }
    }

    /** Returns the first Published version from the descending version list. */
    public static Form_Version__c liveOf(List<Form_Version__c> versionsDesc) {
        for (Form_Version__c v : versionsDesc) {
            if (v.Status__c == FormVersionTriggerHandler.PUBLISHED) {
                return v;
            }
        }
        return null;
    }

    /** Returns the newest Draft numbered above the live version. */
    public static Form_Version__c draftOf(
        List<Form_Version__c> versionsDesc,
        Form_Version__c active
    ) {
        Decimal floorNumber = active != null ? active.Version_Number__c : 0;
        for (Form_Version__c v : versionsDesc) {
            if (
                v.Status__c == FormVersionTriggerHandler.DRAFT &&
                v.Version_Number__c != null &&
                v.Version_Number__c > floorNumber
            ) {
                return v;
            }
        }
        return null;
    }

    /** One above the highest number the form has used. */
    public static Decimal nextVersionNumber(List<Form_Version__c> versions) {
        Decimal highest = 0;
        for (Form_Version__c v : versions) {
            if (v.Version_Number__c != null && v.Version_Number__c > highest) {
                highest = v.Version_Number__c;
            }
        }
        return highest + 1;
    }

    /**
     * Locks the form's row until this transaction ends, so a second publish
     * or first draft save on the same form waits for this one to finish
     * instead of reading the same versions and writing its own copy.
     */
    public static void lockForm(Id formId) {
        List<Form__c> locked = [
            SELECT Id
            FROM Form__c
            WHERE Id = :formId
            WITH USER_MODE
            FOR UPDATE
        ];
        if (locked.isEmpty()) {
            throw new AuraHandledException('FORM_NOT_FOUND');
        }
    }

    // ---- survey topics (S2c — the managed tag vocabulary, round-6 model) ----

    public class TopicEntry {
        @AuraEnabled
        public Id id;
        @AuraEnabled
        public String name;
    }

    /** Active topics for the question-properties picker — picked from the
     *  vocabulary, never free-typed (topic drift is the enemy). */
    @AuraEnabled
    public static List<TopicEntry> listSurveyTopics() {
        List<TopicEntry> out = new List<TopicEntry>();
        for (Survey_Topic__c t : [
            SELECT Id, Name
            FROM Survey_Topic__c
            WHERE Active__c = TRUE
            WITH USER_MODE
            ORDER BY Name
            LIMIT 500
        ]) {
            TopicEntry e = new TopicEntry();
            e.id = t.Id;
            e.name = t.Name;
            out.add(e);
        }
        return out;
    }

    /** Does the running user hold the Create_Survey_Topics custom permission?
     *  The panel only uses this to show or hide "Create a topic…"; the real
     *  gate is createSurveyTopic, which checks it again on the server. */
    @AuraEnabled(cacheable=true)
    public static Boolean canCreateSurveyTopics() {
        return FeatureManagement.checkPermission('Create_Survey_Topics');
    }

    /** Trim, collapse inner spaces, lower-case: "  Billing   Issues " and
     *  "billing issues" are the same topic. */
    @TestVisible
    private static String topicKey(String raw) {
        return raw == null
            ? ''
            : raw.trim().replaceAll('\\s+', ' ').toLowerCase();
    }

    /** Inline "new topic" - only for users with Create_Survey_Topics (the
     *  server is the gate; hiding the button is courtesy). An existing name
     *  (any case, any spacing) is REUSED, never duplicated - same-but-
     *  different tags would re-split every chart the vocabulary exists to
     *  unify. USER_MODE keeps object CRUD honest on top of the permission. */
    @AuraEnabled
    public static TopicEntry createSurveyTopic(String topicName) {
        if (!FeatureManagement.checkPermission('Create_Survey_Topics')) {
            throw new AuraHandledException(
                'You do not have permission to create topics. Ask an admin to add it on the Survey Topics tab.'
            );
        }
        String name = topicName == null
            ? ''
            : topicName.trim().replaceAll('\\s+', ' ');
        if (String.isBlank(name)) {
            throw new AuraHandledException('A topic needs a name.');
        }
        name = name.abbreviate(80);
        String key = topicKey(name);
        for (Survey_Topic__c t : [
            SELECT Id, Name, Active__c
            FROM Survey_Topic__c
            WITH USER_MODE
            ORDER BY Name
            LIMIT 2000
        ]) {
            if (topicKey(t.Name) == key) {
                if (t.Active__c != true) {
                    throw new AuraHandledException(
                        'That topic exists but is turned off. An admin can turn it back on from the Survey Topics tab.'
                    );
                }
                TopicEntry found = new TopicEntry();
                found.id = t.Id;
                found.name = t.Name;
                return found;
            }
        }
        Survey_Topic__c topic = new Survey_Topic__c(
            Name = name,
            Active__c = true
        );
        insert as user topic;
        TopicEntry e = new TopicEntry();
        e.id = topic.Id;
        e.name = name;
        return e;
    }

    /**
     * The org's active languages for the Translate screen: the
     * User.LanguageLocaleKey picklist (the same list as a user's Language
     * setting), as { code => 'fr', label => 'French' } in label order.
     * Describe data only; no records are read.
     */
    @AuraEnabled(cacheable=true)
    public static List<Map<String, String>> listLanguages() {
        List<Map<String, String>> out = new List<Map<String, String>>();
        for (
            Schema.PicklistEntry entry : User.LanguageLocaleKey.getDescribe()
                .getPicklistValues()
        ) {
            if (entry.isActive()) {
                out.add(
                    new Map<String, String>{
                        'code' => entry.getValue(),
                        'label' => entry.getLabel()
                    }
                );
            }
        }
        return out;
    }
}
