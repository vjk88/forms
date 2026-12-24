/** Applies one atomic batch to Studio's current working copy. */
public with sharing class FinalAiChangeEngine {
    public class EditResult {
        public Boolean ok = false;
        public String message;
        public Integer failedChange;
        public String stamp;
        public List<String> changes = new List<String>();
        public List<String> warnings = new List<String>();
        public String studioUrl;
    }

    public static EditResult apply(
        Id formId,
        String stamp,
        String layer,
        String changesJson
    ) {
        if (
            formId == null ||
            String.isBlank(stamp) ||
            String.isBlank(changesJson)
        ) {
            return refusal(
                'Supply a form ID, the current stamp from Describe form, and a JSON list of changes.',
                null
            );
        }
        if (!FinalAiChangeCatalog.supportsLayer(layer)) {
            return refusal(
                'This change layer is unavailable. Read the installed Change guide.',
                null
            );
        }
        if (changesJson.length() > FinalSpecStore.MAX) {
            return refusal(
                'The change list is too large. Send a smaller list of changes.',
                null
            );
        }
        List<Object> changes;
        try {
            changes = FinalMappingRules.asList(
                JSON.deserializeUntyped(changesJson)
            );
        } catch (JSONException e) {
            return refusal('Changes must be a valid JSON list.', null);
        }
        if (
            changes.isEmpty() ||
            changes.size() > FinalAiChangeCatalog.MAX_CHANGES
        ) {
            return refusal(
                'Send a list of 1 to ' +
                    FinalAiChangeCatalog.MAX_CHANGES +
                    ' changes.',
                null
            );
        }

        Boolean updatesStructure = layer == FinalAiChangeCatalog.STRUCTURE;
        Boolean preservesInputKeys = layer == FinalAiChangeCatalog.TRANSLATIONS;
        Integer changeNumber;
        try {
            List<Form__c> forms = [
                SELECT Id, Form_Type__c, Status__c, Primary_Context_Object__c
                FROM Form__c
                WHERE Id = :formId
                WITH USER_MODE
            ];
            if (forms.isEmpty()) {
                return refusal(
                    'This form is unavailable. Check the ID and your Salesforce permissions.',
                    null
                );
            }
            Form__c form = forms[0];
            if (form.Status__c == 'Archived') {
                return refusal(FinalStudioController.ARCHIVED_REFUSAL, null);
            }
            FinalStudioController.WorkingCopy copy = FinalStudioController.readWorkingCopies(
                    new Set<Id>{ formId }
                )
                .get(formId);
            if (String.isBlank(copy?.specJson)) {
                return refusal('This form has no specification to edit.', null);
            }
            if (!FinalStudioController.stampOf(copy.specJson).equals(stamp)) {
                return refusal(staleMessage(), null);
            }

            String kind = FinalFormTypes.fromPicklist(form.Form_Type__c);
            Map<String, Object> spec = FinalMappingRules.asMap(
                JSON.deserializeUntyped(copy.specJson)
            );
            if (spec == null) {
                return refusal(
                    'The saved specification needs repair in Studio.',
                    null
                );
            }
            // A translation edit can receive legacy page and rule position keys
            // from Describe. Migrate them only after the last operation accepts them.
            if (!preservesInputKeys) {
                FinalAiTranslationSpec.ensureAuthoringIds(spec);
            }
            List<FinalAiTranslationSpec.Text> before = !preservesInputKeys
                ? FinalAiTranslationSpec.listTexts(spec)
                : null;
            FinalAiStructureDependencies.Snapshot original = updatesStructure
                ? FinalAiStructureDependencies.inspect(spec)
                : null;
            FinalAiStructureDependencies.Snapshot last = original;
            Map<String, Integer> changedElements = new Map<String, Integer>();
            Set<String> earlierWarnings = updatesStructure
                ? publishWarnings(spec).keySet()
                : null;
            Set<String> previousAutofillProblems;
            Map<String, Integer> autofillChangeByRule = new Map<String, Integer>();
            Integer lastAutofillChange;
            Boolean changesMapping = layer == FinalAiChangeCatalog.MAPPING;
            Set<String> mappingProblemsBefore = new Set<String>();
            Map<String, Integer> mappingChangeByStep = new Map<String, Integer>();
            Set<String> mappingStepIds;
            if (changesMapping) {
                for (
                    FinalMappingValidator.Diagnostic problem : FinalMappingValidator.validate(
                        spec,
                        formId
                    )
                ) {
                    mappingProblemsBefore.add(
                        FinalAiMapping.diagnosticKey(problem)
                    );
                }
                mappingStepIds = FinalAiMapping.stepIds(spec);
            }

            EditResult result = new EditResult();
            for (Integer index = 0; index < changes.size(); index++) {
                changeNumber = index + 1;
                Map<String, Object> change = FinalMappingRules.asMap(
                    changes[index]
                );
                if (!(change?.get('op') instanceof String)) {
                    return refusal(
                        'Each change needs an operation name from the Change guide.',
                        changeNumber
                    );
                }
                String name = (String) change.get('op');
                FinalAiChangeCatalog.Operation operation = FinalAiChangeCatalog.get(
                    name
                );
                if (operation == null) {
                    return refusal(
                        'Unknown operation "' +
                            name +
                            '". Use the installed Change guide.',
                        changeNumber
                    );
                }
                if (operation.layer != layer) {
                    return refusal(
                        'Use the ' +
                            operation.layer +
                            ' action for "' +
                            name +
                            '".',
                        changeNumber
                    );
                }
                Boolean changesAutofill =
                    layer == FinalAiChangeCatalog.RULES &&
                    name.endsWith('AutofillRule');
                Set<String> priorRuleIds;
                if (changesAutofill) {
                    if (previousAutofillProblems == null) {
                        previousAutofillProblems = new Set<String>();
                        for (
                            FinalAutofillValidator.Diagnostic problem : FinalAutofillValidator.validate(
                                spec,
                                formId
                            )
                        ) {
                            previousAutofillProblems.add(
                                FinalAiRules.diagnosticKey(problem)
                            );
                        }
                    }
                    priorRuleIds = FinalAiRules.autofillIds(spec);
                    lastAutofillChange = changeNumber;
                }

                result.changes.add(
                    operation.apply(
                        spec,
                        kind,
                        form.Primary_Context_Object__c,
                        change
                    )
                );
                if (changesMapping) {
                    String stepId = (String) change.get('stepId');
                    if (stepId == null) {
                        Set<String> currentIds = FinalAiMapping.stepIds(spec);
                        Set<String> added = currentIds.clone();
                        added.removeAll(mappingStepIds);
                        for (String id : added) {
                            mappingChangeByStep.put(id, changeNumber);
                        }
                        mappingStepIds = currentIds;
                    } else {
                        mappingChangeByStep.put(stepId, changeNumber);
                    }
                }
                if (changesAutofill) {
                    String id = (String) change.get('ruleId');
                    if (id != null) {
                        autofillChangeByRule.put(id, changeNumber);
                    } else {
                        Set<String> addedIds = FinalAiRules.autofillIds(spec);
                        addedIds.removeAll(priorRuleIds);
                        for (String newId : addedIds) {
                            autofillChangeByRule.put(newId, changeNumber);
                        }
                    }
                }

                if (
                    updatesStructure &&
                    (name.startsWith('move') || name.startsWith('remove'))
                ) {
                    FinalAiStructureDependencies.Snapshot current = FinalAiStructureDependencies.inspect(
                        spec
                    );
                    current.recordChanges(last, changedElements, changeNumber);
                    last = current;
                }
            }

            if (updatesStructure) {
                FinalAiStructureDependencies.Snapshot finalSnapshot = FinalAiStructureDependencies.inspect(
                    spec
                );
                Set<String> existingProblems = original.problemKeys();
                for (
                    FinalAiStructureDependencies.Problem problem : finalSnapshot.problems()
                ) {
                    if (!existingProblems.contains(problem.key)) {
                        Integer failed = changedElements.get(
                            problem.elementId
                        ) ?? changedElements.get(problem.ownerId) ??
                            changeNumber;
                        return refusal(problem.message, failed);
                    }
                }
            }
            if (preservesInputKeys) {
                FinalAiTranslationSpec.ensureAuthoringIds(spec);
            }

            if (previousAutofillProblems != null) {
                for (
                    FinalAutofillValidator.Diagnostic problem : FinalAutofillValidator.validate(
                        spec,
                        formId
                    )
                ) {
                    if (
                        !previousAutofillProblems.contains(
                            FinalAiRules.diagnosticKey(problem)
                        )
                    ) {
                        Integer failed = autofillChangeByRule.get(
                            problem.ruleId
                        ) ?? lastAutofillChange;
                        return refusal(
                            problem.message +
                            ' Check the rule in Studio’s Autofill editor.',
                            failed
                        );
                    }
                }
            }

            if (changesMapping) {
                for (
                    FinalMappingValidator.Diagnostic problem : FinalMappingValidator.validate(
                        spec,
                        formId
                    )
                ) {
                    if (
                        mappingProblemsBefore.contains(
                            FinalAiMapping.diagnosticKey(problem)
                        )
                    ) {
                        continue;
                    }
                    if (problem.severity == FinalMappingValidator.BLOCKER) {
                        Integer failed = FinalAiMapping.diagnosticChange(
                            spec,
                            problem,
                            mappingChangeByStep
                        );
                        return refusal(problem.message, failed ?? changeNumber);
                    }
                    result.warnings.add(problem.message);
                }
            }

            List<FinalAiTranslationSpec.Text> after = FinalAiTranslationSpec.listTexts(
                spec
            );
            if (!preservesInputKeys) {
                result.warnings.addAll(
                    FinalAiTranslationSpec.changedWarnings(spec, before, after)
                );
            }
            if (updatesStructure) {
                Map<String, String> currentWarnings = publishWarnings(spec);
                for (String key : currentWarnings.keySet()) {
                    if (!earlierWarnings.contains(key)) {
                        result.warnings.add(currentWarnings.get(key));
                    }
                }
            }
            FinalAiTranslationSpec.pruneTranslations(spec, after);

            spec.remove('resolved');
            String json = JSON.serialize(spec);
            if (json.length() > FinalSpecStore.MAX) {
                return refusal(
                    'The form exceeds the saved specification limit. Send fewer changes or split the form.',
                    changeNumber
                );
            }
            result.studioUrl = FinalStudioController.studioUrl(formId);
            Map<String, Object> saved = FinalStudioController.saveDraftChecked(
                formId,
                json,
                stamp
            );
            result.ok = true;
            result.stamp = (String) saved.get('stamp');
            return result;
        } catch (FinalAiChangeCatalog.RefusalException e) {
            return refusal(e.getMessage(), changeNumber);
        } catch (FinalSpecDescribeValidator.DescribeException e) {
            return refusal(
                e.getMessage() +
                ' Use Describe object fields or adjust the question in Studio.',
                changeNumber
            );
        } catch (AuraHandledException e) {
            String message = e.getMessage();
            if (message == FinalStudioController.STALE_REFUSAL) {
                return refusal(staleMessage(), null);
            }
            return refusal(
                message == 'Script-thrown exception'
                    ? 'The draft could not be saved. Check your permissions and Studio.'
                    : message,
                null
            );
        } catch (QueryException e) {
            return refusal(
                'The draft could not be read. Check your Salesforce permissions.',
                null
            );
        } catch (JSONException e) {
            return refusal(
                'The saved specification needs repair in Studio.',
                null
            );
        }
    }

    private static Map<String, String> publishWarnings(
        Map<String, Object> spec
    ) {
        Map<String, String> result = new Map<String, String>();
        List<FinalPublishWarnings.ChoiceProblem> warnings = FinalPublishWarnings.choiceOptionProblems(
            spec
        );
        warnings.addAll(FinalPublishWarnings.bindingProblems(spec));
        warnings.addAll(FinalPublishWarnings.namelessPictures(spec));
        warnings.addAll(FinalPublishWarnings.linkProblems(spec));
        warnings.addAll(FinalOutcomes.problems(spec));
        for (FinalPublishWarnings.ChoiceProblem warning : warnings) {
            String reason = warning.label == null
                ? warning.text
                : warning.text.replace('“' + warning.label + '”', 'this item');
            result.put(warning.elementId + ':' + reason, warning.text);
        }
        return result;
    }

    private static EditResult refusal(String message, Integer changeNumber) {
        EditResult result = new EditResult();
        result.failedChange = changeNumber;
        result.message = changeNumber == null
            ? message
            : 'Change ' + changeNumber + ': ' + message;
        return result;
    }

    private static String staleMessage() {
        return 'The draft changed since you read it. Call Describe form again before retrying.';
    }
}
