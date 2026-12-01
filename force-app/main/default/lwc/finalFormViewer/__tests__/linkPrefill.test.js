import {
    normalizeParams,
    readUtm,
    linkDescriptors,
    buildLinkPlan,
    linkValues,
    parseLinkValue,
    MAX_LINK_VALUE
} from '../linkPrefill';

/**
 * DEFERRED 56 (IMPL_PLAN_LINK_PREFILL §5). Every test here runs on a real
 * spec shape AND on its guest projection (bindings stripped, lookup tags
 * removed), never on hand-made descriptors (review 2, comment 4).
 */
const opts = [
    { value: 'gold', label: 'Gold' },
    { value: 'silver', label: 'Silver' },
    { value: 'bronze', label: 'Bronze' }
];

function formSpec() {
    return {
        form: { type: 'form', targetObject: 'Case' },
        pages: [
            {
                id: 'pg1',
                sections: [
                    {
                        id: 'sec1',
                        elements: [
                            {
                                id: 'el_email',
                                type: 'field',
                                binding: {
                                    object: 'Case',
                                    field: 'SuppliedEmail'
                                },
                                config: { inputType: 'email' }
                            },
                            {
                                id: 'el_code',
                                type: 'field',
                                binding: {
                                    object: 'Case',
                                    field: 'Campaign_Code__c'
                                },
                                config: { inputType: 'text' },
                                linkPrefill: { enabled: true, tag: 'q-c9xw' }
                            },
                            {
                                id: 'el_count',
                                type: 'field',
                                binding: { object: 'Case', field: 'Count__c' },
                                config: { inputType: 'number' }
                            },
                            {
                                id: 'el_due',
                                type: 'field',
                                binding: { object: 'Case', field: 'Due__c' },
                                config: { inputType: 'date' }
                            },
                            {
                                id: 'el_ok',
                                type: 'field',
                                binding: { object: 'Case', field: 'Ok__c' },
                                config: { inputType: 'checkbox' }
                            },
                            {
                                id: 'el_plan',
                                type: 'field',
                                binding: { object: 'Case', field: 'Plan__c' },
                                config: {
                                    inputType: 'picklist',
                                    renderAs: 'Dropdown',
                                    options: opts
                                }
                            },
                            {
                                id: 'el_tiers',
                                type: 'field',
                                binding: { object: 'Case', field: 'Tiers__c' },
                                config: {
                                    inputType: 'picklist',
                                    renderAs: 'Checkbox_Group',
                                    options: opts
                                }
                            },
                            {
                                id: 'el_account',
                                type: 'field',
                                binding: { object: 'Case', field: 'AccountId' },
                                config: { inputType: 'reference' }
                            },
                            {
                                id: 'el_addr',
                                type: 'field',
                                binding: null,
                                config: { inputType: 'address' },
                                linkPrefill: { enabled: true, tag: 'q-addr' }
                            }
                        ]
                    },
                    {
                        id: 'sec_rep',
                        repeat: { childObject: 'Contact' },
                        elements: [
                            {
                                id: 'el_child',
                                type: 'field',
                                binding: {
                                    object: 'Contact',
                                    field: 'LastName'
                                },
                                config: { inputType: 'text' },
                                linkPrefill: { enabled: true, tag: 'q-kid' }
                            }
                        ]
                    }
                ]
            }
        ]
    };
}

function freeformSpec() {
    return {
        form: { type: 'freeform' },
        pages: [
            {
                id: 'pg1',
                sections: [
                    {
                        id: 'sec1',
                        elements: [
                            {
                                id: 'el_yes',
                                type: 'yesNo',
                                config: {},
                                linkPrefill: { enabled: true, tag: 'q-yn' }
                            },
                            {
                                id: 'el_consent',
                                type: 'consent',
                                config: {},
                                linkPrefill: { enabled: true, tag: 'q-ok' }
                            },
                            {
                                id: 'el_pic1',
                                type: 'imageChoice',
                                config: { multiple: false, options: opts },
                                linkPrefill: { enabled: true, tag: 'q-pic' }
                            },
                            {
                                id: 'el_picn',
                                type: 'imageChoice',
                                config: { multiple: true, options: opts },
                                linkPrefill: { enabled: true, tag: 'q-pics' }
                            },
                            {
                                id: 'el_look',
                                type: 'field',
                                config: {
                                    inputType: 'reference',
                                    referenceTo: 'Account'
                                },
                                lookupConfig: { targetObject: 'Account' },
                                linkPrefill: { enabled: true, tag: 'q-a8tv' }
                            },
                            {
                                id: 'el_off',
                                type: 'field',
                                config: { inputType: 'text' },
                                linkPrefill: { enabled: false, tag: 'q-off' }
                            },
                            {
                                id: 'el_team',
                                type: 'field',
                                config: { inputType: 'text' },
                                linkPrefill: { enabled: true, tag: 'q-team' }
                            },
                            {
                                id: 'el_cteam',
                                type: 'field',
                                config: { inputType: 'text' },
                                // a tag without the q- prefix (the first,
                                // dropped `_` design) is never used
                                linkPrefill: { enabled: true, tag: '_old' }
                            }
                        ]
                    }
                ]
            }
        ]
    };
}

