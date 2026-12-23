/**
 * The Flow Form_Emails_Send calls this for a copy to a plain address. The
 * Flow runs as a real user, who can read the row the template needs (a guest
 * can't). The sending itself is FinalEmailWorker's, in small rounds, so a
 * rush of submissions can't run one transaction out of queries.
 */
public without sharing class FinalEmailSendAction {
    @InvocableMethod(
        label='Send form copies to plain addresses'
        description='Starts sending Form Recipient rows that are Pending, use the default email and have no user or contact.'
    )
    public static void send(List<Id> recipientIds) {
        FinalEmailWorker worker = new FinalEmailWorker();
        worker.tidy = false;
        System.enqueueJob(worker);
    }
}
