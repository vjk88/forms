# Calculated answers (#78): your click-by-click test sheet

**Status: live now on the dev org.** Everything below is deployed, and the guest site is republished.
Nothing waits on you. Spec: [specs/CALCULATED_ANSWERS_SPEC.md](../specs/CALCULATED_ANSWERS_SPEC.md) (§20 = as built).

**What changed, in one line each**

- A new **Calculated** item works out an answer from other answers with a Salesforce formula: a total, a score, "Pass"/"Fail", a Yes/No, a date.
- The **Edit formula** window works like Salesforce's formula editor. It has Insert question, Insert operator, a Functions list, Check syntax, and a **Try it** area with test values.
- Respondents see the value change as they type.
- On Freeform forms and Surveys, Salesforce works the answer out again when the form is sent, and saves that.
- On a **Form**, Calculated sits under **Blocks**. It only shows a value and saves nothing.

Two practice forms are ready:

- **QA #78 Calculated answers** is a Freeform ticket booking: Tickets × Ticket price × 1.1. It is public now, for test E.
- **QA #78 Calculated answers (Form)** is a Form on Opportunity: Expected revenue = Amount × Probability.

The Studio saves every change to the draft as you go. Use ↶ in the top bar, or the × on a row, to tidy up after yourself.

![Edit formula, numbered](./calculated-answers-2026-12-14/edit-formula-annotated.png)

What each number in the picture is:

1. Insert question
2. The formula box
3. Check syntax
4. A calculated answer this formula reads, shown read-only
5. The result
6. Functions
7. Apply
8. Edit formula, on the left

---

## A. Make a calculated answer (Freeform, about 5 minutes)

1. Open the **Final Forms** tab. On the **QA #78 Calculated answers** row, click **Open in Studio**.
   - **You should see:** the Studio opens on **Build**.
2. In the left column, **Fields** tab, under the questions, click **Calculated**.
   - **You should see:** a row **Calculated answer** with a grey **Calculated** tag at the bottom of the section, in the middle column.
3. Click that row.
   - **You should see:** its settings on the left: Label, **Name in formulas** (Calculated_Answer), **Result type**, **Decimal places**, **Edit formula**, **Blank answers**, **Show on the form**.
4. Set **Result type** to **Currency**, then click **Edit formula** (8 in the picture).
   - **You should see:** the **Edit formula: Calculated answer** window.
5. Click **Insert question** (1), then pick **How many tickets? · Number · Tickets**. Type ` * 10` after it.
   - **You should see:** `Tickets * 10` in the box (2).
6. Click **Check syntax** (3).
   - **You should see:** **✓ No syntax errors**.
7. Under **Try it**, type `4` in **How many tickets?**
   - **You should see:** **$40.00** in the result box (5).
8. Change the formula to `Tickets + "x"` and click **Check syntax**.
   - **You should see:** red text: "Incorrect parameter type for operator '+'. Expected Number, received Text". It names the **+** you typed, not a function.
   - Change the formula back to `Tickets * 10`.
9. Click **Apply** (7). In the preview on the right, type `4` in **How many tickets?**
   - **You should see:** your new answer shows **$40.00** under its label.
10. Tidy up: click the **×** on the **Calculated answer** row.

## B. Try it follows one calculated answer to another (same form)

1. In the middle column, click **Your total**, then click **Edit formula**.
   - **You should see:** Try it shows **How many tickets?** and **Ticket type**, and **Ticket price (Calculated)** read-only (4).
2. Type `3` and pick **VIP**.
   - **You should see:** Ticket price **$120.00** and the result **$396.00**.
3. Pick **Standard**.
   - **You should see:** **$45.00** and **$148.50**.
4. Click **Cancel**.

## C. Delete a question a formula reads (same form)

1. Click the **×** on **How many tickets?**
   - **You should see:** a warning above the outline: "“Your total” reads “How many tickets?”. It shows #Error! and Publish waits until you fix it or undo.", with **Undo** and **Dismiss**.
2. Click **Undo**.
   - **You should see:** the question is back, and the keyboard focus is on its row.

## D. Fill it in as a respondent (Lightning)

1. Open the **Final P0 Test** tab with this form: add `?c__formId=a05hk000003jbBPAAY` to the tab's address.
2. Type `3` in **How many tickets?** and pick **VIP**.
   - **You should see:** **Your total $396.00**. **Group bookings: who should we contact?** appears, because the total is over 200.
3. Pick **Standard**.
   - **You should see:** **$148.50**, and the group question goes away.
4. Pick **VIP** again and click **Submit**.
   - **You should see:** "Thank you! Your response has been recorded".
5. Open the newest submission record (FS-…).
   - **You should see:** **Ticket price $120.00** and **Your total $396.00**, worked out by Salesforce.

## E. The same, logged out (guest site)

1. In a private browser window, open `https://rev-5e-dev-ed.develop.my.site.com/form?formId=a05hk000003jbBPAAY`.
2. Type `2` and pick **VIP**.
   - **You should see:** **$264.00**.
3. Click **Submit**.
   - **You should see:** "Thank you!". The new FS-… record shows **$264.00**.
4. When you're done: this form was made public for this test. If you don't want it on the site, open it in the Studio and turn off **Public guest access** under the ⚙ (Form settings).

## F. A Form on Opportunity

![Add the field first](./calculated-answers-2026-12-14/form-add-field-first.png)

1. Open the **Final Forms** tab. On **QA #78 Calculated answers (Form)**, click **Open in Studio**.
2. In the preview, type `1000` in **Amount** and `25` in **Probability (%)**.
   - **You should see:** **Expected revenue $250.00**. Salesforce's own Expected Revenue field gives the same.
3. Click **‹ Fields** if a field's settings are open. Then open the **Blocks** tab.
   - **You should see:** **Calculated** between File Upload and Empty space. It is not in the Fields tab on a Form.
4. Click **Calculated**, click the new **Calculated answer** row, then click **Edit formula**. Open **Insert question**.
   - **You should see:** fields listed by their Salesforce names, e.g. **Amount · Currency · Amount** and **Stage · Choice · StageName**.
5. Type `Amount * TotalOpportunityQuantity` and click **Check syntax**.
   - **You should see:** red text: "Add Quantity to the form first. It can be hidden." (the picture above). Try it says the same.
6. Click **Cancel**. In **Name in formulas**, type `Description` and press Tab.
   - **You should see:** "Description is a field on this form’s object. Choose another name."
7. Tidy up: click the **×** on the **Calculated answer** row.
8. Optional: open **Final P0 Test** with `?c__formId=a05hk000003jnZ7AAI`, fill it in and **Submit**.
   - **You should see:** a new Opportunity with your Amount and Probability. Nothing extra is saved for Expected revenue.

## You can skip

- Surveys work like Freeform, plus a score setting. Nothing new to click for this change.
- Typing a letter to jump in the Functions list isn't built yet. It is DEFERRED #81.
