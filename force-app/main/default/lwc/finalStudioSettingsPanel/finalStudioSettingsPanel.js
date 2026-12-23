import { LightningElement, api } from 'lwc';
import { usesAnswerStore, usesContextRecord } from 'c/finalFormTypes';

const DEFAULT_CLOSED_MESSAGE = 'This form is no longer accepting responses.';

/** The "Don't save" entry in a tracking picker: never a real field path. */
const TRACKING_NONE = '__dont_save__';

export default class FinalStudioSettingsPanel extends LightningElement {
    @api objectSaving;
    @api section = 'availability';
    @api uploads;
    /** The draft, for the Emails section. */
    @api spec;
    get nativeUploads() {
        return this.uploads?.transport === 'stagedV1';
    }
    handleNativeUploads(event) {
        this.dispatchEvent(
            new CustomEvent('settingschange', {
                detail: {
                    uploads: {
                        ...(this.uploads || {}),
                        transport: event.target.checked ? 'stagedV1' : null
                    }
                }
            })
        );
    }

    /**
     * The spec's form type. Two different questions used to hide behind one
     * isSurvey flag: "does this store responses?" (the response limit) and
     * "does it have a connected record?" (invitation links). Freeform
     * answers yes to the first and no to the second.
     */
    @api formType;

    /** A limit counts stored submissions, so it needs an answer store. */
    get showResponseLimit() {
        return usesAnswerStore(this.formType);
    }

    /** Record links are scoped to a connected record; Freeform has none
     *  (F2.5 gives all three types real per-person invitations). */
    get showRecordLinks() {
        return usesContextRecord(this.formType);
    }
    @api objectApi;
    @api objectUsesText;
    @api pendingObjectChange;
    @api objectError;
    @api objectSaveText;
    @api isPublic;
    @api publicBusy;
    @api publicSaveText;
    @api publicHelp;
    @api linkName;
    @api linkPrefix;
    @api everPublished;
    @api savingLinkName;
    @api activeVersionId;
    @api mintedLink;
    @api linkBusy;
    @api linkAction;
    @api linkError;
    @api linkNotice;
    @api specSaveText;

    // ---- DEFERRED 56: where people came from ----

    /** `settings.linkTracking`: { source, medium, campaign } field names. */
    @api linkTracking;
    /** Fields questions already bind (lower-cased): a tracking value must
     *  never compete with an answer. */
    @api boundFields = [];

    /** Only plain text fields can hold a utm value. */
    trackingTypes = ['string'];
    /** The form's own object only: a utm value lands on the new record. */
    trackingDepth = 0;

    get isFormType() {
        return !this.formType || this.formType === 'form';
    }

    get trackingRows() {
        const tracking = this.linkTracking || {};
        const bound = new Set(
            (this.boundFields || []).map((f) => String(f).toLowerCase())
        );
        const rows = [
            [
                'source',
                'Source',
                'utm_source',
                'For example, chatgpt.com or newsletter'
            ],
            [
                'medium',
                'Medium',
                'utm_medium',
                'For example, email or referral'
            ],
            ['campaign', 'Campaign', 'utm_campaign', 'For example, spring-sale']
        ];
        const seen = new Map();
        return rows.map(([key, label, param, example]) => {
            const value = tracking[key] || '';
            const lower = value.toLowerCase();
            let problem = null;
            if (value && bound.has(lower)) {
                problem =
                    'A question already fills this field. Pick another one.';
            } else if (value && seen.has(lower)) {
                problem = `Already picked for ${seen.get(lower)}. Pick another field.`;
            }
            if (value && !seen.has(lower)) {
                seen.set(lower, label);
            }
            return {
                key,
                label,
                param,
                example: `· ${example}`,
                value,
                problem
            };
        });
    }

    /** "Don't save" sits in the picker's own list, first. */
    trackingNone = [
        { value: TRACKING_NONE, label: 'Don’t save', type: 'string' }
    ];

