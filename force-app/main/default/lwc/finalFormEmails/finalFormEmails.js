import { LightningElement, api } from 'lwc';

const NO_QUESTION =
    'Only signed-in people can request a copy. Add an email question outside a repeating section to offer copies to guests.';
const CHOOSE_QUESTION =
    'Choose an email question. Until then only signed-in people can request a copy.';

/** True when a visibility rule can hide this page, section or question. */
function hasRule(node) {
    return Boolean(node?.visibility?.rules?.length);
}

/** Email questions outside repeating sections, in form order. The same list
 *  Apex uses (FinalEmailService.emailQuestions). */
export function emailQuestions(spec) {
    const out = [];
    (spec?.pages || []).forEach((page) =>
        (page?.sections || []).forEach((section) => {
            if (!section || section.repeat) return;
            (section.elements || []).forEach((el) => {
                if (
                    el?.type === 'field' &&
                    String(el.config?.inputType || '').toLowerCase() === 'email'
                ) {
                    out.push({
                        value: el.id,
                        label: el.label || 'Untitled question',
                        canHide:
                            hasRule(page) || hasRule(section) || hasRule(el)
                    });
                }
            });
        })
    );
    return out;
}

/** "Off", "Team", "Copies" or "Team and copies", for the settings menu. */
export function emailsStatus(spec) {
    const emails = spec?.settings?.emails;
    const team = Boolean(emails?.team?.length);
    const copy = emails?.copy?.enabled === true;
    if (team && copy) return 'Team and copies';
    if (team) return 'Team';
    return copy ? 'Copies' : 'Off';
}

/**
 * finalFormEmails: Form settings › Emails (IMPL_PLAN_FORM_EMAILS). Reads the
 * draft spec, emits `settingschange` { emails } with the whole block.
 */
export default class FinalFormEmails extends LightningElement {
    @api spec;

    destinationOptions = [
        {
            value: 'answer',
            label: 'The email they typed. If they left it blank, their Salesforce email'
        },
        {
            value: 'salesforce',
            label: 'Their Salesforce email. If we don’t have one, the email they typed'
        }
    ];

    get emails() {
        return this.spec?.settings?.emails || {};
    }

    get copy() {
        return this.emails.copy || {};
    }

    get team() {
        return this.emails.team || [];
    }

    get copyOn() {
        return this.copy.enabled === true;
    }

    get questions() {
        return emailQuestions(this.spec);
    }

    get chosen() {
        return this.questions.find((q) => q.value === this.copy.elementId);
    }

    get hasQuestions() {
        return this.questions.length > 0;
    }

    get elementId() {
        return this.chosen ? this.copy.elementId : null;
    }

    get destination() {
        return this.copy.destination === 'salesforce' ? 'salesforce' : 'answer';
    }

    get useDefault() {
        return this.copy.useDefault !== false;
    }

    get useDefaultHelp() {
        return this.useDefault
            ? ''
            : 'We won’t send anything. Your own Flow on Form Recipient sends the copy.';
    }

    /** What to know, said here and again when publishing. */
    get notes() {
        const out = [];
        if (!this.copyOn) return out;
        if (!this.hasQuestions) {
            out.push(NO_QUESTION);
        } else if (!this.chosen) {
            out.push(CHOOSE_QUESTION);
        } else if (this.chosen.canHide) {
            out.push(
                `A rule can hide “${this.chosen.label}”. Guests can ask for a copy only when they see and answer it.`
            );
        }
        if (this.destination === 'salesforce') {
            out.push(
                'The copy can go to a different address than the one someone typed. Guests get it at the email on their personal Contact link, or at the one they typed if they have no link.'
            );
        }
        if (
            (this.spec?.mapping?.actions || []).some(
                (a) => a?.object === 'Contact'
            )
        ) {
            out.push(
                'We match the respondent when they submit. A Contact found or created later by mapping won’t change the match or get another copy.'
            );
        }
        return out.map((text) => ({ key: text, text }));
    }

    handleTeam(event) {
        this._emit({ ...this.emails, team: event.detail.userIds });
    }

    handleCopyToggle(event) {
        const enabled = event.target.checked;
        const next = {
            destination: 'answer',
            useDefault: true,
            ...this.copy,
            enabled
        };
        // The only email question is the obvious one, the first time. A saved
        // choice is never swapped for another.
        if (enabled && !next.elementId && this.questions.length === 1) {
            next.elementId = this.questions[0].value;
        }
        this._emit({ ...this.emails, copy: next });
    }

    handleQuestion(event) {
        this._copy({ elementId: event.detail.value });
    }

    handleDestination(event) {
        this._copy({ destination: event.detail.value });
    }

    handleUseDefault(event) {
        this._copy({ useDefault: event.target.checked });
    }

    _copy(change) {
        this._emit({ ...this.emails, copy: { ...this.copy, ...change } });
    }

    _emit(emails) {
        this.dispatchEvent(
            new CustomEvent('settingschange', { detail: { emails } })
        );
    }
}
