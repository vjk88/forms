import { LightningElement, api } from 'lwc';

// Decorative only. The surrounding button or heading owns the accessible name.
const DRAWINGS = new Map(
    Object.entries({
        // The folded page, eyes and checkmark nose from the Nosy mascot.
        nosy: 'M4 19 3 5l11-2 6 5 1 11M14 3l1 6 5-1M2 20h20M7 12a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0M14 12a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0M10 16l1.5 1.5L14 15',
        form: 'M5 3h14v18H5z M8 7h5 M8 11h8 M8 15h6',
        survey: 'M4 4h16v13h-9l-5 4v-4H4z M8 13v-2m4 2V7m4 6V9',
        freeform:
            'M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7 M9 15l1-4L19 2l3 3-9 9z M17 4l3 3',
        build: 'M3 4h7v7H3z M14 4h7v4h-7z M3 15h7v5H3z M14 12h7v8h-7z',
        design: 'M20 3c-3-2-9 6-11 9l3 3c3-2 11-9 8-12z M9 12c-6-1-3 6-7 7 6 3 11 0 10-4',
        translate:
            'M3 5h12 M9 2v3 M4 9c1 4 4 6 7 7 M13 5C12 11 8 15 3 17 M12 21l5-12 5 12 M14 17h6',
        settings:
            'M3 6h4m4 0h10M7 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M3 17h10m4 0h4M13 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
        search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0z M15 15l6 6',
        forward: 'M4 12h16m-6-6 6 6-6 6',
        back: 'M20 12H4m6-6-6 6 6 6',
        undo: 'M9 5l-6 6 6 6M3 11h11a7 7 0 0 1 7 7',
        redo: 'M15 5l6 6-6 6m6-6H10a7 7 0 0 0-7 7',
        publish: 'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
        list: 'M4 5h2m4 0h10M4 12h2m4 0h10M4 19h2m4 0h10',
        layers: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
        strategy: 'M4 4h6v6H4z M14 14h6v6h-6z M7 10v7h7M10 7h7v3m-3-3 3-3 3 3',
        magicwand:
            'M3 18 15 6l3 3L6 21z M12 9l3 3M5 3v6M2 6h6M19 13v6m-3-3h6M18 2v2',
        data_mapping:
            'M3 4h6v6H3z M15 4h6v6h-6z M9 15h6v6H9z M6 10v2h12v-2M12 12v3',
        text_color: 'M5 16 11 3h2l6 13 M8 11h8 M3 21h18',
        text: 'M4 8V4h16v4M12 4v16m-4 0h8',
        image: 'M3 4h18v16H3z M3 16l5-5 5 5 3-3 5 5 M16 8h.01',
        layout: 'M3 4h18v16H3z M3 9h18M10 9v11',
        textbox: 'M8 6H3v12h5m8 0h5V6h-5M10 3h4m-2 0v18m-2 0h4',
        rows: 'M3 4h18v6H3zM3 14h18v6H3z',
        check: 'M4 12l5 5L20 6',
        success: 'M21 12a9 9 0 1 1-9-9 M8 11l4 4 9-10',
        location:
            'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
        metrics: 'M4 4v16h17M8 16v-5m5 5V5m5 11V8',
        favorite: 'M12 3l3 6 6 .9-4.5 4.5 1 6.4-5.5-3-5.5 3 1-6.4L3 10l6-1z',
        table: 'M3 4h18v16H3zM3 9h18M3 14h18M9 4v16M15 4v16',
        number_input: 'M9 3 6 21M18 3l-3 18M4 9h17M3 15h17',
        email: 'M3 5h18v14H3z M3 6l9 7 9-7',
        link: 'M9 14l6-6M10 7l2-2a5 5 0 0 1 7 7l-2 2m-3 3-2 2a5 5 0 0 1-7-7l2-2',
        event: 'M4 5h16v16H4zM8 3v5M16 3v5M4 10h16M8 14h3m2 3h3',
        formula: 'M5 20q4 1 5-4l2-9q1-5 6-3M7 10h8m0 4 5 6m0-6-5 6',
        clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 6v6l4 2',
        access: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
        results: 'M3 12l5 5 12-12M3 6l2 2 4-4 M13 18h8',
        choice: 'M3 6l2 2 4-5 M12 6h9 M3 16l2 2 4-5 M12 16h9',
        info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v6M12 7h.01',
        action: 'M4 5h16v11h-4 M8 16H4V5 M10 10l3 11 2-5 5-2z',
        add: 'M12 5v14M5 12h14',
        help: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 1-1 1.7v.5 M12 17h.01',
        people: 'M12 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M3 20a6 6 0 0 1 12 0 M15 5a3 3 0 0 1 0 6 M17 14a6 6 0 0 1 4 6',
        gauge: 'M3 17a9 9 0 0 1 18 0 M12 17l4-6 M3 17h2 M19 17h2 M12 8v2',
        opinion_scale: 'M3 9h5v6H3z M9.5 9h5v6h-5z M16 9h5v6h-5z',
        likert: 'M3 12h18 M4 9v6 M12 9v6 M20 9v6 M8 10.5v3 M16 10.5v3',
        emoji: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M8 14.5c1 1.3 2.3 2 4 2s3-.7 4-2 M9 9.5h.01 M15 9.5h.01',
        yes_no: 'M7 10v11H3V10z M7 10l4-8c1.7 0 3 1.3 3 3v4h5a2 2 0 0 1 2 2.4l-1.5 7A2 2 0 0 1 17.5 21H7',
        ranking: 'M6 4v16 M3 7l3-3 3 3 M3 17l3 3 3-3 M12 6h9 M12 12h7 M12 18h5',
        long_text: 'M4 6h16 M4 10h16 M4 14h16 M4 18h10',
        rich_text: 'M13 4v16 M17 4v16 M19 4H9.5a4.5 4.5 0 0 0 0 9H13',
        image_choice:
            'M3 3h8v8H3z M13 3h8v8h-8z M3 13h8v8H3z M13 18l2.5 2.5L21 15',
        divider:
            'M3 12h18 M5 5h3 M10.5 5h3 M16 5h3 M5 19h3 M10.5 19h3 M16 19h3',
        spacer: 'M4 3h16 M4 21h16 M12 7v10 M9 10l3-3 3 3 M9 14l3 3 3-3',
        consent: 'M4 4h16v16H4z M8 12l3 3 5-6',
        attachment:
            'M21 11l-8.5 8.5a5 5 0 0 1-7-7L14 4a3.3 3.3 0 0 1 4.7 4.7L10 17.4a1.7 1.7 0 0 1-2.4-2.4L15 7.6',
        phone: 'M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z',
        dropdown: 'M3 5h18v14H3z M8 10l4 4 4-4',
        single_choice:
            'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
        lookup: 'M3 3h13v8 M3 3v13h7 M6 7h7 M6 11h4 M19 16a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M18.2 18.2 21 21',
        // starter cards
        demo: 'M3 4h18v13H3z M10 7.5v6l5-3z M8 21h8 M12 17v4',
        badge: 'M5 6h14v15H5z M9 6V3h6v3 M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M8.5 18a3.5 3.5 0 0 1 7 0',
        incident: 'M12 3 2.5 20h19z M12 9.5v5 M12 17.2h.01',
        volunteer:
            'M12 11 8.2 7.3a2.4 2.4 0 0 1 3.8-3 2.4 2.4 0 0 1 3.8 3z M3 14h4l3 2h4a1.5 1.5 0 0 1 0 3h-4 M14.5 17.5 20 14.5a1.5 1.5 0 0 1 1 2.6L14 21H7l-4-1',
        job: 'M3 8h18v12H3z M9 8V4h6v4 M3 13h7 M14 13h7 M10 11.5h4v3h-4z'
    })
);
// Only true synonyms. Never point two different meanings at one drawing:
// draw a new one instead (DESIGN_SYSTEM.md, Icons).
const ALIASES = new Map(
    Object.entries({
        apps: 'build',
        brush: 'design'
    })
);

/** True when `name` has a drawing (with or without a `utility:` prefix). */
export function hasStudioIcon(name) {
    if (name === 'mark') {
        return true;
    }
    const key = String(name || '')
        .toLowerCase()
        .replace(/^utility:/, '');
    return DRAWINGS.has(ALIASES.get(key) || key);
}
export default class FinalStudioIcon extends LightningElement {
    @api name;
    @api tone;
    @api size;
    get mark() {
        return this.name === 'mark';
    }
    get path() {
        const key = String(this.name || '')
            .toLowerCase()
            .replace(/^utility:/, '');
        return DRAWINGS.get(ALIASES.get(key) || key);
    }
}
