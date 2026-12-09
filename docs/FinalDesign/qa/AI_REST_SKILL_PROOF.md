# Salesforce Forms REST and skill proof

## Results on revclouddev

Salesforce CLI 2.135.7, Apex API 66.0 and PowerShell 7.6.9. The temporary action used a global invocable method and global request and response classes. It accepted synthetic inputs and performed no record reads or writes.

| Check | Result |
| --- | --- |
| Test-only check | Failed as expected before the probe existed. Salesforce reported an invalid probe response type. Job 0Afhk000002di9hCAA. |
| Check-only validation | Passed all four Apex tests. Job 0Afhk000002diEXCAY. |
| Deployment | ApexClass:FinalAiRestProbe and ApexClass:FinalAiRestProbeTest deployed. All four tests passed. Probe coverage was 20 of 21 lines. Job 0Afhk000002diG9CAI. |
| Code Analyzer | No critical or high findings. Three moderate findings cover the requested global modifier and two empty Apex wrapper constructors. Seven low findings cover ApexDoc and test conventions. |
| Windows PowerShell 5.1 | Echo passed with a quoted request path containing spaces. |
| REST discovery | Listed FinalAiRestProbe at /services/data/v66.0/actions/custom/apex/FinalAiRestProbe. |
| Echo | isSuccess was true and outputValues.ok was true. The synthetic text matched. |
| Expected refusal | isSuccess was true, outputValues.ok was false, and outputValues.message held the refusal. |
| Deliberate Apex fault | isSuccess was false and errors contained APEX_FAILED. The streaming CLI exit code was zero. |
| Codex CLI 0.147.0 | Loaded the skill from a project-local installation, discovered the probe, and verified all four cases through saved response files. The large result had all 65,536 characters and the expected tail. |
| Git Bash 5.3.9 | Discovery and all four cases matched PowerShell. Used the CLI Node entry point with MSYS2 argument conversion disabled to preserve the API path. |
| Large response | Parsed 65,536 characters from the saved response file. The final 16 characters were 0123456789abcdef. The input and output paths contained spaces. |

POST requests supplied a top-level inputs array. Each action response was an array with a result envelope containing isSuccess, errors and outputValues. Both the Salesforce envelope and the application's ok output matter. A successful shell exit alone does not identify a successful action. Save responses directly with --stream-to-file, then parse the saved JSON. Quote the entire @path argument when passing a request file. Salesforce CLI labels this command beta. Version 2.135.7 is the version tested here.

Codex is the required live test client for this plan.

## Probe cleanup

Removed `ApexClass:FinalAiRestProbe` and `ApexClass:FinalAiRestProbeTest` from `revclouddev`. The check-only deployment and the deletion each passed 13 focused Apex tests. Salesforce no longer lists the probe or either class. A direct request for the former probe returned `NOT_FOUND`. All ten permanent authoring actions were still listed, and Describe Form read the existing Survey draft.

The check-only deployment was `0Afhk000002gS2sCAE`. The deletion deployment was `0Afhk000002gUWnCAM`.

## Remaining checks

- Class-access denial remains pending. The available CLI logins include only one identity for revclouddev.
- Verify discovery and invocation of the namespaced actions in a subscriber org before the first managed package release.
