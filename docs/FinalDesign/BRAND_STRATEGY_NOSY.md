# Nosy: name, design and marketing strategy

**Draft, December 17, 2026. Nothing here is built.** This sits beside the [go-to-market plan](./IMPL_PLAN_GO_TO_MARKET.md), which covers the product work needed to launch. This document covers what we call it, how it looks and sounds, and how people find it.

## The short version

| | Recommendation |
| --- | --- |
| **Name** | Nosy |
| **Marketplace listing** | Nosy: Forms and Surveys |
| **Tagline** | Nosy. Ask away. |
| **Promise** | Beautiful forms and surveys, built in Salesforce, with the answers already where you work. |
| **Trust line** | Nosy by name. Discreet by nature. |
| **First customer** | A Salesforce admin whose service team needs case intake and customer feedback |
| **Look** | Today's teal, one warm coral accent, and a peeking character with a big nose |
| **Price** | $79 a month or $799 a year per Salesforce org, with everything included |
| **First step** | Clear the name legally, before the logo, the domain or the permanent package prefix |

---

## 1. Naming

### Why Nosy works

- **It's the product's job.** Forms and surveys ask questions. The name admits it with a wink.
- **It's easy.** Four letters, two syllables, and people can spell it after hearing it once.
- **It gives us a character.** The nose is a logo, a mascot and a running joke.
- **It stands apart.** The tools we'd be compared with are called SurveyVista, FormAssembly, Formstack and Titan. None of them is trying to make you smile.

### Its one real weakness

"Nosy" means prying, and some buyers collect health, money or staff information. We deal with that head-on:

1. The trust line, "Nosy by name. Discreet by nature.", sits near the top of every page that sells the product.
2. We back it with facts about where answers are stored and who can see them.
3. People filling in a form never see a Nosy joke unless the form's owner adds one.

**When to walk away from the name:** if a lawyer finds a serious conflict, or if more than about a third of the admins we interview say they'd be uncomfortable showing it to their boss. **Posy** is the backup.

### How the names fit together

| Place | Use | Notes |
| --- | --- | --- |
| Product | **Nosy** | Always a capital N. Never NOSY, nosy.ai or "Nosy Forms". |
| Marketplace listing | **Nosy: Forms and Surveys** | Salesforce's [partner guidelines](https://partners.salesforce.com/s/Partner_Branding_Guidelines.pdf) say to put your own brand in the listing name and not to use only a descriptive phrase. |
| App Launcher | **Nosy** | Description: "Forms and surveys". |
| Forms list page | **Forms & Surveys** | Already the title today. Keep it: plain words help people find their way. |
| Things people make | **Form, Survey, Freeform** | Don't rename these to anything cute. |
| Package prefix | **`nosy`**, else **`nosyforms`** | The namespace: a short code stamped on everything in the package. **It can never be changed.** |
| Web address | **nosyforms.com** | Unregistered when checked on December 17. `nosy.com` is taken. |
| Component names in the code | No change | Admins don't see them, and renaming adds risk for no gain. |

**Rules from Salesforce to respect:**

- No Salesforce product names in our product name, tagline, web address, social handles or ad keywords.
- "For Salesforce" may describe the app in smaller, plain text. It can't be part of the product name, logo or tagline.
- No "Force" in the name, and no clouds on the marketplace tile.

The copy of the guidelines we read is dated February 2018, so check the current one in the Partner Community.

### What has and hasn't been checked

- **Checked:** web searches found no form, survey or Salesforce product called Nosy.
- **Not checked:** trademark registers, app stores in other countries, social handles, and whether the package prefix is free. A common word like "nosy" is hard to rule out with web searches, so this is a first look only.

---

## 2. Who it's for and what we say

### The first customer

**A Salesforce admin, or the operations person who became one by accident.** Their service team needs a case intake form and a short feedback survey. They're not a developer, they're mid-task, and they'll be the one explaining the app to a manager and a security reviewer.

This matches the launch scope in the go-to-market plan. Nonprofits and HR teams are good second audiences: both collect lots of forms, but each brings extra needs, such as donations, signatures or sensitive records.

### Where we sit

