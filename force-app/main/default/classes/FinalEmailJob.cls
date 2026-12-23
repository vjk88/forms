/** One saved submission's emails, written in the background so they can
 *  neither slow the submit down nor undo it. The Flow sends them. */
public without sharing class FinalEmailJob implements Queueable {
    public Id formId;
    public Id versionId;
    public Id recordId;
    public Boolean wantsCopy = false;
    public FinalEmailService.Match respondent;
    /** [{ elementId, name }] */
    public List<Object> files;
    public String payloadJson;

    public void execute(QueueableContext context) {
        run();
    }

    public void run() {
        FinalEmailService.deliver(this);
    }
}
