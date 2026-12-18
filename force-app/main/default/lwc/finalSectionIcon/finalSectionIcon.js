import { LightningElement, api } from 'lwc';

/**
 * Section-header icons (DESIGN_SYSTEM.md, "Icons"). Hand-drawn on a 24x24
 * grid, one path of lines each, stroked in the current colour, so they sit
 * in the theme's accent and follow high-contrast mode. The saved value is the
 * plain key (`person`); a name this set doesn't know (an old `utility:*` pick)
 * draws nothing.
 *
 * Grouped by what form sections are about; `words` feed the picker's search.
 */
export const SECTION_ICONS = [
    // People
    {
        key: 'person',
        label: 'Person',
        words: 'you personal details name profile user applicant',
        d: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21a8 8 0 0 1 16 0'
    },
    {
        key: 'people',
        label: 'People',
        words: 'team group household family guests attendees members',
        d: 'M12 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M3 20a6 6 0 0 1 12 0 M15 5a3 3 0 0 1 0 6 M17 14a6 6 0 0 1 4 6'
    },
    {
        key: 'id_card',
        label: 'ID card',
        words: 'identity verification passport license badge',
        d: 'M3 5h18v14H3z M11 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M5.5 16a3.5 3.5 0 0 1 7 0 M14 9h4 M14 13h4'
    },
    {
        key: 'building',
        label: 'Company',
        words: 'organization business employer office account',
        d: 'M4 21V4h11v17 M15 9h5v12 M2 21h20 M8 8h3 M8 12h3 M8 16h3'
    },
    {
        key: 'briefcase',
        label: 'Work',
        words: 'job employment career experience role',
        d: 'M3 7h18v13H3z M8 7V4h8v3 M3 13h18'
    },
    {
        key: 'graduation',
        label: 'Education',
        words: 'school study degree training course student',
        d: 'M2 9l10-5 10 5-10 5z M6 11v5c3 2 9 2 12 0v-5 M22 9v6'
    },
    // Contact and places
    {
        key: 'mail',
        label: 'Email',
        words: 'contact message inbox',
        d: 'M3 5h18v14H3z M3 6l9 7 9-7'
    },
    {
        key: 'phone',
        label: 'Phone',
        words: 'contact call mobile number',
        d: 'M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z'
    },
    {
        key: 'chat',
        label: 'Messages',
        words: 'comments notes conversation contact preferences',
        d: 'M4 4h16v12H9l-5 4z M8 9h8 M8 12h5'
    },
    {
        key: 'home',
        label: 'Home',
        words: 'residence household living address',
        d: 'M3 11l9-8 9 8 M5 9v12h14V9 M10 21v-6h4v6'
    },
    {
        key: 'map_pin',
        label: 'Address',
        words: 'location place where venue map',
        d: 'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0'
    },
    {
        key: 'globe',
        label: 'World',
        words: 'country language international region website',
        d: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M3 12h18 M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9'
    },
    {
        key: 'link',
        label: 'Website',
        words: 'link url online social',
        d: 'M9 14l6-6M10 7l2-2a5 5 0 0 1 7 7l-2 2m-3 3-2 2a5 5 0 0 1-7-7l2-2'
    },
    // Money and orders
    {
        key: 'credit_card',
        label: 'Payment',
        words: 'card billing pay money checkout',
        d: 'M2 5h20v14H2z M2 10h20 M6 15h4'
    },
    {
        key: 'money',
        label: 'Money',
        words: 'price cost budget amount income salary fee dollar currency',
        d: 'M12 2v20 M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6'
    },
    {
        key: 'receipt',
        label: 'Invoice',
        words: 'receipt billing order summary expenses',
        d: 'M5 2v20l2.5-1.5L10 22l2-1.5 2 1.5 2.5-1.5L19 22V2l-2.5 1.5L14 2l-2 1.5L10 2 7.5 3.5z M9 8h6 M9 12h6 M9 16h3'
    },
    {
        key: 'cart',
        label: 'Order',
        words: 'shopping cart products purchase buy',
        d: 'M2 3h3l2.5 12h11l2-8H6.5 M10 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0 M19 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0'
    },
    {
        key: 'tag',
        label: 'Product',
        words: 'price label item category discount',
        d: 'M3 3h8l10 10-8 8L3 11z M7.5 7.5h.01'
    },
    {
        key: 'gift',
        label: 'Gift',
        words: 'donation reward offer present',
        d: 'M3 8h18v4H3z M5 12v9h14v-9 M12 8v13 M12 8c-1-3-5-5-6-3s3 3 6 3c3 0 7-1 6-3s-5 0-6 3'
    },
    // Time and travel
    {
        key: 'calendar',
        label: 'Dates',
        words: 'calendar event schedule booking appointment availability',
        d: 'M4 5h16v16H4zM8 3v5M16 3v5M4 10h16M8 14h3m2 3h3'
    },
    {
        key: 'clock',
        label: 'Time',
        words: 'hours schedule duration when shift',
        d: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 6v6l4 2'
    },
    {
        key: 'plane',
        label: 'Travel',
        words: 'flight trip journey',
        d: 'M11 4a1 1 0 0 1 2 0v5l8 4.5v2L13 13v5l2.5 2v1.5L12 20.5l-3.5 1V20l2.5-2v-5l-8 2.5v-2L11 9z'
    },
    {
        key: 'car',
        label: 'Vehicle',
        words: 'car transport parking driving',
        d: 'M5 11l2-5h10l2 5 M3 11h18v6H3z M7 17v2 M17 17v2 M7 14h.01 M17 14h.01'
    },
    {
        key: 'truck',
        label: 'Delivery',
        words: 'shipping truck dispatch logistics',
        d: 'M2 6h12v10H2z M14 10h4l4 4v2h-8 M8 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M20 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0'
    },
    // Documents and agreement
    {
        key: 'document',
        label: 'Document',
        words: 'details file form record terms',
        d: 'M5 3h14v18H5z M8 7h5 M8 11h8 M8 15h6'
    },
    {
        key: 'attachment',
        label: 'Attachments',
        words: 'upload files paperclip documents',
        d: 'M21 11l-8.5 8.5a5 5 0 0 1-7-7L14 4a3.3 3.3 0 0 1 4.7 4.7L10 17.4a1.7 1.7 0 0 1-2.4-2.4L15 7.6'
    },
    {
        key: 'camera',
        label: 'Photos',
        words: 'picture image camera media',
        d: 'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0'
    },
    {
        key: 'signature',
        label: 'Signature',
        words: 'sign agreement consent declaration',
        d: 'M3 17c3-6 5-9 6-8s-2 7 0 7 3-5 4-4-1 4 1 4 3-2 4-2 M3 21h18'
    },
    {
        key: 'checklist',
        label: 'Checklist',
        words: 'tasks requirements steps review summary',
        d: 'M9 5h11 M9 12h11 M9 19h11 M3 5l1.5 1.5L7 4 M3 12l1.5 1.5L7 11 M3 19l1.5 1.5L7 18'
    },
    {
        key: 'laptop',
        label: 'Device',
        words: 'computer online equipment technology it',
        d: 'M4 5h16v11H4z M2 19h20'
    },
    // Health and safety
    {
        key: 'heart',
        label: 'Health',
        words: 'wellbeing care medical favourite love',
        d: 'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z'
    },
    {
        key: 'medical',
        label: 'Medical',
        words: 'first aid hospital doctor clinic emergency',
        d: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z'
    },
    {
        key: 'shield',
        label: 'Security',
        words: 'insurance protection privacy safe',
        d: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'
    },
    {
        key: 'lock',
        label: 'Privacy',
        words: 'account password secure confidential',
        d: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3m-4 4v3'
    },
    {
        key: 'alert',
        label: 'Important',
        words: 'warning emergency attention notice',
        d: 'M12 3l10 18H2z M12 10v5 M12 18h.01'
    },
    {
        key: 'leaf',
        label: 'Environment',
        words: 'nature green sustainability',
        d: 'M5 21c0-9 6-15 16-16-1 10-7 16-16 16z M5 21l8-8'
    },
    // Feedback and help
    {
        key: 'star',
        label: 'Rating',
        words: 'feedback review favourite score',
        d: 'M12 3l3 6 6 .9-4.5 4.5 1 6.4-5.5-3-5.5 3 1-6.4L3 10l6-1z'
    },
    {
        key: 'thumbs_up',
        label: 'Satisfaction',
        words: 'like approve feedback happy',
        d: 'M7 10v11H3V10z M7 10l4-8c1.7 0 3 1.3 3 3v4h5a2 2 0 0 1 2 2.4l-1.5 7A2 2 0 0 1 17.5 21H7'
    },
    {
        key: 'lightbulb',
        label: 'Ideas',
        words: 'suggestions innovation tips',
        d: 'M9 18h6 M10 21h4 M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z'
    },
    {
        key: 'question',
        label: 'Questions',
        words: 'help faq ask support',
        d: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 1-1 1.7v.5 M12 17h.01'
    },
    {
        key: 'info',
        label: 'Information',
        words: 'about details notes',
        d: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v6M12 7h.01'
    },
    {
        key: 'headset',
        label: 'Support',
        words: 'help service customer contact center',
        d: 'M4 14v-2a8 8 0 0 1 16 0v2 M4 14h3v5H4z M17 14h3v5h-3z M20 19a3 3 0 0 1-3 3h-3'
    },
    // Other
    {
        key: 'bell',
        label: 'Notifications',
        words: 'alerts reminders updates subscribe',
        d: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4z M10 21h4'
    },
    {
        key: 'flag',
        label: 'Goals',
        words: 'milestone objective priority',
        d: 'M5 21V4 M5 4h12l-2 4 2 4H5'
    },
    {
        key: 'trophy',
        label: 'Achievements',
        words: 'award prize winner competition',
        d: 'M7 4h10v5a5 5 0 0 1-10 0z M7 6H4v1a3 3 0 0 0 3 3 M17 6h3v1a3 3 0 0 1-3 3 M12 14v4 M8 21h8 M9 18h6'
    },
    {
        key: 'settings',
        label: 'Preferences',
        words: 'settings options choices',
        d: 'M3 6h4m4 0h10M7 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M3 17h10m4 0h4M13 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0'
    }
];

const BY_KEY = new Map(SECTION_ICONS.map((icon) => [icon.key, icon]));

/** The drawing for a saved section icon, or null when this set doesn't know it. */
export function sectionIcon(name) {
    return BY_KEY.get(String(name || '')) || null;
}

export default class FinalSectionIcon extends LightningElement {
    @api name;
    get path() {
        const icon = sectionIcon(this.name);
        return icon ? icon.d : null;
    }
}
