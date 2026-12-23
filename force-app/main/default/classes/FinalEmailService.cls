/**
 * FinalEmailService - the emails a submission causes (IMPL_PLAN_FORM_EMAILS):
 * an alert to the form's team, and the copy a respondent asked for.
 *
 * Each email is one Form_Recipient__c row. A User or a Contact gets it from an
 * email alert, sent by the Flow Form_Emails_Send as the default workflow user
 * (Salesforce refuses an alert that a site guest triggers). A plain address
 * gets it from Apex, here. There is no backup route: a refused send is marked
 * Failed and stays that way.
 *
 * Nothing here may cost a respondent their answers. The match is caught, and
 * the writing and sending happen in a background job AFTER the save, so even
 * an error Apex cannot catch only loses the email.
 *
 * `without sharing` and system mode: a guest submits, and a guest can read or
 * write none of this. What is written is decided by the published spec; the
 * browser supplies the answers and one yes/no.
 */
public without sharing class FinalEmailService {
    public static final String PENDING = 'Pending';
    public static final String WAITING = 'Waiting';
    public static final String SENT = 'Sent';
    public static final String SKIPPED = 'Skipped';
    public static final String FAILED = 'Failed';
    public static final Integer MAX_TEAM = 25;
    /** The last 5% of the org's Apex emails stays for the customer's own. */
    private static final Decimal CEILING = 0.95;
    private static final Integer BODY_PARTS = 3;

    /** Test seams: the org's real email numbers can't be set from a test. */
    @TestVisible
    private static Integer testUsed;
    @TestVisible
    private static Integer testMax;
    @TestVisible
    private static Boolean testFailLookup = false;
    @TestVisible
    private static String testSendError;

    // ------------------------------------------------------------- settings

    /** spec.settings.emails, read defensively. */
    public class Settings {
        public List<Id> team = new List<Id>();
        public Boolean copy = false;
        /** The email question, only while it can really hold an address. */
        public Map<String, Object> question;
        public Boolean salesforceFirst = false;
        public Boolean useDefault = true;
    }

    public static Settings settingsOf(Map<String, Object> spec) {
        Settings out = new Settings();
        Map<String, Object> all = asMap(
            spec == null ? null : spec.get('settings')
        );
        Map<String, Object> emails = asMap(
            all == null ? null : all.get('emails')
        );
        if (emails == null) {
            return out;
        }
        for (Object o : asList(emails.get('team'))) {
            Id userId = idOrNull(o);
            if (
                userId != null &&
                userId.getSObjectType() == User.SObjectType &&
                !out.team.contains(userId) &&
                out.team.size() < MAX_TEAM
            ) {
                out.team.add(userId);
            }
        }
        Map<String, Object> copy = asMap(emails.get('copy'));
        if (copy == null || copy.get('enabled') != true) {
            return out;
        }
        out.copy = true;
        out.salesforceFirst = copy.get('destination') == 'salesforce';
        out.useDefault = copy.get('useDefault') != false;
        for (Map<String, Object> el : emailQuestions(spec)) {
            if (el.get('id') == copy.get('elementId')) {
                out.question = el;
            }
        }
        return out;
    }

    /** Email questions outside repeating sections: the ones a copy can use. */
    public static List<Map<String, Object>> emailQuestions(
        Map<String, Object> spec
    ) {
        List<Map<String, Object>> out = new List<Map<String, Object>>();
        for (Object p : asList(spec.get('pages'))) {
            Map<String, Object> page = asMap(p);
            for (
                Object s : asList(page == null ? null : page.get('sections'))
            ) {
                Map<String, Object> sec = asMap(s);
                if (sec == null || asMap(sec.get('repeat')) != null) {
                    continue;
                }
                for (Object e : asList(sec.get('elements'))) {
                    Map<String, Object> el = asMap(e);
                    if (
                        el != null &&
                        el.get('type') == 'field' &&
                        FinalSubmitService.answerTypeOf(el) == 'Email'
                    ) {
                        out.add(el);
                    }
                }
            }
        }
        return out;
    }

    // --------------------------------------------------- who is responding

    public class Match {
        public Id contactId;
        public String contactEmail;
        /** True when it came from their personal link, not a guess. */
        public Boolean fromLink = false;
        /** Why the lookup failed, for the row's Detail. */
        public String problem;
    }

    /**
     * The Contact who is responding, matched once, before the save. First
     * match wins: their personal link, their login, then the oldest Contact
     * with the email they entered. Null when the form offers no copies.
     * Never throws: a failed lookup still leaves an address to send to.
     */
    public static Match matchRespondent(
        Map<String, Object> spec,
        Map<String, Object> payload,
        Id linkRecordId
    ) {
        Match found = new Match();
        try {
            Settings settings = settingsOf(spec);
            if (!settings.copy) {
                return null;
            }
            if (testFailLookup) {
                throw new QueryException('Injected lookup failure.');
            }
            List<Contact> hits = new List<Contact>();
            if (
                linkRecordId != null &&
                linkRecordId.getSObjectType() == Contact.SObjectType
            ) {
                hits = contactById(linkRecordId);
                found.fromLink = !hits.isEmpty();
            }
            if (hits.isEmpty() && signedIn()) {
                Id own = ownContactId();
                hits = own == null ? hits : contactById(own);
            }
            String typed = typedEmail(settings, payload);
            if (hits.isEmpty() && typed != null) {
                hits = [
                    SELECT Id, Email
                    FROM Contact
                    WHERE Email = :typed
                    WITH SYSTEM_MODE
                    ORDER BY CreatedDate, Id
                    LIMIT 1
                ];
            }
            if (!hits.isEmpty()) {
                found.contactId = hits[0].Id;
                found.contactEmail = hits[0].Email;
            }
        } catch (Exception e) {
            found.problem = 'Contact lookup failed: ' + e.getMessage();
        }
        return found;
    }

    private static List<Contact> contactById(Id contactId) {
        return [
            SELECT Id, Email
            FROM Contact
            WHERE Id = :contactId
            WITH SYSTEM_MODE
            LIMIT 1
        ];
    }

    /** User.ContactId exists only in orgs with sites, so it's read by name. */
    private static Id ownContactId() {
        if (!Schema.SObjectType.User.fields.getMap().containsKey('contactid')) {
            return null;
        }
        List<SObject> me = Database.queryWithBinds(
            'SELECT ContactId FROM User WHERE Id = :me',
            new Map<String, Object>{ 'me' => UserInfo.getUserId() },
            AccessLevel.SYSTEM_MODE
        );
        return me.isEmpty() ? null : (Id) me[0].get('ContactId');
    }

    private static Boolean signedIn() {
        return UserInfo.getUserType() != 'Guest';
    }

    /** What they typed in the chosen question, if it is an address. The form
     *  never sends a hidden question's answer, so this one was on screen. */
    private static String typedEmail(
        Settings settings,
        Map<String, Object> payload
    ) {
        Map<String, Object> answers = asMap(payload.get('answers'));
        if (settings.question == null || answers == null) {
            return null;
        }
        Object value = answers.get((String) settings.question.get('id'));
        String typed = value instanceof String ? ((String) value).trim() : null;
        return typed != null &&
            typed.length() <= 80 &&
            Pattern.matches(
                '[^@\\s,;<>"]+@[^@\\s,;<>"]+\\.[^@\\s,;<>"]+',
                typed
            )
            ? typed
            : null;
    }

    // ------------------------------------------------------- after the save

    /**
     * Call once a NEW submission is safely saved. Queues the emails, if any.
     * Does nothing for edits, refusals and repeats of a saved attempt. Never
     * throws.
     */
    public static void afterSave(
        Id formId,
        Id versionId,
        Map<String, Object> spec,
        Map<String, Object> payload,
        FinalSubmitService.SubmitOutcome outcome,
        Id linkRecordId
    ) {
        try {
            Map<String, Object> meta = asMap(payload.get('meta'));
            if (
                outcome == null ||
                outcome.recordId == null ||
                outcome.replayed ||
                (outcome.errors != null && !outcome.errors.isEmpty()) ||
                (meta != null &&
                meta.get('existingRecordId') != null)
            ) {
                return;
            }
            Settings settings = settingsOf(spec);
            Boolean wantsCopy =
                settings.copy &&
                meta != null &&
                meta.get('emailCopy') == true;
            if (settings.team.isEmpty() && !wantsCopy) {
                return;
            }
            FinalEmailJob job = new FinalEmailJob();
            job.formId = formId;
            job.versionId = versionId;
            job.recordId = outcome.recordId;
            job.wantsCopy = wantsCopy;
            // A regular Form has no answer record to stamp, so it asks here.
            job.respondent = outcome.respondent != null || !wantsCopy
                ? outcome.respondent
                : matchRespondent(spec, payload, linkRecordId);
            job.files = fileNames(payload);
            // Never carry the files themselves into the job.
            Map<String, Object> light = new Map<String, Object>(payload);
            light.remove('files');
            light.remove('fileRefs');
            job.payloadJson = JSON.serialize(light);
            // Never at the submission's cost: with no background room left,
            // the email is what gives way.
            System.OrgLimit daily = OrgLimits.getMap()
                .get('DailyAsyncApexExecutions');
            if (
                Limits.getQueueableJobs() < Limits.getLimitQueueableJobs() &&
                (daily == null ||
                daily.getValue() < daily.getLimit())
            ) {
                System.enqueueJob(job);
            } else {
                System.debug(
                    LoggingLevel.ERROR,
                    'Form emails: no background jobs left today.'
                );
            }
        } catch (Exception e) {
            // The answers are saved. An email problem is never theirs.
            System.debug(LoggingLevel.ERROR, 'Form emails: ' + e.getMessage());
        }
    }

    private static List<Object> fileNames(Map<String, Object> payload) {
        List<Object> out = FinalUploadFinalizeService.keptNames();
        for (Object o : asList(payload.get('files'))) {
            Map<String, Object> f = asMap(o);
            if (f != null) {
                out.add(
                    new Map<String, Object>{
                        'elementId' => f.get('elementId'),
                        'name' => f.get('name')
                    }
                );
            }
        }
        return out;
    }

    // ------------------------------------------------- rows and the sending

    /** Creates the rows (the Flow sends the alerts) and the direct emails. */
    public static void deliver(FinalEmailJob job) {
        List<Form_Version__c> versions = [
            SELECT
                Id,
                Form__r.Name,
                Spec_JSON__c,
                Spec_JSON_2__c,
                Spec_JSON_3__c
            FROM Form_Version__c
            WHERE Id = :job.versionId
            WITH SYSTEM_MODE
        ];
        if (versions.isEmpty()) {
            return;
        }
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            FinalSpecStore.read(versions[0])
        );
        Map<String, Object> payload = (Map<String, Object>) JSON.deserializeUntyped(
            job.payloadJson
        );
        Settings settings = settingsOf(spec);
        Map<String, Object> calculated = new Map<String, Object>();
        Map<String, FinalFormulaService.Result> results = FinalSubmitService.calculatedResults(
            spec,
            payload
        );
        for (String id : results.keySet()) {
            calculated.put(id, results.get(id));
        }

        List<Form_Recipient__c> rows = new List<Form_Recipient__c>();
        if (!settings.team.isEmpty()) {
            rows.addAll(
                teamRows(
                    job,
                    settings,
                    versions[0].Form__r.Name,
                    FinalAnswerText.html(
                        FinalAnswerText.build(
                            spec,
                            null,
                            payload,
                            job.files,
                            calculated,
                            false
                        )
                    ),
                    FinalSubmitService.isAnonymous(spec)
                )
            );
        }
        Form_Recipient__c copy = job.wantsCopy && settings.copy
            ? copyRow(
                  job,
                  settings,
                  spec,
                  payload,
                  calculated,
                  versions[0].Form__r.Name
              )
            : null;
        if (copy != null) {
            rows.add(copy);
        }
        if (rows.isEmpty()) {
            return;
        }
        save(rows);
        if (copy != null && copy.Id != null && copy.Status__c == WAITING) {
            sayHeld();
        }
    }

    /** Saves the rows and hands them to the Flow. One Salesforce refuses (a
     *  customer's validation rule, say) is noted as Failed, not lost. */
    @TestVisible
    private static void save(List<Form_Recipient__c> rows) {
        List<Form_Recipient__c> refused = new List<Form_Recipient__c>();
        List<Database.SaveResult> results = Database.insert(
            rows,
            false,
            AccessLevel.SYSTEM_MODE
        );
        for (Integer i = 0; i < results.size(); i++) {
            if (!results[i].isSuccess()) {
                refused.add(
                    new Form_Recipient__c(
                        Type__c = rows[i].Type__c,
                        Use_Default__c = true,
                        Status__c = FAILED,
                        Detail__c = ('Couldn’t be saved: ' +
                            results[i].getErrors()[0].getMessage())
                            .abbreviate(255)
                    )
                );
            }
        }
        if (!refused.isEmpty()) {
            Database.insert(refused, false, AccessLevel.SYSTEM_MODE);
        }
        announce(rows);
    }

    /** Hands saved rows to the Flow: alerts, and copies to a plain address
     *  (see FinalEmailSendAction). */
    private static void announce(List<Form_Recipient__c> rows) {
        List<Form_Email_Ready__e> events = new List<Form_Email_Ready__e>();
        for (Form_Recipient__c row : rows) {
            if (
                row.Id != null &&
                row.Use_Default__c &&
                row.Status__c == PENDING
            ) {
                events.add(new Form_Email_Ready__e(Recipient_Id__c = row.Id));
            }
        }
        if (!events.isEmpty()) {
            for (Database.SaveResult r : EventBus.publish(events)) {
                if (!r.isSuccess()) {
                    // FinalEmailWorker marks its row Failed, so it's seen
                    System.debug(LoggingLevel.ERROR, r.getErrors());
                }
            }
        }
    }

    private static Boolean isDirect(Form_Recipient__c row) {
        return row.Use_Default__c &&
            row.Status__c == PENDING &&
            row.Recipient_User__c == null &&
            row.Recipient_Contact__c == null;
    }

    private static List<Form_Recipient__c> teamRows(
        FinalEmailJob job,
        Settings settings,
        String formName,
        String answersHtml,
        Boolean anonymous
    ) {
        Map<Id, User> users = new Map<Id, User>(
            [
                SELECT Id, Name, Email, IsActive
                FROM User
                WHERE Id IN :settings.team
                WITH SYSTEM_MODE
            ]
        );
        String who = signedIn() && !anonymous
            ? 'Sent by ' + FinalAnswerText.esc(UserInfo.getName()) + '. '
            : '';
        String link =
            Url.getOrgDomainUrl().toExternalForm() +
            '/' +
            job.recordId;
        List<Form_Recipient__c> out = new List<Form_Recipient__c>();
        for (Id userId : settings.team) {
            User u = users.get(userId);
            Form_Recipient__c row = new Form_Recipient__c(
                Type__c = 'Team',
                Form__c = job.formId,
                Related_Record_Id__c = job.recordId,
                Record_Link__c = link,
                Use_Default__c = true,
                Status__c = PENDING,
                Subject__c = ('New response to ' + formName).abbreviate(255)
            );
            writeBody(
                row,
                heading('New response to ' + formName, who) + answersHtml
            );
            if (u == null || !u.IsActive || String.isBlank(u.Email)) {
                row.Status__c = SKIPPED;
                row.Detail__c = u == null
                    ? 'This person’s user no longer exists.'
                    : u.Name + ' is not an active user.';
            } else {
                row.Recipient_User__c = userId;
                row.Destination_Email__c = u.Email;
            }
            out.add(row);
        }
        return out;
    }

    private static Form_Recipient__c copyRow(
        FinalEmailJob job,
        Settings settings,
        Map<String, Object> spec,
        Map<String, Object> payload,
        Map<String, Object> calculated,
        String formName
    ) {
        Match m = job.respondent == null ? new Match() : job.respondent;
        String typed = typedEmail(settings, payload);
        String own = signedIn() ? UserInfo.getUserEmail() : null;
        String onFile = own != null
            ? own
            : (m.fromLink ? m.contactEmail : null);
        String destination = settings.salesforceFirst
            ? (String.isNotBlank(onFile) ? onFile : typed)
            : (typed != null ? typed : own);
        if (String.isBlank(destination)) {
            return null; // the box needs an address; without one, no opt-in
        }
        Map<String, Object> meta = asMap(payload.get('meta'));
        String lang = FinalSpecLanguage.stored(
            spec,
            meta == null ? null : (String) meta.get('lang')
        );
        Map<String, String> words = FinalGuestController.translatedLabels(
            lang,
            new List<String>{ 'Final_Run_EmailSubject', 'Final_Run_EmailIntro' }
        );
        String subject = (words.containsKey('Final_Run_EmailSubject')
                ? words.get('Final_Run_EmailSubject')
                : System.Label.Final_Run_EmailSubject)
            .replace('{0}', publicName(spec, lang, formName));
        Form_Recipient__c row = new Form_Recipient__c(
            Type__c = 'Copy',
            Form__c = job.formId,
            // An anonymous response isn't named here. The row still holds the
            // address beside the answers until it is deleted.
            Related_Record_Id__c = FinalSubmitService.isAnonymous(spec)
                ? null
                : String.valueOf(job.recordId),
            Recipient_Email__c = typed,
            Destination_Email__c = destination,
            Language__c = lang,
            Use_Default__c = settings.useDefault,
            Status__c = PENDING,
            Detail__c = m.problem == null ? null : m.problem.abbreviate(255),
            Subject__c = subject.abbreviate(255)
        );
        if (own != null && destination.equalsIgnoreCase(own)) {
            row.Recipient_User__c = UserInfo.getUserId();
        } else if (
            m.contactId != null &&
            m.contactEmail != null &&
            destination.equalsIgnoreCase(m.contactEmail.trim())
        ) {
            row.Recipient_Contact__c = m.contactId;
        }
        Boolean fits = writeBody(
            row,
            heading(
                subject,
                FinalAnswerText.esc(
                    words.containsKey('Final_Run_EmailIntro')
                        ? words.get('Final_Run_EmailIntro')
                        : System.Label.Final_Run_EmailIntro
                )
            ) +
            FinalAnswerText.html(
                FinalAnswerText.build(
                    spec,
                    lang,
                    payload,
                    job.files,
                    calculated,
                    true
                )
            )
        );
        if (fits && isDirect(row) && room() < 1) {
            row.Status__c = WAITING;
            row.Detail__c = 'Held: the org is close to its daily email limit.';
        }
        return row;
    }

    /** The form's title as respondents see it, else its Studio name. */
    private static String publicName(
        Map<String, Object> spec,
        String lang,
        String formName
    ) {
        Map<String, Object> header = asMap(spec.get('header'));
        Object title = header == null ? null : header.get('title');
        String shown = FinalSpecLanguage.text(
            spec,
            lang,
            'header.title',
            title instanceof String ? (String) title : null
        );
        shown = shown == null
            ? ''
            : shown.stripHtmlTags().unescapeHtml4().normalizeSpace();
        return shown == '' ? formName : shown;
    }

    private static String heading(String title, String introHtml) {
        return '<h1 style="margin:0 0 8px;font-size:20px">' +
            FinalAnswerText.esc(title) +
            '</h1>' +
            (introHtml == ''
                ? ''
                : '<p style="margin:0 0 20px">' + introHtml + '</p>');
    }

    /**
     * Spreads the body over the three fields, read back to back. All or
     * nothing: one that won't fit fails the row rather than sending part.
     */
    @TestVisible
    private static Boolean writeBody(Form_Recipient__c row, String html) {
        List<String> parts = new List<String>();
        Integer at = 0;
        while (at < html.length() && parts.size() < BODY_PARTS) {
            Integer cut = cutAt(html, at);
            parts.add(html.substring(at, cut));
            at = cut;
        }
        if (at < html.length()) {
            row.Status__c = FAILED;
            row.Detail__c = 'The answers are too long to email.';
            return false;
        }
        row.Body__c = parts.size() > 0 ? parts[0] : null;
        row.Body_2__c = parts.size() > 1 ? parts[1] : null;
        row.Body_3__c = parts.size() > 2 ? parts[2] : null;
        return true;
    }

    /** Never inside an emoji, and never beside a space: Salesforce trims the
     *  ends of a stored text, which would glue two words together. */
    private static Integer cutAt(String s, Integer start) {
        Integer cut = Math.min(s.length(), start + FinalSpecStore.PART);
        Integer floor = Math.max(start + 1, cut - 1000);
        while (
            cut < s.length() &&
            cut > floor &&
            ((s.charAt(cut - 1) >= 55296 &&
            s.charAt(cut - 1) <= 56319) ||
            s.substring(cut - 1, cut).isWhitespace() ||
            s.substring(cut, cut + 1).isWhitespace())
        ) {
            cut--;
        }
        return cut;
    }

    // ---------------------------------------------------- the daily ceiling

    /** How many more Apex emails we may send now, under the 95% ceiling. */
    public static Integer room() {
        Integer used = testUsed;
        Integer max = testMax;
        if (used == null || max == null) {
            System.OrgLimit single = OrgLimits.getMap().get('SingleEmail');
            used = single.getValue();
            max = single.getLimit();
        }
        // 95% used is the line: at it or past it, nothing more goes.
        Integer line = (Integer) (max * CEILING)
            .round(System.RoundingMode.CEILING);
        return Math.max(0, line - used);
    }

    // --------------------------------------------------------- plain address

    /** Sends these rows' own subject and body to their address, and records
     *  the outcome. Salesforce sends only if this transaction commits, so a
     *  row marked Sent and its email always go together. */
    public static void sendDirect(List<Form_Recipient__c> rows) {
        if (rows.isEmpty()) {
            return;
        }
        Id fromId = senderId();
        Id layoutId = templateId('Respondent_Copy');
        Set<Id> readable = readableRows(rows);
        List<Messaging.SingleEmailMessage> mails = new List<Messaging.SingleEmailMessage>();
        for (Form_Recipient__c row : rows) {
            Messaging.SingleEmailMessage mail = new Messaging.SingleEmailMessage();
            mail.setToAddresses(new List<String>{ row.Destination_Email__c });
            mail.setSubject(row.Subject__c);
            mail.setHtmlBody(
                rendered(row, layoutId, readable.contains(row.Id))
            );
            mail.setSaveAsActivity(false);
            if (fromId != null) {
                mail.setOrgWideEmailAddressId(fromId);
            }
            mails.add(mail);
        }
        List<String> problems = new List<String>();
        try {
            if (testSendError != null) {
                throw new EmailException(testSendError);
            }
            for (
                Messaging.SendEmailResult r : Messaging.sendEmail(mails, false)
            ) {
                problems.add(
                    r.isSuccess() ? null : r.getErrors()[0].getMessage()
                );
            }
        } catch (Exception e) {
            problems.clear();
            for (Integer i = 0; i < rows.size(); i++) {
                problems.add(e.getMessage());
            }
        }
        List<Form_Recipient__c> updates = new List<Form_Recipient__c>();
        for (Integer i = 0; i < rows.size(); i++) {
            Form_Recipient__c change = new Form_Recipient__c(
                Id = rows[i].Id,
                Status__c = problems[i] == null ? SENT : FAILED
            );
            if (problems[i] != null) {
                change.Detail__c = problems[i].abbreviate(255);
            }
            updates.add(change);
        }
        Database.update(updates, true, AccessLevel.SYSTEM_MODE);
    }

    /** Through the same template the alerts use, so an admin's edits to it
     *  reach everyone; the bare answers if it can't be rendered. */
    private static String rendered(
        Form_Recipient__c row,
        Id templateId,
        Boolean readable
    ) {
        String body =
            blankIfNull(row.Body__c) +
            blankIfNull(row.Body_2__c) +
            blankIfNull(row.Body_3__c);
        try {
            String html = Messaging.renderStoredEmailTemplate(
                    templateId,
                    null,
                    row.Id
                )
                .getHtmlBody();
            // someone who can't read the row gets a template with no answers
            if (readable && String.isNotBlank(html)) {
                return html;
            }
        } catch (Exception e) {
            System.debug(LoggingLevel.WARN, 'Form emails: ' + e.getMessage());
        }
        return '<html><body style="margin:0;padding:24px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#1d2433">' +
            body +
            '</body></html>';
    }

    /** The rows this user could open: the template merges only those. */
    private static Set<Id> readableRows(List<Form_Recipient__c> rows) {
        try {
            return new Map<Id, Form_Recipient__c>(
                    [
                        SELECT Id, Body__c, Body_2__c, Body_3__c
                        FROM Form_Recipient__c
                        WHERE Id IN :rows
                        WITH USER_MODE
                    ]
                )
                .keySet();
        } catch (Exception e) {
            return new Set<Id>();
        }
    }

    private static Id templateId(String name) {
        List<EmailTemplate> found = [
            SELECT Id
            FROM EmailTemplate
            WHERE DeveloperName = :name AND Folder.DeveloperName = 'Final_Forms'
            WITH SYSTEM_MODE
            LIMIT 1
        ];
        return found.isEmpty() ? null : found[0].Id;
    }

    /** The verified address chosen in Settings, while it still exists. */
    private static Id senderId() {
        Final_Settings__c s = Final_Settings__c.getInstance('org');
        if (s == null || String.isBlank(s.Email_Sender__c)) {
            return null;
        }
        List<OrgWideEmailAddress> found = [
            SELECT Id
            FROM OrgWideEmailAddress
            WHERE Address = :s.Email_Sender__c
            WITH SYSTEM_MODE
            LIMIT 1
        ];
        return found.isEmpty() ? null : found[0].Id;
    }

    // ---------------------------------------------------- telling the admins

    /**
     * The first copy held today tells the people picked in Settings. It goes
     * by email alert, which still works while Apex emails are held. The
     * settings row is locked, so two submits at once send one notice.
     */
    public static void sayHeld() {
        try {
            tellAdmins();
        } catch (Exception e) {
            // The notice must never cost anyone their email.
            System.debug(LoggingLevel.ERROR, 'Form emails: ' + e.getMessage());
        }
    }

    private static void tellAdmins() {
        Final_Settings__c peek = Final_Settings__c.getInstance('org');
        if (
            peek == null ||
            String.isBlank(peek.Email_Notice_Users__c) ||
            peek.Email_Notice_Sent_On__c == System.today()
        ) {
            return; // nothing to say, so no lock to wait for
        }
        List<Final_Settings__c> locked = [
            SELECT Id, Email_Notice_Users__c, Email_Notice_Sent_On__c
            FROM Final_Settings__c
            WHERE Name = 'org'
            WITH SYSTEM_MODE
            FOR UPDATE
        ];
        if (
            locked.isEmpty() ||
            String.isBlank(locked[0].Email_Notice_Users__c) ||
            locked[0].Email_Notice_Sent_On__c == System.today()
        ) {
            return;
        }
        List<Id> ids = new List<Id>();
        for (String raw : locked[0].Email_Notice_Users__c.split(',')) {
            Id userId = idOrNull(raw.trim());
            if (userId != null) {
                ids.add(userId);
            }
        }
        Integer held = waitingCount();
        String subject = 'Form response copies are being held';
        String body =
            heading(subject, '') +
            '<p style="margin:0 0 14px">Your org has used 95% of its daily Apex emails, so ' +
            (held == 1 ? '1 response copy is' : held + ' response copies are') +
            ' waiting. We keep the last 5% for your other emails.</p>' +
            '<p style="margin:0">You don’t need to do anything. We check every 10 minutes and send them once there is room.</p>';
        List<Form_Recipient__c> rows = new List<Form_Recipient__c>();
        for (User u : [
            SELECT Id, Email
            FROM User
            WHERE Id IN :ids AND IsActive = TRUE
            WITH SYSTEM_MODE
        ]) {
            rows.add(
                new Form_Recipient__c(
                    Type__c = 'Notice',
                    Recipient_User__c = u.Id,
                    Destination_Email__c = u.Email,
                    Use_Default__c = true,
                    Status__c = PENDING,
                    Subject__c = subject,
                    Body__c = body
                )
            );
        }
        if (rows.isEmpty()) {
            return;
        }
        save(rows);
        locked[0].Email_Notice_Sent_On__c = System.today();
        Database.update(locked, true, AccessLevel.SYSTEM_MODE);
    }

    /** Emails that failed in the last day, newest first. */
    public static List<Form_Recipient__c> recentFailures() {
        Datetime since = Datetime.now().addDays(-1);
        return [
            SELECT Id, Detail__c
            FROM Form_Recipient__c
            WHERE Status__c = :FAILED AND LastModifiedDate >= :since
            WITH SYSTEM_MODE
            ORDER BY LastModifiedDate DESC
            LIMIT 1000
        ];
    }

    public static Integer waitingCount() {
        return [
            SELECT COUNT()
            FROM Form_Recipient__c
            WHERE Status__c = :WAITING
            WITH SYSTEM_MODE
            LIMIT 10000
        ];
    }

    // -------------------------------------------------------------- helpers

    private static String blankIfNull(String s) {
        return s == null ? '' : s;
    }

    private static Id idOrNull(Object raw) {
        try {
            return raw instanceof String ? Id.valueOf((String) raw) : null;
        } catch (Exception e) {
            return null;
        }
    }

    private static Map<String, Object> asMap(Object v) {
        return v instanceof Map<String, Object>
            ? (Map<String, Object>) v
            : null;
    }

    private static List<Object> asList(Object v) {
        return v instanceof List<Object>
            ? (List<Object>) v
            : new List<Object>();
    }
}
