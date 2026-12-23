/**
 * The 10-minute check, started by FinalEmailRetryJob. It sends nothing itself:
 * copies held by the daily limit go back to the Flow once there is room, and
 * rows nobody needs any more are cleared.
 */
public without sharing class FinalEmailWorker implements Queueable {
    private static final Integer KEEP_DAYS = 7;
    private static final Integer MOST = 200;
    @TestVisible
    private static Integer stuckMinutes = 30;

    public void execute(QueueableContext context) {
        clean();
        release();
    }

    /** Oldest first, and no more than there is room for. */
    @TestVisible
    private void release() {
        Integer take = Math.min(MOST, FinalEmailService.room());
        if (take < 1) {
            return;
        }
        List<Form_Recipient__c> held = [
            SELECT Id
            FROM Form_Recipient__c
            WHERE Status__c = :FinalEmailService.WAITING
            WITH SYSTEM_MODE
            ORDER BY CreatedDate, Id
            LIMIT :take
        ];
        List<Id> ids = new List<Id>();
        for (Form_Recipient__c row : held) {
            row.Status__c = FinalEmailService.PENDING;
            row.Detail__c = null;
            ids.add(row.Id);
        }
        Database.update(held, true, AccessLevel.SYSTEM_MODE);
        FinalEmailService.wake(ids);
    }

    @TestVisible
    private void clean() {
        // An email goes out within seconds. One still Pending never will: the
        // Flow stopped, or never started. Say so rather than lose it quietly.
        Datetime stuck = Datetime.now().addMinutes(-stuckMinutes);
        List<Form_Recipient__c> silent = [
            SELECT Id
            FROM Form_Recipient__c
            WHERE
                Status__c = :FinalEmailService.PENDING
                AND Use_Default__c = TRUE
                AND LastModifiedDate < :stuck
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
