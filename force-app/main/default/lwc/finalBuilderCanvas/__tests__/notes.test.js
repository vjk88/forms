import { cardNotes } from '../notes';
const el = { id: 'first', type: 'field' };
it.each([
    ['reuse', true, 'new '],
    ['update', false, 'new '],
    ['update', true, '']
])(
    'checks match and write flags for values and links: %s %s',
    (onMatch, writeOnMatch, prefix) => {
        const a = {
            id: 'step',
            object: 'Contact',
            operation: 'findOrCreate',
            match: {
                onMatch,
                field: 'Email',
                source: { kind: 'answer', elementKey: 'first' }
            },
            fields: [
                {
                    field: 'FirstName',
                    source: { kind: 'answer', elementKey: 'first' },
                    writeOnMatch
                },
                {
                    field: 'AccountId',
                    source: { kind: 'recordRef', ref: 'answer:first' },
                    writeOnMatch
                }
            ]
        };
        const get = cardNotes({
            form: { type: 'freeform' },
            mapping: { actions: [a] }
        });
        expect(get(el, true).map((n) => n.label)).toEqual([
            'Used to find Contact',
            'Saved to ' + prefix + 'Contact · First Name',
            'Linked to ' + prefix + 'Contact · Account Id'
        ]);
    }
);
it('distinguishes direct field labels, unbound answers and storage', () => {
    const note = cardNotes(
        { form: { type: 'form', targetObject: 'Case' } },
        {},
        { Case: { SuppliedPhone: { label: 'Web Phone' } } }
    );
    expect(
        note({ ...el, binding: { field: 'SuppliedPhone' } }, true)[0].label
    ).toBe('Saved to Case · Web Phone');
    expect(note(el, true)[0].label).toBe('No field selected');
    expect(cardNotes({ form: { type: 'freeform' } })(el, true)[0].label).toBe(
        'Submission only'
    );
    expect(cardNotes({ form: { type: 'survey' } })(el, true)[0].label).toBe(
        'Response only'
    );
});
