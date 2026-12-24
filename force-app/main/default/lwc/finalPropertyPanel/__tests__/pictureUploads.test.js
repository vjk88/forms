import { readFileSync } from 'fs';
import path from 'path';
import { createElement } from 'lwc';
import FinalPropertyPanel from 'c/finalPropertyPanel';
import uploadImage from '@salesforce/apex/FinalAssetController.uploadImage';

/** Choosing a picture works from the keyboard (accessibility R6). Whether the
 *  file window really opens is checked in a browser: scripts/qa/accessibility.cjs. */

jest.mock(
    '@salesforce/apex/FinalAssetController.uploadImage',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const css = readFileSync(
    path.resolve(__dirname, '../finalPropertyPanel.css'),
    'utf8'
);
const mount = (node) => {
    const el = createElement('c-final-property-panel', {
        is: FinalPropertyPanel
    });
    Object.assign(el, { kind: 'element', node });
    document.body.appendChild(el);
    return el;
};
const inputs = (el) => [
    ...el.shadowRoot.querySelectorAll('input[type="file"]')
];
const pick = (input) => {
    Object.defineProperty(input, 'files', {
        configurable: true,
        value: [new File(['x'], 'campus.png', { type: 'image/png' })]
    });
    input.dispatchEvent(new CustomEvent('change'));
};
const settle = () =>
    new Promise((resolve) => {
        setTimeout(resolve, 30);
    });

afterEach(() => {
    document.body.replaceChildren();
    jest.clearAllMocks();
});

it('no file control is taken off the page', () => {
    const rules = css.match(
        /[^{}]*(input\[type='file'\]|pp-file-hidden)[^{}]*\{[^}]*\}/g
    );
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.join()).not.toMatch(/display:\s*none|visibility:\s*hidden/);
});

it('each option says which picture its upload is for', () => {
    const el = mount({
        id: 'q',
        type: 'imageChoice',
        label: 'Campus',
        config: {
            options: [
                { value: 'n', label: 'North' },
                { value: 's', label: '  ' }
            ]
        }
    });
    expect(inputs(el).map((i) => i.getAttribute('aria-label'))).toEqual([
        'Upload a picture for North',
        'Upload a picture for option 2'
    ]);
});

describe('image block', () => {
    const block = { id: 'i', type: 'image', label: '', config: {} };

    it('keeps its place while uploading, and opens nothing until done', async () => {
        let finish;
        uploadImage.mockReturnValue(
            new Promise((resolve) => {
                finish = resolve;
            })
        );
        const el = mount(block);
        const [input] = inputs(el);
        const opens = () => {
            const click = new CustomEvent('click', { cancelable: true });
            input.dispatchEvent(click);
            return !click.defaultPrevented;
        };
        expect(opens()).toBe(true);
        pick(input);
        await settle();
        // a disabled control would drop the keyboard's place
        expect(input.disabled).toBe(false);
        expect(input.getAttribute('aria-disabled')).toBe('true');
        expect(opens()).toBe(false);
        finish({ url: '/a.png', contentVersionId: '068' });
        await settle();
        expect(input.hasAttribute('aria-disabled')).toBe(false);
        expect(opens()).toBe(true);
    });

    it('can be tried again after it fails', async () => {
        uploadImage.mockRejectedValue({ body: { message: 'Too big.' } });
        const el = mount(block);
        const [input] = inputs(el);
        pick(input);
        await settle();
        expect(el.shadowRoot.querySelector('[role="alert"]').textContent).toBe(
            'Too big.'
        );
        expect(input.hasAttribute('aria-disabled')).toBe(false);
    });
});
