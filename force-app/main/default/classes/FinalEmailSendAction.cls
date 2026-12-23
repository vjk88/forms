/**
 * Lets the Flow Form_Emails_Send email a plain address for a site guest. As
 * the guest, the template can't read the row, so an admin's changes to the
 * template would be lost; the Flow runs as a real user, who can.
 */
public without sharing class FinalEmailSendAction {
    @InvocableMethod(
        label='Send form copy to a plain address'
        description='Sends Form Recipient rows that are Pending, use the default email and have no user or contact.'
    )
    public static void send(List<Id> recipientIds) {
        FinalEmailService.sendDirect(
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
                    Id IN :recipientIds
                    AND Type__c = 'Copy'
                    AND Use_Default__c = TRUE
                    AND Status__c = :FinalEmailService.PENDING
                    AND Recipient_User__c = NULL
                    AND Recipient_Contact__c = NULL
                WITH SYSTEM_MODE
            ]
        );
    }
}
