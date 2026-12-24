import { createElement } from 'lwc';
import FinalElementRenderer from 'c/finalElementRenderer';

/**
 * The jump to the first red question (IMPL_PLAN_BLOCKED_MESSAGE §3): a
 * blocked click stamps `focusRequest` on ONE question; its renderer puts the
 * cursor in the control and brings it to the middle of the view, smoothly
 * unless the person switched motion off. Once per number, remembered beyond
 * the renderer's own life: a renderer destroyed and recreated (an Accordion
 * panel closed and reopened) must not replay the jump.
 */
const ELEMENT = (extra = {}) => ({
    id: 'el_a',
    type: 'field',
    label: 'Email',
    render: { inputType: 'text' },
    ...extra
});

const flush = () => Promise.resolve();

let focusSpy;
let reduceMotion = false;

beforeEach(() => {
    focusSpy = jest.spyOn(HTMLElement.prototype, 'focus');
    Element.prototype.scrollIntoView = jest.fn();
    reduceMotion = false;
    window.matchMedia = jest.fn((query) => ({
        matches: query.includes('reduce') && reduceMotion
    }));
});

afterEach(() => {
    focusSpy.mockRestore();
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
});

function mount(element) {
    const cmp = createElement('c-final-element-renderer', {
        is: FinalElementRenderer
    });
    cmp.element = element;
    document.body.appendChild(cmp);
    return cmp;
}

