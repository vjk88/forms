import { createElement } from 'lwc';
import FinalStudioSettingsPanel from 'c/finalStudioSettingsPanel';

const flush = () => Promise.resolve();

const mount = (props = {}) => {
    const element = createElement('c-final-studio-settings-panel', {
        is: FinalStudioSettingsPanel
    });
    Object.assign(element, props);
    document.body.appendChild(element);
    return element;
};

const inputByLabel = (element, label) =>
    [...element.shadowRoot.querySelectorAll('lightning-input')].find(
        (input) => input.label === label
    );

afterEach(() => {
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
});

describe('readable link settings', () => {
    function edit(name, everPublished = false) {
        const panel = mount({
            section: 'access',
            linkName: 'old-name',
            linkPrefix: 'https://example.com/forms/',
            everPublished
        });
        const save = jest.fn();
        panel.addEventListener('linknamesave', save);
        const field = inputByLabel(panel, 'Link name');
        field.value = name;
        field.dispatchEvent(new CustomEvent('change'));
        return { panel, save, field, root: panel.shadowRoot };
    }

    it('validates as the author types and refuses invalid input on blur', async () => {
        const { root, field, save } = edit('bad--link');
        await flush();
        expect(root.querySelector('[role="alert"]').textContent).toContain(
            'lowercase'
        );
        field.dispatchEvent(new CustomEvent('blur'));
        expect(save).not.toHaveBeenCalled();
    });

    it('asks before changing an ever-published link and lets the author cancel', async () => {
        const { root, field, save } = edit('another', true);
        field.dispatchEvent(new CustomEvent('blur'));
        await flush();
        expect(
            root.querySelector('[role="alertdialog"]').textContent
        ).toContain('old-name');
        root.querySelector('.sp-link-cancel').click();
        await flush();
        expect(field.value).toBe('old-name');
        expect(save).not.toHaveBeenCalled();
    });

    it('submits once on Enter and asks separately before a takeover', async () => {
        const { panel, root, field, save } = edit('another');
        expect(save).not.toHaveBeenCalled();
        field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        field.dispatchEvent(new CustomEvent('blur'));
        expect(save).toHaveBeenCalledTimes(1);
        expect(save.mock.calls[0][0].detail).toEqual({
            name: 'another',
            takeOver: false
        });
        panel.finishLinkSave({
            ok: false,
            conflict: { title: 'Retired', status: 'Archived' }
        });
        await flush();
        expect(
            root.querySelector('[role="alertdialog"]').textContent
        ).toContain('Retired');
        root.querySelector('.sp-link-confirm').click();
        expect(save.mock.calls[1][0].detail).toEqual({
            name: 'another',
            takeOver: true
        });
    });

    it.each(['Published', 'Draft'])(
        'refuses a name held by a %s form',
        async (status) => {
            const { panel, root, field } = edit('another');
            field.dispatchEvent(new CustomEvent('blur'));
            panel.finishLinkSave({
                ok: false,
                conflict: { title: 'First', status }
            });
            await flush();
            expect(root.querySelector('[role="alert"]').textContent).toContain(
                'First'
            );
            expect(root.querySelector('[role="alertdialog"]')).toBeNull();
        }
    );
});

