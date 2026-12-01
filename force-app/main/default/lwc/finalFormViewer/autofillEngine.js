/**
 * autofillEngine.js — Pure Autofill state machine and patch calculator.
 *
 * Owned by finalFormViewer (IMPL_PLAN_AUTOFILL_RULES §6).
 * Contains ZERO Salesforce SOQL/Apex imports, DOM manipulation, or UI logic.
 * Computes deterministic answer patches given session state, user edits,
 * and asynchronous source query results.
 */

export const POLICY_PRESERVE_EDITS = 'preserveEdits';
export const POLICY_ALWAYS_REPLACE = 'alwaysReplace';

import {
    DOES_NOT_FIT,
    extractDestinations,
    fitValue
} from 'c/finalAutofillFit';

// The fitting rules live in c/finalAutofillFit, shared with the Studio's
// rule dialog; re-exported here for the engine's own callers.
export { DOES_NOT_FIT, extractDestinations, fitValue };

/**
 * Computes a stable fingerprint string for an array of rules to detect
 * spec/rule changes that must invalidate pending requests.
 */
export function computeRulesFingerprint(rules = []) {
    const normalized = (rules || [])
        .filter((r) => r && r.enabled)
        .map((r) => ({
            id: r.id,
            enabled: Boolean(r.enabled),
            policy: r.policy || POLICY_PRESERVE_EDITS,
            source: r.source || {},
            mappings: (r.mappings || []).map((m) => ({
                from: m.from,
                to: m.to,
                guestAllowed: Boolean(m.guestAllowed)
            }))
        }))
        .sort((a, b) => (a.id > b.id ? 1 : -1));
    return JSON.stringify(normalized);
}

/**
 * Extracts valid enabled autofill rules from the spec's settings.prefill.autofillRules.
 */
export function extractAutofillRules(spec) {
    if (!spec) {
        return [];
    }
    const rules = spec.settings?.prefill?.autofillRules;
    if (Array.isArray(rules)) {
        return rules.filter((r) => r && r.enabled);
    }
    if (Array.isArray(spec.runtime?.autofill)) {
        return spec.runtime.autofill.map((r) => ({
            id: r.ruleId,
            enabled: true,
            policy: r.policy,
            source: { type: r.sourceType },
            mappings: (r.destinationElementIds || []).map((to) => ({ to }))
        }));
    }
    return [];
}

/**
 * Creates a fresh autofill runtime session.
 */
