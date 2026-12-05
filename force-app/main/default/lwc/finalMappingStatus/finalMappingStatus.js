import { LightningElement, api } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { notifyRecordUpdateAvailable } from 'lightning/uiRecordApi';
import getStatus from '@salesforce/apex/FinalMappingRetryController.getStatus';
import retry from '@salesforce/apex/FinalMappingRetryController.retry';
import USER_TIME_ZONE from '@salesforce/i18n/timeZone';

/**
 * finalMappingStatus — the record page panel for mapping steps on a
 * Freeform submission or a survey response (IMPL_PLAN_SURVEY_MAPPING_STEPS
 * PR 4, FREEFORM_F2_MAPPING_SPEC 8.1, DESIGN_SYSTEM 5.34).
 *
 * Says what the last run did, why it failed, which records the steps
 * touched, and offers Retry mapping. Every check is on the server; the
 * button only shows when the server says this person may press it.
 */

/** What each status says, in plain words. */
const STATUS = {
    Done: {
        badge: 'Done',
        tone: 'success',
        line: 'The steps ran. The records they created or updated are below.',
        lineEmpty: 'The steps ran. Each one was skipped, so no record changed.'
    },
    Failed: {
        badge: 'Failed',
        tone: 'warning',
        line: 'The steps didn’t finish, so none of their changes were saved. The answers are kept.'
    },
    'Ready for Retry': {
        badge: 'Ready for retry',
        tone: 'neutral',
        line: 'Marked to run again in the background. Refresh to see the result.'
    },
    Queued: {
        badge: 'Waiting to run',
        tone: 'neutral',
        line: 'The steps run in the background in a moment. Refresh to see the result.'
    },
    Stopped: {
        badge: 'Background job stopped',
        tone: 'warning',
        line: 'The background job ended before saving a mapping result. The answers are kept.'
    },
    'Job status unknown': {
        badge: 'Job status unknown',
        tone: 'neutral',
        line: 'Salesforce couldn’t confirm the state of the background job. Refresh or ask your Salesforce admin to check Apex Jobs.'
    },
    'Not needed': {
        badge: 'No steps',
        tone: 'neutral',
        line: 'This form had no mapping steps when it was filled in, so nothing runs.'
    }
};

const NOT_SET_UP = {
    badge: 'No steps',
    tone: 'neutral',
    line: 'This record was saved before mapping steps existed, so nothing runs.'
};

function errorText(error, fallback) {
    return (error && error.body && error.body.message) || fallback;
}

export default class FinalMappingStatus extends NavigationMixin(
    LightningElement
) {
    _recordId;
    _connected = false;
    _request = 0;

    @api
    get recordId() {
        return this._recordId;
    }

    set recordId(value) {
        if (value === this._recordId) {
            return;
        }
        this._recordId = value;
        this._request++;
        this.data = undefined;
        this.loadError = '';
        this.retryError = '';
        this.retrying = false;
        this.retried = false;
        this.loading = Boolean(value);
        if (this._connected && value) {
            this._load();
        }
    }

    /** The person's Salesforce time zone, so "Last run" matches the
     *  record's own dates (the browser's zone can differ). */
    timeZone = USER_TIME_ZONE;

    data;
    loading = true;
    loadError = '';
    retrying = false;
    retryError = '';
    retried = false;

    connectedCallback() {
        this._connected = true;
        this.loading = Boolean(this.recordId);
        if (this.recordId) {
            this._load();
        }
    }

    disconnectedCallback() {
        this._connected = false;
        this._request++;
        this.data = undefined;
        this.retrying = false;
        this.retried = false;
        this.retryError = '';
    }

    async _load() {
        const request = ++this._request;
        const recordId = this.recordId;
        this.loading = true;
        this.loadError = '';
        try {
            const data = await getStatus({ recordId });
            if (request === this._request) {
                this.data = data;
            }
        } catch (e) {
            if (request !== this._request) {
                return;
            }
            this.data = null;
            this.loadError = errorText(
                e,
                'Couldn’t load the mapping status. Refresh to try again.'
            );
        } finally {
            if (request === this._request) {
                this.loading = false;
            }
        }
    }

    get hasData() {
        return Boolean(this.data) && !this.loading;
    }

    get _status() {
        const s = this.data && this.data.status;
        return (s && STATUS[s]) || NOT_SET_UP;
    }

    get badgeText() {
        return this._status.badge;
    }

    get badgeClass() {
        return `ms-badge ms-badge_${this._status.tone}`;
    }

    get statusLine() {
        const s = this._status;
        if (s.lineEmpty && !this.hasRecords) {
            return s.lineEmpty;
        }
        return s.line;
    }

    get isFailed() {
        return this.data && this.data.status === 'Failed';
    }

    get message() {
        return (this.data && this.data.message) || '';
    }

    /** Failed always explains itself; another status shows a leftover
     *  message only if the server kept one. */
    get showMessage() {
        return Boolean(this.message);
    }

    get runAt() {
        return this.data && this.data.runAt;
    }

    get attemptsText() {
        const n = Number(this.data && this.data.attempts) || 0;
        if (!n) {
            return '';
        }
        return n === 1 ? '1 attempt' : `${n} attempts`;
    }

    get showMeta() {
        return Boolean(this.runAt || this.attemptsText);
    }

    get canRetry() {
        return Boolean(this.hasData && this.data.canRetry);
    }

    /** Retryable, but this person lacks the permission: say who can. */
    get showPermissionHelp() {
        return Boolean(
            this.data && this.data.retryable && !this.data.hasRetryPermission
        );
    }

    get records() {
        return ((this.data && this.data.records) || []).map((r) => ({
            key: `${r.step}-${r.recordId}`,
            stepText: `Step ${r.step}`,
            objectLabel: r.objectLabel,
            recordId: r.recordId,
            name: r.name || r.recordId,
            href: `/${r.recordId}`
        }));
    }

    get hasRecords() {
        return this.records.length > 0;
    }

    get retryLabel() {
        return this.retrying ? 'Retrying…' : 'Retry mapping';
    }

    get retryDone() {
        return this.retried && !this.retrying && !this.retryError;
    }

    get retryResultText() {
        return this.data && this.data.status === 'Done'
            ? 'Retried: the steps ran.'
            : 'Retried: the steps still didn’t finish. The reason is above.';
    }

    handleRefresh() {
        if (!this.recordId || this.retrying) {
            return;
        }
        this.retried = false;
        this.retryError = '';
        this._load();
    }

    async handleRetry() {
        if (!this.canRetry || this.retrying) {
            return;
        }
        const request = ++this._request;
        const recordId = this.recordId;
        this.retrying = true;
        this.retryError = '';
        this.retried = false;
        try {
            const data = await retry({ recordId });
            // Notify LDS for the record the server actually retried.
            notifyRecordUpdateAvailable([{ recordId }]).catch(() => {});
            if (request !== this._request) {
                return;
            }
            this.data = data;
            this.retried = true;
        } catch (e) {
            if (request !== this._request) {
                return;
            }
            this.retryError = errorText(
                e,
                'The retry didn’t run. Refresh and try again.'
            );
        } finally {
            if (request === this._request) {
                this.retrying = false;
            }
        }
    }

    handleOpenRecord(event) {
        event.preventDefault();
        const recordId = event.currentTarget.dataset.id;
        if (
            !this.hasData ||
            !this.records.some((r) => r.recordId === recordId)
        ) {
            return;
        }
        this[NavigationMixin.Navigate]({
            type: 'standard__recordPage',
            attributes: {
                recordId,
                actionName: 'view'
            }
        });
    }
}
