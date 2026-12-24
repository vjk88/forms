import { conditionResult, validateCustomLogic } from 'c/finalExpressionEngine';

/**
 * After-submit outcomes (DEFERRED 79): which thank-you or redirect a
 * respondent gets, chosen by their answers.
 *
 * `settings.completion` stays the setup everyone gets. Its `outcomes` list
 * holds the exceptions: each is the same kind of setup (mode, message,
 * redirect…) plus an id, the author's own `name`, and `when` — conditions in
 * the shape every other rule uses. Checked top to bottom; the first match
 * wins; none matching means `settings.completion` itself.
 *
 * Pure module. The conditions run through c/finalExpressionEngine; there is
 * no second evaluator. The server's twin of `outcomeProblem` is
 * FinalOutcomes.problems, which Publish enforces.
 */

/** The preview's name for the setup used when nothing matches. */
export const EVERYONE_ELSE = 'else';

/** A full http(s) address, or a path on the page's own site. "example.com"
 *  on its own is neither: a browser would look for it on this site. */
const WEB_ADDRESS = /^(https?:\/\/[^\s/?#]+([/?#].*)?|\/(?!\/).*)$/is;

export function outcomesOf(completion) {
    const list = completion && completion.outcomes;
    return Array.isArray(list) ? list.filter((o) => o && o.id) : [];
}

export function rulesOf(outcome) {
    const rules = outcome && outcome.when && outcome.when.rules;
    return Array.isArray(rules) ? rules : [];
}

/** "Unhappy", or "Outcome 2" while the author hasn't named it. */
export function outcomeName(outcome, index) {
    const name = String((outcome && outcome.name) || '').trim();
    return name || `Outcome ${index + 1}`;
}

/**
 * A usable web address as an absolute URL, or null. Only http and https, so a
 * `javascript:` address can never run; a path is taken from this page.
 */
export function webAddress(url) {
    if (typeof url !== 'string' || !url.trim()) {
        return null;
    }
    try {
        const target = new URL(url.trim(), window.location.href);
        return ['http:', 'https:'].includes(target.protocol)
            ? target.href
            : null;
    } catch {
        return null;
    }
}

/** Sends people to a web address by itself, no button pressed. */
function redirects(s) {
    return (
        (s.mode === 'toast' || s.autoRedirect === true) &&
        s.redirectTo === 'url'
    );
}

/** That web address as the author typed it, or '' when there is none. */
export function redirectAddress(setup) {
    const s = setup || {};
    return redirects(s) ? String(s.redirectUrl || '').trim() : '';
}

/**
 * The outcome these answers get, or null for everyone else's setup.
 *
 * `ctx` is the viewer's rule context, so a question a rule hides reads as
 * unanswered, the same as what is saved. An outcome with no conditions, or
 * one that reads a question the form no longer has, never matches: "does not
 * equal" on a removed question would otherwise be true for everybody.
 */
export function pickOutcome(completion, ctx) {
    return (
        outcomesOf(completion).find((outcome) => {
            const rules = rulesOf(outcome);
            return (
                rules.length > 0 &&
                rules.every((r) => ctx.getType(r.source) !== undefined) &&
                conditionResult(outcome.when, ctx) === true
            );
        }) || null
    );
}

/** Conditions are typed straight into the form (no Apply), so one can be
 *  saved half done: no question yet, or nothing to compare it with. */
function unfinished(rule) {
    return (
        !rule.source ||
        !rule.operator ||
        (!['isBlank', 'isNotBlank'].includes(rule.operator) &&
            String(rule.value ?? '').trim() === '')
    );
}

/**
 * What stops an outcome from working, in the author's words, or ''.
 * `offered` is a Set of the question ids a condition may read.
 */
export function outcomeProblem(outcome, offered) {
    const rules = rulesOf(outcome);
    if (!rules.length) {
        return 'Add a condition, or this outcome is never used.';
    }
    const open = rules.findIndex(unfinished);
    if (open >= 0) {
        return rules.length === 1
            ? 'Finish the condition.'
            : `Finish condition ${open + 1}, or remove it.`;
    }
    if (
        outcome.when.logic === 'custom' &&
        validateCustomLogic(outcome.when.customLogic, rules.length)
    ) {
        return 'Finish the custom logic.';
    }
    if (rules.some((r) => !offered.has(r.source))) {
        return 'A condition reads a question that was removed or is in a repeating section. Edit the conditions.';
    }
    const o = outcome;
    if (redirects(o) && !WEB_ADDRESS.test(String(o.redirectUrl || '').trim())) {
        return 'Enter the web address to redirect to, starting with https://.';
    }
    if (
        o.mode !== 'toast' &&
        o.actionButton !== false &&
        o.buttonGoesTo === 'url' &&
        !WEB_ADDRESS.test(String(o.buttonUrl || '').trim())
    ) {
        return 'Enter the web address the button opens, starting with https://.';
    }
    return '';
}

/** The names of the outcomes whose conditions read any of these questions. */
export function outcomesReading(completion, ids) {
    const removed = new Set(ids);
    return outcomesOf(completion)
        .map((outcome, i) => ({ outcome, name: outcomeName(outcome, i) }))
        .filter(({ outcome }) =>
            rulesOf(outcome).some((r) => removed.has(r.source))
        )
        .map(({ name }) => name);
}
