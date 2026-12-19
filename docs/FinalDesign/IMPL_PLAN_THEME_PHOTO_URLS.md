# IMPL PLAN: theme photo addresses that survive packaging

Status: **DRAFT, awaiting owner approval** (2026-10-19). No code yet.
Follows PR 394 (formThemeAssets → Public).

## The problem in one breath

Every theme photo is stored as a fixed address: `/resource/formThemeAssets/ocean.jpg`.
That address works in this org today, but it breaks in two places we will hit later:

1. **The AppExchange package.** In a customer's org, Salesforce renames the bundle
   to `<namespace>__formThemeAssets`, so the fixed address 404s and every photo theme
   goes flat. This is the same symptom guests have today.
2. **A site with a path prefix** (`acme.my.site.com/forms/...`). The bare `/resource/`
   address skips the prefix.

Salesforce's official way to get the real address is `import X from
'@salesforce/resourceUrl/formThemeAssets'`. In each org and host it hands back the
correct path, with namespace, site prefix and cache timestamp included.

## The approach: keep stored data portable, swap at paint time

- **The stored data does NOT change.** The catalog, the engine and the frozen
  `resolved.tokens` snapshot in every published form keep the portable
  `/resource/formThemeAssets/...` string. So:
  - the hidden-theme snapshot test (`tokensBeforeCatalogCut.json`) stays untouched,
    and no fixture update needs approving;
  - forms that are **already published** get fixed without a republish;
  - a published form stays org-neutral (still correct if it's ever exported or imported).
- **The swap happens only where a photo gets painted.** One tiny shared helper
  rewrites the portable prefix into the real address just before the browser sees it.

## Changes

| # | File | What |
|---|------|------|
| 1 | **new** `lwc/finalThemeAssets/finalThemeAssets.js` (+ meta, not exposed) | `import BASE from '@salesforce/resourceUrl/formThemeAssets'`. Exports `localizeAssetUrl(str)` and `localizeAssetUrls(tokens)`. It only rewrites `/resource/formThemeAssets/` when that text sits at the start of a URL (string start, or right after `(`, `"` or `'`). Calling it twice is harmless, and any value without the prefix passes through untouched. |
| 2 | `finalFormViewer.js` | Wrap the chosen token bag: `this.tokens = localizeAssetUrls(resolved \|\| live)`. This one line covers the guest site, record pages, Experience pages **and** the Studio preview, because all of them render through the viewer. It also catches `url(...)` strings in `--c-header-bg`. |
| 3 | `finalThemeCard.js`, `finalLayoutCard.js` | Wrap `resolveTokens(...)` the same way (gallery thumbnails in Studio). |
| 4 | `finalDesignPanel.js` | The image control's preview thumbnail (`vm.value` for `type === 'image'`) shows the localized address. It's **display only**: what gets saved is still whatever the user uploads, and an untouched theme photo is never written back. |
| 5 | Tests | Unit tests for the helper: prefix rewrite inside `url("...")` / `url('...')`, already-localized value, unrelated values, null and non-strings. One viewer test proves a published snapshot gets painted with the localized address. The existing engine test (`url("/resource/formThemeAssets/ocean.jpg")`) and the catalog snapshot stay **unchanged**, which proves the stored data didn't move. |

Not touched: `finalThemeCatalog.js`, `finalThemeEngine.js`, the Apex publish path,
legacy `formThemes` (non-final, out of scope), user-uploaded images (Salesforce Files,
a different address scheme).

## Verify (revclouddev)

1. Deploy, then `sf community publish --name TestSite`.
2. Guest: an Ocean Breeze form and a Desert Oasis form on
   `https://rev-5e-dev-ed.develop.my.site.com/form?formId=<id>` show their photos. In
   the page, read `--c-page-bg-image` and confirm it carries the site's real
   resource path and that the image request returns 200.
3. Studio `/apex/FinalStudio`: preview, gallery cards and the Design panel thumbnail
   all show the photo.
4. Lightning record page host: photo shows.
5. Full Jest suite green.

Precondition: formThemeAssets must actually be **Public in the org** (the owner is
flipping it; PR 394 tracks it in git). Without that, guests 404 whatever the address.

## Risk

Low. If the import ever resolved to something odd, the worst case is the photo
not loading, which is today's guest behaviour. No stored data changes, so it's
fully reversible by reverting the PR.