| Option | What buyers get | Our opening |
| --- | --- | --- |
| **Salesforce Surveys** (built in) | Already there in some editions | [One comparison](https://surveyvista.com/best-salesforce-survey-tools-form-apps/) lists fewer question types and a 300-response allowance. We offer forms *and* surveys, with far more design. |
| **SurveyVista** | Built on Salesforce, [from $2,999 a year](https://surveyvista.com/pricing/) | The closest rival. We compete on looks, ease, personality and a much lower price. |
| **FormAssembly, Formstack, Jotform** | Mature, broad, well known | Their main products run outside Salesforce and connect to it. Ours lives inside. |
| **Smart Forms & Surveys, Survey Force** | Free | Good enough for basic needs. We have to look and feel clearly better within a minute. |

SurveyVista wrote that comparison and sells one of the products, so confirm each claim before repeating it in public.

### The message, in order

1. **It looks great.** Your form can look like your brand, not like a database screen.
2. **It's already in Salesforce.** Answers become records, with no connector to babysit.
3. **You can do it yourself.** No code, and the preview shows the real form.
4. **It's discreet.** Salesforce's own permissions decide who sees the answers.

Lead with looks. Every rival built on Salesforce can say "native"; very few can show a form people want to fill in.

### What we can point to today

- 7 layouts, and 32 ready-made looks in 12 families
- Create a theme from your own brand colors and fonts
- Ratings, NPS (a 0 to 10 "would you recommend us?" score), ranking, matrix and picture choices
- Answers that create or update Salesforce records, plus forms filled in ahead from a record or link
- Show-and-hide rules, file uploads, translations and calculated answers
- Public forms with built-in checks against bots

### What we must not claim yet

| Tempting claim | Why not | Say instead |
| --- | --- | --- |
| "Your data never leaves Salesforce" | The optional address search sends what's typed to Google, and file or Flow setups vary | "Answers are saved in your Salesforce org" |
| "Fully accessible" or "WCAG certified" | Testing with assistive technology is still on the launch list | "Designed with accessibility in mind", with a published list of known gaps |
| "HIPAA compliant" | That depends on the customer's setup and contracts | Nothing, until a specialist advises |
| "Unlimited responses" | Responses use the customer's own Salesforce storage and limits | "We don't charge per response" |
| "Signatures, payments, save and resume" | Not shipped | Leave them out, or list them on a public roadmap |
| "The #1" or "the only" | We can't prove it | Show the product |

---

## 3. Voice

**Nosy is a curious, funny coworker who knows when to be quiet.**

| Nosy is | Nosy is never |
| --- | --- |
| Curious | Creepy |
| Quick | Wordy |
| Warm | Sarcastic about the customer |
| Clear first, funny second | A puzzle |

### How loud to be

| Level | Where | Example |
| --- | --- | --- |
| **Loud** | Ads, social posts, event stickers | "Mind everyone's business." |
| **Playful** | Website, listing, onboarding emails | "Ask away. We'll take notes." |
| **A wink** | Empty screens and finished moments in the builder | "Nothing to be nosy about. Yet." |
| **Silent** | Errors, deleting, security, billing, support, and the forms respondents see | "Draft couldn't be saved. Your edits are still here." |

### Rules for jokes

1. The useful words always stay. Remove the joke and the message must still work.
2. One short line per screen, and it doesn't change from day to day.
3. Never joke about the answers people give, spying, gossip about real people, or data leaks.
4. If a joke needs an English idiom, rewrite it for each language or drop it.
5. Buttons say what they do. "Publish" stays "Publish".

**Phrases to avoid:** "We see everything", "We know what you did" and "Spill" anywhere near security or personal data.

---

## 4. Design

### The character

A round head peeking over an edge, with big eyes and a long nose. There's a first sketch in the [Nosy mock](./mocks/nosy-voice-mock.html).

**The sketch needs to change before it becomes a logo.** It's close to "Kilroy was here", a famous wartime doodle of a long-nosed figure peeking over a wall. That makes it hard to own. A designer should keep the idea of peeking and noticing, but give it its own shape.

Three directions to brief:

1. **The peek:** our character, redrawn so it's clearly ours. *Recommended, because it can also act, point and react.*
2. **The O:** the word "nosy" with the "o" as a curious eye. This works well as a wordmark next to the character.
3. **The nose:** one bold, simple nose. It's the most striking, but easy to mistake for a medical or perfume brand.

**The logo has to pass four tests:** readable at 16 pixels, works in one color, isn't creepy to someone seeing it cold, and doesn't resemble a Salesforce character or the cloud.

### Where the character appears

- **Yes:** marketplace tile, website, emails, stickers, and the empty forms list in the app
- **No:** next to someone's work, on error messages, or on published forms

### Color

| Role | Color | Use |
| --- | --- | --- |
| Nosy teal | `#0f766e` | Main brand color, already the builder's action color. White text on it measures 5.47:1, above the 4.5:1 accessibility minimum. |
| Ink | `#1f2937` | Text |
| Nose coral | `#ff9e8a` | The nose and small highlights in **marketing only**. Use ink text on it (7.35:1). It's too faint for text or thin lines on cream or teal. |
| Cream | `#fff8f1` | Marketing backgrounds |
| Mint | `#e8f5f2` | Soft panels, already in the builder |

**The builder stays neutral and teal.** Our [design system](./DESIGN_SYSTEM.md) keeps the tools quiet so the customer's form is the colorful thing. Coral doesn't enter the builder, except possibly inside the character's drawing.

### Type and pictures

- **Marketing:** one friendly, rounded headline typeface with a license that covers web and print, and a plain one for reading.
- **Builder:** no change.
- **Pictures:** real forms, shown large. Avoid stock photos and fake dashboards.
- **Motion:** one small peek when a page opens, switched off for people who prefer less motion.

### Our mark on customers' forms

Published forms belong to the customer, so there's **no Nosy logo on them by default**. A small "Made with Nosy" could be something the form's owner turns on. Forcing it on a paying customer's form would undercut the "looks like your brand" promise.

---

## 5. Nosy inside the app

Wording only: same screens, buttons and steps.

| Place | Line |
| --- | --- |
| Empty forms list | Nothing to be nosy about. Yet. |
| Empty archive | No old gossip here. |
| Blank new form | So, what do you want to know? |
| Field search finds nothing | We looked everywhere. No fields match. |
| No record mapping yet | Answers with nowhere to go. |
| After publishing | Published. You're officially nosy. |

Today's instructions stay under each line. The "Published" line has to cover both cases: forms for signed-in users and public forms each show their own bar.

**Later, if people like it:** a gentle nudge on very long forms ("That's 40 questions. Even we think that's a lot."). It's the best joke of the lot because it also makes the form better.

---

## 6. Price

**Owner's decision, December 17, 2026: one plan with every feature, per Salesforce org, at $79 a month or $799 a year.**

Paying yearly saves $149 (12 months at $79 is $948), which is nearly two months free. Show the yearly price first, with the monthly one beside it.

- **It's far below the closest rival.** SurveyVista starts at $2,999 a year and includes two builder licenses. Nosy is about a quarter of that.
- **It's easy to approve.** An admin can explain one number to a manager, and $79 a month is a small way to start.
- **We don't charge per response or per builder.** Answers live in the customer's own org, so more answers don't cost us much.
- **30-day free trial**, with every feature.
- **Nonprofits get 30% off:** about $55 a month or $559 a year. SurveyVista offers 15 to 30%.

**Up to 10 early customers:** $399 for the first year, in exchange for a feedback call each month and, if they're happy, a public quote. Don't tie the discount to a positive review. Tell them up front that it renews at $799.

### What we keep

Third-party guides put marketplace checkout at 15% of sales plus $0.30 per card payment. This is before support, taxes and refunds.

| Plan | Customer pays | We keep (paid by card) |
| --- | --- | --- |
| Yearly | $799 | about $679 |
| Monthly, for 12 months | $948 | about $802 |
| Early customer, first year | $399 | about $339 |

- The security review is reported at [$999 per attempt](https://kizzyconsulting.com/agentexchange-listing/) for paid apps, so two yearly sales cover one attempt.
- Keeping $100,000 a year takes about 148 yearly customers.

Confirm all the fees in your partner agreement.

### What this price asks of us

- **The app has to sell and explain itself.** At $679 a customer, there's no room for sales calls or hand-holding. Setup guides matter more than ads.
- **Support needs a limit.** Offer email support with a clear reply time. Charge separately for setup help or custom work.
- **Cheap can look risky.** Some larger companies will wonder what's missing. Answer with the security page, customer quotes and a polished listing, not with a discount.
- **Monthly customers can leave any month.** Their first month has to include a published form and real answers.

**When to look at the price again:** after 25 paying customers. If hardly anyone mentions cost, it's probably too low. Raise it for new customers and let existing ones keep theirs.

**Why not a free version?** Free tools already exist, and free users still need support. A good trial shows the difference without creating that load.

---

## 7. Marketing

### The marketplace listing is the shop window

Salesforce's marketplace was renamed from AppExchange to **AgentExchange** in April 2026, according to [several](https://appnigma.ai/blogs/what-is-salesforce-agentexchange/) industry guides. Use the current name in everything we publish, and confirm it with Salesforce first.

**Title:** Nosy: Forms and Surveys

**Short description:**
> Beautiful forms and surveys, built in Salesforce. Make it yours, share a link, and the answers land in your org.

**Full description:**
> **Ask away.**
> Nosy helps you build forms and surveys people don't mind filling in. Start with a layout, pick a look or use your own brand, and add your questions. What you see in the preview is what people get.
>
> Answers are saved in your Salesforce org. Use them to create a case, update a contact or measure how happy your customers are, with no connector to look after.
>
> Nosy by name. Discreet by nature. Your Salesforce permissions decide who sees the answers.

**Pictures, in this order:** one gorgeous finished form; the same form in three looks; the builder; an answer becoming a case; survey results.

**Video, 60 seconds:** start with an ugly form. Pick a look. Publish. Fill it in on a phone. The case appears in Salesforce. End on the peeking character and "Ask away."

### The website

One page is enough for launch:

1. **Ask away.** One sentence, a real form you can fill in, and a trial button
2. The same form changing looks
3. An answer becoming a Salesforce record
4. "Nosy by name. Discreet by nature.", with a link to plain-language security facts
5. Price: $799 a year, or $79 a month
6. Questions and answers

**The best demo is the product itself.** The sign-up form, the feedback survey and the contact form should all be made with Nosy.

### Where to show up

| Channel | What we do | Why |
| --- | --- | --- |
| **Salesforce admin communities and user groups** | Answer form questions helpfully; offer a 20-minute "fix my form" session | Admins trust other admins. Follow each group's rules on promotion. |
| **LinkedIn** | One before-and-after form makeover a week | It's visual, quick to make and shows our strongest point |
| **Short how-to videos** | "Create a case from a public form", "Send a survey when a case closes" | People search for the job, not for our name |
| **Salesforce blogs and newsletters** | Offer a useful guest article | Borrows trust we haven't earned yet |
| **Consulting partners** | A free org to demo in, and a one-page guide | One consultant can bring several customers |
| **Paid ads** | Wait | Not worth it until we know which message turns into trials |

### The signature campaign: "Form makeovers"

Admins send in an ugly form, with the private details removed. We rebuild it in Nosy and show the before and after. It's funny, it's useful, and every post is a product demo. Always get written permission, and tease the form, never the person.

### Lines to use

- Mind everyone's business.
- Professionally nosy.
- Good questions. Better answers.
- Your form has a face only a database could love.
- We ask the questions. You keep the answers.

---

## 8. The order to do it in

Each step unlocks the next. The order matters more than the dates, because legal and Salesforce reviews set their own pace.

| Step | What happens | Done when |
| --- | --- | --- |
| **1. Clear the name** | Search AgentExchange and the trademark registers, then have a trademark lawyer check software uses. Show the name to 10 admins. | The lawyer sees no serious conflict and most admins are comfortable with it |
| **2. Claim it** | Buy the web address, take the social handles, register the package prefix, and file the trademark if advised | We hold all of them |
| **3. Draw it** | Designer makes the logo, character and marketplace tile | It passes the four logo tests |
| **4. Put it in the app** | Rename the app, add the wording in section 5, and add the voice rules to the design system | Checked on every affected screen |
| **5. Make it sellable** | Finish the [launch list](./DEFERRED.md): remove the old app, build the package, add the starter report, and close the draft-access gap | An admin who's never seen it publishes a form without help |
| **6. Quiet launch** | Up to 10 early customers; fix what confuses them | 5 use it for real work, and 3 agree to be quoted |
| **7. Get reviewed** | Salesforce security review, then the listing | The listing is live |
| **8. Loud launch** | Website, video, makeovers, community posts, partner outreach | See the targets below |

Steps 3 and 5 can overlap. **Steps 1 and 2 must finish before the package is created**, because the prefix is permanent.

### Targets for the first 90 days after launch

There's no sales history yet, so these are guesses to correct, not forecasts.

| Measure | Target | If we miss it |
| --- | --- | --- |
| Trials that publish a form within a day | Half | Fix setup before spending on marketing |
| Trials that get a real answer within a week | One in three | Improve sharing and templates |
| Trials that become customers | One in ten | Revisit the trial and first-use experience |
| Monthly customers still paying after 3 months | Eight in ten | Ask the ones who left why, then fix that first |
| Marketplace reviews | 10 honest ones | Ask at the right moment: after someone's 25th response |

**The number that matters most:** how many orgs received a real answer this week. Installs are flattering; answers mean it's working.

---

## 9. What could go wrong

| Risk | What we do |
| --- | --- |
| Someone already owns the name in software | Check first; keep Posy ready |
| A serious buyer finds it childish | Trust line up high, jokes out of respondent forms, plain security page |
| The jokes get old | One line per screen, never on daily tasks |
| Free tools are "good enough" | Win on looks in the first picture |
| Support swamps a small team, especially at this price | Short how-to guides, email-only support, up to 10 early customers, no free plan at launch |
| A claim turns out to be wrong | Check every public claim against section 2 before publishing |

---

## Sources and confidence

- **Solid:** product features (checked in the code), color contrast (measured), Salesforce's 2018 naming rules (read directly), SurveyVista's published prices.
- **Second-hand:** marketplace fees and the AgentExchange rename, from industry guides rather than Salesforce.
- **Owner's decision:** the price.
- **Judgment:** the first customer, discounts, targets and channels. Customer interviews should change these.
