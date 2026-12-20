@IsTest
private class FinalStudioControllerTest {
    @IsTest
    static void loadsAndEditsLinkName() {
        Form__c f = makeForm('Request support');
        makeVersion(f.Id, 1, 'Draft', '{"specVersion":1}');
        Test.startTest();
        Map<String, Object> loaded = FinalStudioController.loadStudio(f.Id);
        Map<String, Object> saved = FinalStudioController.saveLinkName(
            f.Id,
            '  Contact-Us ',
            false
        );
        Test.stopTest();
        Assert.areEqual(
            'request-support',
            loaded.get('linkName'),
            'Generated name'
        );
        Assert.areEqual(false, loaded.get('everPublished'), 'New draft');
        Assert.areEqual(true, saved.get('ok'), 'Name saved');
        Assert.areEqual(
            '?f=contact-us',
            saved.get('linkSuffix'),
            'Normalized name; ?f= until short links are set up'
        );
        Assert.areEqual(
            'contact-us',
            [SELECT Link_Name__c FROM Form__c WHERE Id = :f.Id].Link_Name__c,
            'Persisted name'
        );
    }

    @IsTest
    static void invalidLinkNameRefused() {
        Form__c f = makeForm('Good');
        Test.startTest();
        try {
            FinalStudioController.saveLinkName(f.Id, 'bad--name', false);
            Assert.fail('Invalid names must be refused');
        } catch (AuraHandledException e) {
            Assert.areEqual(
                FinalLinkName.FORMAT_ERROR,
                e.getMessage(),
                'Format guidance'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void publishedNameCannotBeTakenEvenWithConfirmation() {
        Form__c holder = makeForm('Already live');
        Form__c target = makeForm('Target');
        update new Form__c(
            Id = holder.Id,
            Status__c = 'Published',
            Schema_Snapshot__c = '{}',
            Layout_Config__c = '{}'
        );
        Test.startTest();
        Map<String, Object> response = FinalStudioController.saveLinkName(
            target.Id,
            'already-live',
            true
        );
        Test.stopTest();
        Assert.areEqual(
            'Published',
            ((Map<String, Object>) response.get('conflict')).get('status'),
            'Recheck status on confirmation'
        );
        Assert.areEqual(
            'target',
            [SELECT Link_Name__c FROM Form__c WHERE Id = :target.Id]
            .Link_Name__c,
            'Target unchanged'
        );
        Assert.areEqual(
            'already-live',
            [SELECT Link_Name__c FROM Form__c WHERE Id = :holder.Id]
            .Link_Name__c,
            'Holder unchanged'
        );
    }

    @IsTest
    static void archiveTakeoverOnlyOnConfirmationAndRestoreIsUnique() {
        Form__c holder = makeForm('Feedback');
        Form__c target = makeForm('New');
        update new Form__c(Id = holder.Id, Status__c = 'Archived');
        Test.startTest();
        Map<String, Object> first = FinalStudioController.saveLinkName(
            target.Id,
            'feedback',
            false
        );
        Assert.areEqual(
            'Archived',
            ((Map<String, Object>) first.get('conflict')).get('status'),
            'Conflict requires confirmation'
        );
        Assert.areEqual(
            'feedback',
            [SELECT Link_Name__c FROM Form__c WHERE Id = :holder.Id]
            .Link_Name__c,
            'Still reserved'
        );
        Map<String, Object> second = FinalStudioController.saveLinkName(
            target.Id,
            'feedback',
            true
        );
        Assert.areEqual(true, second.get('ok'), 'Confirmed');
        Assert.isNull(
            [SELECT Link_Name__c FROM Form__c WHERE Id = :holder.Id]
            .Link_Name__c,
            'Trigger leaves released name blank'
        );
        update new Form__c(Id = holder.Id, Status__c = 'Draft');
        Test.stopTest();
        Assert.areEqual(
            'feedback-2',
            [SELECT Link_Name__c FROM Form__c WHERE Id = :holder.Id]
            .Link_Name__c,
            'Restored form gets a fresh name'
        );
        Assert.areEqual(
            'feedback',
            [SELECT Link_Name__c FROM Form__c WHERE Id = :target.Id]
            .Link_Name__c,
            'New owner keeps name'
        );
    }

    private static Form__c makeForm(String name) {
        // Primary_Context_Object__c is required by an org validation rule
        Form__c f = new Form__c(
            Name = name,
            Primary_Context_Object__c = 'Contact'
        );
        insert f;
        return f;
    }

    private static Form_Version__c makeVersion(
        Id formId,
        Integer number_x,
        String status,
        String spec
    ) {
        Form_Version__c v = new Form_Version__c(
            Form__c = formId,
            Version_Number__c = number_x,
            Status__c = status,
            Spec_JSON__c = spec,
            Engine_Version__c = 1
        );
        insert v;
        return v;
    }

    @IsTest
    static void loadPrefersNewestDraftAbovePublishedVersion() {
        Form__c f = makeForm('Eligible draft test');
        makeVersion(f.Id, 1, 'Draft', '{"specVersion":1,"v":"below"}');
        makeVersion(f.Id, 2, 'Published', '{"specVersion":1,"v":"live"}');
        makeVersion(f.Id, 3, 'Draft', '{"specVersion":1,"v":"older draft"}');
        Form_Version__c newest = makeVersion(
            f.Id,
            4,
            'Draft',
            '{"specVersion":1,"v":"newest draft"}'
        );

        Test.startTest();
        Map<String, Object> out = FinalStudioController.loadStudio(f.Id);
        Test.stopTest();

        Assert.areEqual(
            newest.Id,
            out.get('draftVersionId'),
            'newest eligible Draft wins'
        );
        Assert.isTrue(
            String.valueOf(out.get('specJson')).contains('"newest draft"'),
            'the newest eligible Draft supplies the spec'
        );
        Assert.areEqual(
            2,
            out.get('activeVersionNumber'),
            'v2 remains Published'
        );
        Assert.areEqual(
            [
                SELECT Id
                FROM Form_Version__c
                WHERE Form__c = :f.Id AND Version_Number__c = 2
            ][0]
            .Id,
            out.get('activeVersionId'),
            'the Published row id comes back with the form'
        );
    }

    @IsTest
    static void loadReturnsNoPublishedIdForADraftOnlyForm() {
        Form__c f = makeForm('Draft only id test');
        makeVersion(f.Id, 1, 'Draft', '{"specVersion":1,"v":"only"}');

        Map<String, Object> out = FinalStudioController.loadStudio(f.Id);

        Assert.isNull(out.get('activeVersionId'));
        Assert.isNull(out.get('activeVersionNumber'));
    }

    @IsTest
    static void loadFallsBackToPublishedWhenDraftIsBelowIt() {
        Form__c f = makeForm('Draft below Published test');
        makeVersion(f.Id, 1, 'Draft', '{"specVersion":1,"v":"below"}');
        makeVersion(f.Id, 2, 'Published', '{"specVersion":1,"v":"live"}');

        Test.startTest();
        Map<String, Object> out = FinalStudioController.loadStudio(f.Id);
        Test.stopTest();

        Assert.isNull(
            out.get('draftVersionId'),
            'v1 is below the working-copy floor'
        );
        Assert.isTrue(
            String.valueOf(out.get('specJson')).contains('"live"'),
            'the Published version supplies the spec'
        );
    }

    @IsTest
    static void firstAutosaveEditsTheInitialDraftInPlace() {
        Map<String, Object> created = FinalFormCreateController.createForm(
            'New form',
            'Contact',
            'stepper',
            'nordic',
            null
        );
        Id formId = (Id) created.get('formId');
        Id versionId = (Id) created.get('versionId');

        Test.startTest();
        Id savedId = FinalStudioController.saveDraft(
            formId,
            '{"specVersion":1,"edited":true}'
        );
        Test.stopTest();

        Assert.areEqual(versionId, savedId, 'autosave updates v1');
        List<Form_Version__c> versions = [
            SELECT Status__c, Version_Number__c, Spec_JSON__c
            FROM Form_Version__c
            WHERE Form__c = :formId
        ];
        Assert.areEqual(1, versions.size(), 'autosave keeps one version');
        Assert.areEqual('Draft', versions[0].Status__c, 'v1 remains Draft');
        Assert.areEqual(1, versions[0].Version_Number__c, 'still v1');
        Assert.isTrue(
            versions[0].Spec_JSON__c.contains('"edited":true'),
            'the edit was stored'
        );
    }

    @IsTest
    static void saveCreatesThenUpdatesTheDraft() {
        Form__c f = makeForm('Save test');
        makeVersion(f.Id, 3, 'Published', '{"specVersion":1}');

        Id draftId = FinalStudioController.saveDraft(
            f.Id,
            '{"specVersion":1,"n":1}'
        );
        Form_Version__c draft = [
            SELECT Version_Number__c, Status__c, Spec_JSON__c
            FROM Form_Version__c
            WHERE Id = :draftId
        ];
        Assert.areEqual(4, draft.Version_Number__c, 'max + 1');
        Assert.areEqual('Draft', draft.Status__c, 'autosave creates a Draft');

        Id again = FinalStudioController.saveDraft(
            f.Id,
            '{"specVersion":1,"n":2}'
        );
        Assert.areEqual(draftId, again, 'same row updated, not a new one');
        Assert.areEqual(
            2,
            [SELECT COUNT() FROM Form_Version__c WHERE Form__c = :f.Id]
        );
        Assert.isTrue(
            [SELECT Spec_JSON__c FROM Form_Version__c WHERE Id = :draftId]
                .Spec_JSON__c.contains('"n":2')
        );
    }

    // ----- review 7-2: a stale tab may not replace newer work -----

    @IsTest
    static void checkedSavesChainTheirStamps() {
        Form__c f = makeForm('Stamp chain');
        makeVersion(f.Id, 1, 'Published', '{"specVersion":1,"v":"live"}');
        String loaded = (String) FinalStudioController.loadStudio(f.Id)
            .get('stamp');
        Assert.areEqual(
            FinalStudioController.stampOf('{"specVersion":1,"v":"live"}'),
            loaded,
            'load stamps the spec it hands out'
        );

        Map<String, Object> first = FinalStudioController.saveDraftChecked(
            f.Id,
            '{"specVersion":1,"n":1}',
            loaded
        );
        Assert.areEqual(2, first.get('versionNumber'), 'a new draft, max + 1');
        Assert.areEqual(
            FinalStudioController.stampOf('{"specVersion":1,"n":1}'),
            first.get('stamp'),
            'the stamp of what was stored'
        );
        Map<String, Object> second = FinalStudioController.saveDraftChecked(
            f.Id,
            '{"specVersion":1,"n":2}',
            (String) first.get('stamp')
        );
        Assert.areEqual(
            first.get('draftVersionId'),
            second.get('draftVersionId'),
            'same draft row'
        );
    }

    @IsTest
    static void aStaleTabIsRefusedAndTheNewerWorkStays() {
        Form__c f = makeForm('Stale tab');
        makeVersion(f.Id, 1, 'Published', '{"specVersion":1}');
        Form_Version__c draft = makeVersion(
            f.Id,
            2,
            'Draft',
            '{"specVersion":1,"v":"loaded"}'
        );
        // two tabs open the same draft
        String tabA = (String) FinalStudioController.loadStudio(f.Id)
            .get('stamp');
        String tabB = (String) FinalStudioController.loadStudio(f.Id)
            .get('stamp');
        // tab B saves an hour of work
        FinalStudioController.saveDraftChecked(
            f.Id,
            '{"specVersion":1,"v":"tab B"}',
            tabB
        );
        // tab A, left open, autosaves its old copy
        String refusal;
        try {
            FinalStudioController.saveDraftChecked(
                f.Id,
                '{"specVersion":1,"v":"tab A"}',
                tabA
            );
        } catch (AuraHandledException e) {
            refusal = e.getMessage();
        }
        Assert.areEqual(FinalStudioController.STALE_REFUSAL, refusal);
        Assert.isTrue(
            [SELECT Spec_JSON__c FROM Form_Version__c WHERE Id = :draft.Id]
                .Spec_JSON__c.contains('tab B'),
            'tab B’s work is still there'
        );
    }

    @IsTest
    static void aDraftStartedElsewhereMakesALiveOnlyTabStale() {
        Form__c f = makeForm('Live-only tab');
        makeVersion(f.Id, 1, 'Published', '{"specVersion":1}');
        // both tabs open the live version; no draft yet
        String tabA = (String) FinalStudioController.loadStudio(f.Id)
            .get('stamp');
        String tabB = (String) FinalStudioController.loadStudio(f.Id)
            .get('stamp');
        FinalStudioController.saveDraftChecked(
            f.Id,
            '{"specVersion":1,"v":"tab B"}',
            tabB
        );
        String refusal;
        try {
            FinalStudioController.saveDraftChecked(
                f.Id,
                '{"specVersion":1,"v":"tab A"}',
                tabA
            );
        } catch (AuraHandledException e) {
            refusal = e.getMessage();
        }
        Assert.areEqual(FinalStudioController.STALE_REFUSAL, refusal);
        Assert.areEqual(
            2,
            [SELECT COUNT() FROM Form_Version__c WHERE Form__c = :f.Id],
            'no second draft'
        );
    }

    @IsTest
    static void aCheckedSaveNeedsAStamp() {
        Form__c f = makeForm('No stamp');
        makeVersion(f.Id, 1, 'Published', '{"specVersion":1}');
        Boolean refused = false;
        try {
            FinalStudioController.saveDraftChecked(
                f.Id,
                '{"specVersion":1}',
                ''
            );
        } catch (AuraHandledException e) {
            refused = true;
        }
        Assert.isTrue(refused);
    }

    @IsTest
    static void aNewDraftIsMarkedDraft() {
        Form__c f = makeForm('Draft status');
        makeVersion(f.Id, 1, 'Published', '{"specVersion":1}');
        Id draftId = FinalStudioController.saveDraft(f.Id, '{"specVersion":1}');
        Assert.areEqual(
            'Draft',
            [SELECT Status__c FROM Form_Version__c WHERE Id = :draftId]
            .Status__c
        );
    }

    @IsTest
    static void legacyWriterOnlySettingIsActiveStillWorks() {
        Form__c f = makeForm('Legacy version writer');
        Form_Version__c firstDraft = makeVersion(f.Id, 1, null, '{}');
        Form_Version__c live = new Form_Version__c(
            Form__c = f.Id,
            Version_Number__c = 2,
            Is_Active__c = true,
            Spec_JSON__c = '{}',
            Engine_Version__c = 1
        );
        insert live;
        Form_Version__c below = makeVersion(f.Id, 1, null, '{}');
        Form_Version__c above = makeVersion(f.Id, 3, null, '{}');
        Map<Id, Form_Version__c> beforePublish = new Map<Id, Form_Version__c>(
            [SELECT Status__c FROM Form_Version__c WHERE Form__c = :f.Id]
        );
        Assert.areEqual(
            'Draft',
            beforePublish.get(firstDraft.Id).Status__c,
            'no live version yet'
        );
        Assert.areEqual(
            'Published',
            beforePublish.get(live.Id).Status__c,
            'legacy insert publishes'
        );
        Assert.areEqual(
            'Archived',
            beforePublish.get(below.Id).Status__c,
            'below the live number'
        );
        Assert.areEqual(
            'Draft',
            beforePublish.get(above.Id).Status__c,
            'above the live number'
        );

        Test.startTest();
        update new Form_Version__c(Id = above.Id, Is_Active__c = true);
        Test.stopTest();

        Map<Id, Form_Version__c> afterPublish = new Map<Id, Form_Version__c>(
            [SELECT Status__c FROM Form_Version__c WHERE Form__c = :f.Id]
        );
        Assert.areEqual(
            'Published',
            afterPublish.get(above.Id).Status__c,
            'legacy update publishes'
        );
        Assert.areEqual(
            'Archived',
            afterPublish.get(live.Id).Status__c,
            'previous Published version is archived'
        );
    }

    @IsTest
    static void anArchivedRowAboveTheLiveOneIsNotADraft() {
        Form__c f = makeForm('Archived above live');
        makeVersion(f.Id, 1, 'Published', '{"specVersion":1}');
        makeVersion(f.Id, 2, 'Archived', '{}');
        Map<String, Object> out = FinalStudioController.loadStudio(f.Id);
        Assert.isNull(out.get('draftVersionId'), 'Archived is history');
        Id draftId = FinalStudioController.saveDraft(f.Id, '{"specVersion":1}');
        Assert.areEqual(
            3,
            [SELECT Version_Number__c FROM Form_Version__c WHERE Id = :draftId]
            .Version_Number__c,
            'a new draft above every used number'
        );
    }

    @IsTest
    static void saveRejectsNonObjectJson() {
        Form__c f = makeForm('Bad json');
        try {
            FinalStudioController.saveDraft(f.Id, 'not json');
            Assert.fail('should throw');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }
        try {
            FinalStudioController.saveDraft(f.Id, '[1,2]');
            Assert.fail('should throw');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }
    }

    @IsTest
    static void discardDeletesOnlyDraftRows() {
        Form__c f = makeForm('Discard test');
        Form_Version__c archived = makeVersion(f.Id, 1, 'Archived', '{}');
        Form_Version__c published = makeVersion(f.Id, 2, 'Published', '{}');
        Form_Version__c draft = makeVersion(f.Id, 3, 'Draft', '{}');

        Test.startTest();
        FinalStudioController.discardDraft(draft.Id);
        FinalStudioController.discardDraft(published.Id);
        FinalStudioController.discardDraft(archived.Id);
        Test.stopTest();

        Assert.areEqual(
            new Set<Id>{ archived.Id, published.Id },
            new Map<Id, Form_Version__c>(
                    [SELECT Id FROM Form_Version__c WHERE Form__c = :f.Id]
                )
                .keySet(),
            'discard removes the Draft and preserves Published and Archived versions'
        );
    }

    @IsTest
    static void discardDeletesTheSoleDraft() {
        Form__c f = makeForm('Sole draft test');
        Form_Version__c draft = makeVersion(f.Id, 1, 'Draft', '{}');

        Test.startTest();
        FinalStudioController.discardDraft(draft.Id);
        Test.stopTest();

        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Form_Version__c WHERE Form__c = :f.Id],
            'a draft-only form can discard its sole version'
        );
    }

    @IsTest
    static void listVersionsFlagsTheDraftNewestFirst() {
        Form__c f = makeForm('Versions test');
        makeVersion(f.Id, 1, 'Archived', '{"specVersion":1}');
        makeVersion(f.Id, 2, 'Published', '{"specVersion":1}');
        Form_Version__c draft = makeVersion(
            f.Id,
            3,
            'Draft',
            '{"specVersion":1}'
        );

        List<FinalStudioController.VersionEntry> rows = FinalStudioController.listVersions(
            f.Id
        );
        Assert.areEqual(3, rows.size());
        Assert.areEqual(3, rows[0].versionNumber, 'newest first');
        Assert.areEqual(draft.Id, rows[0].id);
        Assert.isTrue(rows[0].isDraft, 'the eligible working copy is flagged');
        Assert.isFalse(rows[0].isPublished);
        Assert.areEqual(2, rows[1].versionNumber);
        Assert.isTrue(rows[1].isPublished);
        Assert.isFalse(rows[1].isDraft);
        Assert.isFalse(
            rows[2].isDraft,
            'the Archived version is not flagged as a draft'
        );
        Assert.isFalse(rows[2].isPublished);
    }

    @IsTest
    static void listVersionsWithoutDraftFlagsNothingAndRequiresId() {
        Form__c f = makeForm('No-draft versions');
        makeVersion(f.Id, 1, 'Published', '{"specVersion":1}');

        List<FinalStudioController.VersionEntry> rows = FinalStudioController.listVersions(
            f.Id
        );
        Assert.areEqual(1, rows.size());
        Assert.isTrue(rows[0].isPublished);
        Assert.isFalse(rows[0].isDraft, 'no draft exists — nothing flagged');

        try {
            FinalStudioController.listVersions(null);
            Assert.fail('should throw');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }
    }

    @IsTest
    static void listFormsReportsADraftOnlyForm() {
        Form__c f = makeForm('Library draft');
        makeVersion(f.Id, 1, 'Draft', '{}');

        Test.startTest();
        List<Map<String, Object>> rows = FinalStudioController.listForms(false);
        Test.stopTest();

        Assert.areEqual(1, rows.size(), 'the draft-only form is listed');
        Assert.areEqual(
            f.Id,
            rows[0].get('id'),
            'the library returns the intended form'
        );
        Assert.isNull(rows[0].get('activeVersion'), 'no version is published');
        Assert.areEqual(
            true,
            rows[0].get('hasDraft'),
            'v1 is represented as a draft'
        );
    }

    @IsTest
    static void listFormsReportsDraftAndActiveState() {
        Form__c f = makeForm('List test');
        makeVersion(f.Id, 1, 'Published', '{"specVersion":1}');
        makeVersion(f.Id, 2, 'Draft', '{"specVersion":1}');

        List<Map<String, Object>> rows = FinalStudioController.listForms(false);
        Map<String, Object> row;
        for (Map<String, Object> r : rows) {
            if (r.get('id') == f.Id) {
                row = r;
            }
        }
        Assert.isNotNull(row, 'form listed');
        Assert.areEqual(1, row.get('activeVersion'));
        Assert.areEqual(true, row.get('hasDraft'));
    }

    @IsTest
    static void listFormsSeparatesArchivedFromCurrent() {
        Form__c current = makeForm('Current form');
        makeVersion(current.Id, 1, 'Published', '{"specVersion":1}');
        Form__c archived = makeForm('Archived form');
        makeVersion(archived.Id, 1, 'Published', '{"specVersion":1}');
        archived.Status__c = 'Archived';
        update archived;

        Set<Id> currentIds = new Set<Id>();
        Map<String, Object> currentRow;
        for (Map<String, Object> r : FinalStudioController.listForms(false)) {
            currentIds.add((Id) r.get('id'));
            if (r.get('id') == current.Id) {
                currentRow = r;
            }
        }
        Assert.isTrue(currentIds.contains(current.Id), 'current form listed');
        Assert.isFalse(
            currentIds.contains(archived.Id),
            'archived is excluded from the current list'
        );
        Assert.isNotNull(currentRow, 'current row present');
        Assert.areEqual('Form', currentRow.get('formType'), 'type surfaced');

        Set<Id> archivedIds = new Set<Id>();
        Map<String, Object> archivedRow;
        for (Map<String, Object> r : FinalStudioController.listForms(true)) {
            archivedIds.add((Id) r.get('id'));
            if (r.get('id') == archived.Id) {
                archivedRow = r;
            }
        }
        Assert.isTrue(archivedIds.contains(archived.Id), 'archived listed');
        Assert.isFalse(
            archivedIds.contains(current.Id),
            'current is excluded from the archived list'
        );
        Assert.isNotNull(archivedRow, 'archived row present');
        Assert.areEqual(
            'Archived',
            archivedRow.get('status'),
            'archived status surfaced'
        );
    }

    @IsTest
    static void saveRefusesAnArchivedForm() {
        // review 7-5: a Studio left open after Archive kept autosaving
        Form__c f = makeForm('Archived save');
        Form_Version__c draft = makeVersion(
            f.Id,
            2,
            'Draft',
            '{"specVersion":1,"marker":"before"}'
        );
        makeVersion(f.Id, 1, 'Published', '{"specVersion":1}');
        f.Status__c = 'Archived';
        update f;

        String message;
        try {
            FinalStudioController.saveDraft(
                f.Id,
                '{"specVersion":1,"marker":"after"}'
            );
        } catch (AuraHandledException e) {
            message = e.getMessage();
        }
        Assert.areEqual(
            FinalStudioController.ARCHIVED_REFUSAL,
            message,
            'an archived form refuses the save, in words the Studio knows'
        );
        Assert.isTrue(
            [SELECT Spec_JSON__c FROM Form_Version__c WHERE Id = :draft.Id]
                .Spec_JSON__c.contains('"before"'),
            'the draft is untouched'
        );
        Assert.areEqual(
            'Archived',
            [SELECT Status__c FROM Form__c WHERE Id = :f.Id].Status__c,
            'still archived'
        );
    }

    @IsTest
    static void saveStillWorksAfterRestore() {
        Form__c f = makeForm('Restored save');
        makeVersion(f.Id, 1, 'Published', '{"specVersion":1}');
        f.Status__c = 'Draft';
        update f;
        Id draftId = FinalStudioController.saveDraft(
            f.Id,
            '{"specVersion":1,"marker":"kept"}'
        );
        Assert.isNotNull(draftId, 'a non-archived form saves as before');
    }

    @IsTest
    static void loadArchivedFormReturnsReadOnlyFlag() {
        Form__c f = makeForm('Archived load');
        makeVersion(f.Id, 1, 'Published', '{"specVersion":1}');
        f.Status__c = 'Archived';
        update f;

        Map<String, Object> out = FinalStudioController.loadStudio(f.Id);
        Assert.areEqual(true, out.get('isArchived'), 'archived flag set');
        Assert.areEqual(false, out.get('isPublic'), 'archived is not public');
        Assert.areEqual(
            false,
            out.get('isPublished'),
            'archived is not published'
        );
        Assert.isNull(
            out.get('specJson'),
            'no spec is returned for an archived form'
        );
    }

    @IsTest
    static void describeFieldsMapsTypesAndRejectsUnknown() {
        List<Map<String, Object>> fields = FinalStudioController.describeFields(
            'Contact'
        );
        Assert.isFalse(fields.isEmpty(), 'Contact has palette fields');
        Map<String, Object> lastName;
        for (Map<String, Object> f : fields) {
            if (f.get('apiName') == 'LastName') {
                lastName = f;
            }
            Assert.isNotNull(f.get('inputType'), 'every row carries a type');
        }
        Assert.isNotNull(lastName, 'LastName is createable text');
        Assert.areEqual('text', lastName.get('inputType'));
        Assert.areEqual(true, lastName.get('required'));

        try {
            FinalStudioController.describeFields('No_Such_Object__x9');
            Assert.fail('should throw');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }
    }

    @IsTest
    static void describeChildRelationshipsFindsContactUnderAccount() {
        List<Map<String, Object>> rels = FinalStudioController.describeChildRelationships(
            'Account'
        );
        Assert.isFalse(rels.isEmpty(), 'Account has creatable children');
        Map<String, Object> contacts;
        for (Map<String, Object> r : rels) {
            Assert.isNotNull(r.get('linkingField'), 'every row carries a link');
            if (
                r.get('childObject') == 'Contact' &&
                r.get('linkingField') == 'AccountId'
            ) {
                contacts = r;
            }
        }
        Assert.isNotNull(contacts, 'Contacts via AccountId is offered');
        Assert.areEqual('Contacts', contacts.get('relationshipName'));

        try {
            FinalStudioController.describeChildRelationships('No_Such__x9');
            Assert.fail('should throw');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }
    }

    @IsTest
    static void loadMissingFormThrowsFriendly() {
        try {
            FinalStudioController.loadStudio(
                Form__c.SObjectType.getDescribe(SObjectDescribeOptions.DEFERRED)
                    .getKeyPrefix() + '000000000000'
            );
            Assert.fail('should throw');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }
    }

    // ----- guest access toggle (A1.5) -----

    @IsTest
    static void guestAccessEnableSetsIsPublicThenDisableClears() {
        Form__c f = makeForm('Guest toggle');

        Boolean isPublic = FinalStudioController.setGuestAccess(f.Id, true);
        Assert.isTrue(isPublic, 'enable returns the public state');
        Assert.isTrue(
            [SELECT Is_Public__c FROM Form__c WHERE Id = :f.Id].Is_Public__c,
            'Is_Public__c set'
        );
        // idempotent — enabling again keeps exactly one value
        Assert.isTrue(
            FinalStudioController.setGuestAccess(f.Id, true),
            'still public'
        );

        Boolean stillPublic = FinalStudioController.setGuestAccess(f.Id, false);
        Assert.isFalse(stillPublic, 'disable returns not-public');
        Assert.isFalse(
            [SELECT Is_Public__c FROM Form__c WHERE Id = :f.Id].Is_Public__c,
            'Is_Public__c cleared'
        );
    }

    @IsTest
    static void guestAccessEnableRemintsLinkedImages() {
        Form__c f = makeForm('Remint');
        ContentVersion cv = new ContentVersion(
            Title = 'logo',
            PathOnClient = 'logo.png',
            VersionData = Blob.valueOf('x'),
            IsMajorVersion = true
        );
        insert cv;
        Id docId = [
            SELECT ContentDocumentId
            FROM ContentVersion
            WHERE Id = :cv.Id
        ]
        .ContentDocumentId;
        insert new ContentDocumentLink(
            ContentDocumentId = docId,
            LinkedEntityId = f.Id,
            ShareType = 'V',
            Visibility = 'AllUsers'
        );
        Assert.areEqual(
            0,
            [
                SELECT COUNT()
                FROM ContentDistribution
                WHERE ContentVersionId = :cv.Id
            ],
            'no public link before enabling'
        );

        Test.startTest();
        FinalStudioController.setGuestAccess(f.Id, true);
        Test.stopTest();

        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM ContentDistribution
                WHERE ContentVersionId = :cv.Id
            ],
            're-mint created the public distribution'
        );
    }

    @IsTest
    static void loadStudioReportsPublicState() {
        String publicPage = 'https://example.com/site/forms';
        insert new Final_Settings__c(
            Name = 'org',
            Public_Form_Page__c = publicPage
        );
        Form__c pub = makeForm('Public load');
        pub.Is_Public__c = true;
        update pub;
        makeVersion(pub.Id, 1, 'Published', '{"specVersion":1}');
        Map<String, Object> outPub = FinalStudioController.loadStudio(pub.Id);
        Assert.areEqual(true, outPub.get('isPublic'), 'public form → isPublic');
        Assert.areEqual(
            false,
            outPub.get('shortLinks'),
            'Short links stay off until an admin sets up the Error page.'
        );
        Assert.areEqual(
            publicPage,
            outPub.get('publicPage'),
            'Studio receives the org public page address.'
        );
        Assert.areEqual(
            URL.getOrgDomainUrl().toExternalForm() +
            '/lightning/n/Final_Settings',
            outPub.get('settingsUrl'),
            'Authors can navigate to the org settings tab.'
        );

        Form__c priv = makeForm('Private load');
        makeVersion(priv.Id, 1, 'Published', '{"specVersion":1}');
        Map<String, Object> outPriv = FinalStudioController.loadStudio(priv.Id);
        Assert.areEqual(
            false,
            outPriv.get('isPublic'),
            'no adapter → not public'
        );
    }

    @IsTest
    static void guestAccessGuardsNullId() {
        try {
            FinalStudioController.setGuestAccess(null, true);
            Assert.fail('should throw');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }
    }

    // ---- SO-1: setContextObject (SURVEY_OBJECT_SPEC V2) ----

    private static Form__c makeSurvey(String name) {
        Form__c f = new Form__c(
            Name = name,
            Form_Type__c = 'Survey',
            Primary_Context_Object__c = 'Contact'
        );
        insert f;
        return f;
    }

    @IsTest
    static void setContextObjectConnectsChangesAndDisconnects() {
        Form__c s = makeSurvey('SO1 survey');

        Test.startTest();
        // change (canonical casing comes from the describe, not the caller)
        FinalStudioController.setContextObject(s.Id, 'job_application__c');
        String changed = [
            SELECT Primary_Context_Object__c
            FROM Form__c
            WHERE Id = :s.Id
        ]
        .Primary_Context_Object__c;
        // disconnect — legal for surveys (VR_Primary_Object_Required carves
        // surveys out when Submission_Storage__c is blank)
        FinalStudioController.setContextObject(s.Id, null);
        Test.stopTest();

        Assert.areEqual(
            'Job_Application__c',
            changed,
            'canonical API name stored'
        );
        Assert.isNull(
            [
                SELECT Primary_Context_Object__c
                FROM Form__c
                WHERE Id = :s.Id
            ]
            .Primary_Context_Object__c,
            'disconnect nulls the mirror field'
        );
    }

    @IsTest
    static void setContextObjectRejectsFormsAndBogusObjects() {
        Form__c form = makeForm('SO1 plain form');
        Form__c survey = makeSurvey('SO1 survey 2');

        try {
            FinalStudioController.setContextObject(form.Id, 'Contact');
            Assert.fail('non-survey should throw');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }
        try {
            FinalStudioController.setContextObject(
                survey.Id,
                'No_Such_Object__c'
            );
            Assert.fail('unknown object should throw');
        } catch (AuraHandledException e) {
            Assert.isTrue(true);
        }
        Assert.areEqual(
            'Contact',
            [
                SELECT Primary_Context_Object__c
                FROM Form__c
                WHERE Id = :survey.Id
            ]
            .Primary_Context_Object__c,
            'refusals leave the field untouched'
        );
    }

    // ----- survey topics: create permission, dedupe, active-only list -----

    /** A brand-new user, optionally holding Form_Builder_Admin (which
     *  carries Create_Survey_Topics). Fresh each call: a fresh user never
     *  inherits the running user's permission set assignments. */
    private static User topicUser(Boolean withPermset) {
        String suffix = String.valueOf(Math.abs(Crypto.getRandomInteger()));
        User u = new User(
            Alias = 'tp' + suffix.left(5),
            Email = 'topic' + suffix + '@example.com',
            EmailEncodingKey = 'UTF-8',
            LastName = 'TopicTester',
            LanguageLocaleKey = 'en_US',
            LocaleSidKey = 'en_US',
            ProfileId = UserInfo.getProfileId(),
            TimeZoneSidKey = 'America/Los_Angeles',
            Username = 'topic' + suffix + '@example.com.test'
        );
        System.runAs(new User(Id = UserInfo.getUserId())) {
            insert u;
            if (withPermset) {
                insert new PermissionSetAssignment(
                    AssigneeId = u.Id,
                    PermissionSetId = [
                        SELECT Id
                        FROM PermissionSet
                        WHERE Name = 'Form_Builder_Admin'
                        LIMIT 1
                    ]
                    .Id
                );
            }
        }
        return u;
    }

    @IsTest
    static void createSurveyTopicIsRefusedWithoutThePermission() {
        User plain = topicUser(false);
        System.runAs(plain) {
            Assert.isFalse(
                FinalStudioController.canCreateSurveyTopics(),
                'no permission, no flag'
            );
            try {
                FinalStudioController.createSurveyTopic('Sneaky');
                Assert.fail('should be refused');
            } catch (AuraHandledException e) {
                Assert.isTrue(true);
            }
        }
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Survey_Topic__c WHERE Name = 'Sneaky']
        );
    }

    @IsTest
    static void createSurveyTopicWorksWithThePermissionAndDedupes() {
        User builder = topicUser(true);
        System.runAs(builder) {
            Assert.isTrue(FinalStudioController.canCreateSurveyTopics());
            FinalStudioController.TopicEntry first = FinalStudioController.createSurveyTopic(
                '  Billing   Issues '
            );
            Assert.areEqual(
                'Billing Issues',
                first.name,
                'trimmed, spaces collapsed'
            );
            FinalStudioController.TopicEntry again = FinalStudioController.createSurveyTopic(
                'billing issues'
            );
            Assert.areEqual(first.id, again.id, 'case/space variants reuse it');
            FinalStudioController.TopicEntry third = FinalStudioController.createSurveyTopic(
                'BILLING  ISSUES  '
            );
            Assert.areEqual(first.id, third.id);
            try {
                FinalStudioController.createSurveyTopic('   ');
                Assert.fail('blank name refused');
            } catch (AuraHandledException e) {
                Assert.isTrue(true);
            }
        }
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM Survey_Topic__c
                WHERE Name = 'Billing Issues'
            ]
        );
    }

    @IsTest
    static void createSurveyTopicRefusesAnInactiveNameInsteadOfReusingIt() {
        insert new Survey_Topic__c(Name = 'Retired', Active__c = false);
        User builder = topicUser(true);
        System.runAs(builder) {
            try {
                FinalStudioController.createSurveyTopic('retired');
                Assert.fail('inactive match must not be attached');
            } catch (AuraHandledException e) {
                Assert.isTrue(true);
            }
        }
    }

    @IsTest
    static void listSurveyTopicsHoldsActiveTopicsOnlyByName() {
        insert new List<Survey_Topic__c>{
            new Survey_Topic__c(Name = 'Zeta', Active__c = true),
            new Survey_Topic__c(Name = 'Alpha', Active__c = true),
            new Survey_Topic__c(Name = 'Gone', Active__c = false)
        };
        List<String> names = new List<String>();
        for (
            FinalStudioController.TopicEntry e : FinalStudioController.listSurveyTopics()
        ) {
            names.add(e.name);
        }
        Assert.isFalse(names.contains('Gone'), 'inactive hidden');
        Assert.isTrue(names.contains('Alpha') && names.contains('Zeta'));
        Assert.isTrue(
            names.indexOf('Alpha') < names.indexOf('Zeta'),
            'sorted by name'
        );
    }

    private static String bigSpec(Integer padLength) {
        // Valid, published-shaped spec with a long help text carried in `pad`.
        return JSON.serialize(
            new Map<String, Object>{
                'specVersion' => 1,
                'resolved' => new Map<String, Object>{
                    'tokens' => new Map<String, Object>{
                        '--c-accent' => '#123456'
                    },
                    'engineVersion' => 1,
                    'resolvedAt' => '2026-07-06T00:00:00Z'
                },
                'pad' => 'h'.repeat(padLength)
            }
        );
    }

    @IsTest
    static void saveAndLoadKeepASpecOverOneFieldWhole() {
        Form__c f = makeForm('Big draft');
        makeVersion(f.Id, 1, 'Published', '{"specVersion":1}');
        String big = bigSpec(200000);
        Assert.isTrue(big.length() > FinalSpecStore.PART);

        Id draftId = FinalStudioController.saveDraft(f.Id, big);
        Map<String, Object> out = FinalStudioController.loadStudio(f.Id);

        Assert.areEqual(draftId, out.get('draftVersionId'));
        Assert.areEqual(big, (String) out.get('specJson'), 'identical JSON');

        // saving a small spec afterwards clears the continuation fields
        FinalStudioController.saveDraft(f.Id, '{"specVersion":1,"n":3}');
        Form_Version__c row = [
            SELECT Spec_JSON_2__c, Spec_JSON_3__c
            FROM Form_Version__c
            WHERE Id = :draftId
        ];
        Assert.isNull(row.Spec_JSON_2__c);
        Assert.isNull(row.Spec_JSON_3__c);
    }

    @IsTest
    static void publishedBigSpecIsServedToTheViewerWhole() {
        Form__c f = makeForm('Big publish');
        String big = bigSpec(200000);

        Id publishedId = FinalSpecController.publishSpec(f.Id, big);

        Map<String, Object> env = FinalSpecController.getSpecEnvelope(
            f.Id,
            null
        );
        Assert.areEqual(publishedId, env.get('versionId'));
        Assert.areEqual(big, (String) env.get('spec'), 'identical JSON');
        Map<String, Object> parsed = (Map<String, Object>) JSON.deserializeUntyped(
            (String) env.get('spec')
        );
        Assert.areEqual(200000, ((String) parsed.get('pad')).length());
        Assert.areEqual(
            big,
            FinalSpecController.getSpec(f.Id, publishedId),
            'by version id too'
        );
    }

    @IsTest
    static void aSpecOverTheLimitSaysSoVerbatim() {
        Form__c f = makeForm('Too big');
        String tooBig = bigSpec(FinalSpecStore.MAX);
        try {
            FinalStudioController.saveDraft(f.Id, tooBig);
            Assert.fail('should throw');
        } catch (AuraHandledException e) {
            Assert.isTrue(
                e.getMessage().startsWith('This form is too large to save ('),
                e.getMessage()
            );
        }
        try {
            FinalSpecController.publishSpec(f.Id, tooBig);
            Assert.fail('should throw');
        } catch (AuraHandledException e) {
            Assert.isTrue(
                e.getMessage().startsWith('This form is too large to save ('),
                e.getMessage()
            );
        }
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Form_Version__c WHERE Form__c = :f.Id],
            'nothing was saved'
        );
    }

    @IsTest
    static void listLanguagesReturnsTheOrgsActiveLanguages() {
        List<Map<String, String>> langs = FinalStudioController.listLanguages();
        Assert.isFalse(langs.isEmpty(), 'every org offers languages');
        Boolean hasEnglish = false;
        for (Map<String, String> l : langs) {
            Assert.isFalse(String.isBlank(l.get('code')), 'code');
            Assert.isFalse(String.isBlank(l.get('label')), 'label');
            hasEnglish = hasEnglish || l.get('code') == 'en_US';
        }
        Assert.isTrue(hasEnglish, 'English (US) is always active');
    }
}
