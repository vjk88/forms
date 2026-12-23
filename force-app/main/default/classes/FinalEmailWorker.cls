/**
 * Sends every copy that goes to a plain address, oldest first, while there is
 * room under the 95% line; the rest wait. Started by the Flow for each new
 * copy (FinalEmailSendAction) and every 10 minutes by FinalEmailRetryJob,
 * which also clears rows nobody needs any more. In rounds of 25, because
 * each email costs a query. A Failed one is never tried again.
 */
public without sharing class FinalEmailWorker implements Queueable {
    private static final Integer KEEP_DAYS = 7;
    private static final Integer BATCH = 25;
    private static final Set<String> UNSENT = new Set<String>{
        FinalEmailService.WAITING,
        FinalEmailService.PENDING
    };

    /** Emails left for this run. Salesforce's own count lags a little, so a
     *  chain of rounds counts down for itself too. */
    private Integer budget;
    /** Off when a new copy started this: only the 10-minute run tidies up. */
    public Boolean tidy = true;

    public void execute(QueueableContext context) {
        if (budget == null) {
            if (tidy) {
                clean();
            }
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
            hold();
            return 0;
        }
        List<Form_Recipient__c> oldest = [
            SELECT Id
            FROM Form_Recipient__c
            WHERE
                Status__c = :FinalEmailService.WAITING
                OR (Status__c = :FinalEmailService.PENDING
                AND Type__c = 'Copy'
                AND Use_Default__c = TRUE
                AND Recipient_User__c = NULL
                AND Recipient_Contact__c = NULL)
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
            WHERE Id IN :oldest AND Status__c IN :UNSENT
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
                    WHERE Id = :row.Id AND Status__c IN :UNSENT
                    WITH SYSTEM_MODE
                ]
            );
        }
        FinalEmailService.sendDirect(ready);
        return oldest.size();
    }

    /** No room: copies not sent yet wait their turn, and admins are told. */
    private void hold() {
        List<Form_Recipient__c> late = [
            SELECT Id
            FROM Form_Recipient__c
            WHERE
                Status__c = :FinalEmailService.PENDING
                AND Type__c = 'Copy'
                AND Use_Default__c = TRUE
                AND Recipient_User__c = NULL
                AND Recipient_Contact__c = NULL
            WITH SYSTEM_MODE
            LIMIT 1000
        ];
        if (late.isEmpty()) {
            return;
        }
        for (Form_Recipient__c row : late) {
            row.Status__c = FinalEmailService.WAITING;
            row.Detail__c = 'Held: the org is close to its daily email limit.';
        }
        Database.update(late, false, AccessLevel.SYSTEM_MODE);
        FinalEmailService.sayHeld();
    }

    @TestVisible
    private void clean() {
        // An alert goes out within seconds. One still Pending never will: its
        // Flow stopped, or never started. Say so rather than lose it quietly.
        Datetime stuck = Datetime.now().addMinutes(-30);
        List<Form_Recipient__c> silent = [
            SELECT Id
            FROM Form_Recipient__c
            WHERE
                Status__c = :FinalEmailService.PENDING
                AND Use_Default__c = TRUE
                AND (Recipient_User__c != NULL
                OR Recipient_Contact__c != NULL)
                AND CreatedDate < :stuck
            WITH SYSTEM_MODE
            LIMIT 1000
        ];
        for (Form_Recipient__c row : silent) {
            row.Status__c = FinalEmailService.FAILED;
            row.Detail__c = 'Salesforce never sent it. Check the Form Emails - Send flow and the Default Workflow User in Setup.';
        }
        Database.update(silent, false, AccessLevel.SYSTEM_MODE);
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
        List<Form_Recipient__c> done = [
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
            LIMIT 3000
        ];
        // The Recycle Bin keeps a deleted row for 15 days: empty it first.
        for (Form_Recipient__c row : done) {
            row.Body__c = null;
            row.Body_2__c = null;
            row.Body_3__c = null;
            row.Recipient_Email__c = null;
            row.Destination_Email__c = null;
            row.Recipient_Contact__c = null;
            row.Recipient_User__c = null;
        }
        Database.update(done, false, AccessLevel.SYSTEM_MODE);
        Database.delete(done, false, AccessLevel.SYSTEM_MODE);
    }
}
