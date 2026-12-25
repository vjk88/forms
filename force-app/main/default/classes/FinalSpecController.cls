/**
 * FinalSpecController — published-spec fetch for the rebuild viewer.
 *
 * P0 scope: INTERNAL users only (with sharing + USER_MODE). The guest-facing
 * delivery path arrives in P5 as a separate guarded `without sharing` family
 * per docs/FinalDesign/RUNTIME_NOTES.md — never by loosening this class.
 */
public with sharing class FinalSpecController {
    /**
     * Returns the Spec_JSON__c blob for a specific version, or the active
     * published version of a form when only formId is given.
     */
    @AuraEnabled(cacheable=true)
    public static String getSpec(Id formId, Id versionId) {
        return (String) getSpecEnvelope(formId, versionId).get('spec');
    }

    /**
     * The same spec as getSpec, with the id of the version it came from.
     * The viewer needs that id: lookup search and signed-in Autofill are
     * both asked "which published version?" (IMPL_PLAN_F2_AUTOFILL 6.0), and
     * a form loaded by form id alone never learned it. The form id comes
     * back too, for a form opened by version id alone.
     *
     * Not cacheable: after a republish a cached answer would name a version
     * that is no longer active, and lookup search refuses those.
     */
    @AuraEnabled
    public static Map<String, Object> getSpecEnvelope(Id formId, Id versionId) {
        try {
            List<Form_Version__c> versions;
            if (versionId != null) {
                versions = [
                    SELECT
                        Id,
                        Form__c,
                        Spec_JSON__c,
                        Spec_JSON_2__c,
                        Spec_JSON_3__c
                    FROM Form_Version__c
                    WHERE Id = :versionId
                    WITH USER_MODE
                    LIMIT 1
                ];
            } else if (formId != null) {
                versions = [
                    SELECT
                        Id,
                        Form__c,
                        Spec_JSON__c,
                        Spec_JSON_2__c,
                        Spec_JSON_3__c
                    FROM Form_Version__c
                    WHERE
                        Form__c = :formId
                        AND Status__c = :FormVersionTriggerHandler.PUBLISHED
                    WITH USER_MODE
                    ORDER BY Version_Number__c DESC
                    LIMIT 1
                ];
            } else {
                throw new AuraHandledException(
                    'A form Id or version Id is required.'
                );
            }
            if (
                versions.isEmpty() ||
                String.isBlank(FinalSpecStore.read(versions[0]))
            ) {
                throw new AuraHandledException(
                    'No published specification found for this form.'
                );
            }
            return new Map<String, Object>{
                'versionId' => versions[0].Id,
                'formId' => versions[0].Form__c,
                'spec' => FinalFormulaSpec.forBrowser(
                    FinalSpecStore.read(versions[0])
                ),
                'timeZone' => UserInfo.getTimeZone().getID()
            };
        } catch (AuraHandledException e) {
            throw e;
        } catch (Exception e) {
            throw new AuraHandledException('The form could not be loaded.');
        }
    }

    /**
     * Resolve-at-publish (BUILD_PHASES P2): publishes
     * the given spec. The contract is enforced HERE, not trusted from the
     * client: a publishable spec must be v1 and carry a non-empty
     * `resolved.tokens` snapshot — the published render never runs the theme
     * pipeline. The draft row itself becomes the Published version (keeping
     * its number) and FormVersionTrigger archives the previous one, all in
     * one transaction under a lock on the form (review 2026-12-01, 7-1).
     */
    @AuraEnabled
    public static Id publishSpec(Id formId, String specJson) {
        return publishSpecInternal(formId, specJson, null);
    }

    /**
     * Promotes the draft only if it is still the one Studio last saved.
     * @param formId The form whose draft will be promoted.
     * @param specJson The saved specification with the resolved theme added.
     * @param baseStamp The stamp returned by Studio's final checked save.
     * @return The promoted version Id.
     */
    @AuraEnabled
    public static Id publishSpecChecked(
        Id formId,
        String specJson,
        String baseStamp
    ) {
        if (String.isBlank(baseStamp)) {
            throw FinalMappingRules.refusal('A stamp is required.');
        }
        return publishSpecInternal(formId, specJson, baseStamp);
    }

    private static Id publishSpecInternal(
        Id formId,
        String specJson,
        String baseStamp
    ) {
        if (formId == null || String.isBlank(specJson)) {
            throw new AuraHandledException(
                'A form Id and a specification are required.'
            );
        }
        // An archived form stays archived until Restore (review 7-5).
        FinalStudioController.refuseIfArchived(formId);
        Map<String, Object> spec;
        try {
            spec = (Map<String, Object>) JSON.deserializeUntyped(specJson);
        } catch (Exception e) {
            throw new AuraHandledException(
                'The specification is not valid JSON.'
            );
        }
        if ((Integer) spec.get('specVersion') != 1) {
            throw new AuraHandledException(
                'Unsupported specification version.'
            );
        }
        Object resolvedObj = spec.get('resolved');
        Map<String, Object> resolved = resolvedObj instanceof Map<String, Object>
            ? (Map<String, Object>) resolvedObj
            : null;
        Object tokensObj = resolved == null ? null : resolved.get('tokens');
        Map<String, Object> tokens = tokensObj instanceof Map<String, Object>
            ? (Map<String, Object>) tokensObj
            : null;
        if (tokens == null || tokens.isEmpty()) {
            throw new AuraHandledException(
                'Only resolved specifications can be published — the resolved.tokens snapshot is missing.'
            );
        }

        // Calculated answers (#78 §11): Apex compiles every formula here,
        // ignoring any render/compiled the browser sent, and refuses loops.
        if (FinalFormulaSpec.hasFormulas(spec)) {
            FinalFormulaSpec.compileForPublish(spec);
            specJson = JSON.serialize(spec);
        }

        // The org decides how files travel, whatever the caller sent.
        if (FinalUploadPolicy.forPublish(spec)) {
            specJson = JSON.serialize(spec);
        }

        // Server-side Autofill validation (IMPL_PLAN_AUTOFILL_RULES §9)
        FinalUploadPolicy.validateSpec(spec);
        FinalAutofillValidator.validateForPublish(formId, spec);

        // Mapping validation (FREEFORM_F2_MAPPING_SPEC D38). This is the gate:
        // the dialog only shows the same results, and an @AuraEnabled method
        // can be called without the dialog.
        FinalMappingValidator.validateForPublish(formId, spec);

        // Choice options need a label and a unique value (owner 2026-09-27).
        List<FinalPublishWarnings.ChoiceProblem> badChoices = FinalPublishWarnings.choiceOptionProblems(
            spec
        );
        if (!badChoices.isEmpty()) {
            throw FinalMappingRules.refusal(badChoices[0].text);
        }

        // A consent checkbox needs its label (accessibility R3).
        List<FinalPublishWarnings.ChoiceProblem> badConsents = FinalPublishWarnings.consentLabelProblems(
            spec
        );
        if (!badConsents.isEmpty()) {
            throw FinalMappingRules.refusal(badConsents[0].text);
        }

        // Fill from a link (DEFERRED 56): tags, link-fillable questions,
        // choice defaults and tracking fields. Imported specs included.
        List<FinalPublishWarnings.ChoiceProblem> badLinks = FinalPublishWarnings.linkProblems(
            spec
        );
        if (!badLinks.isEmpty()) {
            throw FinalMappingRules.refusal(badLinks[0].text);
        }

        // After-submit outcomes (DEFERRED 79): conditions and web addresses.
        List<FinalPublishWarnings.ChoiceProblem> badOutcomes = FinalOutcomes.problems(
            spec
        );
        if (!badOutcomes.isEmpty()) {
            throw FinalMappingRules.refusal(badOutcomes[0].text);
        }

        // A record lookup must say what it searches (IMPL_PLAN_F2_AUTOFILL
        // 6.0); the publish dialog shows the same, but this is the gate.
        List<Map<String, Object>> unnamed = FinalPublishWarnings.lookupsWithoutObject(
            spec
        );
        if (!unnamed.isEmpty()) {
            Object label = unnamed[0].get('label');
            throw FinalMappingRules.refusal(
                'Choose which object “' +
                    (label instanceof String
                        ? (String) label
                        : 'A record lookup') +
                    '” searches before publishing.'
            );
        }

        // Repeating groups (IMPL_PLAN_RELATED_RECORDS §5): entry limits a
        // respondent can meet, through the same check imports use; and, on a
        // Form, a child object and link field that really point at the
        // form's object. Normal Publish checked neither before.
        List<String> badLimits = FinalPublishWarnings.repeatLimitProblems(spec);
        if (!badLimits.isEmpty()) {
            throw FinalMappingRules.refusal(badLimits[0]);
        }
        validateRepeatLinks(spec);

        // Every field a question is linked to still exists and the author
        // can use it; submit would silently drop answers to a missing one
        // (review 7-6). The publish dialog shows the same list.
        List<FinalPublishWarnings.ChoiceProblem> badFields = FinalPublishWarnings.bindingProblems(
            spec
        );
        if (!badFields.isEmpty()) {
            throw FinalMappingRules.refusal(badFields[0].text);
        }

        Savepoint sp = Database.setSavepoint();
        try {
            // One publish (or first draft save) at a time per form: two
            // clicks at once would otherwise each make their own live
            // version (review 2026-12-01, 7-1). The second waits here.
            FinalStudioController.lockForm(formId);
            FinalStudioController.refuseIfArchived(formId);
            List<Form_Version__c> versions = [
                SELECT
                    Id,
                    Version_Number__c,
                    Status__c,
                    Spec_JSON__c,
                    Spec_JSON_2__c,
                    Spec_JSON_3__c
                FROM Form_Version__c
                WHERE Form__c = :formId
                WITH USER_MODE
                ORDER BY Version_Number__c DESC NULLS LAST
            ];
            Form_Version__c active = FinalStudioController.liveOf(versions);
            Form_Version__c draft = FinalStudioController.draftOf(
                versions,
                active
            );

            if (
                baseStamp != null &&
                (draft == null ||
                FinalStudioController.stampOf(FinalSpecStore.read(draft)) !=
                baseStamp)
            ) {
                throw FinalMappingRules.refusal(
                    FinalStudioController.STALE_REFUSAL
                );
            }

            Boolean disclosureChanged = false;
            if (
                active != null && String.isNotBlank(FinalSpecStore.read(active))
            ) {
                try {
                    Map<String, Object> oldSpec = (Map<String, Object>) JSON.deserializeUntyped(
                        FinalSpecStore.read(active)
                    );
                    disclosureChanged = FinalAutofillService.hasGuestDisclosureChanged(
                        oldSpec,
                        spec
                    );
                } catch (Exception ignore) {
                    disclosureChanged = true;
                }
            }

            Decimal engineVersion;
            Object ev = resolved.get('engineVersion');
            engineVersion = ev instanceof Decimal
                ? (Decimal) ev
                : (ev instanceof Integer ? Decimal.valueOf((Integer) ev) : 1);

            // Publish PROMOTES the draft: it keeps the number it got when it
            // was created, so numbers never skip. With no draft (a publish
            // straight after the last one), the next number is minted here,
            // under the lock. FormVersionTrigger archives the old live one.
            Decimal number_x = draft != null
                ? draft.Version_Number__c
                : FinalStudioController.nextVersionNumber(versions);
            Form_Version__c published = new Form_Version__c(
                Name = 'v' + number_x.intValue(),
                Status__c = FormVersionTriggerHandler.PUBLISHED,
                Engine_Version__c = engineVersion
            );
            FinalSpecStore.write(published, specJson);
            if (draft != null) {
                published.Id = draft.Id;
                update as user published;
            } else {
                published.Form__c = formId;
                published.Version_Number__c = number_x;
                insert as user published;
            }

            // Gate writer (Phase A1.5): publishing marks the form Published and
            // stamps when. Status__c = 'Published' is the guest gate's FIRST
            // condition (FinalGuestController).
            // If guest disclosures changed, invalidate prior personalized links (IMPL_PLAN_AUTOFILL_RULES §7).
            Form__c formUpdate = new Form__c(
                Id = formId,
                Status__c = 'Published',
                Published_Date__c = Datetime.now()
            );
            if (disclosureChanged) {
                formUpdate.Links_Invalidated_On__c = Datetime.now();
            }
            update as user formUpdate;
            // A guest-loadable form needs the ticket signing keys. Publish is
            // the one authenticated moment every such form passes through
            // (guests only read keys). Creates when missing, never rotates.
            FinalLinkKeys.load(true);
            // Held copies and old rows need the 10-minute job. Never throws.
            FinalEmailService.Settings emails = FinalEmailService.settingsOf(
                spec
            );
            if (emails.copy || !emails.team.isEmpty()) {
                FinalEmailRetryJob.start();
            }
            return published.Id;
        } catch (FinalSpecStore.TooLargeException e) {
            Database.rollback(sp);
            AuraHandledException tooLarge = new AuraHandledException(
                e.getMessage()
            );
            tooLarge.setMessage(e.getMessage());
            throw tooLarge;
        } catch (Exception e) {
            Database.rollback(sp);
            String message = e.getMessage();
            if (
                e instanceof AuraHandledException &&
                (message == FinalStudioController.STALE_REFUSAL ||
                message == FinalStudioController.ARCHIVED_REFUSAL)
            ) {
                throw e;
            }
            throw new AuraHandledException('Publishing failed: ' + message);
        }
    }

    /** Every group on a Form must create its records through a link field
     *  that points at the form's object (FinalSpecDescribeValidator). */
    private static void validateRepeatLinks(Map<String, Object> spec) {
        String formType = FinalFormTypes.fromSpecOrDefault(
            spec,
            FinalFormTypes.FORM
        );
        if (formType != FinalFormTypes.FORM) {
            return;
        }
        Object formObj = spec.get('form');
        String target = formObj instanceof Map<String, Object>
            ? (String) ((Map<String, Object>) formObj).get('targetObject')
            : null;
        Object pagesObj = spec.get('pages');
        if (!(pagesObj instanceof List<Object>)) {
            return;
        }
        for (Object pageObj : (List<Object>) pagesObj) {
            if (!(pageObj instanceof Map<String, Object>)) {
                continue;
            }
            Object secs = ((Map<String, Object>) pageObj).get('sections');
            if (!(secs instanceof List<Object>)) {
                continue;
            }
            for (Object secObj : (List<Object>) secs) {
                if (!(secObj instanceof Map<String, Object>)) {
                    continue;
                }
                Map<String, Object> sec = (Map<String, Object>) secObj;
                Object repeatObj = sec.get('repeat');
                if (!(repeatObj instanceof Map<String, Object>)) {
                    continue;
                }
                // a copy: publishing stores the spec exactly as sent
                Map<String, Object> repeat = new Map<String, Object>(
                    (Map<String, Object>) repeatObj
                );
                String title = (String) sec.get('title');
                String name = String.isBlank(title)
                    ? 'A repeating group'
                    : '“' + title + '”';
                String childObject;
                try {
                    childObject = FinalSpecDescribeValidator.validateRepeat(
                        repeat,
                        target
                    );
                } catch (Exception e) {
                    throw FinalMappingRules.refusal(
                        name + ' can’t be published: ' + e.getMessage()
                    );
                }
                // Fill on new records (P2.6): every field exists, can be
                // created, isn't a question or the link, and its value fits
                String fillProblem = FinalRepeatFill.problem(
                    repeat,
                    sec.get('elements') instanceof List<Object>
                        ? (List<Object>) sec.get('elements')
                        : null,
                    target,
                    childObject
                );
                if (fillProblem != null) {
                    throw FinalMappingRules.refusal(
                        name + ' can’t be published: ' + fillProblem
                    );
                }
                // Its "Show" conditions must compile: the related list on a
                // record page loads through them, with the same compiler.
                Object showObj = repeat.get('show');
                if (showObj instanceof Map<String, Object>) {
                    FinalLookupService.Compiled c = FinalLookupService.compile(
                        (Map<String, Object>) showObj,
                        null,
                        childObject
                    );
                    if (c.blocked) {
                        throw FinalMappingRules.refusal(
                            name + ' can’t be published: ' + c.blockedReason
                        );
                    }
                    String recordProblem = FinalLookupService.recordPathProblem(
                        (Map<String, Object>) showObj,
                        target
                    );
                    if (recordProblem != null) {
                        throw FinalMappingRules.refusal(
                            name + ' can’t be published: ' + recordProblem
                        );
                    }
                }
            }
        }
    }
}
