/**
 * Every 10 minutes: starts FinalEmailWorker, which hands copies held by the
 * daily limit back to the Flow and clears old rows.
 *
 * Salesforce can't schedule "every 10 minutes", so each run books the next.
 * It is booked BEFORE any work, so a bad run never ends the chain. The name
 * is fixed: Salesforce refuses a second job with the same name, so there is
 * only ever one, whoever starts it.
 *
 * Kept thin on purpose, and the worker is named by text: Salesforce blocks
 * deploying any class a booked job is built from.
 */
public with sharing class FinalEmailRetryJob implements Schedulable {
    public static final String NAME = 'Form emails: send held copies';
    private static final Integer MINUTES = 10;

    public void execute(SchedulableContext context) {
        if (context != null) {
            System.abortJob(context.getTriggerId());
        }
        book();
        try {
            System.enqueueJob(
                (Queueable) Type.forName('FinalEmailWorker').newInstance()
            );
        } catch (Exception e) {
            // An error here would undo the booking above and end the chain.
            System.debug(LoggingLevel.ERROR, 'Form emails: ' + e.getMessage());
        }
    }

    /** Starts the job if it isn't running. Never throws. */
    public static void start() {
        try {
            List<CronTrigger> booked = [
                SELECT Id, NextFireTime
                FROM CronTrigger
                WHERE CronJobDetail.Name = :NAME
                WITH SYSTEM_MODE
            ];
            for (CronTrigger t : booked) {
                // One long past its time is dead (its user was deactivated, say).
                if (
                    t.NextFireTime != null &&
                    t.NextFireTime > Datetime.now().addMinutes(-30)
                ) {
                    return;
                }
                System.abortJob(t.Id); // finished without booking the next
            }
            book();
        } catch (Exception e) {
            // Already booked by someone else, or no scheduling room. Copies
            // still go out as they're submitted; only held ones would wait.
            System.debug(LoggingLevel.WARN, 'Form emails: ' + e.getMessage());
        }
    }

    private static void book() {
        System.schedule(
            NAME,
            Datetime.now().addMinutes(MINUTES).format('s m H d M \'?\' yyyy'),
            new FinalEmailRetryJob()
        );
    }
}
