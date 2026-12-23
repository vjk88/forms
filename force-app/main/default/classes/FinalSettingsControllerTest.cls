@IsTest
private class FinalSettingsControllerTest {
    private static List<FinalAddress.Suggestion> canned = new List<FinalAddress.Suggestion>();
    private static Integer failStatus;

    public class FakeProvider implements FinalAddressProvider {
        public List<FinalAddress.Suggestion> suggest(FinalAddress.Query q) {
            if (failStatus != null) {
                throw FinalAddress.failed(failStatus);
            }
            return canned;
        }

        public FinalAddress.Result details(String id, String sessionToken) {
            return new FinalAddress.Result();
        }
    }

    public class NotAProvider {
    }

    private static FinalAddress.Suggestion sug(String id) {
        FinalAddress.Suggestion s = new FinalAddress.Suggestion();
        s.id = id;
        s.title = id;
        return s;
    }

    private static String saveError(String provider, String cls) {
        try {
            FinalSettingsController.saveAddressSettings(provider, cls);
        } catch (AuraHandledException e) {
            return e.getMessage();
        }
        return 'NONE';
    }

    @IsTest
    static void getWithNoRowIsNone() {
        FinalSettingsController.manageOverride = true;
        FinalSettingsController.AddressSettings s = FinalSettingsController.getAddressSettings();
        Assert.areEqual('None', s.provider);
        Assert.isNull(s.apexClass);
        Assert.isTrue(s.canManage);
        FinalSettingsController.manageOverride = false;
        Assert.isFalse(FinalSettingsController.getAddressSettings().canManage);
    }

    @IsTest
    static void saveGoogleThenGet() {
        FinalSettingsController.manageOverride = true;
        FinalSettingsController.saveAddressSettings('Google', 'ignored');
        FinalSettingsController.AddressSettings s = FinalSettingsController.getAddressSettings();
        Assert.areEqual('Google', s.provider);
        Assert.isNull(s.apexClass);
    }

    @IsTest
    static void savesPublicPageAlongsideAddressSettings() {
        FinalSettingsController.manageOverride = true;
        FinalSettingsController.saveAddressSettings('Google', null);

        Test.startTest();
        FinalSettingsController.savePublicPage(
            ' https://example.com/site/forms '
        );
        Test.stopTest();

        FinalSettingsController.AddressSettings settings = FinalSettingsController.getAddressSettings();
        Assert.areEqual(
            'https://example.com/site/forms',
            settings.publicPage,
            'Settings returns the trimmed public page.'
        );
        Assert.areEqual(
            'Google',
            settings.provider,
            'Saving the public page preserves the address provider.'
        );
    }

    @IsTest
    static void rejectsPublicPageWithQueryString() {
        FinalSettingsController.manageOverride = true;

        Test.startTest();
        try {
            FinalSettingsController.savePublicPage(
                'https://example.com/forms?c__formId=old'
            );
            Assert.fail(
                'A public page with an existing form query must be refused.'
            );
        } catch (AuraHandledException e) {
            Assert.isTrue(
                e.getMessage().contains('without a query string'),
                'Explain how to enter a reusable page address.'
            );
        }
        Test.stopTest();

        Assert.isNull(
            FinalSettingsController.publicPage(),
            'A refused URL must not be stored.'
        );
    }

    @IsTest
    static void refusesPublicPageUpdateWithoutManagePermission() {
        FinalSettingsController.manageOverride = false;

        Test.startTest();
        try {
            FinalSettingsController.savePublicPage('https://example.com/forms');
            Assert.fail(
                'Saving the public address requires manage permission.'
            );
        } catch (AuraHandledException e) {
            Assert.isNotNull(
                e.getMessage(),
                'Return an actionable settings permission error.'
            );
        }
        Test.stopTest();

        Assert.isNull(
            FinalSettingsController.publicPage(),
            'The unauthorized setting must not be stored.'
        );
    }

    @IsTest
    static void saveCustomNeedsAUsableClass() {
        FinalSettingsController.manageOverride = true;
        String msg = 'That Apex class can\'t be used. It must exist, have a public constructor with no arguments, and implement FinalAddressProvider.';
        Assert.areEqual(msg, saveError('Custom', 'NoSuchClassAnywhere'));
        Assert.areEqual(msg, saveError('Custom', '  '));
        Assert.areEqual(msg, saveError('Custom', null));
        Assert.areEqual(
            msg,
            saveError('Custom', 'FinalSettingsControllerTest.NotAProvider')
        );
        Assert.areEqual(0, [SELECT COUNT() FROM Final_Settings__c]);
    }

    @IsTest
    static void saveCustomWithRealClassStoresItTrimmed() {
        FinalSettingsController.manageOverride = true;
        FinalSettingsController.saveAddressSettings(
            'Custom',
            ' FinalSettingsControllerTest.FakeProvider '
        );
        FinalSettingsController.AddressSettings s = FinalSettingsController.getAddressSettings();
        Assert.areEqual('Custom', s.provider);
        Assert.areEqual(
            'FinalSettingsControllerTest.FakeProvider',
            s.apexClass
        );
    }

    @IsTest
    static void savingTwiceUpdatesTheSameRow() {
        FinalSettingsController.manageOverride = true;
        FinalSettingsController.saveAddressSettings('Google', null);
        FinalSettingsController.saveAddressSettings(
            'Custom',
            'FinalSettingsControllerTest.FakeProvider'
        );
        FinalSettingsController.saveAddressSettings('None', null);
        Assert.areEqual(1, [SELECT COUNT() FROM Final_Settings__c]);
        FinalSettingsController.AddressSettings s = FinalSettingsController.getAddressSettings();
        Assert.areEqual('None', s.provider);
        Assert.isNull(s.apexClass);
    }

