import { createElement } from 'lwc';
import FinalSectionIcon, {
    SECTION_ICONS,
    sectionIcon
} from 'c/finalSectionIcon';
import FinalSectionRenderer from 'c/finalSectionRenderer';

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

    it('gives every icon its own key, label, words and drawing', () => {
        const keys = SECTION_ICONS.map((i) => i.key);
        const labels = SECTION_ICONS.map((i) => i.label);
        const drawings = SECTION_ICONS.map((i) => i.d);
        expect(new Set(keys).size).toBe(keys.length);
        expect(new Set(labels).size).toBe(labels.length);
        expect(new Set(drawings).size).toBe(drawings.length);
        for (const icon of SECTION_ICONS) {
            expect(icon.key).toMatch(/^[a-z_]+$/);
            expect(icon.words.trim()).not.toBe('');
            expect(icon.d).toMatch(/^M/);
        }
        expect(SECTION_ICONS.length).toBeGreaterThanOrEqual(40);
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
