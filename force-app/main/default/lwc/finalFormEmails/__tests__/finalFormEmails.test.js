import { createElement } from 'lwc';
import FinalFormEmails, { emailsStatus } from 'c/finalFormEmails';

const email = (id, extra = {}) => ({
    id,
    type: 'field',
    label: id,
    config: { inputType: 'email' },
    ...extra
});
const specWith = (elements, emails, section = {}) => ({
    settings: { emails },
    pages: [{ id: 'p', sections: [{ id: 's', elements, ...section }] }]
});

function make(spec) {
    const el = createElement('c-final-form-emails', { is: FinalFormEmails });
    el.spec = spec;
    document.body.appendChild(el);
    const heard = jest.fn();
    el.addEventListener('settingschange', heard);
    const q = (id) => el.shadowRoot.querySelector(`[data-id="${id}"]`);
    const notes = () =>
        [...el.shadowRoot.querySelectorAll('.fe-note')].map(
            (n) => n.textContent
        );
    const turnOn = () => {
        q('copy').checked = true;
        q('copy').dispatchEvent(new CustomEvent('change'));
        return heard.mock.calls[0][0].detail.emails.copy;
    };
    return { el, heard, q, notes, turnOn };
}

afterEach(() => {
    document.body.replaceChildren();
});

it('picks the only email question when copies are first turned on', () => {
    expect(make(specWith([email('a')])).turnOn()).toEqual({
        enabled: true,
        elementId: 'a',
        destination: 'answer',
        useDefault: true
    });
});

it('asks when there are several, and never swaps a saved choice', () => {
    expect(
        make(specWith([email('a'), email('b')])).turnOn().elementId
    ).toBeUndefined();
    expect(
        make(
            specWith([email('a')], { copy: { enabled: false, elementId: 'x' } })
        ).turnOn().elementId
    ).toBe('x');
});

it('says who can’t ask for a copy', () => {
    const on = (extra) => ({ copy: { enabled: true, ...extra } });
    expect(make(specWith([], on())).notes()[0]).toContain(
        'Add an email question'
    );
    expect(
        make(specWith([email('a')], on(), { repeat: {} })).notes()[0]
    ).toContain('Add an email question');
    expect(
        make(specWith([email('a')], on({ elementId: 'gone' }))).notes()[0]
    ).toContain('Choose an email question');
    const hidden = email('a', { visibility: { rules: [{}] } });
    expect(
        make(
            specWith(
                [hidden],
                on({ elementId: 'a', destination: 'salesforce' })
            )
        ).notes()
    ).toHaveLength(2);
    expect(
        make(specWith([email('a')], on({ elementId: 'a' }))).notes()
    ).toEqual([]);
});

it('keeps the rest of the settings when the team changes', () => {
    const copy = { enabled: true, elementId: 'a' };
    const { el, heard } = make(specWith([email('a')], { copy }));
    el.shadowRoot
        .querySelector('c-final-user-picker')
        .dispatchEvent(
            new CustomEvent('userschange', { detail: { userIds: ['u'] } })
        );
    expect(heard.mock.calls[0][0].detail).toEqual({
        emails: { team: ['u'], copy }
    });
});

it('sums up the setting for the menu', () => {
    const s = (emails) => emailsStatus({ settings: { emails } });
    expect(emailsStatus(null)).toBe('Off');
    expect(s({ team: ['u'] })).toBe('Team');
    expect(s({ team: [], copy: { enabled: true } })).toBe('Copies');
    expect(s({ team: ['u'], copy: { enabled: true } })).toBe('Team and copies');
});
