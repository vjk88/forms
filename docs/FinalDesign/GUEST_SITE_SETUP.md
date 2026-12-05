# Guest form site setup (Phase A2)

How to stand up a public LWR Experience Cloud site that serves final\* forms to
anonymous visitors, and how to embed one in an external website. **Configuration,
not code** — the code (guest controller family, host component, viewer delegate
contract) ships in Phases A1–A2; this is the org setup that turns it on.

Plain language: _guest / anonymous_ = a visitor with the link and **no Salesforce
login**. Everything they can reach runs through ONE hard-gated Apex class
(`FinalGuestController`); nothing else in the app is exposed.

---

## 0. Prerequisites

- The form is **published** (Publish in the studio stamps `Status = Published`).
- Its **Public link** is ON — the studio toggle, or
  `FinalStudioController.setGuestAccess(formId, true)` (Phase A1.5). Publishing
  alone exposes nothing; this second switch is deliberate.

## 1. Create (or reuse) an LWR site

Setup → **Digital Experiences → All Sites → New** → pick a **Build Your Own
(LWR)** template. (An Aura template works too — the server family is host-agnostic
— but LWR is the recommended engine for public forms.) The org already has an LWR
site at `rev-5e-dev-ed.develop.my.site.com`; you can reuse it.

## 2. Turn on public (guest) access

Site → **Administration → Preferences** → check **"Allow guest users to access
public APIs / pages"** (Public Access). Then Builder → **Settings → General →
Public can access the site**.

## 3. Grant the Guest User profile EXACTLY one Apex class

Site → **Administration → Pages → (Guest profile)**, or Builder →
**Settings → Guest User Profile → Apex Class Access**:

- **Add:** `FinalGuestController` — the only class the guest needs. It reads the
  published spec (projected — no field/object names), and inserts the response in
  system mode behind its hard gate. Address search (`addressSuggest`) and lookup
  search (`lookupSearch`) go through it too.
- **Do NOT add:** `FinalSpecController`, `FinalSubmitController`,
  `FinalStudioController`, `FinalLookupController` or any other class. The
  lookup box calls `FinalGuestController.lookupSearch` for guests:
  `FinalLookupController` runs `with sharing`, and a guest can't read form
  versions, so it could never load the spec (and granting that read would hand
  guests the unprojected spec). The guest path is deliberately a
  single, minimal, auditable surface (this matters for the AppExchange Security
  Review).

> Object/field permissions: the guest profile needs **no** CRUD/FLS on the
> target object. `FinalGuestController` inserts in `SYSTEM_MODE` with the
> published spec as the allow-list, so guests own nothing and can name nothing.
> The one exception is a lookup with **Allow guests** on: its search reads
> records AS the guest (`USER_MODE`), so the guest profile needs Read on that
> object and a guest sharing rule for the records it should find. Without
> them the guest just sees "No matches".

## 3a. Why there are two components, and which one to use

You will see **two** form components in Experience Builder and in the component
list. This confuses everyone the first time. They are **not** two form renderers,
and you have not been given a duplicate to maintain.

**There is exactly one thing that draws a form: `finalFormViewer`.** It draws every
form everywhere — record pages, app pages, the Studio preview, and the public site.
Only one place in the codebase knows how to render a question.

**`finalGuestHost` does not draw anything.** It is a thin wrapper that does the
_talking to Salesforce_ on behalf of an anonymous visitor, then hands the finished
form definition to `finalFormViewer` and lets it draw:

```
Public site page
  └─ finalGuestHost          asks Salesforce for the form (guest-safe way)
        └─ finalFormViewer   draws it — and makes NO calls of its own

Inside Salesforce
  └─ finalFormViewer         asks for the form itself, and draws it
```

### Why a wrapper is needed at all

A guest and a logged-in user need completely different conversations with
Salesforce for the same form:

|                        | Logged-in user                                            | Anonymous guest                                                                |
| ---------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------ |
| What it receives       | the full form definition, field and object names included | a **stripped** definition — no field names, no object names, no prefill config |
| How it saves           | as that user, under their own permissions                 | through one locked-down entry point, bounded by the published form             |
| Which Apex it may call | several classes                                           | exactly one: `FinalGuestController`                                            |