/** The guest projection: what FinalGuestController.projectForGuest sends. */
function project(spec) {
    const out = JSON.parse(JSON.stringify(spec));
    for (const page of out.pages) {
        for (const sec of page.sections) {
            for (const el of sec.elements) {
                delete el.binding;
                const kind = el.config && el.config.inputType;
                if (kind === 'reference' || kind === 'lookup') {
                    delete el.linkPrefill;
                }
            }
        }
    }
    return out;
}

function fill(spec, state, signedIn, memberPlan) {
    const d = linkDescriptors(spec);
    const plan = buildLinkPlan(spec, d, { signedIn, memberPlan });
    return linkValues(plan, normalizeParams(state), d);
}

describe('normalizeParams', () => {
    it('lower-cases keys and strips ONE leading c__', () => {
        expect(
            normalizeParams({ 'c__Q-Team': 'A', C__Name__c: 'B', plain: 'C' })
        ).toEqual({ 'q-team': 'A', name__c: 'B', plain: 'C' });
    });
    it('strips only the leading c__', () => {
        expect(normalizeParams({ 'c__q-c__x': 'y' })).toEqual({
            'q-c__x': 'y'
        });
    });
    it('drops empty values', () => {
        expect(normalizeParams({ a: '', b: null })).toEqual({});
    });
});

describe('readUtm', () => {
    it('reads the three utm parameters, with or without c__', () => {
        expect(
            readUtm(
                normalizeParams({
                    utm_source: 'chatgpt.com',
                    c__utm_medium: 'referral',
                    other: 'x'
                })
            )
        ).toEqual({ source: 'chatgpt.com', medium: 'referral' });
    });
    it('returns null when the link carries none', () => {
        expect(readUtm({ a: 'b' })).toBeNull();
    });
});

describe('signed-in Form: field names and tags', () => {
    it('fills every kind by field name, ignoring case and c__', () => {
        const { values, lookups } = fill(
            formSpec(),
            {
                c__SuppliedEmail: 'jane@acme.com',
                c__count__c: '42',
                c__Due__c: '2028-02-29',
                c__Ok__c: 'false',
                c__Plan__c: 'silver',
                c__Tiers__c: 'gold,bronze,nope,gold',
                c__AccountId: '001000000000001AAA'
            },
            true
        );
        expect(values).toEqual({
            el_email: 'jane@acme.com',
            el_count: 42,
            el_due: '2028-02-29',
            el_ok: false,
            el_plan: 'silver',
            el_tiers: ['gold', 'bronze']
        });
        expect(lookups).toEqual({ el_account: '001000000000001AAA' });
    });

    it('lets the tag win when the same question gets both', () => {
        const { values } = fill(
            formSpec(),
            { Campaign_Code__c: 'from-field', 'q-c9xw': 'from-tag' },
            true
        );
        expect(values.el_code).toBe('from-tag');
    });

    it('never fills a repeating section, an address or a file', () => {
        const { values } = fill(
            formSpec(),
            { 'q-kid': 'x', LastName: 'y', 'q-addr': 'z' },
            true
        );
        expect(values).toEqual({});
    });
});

describe('guest: tags only', () => {
    it('ignores field names and lookups on the full spec', () => {
        const { values, lookups } = fill(
            formSpec(),
            {
                SuppliedEmail: 'x@y.com',
                AccountId: '001000000000001AAA',
                'q-c9xw': 'spring'
            },
            false
        );
        expect(values).toEqual({ el_code: 'spring' });
        expect(lookups).toEqual({});
    });

    it('works the same on the guest projection', () => {
        const { values, lookups } = fill(
            project(formSpec()),
            { SuppliedEmail: 'x@y.com', 'q-c9xw': 'spring' },
            false
        );
        expect(values).toEqual({ el_code: 'spring' });
        expect(lookups).toEqual({});
    });

    it('a Freeform lookup tag does nothing for a guest', () => {
        const { lookups } = fill(
            freeformSpec(),
            { 'q-a8tv': '001000000000001AAA' },
            false
        );
        expect(lookups).toEqual({});
    });
});

