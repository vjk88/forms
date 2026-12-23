import { createElement } from 'lwc';
import FinalEmailCopy from 'c/finalEmailCopy';

afterEach(() => {
    document.body.replaceChildren();
});

it('says where the copy goes and reports a tick', () => {
    const el = createElement('c-final-email-copy', { is: FinalEmailCopy });
    el.view = { checked: false, hint: 'We’ll send it to a@b.co' };
    document.body.appendChild(el);
    const heard = jest.fn();
    el.addEventListener('emailcopychange', heard);
    const box = el.shadowRoot.querySelector('lightning-input');
    expect(box.checked).toBe(false);
    expect(el.shadowRoot.querySelector('.hint').textContent).toBe(
        'We’ll send it to a@b.co'
    );
    box.checked = true;
    box.dispatchEvent(new CustomEvent('change'));
    expect(heard.mock.calls[0][0].detail).toEqual({ checked: true });
});
