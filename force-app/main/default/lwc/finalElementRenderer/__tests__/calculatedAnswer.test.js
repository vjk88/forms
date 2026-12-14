import { createElement } from 'lwc';
import FinalElementRenderer from 'c/finalElementRenderer';

const EL = (calculated, resultType = 'currency') => ({
    id: 'el_total',
    type: 'formula',
    label: 'Total',
    config: { resultType, showOnForm: true },
    calculated
});

const flush = () => Promise.resolve();

function mount(element) {
    const cmp = createElement('c-final-element-renderer', {
        is: FinalElementRenderer
    });
    cmp.element = element;
    document.body.appendChild(cmp);
    return cmp;
}

afterEach(() => {
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
});

describe('calculated answer (#78)', () => {
    it('shows the text, polite live region, and the label', async () => {
        const cmp = mount(EL({ text: '$7.00' }));
        await flush();
        const value = cmp.shadowRoot.querySelector('.field-calc-value');
        expect(value.textContent).toBe('$7.00');
        expect(value.getAttribute('aria-live')).toBe('polite');
        expect(cmp.shadowRoot.textContent).toContain('Total');
        expect(value.classList.contains('field-calc-value--error')).toBe(false);
    });

    it('an error result gets the error class', async () => {
        const cmp = mount(EL({ text: '#Error!', error: true }));
        await flush();
        const value = cmp.shadowRoot.querySelector('.field-calc-value');
        expect(value.textContent).toBe('#Error!');
        expect(value.classList.contains('field-calc-value--error')).toBe(true);
    });

    it('a checkbox result is a disabled checkbox with checked from the result', async () => {
        const cmp = mount(EL({ text: '', checked: true }, 'checkbox'));
        await flush();
        const box = cmp.shadowRoot.querySelector('lightning-input');
        expect(box.type).toBe('checkbox');
        expect(box.disabled).toBe(true);
        expect(box.checked).toBe(true);
        expect(cmp.shadowRoot.querySelector('.field-calc-value')).toBeNull();
    });
});
