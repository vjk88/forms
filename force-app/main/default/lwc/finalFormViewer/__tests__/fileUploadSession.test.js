import { createFileUploadSession } from '../fileUploadSession';

const context = { formId: 'form-a', versionId: 'version-a' };
describe('memory-only file upload session', () => {
    it('coalesces simultaneous creates and reserves several files on the same attempt', async () => {
        const request = jest.fn(async (operation) => {
            if (operation.action === 'create') {
                return { sessionToken: 'attempt.secret' };
            }
            return { action: operation.action };
        });
        const session = createFileUploadSession(request, context);
        await Promise.all([
            session.run({ action: 'reserve', elementId: 'a' }),
            session.run({ action: 'reserve', elementId: 'b' })
        ]);
        expect(
            request.mock.calls.filter(([op]) => op.action === 'create')
        ).toHaveLength(1);
        expect(
            request.mock.calls
                .filter(([op]) => op.action === 'reserve')
                .every(([op]) => op.sessionToken === 'attempt.secret')
        ).toBe(true);
    });
    it('invalidates late replies after identity teardown', async () => {
        let release;
        const request = jest.fn((op) => {
            if (op.action === 'create') {
                return new Promise((resolve) => {
                    release = resolve;
                });
            }
            return Promise.resolve({});
        });
        const session = createFileUploadSession(request, context);
        const pending = session.ensure();
        session.dispose();
        release({ sessionToken: 'old.secret' });
        await expect(pending).rejects.toThrow('context changed');
        expect(session.token).toBeUndefined();
        expect(request).toHaveBeenCalledWith({
            action: 'cancel',
            sessionToken: 'old.secret'
        });
    });
    it('does not cancel consumed files after confirmed success', async () => {
        const request = jest.fn(async () => ({
            sessionToken: 'attempt.secret'
        }));
        const session = createFileUploadSession(request, context);
        await session.ensure();
        session.complete();
        session.dispose();
        expect(
            request.mock.calls.filter(([op]) => op.action === 'cancel')
        ).toHaveLength(0);
    });
    describe('a form left open longer than a session lasts', () => {
        const LIFETIME = 5000; // whatever the server says
        const file = { key: 'f1', elementId: 'a', state: 'READY' };
        let now;
        let files;
        let request;
        let session;
        const tokens = (action) =>
            request.mock.calls
                .filter(([op]) => op.action === action)
                .map(([op]) => op.sessionToken);
        beforeEach(() => {
            now = 1000;
            files = [];
            jest.spyOn(Date, 'now').mockImplementation(() => now);
            let created = 0;
            request = jest.fn(async ({ action }) => {
                if (action !== 'create') return { files };
                created += 1;
                return {
                    sessionToken: `session-${created}`,
                    lifetimeMs: LIFETIME
                };
            });
            session = createFileUploadSession(request, context);
        });
        afterEach(() => jest.restoreAllMocks());

        it('opens a new session for the next step when nothing was uploaded', async () => {
            await session.run({ action: 'reserve', elementId: 'a' });
            now += LIFETIME - 1;
            await session.run({ action: 'reserve', elementId: 'b' });
            now += 1;
            // Submit asks for this: nothing to send for a finished session
            expect(session.token).toBeUndefined();
            await Promise.all([
                session.run({ action: 'reserve', elementId: 'a' }),
                session.run({ action: 'reserve', elementId: 'b' })
            ]);
            expect(tokens('reserve')).toEqual([
                'session-1',
                'session-1',
                'session-2',
                'session-2'
            ]);
            expect(session.token).toBe('session-2');
        });

        it('says when a tag ends', async () => {
            const { endsAt } = await session.run({ action: 'reserve' });
            expect(endsAt).toBe(now + LIFETIME);
        });

        it('keeps the session its files belong to, until they are removed', async () => {
            files = [file];
            await session.run({ action: 'status' });
            now += LIFETIME;
            expect(session.token).toBe('session-1');
            files = [];
            await session.run({ action: 'remove', fileKey: 'f1' });
            await session.run({ action: 'reserve', elementId: 'a' });
            expect(tokens('remove')).toEqual(['session-1']);
            expect(tokens('reserve')).toEqual(['session-2']);
        });
    });
    it('retains the same token after a retryable operation failure', async () => {
        const request = jest
            .fn()
            .mockResolvedValueOnce({ sessionToken: 'attempt.secret' })
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce({ files: [] });
        const session = createFileUploadSession(request, context);
        await expect(session.run({ action: 'status' })).rejects.toThrow(
            'offline'
        );
        await session.run({ action: 'status' });
        expect(request).toHaveBeenCalledTimes(3);
        expect(request.mock.calls[2][0].sessionToken).toBe('attempt.secret');
    });
});