describe('the renderer takes the cursor for a blocked click', () => {
    it('focuses the labelled staged upload once without opening its picker', async () => {
        const element = ELEMENT({
            label: 'Proof',
            type: 'file',
            upload: { staged: true, preview: true },
            errors: ['Attach a file.'],
            focusRequest: 5051
        });
        const cmp = mount(element);
        await flush();
        const group = cmp.shadowRoot.querySelector('[role="group"]');
        expect(group).not.toBeNull();
        expect(cmp.shadowRoot.activeElement).toBe(group);
        expect(group.tabIndex).toBe(-1);
        expect(group.getAttribute('aria-label')).toBe('Proof. Attach a file.');
        // the error is in the name, so it isn't a description as well
        expect(group.hasAttribute('aria-describedby')).toBe(false);
        cmp.element = { ...element, errors: [] };
        await flush();
        expect(group.getAttribute('aria-label')).toBe('Proof');
        expect(focusSpy).toHaveBeenCalledTimes(1);
    });

    it('lets the lookup announce its error once and preserves other messages', async () => {
        const cmp = mount(
            ELEMENT({
                config: { inputType: 'reference', renderAs: 'Filtered_Search' },
                errors: ['Select a contact.', 'Other problem.']
            })
        );
        await flush();
        const lookup = cmp.shadowRoot.querySelector('c-final-lookup');
        expect(
            lookup.shadowRoot.querySelector('[role=alert]').textContent
        ).toContain('Select a contact.');
        expect(cmp.shadowRoot.textContent).not.toContain('Select a contact.');
        expect(cmp.shadowRoot.textContent).toContain('Other problem.');
    });

    it.each([true, false])(
        'does not focus an expanding Lightning input until it fits (still current %s)',
        async (current) => {
            const cmp = mount(ELEMENT({ contentSized: true }));
            const ready = jest.fn();
            cmp.addEventListener('formtargetready', ready);
            let bottom = window.innerHeight + 100;
            cmp.getBoundingClientRect = () => ({
                top: bottom - 80,
                width: 320,
                height: 80,
                bottom
            });
            cmp.element = ELEMENT({
                contentSized: true,
                focusRequest: current ? 7201 : 7202
            });
            await flush();
            expect(ready).toHaveBeenCalledTimes(1);
            expect(focusSpy).not.toHaveBeenCalled();
            window.dispatchEvent(new Event('resize'));
            expect(focusSpy).not.toHaveBeenCalled();
            if (!current) window.dispatchEvent(new Event('keydown'));
            bottom = window.innerHeight - 10;
            window.dispatchEvent(new Event('resize'));
            window.dispatchEvent(new Event('resize'));
            expect(focusSpy).toHaveBeenCalledTimes(current ? 1 : 0);
            expect(ready).toHaveBeenCalledTimes(1);
        }
    );

    it('reports one automatic target without an inner glide', async () => {
        const cmp = mount(ELEMENT({ contentSized: true }));
        const ready = jest.fn();
        cmp.addEventListener('formtargetready', ready);
        cmp.getBoundingClientRect = () => ({
            top: 72,
            width: 300,
            height: 90,
            bottom: 162
        });
        cmp.element = ELEMENT({ contentSized: true, focusRequest: 5010 });
        await flush();
        expect(ready).toHaveBeenCalledTimes(1);
        expect(ready.mock.calls[0][0].detail).toEqual({ n: 5010, top: 72 });
        expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
        expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    });
    it('leaves a visible question in place when an error link focuses the field', async () => {
        const cmp = mount(ELEMENT());
        cmp.getBoundingClientRect = () => ({
            top: 80,
            bottom: 180,
            width: 280,
            height: 100
        });
        cmp.element = ELEMENT({ focusRequest: 5011 });
        await flush();
        expect(focusSpy).toHaveBeenCalledTimes(1);
        expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    });
    it('reveals a question clipped by a nested preview even with a positive browser top', async () => {
        const original = window.IntersectionObserver;
        const disconnect = jest.fn();
        let report;
        window.IntersectionObserver = class {
            constructor(cb) {
                report = cb;
            }
            observe() {}
            disconnect() {
                disconnect();
            }
        };
        try {
            const cmp = mount(ELEMENT());
            cmp.getBoundingClientRect = () => ({
                top: 40,
                bottom: 160,
                height: 120,
                width: 340
            });
            cmp.element = ELEMENT({
                focusRequest: 6099,
                inlineIfVisible: true
            });
            await flush();
            expect(report).toBeDefined();
            report([
                {
                    intersectionRect: { top: 90, bottom: 160, height: 70 },
                    boundingClientRect: cmp.getBoundingClientRect()
                }
            ]);
            expect(disconnect).toHaveBeenCalledTimes(1);
            expect(focusSpy).toHaveBeenCalledTimes(1);
            expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1);
        } finally {
            window.IntersectionObserver = original;
        }
    });
    it('aligns a Lightning input immediately before focusing', async () => {
        const cmp = mount(ELEMENT({ focusRequest: 5001 }));
        await flush();
        const input = cmp.shadowRoot.querySelector('lightning-input');
        expect(focusSpy.mock.contexts || focusSpy.mock.instances).toContain(
            input
        );
        expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({
            block: 'center',
            inline: 'nearest',
            behavior: 'instant'
        });
    });

    it('jumps at once for people who switched motion off', async () => {
        reduceMotion = true;
        mount(ELEMENT({ focusRequest: 5002 }));
        await flush();
        expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({
            block: 'center',
            inline: 'nearest',
            behavior: 'auto'
        });
    });

    it('does nothing without a number', async () => {
        mount(ELEMENT());
        await flush();
        expect(focusSpy).not.toHaveBeenCalled();
        expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    });

    it('acts once per number: a re-render and a recreated renderer leave the cursor alone; a new number moves it', async () => {
        const cmp = mount(ELEMENT({ focusRequest: 5003 }));
        await flush();
        expect(focusSpy).toHaveBeenCalledTimes(1);

        cmp.element = ELEMENT({ focusRequest: 5003, value: 'a' }); // an answer
        await flush();
        expect(focusSpy).toHaveBeenCalledTimes(1);

        document.body.removeChild(cmp); // the panel closes…
        mount(ELEMENT({ focusRequest: 5003 })); // …and reopens
        await flush();
        expect(focusSpy).toHaveBeenCalledTimes(1);

        mount(ELEMENT({ focusRequest: 5004 })); // a new blocked click
        await flush();
        expect(focusSpy).toHaveBeenCalledTimes(2);
    });

    it('a choice question puts the cursor on its first option', async () => {
        const cmp = mount(
            ELEMENT({
                focusRequest: 5005,
                render: { inputType: 'picklist', renderAs: 'chips' },
                config: {
                    options: [
                        { label: 'A', value: 'a' },
                        { label: 'B', value: 'b' }
                    ]
                }
            })
        );
        await flush();
        const focused = focusSpy.mock.contexts || focusSpy.mock.instances;
        expect(focused.length).toBe(1);
        expect(cmp.shadowRoot.contains(focused[0])).toBe(true);
    });

    it('a plain control glides first, then takes the cursor without a second scroll (no snap)', async () => {
        const order = [];
        Element.prototype.scrollIntoView = jest.fn(() => order.push('glide'));
        focusSpy.mockImplementation(() => order.push('focus'));
        const cmp = mount({
            id: 'el_file',
            type: 'file',
            label: 'Upload',
            config: { accept: '.pdf' },
            focusRequest: 5006
        });
        await flush();
        const focused = focusSpy.mock.contexts || focusSpy.mock.instances;
        expect(focused[0].tagName).toBe('BUTTON');
        expect(cmp.shadowRoot.contains(focused[0])).toBe(true);
        expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
        expect(order).toEqual(['glide', 'focus']);
    });

    it('aligns a Lightning question before native focus can move the outer website', async () => {
        const order = [];
        Element.prototype.scrollIntoView = jest.fn(() => order.push('glide'));
        focusSpy.mockImplementation(() => order.push('focus'));
        mount(ELEMENT({ focusRequest: 5007 }));
        await flush();
        expect(order).toEqual(['glide', 'focus']);
    });
});
