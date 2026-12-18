/**
 * Reads one Freeform submission back (FREEFORM_SPEC §8).
 *
 * The rule that shapes this class: a submission is rendered from the version
 * that was FILLED IN, never from the current draft (D19). Renaming a question
 * must not re-word an answer someone already gave, and a question added last
 * week must not appear as "No answer" on a submission from last month. The
 * version is already on the record; this class simply refuses to look
 * anywhere else.
 *
 * USER_MODE throughout: the reader sees a submission only if they can read it.
 */
public with sharing class FinalSubmissionController {
    /**
     * @param submissionId a Form_Submission__c id
     * @return submission header, its version's spec, and its answer rows
     */
    @AuraEnabled(cacheable=true)
    public static Map<String, Object> getSubmission(Id submissionId) {
        if (submissionId == null) {
            throw new AuraHandledException('A submission is required.');
        }
        List<Form_Submission__c> found = [
            SELECT
                Id,
                Name,
                Submitted_Date__c,
                Completion_Time_Seconds__c,
                Submitted_By__c,
                Submitted_By__r.Name,
                Form__c,
                Form__r.Name,
                Form_Version__c,
                Form_Version__r.Version_Number__c,
                Form_Version__r.Spec_JSON__c,
                Form_Version__r.Spec_JSON_2__c,
                Form_Version__r.Spec_JSON_3__c
            FROM Form_Submission__c
            WHERE Id = :submissionId
            WITH USER_MODE
            LIMIT 1
        ];
        if (found.isEmpty()) {
            // Indistinguishable from "does not exist" on purpose.
            throw new AuraHandledException('That submission is not available.');
        }
        Form_Submission__c sub = found[0];

        List<Map<String, Object>> answers = new List<Map<String, Object>>();
        for (Form_Submission_Answer__c a : [
            SELECT
                Element_Key__c,
                Label_Snapshot__c,
                Answer_Type__c,
                Value_Unparsed__c,
                Entry_Index__c,
                Text_Value__c,
                Numeric_Value__c,
                Boolean_Value__c,
                Date_Value__c,
                DateTime_Value__c,
                Selected_Options_JSON__c,
                Value_JSON__c
            FROM Form_Submission_Answer__c
            WHERE Form_Submission__c = :submissionId
            WITH USER_MODE
            ORDER BY Entry_Index__c NULLS FIRST, Element_Key__c
        ]) {
            answers.add(
                new Map<String, Object>{
                    'elementKey' => a.Element_Key__c,
                    'label' => a.Label_Snapshot__c,
                    'answerType' => a.Answer_Type__c,
                    'unparsed' => a.Value_Unparsed__c,
                    'entryIndex' => a.Entry_Index__c,
                    'text' => a.Text_Value__c,
                    'number' => a.Numeric_Value__c,
                    'checked' => a.Boolean_Value__c,
                    'date' => a.Date_Value__c,
                    'dateTime' => a.DateTime_Value__c,
                    'options' => a.Selected_Options_JSON__c,
                    // a calculated answer saved in error reads #Error! (#78)
                    'error' => FinalSubmitService.isCalculatedError(
                        a.Value_JSON__c
                    )
                }
            );
        }

        Map<String, Object> data = new Map<String, Object>{
            'submissionNumber' => sub.Name,
            'formName' => sub.Form__r == null ? null : sub.Form__r.Name,
            'versionNumber' => sub.Form_Version__r == null
                ? null
                : sub.Form_Version__r.Version_Number__c,
            'submittedDate' => sub.Submitted_Date__c,
            'submittedBy' => sub.Submitted_By__r == null
                ? null
                : sub.Submitted_By__r.Name,
            'completionSeconds' => sub.Completion_Time_Seconds__c,
            // The spec AS PUBLISHED when this submission was filled in.
            // the server's formulas stay on the server (#78)
            'specJson' => sub.Form_Version__r == null
                ? null
                : FinalFormulaSpec.forBrowser(
                      FinalSpecStore.read(sub.Form_Version__r)
                  ),
            'answers' => answers,
            'files' => fileLinks(submissionId)
        };
        addSubmissionContext(submissionId, data);
        // The respondent's language is optional header metadata. The published
        // version supplies the wording even if Language__c is inaccessible.
        String sourceLanguage = publishedLanguage(
            (String) data.get('specJson')
        );
        if (sourceLanguage != null) {
            data.put(
                'defaultLabels',
                FinalGuestController.translatedLabels(
                    sourceLanguage,
                    new List<String>{
                        'Final_Run_Disagree',
                        'Final_Run_Neutral',
                        'Final_Run_Agree',
                        'Final_Run_StronglyAgree',
                        'Final_Run_Yes',
                        'Final_Run_No'
                    }
                )
            );
        }
        return data;
    }

    /** Read only languages.default without building a second copy of a large spec. */
    @TestVisible
    private static String publishedLanguage(String source) {
        if (String.isBlank(source) || !source.contains('"languages"')) {
            return null;
        }
        try {
            JSONParser parser = JSON.createParser(source);
            parser.nextToken();
            if (
                seekField(parser, 'languages') &&
                seekField(parser, 'default') &&
                parser.getCurrentToken() == JSONToken.VALUE_STRING
            ) {
                return FinalSpecLanguage.normalize(parser.getText());
            }
        } catch (System.JSONException ex) {
            // The reader can still show the saved answers without a usable spec.
            return null;
        }
        return null;
    }

    /** Leave the cursor at the named value, skipping unrelated nested objects. */
    private static Boolean seekField(JSONParser parser, String key) {
        if (parser.getCurrentToken() != JSONToken.START_OBJECT) {
            return false;
        }
        while (parser.nextToken() == JSONToken.FIELD_NAME) {
            String field = parser.getText();
            parser.nextToken();
            if (key.equals(field)) {
                return true;
            }
            parser.skipChildren();
        }
        return false;
    }

    /** Older reader permissions can omit either optional field. */
    private static void addSubmissionContext(
        Id submissionId,
        Map<String, Object> data
    ) {
        Map<String, Schema.SObjectField> fields = new Map<String, Schema.SObjectField>{
            'language' => Form_Submission__c.Language__c,
            'questionVisibilityJson' => Form_Submission__c.Question_Visibility_JSON__c
        };
        List<String> readable = new List<String>();
        for (Schema.SObjectField field : fields.values()) {
            if (field.getDescribe().isAccessible()) {
                readable.add(field.getDescribe().getName());
            }
        }
        if (readable.isEmpty())
            return;
        List<SObject> rows = Database.queryWithBinds(
            'SELECT ' +
                String.join(readable, ',') +
                ' FROM Form_Submission__c WHERE Id = :submissionId',
            new Map<String, Object>{ 'submissionId' => submissionId },
            AccessLevel.USER_MODE
        );
        if (rows.isEmpty())
            return;
        for (String key : fields.keySet()) {
            String name = fields.get(key).getDescribe().getName();
            if (readable.contains(name))
                data.put(key, rows[0].get(name));
        }
    }

    /** Files attached to the submission itself, newest first. */
    private static List<Map<String, Object>> fileLinks(Id submissionId) {
        List<Map<String, Object>> out = new List<Map<String, Object>>();
        Set<Id> docIds = new Set<Id>();
        for (ContentDocumentLink link : [
            SELECT ContentDocumentId
            FROM ContentDocumentLink
            WHERE LinkedEntityId = :submissionId
        ]) {
            docIds.add(link.ContentDocumentId);
        }
        if (docIds.isEmpty()) {
            return out;
        }
        for (ContentVersion cv : [
            SELECT Id, Title, FileExtension, ContentSize, ContentDocumentId
            FROM ContentVersion
            WHERE ContentDocumentId IN :docIds AND IsLatest = TRUE
            WITH USER_MODE
            ORDER BY CreatedDate DESC
        ]) {
            out.add(
                new Map<String, Object>{
                    'id' => cv.Id,
                    'documentId' => cv.ContentDocumentId,
                    'title' => cv.Title,
                    'extension' => cv.FileExtension,
                    'size' => cv.ContentSize
                }
            );
        }
        return out;
    }
}
