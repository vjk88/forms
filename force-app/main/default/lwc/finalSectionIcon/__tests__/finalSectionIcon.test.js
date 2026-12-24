import { createElement } from 'lwc';
import FinalSectionIcon, { DRAWINGS, sectionIcon } from 'c/finalSectionIcon';
import FinalSectionRenderer from 'c/finalSectionRenderer';
import FIRST_46 from './first46.json';

/**
 * Section-header icons (DESIGN_SYSTEM.md, "Icons"): our own drawings, each
 * with a friendly name and search words; an unknown saved name draws nothing.
 */
describe('c-final-section-icon', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('gives every icon its own key and its own drawing, on the grid', () => {
        const entries = Object.entries(DRAWINGS);
        expect(entries).toHaveLength(300);
        expect(new Set(Object.values(DRAWINGS)).size).toBe(entries.length);
        for (const [key, d] of entries) {
            expect(key).toMatch(/^[a-z_]+$/);
            // one path of plain drawing commands, starting with a move
            expect(d).toMatch(/^M[MmLlHhVvCcSsQqTtAaZz0-9 .,-]+$/);
        }
    });

    it('never changes the first 46 drawings: published forms use them', () => {
        const first = Object.keys(FIRST_46);
        expect(first).toHaveLength(46);
        for (const key of first) {
            expect(DRAWINGS[key]).toBe(FIRST_46[key]);
        }
    });

    it('a name from Object itself is not an icon', () => {
        expect(sectionIcon('constructor')).toBeNull();
        expect(sectionIcon('toString')).toBeNull();
        expect(sectionIcon(null)).toBeNull();
    });

    it('draws a known icon and nothing for an old Salesforce name', async () => {
        const el = createElement('c-final-section-icon', {
            is: FinalSectionIcon
        });
        el.name = 'person';
        document.body.appendChild(el);
        await Promise.resolve();
        const svg = el.shadowRoot.querySelector('svg');
        expect(svg.getAttribute('aria-hidden')).toBe('true');
        expect(svg.querySelector('path').getAttribute('d')).toBe(
            sectionIcon('person').d
        );
        el.name = 'utility:user';
        await Promise.resolve();
        expect(el.shadowRoot.querySelector('svg')).toBeNull();
    });

    it('a section shows its drawn icon; an old pick alone keeps no empty header', async () => {
        const mount = (section) => {
            const el = createElement('c-final-section-renderer', {
                is: FinalSectionRenderer
            });
            el.section = { id: 's1', style: 'card', elements: [], ...section };
            document.body.appendChild(el);
            return el;
        };
        const drawn = mount({ title: 'Payment', icon: 'credit_card' });
        await Promise.resolve();
        const icon = drawn.shadowRoot.querySelector('c-final-section-icon');
        expect(icon.name).toBe('credit_card');
        expect(
            drawn.shadowRoot.querySelector('lightning-icon.sec-icon')
        ).toBeNull();

        const old = mount({ icon: 'utility:user' });
        await Promise.resolve();
        expect(old.shadowRoot.querySelector('.sec-head')).toBeNull();
    });
});
