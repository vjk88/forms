import {
    POLICY_PRESERVE_EDITS,
    POLICY_ALWAYS_REPLACE,
    createAutofillSession,
    seedStaticDefaults,
    onManualEdit,
    onSourceChanged,
    onResult,
    reconcileAutofillSession,
    resolveDefault,
    isUntouchedStartingValue,
    clearStartingMarker
} from '../autofillEngine';

/**
 * DEFERRED 56 (IMPL_PLAN_LINK_PREFILL §6): starting values (author defaults
 * and link values) and record pages, at engine level.
 */
const RECORD = '001000000000001AAA';

const titleRule = (policy) => ({
    id: 'af_title',
    enabled: true,
    source: { type: 'lookup', elementId: 'el_account' },
    policy,
    mappings: [{ id: 'm1', from: 'Title', to: 'el_title' }]
});

function fillTitle(policy, answers, opening, initialDefaults) {
    const session = createAutofillSession({
        sessionId: 's9',
        rules: [titleRule(policy)],
        initialDefaults
    });
    const { requestIdentity } = onSourceChanged(session, 'af_title', RECORD, {
        opening
    });
    return {
        session,
        res: onResult(
            session,
            requestIdentity,
            { Title: 'Autofilled' },
            answers
        )
    };
}

describe('rule 9: the stored record wins on open', () => {
    describe.each([POLICY_PRESERVE_EDITS, POLICY_ALWAYS_REPLACE])(
        '%s',
        (policy) => {
            it('an opening result never replaces a stored value', () => {
                const { res } = fillTitle(
                    policy,
                    { el_title: 'Stored title' },
                    true
                );
                expect(res.patch.el_title).toBeUndefined();
            });
            it.each([[false], [0]])('a stored %p counts as a value', (v) => {
                const { res } = fillTitle(policy, { el_title: v }, true);
                expect(res.patch.el_title).toBeUndefined();
            });
            it.each([[null], [undefined], ['']])(
                'a stored %p is filled on open',
                (v) => {
                    const { res } = fillTitle(policy, { el_title: v }, true);
                    expect(res.patch.el_title).toBe('Autofilled');
                }
            );
            it('an opening result may still replace an untouched default', () => {
                const { res } = fillTitle(
                    policy,
                    { el_title: 'Default title' },
                    true,
                    { el_title: 'Default title' }
                );
                expect(res.patch.el_title).toBe('Autofilled');
            });
        }
    );

    it('a later lookup change by the person follows the policy', () => {
        expect(
            fillTitle(
                POLICY_PRESERVE_EDITS,
                { el_title: 'Stored title' },
                false
            ).res.patch.el_title
        ).toBeUndefined();
        expect(
            fillTitle(
                POLICY_ALWAYS_REPLACE,
                { el_title: 'Stored title' },
                false
            ).res.patch.el_title
        ).toBe('Autofilled');
    });
});

describe('rule 8: Autofill beats a starting value', () => {
    it.each([POLICY_PRESERVE_EDITS, POLICY_ALWAYS_REPLACE])(
        'replaces an untouched default and takes ownership (%s)',
        (policy) => {
            const { session, res } = fillTitle(
                policy,
                { el_title: 'Default title' },
                false,
                { el_title: 'Default title' }
            );
            expect(res.patch.el_title).toBe('Autofilled');
            expect(session.owner.el_title.ruleId).toBe('af_title');
            // the answer is Autofill's now: a late link plan must keep it
            expect(
                isUntouchedStartingValue(session, 'el_title', {
                    el_title: 'Autofilled'
                })
            ).toBe(false);
        }
    );
    it('a typed value is still preserved under preserveEdits', () => {
        const session = createAutofillSession({
            sessionId: 's8',
            rules: [titleRule(POLICY_PRESERVE_EDITS)],
            initialDefaults: { el_title: 'Default title' }
        });
        onManualEdit(session, 'el_title', 'Typed');
        const { requestIdentity } = onSourceChanged(
            session,
            'af_title',
            RECORD
        );
        const res = onResult(
            session,
            requestIdentity,
            { Title: 'Autofilled' },
            { el_title: 'Typed' }
        );
        expect(res.patch.el_title).toBeUndefined();
    });
});

describe('starting-value markers', () => {
    it('a manual edit (or clear) forgets both markers', () => {
        const session = createAutofillSession({
            initialDefaults: { el_a: 'x' }
        });
        session.startingSource.el_a = 'link';
        expect(isUntouchedStartingValue(session, 'el_a', { el_a: 'x' })).toBe(
            true
        );
        onManualEdit(session, 'el_a', null);
        expect(session.staticDefaults.el_a).toBeUndefined();
        expect(session.startingSource.el_a).toBeUndefined();
    });

    it('treats two equal selections as the same starting value', () => {
        const session = createAutofillSession({
            initialDefaults: { el_m: ['a', 'b'] }
        });
        expect(
            isUntouchedStartingValue(session, 'el_m', { el_m: ['a', 'b'] })
        ).toBe(true);
        expect(isUntouchedStartingValue(session, 'el_m', { el_m: ['a'] })).toBe(
            false
        );
    });

    it('survive a reconcile, and are pruned with a removed element', () => {
        const spec = {
            pages: [
                { sections: [{ elements: [{ id: 'el_a', type: 'field' }] }] }
            ]
        };
        const session = createAutofillSession({
            initialDefaults: { el_a: 'x', el_gone: 'y' }
        });
        session.startingSource = { el_a: 'default', el_gone: 'link' };
        reconcileAutofillSession(session, spec);
        expect(session.staticDefaults).toEqual({ el_a: 'x' });
        expect(session.startingSource).toEqual({ el_a: 'default' });
    });

    it('a restored session keeps who placed each starting value', () => {
        expect(
            createAutofillSession({
                restoredSession: { startingSource: { el_a: 'link' } }
            }).startingSource
        ).toEqual({ el_a: 'link' });
    });

    it('clearStartingMarker removes both markers', () => {
        const session = createAutofillSession({
            initialDefaults: { el_a: 'x' }
        });
        session.startingSource.el_a = 'default';
        clearStartingMarker(session, 'el_a');
        expect(session.staticDefaults).toEqual({});
        expect(session.startingSource).toEqual({});
    });
});

describe('resolveDefault', () => {
    const one = (el) => ({ pages: [{ sections: [{ elements: [el] }] }] });

    it('a top-level null is final: the legacy config default stays buried', () => {
        const el = {
            id: 'el_a',
            defaultValue: null,
            config: { defaultValue: 'Legacy' }
        };
        expect(resolveDefault(el)).toBeUndefined();
        expect(seedStaticDefaults(one(el))).toEqual({});
    });
    it('falls back to the legacy config default only when the key is absent', () => {
        expect(resolveDefault({ config: { defaultValue: 'Legacy' } })).toBe(
            'Legacy'
        );
    });
    it('keeps false, 0 and selections; drops blanks and other objects', () => {
        expect(resolveDefault({ defaultValue: false })).toBe(false);
        expect(resolveDefault({ defaultValue: 0 })).toBe(0);
        expect(resolveDefault({ defaultValue: ['a'] })).toEqual(['a']);
        expect(resolveDefault({ defaultValue: [] })).toBeUndefined();
        expect(resolveDefault({ defaultValue: '  ' })).toBeUndefined();
        expect(
            resolveDefault({ defaultValue: { fromSource: 'Contact.Email' } })
        ).toBeUndefined();
    });
    it('{ today: true } is today in the local time zone', () => {
        const d = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        expect(resolveDefault({ defaultValue: { today: true } })).toBe(
            `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
        );
    });
});