describe('signed-in site member: the projected spec plus the member plan', () => {
    const memberPlan = {
        fields: { suppliedemail: 'el_email', accountid: 'el_account' },
        lookupTags: {}
    };
    it('fills field names only through the member plan', () => {
        const spec = project(formSpec());
        expect(fill(spec, { SuppliedEmail: 'a@b.com' }, true).values).toEqual(
            {}
        );
        const { values, lookups } = fill(
            spec,
            { SuppliedEmail: 'a@b.com', AccountId: '001000000000001AAA' },
            true,
            memberPlan
        );
        expect(values).toEqual({ el_email: 'a@b.com' });
        expect(lookups).toEqual({ el_account: '001000000000001AAA' });
    });
    it('gets Freeform lookup tags back from the member plan', () => {
        const spec = project(freeformSpec());
        const { lookups } = fill(
            spec,
            { 'q-a8tv': '001000000000001AAA' },
            true,
            { fields: {}, lookupTags: { 'q-a8tv': 'el_look' } }
        );
        expect(lookups).toEqual({ el_look: '001000000000001AAA' });
    });
});

describe('Freeform kinds', () => {
    it('parses Yes/No and consent as real booleans', () => {
        const { values } = fill(
            freeformSpec(),
            { 'q-yn': 'yes', 'q-ok': '0' },
            false
        );
        expect(values).toEqual({ el_yes: true, el_consent: false });
    });
    it('single image choice takes one value; multiple takes an array', () => {
        const { values } = fill(
            freeformSpec(),
            { 'q-pic': 'gold', 'q-pics': 'silver,gold' },
            false
        );
        expect(values).toEqual({
            el_pic1: 'gold',
            el_picn: ['silver', 'gold']
        });
    });
    it('ignores a switched-off tag', () => {
        expect(fill(freeformSpec(), { 'q-off': 'x' }, false).values).toEqual(
            {}
        );
    });
    it('?q-team= and ?c__q-team= both fill q-team', () => {
        expect(fill(freeformSpec(), { 'q-team': 'a' }, false).values).toEqual({
            el_team: 'a'
        });
        expect(
            fill(freeformSpec(), { 'c__q-team': 'b' }, false).values
        ).toEqual({
            el_team: 'b'
        });
    });
    it('a tag without the q- prefix never fills', () => {
        expect(fill(freeformSpec(), { _old: 'c' }, false).values).toEqual({});
    });
});

describe('parseLinkValue drops what does not fit', () => {
    const d = linkDescriptors(formSpec());
    it.each([
        ['el_due', '2026-02-30'],
        ['el_due', '2026-13-01'],
        ['el_count', 'abc'],
        ['el_count', '0x10'], // Number() alone reads this as 16
        ['el_count', '1e3'], // ...and this as 1000
        ['el_count', 'Infinity'],
        ['el_ok', 'maybe'],
        ['el_plan', 'Gold'], // a label never picks an option (#361)
        ['el_tiers', 'nope,never'],
        ['el_account', '001-not-an-id'],
        ['el_email', '   ']
    ])('%s ← %s', (elId, raw) => {
        const { values, lookups } = linkValues(
            { fields: { p: elId }, tags: {} },
            { p: raw },
            d
        );
        expect(values).toEqual({});
        expect(lookups).toEqual({});
    });
    it('caps a giant value', () => {
        expect(
            parseLinkValue('x'.repeat(MAX_LINK_VALUE + 1), d.el_email)
        ).not.toBe('x'.repeat(MAX_LINK_VALUE + 1));
    });
    it('accepts a real leap day', () => {
        expect(parseLinkValue('2028-02-29', d.el_due)).toBe('2028-02-29');
    });
    it.each([
        ['42', 42],
        ['-3.5', -3.5],
        ['+2', 2],
        ['.5', 0.5],
        [' 7 ', 7]
    ])('a plain decimal %p fills %p', (raw, expected) => {
        expect(parseLinkValue(raw, d.el_count)).toBe(expected);
    });
});
