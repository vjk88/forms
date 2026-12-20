// Run once on upgrade. Restrict writes to unassigned names, leaving all
// existing links intact. Repeat until zero rows remain, 200 locked rows at a time.
List<Form__c> missing = [
    SELECT Id, Name, Link_Name__c, Status__c
    FROM Form__c WHERE Link_Name__c = null
    LIMIT 200
    FOR UPDATE
];
// Let the trigger generate draft and published names. An archived form
// deliberately skips blank-name updates after a takeover.
List<Form__c> archived = new List<Form__c>();
for (Form__c form : missing) {
    if (form.Status__c == 'Archived') archived.add(form);
}
FinalLinkName.assign(archived);
List<Form__c> changes = new List<Form__c>();
for (Form__c form : missing) {
    Form__c change = new Form__c(Id=form.Id);
    if (form.Status__c == 'Archived') change.Link_Name__c = form.Link_Name__c;
    changes.add(change);
}
if (!changes.isEmpty()) {
    update changes;
}
System.debug(LoggingLevel.INFO, 'Assigned ' + changes.size() + ' public link names.');
