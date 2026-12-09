import { LightningElement, api } from 'lwc';
import getUpdatableObjects from '@salesforce/apex/FinalFormCreateController.getUpdatableObjects';

/**
 * Object-connection editor. The studio owns persistence and mapping math; this
 * component only presents the picker/confirmation states and emits intent.
 *
 * Events: objectpick {objectApi}, objectclear, objectconfirm, objectcancel.
 */
export default class FinalConnectedObjectCard extends LightningElement {
    @api objectApi;
    @api saving;

    // This heading survives the picker, confirmation and save. Tab continues
    // to the first available action even if the original button was removed.
    focusHeading() {
        this.template.querySelector('.oc-heading').focus();
    }

    _focusSearch = false;
    renderedCallback() {
        if (this._focusSearch) {
            this._focusSearch = false;
            this.template.querySelector('lightning-input')?.focus();
        }
    }
    /** What uses the survey's record (Autofill rules, mapping steps). */
    @api objectUsesText;
    @api pending;
    @api errorText;

    picking = false;
    search = '';
    objects = null;
    loadFailed = false;

    get isPending() {
        return Boolean(this.pending);
    }

    get isPicking() {
        return this.picking;
    }

    get hasObject() {
        return Boolean(this.objectApi);
    }

    get displayLabel() {
        const hit = (this.objects || []).find(
            (option) => option.value === this.objectApi
        );
        return hit ? `${hit.label} · ${this.objectApi}` : this.objectApi;
    }

    get filteredObjects() {
        const query = this.search.trim().toLowerCase();
        const objects = this.objects || [];
        const matches = query
            ? objects.filter(
                  (option) =>
                      option.label.toLowerCase().includes(query) ||
                      option.value.toLowerCase().includes(query)
              )
            : objects;
        return matches.slice(0, 60);
    }

    get hasCasualties() {
        return Boolean(this.pending?.casualties?.length);
    }

    get pendingTitle() {
        if (!this.pending) {
            return '';
        }
        return this.pending.objectApi
            ? `Change the connected object to ${this.pending.objectApi}?`
            : 'Disconnect the object?';
    }

    get pendingCta() {
        return this.pending?.objectApi ? 'Change anyway' : 'Disconnect';
    }

    get hasAffected() {
        return Boolean(this.pending?.affected?.length);
    }

    get affectedNote() {
        return this.pending?.objectApi
            ? 'These still read the old object. Fix them before you publish:'
            : 'These use the record this survey is about. Fix them before you publish:';
    }

    handleOpenPicker() {
        this._focusSearch = true;
        this.picking = true;
        this.search = '';
        this.loadFailed = false;
        if (!this.objects) {
            getUpdatableObjects()
                .then((list) => {
                    this.objects = list;
                })
                .catch(() => {
                    this.loadFailed = true;
                });
        }
    }

    handleSearch(event) {
        this.search = event.target.value;
    }

    handleCancelPick() {
        this.focusHeading();
        this.picking = false;
    }

    handlePick(event) {
        this.focusHeading();
        this.picking = false;
        this.dispatchEvent(
            new CustomEvent('objectpick', {
                detail: { objectApi: event.currentTarget.dataset.value }
            })
        );
    }

    handleClear() {
        this.focusHeading();
        this.dispatchEvent(new CustomEvent('objectclear'));
    }

    handleConfirm() {
        this.focusHeading();
        this.dispatchEvent(new CustomEvent('objectconfirm'));
    }

    handleCancel() {
        this.focusHeading();
        this.dispatchEvent(new CustomEvent('objectcancel'));
    }
}
