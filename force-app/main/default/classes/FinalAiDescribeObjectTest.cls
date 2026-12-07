@IsTest
private with sharing class FinalAiDescribeObjectTest {
    @IsTest
    static void resolvesApiNamesAndReturnsUsableFields() {
        FinalAiDescribeObject.Request request = new FinalAiDescribeObject.Request();
        request.objectApiName = 'contact';

        Test.startTest();
        FinalAiDescribeObject.Response result = FinalAiDescribeObject.invoke(
            new List<FinalAiDescribeObject.Request>{ request }
        )[0];
        Test.stopTest();

        Assert.isTrue(result.ok, 'Contact should be available.');
        Assert.areEqual('Contact', result.objectApiName);
        Map<String, Map<String, Object>> fields = fieldsOf(result);
        Assert.isTrue((Boolean) fields.get('LastName').get('required'));
        Assert.areEqual('email', fields.get('Email').get('inputType'));
        Assert.areEqual(
            new List<Object>{ 'Account' },
            (List<Object>) fields.get('AccountId').get('referenceTargets')
        );
    }

    @IsTest
    static void searchesObjectsByName() {
        FinalAiDescribeObject.Request request = new FinalAiDescribeObject.Request();
        request.searchText = 'Contact';

        Test.startTest();
        FinalAiDescribeObject.Response result = FinalAiDescribeObject.invoke(
            new List<FinalAiDescribeObject.Request>{ request }
        )[0];
        Test.stopTest();

        Assert.isTrue(result.ok, 'Object search should succeed.');
        List<Object> matches = (List<Object>) JSON.deserializeUntyped(
            result.matchesJson
        );
        Assert.areEqual(
            'Contact',
            ((Map<String, Object>) matches[0]).get('apiName'),
            'An exact name match should appear before partial matches.'
        );
        Assert.isNull(
            result.fieldsJson,
            'Object search should return matches.'
        );
    }

    @IsTest
    static void hidesUnreadableFieldsAndMarksReadOnlyFields() {
        User viewer = createRespondent();

        Test.startTest();
        System.runAs(viewer) {
            FinalAiDescribeObject.Request request = new FinalAiDescribeObject.Request();
            request.objectApiName = 'Form__c';
            FinalAiDescribeObject.Response result = FinalAiDescribeObject.invoke(
                new List<FinalAiDescribeObject.Request>{ request }
            )[0];

            Assert.isTrue(
                result.ok,
                'The respondent can read the form object.'
            );
            Map<String, Map<String, Object>> fields = fieldsOf(result);
            Map<String, Object> status = fields.get('Status__c');
            Assert.isNotNull(status, 'Readable Status should be listed.');
            Assert.isFalse((Boolean) status.get('createable'));
            Assert.isFalse((Boolean) status.get('updateable'));
            Assert.isFalse(
                fields.containsKey('Description__c'),
                'Unreadable fields stay out of the action result.'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void refusesUnknownObjectWithoutDisclosingFields() {
        FinalAiDescribeObject.Request request = new FinalAiDescribeObject.Request();
        request.objectApiName = 'NotAFormsObject__c';

        Test.startTest();
        FinalAiDescribeObject.Response result = FinalAiDescribeObject.invoke(
            new List<FinalAiDescribeObject.Request>{ request }
        )[0];
        Test.stopTest();

        Assert.isFalse(result.ok, 'An unknown object is refused.');
        Assert.isNull(result.fieldsJson);
        Assert.isNotNull(result.message);
    }

    private static Map<String, Map<String, Object>> fieldsOf(
        FinalAiDescribeObject.Response result
    ) {
        Map<String, Map<String, Object>> fields = new Map<String, Map<String, Object>>();
        for (
            Object raw : (List<Object>) JSON.deserializeUntyped(
                result.fieldsJson
            )
        ) {
            Map<String, Object> field = (Map<String, Object>) raw;
            fields.put((String) field.get('apiName'), field);
        }
        return fields;
    }

    private static User createRespondent() {
        Id profileId = [
            SELECT Id
            FROM Profile
            WHERE Name = 'Minimum Access - Salesforce'
            LIMIT 1
        ]
        .Id;
        User viewer = new User(
            Alias = 'aidesc',
            Email = 'forms-describe@example.com',
            EmailEncodingKey = 'UTF-8',
            LastName = 'Forms Describe Test',
            LanguageLocaleKey = 'en_US',
            LocaleSidKey = 'en_US',
            ProfileId = profileId,
            TimeZoneSidKey = 'America/Los_Angeles',
            Username = 'forms.describe.' +
                Crypto.getRandomLong() +
                '@example.com'
        );
        insert viewer;
        Id permissionSetId = [
            SELECT Id
            FROM PermissionSet
            WHERE Name = 'Final_Form_Respondent'
            LIMIT 1
        ]
        .Id;
        insert new PermissionSetAssignment(
            AssigneeId = viewer.Id,
            PermissionSetId = permissionSetId
        );
        return viewer;
    }
}
