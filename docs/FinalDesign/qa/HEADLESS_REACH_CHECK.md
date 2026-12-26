# Headless reach check: does our form code run outside Salesforce?

Research only, 2026-12-20. Official Salesforce sources only. Nothing built.

## The question

If an agent conversation shows one of our forms, does **our own LWC JavaScript** (and so our
show/hide rules and answer checks) run there? Or does the channel draw its own UI from a
description, so our code never runs?

## Short answer

Our code runs **only inside Salesforce's own chat windows**: the Lightning Experience agent
panel, Enhanced Chat v2 on a website, and the Salesforce mobile app.

On **Slack, Microsoft Teams, ChatGPT and Claude/MCP apps**, Salesforce does not run any LWC.
Those channels use a different thing, an **HXL widget**. That's a JSON description of a card
(text, images, tables, buttons) that each channel redraws in its own native style. HXL widgets
are **output only**: they can show results, but they can't be a fill-in form. There is no text
box, no picklist, no checkbox. The only input is a button.

## Two facts that settle it

1. **LWC overrides are "Available for Salesforce applications only."** The same page says HXL
   widgets are "JSON-based declarative composition" and "Output (`renderer.json`) only."
   Source: [Lightning Types Developer Guide, UI configuration: "Customizing Lightning Type UI: LWCs vs. Widgets"](https://developer.salesforce.com/docs/platform/lightning-types/guide/lightning-types-ui-config.html)
2. **Widgets can't be editors.** "Referencing widgets in `editor.json` isn't currently supported."
   And the only widget type allowed is `JSON`, not code.
   Sources: [HXL: Build Rich UI](https://developer.salesforce.com/docs/platform/hxl/guide/hxl-rich-ui.html),
   [HXL: Widget Configuration File](https://developer.salesforce.com/docs/platform/hxl/guide/hxl-widget-configuration.html),
   [UiWidgetBundle metadata](https://developer.salesforce.com/docs/platform/api-metadata/references/meta-types/metadata-uiwidgetbundle.html)

The full list of widget pieces is text, code, link, markdown, layout boxes, accordion, badge,
callout, progress, spinner, avatar, icon, image, list, table and **one** input piece: Button.
([HXL Components](https://developer.salesforce.com/docs/platform/hxl/references/hxl-reference-about/about-hxl-components.html))
A button can open a link, send a fixed chat message to the agent, or show/hide a box in the card.
([Button](https://developer.salesforce.com/docs/platform/hxl/references/hxl-reference-about/button.html),
[Enhanced Chat v2 widget page](https://developer.salesforce.com/docs/platform/hxl/guide/hxl-enhanced-chat.html))

Widgets *do* support Salesforce-formula expressions and `meta.if`, which shows a piece only when a
condition is true. ([Composition File](https://developer.salesforce.com/docs/platform/hxl/guide/hxl-widget-composition.html))
But that's display logic over data the server already sent. There are no answers typed into
the card for it to react to.

## Channel by channel

"LWC runs?" means: does our own component's JavaScript execute there?

| Channel | 1. Our LWC runs? | 2. Maturity | 3. Licence / entitlement | 4. Ships in our 2GP, usable by subscriber? | 5. Guests? |
|---|---|---|---|---|---|
| **Lightning Experience** (Employee agent panel) | **Yes.** Editor + renderer LWCs via the `lightningDesktopGenAi` channel folder. [UI config](https://developer.salesforce.com/docs/platform/lightning-types/guide/lightning-types-ui-config.html) | CLTs: LightningTypeBundle since API 64.0. GA vs beta of the CLT editor in the agent panel: **UNVERIFIED** (no release-note page loaded). [Core concepts](https://developer.salesforce.com/docs/platform/lightning-types/guide/lightning-types-core.html) | Agentforce (Employee agent) in the subscriber org. Exact SKU: **UNVERIFIED** | **Yes.** LightningTypeBundle is packageable in 1GP and 2GP; packaged LWCs referenced as `ns/component`. [Core concepts](https://developer.salesforce.com/docs/platform/lightning-types/guide/lightning-types-core.html) | **No.** Signed-in Salesforce users only (it's the internal app). |
| **Enhanced Chat v2** (website chat, Service agent) | **Yes.** `enhancedWebChat` folder supports editor and renderer LWCs (top level only, no per-property overrides). If not set, it borrows the `lightningDesktopGenAi` setup. [UI config](https://developer.salesforce.com/docs/platform/lightning-types/guide/lightning-types-ui-config.html) | CLT support on v2 listed in the [v1 vs v2 comparison](https://help.salesforce.com/s/articleView?language=en_US&id=service.enhanced_chat_feature_comparison.htm&type=5) (from a search excerpt; article body not loaded). GA/beta: **UNVERIFIED** | Agentforce Service agent + Enhanced Chat (Messaging) set up in the subscriber org. SKU: **UNVERIFIED** | **Yes**, same bundle as above. The subscriber still has to build the agent, the Messaging channel and the deployment, then publish. [HXL Enhanced Chat setup](https://developer.salesforce.com/docs/platform/hxl/guide/hxl-enhanced-chat.html) | **Yes.** Custom LWCs in the chat window run *as the unauthenticated guest user*, even if the visitor is signed in to the site. ([Enhanced Chat considerations](https://help.salesforce.com/s/articleView?id=sf.miaw_considerations_and_limitations.htm&language=en_US&type=5), from a search excerpt, body not loaded) |
| **Salesforce mobile app** (Employee agent) | **Yes**, top-level LWC overrides only; needs the Small form factor. [CLTs in the mobile app](https://help.salesforce.com/s/articleView?id=xcloud.salesforce_app_clt_mobile.htm&language=en_US&type=5) | **UNVERIFIED** | Agentforce. **UNVERIFIED** | Yes (same bundle) | No |
| **Slack** (Slackbot via MCP) | **No.** HXL widget only, redrawn by Slack. And widgets "don't currently render when using Block Kit for Slackbot." [HXL on MCP](https://developer.salesforce.com/docs/platform/hxl/guide/hxl-mcp-channels.html) | **Beta.** HXL guide carries the Beta Services Terms banner. [HXL on MCP](https://developer.salesforce.com/docs/platform/hxl/guide/hxl-mcp-channels.html) | Hosted MCP server. **Production orgs need usage-based billing turned on** (contact the AE); sandboxes are free to try. Agent registered in the Headless Toolkit App. [Hosted MCP overview](https://developer.salesforce.com/docs/platform/hosted-mcp-servers/guide/hosted-mcp-servers-overview.html), [Set up your org](https://developer.salesforce.com/docs/platform/hosted-mcp-servers/guide/setup-overview.html). Slack side: **UNVERIFIED** | Widget: **yes**, UiWidgetBundle goes in 2GP. [Build Rich UI](https://developer.salesforce.com/docs/platform/hxl/guide/hxl-rich-ui.html). MCP server (McpServerDefinition): packageable **UNVERIFIED**, and the docs only show the `@widget/c/...` "local org" reference. | **No.** Per-user OAuth to a Salesforce org; each person acts as their own Salesforce user. [Hosted MCP overview](https://developer.salesforce.com/docs/platform/hosted-mcp-servers/guide/hosted-mcp-servers-overview.html) |
| **Microsoft Teams** (Employee agent) | **No.** Widget redrawn as a Teams Adaptive Card: one action per button, no show/hide action, and "send message" needs server routing. [Button limits](https://developer.salesforce.com/docs/platform/hxl/references/hxl-reference-about/button.html) | **Beta** ("Microsoft Teams (Beta)"). [Build Rich UI](https://developer.salesforce.com/docs/platform/hxl/guide/hxl-rich-ui.html) | Agentforce Employee agent + Teams setup. **UNVERIFIED** (the linked help article returned "page not found") | Widget yes; Teams wiring **UNVERIFIED** | **No.** Employee agent, signed-in staff. |
| **ChatGPT** (via MCP) | **No.** HXL widget via the MCP Apps standard. [HXL on MCP](https://developer.salesforce.com/docs/platform/hxl/guide/hxl-mcp-channels.html) | **Beta** | Same as Slack: hosted MCP + usage-based billing in production + Headless Toolkit App | Same as Slack | **No.** Per-user Salesforce OAuth |
| **Claude / other MCP-app clients** | **No.** Same as ChatGPT. Works in "any client that is MCP Apps compatible." Not Gemini. [HXL on MCP](https://developer.salesforce.com/docs/platform/hxl/guide/hxl-mcp-channels.html), [HXL Components](https://developer.salesforce.com/docs/platform/hxl/references/hxl-reference-about/about-hxl-components.html) | **Beta** | Same as Slack. [Configure Claude](https://developer.salesforce.com/docs/platform/hosted-mcp-servers/guide/claude.html) | Same as Slack | **No.** Per-user Salesforce OAuth |

### Notes on maturity

- Every HXL developer guide page loaded today (2026-12-20) carries "Headless Experience Layer is
  a pilot or beta service" ([example](https://developer.salesforce.com/docs/platform/hxl/guide/hxl-mcp-channels.html)).
  A Salesforce marketing recap claims HXL went GA. The Winter '27 release-note page wouldn't
  load, so **GA is UNVERIFIED**. Plan on beta.
- Experience Builder sites: Apex-based CLTs don't work there, and the `experienceBuilder`
  folder supports editors but not renderers. It's not an agent-chat channel for this purpose.
  ([Apex-based CLTs](https://developer.salesforce.com/docs/platform/lightning-types/guide/lightning-types-apex.html), [UI config](https://developer.salesforce.com/docs/platform/lightning-types/guide/lightning-types-ui-config.html))

## Verdict

"Define once, deploy anywhere" is true for **cards that show data**, not for **forms that collect
it**. Our form LWC, with its show/hide rules and answer checks, runs in Salesforce's own chat
windows: **Lightning Experience, Enhanced Chat v2 on a website (including guests), and the
Salesforce mobile app.** The sister session's Agentforce spike covers exactly those.

On **Slack, Microsoft Teams, ChatGPT and Claude/other MCP clients**, none of our JavaScript runs.
Salesforce draws a JSON card natively, and those cards can't even hold a text box. So on those
four channels the form has to be asked as a conversation: the agent asks one question at a time
in chat and sends the answers to Salesforce through an MCP tool or agent action.

That means **we do need an Apex version of our rule-checker for Slack, Teams, ChatGPT and
MCP clients.** It has to decide which question comes next (show/hide), check each answer, and
re-check everything before saving, because no browser code is there to do it.

It's also worth having for every channel, because today `FinalSubmitService` saves whatever
the browser sends without re-checking the rules.

Two extra brakes on the outside channels:
- They're **beta**.
- In production they need **usage-based billing** switched on by the customer, and they're
  **signed-in Salesforce users only** (no guests).

## Not verified (said plainly)

- GA vs beta for CLT editor LWCs in Lightning Experience and Enhanced Chat v2, and for HXL itself.
- Exact Agentforce / Enhanced Chat SKUs a subscriber needs.
- Whether `McpServerDefinition` (the custom MCP server) can ship in a managed package, and how a
  subscriber org references a *packaged* widget (docs show only `@widget/c/...` for local-org
  widgets).
- Teams setup details (the official help link returned "page not found").
- The Enhanced Chat guest-user and v1-vs-v2 claims come from search excerpts of official Help
  pages. The Help article bodies didn't render in the browser.
