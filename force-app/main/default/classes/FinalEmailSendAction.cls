/**
 * The Flow Form_Emails_Send calls this just before it emails a plain address.
 * It checks the 95% line and fills in our email template; the Flow's own Send
 * Email does the sending. (Send Email takes a template only when it also has
 * a User, Contact or Lead to send to, so the template is filled in here.)
 */
public without sharing class FinalEmailSendAction {
    /** Salesforce may hand the Flow many events at once, and every template
     *  costs queries. The rest get a new event and go moments later. */
    private static final Integer MOST = 25;

    public class Email {
        @InvocableVariable(label='Send it now')
        public Boolean ready = false;
        @InvocableVariable
        public String subject;
        @InvocableVariable
        public String body;
        @InvocableVariable(label='Sender type')
        public String fromType;
        @InvocableVariable(label='Sender address')
        public String fromAddress;
    }

    @InvocableMethod(
        label='Prepare a form copy for a plain address'
        description='Checks the daily email limit and fills in the email template. Not ready means it was already sent, or it waits for room.'
    )
    public static List<Email> prepare(List<Id> recipientIds) {
        // Locked, so the same copy can't go out twice.
        Map<Id, Form_Recipient__c> unsent = new Map<Id, Form_Recipient__c>(
            [
                SELECT Id
                FROM Form_Recipient__c
                WHERE
                    Id IN :recipientIds
                    AND Status__c = :FinalEmailService.PENDING
                    AND Type__c = 'Copy'
                    AND Use_Default__c = TRUE
                    AND Recipient_User__c = NULL
                    AND Recipient_Contact__c = NULL
                WITH SYSTEM_MODE
                FOR UPDATE
            ]
        );
        Integer room = FinalEmailService.room();
        String sender = senderAddress();
        Id template = templateId();
        Integer heapLine = Limits.getLimitHeapSize() / 2;
        Integer ready = 0;
        List<Form_Recipient__c> held = new List<Form_Recipient__c>();
        List<Id> later = new List<Id>();
        List<Email> emails = new List<Email>();
        for (Id recipientId : recipientIds) {
            Email mail = new Email();
            emails.add(mail);
            if (unsent.remove(recipientId) == null) {
                continue;
            }
            if (ready >= room) {
                held.add(
                    new Form_Recipient__c(
                        Id = recipientId,
                        Status__c = FinalEmailService.WAITING,
                        Detail__c = FinalEmailService.HELD
                    )
                );
            } else if (
                ready >= MOST || (ready > 0 && Limits.getHeapSize() > heapLine)
            ) {
                later.add(recipientId);
            } else {
                fill(mail, recipientId, template);
                mail.fromAddress = sender;
                mail.fromType = sender == null
                    ? 'DefaultWorkflowUser'
                    : 'OrgWideEmailAddress';
                mail.ready = true;
                ready++;
            }
        }
        if (!held.isEmpty()) {
            Database.update(held, true, AccessLevel.SYSTEM_MODE);
            FinalEmailService.sayHeld();
        }
        FinalEmailService.wake(later);
        return emails;
    }

    private static void fill(Email mail, Id recipientId, Id template) {
        // The template shows answers only to someone who can read the row.
        List<Form_Recipient__c> found = new List<Form_Recipient__c>();
        try {
            found = [
                SELECT Subject__c, Body__c, Body_2__c, Body_3__c
                FROM Form_Recipient__c
                WHERE Id = :recipientId
                WITH USER_MODE
            ];
        } catch (Exception e) {
            System.debug(LoggingLevel.WARN, 'Form emails: ' + e.getMessage());
        }
        if (!found.isEmpty()) {
            mail.subject = found[0].Subject__c;
            try {
                mail.body = Messaging.renderStoredEmailTemplate(
                        template,
                        null,
                        recipientId
                    )
                    .getHtmlBody();
            } catch (Exception e) {
                System.debug(
                    LoggingLevel.WARN,
                    'Form emails: ' + e.getMessage()
                );
            }
        }
        if (String.isNotBlank(mail.body)) {
            return;
        }
        Form_Recipient__c row = [
            SELECT Subject__c, Body__c, Body_2__c, Body_3__c
            FROM Form_Recipient__c
            WHERE Id = :recipientId
            WITH SYSTEM_MODE
        ];
        mail.subject = row.Subject__c;
        mail.body =
            '<html><body style="margin:0;padding:24px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#1d2433">' +
            text(row.Body__c) +
            text(row.Body_2__c) +
            text(row.Body_3__c) +
            '</body></html>';
    }

    private static String text(String value) {
        return value == null ? '' : value;
    }

    private static Id templateId() {
        List<EmailTemplate> found = [
            SELECT Id
            FROM EmailTemplate
            WHERE
                DeveloperName = 'Respondent_Copy'
                AND Folder.DeveloperName = 'Final_Forms'
            WITH SYSTEM_MODE
            LIMIT 1
        ];
        return found.isEmpty() ? null : found[0].Id;
    }

    /** The address picked in Settings, if it still exists. */
    private static String senderAddress() {
        Final_Settings__c s = Final_Settings__c.getInstance('org');
        if (s == null || String.isBlank(s.Email_Sender__c)) {
            return null;
        }
        List<OrgWideEmailAddress> found = [
            SELECT Address
            FROM OrgWideEmailAddress
            WHERE Address = :s.Email_Sender__c
            WITH SYSTEM_MODE
            LIMIT 1
        ];
        return found.isEmpty() ? null : found[0].Address;
    }
}
