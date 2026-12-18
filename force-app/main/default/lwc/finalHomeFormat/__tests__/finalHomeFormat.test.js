import {
    greetingFor,
    typeOf,
    typeIconOf,
    statusOf,
    editedLabel,
    initialsOf
} from 'c/finalHomeFormat';

describe('finalHomeFormat', () => {
    it('greets by the hour', () => {
        expect(greetingFor(new Date(2026, 11, 11, 0, 5))).toBe('Good morning');
        expect(greetingFor(new Date(2026, 11, 11, 11, 59))).toBe(
            'Good morning'
        );
        expect(greetingFor(new Date(2026, 11, 11, 12, 0))).toBe(
            'Good afternoon'
        );
        expect(greetingFor(new Date(2026, 11, 11, 17, 59))).toBe(
            'Good afternoon'
        );
        expect(greetingFor(new Date(2026, 11, 11, 18, 0))).toBe('Good evening');
    });

    it('gives each kind an icon and treats an unknown kind as a Form', () => {
        expect(typeIconOf('Survey')).toBe('survey');
        expect(typeIconOf('Freeform')).toBe('freeform');
        expect(typeIconOf('Form')).toBe('form');
        expect(typeOf(undefined)).toBe('Form');
        expect(typeOf('Something else')).toBe('Form');
        expect(typeIconOf(null)).toBe('form');
    });

    it('names the status in one badge', () => {
        expect(statusOf({ activeVersion: 2, hasDraft: false })).toEqual({
            label: 'Live',
            live: true,
            state: 'published'
        });
        expect(statusOf({ activeVersion: 2, hasDraft: true })).toEqual({
            label: 'Live + draft',
            live: true,
            state: 'draft'
        });
        expect(statusOf({ activeVersion: null, hasDraft: true })).toEqual({
            label: 'Draft',
            live: false,
            state: 'draft'
        });
        expect(
            statusOf({ status: 'Archived', activeVersion: 2, hasDraft: false })
        ).toEqual({
            label: 'Archived',
            live: false,
            state: 'archived'
        });
    });

    describe('editedLabel', () => {
        const now = new Date(2026, 11, 11, 15, 0, 0);
        const ago = (ms) => new Date(now.getTime() - ms);

        it('says how long ago, then the day, then the date', () => {
            expect(editedLabel(ago(20 * 1000), now)).toBe('Just now');
            expect(editedLabel(ago(12 * 60 * 1000), now)).toBe('12m ago');
            expect(editedLabel(ago(2 * 60 * 60 * 1000), now)).toBe('2h ago');
            expect(editedLabel(new Date(2026, 11, 10, 22, 0), now)).toBe(
                'Yesterday'
            );
            expect(editedLabel(new Date(2026, 11, 8, 9, 0), now)).toBe(
                '3d ago'
            );
            expect(editedLabel(new Date(2026, 11, 2, 9, 0), now)).toBe('Dec 2');
            expect(editedLabel(new Date(2025, 10, 28, 9, 0), now)).toBe(
                'Nov 28, 2025'
            );
        });

        it('writes an older date in the person’s own locale', () => {
            const old = new Date(2026, 0, 5, 10, 0).toISOString();
            expect(editedLabel(old, now)).toBe('Jan 5');
            expect(editedLabel(old, now, 'de-DE')).not.toBe('Jan 5');
        });

        it('is blank for no date or a bad one', () => {
            expect(editedLabel(null, now)).toBe('');
            expect(editedLabel('not a date', now)).toBe('');
        });

        it('reads a hot "yesterday evening" as Yesterday, not hours ago', () => {
            // 23 hours ago but on the previous calendar day
            expect(
                editedLabel(
                    new Date(2026, 11, 10, 16, 30),
                    new Date(2026, 11, 11, 15, 30)
                )
            ).toBe('Yesterday');
        });
    });

    it('makes initials', () => {
        expect(initialsOf('Maya Chen')).toBe('MC');
        expect(initialsOf('  vijay  ')).toBe('V');
        expect(initialsOf('Ana Maria Lopez')).toBe('AL');
        expect(initialsOf('')).toBe('');
        expect(initialsOf(null)).toBe('');
    });
});