describe('studio settings panel', () => {
    it('commits normalized availability changes through one event', () => {
        const element = mount({
            section: 'availability',
            formType: 'survey',
            availability: { status: 'active' }
        });
        const listener = jest.fn();
        element.addEventListener('settingschange', listener);

        const accepting = inputByLabel(element, 'Accept responses');
        accepting.checked = false;
        accepting.dispatchEvent(new CustomEvent('change'));

        expect(listener.mock.calls[0][0].detail.availability).toMatchObject({
            status: 'closed',
            opensAt: null,
            closesAt: null,
            responseCap: null
        });
    });

    it('shows response limit for answer-store types and commits a positive cap', () => {
        const formPanel = mount({
            section: 'availability',
            formType: 'form'
        });
        expect(inputByLabel(formPanel, 'Response limit')).toBeUndefined();
        document.body.removeChild(formPanel);

        const surveyPanel = mount({
            section: 'availability',
            formType: 'survey'
        });
        const listener = jest.fn();
        surveyPanel.addEventListener('settingschange', listener);
        const cap = inputByLabel(surveyPanel, 'Response limit');
        cap.value = '250';
        cap.dispatchEvent(new CustomEvent('change'));
        expect(listener.mock.calls[0][0].detail.availability.responseCap).toBe(
            250
        );
    });

    it('gives Freeform the response limit but NOT record links', () => {
        // One isSurvey flag used to answer two different questions. A
        // Freeform stores submissions (so a limit means something) but has
        // no connected record (so invitation links do not).
        const panel = mount({
            section: 'availability',
            formType: 'freeform'
        });
        expect(inputByLabel(panel, 'Response limit')).toBeDefined();
        document.body.removeChild(panel);

        const access = mount({
            section: 'access',
            formType: 'freeform',
            objectApi: 'Contact'
        });
        expect(
            access.shadowRoot.querySelector('c-final-record-link-panel')
        ).toBeNull();
    });

    it('rejects a closing time before the opening time', async () => {
        const element = mount({
            section: 'availability',
            availability: {
                status: 'active',
                opensAt: '2026-09-01T17:00:00.000Z'
            }
        });
        const listener = jest.fn();
        element.addEventListener('settingschange', listener);
        const closesAt = inputByLabel(element, 'Close at');
        closesAt.value = '2026-09-01T16:00:00.000Z';
        closesAt.dispatchEvent(new CustomEvent('change'));
        await flush();

        expect(listener).not.toHaveBeenCalled();
        expect(element.shadowRoot.querySelector('.sp-error').textContent).toBe(
            'Closing time must be later than opening time.'
        );
    });

    it('asks inline before turning public access on, and only then emits', async () => {
        const element = mount({ section: 'access', isPublic: false });
        const listener = jest.fn();
        element.addEventListener('publicchange', listener);
        const toggle = inputByLabel(element, 'Public guest access');
        toggle.checked = true;
        toggle.dispatchEvent(new CustomEvent('change'));
        await flush();

        // the toggle stays off and nothing is sent until the author says yes
        expect(toggle.checked).toBe(false);
        expect(listener).not.toHaveBeenCalled();
        const ask = element.shadowRoot.querySelector('.sp-public-ask');
        expect(ask.getAttribute('role')).toBe('alertdialog');
        expect(ask.textContent).toContain('Make this form public?');

        element.shadowRoot.querySelector('.sp-public-confirm').click();
        await flush();
        expect(listener.mock.calls[0][0].detail).toEqual({ checked: true });
        expect(element.shadowRoot.querySelector('.sp-public-ask')).toBeNull();
    });

    it('Cancel or Escape on the public question sends nothing', async () => {
        const element = mount({ section: 'access', isPublic: false });
        const listener = jest.fn();
        element.addEventListener('publicchange', listener);
        const toggle = inputByLabel(element, 'Public guest access');
        const askAgain = async () => {
            toggle.checked = true;
            toggle.dispatchEvent(new CustomEvent('change'));
            await flush();
        };
        await askAgain();
        element.shadowRoot.querySelector('.sp-public-cancel').click();
        await flush();
        expect(element.shadowRoot.querySelector('.sp-public-ask')).toBeNull();

        await askAgain();
        element.shadowRoot
            .querySelector('.sp-public-ask')
            .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await flush();
        expect(element.shadowRoot.querySelector('.sp-public-ask')).toBeNull();
        expect(listener).not.toHaveBeenCalled();
    });

    it('turning public access off needs no question', () => {
        const element = mount({ section: 'access', isPublic: true });
        const listener = jest.fn();
        element.addEventListener('publicchange', listener);
        const toggle = inputByLabel(element, 'Public guest access');
        toggle.checked = false;
        toggle.dispatchEvent(new CustomEvent('change'));

        expect(listener.mock.calls[0][0].detail).toEqual({ checked: false });
        expect(element.shadowRoot.querySelector('.sp-public-ask')).toBeNull();
    });

    it('keeps object and invitation actions on the access surface', async () => {
        const element = mount({
            section: 'access',
            formType: 'survey',
            objectApi: 'Contact'
        });
        await flush();
        expect(
            element.shadowRoot.querySelector('c-final-record-link-panel')
        ).not.toBeNull();
        expect(
            element.shadowRoot.querySelector('c-final-connected-object-card')
        ).toBeNull();
    });
});
