# Theme similarity review — October 18, 2026

The 32 built-in themes contain eight overlapping visual families (29 themes) and three stronger individual designs. These are review groupings, not changes to the app. Similarity is judged with the same content and layout; a different accent or small radius/shadow adjustment is treated as a variation, not a new design.

## Evidence and limits

- Reviewed all 32 recipes in `force-app/main/default/lwc/finalThemeCatalog/finalThemeCatalog.js` and the typography, radius, shadow, and density scales in `finalThemeEngine.js`.
- Visually compared all 32 saved public desktop screenshots with the same Freeform / Scroll content from the October 17 audit. The four contact sheets below are assembled from those existing captures, not new live captures.
- Several image-backed recipes appear with flat fallback backgrounds in those screenshots. Their image configuration is therefore accounted for from source, not claimed as visually verified. This makes photo-dependent similarity provisional.
- The catalog's layout field is affinity metadata; it does not force layout. Names containing Stepper, Side-Nav, or Split-Hero should not be treated as evidence of a different form design.
- All 32 use comfortable density. Thirty use system typography; Editorial Ivory uses serif display typography, and Neon Nights uses geometric typography. Thirty-one use hairline borders; Neo-Brutalism uses bold borders. Thirty-one have no procedural texture or mesh; Neon Nights adds both. Photographic page images are separate from procedural texture.

## Complete grouping

| Group | Themes | Similarity and actual differences |
|---|---|---|
| 1. Clean light forms — 6 | Nordic Minimalist; Steel Slate; Steel Side-Nav; Tech Startup Nav; Forest Moss; Nordic Snow Stepper | **Very high.** White panel, pale neutral page, system type, thin borders. Primarily accent/ink color, 8–16 px radius, and soft versus medium shadow. Nordic Minimalist, Steel Slate, and Steel Side-Nav are the tightest subgroup. |
| 2. Soft colored light forms — 3 | Warm Terracotta; Sandstone & Copper; Lavender Mist | **High in design, moderate in palette.** The same basic light form as group 1, with cream/peach/lavender surroundings and warmer or purple ink. Radius varies from 4 to 16 px. These could be color variants within group 1 rather than a separate family. |
| 3. Solid dark forms — 4 | Dracula Dark; Tokyo Midnight; Neo-Mint Stepper; Cyber Midnight Split-Hero | **Very high for the first three.** Dark opaque panel, light text, thin borders, floating shadow. Pink/cyan/mint accents and 4–8 px corners account for most differences. Cyber adds a tech-image hero configuration, so its similarity is conditional when that hero is displayed. |
| 4. Terminal forms — 2 | Retro Terminal; Amber Terminal Stepper | **Very high.** Square corners, no shadow, colored text and outlines on almost-black surfaces. Green versus orange/amber is the central difference. Both currently use system fonts, not a dedicated monospace terminal font. |
| 5. Light image-hero forms — 3 | Marble Split-Hero; Terracotta Split-Hero; Botanical Split-Hero | **High in form design; image-dependent overall.** White panels and system typography; marble/desert/forest hero imagery, amber/orange/green accents, small radius and shadow differences. Without the hero, these closely overlap groups 1–2. |
| 6. Light glass / scenic forms — 5 | Sunset Dunes; Forest Mist; Ocean Breeze; Desert Oasis; Silk Luxury | **High in treatment; image-dependent overall.** Translucent light panel, glass effect, scene background, coordinated header colors. Main differences are image, palette, opacity, 12–20 px radius, and shadow strength. Sunset Dunes and Desert Oasis are the closest warm-colored pair. |
| 7. Dark glass / atmospheric forms — 4 | Carbon Matrix; Cosmic Vortex; Northern Lights; Bioluminescent Split | **High in treatment; moderate overall.** Dark translucent panels, glass, floating shadow, thin borders. Carbon/Cosmic/Northern use different page photos and green/purple/teal colors. Bioluminescent instead uses a gradient hero and has no page photo; keep that distinction visible when grouping. |
| 8. Light material-background forms — 2 | Marble Luxury; Vintage Paper | **Related, not strong duplicates.** Both use a light panel over a material image and no glass. Marble has a white panel, wood-image header, 4 px corners, medium shadow; Vintage has a cream nearly opaque panel, transparent header, square corners, soft shadow. This is an organizational family, not a strong merge recommendation. |

## Three themes to keep individually recognizable

| Theme | Distinction |
|---|---|
| Editorial Ivory | Similar light scaffold to groups 1–2, but actual serif display typography provides a meaningful editorial difference. It is less distinct structurally than the next two. |
| Neo-Brutalism | Bold black borders, hard offset shadow, square corners, bright yellow page. A genuinely different visual treatment. |
| Neon Nights | Geometric type, uppercase labels, more rounded controls, gradient title/button, button glow, deep shadow, heavier glass, grain, and animated neon mesh. The most differentiated recipe. |

## Strongest consolidation candidates

1. Nordic Minimalist + Steel Slate + Steel Side-Nav: one clean base with palette options.
2. Dracula Dark + Tokyo Midnight + Neo-Mint Stepper: one dark base with accent and corner options.
3. Retro Terminal + Amber Terminal Stepper: one terminal base with green/amber options.
4. Sunset Dunes + Desert Oasis: closely related warm scenic/glass variants, retaining the distinct background choices.
5. Forest Moss + Botanical Split-Hero: nearly the same light green form treatment, with a hero image added to Botanical.
6. Warm Terracotta + Terracotta Split-Hero: closely related orange-accented light form treatment, with a desert hero added to the latter.

For gallery organization, expose families first and retain the existing names as variants. Keep layout selection separate. The first three candidates are the strongest near-duplicate findings; image families need a live comparison with the images visible before deciding to remove any variants.

## All-theme visual evidence

Each sheet contains eight themes in catalog order, using the same content and Scroll layout. See the image limitation above.

![Themes 1–8](sheet-1.png)

![Themes 9–16](sheet-2.png)

![Themes 17–24](sheet-3.png)

![Themes 25–32](sheet-4.png)
