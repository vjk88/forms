/**
 * Advisory publish warning only. Two server timestamps per live version (last
 * visit, last sign of someone filling it out), no visitor identifiers,
 * answers, polling, queries or durable writes. Never clear them on submit,
 * since another respondent may still be working.
 */
public with sharing class FinalFormActivity {
    private static final Integer WINDOW_SECONDS = 15 * 60;
    @TestVisible
    private static String partition = 'local.FinalActivity';
    /** Test stand-ins for the cache: last visit, last filling-out signal. */
    @TestVisible
    private static Map<Id, Long> memory;
    @TestVisible
    private static Map<Id, Long> fillingMemory;
    @TestVisible
    private static Long clockMs;

    /** What the publish dialog may say. Whole minutes, rounded down. */
    public class Recent {
        public Integer lastMinutes;
        /** Null when nobody searched or uploaded within the window. */
        public Integer fillingMinutes;
    }

    private static Long nowMs() {
        return clockMs ?? Datetime.now().getTime();
    }

    /**
     * Record a successful respondent operation in the existing request.
     * @param versionId Published version verified by the calling controller.
     */
    public static void recordActivity(Id versionId) {
        stamp(versionId, false);
    }

    /**
     * A lookup search, address search or upload: someone is part-way through
     * the form, not just looking at it. Also counts as a visit.
     * @param versionId Published version verified by the calling controller.
     */
    public static void recordFilling(Id versionId) {
        stamp(versionId, true);
    }

    private static void stamp(Id versionId, Boolean filling) {
        if (versionId == null) {
            return;
        }
        Long now = nowMs();
        if (memory != null) {
            memory.put(versionId, now);
            if (filling) {
                if (fillingMemory == null) {
                    fillingMemory = new Map<Id, Long>();
                }
                fillingMemory.put(versionId, now);
            }
            return;
        }
        try {
            Cache.OrgPartition cache = Cache.Org.getPartition(partition);
            cache.put('v' + versionId, now, WINDOW_SECONDS);
            if (filling) {
                cache.put('f' + versionId, now, WINDOW_SECONDS);
            }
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
            recordFilling(liveVersionId);
        }
    }

    /**
     * @param versionId Version being replaced, never the new draft.
     * @return True only on positive evidence within the last 15 minutes.
     * A miss, eviction or unallocated partition leaves the general notice.
     */
    public static Boolean isRecent(Id versionId) {
        return recent(versionId) != null;
    }

    /**
     * @param versionId Version being replaced, never the new draft.
     * @return Minutes since the last visit and filling-out signal, or null
     * without a visit in the last 15 minutes.
     */
    public static Recent recent(Id versionId) {
        if (versionId == null) {
            return null;
        }
        Long last;
        Long filling;
        try {
            if (memory != null) {
                last = memory.get(versionId);
                filling = fillingMemory?.get(versionId);
            } else {
                Cache.OrgPartition cache = Cache.Org.getPartition(partition);
                last = (Long) cache.get('v' + versionId);
                filling = (Long) cache.get('f' + versionId);
            }
        } catch (Exception unavailable) {
            return null;
        }
        Integer lastMinutes = minutesAgo(last);
        if (lastMinutes == null) {
            return null;
        }
        Recent found = new Recent();
        found.lastMinutes = lastMinutes;
        found.fillingMinutes = minutesAgo(filling);
        return found;
    }

    /** Whole minutes since a stamp inside the window, else null. */
    private static Integer minutesAgo(Long stampMs) {
        Long now = nowMs();
        if (
            stampMs == null ||
            stampMs > now ||
            now - stampMs >= WINDOW_SECONDS * 1000
        ) {
            return null;
        }
        return Integer.valueOf((now - stampMs) / 60000);
    }
}
