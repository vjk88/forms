import mintRecordLink from '@salesforce/apex/FinalStudioController.mintRecordLink';
import mintTrackedLink from '@salesforce/apex/FinalStudioController.mintTrackedLink';
import invalidateLinks from '@salesforce/apex/FinalStudioController.invalidateLinks';

// Access and Autofill can mount independently while the same form's Apex
// call is still running. Keep the lock until that call actually settles.
const pending = new Map();
const listeners = new Map();

export function watchLinkActions(formId, listener) {
    if (!listeners.has(formId)) listeners.set(formId, new Set());
    const group = listeners.get(formId);
    group.add(listener);
    listener({ linkAction: pending.get(formId) || '' });
    return () => {
        group.delete(listener);
        if (!group.size) listeners.delete(formId);
    };
}

function notify(formId, state) {
    listeners.get(formId)?.forEach((listener) => listener(state));
}

function begin(formId, action) {
    if (!formId || pending.has(formId)) return false;
    pending.set(formId, action);
    notify(formId, { linkAction: action, linkNotice: '', linkError: '' });
    return true;
}

function finish(formId, state) {
    pending.delete(formId);
    notify(formId, { linkAction: '', ...state });
}

export async function createLink(formId, detail, onStart) {
    if (!begin(formId, 'mint')) return null;
    const { recordId, tracked, recipient, singleUse } = detail;
    try {
        onStart();
        return tracked
            ? await mintTrackedLink({
                  formId,
                  recordId,
                  recipient: recipient || null,
                  singleUse: Boolean(singleUse)
              })
            : await mintRecordLink({ formId, recordId });
    } finally {
        finish(formId);
    }
}

export async function stopLinks(formId) {
    if (!begin(formId, 'stop')) return;
    try {
        await invalidateLinks({ formId });
    } catch (error) {
        finish(formId, {
            linkError: error?.body?.message || "Couldn't stop earlier links."
        });
        return;
    }
    finish(formId, {
        mintedLink: null,
        linkNotice:
            'Earlier links are stopped. Links you make from now on will work.'
    });
}
