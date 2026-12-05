/**
 * One background mapping run (FREEFORM_F2_MAPPING_SPEC 6.3). Deliberately
 * thin: an uncaught exception stays uncaught. The recorded job ID lets
 * the status panel find a failed or aborted job even after rollback.
 */
public without sharing class FinalMappingJob implements Queueable {
    private final Id submissionId;

    public FinalMappingJob(Id submissionId) {
        this.submissionId = submissionId;
    }

    public void execute(QueueableContext context) {
        FinalMappingService.runJob(submissionId, context.getJobId());
    }
}
