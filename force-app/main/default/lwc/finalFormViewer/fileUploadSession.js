/** How long the server keeps a session open: FinalUploadService.ATTEMPT_HOURS. */
const SESSION_MS = 2 * 60 * 60 * 1000;

/** Memory-only upload lifecycle. No capabilities are written to browser storage or URLs. */
export function createFileUploadSession(request, context) {
    const boundedRequest = async (operation) => {
        let timer;
        const timeout = new Promise((resolve, reject) => {
            // eslint-disable-next-line @lwc/lwc/no-async-operation
            timer = setTimeout(
                () =>
                    reject(
                        new Error(
                            'Upload verification timed out. Retry checking or cancel the upload.'
                        )
                    ),
                30000
            );
        });
        try {
            return await Promise.race([request(operation), timeout]);
        } finally {
            clearTimeout(timer);
        }
    };
    let token;
    let openedAt;
    let holdsFiles = false;
    let creating;
    let generation = 0;
    let disposed = false;
    const assertCurrent = (captured) => {
        if (disposed || captured !== generation)
            throw new Error('Upload context changed.');
    };
    /** The usable token. A session past its two hours takes nothing more, so
     *  one without files counts as none and the next step opens another. One
     *  that holds files is kept: they belong to it. Counted from the reply, so
     *  it is never dropped while the server would still accept a file. */
    const liveToken = () => {
        const over = Date.now() - openedAt >= SESSION_MS;
        return over && !holdsFiles ? undefined : token;
    };
    const ensure = async () => {
        if (disposed) throw new Error('Upload context changed.');
        if (liveToken()) return token;
        if (!creating) {
            const captured = generation;
            // No 30 s bound here: for a guest, starting a session waits on the
            // page's bot-check puzzle, which deliberately never gives up on a
            // slow device. Slot and status calls stay bounded.
            creating = request({ ...context, action: 'create' })
                .then((result) => {
                    if (disposed || captured !== generation) {
                        request({
                            action: 'cancel',
                            sessionToken: result.sessionToken
                        }).catch(() => {});
                        assertCurrent(captured);
                    }
                    token = result.sessionToken;
                    openedAt = Date.now();
                    return token;
                })
                .finally(() => {
                    creating = undefined;
                });
        }
        return creating;
    };
    return {
        get token() {
            return liveToken();
        },
        ensure,
        async run(operation) {
            const captured = generation;
            const sessionToken = await ensure();
            assertCurrent(captured);
            const result = await boundedRequest({ ...operation, sessionToken });
            assertCurrent(captured);
            if (Array.isArray(result?.files))
                holdsFiles = result.files.some(
                    (file) => file.state === 'READY'
                );
            // a question's tag ends with its session
            return operation.action === 'reserve'
                ? { ...result, endsAt: openedAt + SESSION_MS }
                : result;
        },
        dispose() {
            disposed = true;
            generation += 1;
            const previous = token;
            token = undefined;
            if (previous)
                request({ action: 'cancel', sessionToken: previous }).catch(
                    () => {}
                );
        },
        complete() {
            disposed = true;
            generation += 1;
            token = undefined;
        }
    };
}