    @IsTest
    static void unknownProviderIsRefused() {
        FinalSettingsController.manageOverride = true;
        String msg = 'Choose a provider from the list.';
        Assert.areEqual(msg, saveError('Loqate', null));
        Assert.areEqual(msg, saveError(null, null));
        Assert.areEqual(msg, saveError('Bogus', null));
    }

    @IsTest
    static void withoutThePermissionSaveAndTestAreRefused() {
        FinalSettingsController.manageOverride = false;
        String msg = 'You need the Manage form settings permission to change this.';
        Assert.areEqual(msg, saveError('Google', null));
        Assert.areEqual(0, [SELECT COUNT() FROM Final_Settings__c]);
        try {
            FinalSettingsController.testAddressConnection('Google', null);
            Assert.fail('should refuse');
        } catch (AuraHandledException e) {
            Assert.areEqual(msg, e.getMessage());
        }
    }

    @IsTest
    static void testConnectionReturnsTheCount() {
        FinalSettingsController.manageOverride = true;
        FinalAddressService.providerOverride = new FakeProvider();
        canned = new List<FinalAddress.Suggestion>{
            sug('a'),
            sug('b'),
            sug('c')
        };
        FinalSettingsController.TestResult r = FinalSettingsController.testAddressConnection(
            'Google',
            null
        );
        Assert.isTrue(r.ok);
        Assert.areEqual(3, r.count);
        Assert.isNull(r.code);
    }

    @IsTest
    static void testConnectionFailureComesBackAsACode() {
        FinalSettingsController.manageOverride = true;
        FinalAddressService.providerOverride = new FakeProvider();
        failStatus = 403;
        FinalSettingsController.TestResult r = FinalSettingsController.testAddressConnection(
            'Google',
            null
        );
        Assert.isFalse(r.ok);
        Assert.areEqual('KEY_REFUSED', r.code);
        Assert.isNull(r.count);
    }

    @IsTest
    static void testConnectionWithNoProviderIsNotSetUp() {
        FinalSettingsController.manageOverride = true;
        FinalSettingsController.TestResult r = FinalSettingsController.testAddressConnection(
            'None',
            null
        );
        Assert.isFalse(r.ok);
        Assert.areEqual('NOT_SET_UP', r.code);
    }

    @IsTest
    static void aNewPageAddressTurnsShortLinksOff() {
        FinalSettingsController.manageOverride = true;
        FinalSettingsController.savePublicPage('https://example.com/forms');
        FinalSettingsController.saveShortLinks(true);

        Test.startTest();
        Boolean sameAddress = FinalSettingsController.savePublicPage(
            'https://example.com/forms/'
        );
        Boolean newAddress = FinalSettingsController.savePublicPage(
            'https://example.com/other'
        );
        Test.stopTest();

        Assert.isTrue(sameAddress, 'The same address keeps short links on.');
        Assert.isFalse(newAddress, 'The new site is not set up yet.');
        Assert.isFalse(FinalLinkName.shortLinks(), 'Links use ?f= again.');
    }

    @IsTest
    static void shortLinksSwitchSavesWithoutTouchingThePage() {
        FinalSettingsController.manageOverride = true;
        FinalSettingsController.savePublicPage('https://example.com/forms');
        Assert.isFalse(
            FinalSettingsController.getAddressSettings().shortLinks,
            'Short links start off.'
        );

        Test.startTest();
        FinalSettingsController.saveShortLinks(true);
        Test.stopTest();

        FinalSettingsController.AddressSettings s = FinalSettingsController.getAddressSettings();
        Assert.isTrue(s.shortLinks, 'The admin turned short links on.');
        Assert.areEqual(
            'https://example.com/forms',
            s.publicPage,
            'The public page is kept.'
        );
        Assert.isTrue(FinalLinkName.shortLinks(), 'Links now use the path.');
    }

    @IsTest
    static void shortLinksSwitchNeedsManagePermission() {
        FinalSettingsController.manageOverride = false;
        Test.startTest();
        try {
            FinalSettingsController.saveShortLinks(true);
            Assert.fail('Changing link style requires manage permission.');
        } catch (AuraHandledException e) {
            Assert.isTrue(
                e.getMessage().contains('Manage form settings'),
                'Explains the missing permission.'
            );
        }
        Test.stopTest();
        Assert.isFalse(FinalLinkName.shortLinks(), 'Nothing changed.');
    }

    @IsTest
    static void emailSettingsSaveAndNeedThePermission() {
        FinalSettingsController.manageOverride = true;
        FinalSettingsController.saveEmailSettings(
            new List<Id>{ UserInfo.getUserId(), UserInfo.getUserId() },
            null
        );
        FinalSettingsController.EmailSettings saved = FinalSettingsController.getEmailSettings();
        Assert.areEqual(
            new List<Id>{ UserInfo.getUserId() },
            saved.noticeUserIds
        );
        Assert.isNull(saved.sender);

        Integer refused = 0;
        try {
            FinalSettingsController.saveEmailSettings(
                null,
                'unverified@example.com'
            );
        } catch (AuraHandledException e) {
            refused++;
        }
        try {
            FinalSettingsController.saveEmailSettings(
                new List<Id>{ UserInfo.getOrganizationId() },
                null
            );
        } catch (AuraHandledException e) {
            refused++;
        }
        FinalSettingsController.manageOverride = false;
        try {
            FinalSettingsController.saveEmailSettings(null, null);
        } catch (AuraHandledException e) {
            refused++;
        }
        Assert.areEqual(3, refused);
    }
}
