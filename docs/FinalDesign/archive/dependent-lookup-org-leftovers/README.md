# Dependent-lookup leftovers that lived only in the dev org (archived 2026-10-18)

A backup, kept "just in case". Nothing here is deployed: this folder is outside `force-app`.

## What this is

The first design of dependent lookups (a lookup filter that depends on another answer; PRs #264 to #270) was built, then reverted in git (commit `cd4fb69`, "revert: remove today's dependent-lookup work"). The revert was git-only on purpose, so the pieces below stayed deployed in the dev org (`revclouddev`). On 2026-10-18 the owner asked for them to be backed up here and removed from the org.

These are the **exact org versions as retrieved on 2026-10-18**, in source format. The same files also exist in git history (for example commits `52ec25e` and `aec56c5`), but the org copies are the ones that were live.

| Folder | What it was |
|---|---|
| `lwc/finalLookupSpike` | throwaway test harness for the native record picker |
| `lwc/finalLookupConfigEditor` | editor for a lookup filter (used `finalLookupUtils` and read `FinalStudioController.describeLookupFields`) |
| `lwc/finalLookupUtils` | helpers for the config editor |
| `lwc/finalRecordLookup` | the "generic record lookup core" of the first design |
| `aura/finalLookupSpikeOut` + `pages/FinalLookupSpikeOut.page` | Lightning Out host for the spike (open by URL only) |
| `flexipages/Final_Lookup_Spike` + `tabs/Final_Lookup_Spike` | the tab "Lookup Spike" that showed the spike |
| `classes/FinalLookupPolicy` (+ `FinalLookupPolicyTest`, `FinalLookupSubmitTest`) | server-side rules for filtered lookups |
| `classes/FinalSpecTransferService.org-version-with-rewriteLookupConfig.cls.txt` | the org's copy of the clone/import service with one extra step, `rewriteLookupConfig`, which repoints a lookup filter at the cloned form's questions (old `filter.criteria` format only). Stored as `.txt` so it can never be mistaken for the real class |

## Why it was safe to remove (checked 2026-10-18)

- Salesforce's dependency index, a text search of every retrieved org file and of main, and a scan of all 192 saved form versions agree that nothing used them. The only entry points were the tab and the Visualforce page above; nothing linked to either.
- The only saved forms with a lookup filter ("New Contact Copy" v2 and v5) use the old `filter.criteria` format that main's lookup ignores.

## If the rebuild needs something from here

Copy the files you want under `force-app/main/default/` (keep the folder names) and deploy. Do **not** resurrect the first design as it stands: the owner is rebuilding dependent lookups. One thing the rebuild must not forget: main's lookup already understands `$field.<elementId>` (another answer on the form), but clone/import (`FinalSpecTransferService`) does not remap those ids yet, and `rewriteLookupConfig` above only knows the old format.
