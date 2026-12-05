import { createElement } from 'lwc';
import FinalMappingStatus from 'c/finalMappingStatus';
import getStatus from '@salesforce/apex/FinalMappingRetryController.getStatus';
import retry from '@salesforce/apex/FinalMappingRetryController.retry';
import { notifyRecordUpdateAvailable } from 'lightning/uiRecordApi';

jest.mock(
    '@salesforce/apex/FinalMappingRetryController.getStatus',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalMappingRetryController.retry',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock('lightning/uiRecordApi', () => ({
    notifyRecordUpdateAvailable: jest.fn(() => Promise.resolve())
}));

const RECORD = 'a07000000000001AAA';
const flush = () => new Promise((r) => setTimeout(r, 0));

const FAILED = {
    status: 'Failed',
    message: 'Desired Salary must be under 500.',
    attempts: 1,
    runAt: '2026-12-04T20:09:50.000Z',
    records: [],
    retryable: true,
    canRetry: true,
    hasRetryPermission: true
};
const DONE = {
    status: 'Done',
    message: null,
    attempts: 2,
    runAt: '2026-12-04T20:15:00.000Z',
    records: [
        {
            step: 1,
            objectLabel: 'Job Application',
            recordId: 'a0G000000000001AAA',
            name: 'Grace Hopper'
        }
    ],
    retryable: false,
    canRetry: false,
    hasRetryPermission: true
};

async function mount(status) {
    getStatus.mockResolvedValue(status);
    const el = createElement('c-final-mapping-status', {
        is: FinalMappingStatus
    });
    el.recordId = RECORD;
    document.body.appendChild(el);
    await flush();
    await flush();
    return el;
}

const text = (el) => el.shadowRoot.textContent;
const retryButton = (el) =>
    [...el.shadowRoot.querySelectorAll('lightning-button')].find((b) =>
        /Retry/.test(b.label)
    );

afterEach(() => {
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
    jest.clearAllMocks();
});

