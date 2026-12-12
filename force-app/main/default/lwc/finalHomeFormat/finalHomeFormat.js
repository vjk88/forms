/**
 * finalHomeFormat: the small words and icons the Forms Home pieces share, in
 * one leaf module (no component, so no import cycle). The greeting, the
 * "Live + draft" status, a form kind's icon, and "2h ago".
 */

const TYPE_ICONS = {
    Form: 'utility:edit_form',
    Survey: 'utility:survey',
    Freeform: 'utility:layout'
};

/** "Good morning" before noon, "Good afternoon" before 6pm, else "Good evening". */
export function greetingFor(now = new Date()) {
    const hour = now.getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
}

/** A form's kind, defaulting to Form (older rows carry no type). */
export function typeOf(formType) {
    return TYPE_ICONS[formType] ? formType : 'Form';
}

export function typeIconOf(formType) {
    return TYPE_ICONS[typeOf(formType)];
}

/**
 * What a form is, in one badge: Live (people can reach it), Live + draft
 * (live, with unpublished changes), Draft (never published), Archived.
 * Rows are the shape listForms and findForms return.
 */
export function statusOf(row) {
    if (row.status === 'Archived') return { label: 'Archived', live: false };
    if (row.activeVersion) {
        return {
            label: row.hasDraft ? 'Live + draft' : 'Live',
            live: true
        };
    }
    return { label: 'Draft', live: false };
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * "Just now", "12m ago", "2h ago", "Yesterday", "3d ago", then "Dec 2" (with
 * the year once it is another year). `now` is a parameter so tests are stable.
 */
export function editedLabel(value, now = new Date(), locale = 'en-US') {
    const when = value ? new Date(value) : null;
    if (!when || Number.isNaN(when.getTime())) return '';
    const age = now.getTime() - when.getTime();
    if (age < MINUTE) return 'Just now';
    if (age < HOUR) return `${Math.floor(age / MINUTE)}m ago`;
    const days = Math.round(
        (startOfDay(now).getTime() - startOfDay(when).getTime()) / (24 * HOUR)
    );
    if (days === 0) return `${Math.floor(age / HOUR)}h ago`;
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days}d ago`;
    const options =
        when.getFullYear() === now.getFullYear()
            ? { month: 'short', day: 'numeric' }
            : { month: 'short', day: 'numeric', year: 'numeric' };
    return new Intl.DateTimeFormat(locale || 'en-US', options).format(when);
}

/** "Maya Chen" becomes "MC"; one name gives one letter. */
export function initialsOf(name) {
    const words = String(name || '')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (!words.length) return '';
    const first = words[0].charAt(0);
    const last = words.length > 1 ? words[words.length - 1].charAt(0) : '';
    return (first + last).toUpperCase();
}
