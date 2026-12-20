/**
 * Advisory publish warning only. One server timestamp per live version, no
 * visitor identifiers, answers, polling, queries or durable writes. Never
 * clear it on submit, since another respondent may still be working.
 */
public with sharing class FinalFormActivity {
    private static final Integer WINDOW_SECONDS = 15 * 60;
    @TestVisible
    private static String partition = 'local.FinalActivity';
    @TestVisible
    private static Map<Id, Long> memory;
    @TestVisible
    private static Long clockMs;

    private static Long nowMs() {
        return clockMs ?? Datetime.now().getTime();
    }

    /**
     * Record a successful respondent operation in the existing request.
     * @param versionId Published version verified by the calling controller.
     */
    public static void recordActivity(Id versionId) {
        if (versionId == null) {
            return;
        }
        if (memory != null) {
            memory.put(versionId, nowMs());
            return;
        }
        try {
            Cache.Org.getPartition(partition)
                .put('v' + versionId, nowMs(), WINDOW_SECONDS);
        } catch (Exception unavailable) {
            // An optional partition must never prevent a response.
            return;
        }
    }

    /**
     * Address search checks the live question even when a browser is still
     * displaying an older version. The client ID is only a comparison hint.
     * @param liveVersionId Published version verified by the controller.
     * @param servedVersionId Version seen by the respondent, absent on older pages.
     */
    public static void recordAddressActivity(
        Id liveVersionId,
        Id servedVersionId
    ) {
        if (liveVersionId != null && liveVersionId == servedVersionId) {
            recordActivity(liveVersionId);
        }
    }

    /**
     * @param versionId Version being replaced, never the new draft.
     * @return True only on positive evidence within the last 15 minutes.
     * A miss, eviction or unallocated partition leaves the general notice.
     */
    public static Boolean isRecent(Id versionId) {
        if (versionId == null) {
            return false;
        }
        Long last;
        try {
            last = memory != null
                ? memory.get(versionId)
                : (Long) Cache.Org.getPartition(partition).get('v' + versionId);
        } catch (Exception unavailable) {
            return false;
        }
        Long now = nowMs();
        return last != null &&
            last <= now &&
            now - last < WINDOW_SECONDS * 1000;
    }
}