    handleTrackingPick(event) {
        event.stopPropagation();
        const value = (event.detail && event.detail.value) || null;
        this._emitTracking(
            event.currentTarget.dataset.key,
            value === TRACKING_NONE ? null : value
        );
    }

    _emitTracking(key, field) {
        this.dispatchEvent(
            new CustomEvent('linktrackingchange', { detail: { key, field } })
        );
    }

    _availability = {};
    dateError = '';

    @api
    get availability() {
        return this._availability;
    }
    set availability(value) {
        this._availability = { ...(value || {}) };
        this.dateError = '';
    }

    get isConnection() {
        return this.section === 'connection';
    }

    get isAvailability() {
        return this.section === 'availability';
    }

    get isEmails() {
        return this.section === 'emails';
    }

    relaySettings(event) {
        this.dispatchEvent(
            new CustomEvent('settingschange', { detail: event.detail })
        );
    }

    get isAccess() {
        return this.section === 'access';
    }

    get acceptingResponses() {
        return this._availability.status !== 'closed';
    }

    get opensAtValue() {
        return this._availability.opensAt || null;
    }

    get closesAtValue() {
        return this._availability.closesAt || null;
    }

    get responseCapValue() {
        return this._availability.responseCap ?? null;
    }

    get closedMessageValue() {
        return this._availability.closedMessage || DEFAULT_CLOSED_MESSAGE;
    }

    handleAcceptingChange(event) {
        this.commitAvailability({
            status: event.target.checked ? 'active' : 'closed'
        });
    }

    handleOpensAtChange(event) {
        this.commitDate('opensAt', event.target.value);
    }

    handleClosesAtChange(event) {
        this.commitDate('closesAt', event.target.value);
    }

    handleResponseCapChange(event) {
        const value = event.target.value;
        const cap = value === '' || value === null ? null : Number(value);
        if (cap !== null && (!Number.isInteger(cap) || cap < 1)) {
            event.target.setCustomValidity(
                'Enter a whole number greater than zero.'
            );
            event.target.reportValidity();
            return;
        }
        event.target.setCustomValidity('');
        event.target.reportValidity();
        this.commitAvailability({ responseCap: cap });
    }

    handleClosedMessageChange(event) {
        this.commitAvailability({
            closedMessage: event.target.value || DEFAULT_CLOSED_MESSAGE
        });
    }

    commitDate(field, localValue) {
        const next = {
            ...this._availability,
            [field]: this.toIsoDateTime(localValue)
        };
        const opensAt = next.opensAt ? new Date(next.opensAt) : null;
        const closesAt = next.closesAt ? new Date(next.closesAt) : null;
        if (opensAt && closesAt && opensAt >= closesAt) {
            this.dateError = 'Closing time must be later than opening time.';
            return;
        }
        this.dateError = '';
        this.commitAvailability({ [field]: next[field] });
    }

    commitAvailability(change) {
        this._availability = {
            status: 'active',
            opensAt: null,
            closesAt: null,
            responseCap: null,
            closedMessage: DEFAULT_CLOSED_MESSAGE,
            ...this._availability,
            ...change
        };
        this.dispatchEvent(
            new CustomEvent('settingschange', {
                detail: { availability: { ...this._availability } }
            })
        );
    }

    toIsoDateTime(value) {
        if (!value) {
            return null;
        }
        const parsed = new Date(value);
        return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
    }

    relayObjectPick(event) {
        this.dispatchEvent(
            new CustomEvent('objectpick', { detail: event.detail })
        );
    }

    relaySimpleEvent(event) {
        this.dispatchEvent(new CustomEvent(event.type));
    }

    /**
     * Turning public access ON is outward-facing, so it is asked first,
     * inline: lightning/confirm never settles after Cancel in the VF-hosted
     * Studio (DESIGN_SYSTEM 5.17). Turning it OFF is safe and immediate.
     */
    confirmingPublic = false;
    linkDraft;
    linkNameError = '';
    linkQuestion = '';
    linkSaved = false;
    _submittingName = false;

    get currentLinkName() {
        return this.linkDraft ?? this.linkName ?? '';
    }

