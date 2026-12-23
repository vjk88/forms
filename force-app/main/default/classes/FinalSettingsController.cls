/**
 * FinalSettingsController - the org-wide Settings tab (finalSettings).
 *
 * Anyone with access to this class may READ the settings; only people holding
 * the custom permission Final_Manage_Settings may change them or run Test
 * connection (which makes a real, billable provider call as that person).
 * The settings live in one protected row of Final_Settings__c named 'org'.
 */
public with sharing class FinalSettingsController {
    private static final String PERM = 'Final_Manage_Settings';
    private static final String SETTINGS_NAME = 'org';
    private static final String NEED_PERMISSION = 'You need the Manage form settings permission to change this.';
    /** 255 characters of 18-character Ids and commas. */
    private static final Integer MAX_NOTICE_USERS = 13;
    private static final String BAD_PROVIDER = 'Choose a provider from the list.';
    private static final String BAD_CLASS = 'That Apex class can\'t be used. It must exist, have a public constructor with no arguments, and implement FinalAddressProvider.';
    private static final Set<String> PROVIDERS = new Set<String>{
        'None',
        'Google',
        'Custom'
    };

    /** Test seam: pretend the user can / cannot manage settings. */
    @TestVisible
    private static Boolean manageOverride;

    public class AddressSettings {
        @AuraEnabled
        public String publicPage;
        @AuraEnabled
        public Boolean shortLinks;
        @AuraEnabled
        public String provider;
        @AuraEnabled
        public String apexClass;
        @AuraEnabled
        public Boolean canManage;
    }

    public class TestResult {
        @AuraEnabled
        public Boolean ok;
        @AuraEnabled
        public Integer count;
        @AuraEnabled
        public String code;
    }

    public class UploadSettings {
        @AuraEnabled
        public Boolean enabled;
        @AuraEnabled
        public Boolean canManage;
        @AuraEnabled
        public Decimal maxFileBytes;
        @AuraEnabled
        public Decimal maxTotalBytes;
        @AuraEnabled
        public Integer maxFiles;
        @AuraEnabled
        public Integer maxEntries;
    }

    /** Admin-readable guest defaults; authenticated respondents have no default limits. */
    @AuraEnabled
    public static UploadSettings getUploadSettings() {
        if (!canManage()) {
            throw refuse(NEED_PERMISSION);
        }
        Final_Settings__c s = Final_Settings__c.getInstance(SETTINGS_NAME);
        UploadSettings r = new UploadSettings();
        r.enabled = s?.Uploads_Enabled__c == true;
        r.canManage = true;
        r.maxFileBytes = s?.Guest_Upload_Max_File_Bytes__c ?? 10485760;
        r.maxTotalBytes = s?.Guest_Upload_Max_Total_Bytes__c ?? 26214400;
        r.maxFiles = Integer.valueOf(s?.Guest_Upload_Max_Files__c ?? 5);
        r.maxEntries = Integer.valueOf(s?.Guest_Upload_Max_Entries__c ?? 20);
        return r;
    }

    /** Only the existing Manage form settings permission may change guest defaults/admission. */
    // Protected org configuration: the explicit Manage form settings permission is the write boundary.
    @AuraEnabled
    @SuppressWarnings('PMD.ApexCRUDViolation')
    public static void saveUploadSettings(
        Boolean enabled,
        Decimal maxFileBytes,
        Decimal maxTotalBytes,
        Integer maxFiles,
        Integer maxEntries
    ) {
        if (!canManage()) {
            throw refuse(NEED_PERMISSION);
        }
        if (
            maxFileBytes == null ||
            maxFileBytes <= 0 ||
            maxFileBytes.scale() > 0 ||
            maxTotalBytes == null ||
            maxTotalBytes <= 0 ||
            maxTotalBytes.scale() > 0 ||
            maxFiles == null ||
            maxFiles < 1 ||
            maxEntries == null ||
            maxEntries < 1 ||
            maxEntries < maxFiles
        ) {
            throw refuse(
                'Enter positive whole-number limits. Upload attempts must be at least the file count.'
            );
        }
        Final_Settings__c s = Final_Settings__c.getInstance(SETTINGS_NAME);
        if (s == null) {
            s = new Final_Settings__c(Name = SETTINGS_NAME);
        }
        s.Uploads_Enabled__c = enabled == true;
        s.Guest_Upload_Max_File_Bytes__c = maxFileBytes;
        s.Guest_Upload_Max_Total_Bytes__c = maxTotalBytes;
        s.Guest_Upload_Max_Files__c = maxFiles;
        s.Guest_Upload_Max_Entries__c = maxEntries;
        upsert s;
    }

    public class EmailSettings {
        @AuraEnabled
        public List<Id> noticeUserIds = new List<Id>();
        /** The verified address copies go out from; null = not chosen. */
        @AuraEnabled
        public String sender;
        /** Verified organization-wide addresses anyone here may send from. */
        @AuraEnabled
        public List<String> senders = new List<String>();
        @AuraEnabled
        public Integer waiting;
        @AuraEnabled
        public Boolean canManage;
    }

    @AuraEnabled
    public static EmailSettings getEmailSettings() {
        if (!canManage()) {
            throw refuse(NEED_PERMISSION);
        }
        Final_Settings__c s = Final_Settings__c.getInstance(SETTINGS_NAME);
        EmailSettings r = new EmailSettings();
        r.canManage = true;
        r.sender = s?.Email_Sender__c;
        r.waiting = FinalEmailService.waitingCount();
        if (String.isNotBlank(s?.Email_Notice_Users__c)) {
            for (String raw : s.Email_Notice_Users__c.split(',')) {
                r.noticeUserIds.add((Id) raw.trim());
            }
        }
        r.senders = verifiedSenders();
        return r;
    }

    // Protected org configuration: the explicit Manage form settings permission is the write boundary.
    @AuraEnabled
    @SuppressWarnings('PMD.ApexCRUDViolation')
    public static void saveEmailSettings(
        List<Id> noticeUserIds,
        String sender
    ) {
        if (!canManage()) {
            throw refuse(NEED_PERMISSION);
        }
        Set<Id> ids = new Set<Id>();
        for (
            Id userId : noticeUserIds == null ? new List<Id>() : noticeUserIds
        ) {
            if (userId == null || userId.getSObjectType() != User.SObjectType) {
                throw refuse('Choose people from the list.');
            }
            ids.add(userId);
        }
        if (ids.size() > MAX_NOTICE_USERS) {
            throw refuse('Choose up to ' + MAX_NOTICE_USERS + ' people.');
        }
        String address = String.isBlank(sender) ? null : sender.trim();
        if (address != null && !verifiedSenders().contains(address)) {
            throw refuse('Choose a verified address from the list.');
        }
        Final_Settings__c s = Final_Settings__c.getInstance(SETTINGS_NAME);
        s = s == null
            ? new Final_Settings__c(Name = SETTINGS_NAME)
            : new Final_Settings__c(Id = s.Id);
        s.Email_Sender__c = address;
        s.Email_Notice_Users__c = ids.isEmpty()
            ? null
            : String.join(new List<Id>(ids), ',');
        upsert s;
        // Someone may have stopped it by hand in Setup.
        FinalEmailRetryJob.start();
    }

    private static List<String> verifiedSenders() {
        List<String> out = new List<String>();
        for (OrgWideEmailAddress a : [
            SELECT Address
            FROM OrgWideEmailAddress
            WHERE IsVerified = TRUE AND IsAllowAllProfiles = TRUE
            WITH SYSTEM_MODE
            ORDER BY Address
            LIMIT 200
        ]) {
            out.add(a.Address);
        }
        return out;
    }

    @AuraEnabled
    public static String publicPage() {
        Final_Settings__c settings = Final_Settings__c.getInstance(
            SETTINGS_NAME
        );
        return settings?.Public_Form_Page__c;
    }

    /**
     * Saves the public form page and returns whether short links are still on.
     * The admin's "set up" tick is about one address, so a new address clears it.
     */
    @AuraEnabled
    public static Boolean savePublicPage(String pageUrl) {
        if (!canManage()) {
            throw refuse(NEED_PERMISSION);
        }
        String page = String.isBlank(pageUrl) ? null : pageUrl.trim();
        if (
            page != null &&
            (page.length() > 255 ||
            !Pattern.matches(
                '^https://[a-zA-Z0-9.-]+(?::[0-9]+)?(?:/[^?#\\\\\\s]*)?$',
                page
            ))
        ) {
            throw refuse(
                'Enter the HTTPS address of the public form page without a query string or fragment.'
            );
        }
        Final_Settings__c existing = Final_Settings__c.getInstance(
            SETTINGS_NAME
        );
        Final_Settings__c change = new Final_Settings__c(
            Name = SETTINGS_NAME,
            Public_Form_Page__c = page,
            Short_Links_Ready__c = existing?.Short_Links_Ready__c == true &&
                sameAddress(existing.Public_Form_Page__c, page)
        );
        if (existing != null)
            change.Id = existing.Id;
        upsert change;
        return change.Short_Links_Ready__c;
    }

    private static Boolean sameAddress(String a, String b) {
        return a != null && b != null && a.removeEnd('/') == b.removeEnd('/');
    }

    /**
     * The admin's word that the site's Error page hosts the guest form host,
     * so `/forms/name` links work. Off: links use `?f=name` (works everywhere).
     */
    // Protected org configuration: the explicit Manage form settings permission is the write boundary.
    @AuraEnabled
    @SuppressWarnings('PMD.ApexCRUDViolation')
    public static void saveShortLinks(Boolean ready) {
        if (!canManage()) {
            throw refuse(NEED_PERMISSION);
        }
        Final_Settings__c existing = Final_Settings__c.getInstance(
            SETTINGS_NAME
        );
        Final_Settings__c change = new Final_Settings__c(
            Name = SETTINGS_NAME,
            Short_Links_Ready__c = ready == true
        );
        if (existing != null)
            change.Id = existing.Id;
        upsert change;
    }

    private static Boolean canManage() {
        return manageOverride != null
            ? manageOverride
            : FeatureManagement.checkPermission(PERM);
    }

    private static AuraHandledException refuse(String message) {
        AuraHandledException e = new AuraHandledException(message);
        e.setMessage(message);
        return e;
    }

    @AuraEnabled
    public static AddressSettings getAddressSettings() {
        Final_Settings__c s = Final_Settings__c.getInstance(SETTINGS_NAME);
        AddressSettings r = new AddressSettings();
        r.publicPage = s?.Public_Form_Page__c;
        r.shortLinks = s?.Short_Links_Ready__c == true;
        r.provider = s == null || String.isBlank(s.Address_Provider__c)
            ? 'None'
            : s.Address_Provider__c;
        r.apexClass = s == null ? null : s.Address_Apex_Class__c;
        r.canManage = canManage();
        return r;
    }

    // Protected org configuration: the explicit Manage form settings permission is the write boundary.
    @AuraEnabled
    @SuppressWarnings('PMD.ApexCRUDViolation')
    public static void saveAddressSettings(String provider, String apexClass) {
        if (!canManage()) {
            throw refuse(NEED_PERMISSION);
        }
        if (provider == null || !PROVIDERS.contains(provider)) {
            throw refuse(BAD_PROVIDER);
        }
        String cls = null;
        if (provider == 'Custom') {
            cls = apexClass == null ? null : apexClass.trim();
            if (
                String.isBlank(cls) || !FinalAddressService.isUsableClass(cls)
            ) {
                throw refuse(BAD_CLASS);
            }
        }
        Final_Settings__c s = Final_Settings__c.getInstance(SETTINGS_NAME);
        if (s == null) {
            s = new Final_Settings__c(Name = SETTINGS_NAME);
            s.Address_Provider__c = provider;
            s.Address_Apex_Class__c = cls;
            insert s;
        } else {
            Final_Settings__c u = new Final_Settings__c(Id = s.Id);
            u.Address_Provider__c = provider;
            u.Address_Apex_Class__c = cls;
            update u;
        }
    }

    /** Never throws for a provider failure: the code comes back so the screen
     *  can explain it. */
    @AuraEnabled
    public static TestResult testAddressConnection(
        String provider,
        String apexClass
    ) {
        if (!canManage()) {
            throw refuse(NEED_PERMISSION);
        }
        TestResult r = new TestResult();
        try {
            r.count = FinalAddressService.testProvider(provider, apexClass);
            r.ok = true;
        } catch (FinalAddressService.AddressException e) {
            r.ok = false;
            r.code = e.getMessage();
        }
        return r;
    }
}
