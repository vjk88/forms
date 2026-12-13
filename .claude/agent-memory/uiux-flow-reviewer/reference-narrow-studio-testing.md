---
name: narrow-studio-testing
description: How to fake a narrow / 200%-zoom Studio workspace in the browser pane without Salesforce's phone redirect, and the traps in that simulation
metadata:
  type: reference
---

Viewport widths under 768 in the browser pane emulate a phone (mobile UA) and Salesforce redirects. To get a narrow Studio workspace:
- `resize_window` 1000x900 + `document.body.style.zoom='1.5'` -> workspace ~657 CSS px AND window media queries see 1000px, so the Studio's `@media (max-width: 1100px)` top-bar rule fires (as it would at a real 200% zoom of a 1280 window).
- 1280x900 + zoom 2 gives ~640px workspace but the 1100px media rule does NOT fire, so the top bar looks different from a real 200% zoom.
- CSS `zoom` does not rescale `vh`: `calc(100vh - X)` heights come out twice as tall as at real 200% browser zoom. Compute real-zoom heights by hand (vh = window height / 2).
- Measure with getBoundingClientRect()/zoom. Reset zoom and `resize_window preset desktop` after.

Related: [[recurring-respondent-a11y-gaps]]
