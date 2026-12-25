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

### 4a. Readable form links on a fixed LWR page

1. Keep the regular form page and all existing ID-based links. In **Final Settings → Public form links**, use its base address, for example `https://acme.my.site.com/support/forms`. Keep **Readable link path** blank on the regular host.
2. In Experience Builder, open the **Error** page. On a standard site with the default “Invalid Page” text, replace that text with **Final Guest Form Host**. Leave **Form Id** blank and set **Readable link path (Error page only)** to the page's path, for example `/support/forms` or `/forms` (the full address works too). For a dedicated homepage like `https://acme.my.site.com/surveys/`, enter `/surveys`. Review any custom error content with the site owner before changing it.
3. Review other pending site edits and publish. Then tick **Final Settings → Public form links → Short links are set up**. Until it's ticked, Studio and invitation links use `?f=<name>` (works on every site) and Studio suggests asking an admin to set up short links. Test signed out with a known public name, an unknown name, an unrelated missing page, and a previously sent ID link. The new host resolves one path segment under the specified prefix; capitals in a typed name are ignored. Unknown or private forms show the unavailable message. Other missing paths keep the Invalid Page message.
4. Use **Studio → Settings → Access & invitations → Link name** to change the name. The public guest toggle and the published version still control access. Renaming breaks the old named address. Taking over an archived name directs its old address to the new owner. ID-based links keep identifying the original form.

Salesforce sends HTTP 404 for a missing LWR route even when the Error page renders the form in a browser. Link previews and automated link checkers may report an error. For these clients, use the regular page with `?f=service-feedback` or keep using the ID link. Reserve a page prefix that does not overlap actual site routes. A real page takes priority over the Error view.

### 4b. A white frame or band around the form

The form paints its own background right up to the edges of the space the page gives it. A white frame means the **page** is leaving a gap, and on a dark or photo theme it shows. The form can't remove it, because a gap an admin added on purpose looks exactly the same to it.

In Experience Builder, open the form's page, then:

1. **A frame on every screen size.** Click the form so the **Final Guest Form Host** panel opens on the right. On the **Style** tab, under **Layout**, set **Margin** to 0 and **Padding** to 0 (with **Make all values equal** ticked, only **Top** needs typing). A newly placed form has neither, so this is only needed when someone added them.
2. **White bands above and below, on phones only.** Open **Theme** (the paintbrush on the left), then **Site Spacing**, then the **Mobile** tab, and set **Section Padding: Top & Bottom** to 0. This also closes the thin gray band an empty site header or footer leaves on a phone. It applies to every page of the site. If other pages need that space, leave it and open **Page Structure** (third icon on the left) instead: under **Content**, click **Section**, then on its **Style** tab set **Padding** to 0. That fixes the form's own section only; an empty header or footer keeps its band.
3. **Publish** the site. Check a published form signed out, on a computer and at phone width.

A site header or footer with something in it stays, as it should. The website embed page (section 6) has no header, footer or spacing to begin with.

The Studio preview's **Page margin: Public site** draws the form edge to edge, which is what a page set up this way gives.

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

### Fixed-height embed

Use this version for customers and for websites that restrict scripts or iframe height. Replace both ordinary URLs with the full published form link, including its site path and query string. Keep the direct link available outside the frame.

<!-- finalforms:fixed -->
```html
<a href="https://forms.example/form?formId=FORM_ID" target="_blank" rel="noopener">Open form in a new tab</a>
<iframe
  src="https://forms.example/form?formId=FORM_ID"
  style="display:block;width:100%;height:800px;border:0;padding:0"
  title="Registration form"
></iframe>
```

**Short screens with a sticky website header.** Reserve the header height, 16 px of clearance and any footer space still visible below the frame when the page reaches the bottom. For example, a 64 px sticky header and 80 px footer need `max-height:calc(100svh - 160px)` in the iframe style above. With no visible footer, the same header needs `max-height:calc(100svh - 80px)`. This preserves the 800 px height on taller screens and lets the frame scroll within the remaining space on shorter ones. On a phone, check both the first required field and the message after Submit. Keep the direct link available.

### Automatic height and navigation (TestSite pilot only)

Keep this pilot on TestSite. A successful move can bring the new panel into view. When a field needs correction, the form can also request the position of the question, the selected repeated entry or the group action. If submission fails without a field to correct, the form focuses the message or retry button. The website can leave a visible target in place. Replace earlier pilot scripts with the block below so the website also checks whether a long error message fits. See the [Release 2 checks](qa/external-iframe-validation/README.md) and [Release 3 checks](qa/external-iframe-submission/README.md).

