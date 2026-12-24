import { createElement } from 'lwc';
import FinalAfterSubmit from 'c/finalAfterSubmit';

function mount(config, extra = {}) {
    const el = createElement('c-final-after-submit', {
        is: FinalAfterSubmit
    });
    el.config = config;
    Object.assign(el, extra);
    document.body.appendChild(el);
    return el;
}

describe('c-final-after-submit', () => {
    it.each(['screen', 'toast'])(
        'supports coordinated %s status focus',
        (mode) => {
            const cmp = mount({ mode });
            const status = cmp.shadowRoot.querySelector('[role="status"]');
            const focus = jest.spyOn(status, 'focus');
            cmp.focusStatus();
            expect(focus).toHaveBeenCalledWith({ preventScroll: true });
            expect(status.tabIndex).toBe(-1);
        }
    );
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('empty config → screen mode with default message and Continue button', () => {
        const el = mount({});
        const rich = el.shadowRoot.querySelector(
            'lightning-formatted-rich-text'
        );
        expect(rich.value).toContain('Thank you!');
        expect(
            el.shadowRoot.querySelector('.continue').textContent.trim()
        ).toBe('Continue');
        expect(el.shadowRoot.querySelector('.pill')).toBeNull();
        expect(el.shadowRoot.querySelector('.toast')).toBeNull();
        expect(el.shadowRoot.querySelector('.confirmation-title')).toBeNull();
    });

    it('renders an optional title as text without changing the message or toast mode', () => {
        const el = mount({
            title: '<b>All done</b>',
            message: '<p>Saved.</p>'
        });
        const heading = el.shadowRoot.querySelector('.confirmation-title');
        expect(heading.textContent).toBe('<b>All done</b>');
        expect(heading.querySelector('b')).toBeNull();
        expect(el.shadowRoot.querySelector('.message').value).toBe(
            '<p>Saved.</p>'
        );
        const toast = mount({ mode: 'toast', title: 'Hidden title' });
        expect(
            toast.shadowRoot.querySelector('.confirmation-title')
        ).toBeNull();
    });

    it('auto-redirect renders the countdown pill with the delay', () => {
        const el = mount({
            autoRedirect: true,
            redirectTo: 'url',
            redirectDelay: 8
        });
        expect(el.shadowRoot.querySelector('.pill').textContent).toBe(
            'Taking you to the next page in 8 seconds…'
        );
    });

    it('actionButton false hides the button; custom label + goesTo carry the intent', () => {
        const off = mount({ actionButton: false });
        expect(off.shadowRoot.querySelector('.continue')).toBeNull();

        const el = mount({
            buttonLabel: 'View record',
            buttonGoesTo: 'url',
            buttonUrl: 'https://x.dev'
        });
        const btn = el.shadowRoot.querySelector('.continue');
        expect(btn.textContent.trim()).toBe('View record');
        const handler = jest.fn();
        el.addEventListener('continue', handler);
        btn.click();
        expect(handler.mock.calls[0][0].detail).toEqual({
            goesTo: 'url',
            url: 'https://x.dev'
        });
    });

    it('toast mode: success bar, no screen; redirect line only when auto-redirect is ON', () => {
        const on = mount({
            mode: 'toast',
            autoRedirect: true,
            redirectTo: 'record'
        });
        expect(on.shadowRoot.querySelector('.toast').textContent).toContain(
            'Success!'
        );
        expect(on.shadowRoot.querySelector('.redirect-line').textContent).toBe(
            '→ Taking you to the next page…'
        );
        expect(on.shadowRoot.querySelector('.screen')).toBeNull();

        // pre-fix: the line rendered even with auto-redirect disabled —
        // promising a redirect that never happens
        const off = mount({ mode: 'toast', redirectTo: 'record' });
        expect(off.shadowRoot.querySelector('.toast')).not.toBeNull();
        expect(off.shadowRoot.querySelector('.redirect-line')).toBeNull();
    });

    it("this form's own translations win over the built-in lines", () => {
        const labels = {
            Final_Run_Success: 'Merci !',
            Final_Run_Redirecting: 'Un instant…',
            Final_Run_RedirectIn: 'Suite dans {0} s…'
        };
        const toast = mount({ mode: 'toast', autoRedirect: true }, { labels });
        const text = (el, s) =>
            el.shadowRoot.querySelector(s).textContent.trim();
        expect(text(toast, '.toast')).toBe('Merci !');
        expect(text(toast, '.redirect-line')).toBe('→ Un instant…');
        const screen = mount(
            { autoRedirect: true, redirectDelay: 3 },
            { labels }
        );
        expect(text(screen, '.pill')).toBe('Suite dans 3 s…');
    });

    it('bleed paints its own card surface (the panel is gone there)', () => {
        const el = mount({}, { bleed: true });
        expect(el.shadowRoot.querySelector('.wrap--card')).not.toBeNull();
    });
});
