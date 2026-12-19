# Upload error visibility implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal.** When a respondent corrects a rejected field and submits while a file is being checked, show the current upload message exactly once.

**Architecture.** The shared viewer already chooses between a message beside Submit and a banner above the current screen. Retire the previous refusal list when setting a new message-only upload failure. Leave the submission and retry protocol intact.

**Tech stack.** Salesforce LWC and LWC Jest.

**Scope.** Release 0, independent of the [external iframe releases](IMPL_PLAN_EXTERNAL_IFRAME.md). Land first as a separate draft PR from `codex/upload-error-visibility`. Estimate 20–40 minutes of elapsed time from start to merge with prompt approvals. Human engineering effort is 1–2 hours and hands-on owner review is 0–5 minutes. No site configuration, iframe listener or new form version is needed.

## Why this is a shared bug

A visitor submits a Contact form. Salesforce rejects Email. The visitor corrects Email, attaches a file and presses Submit before the file check completes. The viewer records the upload message, yet the visitor may see a blank message area.

In [finalFormViewer.js](../../force-app/main/default/lwc/finalFormViewer/finalFormViewer.js), `_applyValueChange` removes the corrected field's error. The original `_serverItems` still exists. When that list has no live entries, `blockedView` and `topBanner` can suppress the next message. Both pre-send upload errors return before the normal delegated or signed-in reset. The defect applies to the direct guest page and signed-in viewer regardless of framing.

## Regression tests first

**Files.** Work under [finalFormViewer](../../force-app/main/default/lwc/finalFormViewer). Modify `finalFormViewer.js` and `__tests__/stagedUploads.test.js`. Reuse the existing refusal and banner fixtures from `__tests__/blockedMessage.test.js` where needed.

- [ ] Extend the runtime fixture with Email and an optional staged file in one section. Run guest delegated and signed-in published submissions against both Scroll and One at a Time. Trigger the layout's actual submit action. The step flow owns its primary button.
- [ ] Send once and return a mapped Email refusal. Confirm the error appears. Edit Email, hold the upload status request pending, then press Submit again. Assert the **rendered** `.blocked` line or `.viewer-submit-error` contains the localized `Final_Run_UploadPending` message. Check there is one message, no stale Email link, no second send and no confirmation. Checking `viewer.submitError` alone misses the bug.
- [ ] Finish the file check, submit again and confirm the corrected value, ready attachment and existing retry behavior. Verify no duplicate write or premature success. Separately test a first attempt whose upload session fails to open. The visible error uses the server message or `Final_Run_UploadUnavailable` and no submission is sent.
- [ ] Keep the existing keyed retry test. If opening the upload session fails with a previous submission key, the viewer must still send the original key with `confirmOnly: true`. Do not manufacture an unkeyed retry after a real send.
- [ ] Run the focused suites from the repository root. Confirm the new pending-message assertion fails on the unchanged viewer for the intended reason.

```powershell
$uploadTests = 'stagedUploads|blockedMessage|delegateSubmit|submitFieldErrors|fileUploadSession'
node node_modules/@salesforce/sfdx-lwc-jest/bin/sfdx-lwc-jest -- --roots=force-app/main/default/lwc --runInBand --testPathPattern="$uploadTests"
```

## Change and release

- [ ] In `handleSubmit()`, set `this._serverItems = []` immediately before assigning the pending-upload message and in the upload-session failure branch guarded by `!this._submissionKeyValue`. Retain the generation checks, field validation, answers, tickets, submission key, locks and existing confirmation-only path. Do not clear refusal data on every edit or alter message getters globally.
- [ ] Rerun the focused tests, the complete LWC suite, lint on changed JS and `git diff --check`. Check the pending and recovered states on the direct guest page and signed-in viewer. Use mocked refusals for the repeatable tests. Record the tested layouts and retain the failing-before and passing-after results in the PR.
- [ ] Commit only the scoped viewer fix and tests. Validate the changed bundle on `revclouddev` and record check-only, deployment and any required site publication separately when authorized. Verify the published guest page signed out. Revert only this release's viewer change if it regresses retries. No data migration or form republish is involved.

**Exit condition.** Both layout families visibly explain why Submit stopped. The active attempt remains safe to retry. This release can ship even if automatic embedding is deferred.
