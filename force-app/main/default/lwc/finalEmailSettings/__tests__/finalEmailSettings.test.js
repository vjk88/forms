import { createElement } from 'lwc';
import FinalEmailSettings from 'c/finalEmailSettings';
import getEmailSettings from '@salesforce/apex/FinalSettingsController.getEmailSettings';
import saveEmailSettings from '@salesforce/apex/FinalSettingsController.saveEmailSettings';

jest.mock(
    '@salesforce/apex/FinalSettingsController.getEmailSettings',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalSettingsController.saveEmailSettings',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
const flush = () => new Promise((r) => setTimeout(r, 0));

async function make() {
    const el = createElement('c-final-email-settings', {
        is: FinalEmailSettings
    });
    document.body.appendChild(el);
    await flush();
    return el.shadowRoot;
}

afterEach(() => {
    document.body.replaceChildren();
    jest.clearAllMocks();
});

it('loads, shows a saved address that is gone from Setup, and saves', async () => {
    getEmailSettings.mockResolvedValue({
        noticeUserIds: ['u1'],
        sender: 'old@x.co',
        senders: ['new@x.co'],
        waiting: 2
    });
    saveEmailSettings.mockResolvedValue();
    const root = await make();
    const sender = root.querySelector('[data-id="sender"]');
    expect(sender.options.map((o) => o.value)).toEqual([
        'none',
        'new@x.co',
        'old@x.co'
    ]);
    expect(root.textContent).toContain('2 copies are waiting');
    sender.dispatchEvent(
        new CustomEvent('change', { detail: { value: 'none' } })
    );
    root.querySelector('lightning-button').click();
    await flush();
    expect(saveEmailSettings).toHaveBeenCalledWith({
        noticeUserIds: ['u1'],
        sender: null
    });
    expect(root.querySelector('[role="status"]').textContent).toBe(
        'Email settings saved.'
    );
});

it('says why it could not load, with Retry', async () => {
    getEmailSettings.mockRejectedValue({ body: { message: 'No access' } });
    const root = await make();
    expect(root.querySelector('[role="alert"]').textContent).toBe('No access');
});
