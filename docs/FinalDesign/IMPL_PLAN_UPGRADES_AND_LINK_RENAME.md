# IMPL_PLAN: link rename dialog (now) and site upgrades (with packaging)

**Status: Part A built and checked in the dev org 2026-12-23. Part B waits for packaging (DEFERRED #51).**
Follows the review of [readable links](./IMPL_PLAN_READABLE_LINKS.md) (PRs 571, 572).

- **Part A** is one small PR (built).
- **Part B** has almost nothing to build before version 1 ships. It joins DEFERRED #51 (packaging).

---

## Part A: rename dialog and three small fixes (build now)

### A1. Changing a live form's link name asks in a dialog

**Today (reproduced 2026-12-23 on "Nosy POC - Service feedback"):** type a new Link name, then click X. The panel closes, nobody is asked, and the old name is kept. The question lives inside the settings panel, so closing the panel destroys it.

**New behaviour.** Leaving the Link name field (click elsewhere, Tab, Enter, X, or the dark backdrop) with a changed name does this:

| Case | What happens |
|---|---|
| Form was published before | Dialog: **Change link name?** "Links you've already shared with *old-name* will stop working." Buttons **Keep old name** / **Change link** |
| Never published | Saves straight away, no dialog: nothing has been shared yet |
| Name held by an archived form | Dialog, same as today's take-over question: **Cancel** / **Take it over** |
| Name used by another form, or not a valid name | Panel still open: error under the field, as today. Panel already closed: dialog **Link name not changed**, with the reason and **OK** |

- Escape inside the field still puts the old name back without asking.
- Escape or X on the dialog means **Keep old name**.
- If a save fails, the dialog stays open and shows the error.

**How:** the dialog belongs to Studio (`finalFormStudio`), not the settings panel, so it survives the panel closing. Reuse `finalStudioActionDialog` with two new actions (rename, take over) and a notice. Do not use `lightning/confirm`: it hangs in the Studio page. Remove the inline question from `finalStudioSettingsPanel`; the panel only reports the wanted name.

### A2. Changing the Public form page unticks "Short links are set up"

The tick confirms one address. `FinalSettingsController.savePublicPage` clears `Short_Links_Ready__c` when the address really changes (not when the same one is saved again). The notice says: "Public form page saved. Short links are off until this site's Error page is set up." The box is disabled while no page is saved.

### A3. Studio notices the short links switch without a reload

After **Form Settings** is opened from Studio, `_refreshPublicPage` re-reads only the page address. It will also read the switch and rebuild the link.

### A4. The Error page path is forgiving

`finalGuestHost.linkPagePath` accepts `form`, `/form`, `/form/`, any capitals, or the full address `https://…/form`.

### A5. Tests and checks

- Jest: each row of the A1 table, including closing with X, and both dialog answers; the A3 refresh; each A4 spelling, plus an unrelated path that must still show Invalid Page.
- Apex: a changed address clears the switch; the same address keeps it.
- Org: repeat the A1 steps on a live form and on a draft in `/apex/FinalStudio`, and look at the dialog at phone width. Untick/tick the switch and return to Studio. Republish TestSite, then open a short link signed out.

---

## Part B: customer sites after an upgrade (with packaging)

### B1. The fact

A published LWR site keeps running the old copy of our page after a package upgrade, until someone clicks **Publish** ([Salesforce docs](https://developer.salesforce.com/docs/platform/exp-cloud-lwr/guide/template-differences-publish.html)). Studio and Apex upgrade at once. So for a while, the **old page talks to new Apex**, and may be asked to show forms made with the **new Studio**.

New forms, edits and republished forms never need a site publish.

### B2. Before version 1 ships

1. **Rule: add, never remove.** Anything the published page uses must keep working in later versions: the Apex methods it calls, their inputs, and what they return. New inputs must be optional. Removing anything needs the owner's OK.
2. **A test that enforces the names.** At the version 1 release, save the list of Apex methods and inputs called by `finalGuestHost` and the components it uses. The test fails if a later change removes or renames one. It cannot check meaning; B4 does that.

Nothing else is needed: no upgrade can happen before version 2.

### B3. With version 2: the reminder

- **Release note**, first line: "After upgrading, open each site in Experience Builder and click **Publish**. Until then visitors see the previous version of your forms."
- **Home**, in the "needs attention" list, one row: "Republish your site to finish the upgrade." It opens Final Settings.
- **Final Settings › Public form links**: the same sentence with a button, **I've republished every site**. That clears the row.
- **Publish dialog**: while the reminder is active, publishing a public form shows the same warning. This is when it matters most: a new question type would not show on the old page.

**How it knows:** we raise a page version number with each release, and the org stores the last number an admin confirmed. It is an admin's word: we have not found a site "last published" date we can read (`Network` has none). Saving a public form page for the first time stores the current number, so new customers never see the reminder.

### B4. Practice upgrade before each release from version 2

In a clean org: install the previous version, publish a site, then upgrade **without** republishing.
1. An existing form still opens, submits, uploads a file and opens from an invitation.
2. The reminder shows on Home, in Final Settings and in the Publish dialog.
3. Republish, click the button: the reminder goes and the new version is live.

A failure in step 1 blocks the release.
