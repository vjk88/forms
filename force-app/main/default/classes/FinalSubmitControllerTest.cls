@IsTest
private class FinalSubmitControllerTest {
    private static Id makeActiveVersion(String targetObject, String pagesJson) {
        Form__c f = new Form__c(
            Name = 'Submit test',
            Status__c = 'Published',
            Layout_Config__c = '{}',
            Schema_Snapshot__c = '{}',
            Primary_Context_Object__c = targetObject
        );
        insert f;
        Form_Version__c v = new Form_Version__c(
            Form__c = f.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Engine_Version__c = 1,
            Spec_JSON__c = '{"specVersion":1,"form":{"targetObject":"' +
                targetObject +
                '"},"pages":' +
                pagesJson +
                '}'
        );
        insert v;
        return v.Id;
    }

    @IsTest
    static void submitByFormIdRefusesDraftOnlyForm() {
        Map<String, Object> created = FinalFormCreateController.createForm(
            'Never published',
            'Contact',
            'stepper',
            'nordic',
            null
        );
        Id formId = (Id) created.get('formId');

        Test.startTest();
        try {
            FinalSubmitController.submitForm(formId, null, '{}');
            Assert.fail('A draft-only form has no published submit target');
        } catch (AuraHandledException e) {
            Assert.isNotNull(
                e.getMessage(),
                'submit returns a handled refusal'
            );
        }
        Test.stopTest();

        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Form_Submission__c],
            'nothing was recorded'
        );
    }

    @IsTest
    static void mapsAnswersCoercesTypesAndInserts() {
        Id versionId = makeActiveVersion(
            'Contact',
            '[{"id":"pg_1","sections":[{"id":"sec_1","elements":[' +
                '{"id":"el_ln","type":"field","binding":{"object":"Contact","field":"LastName"}},' +
                '{"id":"el_em","type":"field","binding":{"object":"Contact","field":"Email"}},' +
                '{"id":"el_bd","type":"field","binding":{"object":"Contact","field":"Birthdate"}},' +
                '{"id":"el_dnc","type":"field","binding":{"object":"Contact","field":"DoNotCall"}},' +
                '{"id":"el_unbound","type":"field"}' +
                ']}]}]'
        );
        String payload = JSON.serialize(
            new Map<String, Object>{
                'answers' => new Map<String, Object>{
                    'el_ln' => 'Riley',
                    'el_em' => 'riley@example.com',
                    'el_bd' => '1990-04-01',
                    'el_dnc' => true,
                    'el_unbound' => 'ignored',
                    'el_ghost' => 'ignored too'
                }
            }
        );

        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            versionId,
            payload
        );
        Test.stopTest();

        Contact saved = [
            SELECT LastName, Email, Birthdate
            FROM Contact
            WHERE Id = :res.recordId
        ];
        Assert.areEqual('Riley', saved.LastName);
        Assert.areEqual('riley@example.com', saved.Email);
        Assert.areEqual(Date.newInstance(1990, 4, 1), saved.Birthdate);
        // DoNotCall stays in the payload to exercise boolean coercion, but
        // its FLS is org-dependent (stripInaccessible may drop it) — no
        // persisted assert.
        Assert.areEqual(0, res.childCount);
    }

    @IsTest
    static void repeatsInsertChildrenLinkedToTheParent() {
        // parent Contact / child Case — this dev org blocks EVERY Account
        // insert (joke always-true rule) and assets demand account-parented
        // contacts; cases parent to contacts freely
        Id versionId = makeActiveVersion(
            'Contact',
            '[{"id":"pg_1","sections":[' +
                '{"id":"sec_1","elements":[{"id":"el_ln","type":"field","binding":{"object":"Contact","field":"LastName"}}]},' +
                '{"id":"sec_rep","repeat":{"childObject":"Case","relationshipField":"ContactId"},' +
                '"elements":[{"id":"el_an","type":"field","binding":{"object":"Case","field":"Subject"}}]}' +
                ']}]'
        );
        String payload = JSON.serialize(
            new Map<String, Object>{
                'answers' => new Map<String, Object>{ 'el_ln' => 'Parent' },
                'repeats' => new Map<String, Object>{
                    'sec_rep' => new List<Object>{
                        new Map<String, Object>{ 'el_an' => 'One' },
                        new Map<String, Object>{ 'el_an' => 'Two' },
                        new Map<String, Object>{ 'el_an' => '' } // blank entry inserts nothing
                    }
                }
            }
        );

        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            versionId,
            payload
        );
        Test.stopTest();

        Assert.areEqual(2, res.childCount);
        List<Case> kids = [
            SELECT Subject
            FROM Case
            WHERE ContactId = :res.recordId
            ORDER BY Subject
        ];
        Assert.areEqual(2, kids.size());
        Assert.areEqual('One', kids[0].Subject);
    }

    @IsTest
    static void aFailingChildRollsBackTheParent() {
        Id versionId = makeActiveVersion(
            'Contact',
            '[{"id":"pg_1","sections":[' +
                '{"id":"sec_1","elements":[{"id":"el_ln","type":"field","binding":{"object":"Contact","field":"LastName"}}]},' +
                '{"id":"sec_rep","repeat":{"childObject":"Asset","relationshipField":"ContactId"},' +
                '"elements":[' +
                '{"id":"el_an","type":"field","binding":{"object":"Asset","field":"Name"}},' +
                '{"id":"el_dt","type":"field","binding":{"object":"Asset","field":"InstallDate"}}' +
                ']}' +
                ']}]'
        );
        String payload = JSON.serialize(
            new Map<String, Object>{
                'answers' => new Map<String, Object>{ 'el_ln' => 'Doomed' },
                'repeats' => new Map<String, Object>{
                    'sec_rep' => new List<Object>{
                        new Map<String, Object>{
                            'el_an' => 'Bad',
                            'el_dt' => 'not-a-date'
                        }
                    }
                }
            }
        );

        Integer before = [
            SELECT COUNT()
            FROM Contact
            WHERE LastName = 'Doomed'
        ];
        try {
            FinalSubmitController.submitForm(null, versionId, payload);
            Assert.fail('should throw');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }
        Assert.areEqual(
            before,
            [SELECT COUNT() FROM Contact WHERE LastName = 'Doomed'],
            'parent rolled back with the failing child'
        );
    }

    @IsTest
    static void resolvesTheActiveVersionFromTheFormId() {
        Form__c f = new Form__c(
            Name = 'Active pick',
            Status__c = 'Published',
            Layout_Config__c = '{}',
            Schema_Snapshot__c = '{}',
            Primary_Context_Object__c = 'Contact'
        );
        insert f;
        insert new Form_Version__c(
            Form__c = f.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Engine_Version__c = 1,
            Spec_JSON__c = '{"specVersion":1,"form":{"targetObject":"Contact"},"pages":[{"id":"pg_1","sections":[{"id":"sec_1","elements":[{"id":"el_ln","type":"field","binding":{"object":"Contact","field":"LastName"}}]}]}]}'
        );
        // an inactive DRAFT above it must NOT be the submit target
        insert new Form_Version__c(
            Form__c = f.Id,
            Version_Number__c = 2,
            Status__c = 'Draft',
            Engine_Version__c = 1,
            Spec_JSON__c = '{"specVersion":1,"form":{"targetObject":"Account"},"pages":[]}'
        );

        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            f.Id,
            null,
            '{"answers":{"el_ln":"ViaForm"}}'
        );
        Assert.areEqual(
            'ViaForm',
            [SELECT LastName FROM Contact WHERE Id = :res.recordId].LastName
        );
    }

    @IsTest
    static void guardsRejectMissingInputs() {
        try {
            FinalSubmitController.submitForm(null, null, '{}');
            Assert.fail('should throw');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }
        try {
            FinalSubmitController.submitForm(null, null, null);
            Assert.fail('should throw');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }
    }

    // ---- File upload (schema §8 `files`) -------------------------------

    /** One bound LastName + one `file` element, with optional accept config
     *  and an optional repeatable section holding a second file element (the
     *  §4.1 backstop case). */
    private static Id makeFileVersion(String accept, Boolean withRepeatFile) {
        String cfg = accept == null
            ? ''
            : ',"config":{"accept":"' + accept + '"}';
        String repeatSection = withRepeatFile
            ? ',{"id":"sec_rep","repeat":{"childObject":"Case","relationshipField":"ContactId"},' +
              '"elements":[{"id":"el_repfile","type":"file"}]}'
            : '';
        return makeActiveVersion(
            'Contact',
            '[{"id":"pg_1","sections":[{"id":"sec_1","elements":[' +
                '{"id":"el_ln","type":"field","binding":{"object":"Contact","field":"LastName"}},' +
                '{"id":"el_file","type":"file"' +
                cfg +
                '}' +
                ']}' +
                repeatSection +
                ']}]'
        );
    }

    private static String payloadWithFile(
        String elementId,
        String name,
        String b64
    ) {
        return JSON.serialize(
            new Map<String, Object>{
                'answers' => new Map<String, Object>{ 'el_ln' => 'Filer' },
                'files' => new List<Object>{
                    new Map<String, Object>{
                        'elementId' => elementId,
                        'name' => name,
                        'base64' => b64
                    }
                }
            }
        );
    }

    private static String b64Of(String content) {
        return EncodingUtil.base64Encode(Blob.valueOf(content));
    }

    @IsTest
    static void inlineFileReceiptsCompareContentsEvenWithTheSameFilename() {
        Id versionId = makeFileVersion(null, false);
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(
            payloadWithFile('el_file', 'notes.txt', b64Of('first'))
        );
        body.put(
            'meta',
            new Map<String, Object>{ 'submissionKey' => 'inline-file' }
        );
        String original = JSON.serialize(body);
        Test.startTest();
        Id target = FinalSubmitController.submitForm(null, versionId, original)
            .recordId;
        Id retried = FinalSubmitController.submitForm(null, versionId, original)
            .recordId;
        try {
            FinalSubmitController.submitForm(
                null,
                versionId,
                original.replace(b64Of('first'), b64Of('second'))
            );
            Assert.fail(
                'A replacement must not be acknowledged as the saved file'
            );
        } catch (AuraHandledException e) {
            Assert.isTrue(
                e.getMessage().contains('already saved'),
                'Explain the earlier save'
            );
        }
        Test.stopTest();
        Assert.areEqual(
            target,
            retried,
            'Unchanged retry confirms the first record'
        );
        Assert.areEqual(
            1,
            [SELECT COUNT() FROM Contact WHERE LastName = 'Filer'],
            'No duplicate contact'
        );
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM ContentDocumentLink
                WHERE LinkedEntityId = :target
            ],
            'No duplicate file'
        );
    }

    @IsTest
    static void attachesContentVersionToTheNewRecord() {
        Id versionId = makeFileVersion(null, false);

        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            versionId,
            payloadWithFile('el_file', 'notes.txt', b64Of('hello world'))
        );
        Test.stopTest();

        List<ContentDocumentLink> links = [
            SELECT ContentDocument.LatestPublishedVersion.Title
            FROM ContentDocumentLink
            WHERE LinkedEntityId = :res.recordId
        ];
        Assert.areEqual(1, links.size(), 'file links to the new record');
        Assert.areEqual(
            'notes.txt',
            links[0].ContentDocument.LatestPublishedVersion.Title
        );
    }

    /** The security boundary: an elementId that isn't an authored `file`
     *  element is refused, and the record rolls back with it. */
    @IsTest
    static void rejectsFilesForNonFileElements() {
        Id versionId = makeFileVersion(null, false);
        Integer before = [SELECT COUNT() FROM Contact];

        Test.startTest();
        try {
            FinalSubmitController.submitForm(
                null,
                versionId,
                payloadWithFile('el_ln', 'sneaky.txt', b64Of('nope'))
            );
            Assert.fail('should reject a non-file elementId');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }
        Test.stopTest();

        Assert.areEqual(before, [SELECT COUNT() FROM Contact], 'rolled back');
    }

    /** Schema §4.1 backstop: even if a spec somehow carries a file element
     *  inside a repeatable section, the server refuses it. */
    @IsTest
    static void rejectsFileElementInsideARepeatableSection() {
        Id versionId = makeFileVersion(null, true);

        Test.startTest();
        try {
            FinalSubmitController.submitForm(
                null,
                versionId,
                payloadWithFile('el_repfile', 'child.txt', b64Of('x'))
            );
            Assert.fail('§4.1: repeat-section file must be refused');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }
        Test.stopTest();
    }

    @IsTest
    static void rejectsDisallowedExtensions() {
        // denied outright, whatever the author configured
        Id anyType = makeFileVersion(null, false);
        try {
            FinalSubmitController.submitForm(
                null,
                anyType,
                payloadWithFile('el_file', 'payload.exe', b64Of('MZ'))
            );
            Assert.fail('executables are always refused');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }

        // outside the author's accept list
        Id pdfOnly = makeFileVersion('.pdf', false);
        try {
            FinalSubmitController.submitForm(
                null,
                pdfOnly,
                payloadWithFile('el_file', 'sheet.csv', b64Of('a,b'))
            );
            Assert.fail('accept list must be enforced server-side');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }

        // and the allowed one still lands
        FinalSubmitController.SubmitResult ok = FinalSubmitController.submitForm(
            null,
            pdfOnly,
            payloadWithFile('el_file', 'report.pdf', b64Of('%PDF-1.4'))
        );
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM ContentDocumentLink
                WHERE LinkedEntityId = :ok.recordId
            ]
        );
    }

    /** A forged contentType must not buy anything — the server derives the
     *  type from the name and never reads that field. */
    @IsTest
    static void ignoresClientSuppliedContentType() {
        Id pdfOnly = makeFileVersion('.pdf', false);
        String payload = JSON.serialize(
            new Map<String, Object>{
                'answers' => new Map<String, Object>{ 'el_ln' => 'Filer' },
                'files' => new List<Object>{
                    new Map<String, Object>{
                        'elementId' => 'el_file',
                        'name' => 'payload.exe',
                        'contentType' => 'application/pdf', // forged
                        'base64' => b64Of('MZ')
                    }
                }
            }
        );
        try {
            FinalSubmitController.submitForm(null, pdfOnly, payload);
            Assert.fail('contentType must not override the real extension');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }
    }

    @IsTest
    static void rejectsOversizeFileAndRollsBack() {
        Id versionId = makeFileVersion(null, false);
        Integer before = [SELECT COUNT() FROM Contact];
        // one char over the per-file cap, cheap to build (no real payload)
        String tooBig = 'A'.repeat(FinalSubmitService.MAX_FILE_B64_CHARS + 1);

        Test.startTest();
        try {
            FinalSubmitController.submitForm(
                null,
                versionId,
                payloadWithFile('el_file', 'big.txt', tooBig)
            );
            Assert.fail('oversize file must be refused');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }
        Test.stopTest();

        Assert.areEqual(before, [SELECT COUNT() FROM Contact], 'rolled back');
    }

    /**
     * The measurement IMPL_PLAN_FILE_UPLOAD §4.4 demands, walking the REAL
     * path — payloadJson → deserialize → decode — because that is where the
     * base64 is held three times at once. A decode-only check passes at sizes
     * the actual submit cannot survive, which is how the first draft of this
     * feature ended up with a 4.3 MB cap that blew heap on contact.
     *
     * If this fails, LOWER the constants; never raise the assertion.
     */
    @IsTest
    static void heapHeadroomHoldsAtTheCap() {
        Integer cap = FinalSubmitService.MAX_PAYLOAD_B64_CHARS;
        String b64 = 'A'.repeat(cap);
        String payloadJson = JSON.serialize(
            new Map<String, Object>{
                'answers' => new Map<String, Object>{ 'el_ln' => 'Filer' },
                'files' => new List<Object>{
                    new Map<String, Object>{
                        'elementId' => 'el_file',
                        'name' => 'f.pdf',
                        'base64' => b64
                    }
                }
            }
        );
        Map<String, Object> parsed = (Map<String, Object>) JSON.deserializeUntyped(
            payloadJson
        );
        List<Object> files = (List<Object>) parsed.get('files');
        Map<String, Object> first = (Map<String, Object>) files[0];
        Blob decoded = EncodingUtil.base64Decode((String) first.get('base64'));

        Assert.isTrue(decoded.size() > 0, 'decoded');
        // Headroom, not merely "did not throw": the real transaction still has
        // the spec, describe maps and the records to allocate after this.
        Integer used = Limits.getHeapSize();
        Integer ceiling = Limits.getLimitHeapSize();
        Assert.isTrue(
            used < (ceiling * 3) / 4,
            'a payload at the aggregate cap must leave a quarter of the heap ' +
                'for the rest of the submit — used ' +
                used +
                ' of ' +
                ceiling
        );
    }

    // Explicit edit targets override the legacy authoring saveMode hint.
    private static Id makeActiveUpdateVersion(
        String targetObject,
        String pagesJson
    ) {
        Form__c f = new Form__c(
            Name = 'Edit test',
            Status__c = 'Published',
            Layout_Config__c = '{}',
            Schema_Snapshot__c = '{}',
            Primary_Context_Object__c = targetObject
        );
        insert f;
        Form_Version__c v = new Form_Version__c(
            Form__c = f.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Engine_Version__c = 1,
            Spec_JSON__c = '{"specVersion":1,"form":{"targetObject":"' +
                targetObject +
                '","saveMode":"update"},"pages":' +
                pagesJson +
                '}'
        );
        insert v;
        return v.Id;
    }

    private static final String EDIT_PAGES =
        '[{"id":"pg_1","sections":[{"id":"sec_1","elements":[' +
        '{"id":"el_title","type":"field","binding":{"object":"Contact","field":"Title"}}' +
        ']}]}]';

    private static String editPayload(Id recordId, String title) {
        Map<String, Object> meta = new Map<String, Object>();
        if (recordId != null) {
            meta.put('existingRecordId', recordId);
        }
        return JSON.serialize(
            new Map<String, Object>{
                'answers' => new Map<String, Object>{ 'el_title' => title },
                'meta' => meta
            }
        );
    }

    @IsTest
    static void updateModeEditsTheRecordInsteadOfInsertingANewOne() {
        Contact c = new Contact(LastName = 'Vasquez', Title = 'Before');
        insert c;
        Integer before = [SELECT COUNT() FROM Contact];
        Id versionId = makeActiveUpdateVersion('Contact', EDIT_PAGES);

        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            versionId,
            editPayload(c.Id, 'After')
        );
        Test.stopTest();

        Assert.areEqual(c.Id, res.recordId, 'returns the EDITED record');
        Assert.areEqual(
            'After',
            [SELECT Title FROM Contact WHERE Id = :c.Id].Title,
            'the existing record was updated'
        );
        // The whole point: no second Contact appeared.
        Assert.areEqual(
            before,
            [SELECT COUNT() FROM Contact],
            'update mode must not INSERT a new record'
        );
    }

    // Review 2-1: emptying a field on a record page must CLEAR it. It used to
    // keep the old value while the save reported success.
    private static final String CLEAR_PAGES =
        '[{"id":"pg_1","sections":[{"id":"sec_1","elements":[' +
        '{"id":"el_title","type":"field","binding":{"object":"Contact","field":"Title"}},' +
        '{"id":"el_phone","type":"field","binding":{"object":"Contact","field":"Phone"}},' +
        '{"id":"el_dept","type":"field","binding":{"object":"Contact","field":"Department"}},' +
        '{"id":"el_ln","type":"field","binding":{"object":"Contact","field":"LastName"}}' +
        ']}]}]';

    @IsTest
    static void updateModeClearsAFieldThePersonEmptied() {
        Contact c = new Contact(
            LastName = 'Okafor',
            Title = 'Engineer',
            Phone = '555-0100',
            Department = 'R&D'
        );
        insert c;
        Id versionId = makeActiveUpdateVersion('Contact', CLEAR_PAGES);
        Map<String, Object> answers = new Map<String, Object>{
            'el_title' => '', // emptied in the text box
            'el_phone' => null // cleared to nothing
            // el_dept not sent at all: must be left alone
        };

        Test.startTest();
        FinalSubmitController.submitForm(
            null,
            versionId,
            JSON.serialize(
                new Map<String, Object>{
                    'answers' => answers,
                    'meta' => new Map<String, Object>{
                        'existingRecordId' => c.Id
                    }
                }
            )
        );
        Test.stopTest();

        Contact after = [
            SELECT Title, Phone, Department
            FROM Contact
            WHERE Id = :c.Id
        ];
        Assert.isNull(after.Title, 'an emptied text answer clears the field');
        Assert.isNull(after.Phone, 'a null answer clears the field');
        Assert.areEqual(
            'R&D',
            after.Department,
            'a field that was not sent keeps its value'
        );
    }

    @IsTest
    static void createModeStillSkipsBlankAnswers() {
        Id versionId = makeActiveVersion('Contact', CLEAR_PAGES);
        Map<String, Object> answers = new Map<String, Object>{
            'el_ln' => 'Mbeki',
            'el_title' => '',
            'el_phone' => '555-0199'
        };

        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            versionId,
            JSON.serialize(new Map<String, Object>{ 'answers' => answers })
        );
        Test.stopTest();

        Contact created = [
            SELECT Title, Phone
            FROM Contact
            WHERE Id = :res.recordId
        ];
        Assert.isNull(created.Title, 'a blank answer writes nothing on create');
        Assert.areEqual('555-0199', created.Phone, 'filled answers still save');
    }

    @IsTest
    static void updateModeRefusesARecordOfTheWrongObject() {
        // A Job_Application__c id handed to a Contact form. Without the shape
        // check this would silently fall through to an insert.
        Job_Application__c ja = new Job_Application__c(
            Applicant_Name__c = 'Wrong Shape'
        );
        insert ja;
        Id versionId = makeActiveUpdateVersion('Contact', EDIT_PAGES);

        Boolean threw = false;
        Test.startTest();
        try {
            FinalSubmitController.submitForm(
                null,
                versionId,
                editPayload(ja.Id, 'nope')
            );
        } catch (Exception e) {
            threw = true;
        }
        Test.stopTest();

        Assert.isTrue(threw, 'a wrong-object record id must be refused');
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Contact WHERE Title = 'nope'],
            'and nothing may be created as a side effect'
        );
    }

    @IsTest
    static void blankExistingIdCreatesDespiteLegacyUpdateHint() {
        String pages = EDIT_PAGES.replace('Title', 'LastName');
        Id versionId = makeActiveUpdateVersion('Contact', pages);
        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            versionId,
            editPayload(null, 'Created')
        );
        Test.stopTest();
        Assert.areEqual(
            'Created',
            [SELECT LastName FROM Contact WHERE Id = :res.recordId].LastName,
            'A blank explicit target creates, regardless of the saved hint'
        );
    }

    @IsTest
    static void explicitIdUpdatesDespiteCreateHint() {
        Contact c = new Contact(LastName = 'Explicit', Title = 'Before');
        insert c;
        Id versionId = makeActiveUpdateVersion('Contact', EDIT_PAGES);
        Form_Version__c v = [
            SELECT Spec_JSON__c
            FROM Form_Version__c
            WHERE Id = :versionId
        ];
        v.Spec_JSON__c = v.Spec_JSON__c.replace(
            '"saveMode":"update"',
            '"saveMode":"create"'
        );
        update v;
        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            versionId,
            editPayload(c.Id, 'After')
        );
        Test.stopTest();
        Assert.areEqual(c.Id, res.recordId, 'Explicit target selects update');
        Assert.areEqual(
            'After',
            [SELECT Title FROM Contact WHERE Id = :c.Id].Title,
            'Record updated'
        );
    }

    @IsTest
    static void malformedExistingIdDoesNotCreate() {
        Id versionId = makeActiveUpdateVersion('Contact', EDIT_PAGES);
        Test.startTest();
        try {
            FinalSubmitController.submitForm(
                null,
                versionId,
                '{"answers":{"el_title":"Invalid"},"meta":{"existingRecordId":"{!recordId}"}}'
            );
            Assert.fail('An unresolved expression must be rejected');
        } catch (AuraHandledException expected) {
            Assert.areEqual(
                0,
                [SELECT COUNT() FROM Contact WHERE Title = 'Invalid'],
                'No insert on invalid ID'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void nonStringExistingIdDoesNotCreate() {
        Id versionId = makeActiveUpdateVersion(
            'Contact',
            EDIT_PAGES.replace('Title', 'LastName')
        );
        Test.startTest();
        try {
            FinalSubmitController.submitForm(
                null,
                versionId,
                '{"answers":{"el_title":"Invalid"},"meta":{"existingRecordId":42}}'
            );
            Assert.fail('Non-string IDs must be rejected');
        } catch (AuraHandledException expected) {
            Assert.areEqual(
                0,
                [SELECT COUNT() FROM Contact WHERE LastName = 'Invalid'],
                'No insert on invalid ID'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void legacyRecordIdDoesNotSilentlyCreate() {
        Contact c = new Contact(LastName = 'Legacy', Title = 'Before');
        insert c;
        Id versionId = makeActiveUpdateVersion('Contact', EDIT_PAGES);
        String payload = editPayload(c.Id, 'After')
            .replace('existingRecordId', 'recordId');
        Test.startTest();
        try {
            FinalSubmitController.submitForm(null, versionId, payload);
            Assert.fail('Legacy callers must migrate explicitly');
        } catch (AuraHandledException expected) {
            Assert.areEqual(
                'Before',
                [SELECT Title FROM Contact WHERE Id = :c.Id].Title,
                'Legacy request did not update'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void guestCannotSupplyAnEditTarget() {
        Contact c = new Contact(LastName = 'Protected', Title = 'Before');
        insert c;
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            '{"form":{"targetObject":"Contact","saveMode":"create"},"pages":' +
                EDIT_PAGES +
                '}'
        );
        Map<String, Object> payload = (Map<String, Object>) JSON.deserializeUntyped(
            editPayload(c.Id, 'After')
        );
        Test.startTest();
        try {
            FinalSubmitService.run(
                spec,
                payload,
                FinalSubmitService.Posture.GUEST
            );
            Assert.fail('Guest edit targets must be rejected');
        } catch (AuraHandledException expected) {
            Assert.areEqual(
                'Before',
                [SELECT Title FROM Contact WHERE Id = :c.Id].Title,
                'Guest did not update'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void updateModeSavesTheRecordAndAddsNewRows() {
        // On a record page a group is a related list (IMPL_PLAN_RELATED_RECORDS
        // Part 2). Slice 1 only shows it: the edit saves the record, sends
        // nothing for the list, and an edit that DOES send entries is refused
        // before anything is written (no duplicates next to existing Cases).
        Contact c = new Contact(LastName = 'Repeater', Title = 'Before');
        insert c;
        String pages =
            '[{"id":"pg_1","sections":[' +
            '{"id":"sec_1","elements":[{"id":"el_title","type":"field","binding":{"object":"Contact","field":"Title"}}]},' +
            '{"id":"sec_rep","repeat":{"childObject":"Case","relationshipField":"ContactId","min":2},' +
            '"elements":[{"id":"el_subj","type":"field","binding":{"object":"Case","field":"Subject"}}]}' +
            ']}]';
        Id versionId = makeActiveUpdateVersion('Contact', pages);

        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            versionId,
            editPayload(c.Id, 'After')
        );
        Assert.areEqual(c.Id, res.recordId, 'the record itself is saved');
        Assert.areEqual(
            'After',
            [SELECT Title FROM Contact WHERE Id = :c.Id].Title,
            'and the list minimum does not block it'
        );

        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(
            editPayload(c.Id, 'Again')
        );
        body.put(
            'repeats',
            new Map<String, Object>{
                'sec_rep' => new List<Object>{
                    new Map<String, Object>{ 'el_subj' => 'Dup' }
                }
            }
        );
        String refused;
        try {
            FinalSubmitController.submitForm(
                null,
                versionId,
                JSON.serialize(body)
            );
        } catch (AuraHandledException e) {
            refused = e.getMessage();
        }
        Test.stopTest();

        // slice 2: an entry without `$id` on a record page is a new Case
        Assert.isNull(refused);
        Assert.areEqual(
            'Again',
            [SELECT Title FROM Contact WHERE Id = :c.Id].Title
        );
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM Case
                WHERE ContactId = :c.Id AND Subject = 'Dup'
            ]
        );
    }

    // ===== SERVER FIELD ERRORS =====================================
    // The old build returned SubmitResult.errors and the respondent landed on
    // the field that failed. The rebuild collapsed every rejection into one
    // sentence; this is that channel restored.

    // WARNING — this assertion is TRUE HERE AND MISLEADING ELSEWHERE.
    // `DmlException.getDmlFieldNames` does not answer consistently:
    //   anonymous Apex / this test  ->  "LastName"   (API name)
    //   live LWC request            ->  "Last Name"  (the LABEL)
    // Verified in this org 2026-09-09 on the same failing insert. The first
    // version of the client mapped by API name only, so every Apex and Jest
    // test passed while the real submit routed nothing to any field. The
    // client now normalises both spellings; do not "simplify" it back.
    @IsTest
    static void submitReturnsFieldErrorsNamingTheFieldThatFailed() {
        // Bind LastName and Title, then answer only Title. The insert fails
        // REQUIRED_FIELD_MISSING and Salesforce names the field for us.
        Id versionId = makeActiveVersion(
            'Contact',
            '[{"id":"pg_1","sections":[{"id":"sec_1","elements":[' +
                '{"id":"el_ln","type":"field","binding":{"object":"Contact","field":"LastName"}},' +
                '{"id":"el_title","type":"field","binding":{"object":"Contact","field":"Title"}}' +
                ']}]}]'
        );
        String payload = JSON.serialize(
            new Map<String, Object>{
                'answers' => new Map<String, Object>{ 'el_title' => 'Auditor' }
            }
        );

        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            versionId,
            payload
        );
        Test.stopTest();

        Assert.isNotNull(res.errors, 'a rejected save must return errors');
        Assert.isFalse(res.errors.isEmpty(), 'errors must not be empty');
        Assert.isNull(res.recordId, 'nothing may be reported as saved');

        Boolean namesLastName = false;
        for (FinalSubmitService.FieldError fe : res.errors) {
            Assert.isTrue(
                String.isNotBlank(fe.message),
                'every error carries a message'
            );
            for (String f : fe.fields) {
                if (f == 'LastName') {
                    namesLastName = true;
                }
            }
        }
        Assert.isTrue(
            namesLastName,
            'the rejection must name the field that failed, not just a sentence'
        );
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Contact WHERE Title = 'Auditor'],
            'a rejected save writes nothing'
        );
    }

    // ===== SURVEY RECORD WRITES ======================================
    // A survey no longer writes its record during submit (owner 2026-12-04,
    // IMPL_PLAN_SURVEY_MAPPING_STEPS): its mapping steps do that afterwards,
    // in their own transaction. A question still carrying the retired
    // `mapping` is ignored, so even a value the database would refuse
    // cannot cost the respondent their answers.

    @IsTest
    static void aLeftoverSurveyMappingNeverWritesTheRecord() {
        Contact c = new Contact(
            LastName = 'Writeback',
            Email = 'ok@example.com'
        );
        insert c;

        Form__c f = new Form__c(
            Name = 'Survey writeback test',
            Status__c = 'Published',
            Layout_Config__c = '{}',
            Schema_Snapshot__c = '{}',
            Primary_Context_Object__c = 'Contact'
        );
        insert f;
        Form_Version__c v = new Form_Version__c(
            Form__c = f.Id,
            Version_Number__c = 1,
            Status__c = 'Published',
            Engine_Version__c = 1,
            Spec_JSON__c = '{"specVersion":1,"form":{"type":"survey","targetObject":"Contact"},' +
                '"pages":[{"id":"pg_1","sections":[{"id":"sec_1","elements":[' +
                '{"id":"el_email","type":"field","label":"Your email",' +
                '"mapping":{"object":"Contact","field":"Email"},' +
                '"config":{"inputType":"text"}}' +
                ']}]}]}'
        );
        insert v;

        String payload = JSON.serialize(
            new Map<String, Object>{
                'answers' => new Map<String, Object>{
                    'el_email' => 'definitely not an email'
                },
                'meta' => new Map<String, Object>{ 'recordId' => c.Id }
            }
        );

        Test.startTest();
        FinalSubmitController.SubmitResult res = FinalSubmitController.submitForm(
            null,
            v.Id,
            payload
        );
        Test.stopTest();

        Assert.isTrue(
            res.errors == null || res.errors.isEmpty(),
            'nothing is refused: the record is not written here'
        );
        Assert.areEqual(
            'ok@example.com',
            [SELECT Email FROM Contact WHERE Id = :c.Id].Email,
            'the record is untouched'
        );
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM Form_Response__c
                WHERE Form_Version__c = :v.Id
            ],
            'the answers save'
        );
    }
}