export function createAutofillSession({
    sessionId = `session_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    specVersionId = null,
    rules = [],
    restoredSession = null,
    initialDefaults = {},
    destinations = {}
} = {}) {
    const enabledRules = (rules || []).filter((r) => r && r.enabled);
    const fingerprint = computeRulesFingerprint(enabledRules);

    const session = {
        sessionId,
        specVersionId,
        rulesFingerprint: fingerprint,
        rules: enabledRules,
        // destinations[elementId] = { answerType, options } — for fitValue
        destinations: destinations || {},
        // editRevision[elementId] tracks every manual edit
        editRevision: { ...(restoredSession?.editRevision || {}) },
        // touched[elementId] is true if respondent manually interacted with the input
        touched: { ...(restoredSession?.touched || {}) },
        // owner[elementId] = { ruleId, sourceKey, lastAppliedValue }
        owner: { ...(restoredSession?.owner || {}) },
        // requests[ruleId] = { generation, sourceKey, startedRevisions, status }
        requests: {},
        // staticDefaults[elementId] = the STARTING value placed when the form
        // opened (an author default or a link value) that nobody has replaced
        // since. Cleared when Autofill takes the answer, a record supplies
        // it, or the person edits it (DEFERRED 56).
        staticDefaults: {
            ...(initialDefaults || restoredSession?.staticDefaults || {})
        },
        // startingSource[elementId] = 'default' | 'link': who placed it
        startingSource: { ...(restoredSession?.startingSource || {}) }
    };

    return session;
}

/** True for an answer nothing has filled yet. `false` and `0` are answers. */
export function isEmptyAnswer(v) {
    return (
        v === undefined ||
        v === null ||
        v === '' ||
        (Array.isArray(v) && v.length === 0)
    );
}

/** Answer equality that treats two equal selections as the same answer. */
export function sameAnswer(a, b) {
    if (Array.isArray(a) && Array.isArray(b)) {
        return a.length === b.length && a.every((v, i) => v === b[i]);
    }
    return a === b;
}

/**
 * The answer is still the starting value placed when the form opened (an
 * author default or a link value): nobody has edited it, no Autofill rule
 * owns it, and it still holds that exact value. Autofill may replace it
 * under either policy (rule 8: Autofill beats a default).
 */
export function isUntouchedStartingValue(session, elementId, currentAnswers) {
    if (
        !session ||
        !Object.prototype.hasOwnProperty.call(
            session.staticDefaults || {},
            elementId
        )
    ) {
        return false;
    }
    if (session.touched?.[elementId] || session.owner?.[elementId]) {
        return false;
    }
    return sameAnswer(
        (currentAnswers || {})[elementId],
        session.staticDefaults[elementId]
    );
}

/** Forgets that an answer was a starting value (it was replaced). */
export function clearStartingMarker(session, elementId) {
    if (!session) {
        return;
    }
    if (session.staticDefaults) delete session.staticDefaults[elementId];
    if (session.startingSource) delete session.startingSource[elementId];
}

/** Today in the viewer's own time zone, as 'YYYY-MM-DD'. */
function localToday() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * An element's authored default, resolved, or undefined when it has none.
 * A top-level `defaultValue` key is final even when it is null (a cleared
 * default must never revive the legacy `config.defaultValue`). `{ today:
 * true }` becomes today's local date; any other object (the legacy
 * `{ fromSource }` shape) is not a value and is ignored.
 */
export function resolveDefault(el) {
    if (!el) {
        return undefined;
    }
    const def = Object.prototype.hasOwnProperty.call(el, 'defaultValue')
        ? el.defaultValue
        : el.config?.defaultValue;
    if (def === undefined || def === null) {
        return undefined;
    }
    if (Array.isArray(def)) {
        return def.length ? [...def] : undefined;
    }
    if (typeof def === 'object') {
        return def.today === true ? localToday() : undefined;
    }
    if (typeof def === 'string' && def.trim() === '') {
        return undefined;
    }
    return def;
}

/**
 * Seeds static default values from the spec for elements that don't have answers yet.
 * Differentiates between explicit defaults (including 0, false, and non-empty strings)
 * and unconfigured/absent values.
 */
export function seedStaticDefaults(spec, currentAnswers = {}) {
    const defaults = {};
    if (!spec || !Array.isArray(spec.pages)) {
        return defaults;
    }

    for (const page of spec.pages) {
        for (const sec of page.sections || []) {
            if (sec.repeat) {
                continue;
            }
            for (const el of sec.elements || []) {
                if (!el || !el.id) {
                    continue;
                }
                const hasExisting =
                    Object.prototype.hasOwnProperty.call(
                        currentAnswers,
                        el.id
                    ) && currentAnswers[el.id] !== undefined;
                if (!hasExisting) {
                    // Explicit false, zero, a non-empty string or a selection
                    // is an authored default (resolveDefault).
                    const def = resolveDefault(el);
                    if (def !== undefined) {
                        defaults[el.id] = def;
                    }
                }
            }
        }
    }
    return defaults;
}

/**
 * Called when respondent manually changes or clears an element answer.
 * Increments the element's edit revision, marks it touched, and strips any rule ownership.
 */
export function onManualEdit(session, elementId) {
    if (!session || !elementId) {
        return;
    }
    session.editRevision[elementId] =
        (session.editRevision[elementId] || 0) + 1;
    session.touched[elementId] = true;
    delete session.owner[elementId];
    // an edited (or cleared) answer is the person's, never a starting value
    clearStartingMarker(session, elementId);
}

/**
 * Called when a source record changes (e.g. user selects a new lookup record,
 * clears a lookup, or a new token is resolved).
 *
 * Invalidates previous generation for the rule, clears untouched values owned
 * by the previous source for this rule, and records the new request identity.
 */
export function onSourceChanged(session, ruleId, sourceKey, options = {}) {
    // `opening`: this request was started by a record page OPENING (record
    // hydration, the signed-in person, a personal link), not by the person.
    // Its result may only fill empty answers or untouched starting values,
    // under either policy (rule 9: the stored record wins on open).
    const opening = Boolean(options && options.opening);
    if (!session || !ruleId) {
        return { clearedPatch: {}, requestIdentity: null };
    }

    const rule = session.rules.find((r) => r.id === ruleId);
    if (!rule) {
        return { clearedPatch: {}, requestIdentity: null };
    }

    const prevReq = session.requests[ruleId];
    const newGeneration = (prevReq?.generation || 0) + 1;

    // Clear untouched values owned by this rule only if sourceKey changed or cleared
    const clearedPatch = {};
    const isSourceChange = !prevReq || prevReq.sourceKey !== sourceKey;
    if (isSourceChange) {
        for (const mapping of rule.mappings || []) {
            const destId = mapping.to;
            if (!destId) {
                continue;
            }
            const currentOwner = session.owner[destId];
            // R13 — clear only what this rule still owns AND the respondent has
            // not edited SINCE that value was applied. A manual edit strips
            // ownership outright (onManualEdit), so an owner surviving here with
            // an unchanged revision means the value is genuinely Autofill's.
            // The old `!session.touched[destId]` test used a permanent flag, so
            // an alwaysReplace value written over an earlier edit was stranded.
            const editedSinceApplied =
                (session.editRevision[destId] || 0) !==
                (currentOwner?.appliedAtRevision || 0);
            if (
                currentOwner &&
                currentOwner.ruleId === ruleId &&
                !editedSinceApplied
            ) {
                clearedPatch[destId] = null;
                delete session.owner[destId];
            }
        }
    }

    // If sourceKey is empty/null, the source was cleared; do not start a new fetch
    if (!sourceKey) {
        session.requests[ruleId] = {
            generation: newGeneration,
            sourceKey: null,
            startedRevisions: {},
            status: 'cleared'
        };
        return {
            clearedPatch,
            requestIdentity: null
        };
    }

    // Snapshot destination revisions at the moment request starts
    const startedRevisions = {};
    for (const mapping of rule.mappings || []) {
        const destId = mapping.to;
        if (destId) {
            startedRevisions[destId] = session.editRevision[destId] || 0;
        }
    }

    session.requests[ruleId] = {
        generation: newGeneration,
        sourceKey,
        startedRevisions,
        status: 'pending',
        opening
    };

    const requestIdentity = {
        sessionId: session.sessionId,
        specVersionId: session.specVersionId,
        rulesFingerprint: session.rulesFingerprint,
        ruleId,
        generation: newGeneration,
        sourceKey
    };

    return {
        clearedPatch,
        requestIdentity
    };
}

/**
 * Validates whether an incoming asynchronous result matches the active request identity.
 */
export function isRequestCurrent(session, identity) {
    if (!session || !identity) {
        return false;
    }
    if (session.sessionId !== identity.sessionId) {
        return false;
    }
    if (session.specVersionId !== identity.specVersionId) {
        return false;
    }
    if (session.rulesFingerprint !== identity.rulesFingerprint) {
        return false;
    }
    const currentReq = session.requests[identity.ruleId];
    if (!currentReq) {
        return false;
    }
    if (currentReq.generation !== identity.generation) {
        return false;
    }
    if (currentReq.sourceKey !== identity.sourceKey) {
        return false;
    }
    if (currentReq.status !== 'pending') {
        return false;
    }
    return true;
}

/**
 * Computes an answer patch from a successful source record read.
 *
 * @param {Object} session - Runtime autofill session
 * @param {Object} identity - Request identity passed with the fetch
 * @param {Object} fieldValues - Map of field API name -> value (omitted fields are absent)
 * @param {Object} currentAnswers - Current form answers keyed by elementId
 * @returns {Object} { applied: boolean, patch: Object, newOwners: Object, reason: string }
 *
 * A fifth argument (the old `isInitialLinkLoad`) is ignored: starting values
 * no longer outrank a personal link (DEFERRED 56, rule 8). Whether a result
 * came from a record page opening is read from the request (`opening`).
 */
export function onResult(
    session,
    identity,
    fieldValues = {},
    currentAnswers = {}
) {
    if (!isRequestCurrent(session, identity)) {
        return {
            applied: false,
            patch: {},
            newOwners: {},
            reason: 'stale_or_invalid_request'
        };
    }

    const rule = session.rules.find((r) => r.id === identity.ruleId);
    if (!rule) {
        return {
            applied: false,
            patch: {},
            newOwners: {},
            reason: 'rule_not_found'
        };
    }

    const req = session.requests[identity.ruleId];
    const opening = Boolean(req && req.opening);
    const patch = {};
    const newOwners = {};
    const policy = rule.policy || POLICY_PRESERVE_EDITS;

    for (const mapping of rule.mappings || []) {
        const destId = mapping.to;
        if (!destId) {
            continue;
        }
        const sourceField = mapping.from || destId;

        // Rule: Field omitted because unreadable -> do not apply it, do not clear
        if (!Object.prototype.hasOwnProperty.call(fieldValues, sourceField)) {
            continue;
        }

        const fitted = fitValue(
            fieldValues[sourceField],
            session.destinations?.[destId]
        );
        let rawValue = fitted;

        // Check if respondent edited the destination AFTER this request started
        const currentRev = session.editRevision[destId] || 0;
        const startedRev = req.startedRevisions[destId] || 0;
        if (currentRev > startedRev) {
            // Edited while request was in-flight -> MUST preserve respondent edit under both policies
            continue;
        }

        // Rule 8 (DEFERRED 56): Autofill beats a starting value. The old
        // "static defaults win initial link Autofill" skip is gone; an
        // untouched default or link value is replaceable under both policies.
        const startingUntouched = isUntouchedStartingValue(
            session,
            destId,
            currentAnswers
        );

        // Rule 9: a result started by a record page OPENING fills only an
        // empty answer or an untouched starting value — never a stored
        // value, whatever the rule's policy.
        if (
            opening &&
            !isEmptyAnswer(currentAnswers[destId]) &&
            !startingUntouched
        ) {
            continue;
        }

        const currentOwner = session.owner[destId];
        const hasAnswer =
            Object.prototype.hasOwnProperty.call(currentAnswers, destId) &&
            currentAnswers[destId] !== undefined &&
            currentAnswers[destId] !== null;

        // A value its question can't take is never forced in, and never
        // wipes what someone typed: it only clears an answer THIS rule put
        // there and nobody has touched since (IMPL_PLAN_F2_AUTOFILL 6.7).
        if (fitted === DOES_NOT_FIT) {
            const ownUntouched =
                currentOwner?.ruleId === rule.id &&
                (session.editRevision[destId] || 0) ===
                    (currentOwner.appliedAtRevision || 0);
            if (ownUntouched) {
                patch[destId] = null;
                delete session.owner[destId];
            }
            continue;
        }

        // Destination decision based on policy
        if (policy === POLICY_PRESERVE_EDITS) {
            // If already touched/edited by respondent earlier -> preserve it
            if (session.touched[destId]) {
                continue;
            }
            // An answer this rule didn't put there is preserved — unless it
            // is still the untouched starting value (rule 8).
            // (An empty string or empty selection is not an answer to keep.)
            if (
                !isEmptyAnswer(currentAnswers[destId]) &&
                (!currentOwner || currentOwner.ruleId !== rule.id) &&
                !startingUntouched
            ) {
                continue;
            }
        }

        // If field value is null -> clear untouched owned value. A starting
        // value is never cleared by an empty source field: there is nothing
        // to fill it with, so it stays.
        if (rawValue === null) {
            if (startingUntouched) {
                continue;
            }
            if (currentOwner?.ruleId === rule.id || hasAnswer) {
                patch[destId] = null;
            }
            delete session.owner[destId];
        } else {
            // Apply mapped value; ownership passes to the rule, so the answer
            // is no longer a starting value (a late link plan must keep it).
            clearStartingMarker(session, destId);
            patch[destId] = rawValue;
            newOwners[destId] = {
                ruleId: rule.id,
                sourceKey: identity.sourceKey,
                lastAppliedValue: rawValue,
                // R13 — stamp the edit revision AT THE MOMENT we take ownership.
                // `touched` is a permanent historical flag, so using it to decide
                // clearing meant an alwaysReplace value applied over an earlier
                // manual edit could never be cleared again. Comparing revisions
                // asks the question that actually matters: has the respondent
                // edited this since Autofill last owned it?
                appliedAtRevision: session.editRevision[destId] || 0
            };
            session.owner[destId] = newOwners[destId];
        }
    }

    req.status = 'complete';

    return {
        applied: true,
        patch,
        newOwners,
        reason: 'applied'
    };
}

/**
 * Marks a pending request as timed out or failed.
 */
export function onRequestFailure(session, identity, reason = 'failed') {
    if (!isRequestCurrent(session, identity)) {
        return false;
    }
    const req = session.requests[identity.ruleId];
    if (req) {
        req.status = reason;
        return true;
    }
    return false;
}

/**
 * Prunes session state across builder edits while preserving valid answers and ownership.
 */
export function reconcileAutofillSession(session, nextSpec) {
    if (!session || !nextSpec) {
        return session;
    }
    const nextRules = extractAutofillRules(nextSpec);
    const nextFingerprint = computeRulesFingerprint(nextRules);
    const prevFingerprint = session.rulesFingerprint;

    session.rules = nextRules;
    session.rulesFingerprint = nextFingerprint;
    session.destinations = extractDestinations(nextSpec);

    // R10 — cancel bookkeeping for requests the edit just invalidated.
    // isRequestCurrent already REJECTS their late results, because the
    // fingerprint moved, so no wrong value can land. What lingered was the
    // request entry itself: it stayed `pending` forever, and the viewer keeps a
    // live timeout plus a disabled "Finishing Autofill…" Submit per pending
    // request. The fingerprint is whole-session, so any rule edit invalidates
    // every in-flight request — cancelling them all here matches the rule
    // isRequestCurrent already enforces.
    const nextRuleIds = new Set(nextRules.map((r) => r.id));
    const cancelledRuleIds = [];
    for (const ruleId of Object.keys(session.requests || {})) {
        const req = session.requests[ruleId];
        const survives =
            nextRuleIds.has(ruleId) && prevFingerprint === nextFingerprint;
        if (req && req.status === 'pending' && !survives) {
            req.status = 'cancelled';
            cancelledRuleIds.push(ruleId);
        }
        if (!nextRuleIds.has(ruleId)) {
            // Rule removed or disabled: drop its bookkeeping entirely (§9).
            delete session.requests[ruleId];
            for (const elId of Object.keys(session.owner)) {
                if (session.owner[elId]?.ruleId === ruleId) {
                    delete session.owner[elId];
                }
            }
        }
    }
    // Runtime-only hint so the viewer can drop timers/among its own pending
    // list. Never persisted into the spec or preview design JSON.
    session.lastCancelledRuleIds = cancelledRuleIds;

    // Collect valid element IDs in the new spec
    const validElementIds = new Set();
    for (const page of nextSpec.pages || []) {
        for (const sec of page.sections || []) {
            for (const el of sec.elements || []) {
                if (el && el.id) {
                    validElementIds.add(el.id);
                }
            }
        }
    }

    // Prune removed elements from ownership and revisions
    for (const elId of Object.keys(session.owner)) {
        if (!validElementIds.has(elId)) {
            delete session.owner[elId];
            delete session.editRevision[elId];
            delete session.touched[elId];
        }
    }
    // ...and from the starting-value markers, which otherwise survive a
    // same-session reapply unchanged (DEFERRED 56, §5.4)
    for (const elId of Object.keys(session.staticDefaults || {})) {
        if (!validElementIds.has(elId)) {
            clearStartingMarker(session, elId);
        }
    }

    return session;
}
