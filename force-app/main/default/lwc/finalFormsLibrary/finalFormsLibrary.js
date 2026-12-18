import { LightningElement, wire } from 'lwc';
import { refreshApex } from '@salesforce/apex';
import listForms from '@salesforce/apex/FinalStudioController.listForms';
import restoreForm from '@salesforce/apex/FinalFormActionsController.restoreForm';
import listResults from '@salesforce/apex/FinalFormActionsController.listResults';
import { CurrentPageReference, NavigationMixin } from 'lightning/navigation';
import { studioUrl } from 'c/finalStudioLink';

/** Forms and Surveys library with current/archived lifecycle filtering. */
export { studioUrl } from 'c/finalStudioLink';

export default class FinalFormsLibrary extends NavigationMixin(
    LightningElement
) {
    rows;
    error;
    _wired;
    showArchived = false;
    query = '';
    kind = 'all';
    restoreBusyId;
    restoreNotice;
    resultsFormId;
    resultRows = [];
    resultsLoading = false;
    resultsError = false;
    resultsMore = false;
    resultsRequest = 0;

    /** Creation overlay (gallery-first flow). */
    showGallery = false;

    _galleryUrl;
    @wire(CurrentPageReference)
    handlePageReference(ref) {
        if (
            ref &&
            this.showGallery &&
            window.location.href !== this._galleryUrl
        ) {
            this.dismissGallery();
        }
    }

    // Lightning can cache the library and its native top-layer dialog.
    handleHistoryChange = () => this.dismissGallery();

    connectedCallback() {
        window.addEventListener('popstate', this.handleHistoryChange);
    }

    disconnectedCallback() {
        window.removeEventListener('popstate', this.handleHistoryChange);
        this.dismissGallery();
    }

    dismissGallery() {
        if (!this.showGallery) return;
        const dialog = this.template.querySelector('dialog');
        if (dialog?.open) dialog.close();
        this.showGallery = false;
    }

    handleNew() {
        this._galleryUrl = window.location.href;
        this.showGallery = true;
    }

    renderedCallback() {
        const dialog = this.template.querySelector('dialog');
        if (dialog && !dialog.open) {
            dialog.showModal();
            this.template
                .querySelector('c-final-creation-gallery')
                .focusStart();
        }
    }

    handleGalleryCancel(event) {
        event.preventDefault();
        this.handleGalleryClose();
    }

    handleGalleryClose() {
        this.dismissGallery();
        this.template.querySelector('.lib-new').focus();
        refreshApex(this._wired);
    }

    handleFormCreated() {
        refreshApex(this._wired);
    }

    @wire(listForms, { includeArchived: '$showArchived' })
    wiredForms(result) {
        this._wired = result;
        if (result.data) {
            this.rows = result.data.map((row) => ({
                ...row,
                isArchived: row.status === 'Archived',
                versionLabel:
                    row.status === 'Archived'
                        ? 'Archived'
                        : row.hasDraft
                          ? row.activeVersion
                              ? `v${row.activeVersion} + draft`
                              : 'Draft'
                          : row.activeVersion
                            ? `v${row.activeVersion} · Published`
                            : '—',
                objectLabel: row.objectApi || '—',
                // a row with no object drops the line on narrow cards
                noObject: row.objectApi ? undefined : 'true',
                typeLabel: row.formType || 'Form',
                tone:
                    row.formType === 'Survey'
                        ? 'violet'
                        : row.formType === 'Freeform'
                          ? 'teal'
                          : 'blue',
                state:
                    row.status === 'Archived'
                        ? 'archived'
                        : row.hasDraft
                          ? 'draft'
                          : row.activeVersion
                            ? 'published'
                            : 'none'
            }));
            this.error = undefined;
        } else if (result.error) {
            this.error = 'Forms could not be loaded.';
        }
    }

    get empty() {
        return this.rows && this.rows.length === 0;
    }

    get searchedRows() {
        const q = this.query.trim().toLowerCase();
        const rows = this.rows || [];
        return q
            ? rows.filter((row) =>
                  [row.name, row.objectApi, row.objectDisplayLabel].some(
                      (value) => value?.toLowerCase().includes(q)
                  )
              )
            : rows;
    }

    get kinds() {
        const rows = this.searchedRows;
        return [
            ['all', 'All'],
            ['Form', 'Forms'],
            ['Survey', 'Surveys'],
            ['Freeform', 'Freeforms']
        ].map(([value, label]) => ({
            value,
            label,
            selected: this.kind === value,
            count:
                value === 'all'
                    ? rows.length
                    : rows.filter((row) => row.typeLabel === value).length
        }));
    }

    get visibleRows() {
        const rows = this.searchedRows;
        return this.kind === 'all'
            ? rows
            : rows.filter((row) => row.typeLabel === this.kind);
    }

    get countLabel() {
        const loaded = this.rows?.length || 0;
        const n = this.visibleRows.length;
        if (loaded === 200)
            return `Showing ${n} of the 200 most recently modified items`;
        return n === loaded
            ? `${n} ${n === 1 ? 'item' : 'items'}`
            : `Showing ${n} of ${loaded} items`;
    }

    get noMatches() {
        return !this.visibleRows.length;
    }

    handleKind(event) {
        this.kind = event.currentTarget.dataset.kind;
        this.closeHiddenResults();
    }
    handleQuery(event) {
        this.query = event.target.value;
        this.closeHiddenResults();
    }
    closeHiddenResults() {
        if (
            this.resultsFormId &&
            !this.visibleRows.some((row) => row.id === this.resultsFormId)
        )
            this.resetResults();
    }
    clearFilters() {
        this.kind = 'all';
        this.query = '';
        this.template.querySelector('.lib-search')?.focus();
    }

    /** Rows decorated with per-row restore state so one Restore doesn't
     *  freeze every other row. */
    get decoratedRows() {
        const busyId = this.restoreBusyId;
        return this.visibleRows.map((row) => ({
            ...row,
            restoring: row.id === busyId,
            restoreLabel: row.id === busyId ? 'Restoring…' : 'Restore',
            hasResults:
                row.formType === 'Survey' || row.formType === 'Freeform',
            showResults: row.id === this.resultsFormId,
            resultsKey: row.id + '-results',
            resultsLabel:
                row.id === this.resultsFormId ? 'Hide results' : 'See results',
            resultName: row.formType === 'Survey' ? 'responses' : 'submissions',
            openRecordsLabel:
                row.objectDisplayLabel && `Open ${row.objectDisplayLabel}`
        }));
    }

    get emptyTitle() {
        return this.showArchived ? 'No archived forms' : 'No forms yet';
    }

    get emptyText() {
        return this.showArchived
            ? 'Archived forms will appear here and can be restored as private drafts.'
            : 'Click + New form to start from a survey template or a blank layout.';
    }

    /** The Show filter: current or archived forms. */
    get statusOptions() {
        return [
            { label: 'Current', value: 'current' },
            { label: 'Archived', value: 'archived' }
        ];
    }

    get statusValue() {
        return this.showArchived ? 'archived' : 'current';
    }

    handleStatusFilter(event) {
        this.resetResults();
        const v = event.detail ? event.detail.value : event.target.value;
        this.query = '';
        this.kind = 'all';
        this.showArchived = v === 'archived';
        this.rows = undefined;
        this.error = undefined;
        this.restoreNotice = undefined;
    }

    handleOpen(event) {
        // A user-gesture window.open to the raw VF domain avoids LEX wrapping.
        window.open(studioUrl(event.currentTarget.dataset.id), '_blank');
    }

    handleRefresh() {
        refreshApex(this._wired);
        if (this.resultsFormId) {
            const formId = this.resultsFormId;
            this.resetResults();
            this.resultsFormId = formId;
            this.loadResults();
        }
    }

    resetResults() {
        this.resultsRequest += 1;
        this.resultsFormId = undefined;
        this.resultRows = [];
        this.resultsLoading = false;
        this.resultsError = false;
        this.resultsMore = false;
    }

    handleResults(event) {
        const formId = event.currentTarget.dataset.id;
        const wasOpen = this.resultsFormId === formId;
        this.resetResults();
        if (!wasOpen) {
            this.resultsFormId = formId;
            this.loadResults();
        }
    }

    async loadResults() {
        if (this.resultsLoading) return;
        const request = ++this.resultsRequest;
        const lastRow = this.resultRows[this.resultRows.length - 1];
        this.resultsLoading = true;
        this.resultsError = false;
        try {
            const { records, objectApiName, hasMore } = await listResults({
                formId: this.resultsFormId,
                beforeCreated: lastRow?.CreatedDate ?? null,
                beforeId: lastRow?.Id ?? null
            });
            if (request !== this.resultsRequest) return;
            this.resultRows = [
                ...this.resultRows,
                ...records.map((record) => ({
                    ...record,
                    href: `/lightning/r/${objectApiName}/${record.Id}/view`
                }))
            ];
            this.resultsMore = hasMore;
        } catch {
            if (request === this.resultsRequest) this.resultsError = true;
        } finally {
            if (request === this.resultsRequest) this.resultsLoading = false;
        }
    }

    get resultsEmpty() {
        return (
            !this.resultRows.length &&
            !this.resultsLoading &&
            !this.resultsError
        );
    }

    handleOpenRecords(event) {
        this[NavigationMixin.Navigate]({
            type: 'standard__objectPage',
            attributes: {
                objectApiName: event.currentTarget.dataset.object,
                actionName: 'list'
            }
        });
    }

    async handleRestore(event) {
        const formId = event.currentTarget.dataset.id;
        if (!formId || this.restoreBusyId) return;
        this.restoreBusyId = formId;
        this.restoreNotice = undefined;
        this.error = undefined;
        try {
            await restoreForm({ formId });
            this.restoreNotice =
                'Restored as a private draft — switch to Current to open it.';
            await refreshApex(this._wired);
        } catch (error) {
            this.error =
                error?.body?.message || 'The form could not be restored.';
        } finally {
            this.restoreBusyId = undefined;
        }
    }
}
