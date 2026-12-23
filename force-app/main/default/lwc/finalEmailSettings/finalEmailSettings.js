import { LightningElement } from 'lwc';
import getEmailSettings from '@salesforce/apex/FinalSettingsController.getEmailSettings';
import saveEmailSettings from '@salesforce/apex/FinalSettingsController.saveEmailSettings';

const NOT_CHOSEN = 'none';

/** Org-wide email settings, one section of finalSettings. */
export default class FinalEmailSettings extends LightningElement {
    noticeUserIds = [];
    sender = NOT_CHOSEN;
    senders = [];
    waiting = 0;
    busy = 'load'; // '' | 'load' | 'save'
    loadFailed = false;
    saveFailed = false;
    notice = '';
    maxPeople = 13;

    connectedCallback() {
        this.load();
    }

    get isLoading() {
        return this.busy === 'load';
    }

    get disabled() {
        return this.busy !== '';
    }

    get saveLabel() {
        return this.busy === 'save' ? 'Saving…' : 'Save email settings';
    }

    get hasSenders() {
        return this.senders.length > 0;
    }

    get senderOptions() {
        const addresses = [...this.senders];
        // One deleted in Setup is still what's saved: show it, don't hide it.
        if (this.sender !== NOT_CHOSEN && !addresses.includes(this.sender)) {
            addresses.push(this.sender);
        }
        return [
            { value: NOT_CHOSEN, label: 'Not chosen' },
            ...addresses.map((a) => ({ value: a, label: a }))
        ];
    }

    get waitingText() {
        if (!this.waiting) return '';
        return this.waiting === 1
            ? '1 copy is waiting to be sent now.'
            : `${this.waiting} copies are waiting to be sent now.`;
    }

    get noticeClass() {
        return this.saveFailed ? 'es-notice es-notice-error' : 'es-notice';
    }

    async load() {
        this.busy = 'load';
        this.loadFailed = false;
        try {
            const s = await getEmailSettings();
            this.noticeUserIds = s.noticeUserIds || [];
            this.sender = s.sender || NOT_CHOSEN;
            this.senders = s.senders || [];
            this.waiting = s.waiting || 0;
        } catch (error) {
            this.loadFailed = true;
            this.notice =
                error?.body?.message || 'Email settings couldn’t be loaded.';
        } finally {
            this.busy = '';
        }
    }

    handleSender(event) {
        this.sender = event.detail.value;
        this.notice = '';
    }

    handleUsers(event) {
        this.noticeUserIds = event.detail.userIds;
        this.notice = '';
    }

    handleRetry() {
        this.notice = '';
        this.load();
    }

    async handleSave() {
        if (this.disabled) return;
        this.busy = 'save';
        this.notice = '';
        this.saveFailed = false;
        try {
            await saveEmailSettings({
                noticeUserIds: this.noticeUserIds,
                sender: this.sender === NOT_CHOSEN ? null : this.sender
            });
            this.notice = 'Email settings saved.';
        } catch (error) {
            this.saveFailed = true;
            this.notice =
                error?.body?.message ||
                'Email settings couldn’t be saved. Try again.';
        } finally {
            this.busy = '';
        }
    }
}
