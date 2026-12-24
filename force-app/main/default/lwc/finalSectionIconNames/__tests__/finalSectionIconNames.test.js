import { ICON_TOPICS, findIcons, iconLabel } from 'c/finalSectionIconNames';
import { DRAWINGS } from 'c/finalSectionIcon';

const all = ICON_TOPICS.flatMap((topic) => topic.icons);
const labels = (search) =>
    findIcons(search).flatMap((topic) => topic.icons.map((i) => i.label));

describe('c/finalSectionIconNames', () => {
    it('names every drawing once, and nothing that has no drawing', () => {
        expect(all.map((i) => i.key).sort()).toEqual(
            Object.keys(DRAWINGS).sort()
        );
    });

    it('gives every icon its own label, and search words', () => {
        expect(new Set(all.map((i) => i.label)).size).toBe(all.length);
        for (const icon of all) {
            expect(icon.label).not.toBe('');
            expect(icon.words).toMatch(/\S/);
            expect(icon.words).not.toContain('|');
        }
    });

    it('no search shows every topic; a search leaves the empty ones out', () => {
        expect(findIcons('')).toHaveLength(ICON_TOPICS.length);
        expect(findIcons('  ')).toHaveLength(ICON_TOPICS.length);
        expect(findIcons('dentist').map((t) => t.label)).toEqual(['Health']);
        expect(findIcons('zzz')).toEqual([]);
    });

    it('matches the start of a word, in any case', () => {
        expect(labels('CAR')).toContain('Vehicle');
        expect(labels('car')).not.toContain('Medical record'); // no "car" word
        expect(labels('credit card')).toEqual(['Payment']); // the key's words
        expect(labels('ental')).not.toContain('Dental');
    });

    it('finds something for the titles people give their sections', () => {
        for (const title of [
            'Emergency contact',
            'Medical history',
            'Contact details',
            'Phone number',
            'Bank details',
            'Driver license',
            'Payments',
            'Jobs',
            'Kids',
            'Allergies',
            'Disabled',
            'Health and safety'
        ]) {
            expect([title, labels(title).length > 0]).toEqual([title, true]);
        }
        // every word beats any word
        expect(labels('medical history')).toEqual(['Medical record']);
        expect(labels('allergies')).toEqual(['Grains']);
    });

    it('puts whole-word matches first', () => {
        expect(labels('car')[0]).toBe('Vehicle');
        expect(labels('car')).toContain('Care');
    });

    it('names a saved icon, and stays quiet about one it does not know', () => {
        expect(iconLabel('credit_card')).toBe('Payment');
        expect(iconLabel('utility:user')).toBe('');
        expect(iconLabel(undefined)).toBe('');
    });
});
