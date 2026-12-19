# Custom Font Loading Specification

This document outlines the architectural specifications for allowing users to upload and utilize custom brand fonts in the Forms application.

---

## 1 · Overview

To align with corporate branding requirements, form creators need the ability to apply custom typography to their public and internal forms. Since Salesforce LWC runs under Shadow DOM restrictions, standard CSS `@font-face` declarations inside components do not register globally. 

This design uses a **Custom Metadata Type (CMDT)** to define custom fonts linked to **Static Resources** (supporting both single font files and zip archives), and loads them dynamically in the global document scope (Light DOM) at runtime.

---

## 2 · Database Schema

A new Custom Metadata Type named **Form Font** (`Form_Font__mdt`) will be configured to store custom font metadata. This allows administrators to manage custom fonts in Salesforce Setup, removing manual code changes or ZIP parsing.

| Field Developer Name | Type | Description |
|---|---|---|
| `Static_Resource_Name__c` | Text(255) | DeveloperName of the Static Resource containing the font files (Required). |
| `Font_Family_Name__c` | Text(255) | The family name to register in CSS (e.g. `'Montserrat'`, `'MyBrandFont'`) (Required). |
| `Regular_File_Path__c` | Text(255) | The relative path to the regular font weight (e.g. `fonts/Montserrat-Regular.woff2`) inside the ZIP archive. (Leave blank if the Static Resource is a direct unzipped font file). |
| `Bold_File_Path__c` | Text(255) | The relative path to the bold weight file inside the ZIP archive. |
| `Fallback_Font_Stack__c` | Text(255) | Fallback stack (e.g. `sans-serif`, `serif`, `monospace`) if the font fails to load. |

---

## 3 · Runtime Font Loader (`fontLoader.js`)

A reusable JavaScript helper utility (`c/fontLoader`) will dynamically inject the custom font into the document head at runtime. Because `font-family` is an inherited CSS property, registering it globally in the Light DOM enables it to cascade into the LWC Shadow DOM.

### Ingestion Logic:
1. Prevent duplicate styling tags by generating a unique HTML `id` (e.g. `custom-font-mybrandfont`).
2. Construct the Salesforce resource path:
   * **ZIP File**: `/resource/StaticResourceName/FilePath`
   * **Single File**: `/resource/StaticResourceName`
3. Append a `<style>` element containing the `@font-face` block to the global `document.head`.

```javascript
// Example generated @font-face rules injected into <head>:
@font-face {
    font-family: 'MyBrandFont';
    src: url('/resource/brand_fonts/fonts/MyBrandFont-Regular.woff2') format('woff2');
    font-weight: normal;
    font-style: normal;
    font-display: swap;
}
@font-face {
    font-family: 'MyBrandFont';
    src: url('/resource/brand_fonts/fonts/MyBrandFont-Bold.woff2') format('woff2');
    font-weight: bold;
    font-style: normal;
    font-display: swap;
}
```

---

## 4 · Styling Hooks and Cascading Tokens

The design system maps resolved font values onto two CSS variables:
* `--c-font-display` (Form headings, section titles)
* `--c-font-body` (Labels, inputs, placeholders)

### Resolution Logic (LWC themeEngine):
If a custom font is selected, the theme engine appends it to the font stack:
```javascript
const customStack = `'${customFont.family}', ${fallbackStack}`;
return {
    '--c-font-body': customStack,
    '--c-font-display': customStack
};
```
These properties are written inline on the form's top-level container `:host` by `finalPageFrame.js`, distributing the typography across the whole stage.

---

## 5 · Builder Integration

1. **Combobox Populate**: The LWC Form Builder property panel will call an Apex controller to query `Form_Font__mdt` records and load them as options in the "Overall Form Font" combobox.
2. **Selection overrides**: Selecting a custom font writes the custom metadata ID or DeveloperName into the form's theme overrides JSON (`theme.overrides.customFont`).

---

## 6 · Security & Guest User Access

### Static Resource Public Cache
For public-facing forms, the Static Resource's cache control **must be set to Public**. If set to Private, guest users will receive authorization errors (404/503) when loading the font files.

### Content Security Policy (CSP)
If external web-font URLs (e.g. Google Fonts) are registered, the corresponding domains (`https://fonts.googleapis.com` and `https://fonts.gstatic.com`) must be added to **CSP Trusted Sites** and **Trusted URLs** in the target Salesforce Org. Using Static Resources is preferred to avoid CSP configurations.
