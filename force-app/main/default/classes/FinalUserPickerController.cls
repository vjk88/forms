/** Finds Salesforce users for c/finalUserPicker, as the person searching. */
public with sharing class FinalUserPickerController {
    private static final Integer MAX_RESULTS = 20;
    private static final Integer MAX_IDS = 50;

    public class Person {
        @AuraEnabled
        public Id id;
        @AuraEnabled
        public String name;
        @AuraEnabled
        public String email;
        @AuraEnabled
        public Boolean canReceive;
        /** Why they can't get email; null when they can. */
        @AuraEnabled
        public String problem;
    }

    /** Active internal users whose name or email contains the text. */
    @AuraEnabled
    public static List<Person> searchUsers(String query) {
        String typed = query == null ? '' : query.trim().left(80);
        String term = '%' + String.escapeSingleQuotes(typed) + '%';
        return people(
            [
                SELECT Id, Name, Email, IsActive
                FROM User
                WHERE
                    IsActive = TRUE
                    AND UserType = 'Standard'
                    AND (Name LIKE :term
                    OR Email LIKE :term)
                WITH USER_MODE
                ORDER BY Name, Id
                LIMIT :MAX_RESULTS
            ]
        );
    }

    /** The chosen people, inactive ones included so they can be removed. */
    @AuraEnabled
    public static List<Person> usersById(List<Id> userIds) {
        if (userIds == null || userIds.isEmpty()) {
            return new List<Person>();
        }
        return people(
            [
                SELECT Id, Name, Email, IsActive
                FROM User
                WHERE Id IN :userIds
                WITH USER_MODE
                ORDER BY Name, Id
                LIMIT :MAX_IDS
            ]
        );
    }

    private static List<Person> people(List<User> users) {
        List<Person> out = new List<Person>();
        for (User u : users) {
            Person p = new Person();
            p.id = u.Id;
            p.name = u.Name;
            p.email = u.Email;
            p.canReceive = u.IsActive && String.isNotBlank(u.Email);
            p.problem = p.canReceive
                ? null
                : 'Not an active user, so they won’t get the email.';
            out.add(p);
        }
        return out;
    }
}