The alternative — teaching `finalFormViewer` to behave differently for guests —
would put every guest rule inside the same component that runs inside Salesforce.
Any mistake in that logic would be exposed publicly. Keeping it in a wrapper means
the renderer contains **no guest code at all**, so there is nothing there to get
wrong. When the wrapper hands it a form directly, the viewer makes no Salesforce
calls whatsoever — it only draws.

### The rule

- **On a public site page → `finalGuestHost`.** Always.
- **Inside Salesforce → `finalFormViewer`.** Always.
- Never the other way round.

### What going wrong looks like

Putting `finalFormViewer` straight onto a public page renders
**"The form could not be loaded."** It asks Salesforce the internal way, a guest
cannot answer that question, and it gives up. Observed on this org's site Home page
2026-09-11 — the message was the wrong component, not a broken form. Removing it
fixed the page; `/form`, which uses the guest host, was unaffected throughout.

## 4. Place the host on a page

Experience Builder → drag **"Final Guest Form Host"** (`c/finalGuestHost`) onto a
page. Set its **Form Id** property, OR leave it blank and pass `?formId=<id>` in
the URL (the URL parameter wins, so one page can serve any form). Publish the
site.

The guest-facing URL looks like:
`https://<your-site-domain>/<page>?formId=a0Xxxxxxxxxxxxx`

In **Final Settings → Public form links**, save the HTTPS page address once, including its site path and leaving off the query string. After a builder publishes a form with public guest access, Studio offers **Copy public link** and **Open live form**. Personalized invitations use the same page. Changing the setting changes newly copied addresses. Existing links continue to rely on their original site page.

A form that isn't published, doesn't have Public link on, or has no active version
renders a single generic **"This form is not available."** — never a reason (no
gate oracle).

## 5. Images

Config images (logo, background) uploaded **while the form was private** are
internal-only until the Public-link toggle re-mints them
(`setGuestAccess(true)` creates the public links, and the guest projection
rewrites the URLs at serve time — Phase A1.5 / A1). If a guest sees a broken
image, confirm Public link was toggled **after** the image was uploaded, or
re-save the toggle to re-mint.

---

## 6. Embedding in an external website (iframe)

### Allow the embedding domain (clickjacking)

By default Salesforce refuses to be framed. Site → **Administration →
Security & Privacy → Clickjack Protection** (and **CSP / Trusted Sites** for
`frame-ancestors`): add the **specific external domain** that will embed the form.
Framing stays blocked for every other domain — that's the desired posture, not a
limitation.

### Auto-height embed (recommended)

The host posts its rendered height to the parent page (Typeform pattern), so the
iframe grows and shrinks with the form (page changes, validation, the thank-you
screen) with no scrollbar. Paste both the `<iframe>` and the ~10-line listener:

```html
<iframe
  id="finalform"
  src="https://<your-site-domain>/<page>?formId=a0Xxxxxxxxxxxxx"
  style="width:100%;height:600px;border:0"
  title="Form"
></iframe>
<script>
  window.addEventListener('message', function (e) {
    // one-way, number only — the form never receives anything back
    if (e.data && e.data.type === 'finalforms:height' && e.data.height) {
      document.getElementById('finalform').style.height = e.data.height + 'px';
    }
  });
</script>
```

> Security note: the message carries a **height number only**, and the bridge is
> outbound-only (the form has no inbound listener). To be strict, also check
> `e.origin === 'https://<your-site-domain>'` inside the listener.

### Fixed-height embed (no script)

If you can't add a script, use a fixed height and let the iframe scroll:

```html
<iframe
  src="https://<your-site-domain>/<page>?formId=a0Xxxxxxxxxxxxx"
  style="width:100%;height:800px;border:0"
  title="Form"
></iframe>
```

### Known risk — third-party cookies

Even on the guest path, an LWR site may set session/CSRF cookies. Browsers
increasingly block third-party cookies in iframes by default. **If the form
renders but submit silently fails inside an iframe, suspect blocked third-party
cookies before assuming a code bug** — test the same URL top-level (not framed)
to confirm.

---

## Checklist

- [ ] Form published + Public link ON
- [ ] LWR site with public/guest access enabled
- [ ] Guest profile → Apex access → `FinalGuestController` ONLY
- [ ] `c/finalGuestHost` placed, Form Id set (or `?formId=` used)
- [ ] Site published; guest URL loads the form in an incognito window
- [ ] (Embed) embedding domain allow-listed for framing
- [ ] (Embed) submit verified in an incognito iframe (third-party cookies)
