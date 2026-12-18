# Forms project: start here

- **Source of truth for the app:** [docs/FinalDesign/README.md](docs/FinalDesign/README.md).
- **Before you build or change ANY UI** (template or CSS of a `final*` LWC), read
  [docs/FinalDesign/DESIGN_SYSTEM.md](docs/FinalDesign/DESIGN_SYSTEM.md). §0 is the one-page version; [the mock](docs/FinalDesign/mocks/studio-formwork-system-mock.html) shows how it looks.
  Use its tokens and patterns; if a pattern you need is missing, add it to that file in the same PR.
- **Icons:** Studio icons are hand-drawn in `finalStudioIcon` (no icon library, no Salesforce fallback). Adding one? Follow DESIGN_SYSTEM.md "Icons": one meaning per drawing, named by meaning, and the icon test must pass.
- Only `final*` components are live. Never copy or extend legacy (non-`final`) components.
