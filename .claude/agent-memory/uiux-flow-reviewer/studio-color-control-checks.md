---
name: studio-color-control-checks
description: Checks for finalColorControl accent presets / contrast UI in the Studio Design panel + toolbar (learned in the 2026-10-19 theme-catalog-cut review)
metadata:
  type: project
---

finalColorControl (live final* stack) shows TWO contrast verdicts side by side: swatch dimming = accent vs the painted card (3:1, non-text), badge = label ink vs accent (4.5:1). They can disagree (Ocean Breeze: own Cyan dimmed while badge says 7.3:1 AA). Flag any UI that puts unlabeled contradictory verdicts next to each other; never dim the CURRENT value.

Recurring patterns to flag fast:
- A note/live region rendered under `lwc:if` appears/disappears on focus and pushes the badge (layout shift) and is not reliably announced; keep the element mounted with reserved height.
- Radiogroup with focus-only arrows is a deliberate deviation (each apply = one undo step); accept it, but the tab stop should follow the checked swatch.
- Gallery shows 9 themes; 23 are HIDDEN_THEMES (still render). Leaving a hidden theme via Change... is one-way except Undo; copy should say so.

**How to apply:** any change to finalColorControl, finalDesignPanel Simple accent, or finalDesignToolbar Colors menu.

- 2026-11-01 (#424/#426 review): theme dialog `themeReadability` checks accent at 4.5:1 vs EVERY surface, while the Design Colors tab chip shows one-bg ratio, so the same hex can read "Hard to read" in the dialog and "5.5:1 AA" in the pane. Dialog flags/"Automatic"/"Changed by you" sit above `c-final-color-control` with no aria-describedby. Search `revealControl` forces `advanced = true` (a Simple-mode search flips the lens).
