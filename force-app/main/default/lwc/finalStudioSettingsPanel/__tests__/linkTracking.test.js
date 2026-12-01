import { createElement } from 'lwc';
import FinalStudioSettingsPanel from 'c/finalStudioSettingsPanel';

/**
 * DEFERRED 56 (IMPL_PLAN_LINK_PREFILL §7.2): Settings › Access & invitations
 * › Where people came from.
 */
const flush = () => Promise.resolve();

function mount(props) {
    const el = createElement('c-final-studio-settings-panel', {
        is: FinalStudioSettingsPanel
    });
    Object.assign(el, { section: 'access', objectApi: 'Contact', ...props });
    document.body.appendChild(el);
    const events = [];
    el.addEventListener('linktrackingchange', (e) => events.push(e.detail));
    return { el, events };
}

const pickers = (el) => [
    ...el.shadowRoot.querySelectorAll('c-final-field-picker')
];

afterEach(() => {
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
});

describe('Where people came from', () => {
    it('a Form gets three text-field pickers on its own object', async () => {
        const { el } = mount({ formType: 'form' });
        await flush();
        const p = pickers(el);
        expect(p.map((x) => x.label)).toEqual(['Source', 'Medium', 'Campaign']);
        // the parameter's name sits quietly under each picker
        expect(
            [...el.shadowRoot.querySelectorAll('.sp-tech')].map(
                (s) => s.textContent
            )
        ).toEqual(['utm_source', 'utm_medium', 'utm_campaign']);
        expect(p[0].objectApi).toBe('Contact');
        expect(p[0].maxDepth).toBe(0);
        expect(p[0].allowedTypes).toEqual(['string']);
    });

    it('picking and clearing emit one intent each', async () => {
        const { el, events } = mount({
            formType: 'form',
            linkTracking: { campaign: 'AssistantName' }
        });
        await flush();
        pickers(el)[0].dispatchEvent(
            new CustomEvent('fieldchange', { detail: { value: 'Department' } })
        );
        // "Don't save" is the first entry in the picker's own list
        const none = pickers(el)[2].extraItems[0];
        expect(none.label).toBe('Don’t save');
        pickers(el)[2].dispatchEvent(
            new CustomEvent('fieldchange', { detail: { value: none.value } })
        );
        expect(events).toEqual([
            { key: 'source', field: 'Department' },
            { key: 'campaign', field: null }
        ]);
    });

    it('flags a field a question fills, and a field picked twice', async () => {
        const { el } = mount({
            formType: 'form',
            boundFields: ['lastname'],
            linkTracking: {
                source: 'LastName',
                medium: 'Department',
                campaign: 'Department'
            }
        });
        await flush();
        const errors = [...el.shadowRoot.querySelectorAll('.sp-error')].map(
            (e) => e.textContent
        );
        expect(errors).toEqual([
            'A question already fills this field. Pick another one.',
            'Already picked for Medium. Pick another field.'
        ]);
    });

    it('Survey and Freeform just say it is automatic', async () => {
        for (const formType of ['survey', 'freeform']) {
            const { el } = mount({ formType });
            // eslint-disable-next-line no-await-in-loop
            await flush();
            expect(pickers(el)).toHaveLength(0);
            expect(el.shadowRoot.querySelector('.sp-fact').textContent).toMatch(
                /Saved on every response automatically/
            );
            document.body.removeChild(el);
        }
    });
});
