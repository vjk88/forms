/**
 * Answers inside text (DEFERRED 80): the Studio's side.
 *
 * The author sees and types `{First name|there}`. The form stores the
 * question's id, `{!el_x|there}`, so renaming a question renames it in every
 * text. Pure functions only; the live form uses c/finalAnswerWords.
 */
import { answerPattern, escapeHtml, readsOf } from 'c/finalAnswerWords';
import { outcomeName, outcomesOf } from 'c/finalOutcomes';

const BLOCKS = new Set(['richText', 'image', 'callout', 'divider', 'spacer']);
/** Tags that format words. Any other tag ends a line, and a placeholder. */
const INLINE =
    /^<\/?(?:a|b|code|em|font|i|s|span|strike|strong|sub|sup|u)[\s>/]/i;
const ENTITIES = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&apos;': "'",
    '&nbsp;': ' '
};
const LINE_END = '\n';

function eachElement(spec, visit) {
    for (const page of (spec && spec.pages) || []) {
        for (const section of page.sections || []) {
            for (const el of section.elements || []) {
                if (el && el.id) visit(el, section);
            }
        }
    }
}

/** A label as a placeholder can hold it: braces and the bar mean something. */
function nameFrom(label) {
    return String(label || '')
        .replace(/[{}|]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

const sameName = (name) => nameFrom(name).toLowerCase();

/**
 * The questions text can use, in form order: [{ id, name }]. Two questions
 * with one label are told apart by a number: "First name", "First name (2)".
 * Questions in repeating sections have several answers, so they aren't here.
 */
export function answerQuestions(spec) {
    const found = [];
    eachElement(spec, (el, section) => {
        if (section.repeat || BLOCKS.has(el.type)) return;
        found.push({
            id: el.id,
            label: nameFrom(el.label) || nameFrom(el.formulaName) || 'Question'
        });
    });
    const labels = new Set(found.map((q) => q.label.toLowerCase()));
    const taken = new Set();
    return found.map(({ id, label }) => {
        let name = label;
        for (let n = 2; taken.has(name.toLowerCase()); n += 1) {
            const next = `${label} (${n})`;
            // another question may really be called "First name (2)"
            if (!labels.has(next.toLowerCase())) name = next;
        }
        taken.add(name.toLowerCase());
        return { id, name };
    });
}

/** Stored text -> what the author sees. A placeholder whose question is gone
 *  stays as stored, so it can be seen and removed. */
export function toDisplay(stored, questions, { rich = false } = {}) {
    if (typeof stored !== 'string' || !stored.includes('{!')) {
        return stored;
    }
    const names = new Map((questions || []).map((q) => [q.id, q.name]));
    const swap = (text) =>
        text.replace(answerPattern(), (whole, id, backup) => {
            const name = names.get(id);
            if (!name) return whole;
            const bar = backup === undefined ? '' : `|${backup}`;
            return `{${rich ? escapeHtml(name) : name}${bar}}`;
        });
    if (!rich) return swap(stored);
    return stored
        .split(/(<[^>]*>)/)
        .map((part) => (part.startsWith('<') ? part : swap(part)))
        .join('');
}

/** `First name|there` -> `{!el_x|there}`, or null when it names no question. */
function tokenFor(inner, ids, encode) {
    const bar = inner.indexOf('|');
    const id = ids.get(sameName(bar < 0 ? inner : inner.slice(0, bar)));
    if (!id) return null;
    return bar < 0 ? `{!${id}}` : `{!${id}|${encode(inner.slice(bar + 1))}}`;
}

/**
 * What the author sees -> stored text. Names match ignoring upper and lower
 * case. Braces around anything that isn't a question stay as written.
 *
 * In rich text the author may have formatted part of a placeholder, which puts
 * tags inside it (`{First <strong>name</strong>}`). The words are read across
 * those tags, and the placeholder takes the look of the name's first letter.
 */
export function toStored(shown, questions, { rich = false } = {}) {
    if (typeof shown !== 'string' || !shown.includes('{')) {
        return shown;
    }
    const ids = new Map((questions || []).map((q) => [sameName(q.name), q.id]));
    if (!rich) {
        return shown.replace(
            /\{([^{}\n]+)\}/g,
            (whole, inner) => tokenFor(inner, ids, (words) => words) || whole
        );
    }
    // Every character of the text, beside the HTML that wrote it. A tag that
    // formats words has no character; any other tag ends the line.
    const pieces = [];
    for (const part of shown.split(/(<[^>]*>)/)) {
        if (part.startsWith('<')) {
            pieces.push({ html: part, ch: INLINE.test(part) ? '' : LINE_END });
        } else {
            for (const html of part.match(/&#?[a-z0-9]+;|[\s\S]/gi) || []) {
                pieces.push({
                    html,
                    ch:
                        html.length > 1
                            ? ENTITIES[html] || '?'
                            : html.replace(LINE_END, ' ')
                });
            }
        }
    }
    const written = pieces.filter((p) => p.ch);
    const text = written.map((p) => p.ch).join('');
    for (const match of text.matchAll(/\{([^{}\n]+)\}/g)) {
        const token = tokenFor(match[1], ids, escapeHtml);
        if (token) {
            const first = match.index + 1 + match[1].search(/\S/);
            for (let i = 0; i < match[0].length; i += 1) {
                written[match.index + i].html = '';
            }
            written[first].html = token;
        }
    }
    return pieces.map((p) => p.html).join('');
}

/** Every text that can show answers: [{ name, text }], the name as it reads
 *  inside a sentence. */
function answerTexts(spec) {
    const out = [];
    eachElement(spec, (el) => {
        if (el.type === 'richText' || el.type === 'callout') {
            out.push({
                name: `“${
                    el.label ||
                    (el.type === 'callout' ? 'Callout' : 'Display text')
                }”`,
                text: el.config && el.config.html
            });
        }
    });
    const completion =
        (spec && spec.settings && spec.settings.completion) || {};
    const ending = (setup, of) => {
        // Toast & go keeps these texts but shows neither
        if (setup.mode === 'toast') return;
        out.push(
            { name: `the thank-you title${of}`, text: setup.title },
            { name: `the thank-you message${of}`, text: setup.message }
        );
    };
    ending(completion, '');
    outcomesOf(completion).forEach((outcome, i) =>
        ending(outcome, ` of the outcome “${outcomeName(outcome, i)}”`)
    );
    return out;
}

/** Names of the texts that use the answer to any of these questions. */
export function textsReading(spec, ids) {
    const wanted = new Set(ids);
    return answerTexts(spec)
        .filter(({ text }) => readsOf(text).some((id) => wanted.has(id)))
        .map(({ name }) => name);
}
