import { createLink } from 'c/finalStudioLinkActions';
import mintRecordLink from '@salesforce/apex/FinalStudioController.mintRecordLink';

jest.mock(
    '@salesforce/apex/FinalStudioController.mintRecordLink',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalStudioController.mintTrackedLink',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/FinalStudioController.invalidateLinks',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

it('only the accepted click clears the previous link and requests a new one', async () => {
    let finish;
    mintRecordLink.mockReturnValueOnce(
        new Promise((resolve) => {
            finish = resolve;
        })
    );
    const clearOwner = jest.fn();
    const clearDuplicate = jest.fn();
    const detail = { recordId: 'record' };
    const first = createLink('form', detail, clearOwner);
    expect(await createLink('form', detail, clearDuplicate)).toBeNull();
    expect(clearOwner).toHaveBeenCalledTimes(1);
    expect(clearDuplicate).not.toHaveBeenCalled();
    expect(mintRecordLink).toHaveBeenCalledTimes(1);
    finish({ url: '/confirmed' });
    expect(await first).toEqual({ url: '/confirmed' });
});
