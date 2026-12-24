import {
    currentDestination,
    moveDestinations,
    moveIntent,
    moveSource
} from '../movement';

const q = (id, label, type = 'field') => ({ id, label, type });
const PAGES = () => [
    {
        id: 'contact',
        name: 'Contact',
        sections: [
            {
                id: 'details',
                title: 'Your details',
                elements: [q('name', 'Full name'), q('email', 'Email')]
            },
            {
                id: 'image',
                block: true,
                elements: [q('picture', '', 'image')]
            }
        ]
    },
    {
        id: 'followup',
        name: 'Follow-up',
        sections: [
            {
                id: 'notifications',
                title: 'Notifications',
                elements: [q('phone', 'Phone'), q('phone2', 'Phone')]
            },
            {
                id: 'cases',
                title: 'Cases',
                repeat: { childObject: 'Case' },
                elements: [q('subject', 'Subject')]
            }
        ]
    },
    { id: 'end', name: 'Wrap up', sections: [] }
];
const spots = (kind, id, pages = PAGES()) =>
    moveDestinations(pages, kind, id).map(
        (d) => `${d.pageId}/${d.sectionId || '-'}: ${d.label}`
    );

describe('where things can move', () => {
    it('a question: every fitting section, before each question or at the end', () => {
        expect(spots('element', 'email')).toEqual([
            'contact/details: Before “Full name”',
            'contact/details: At end',
            'followup/notifications: Before “Phone”',
            'followup/notifications: Before “Phone (2)”',
            'followup/notifications: At end',
            // no section there yet: moving makes one
            'end/-: At end'
        ]);
    });

    it('a question of a related list never leaves for an ordinary section', () => {
        expect(spots('element', 'subject')).toEqual(['followup/cases: At end']);
    });

    it('files and calculated answers never enter a related list', () => {
        const pages = PAGES();
        pages[0].sections[0].elements.push(
            q('total', 'Total', 'formula'),
            q('cv', 'CV', 'file')
        );
        pages[1].sections.shift();
        ['total', 'cv'].forEach((id) =>
            expect(
                moveDestinations(pages, 'element', id).some(
                    (d) => d.sectionId === 'cases'
                )
            ).toBe(false)
        );
    });

    it('a section or block: any page; a page: around the other pages', () => {
        expect(spots('section', 'image')).toEqual([
            'contact/-: Before “Your details”',
            'contact/-: At end',
            'followup/-: Before “Notifications”',
            'followup/-: Before “Cases”',
            'followup/-: At end',
            'end/-: At end'
        ]);
        expect(spots('section', 'details')[0]).toBe(
            'contact/-: Before “Image”'
        );
        expect(spots('page', 'followup')).toEqual(
            [
                '-/-: Before “Contact”',
                '-/-: Before “Wrap up”',
                '-/-: At end'
            ].map((s) => s.replace('-/-', 'null/-'))
        );
    });

    it('starts at the current spot', () => {
        expect(currentDestination(PAGES(), 'element', 'name')).toEqual({
            pageId: 'contact',
            sectionId: 'details',
            beforeId: 'email'
        });
        expect(currentDestination(PAGES(), 'page', 'end')).toEqual({
            pageId: null,
            sectionId: null,
            beforeId: null
        });
        expect(currentDestination(PAGES(), 'section', 'gone')).toBeNull();
    });

    it('a block picked in the preview moves as its whole section', () => {
        expect(moveSource(PAGES(), { kind: 'element', id: 'picture' })).toEqual(
            { kind: 'section', id: 'image' }
        );
        expect(moveSource(PAGES(), { kind: 'element', id: 'email' })).toEqual({
            kind: 'element',
            id: 'email'
        });
        expect(moveSource(PAGES(), { kind: 'element', id: 'gone' })).toBeNull();
        expect(moveSource(PAGES(), null)).toBeNull();
    });
});

describe('what a move asks the Studio to do', () => {
    const ask = (kind, id, to) => moveIntent(PAGES(), { kind, id }, to);

    it('a question before another, at an end, or to a page without a section', () => {
        expect(
            ask('element', 'email', {
                pageId: 'followup',
                sectionId: 'notifications',
                beforeId: 'phone'
            })
        ).toEqual({
            name: 'moveelement',
            detail: {
                id: 'email',
                sectionId: 'notifications',
                beforeId: 'phone'
            }
        });
        expect(
            ask('element', 'email', {
                pageId: 'end',
                sectionId: null,
                beforeId: null
            })
        ).toEqual({
            name: 'moveelement',
            detail: { id: 'email', pageId: 'end' }
        });
    });

    it('sections and pages', () => {
        expect(
            ask('section', 'image', {
                pageId: 'followup',
                sectionId: null,
                beforeId: 'cases'
            })
        ).toEqual({
            name: 'movesection',
            detail: {
                id: 'image',
                pageId: 'followup',
                beforeSectionId: 'cases'
            }
        });
        expect(
            ask('page', 'end', {
                pageId: null,
                sectionId: null,
                beforeId: 'contact'
            })
        ).toEqual({
            name: 'movepage',
            detail: { id: 'end', beforeId: 'contact' }
        });
    });

    it.each([
        ['the same spot', 'email', 'contact', 'details', null],
        ['a question that is gone', 'gone', 'contact', 'details', null],
        ['a spot that is gone', 'email', 'followup', 'notifications', 'gone'],
        ['a place it may not go', 'email', 'followup', 'cases', null]
    ])('nothing for %s', (_, id, pageId, sectionId, beforeId) => {
        expect(ask('element', id, { pageId, sectionId, beforeId })).toBeNull();
    });
});