    get linkInputDisabled() {
        return Boolean(this.savingLinkName || this.linkQuestion);
    }

    get linkCancelLabel() {
        return this._takeOver ? 'Cancel' : 'Keep old name';
    }

    get linkConfirmLabel() {
        return this._takeOver ? 'Take it over' : 'Change link';
    }

    get linkStatus() {
        if (this.savingLinkName) return 'Saving link name…';
        return this.linkSaved ? 'Link name saved.' : '';
    }

    handleLinkInput(event) {
        this.linkDraft = event.target.value;
        this.linkSaved = false;
        this.linkNameError =
            /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(this.linkDraft) &&
            this.linkDraft.length <= 80
                ? ''
                : 'Use lowercase letters, numbers and single hyphens, starting with a letter.';
    }

    handleLinkKey(event) {
        if (event.key === 'Escape') {
            event.stopPropagation();
            this.cancelLinkChange();
        } else if (event.key === 'Enter' && !this.linkQuestion) {
            event.preventDefault();
            this.commitLinkName();
        }
    }

    commitLinkName() {
        if (
            this.linkDraft == null ||
            this.linkDraft === this.linkName ||
            this.linkNameError ||
            this.linkInputDisabled ||
            this._submittingName
        )
            return;
        this._takeOver = false;
        if (this.everPublished && this.linkName) {
            this.linkQuestion = `Links you've already shared with ${this.linkName} will stop working.`;
            this._focusNext = '.sp-link-cancel';
        } else {
            this.confirmLinkChange();
        }
    }

    cancelLinkChange() {
        this._focusNext = '.sp-link-name';
        this.linkQuestion = '';
        this.linkDraft = undefined;
        this.linkNameError = '';
        this._takeOver = false;
    }

    confirmLinkChange() {
        if (this._submittingName || this.savingLinkName) return;
        this._submittingName = true;
        this.linkQuestion = '';
        this.dispatchEvent(
            new CustomEvent('linknamesave', {
                detail: { name: this.linkDraft, takeOver: this._takeOver }
            })
        );
    }

    @api
    finishLinkSave(result) {
        this._submittingName = false;
        const conflict = result.conflict;
        if (result.ok) {
            this.linkSaved = true;
            this.linkDraft = undefined;
        } else if (conflict?.status === 'Archived') {
            this._takeOver = true;
            this.linkQuestion = `${this.linkDraft} belongs to ${conflict.title} (archived). Take it over? Links already sent will open this form.`;
            this._focusNext = '.sp-link-cancel';
        } else {
            this.linkNameError = conflict
                ? `That name is already used by ${conflict.title}.`
                : result.error;
            this._focusNext = '.sp-link-name';
        }
    }
    _focusNext = null;

    handlePublicChange(event) {
        const checked = event.target.checked;
        // The parent owns the committed value. Keep the control on that value
        // while the question or Apex runs, then let the public API update it.
        event.target.checked = this.isPublic;
        if (checked && !this.isPublic) {
            this.confirmingPublic = true;
            // land on the safe choice
            this._focusNext = '.sp-public-cancel';
            return;
        }
        this.confirmingPublic = false;
        this._emitPublic(checked);
    }

    handlePublicCancel() {
        this.confirmingPublic = false;
        this._focusNext = '.sp-public-toggle';
    }

    handlePublicKeydown(event) {
        if (event.key === 'Escape') {
            event.stopPropagation();
            this.handlePublicCancel();
        }
    }

    handlePublicConfirm() {
        this.confirmingPublic = false;
        this._focusNext = '.sp-public-toggle';
        this._emitPublic(true);
    }

    _emitPublic(checked) {
        this.dispatchEvent(
            new CustomEvent('publicchange', {
                detail: { checked }
            })
        );
    }

    renderedCallback() {
        if (this._focusNext) {
            const target = this.template.querySelector(this._focusNext);
            this._focusNext = null;
            target?.focus();
        }
    }

    relayMintLink(event) {
        this.dispatchEvent(
            new CustomEvent('mintlink', { detail: event.detail })
        );
    }
}