1. Use a dedicated, chrome-free embed page with one guest host and **Auto-height website embed** enabled. Keep that option off on the ordinary form page.
2. Replace the two example URLs independently with the complete HTTPS links supplied by the site administrator. Keep any path prefix, form ID, language and other query parameters. Encode query separators as `&amp;` in HTML attributes. Give the frame a descriptive title.
3. Paste the whole block once per form. If your site has a fixed or sticky header, put `data-sticky-header="64"` on a surrounding element, replacing 64 with its height in CSS pixels. The default is zero. The script leaves another 16 px above a destination.
4. Use a page where the document scrolls. A custom scrolling container needs its own integration. Remove any height cap, transform or height transition on the iframe. The "Open form in a new tab" link is a fallback. The script hides it as soon as it creates the form frame, so visitors see the form. If the CMS removes the script, the link stays visible and still works.

<!-- finalforms:auto -->
```html
<div data-form-url="https://forms.example/embed?formId=FORM_ID">
  <a href="https://forms.example/form?formId=FORM_ID" target="_blank" rel="noopener">Open form in a new tab</a>
  <div class="form-mount"></div>
  <script>
    (() => {
      const wrapper = document.currentScript.parentElement;
      const mount = wrapper.querySelector('.form-mount');
      const url = new URL(wrapper.dataset.formUrl);
      if (url.protocol !== 'https:' || mount.firstElementChild) return;

      const key = Symbol.for('finalforms.website.v1');
      if (!window[key]) {
        const mounted = new Map();
        const current = (frame, state) =>
          frame.isConnected && frame.parentElement === state.mount &&
          frame.src === state.url.href && mounted.get(frame) === state;

        function apply(frame, state) {
          state.pending = false;
          const top = state.top;
          state.top = null;
          if (!current(frame, state)) return;
          const height = state.height;
          if (frame.style.height !== height + 'px') frame.style.height = height + 'px';
          if (top === null || top >= height || !frame.clientWidth ||
              Math.abs(frame.clientHeight - height) > 1 ||
              getComputedStyle(frame).visibility !== 'visible') return;

          const header = frame.closest('[data-sticky-header]');
          const inset = Number(header?.dataset.stickyHeader) || 0;
          const start = Math.max(0, inset) + 16;
          const y = frame.getBoundingClientRect().top + top;
          if (y >= start && y + (state.extent || 120) <= innerHeight) return;
          // A measured submission message includes the enabled retry button.
          // Move just enough to reveal it. Start long messages below the header.
          const destination = state.extent && y >= start
            ? Math.max(start, innerHeight - state.extent - 16)
            : start;
          window.scrollTo({ top: scrollY + y - destination, behavior: 'instant' });
        }

        function receive(event) {
          const data = event.data;
          if (!data || typeof data !== 'object') return;
          for (const [frame, state] of mounted) {
            if (event.origin !== state.url.origin || event.source !== frame.contentWindow ||
                !current(frame, state)) continue;
            if (data.type === 'finalforms:height' &&
                Number.isSafeInteger(data.height) && data.height > 0) {
              state.height = data.height;
            } else if (data.type === 'finalforms:scrollto' &&
                       Number.isSafeInteger(data.top) && data.top >= 0 && data.top < state.height) {
              state.top = data.top;
              state.extent = Number.isSafeInteger(data.extent) && data.extent > 0 &&
                data.extent <= state.height - data.top ? data.extent : 0;
            } else return;
            if (!state.pending) {
              state.pending = true;
              requestAnimationFrame(() => apply(frame, state));
            }
            return;
          }
        }

        const cleanup = new MutationObserver(() => {
          for (const [frame, state] of mounted) {
            if (!current(frame, state)) mounted.delete(frame);
          }
          if (!mounted.size) {
            window.removeEventListener('message', receive);
            cleanup.disconnect();
            delete window[key];
          }
        });
        window.addEventListener('message', receive);
        cleanup.observe(document.documentElement, {
          childList: true, subtree: true, attributes: true, attributeFilter: ['src']
        });
        window[key] = mounted;
      }

      const frame = document.createElement('iframe');
      frame.title = 'Registration form';
      frame.style.cssText = 'display:block;width:100%;height:800px;border:0;padding:0;transition:none';
      window[key].set(frame, { mount, url, height: 0, top: null, pending: false });
      frame.src = url.href;
      mount.appendChild(frame);
      const link = wrapper.querySelector('a');
      if (link) link.hidden = true;
    })();
  </script>
</div>
```

**Submission errors.** Refresh the automatic snippet on the host page to use the measured height of the message and its enabled Submit button. If both are visible, the page stays put. If they cannot fit together, the message starts below the website header. Fixed frames and direct links need no snippet update.

**Migration and rollback.** Replace the old height-only listener and its iframe together on a fresh visit. Leaving the old listener active can resize the wrong form. The new listener checks the sending window and exact HTTPS origin. It receives only height and position numbers. It never sends data back to Salesforce. A height change by itself leaves the visitor's place alone. If a CMS caps the frame, the visitor can still scroll it manually. Leave the current attempt intact. Switch future visits to the fixed block if the website cannot honor the reported height.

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
- [ ] No white frame around the form, on a computer or a phone (section 4b)
- [ ] Site published; guest URL loads the form in an incognito window
- [ ] (Embed) embedding domain allow-listed for framing
- [ ] (Embed) submit verified in an incognito iframe (third-party cookies)