describe('c-final-mapping-status', () => {
    it('a failed run says why and offers Retry mapping', async () => {
        const el = await mount(FAILED);
        expect(getStatus).toHaveBeenCalledWith({ recordId: RECORD });
        expect(el.shadowRoot.querySelector('.ms-badge').textContent).toBe(
            'Failed'
        );
        expect(text(el)).toContain('Desired Salary must be under 500.');
        expect(text(el)).toContain('The answers are kept');
        expect(text(el)).toContain('1 attempt');
        expect(retryButton(el)).toBeTruthy();
    });

    it('Last run is shown in the person’s Salesforce time zone', async () => {
        const el = await mount(FAILED);
        const when = el.shadowRoot.querySelector(
            'lightning-formatted-date-time'
        );
        expect(when.value).toBe(FAILED.runAt);
        expect(when.timeZone).toBeTruthy();
        expect(el.shadowRoot.querySelector('.ms-meta-label').textContent).toBe(
            'Last run'
        );
    });

    it('Retry runs the steps, shows the new status and refreshes the page', async () => {
        retry.mockResolvedValue(DONE);
        const el = await mount(FAILED);
        retryButton(el).click();
        await flush();
        await flush();
        expect(retry).toHaveBeenCalledWith({ recordId: RECORD });
        expect(notifyRecordUpdateAvailable).toHaveBeenCalledWith([
            { recordId: RECORD }
        ]);
        expect(el.shadowRoot.querySelector('.ms-badge').textContent).toBe(
            'Done'
        );
        expect(text(el)).toContain('Retried: the steps ran.');
        expect(text(el)).not.toContain('Desired Salary must be under 500.');
        expect(retryButton(el)).toBeFalsy();
        const link = el.shadowRoot.querySelector('.ms-record-link');
        expect(link.textContent).toBe('Grace Hopper');
        expect(text(el)).toContain('Step 1 · Job Application');
    });

    it('a refused retry says so and keeps the button', async () => {
        retry.mockRejectedValue({
            body: { message: 'Only a run that failed can be retried.' }
        });
        const el = await mount(FAILED);
        retryButton(el).click();
        await flush();
        await flush();
        expect(
            el.shadowRoot.querySelector('[role="alert"]').textContent
        ).toContain('Only a run that failed can be retried.');
        expect(retryButton(el)).toBeTruthy();
    });

    it('clears the previous failure and ignores an old refresh after record navigation', async () => {
        const nextRecord = 'a07000000000002AAA';
        const el = await mount(FAILED);
        let resolveRefresh;
        getStatus.mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    resolveRefresh = resolve;
                })
        );
        el.shadowRoot.querySelector('lightning-button-icon').click();
        getStatus.mockResolvedValue(DONE);
        el.recordId = nextRecord;
        await flush();
        expect(getStatus).toHaveBeenLastCalledWith({ recordId: nextRecord });
        resolveRefresh(FAILED);
        await flush();
        expect(retryButton(el)).toBeFalsy();
        expect(text(el)).not.toContain(FAILED.message);
        expect(text(el)).toContain('Grace Hopper');
    });

    it('keeps a pending retry bound to the record the operator reviewed', async () => {
        const nextRecord = 'a07000000000002AAA';
        const el = await mount(FAILED);
        let resolveRetry;
        retry.mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    resolveRetry = resolve;
                })
        );
        retryButton(el).click();
        const nextFailure = { ...FAILED, message: 'Second submission failed.' };
        getStatus.mockResolvedValue(nextFailure);
        el.recordId = nextRecord;
        await flush();
        resolveRetry(DONE);
        await flush();
        expect(retry).toHaveBeenCalledWith({ recordId: RECORD });
        expect(notifyRecordUpdateAvailable).toHaveBeenCalledWith([
            { recordId: RECORD }
        ]);
        expect(text(el)).toContain(nextFailure.message);
        expect(text(el)).not.toContain('Retried:');
        retryButton(el).click();
        expect(retry).toHaveBeenLastCalledWith({ recordId: nextRecord });
    });

    it('without the permission it explains who can retry, and has no button', async () => {
        const el = await mount({
            ...FAILED,
            canRetry: false,
            hasRetryPermission: false
        });
        expect(retryButton(el)).toBeFalsy();
        expect(text(el)).toContain('Retry mapping permission');
        expect(text(el)).toContain('Desired Salary must be under 500.');
    });

    it('Done with nothing touched says every step was skipped', async () => {
        const el = await mount({ ...DONE, records: [] });
        expect(text(el)).toContain('Each one was skipped');
        expect(el.shadowRoot.querySelector('.ms-records')).toBeNull();
    });

    it('a record saved before mapping existed says nothing runs', async () => {
        const el = await mount({
            status: null,
            records: [],
            retryable: false,
            canRetry: false,
            hasRetryPermission: false
        });
        expect(el.shadowRoot.querySelector('.ms-badge').textContent).toBe(
            'No steps'
        );
        expect(text(el)).toContain('saved before mapping steps existed');
    });

    it('loading, failed-to-load and loaded never look alike', async () => {
        let resolve;
        getStatus.mockReturnValue(
            new Promise((r) => {
                resolve = r;
            })
        );
        const el = createElement('c-final-mapping-status', {
            is: FinalMappingStatus
        });
        el.recordId = RECORD;
        document.body.appendChild(el);
        await flush();
        expect(text(el)).toContain('Loading the mapping status');
        resolve(DONE);
        await flush();
        expect(text(el)).not.toContain('Loading');

        getStatus.mockRejectedValue({
            body: {
                message: 'You can’t see this record or its mapping status.'
            }
        });
        el.shadowRoot.querySelector('lightning-button-icon').click();
        await flush();
        await flush();
        expect(
            el.shadowRoot.querySelector('[role="alert"]').textContent
        ).toContain('You can’t see this record');
        expect(el.shadowRoot.querySelector('.ms-badge')).toBeNull();
    });
});
