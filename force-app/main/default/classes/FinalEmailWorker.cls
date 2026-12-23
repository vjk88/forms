/**
 * Sends the copies held by the daily limit, oldest first, while there is
 * room under the 95% line, and clears rows nobody needs any more. Started
 * every 10 minutes by FinalEmailRetryJob. Only Waiting rows are ever sent
 * here: a Failed one is never tried again.
 */
public without sharing class FinalEmailWorker implements Queueable {
    private static final Integer KEEP_DAYS = 7;
    private static final Integer BATCH = 25;

    /** Emails left for this run. Salesforce's own count lags a little, so a
     *  chain of rounds counts down for itself too. */
    private Integer budget;

    public void execute(QueueableContext context) {
        if (budget == null) {
            clean();
            budget = FinalEmailService.room();
        }
        Integer looked = sendHeld();
        budget -= looked;
        if (looked == BATCH && budget > 0 && !Test.isRunningTest()) {
            FinalEmailWorker next = new FinalEmailWorker();
            next.budget = budget;
            System.enqueueJob(next);
        }
    }

    /** How many it looked at. */
    @TestVisible
    private Integer sendHeld() {
        Integer take = Math.min(
            BATCH,
            Math.min(budget == null ? BATCH : budget, FinalEmailService.room())
        );
        if (take < 1) {
            return 0;
        }
        List<Form_Recipient__c> oldest = [
            SELECT Id
            FROM Form_Recipient__c
            WHERE Status__c = :FinalEmailService.WAITING
            WITH SYSTEM_MODE
            ORDER BY CreatedDate, Id
            LIMIT :take
        ];
        if (oldest.isEmpty()) {
            return 0;
        }
        // Lock, then look again: another run may have sent it meanwhile.
        List<Form_Recipient__c> mine = new List<Form_Recipient__c>();
        Integer heapLine = Limits.getLimitHeapSize() / 2;
        for (Form_Recipient__c row : [
            SELECT Id
            FROM Form_Recipient__c
            WHERE Id IN :oldest AND Status__c = :FinalEmailService.WAITING
            WITH SYSTEM_MODE
            FOR UPDATE
        ]) {
            mine.add(row);
        }
        List<Form_Recipient__c> ready = new List<Form_Recipient__c>();
        for (Form_Recipient__c row : mine) {
            if (Limits.getHeapSize() > heapLine) {
                break; // very long answers: the rest go in the next round
            }
            ready.addAll(
                [
                    SELECT
                        Id,
                        Subject__c,
                        Destination_Email__c,
                        Body__c,
                        Body_2__c,
                        Body_3__c
                    FROM Form_Recipient__c
                    WHERE
                        Id = :row.Id
                        AND Status__c = :FinalEmailService.WAITING
                    WITH SYSTEM_MODE
                ]
            );
        }
        FinalEmailService.sendDirect(ready);
        return oldest.size();
    }

    @TestVisible
    private void clean() {
        Datetime old = Datetime.now().addDays(-KEEP_DAYS);
        List<Form_Recipient__c> expired = [
            SELECT Id
            FROM Form_Recipient__c
            WHERE Status__c = :FinalEmailService.WAITING AND CreatedDate < :old
            WITH SYSTEM_MODE
            LIMIT 1000
        ];
        for (Form_Recipient__c row : expired) {
            row.Status__c = FinalEmailService.FAILED;
            row.Detail__c =
                'Held for ' +
                KEEP_DAYS +
                ' days: the org stayed close to its daily email limit.';
        }
        Database.update(expired, false, AccessLevel.SYSTEM_MODE);
        // The Flow deletes a sent row after 5 minutes; this catches the ones
        // marked Sent later than that.
        Datetime justNow = Datetime.now().addMinutes(-10);
        Database.delete(
            [
                SELECT Id
                FROM Form_Recipient__c
                WHERE
                    (Status__c = :FinalEmailService.SENT
                    AND LastModifiedDate < :justNow)
                    OR (Status__c IN (
                        :FinalEmailService.FAILED,
                        :FinalEmailService.SKIPPED,
                        :FinalEmailService.PENDING
                    )
                    AND LastModifiedDate < :old)
                WITH SYSTEM_MODE
                LIMIT 5000
            ],
            false,
            AccessLevel.SYSTEM_MODE
        );
    }
}
