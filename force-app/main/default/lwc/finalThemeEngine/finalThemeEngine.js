/**
 * finalThemeEngine — L5 token engine (ARCHITECTURE_LAYOUTS_THEMES §5).
 *
 * ONE pure function: theme properties + sparse form-level overrides → the full `--c-*`
 * token map (token contract §3.2). No DOM, no wire adapters, no component knowledge.
 *
 * Rules this module carries:
 * - It is the ONLY producer of `--c-*` values (§3.1 rule 1). Layouts consume, never write.
 * - Raw scales (spacing steps, radius sizes, type ramps, effect recipes) are JS constants
 *   in here — never emitted as CSS variables (§3.3). Only semantic tokens cross the wire.
 * - `resolveTokens(null)` → `{}` — the "no theme" render comes from finalPageFrame's
 *   neutral :host fallbacks, not from this engine.
 * - `--c-section-bg/border/shadow` emit ONLY when the global Section style (or an
 *   explicit section fill/border color) is set — unset still means "the section
 *   preset decides" (§3.1 rule 5 carve-out; global setting = owner 2026-07-11).
 * - Merge semantics (§4.3 cascade): `undefined` = not set, inherit up; `null` = an
 *   explicit value (e.g. `effects.mesh: null` turns the mesh off) and wins like any other.
 */

import {
    focusTreatment,
    focusTokens,
    stackRange,
    over,
    exact,
    parseColor,
    rangeToken,
    FOCUS_DARK,
    FULL_RANGE
} from 'c/finalFocusTreatment';
import {
    BUNDLED_FONTS,
    FONT_PAIRINGS,
    headingWeight
} from 'c/finalFontFamilies';
import {
    TEXT_AIM,
    withErrorText,
    scopeColours,
    backingFor,
    headerColours,
    inkFor,
    composite,
    ratio as readRatio
} from 'c/finalReadableText';

export const ENGINE_VERSION = 1;

// ---------------------------------------------------------------------------
// Internal scales (§3.3 — primitives stay inside the engine, never on the wire)
// ---------------------------------------------------------------------------

// Curated radius scale (§3.3 — internal, not on the wire). Themes select a key;
// the roster's raw px values quantize onto the nearest step. editorialIvory's
// `soft` (8px) is unchanged, so its snapshot stays put.
const RADIUS = {
    sharp: '0px',
    xs: '4px',
    soft: '8px',
    md: '12px',
    round: '14px',
    lg: '16px',
    xl: '20px',
    pill: '24px'
};

// How much bigger than the type scale a theme's form title is (Poster).
const TITLE_SIZES = {
    huge: 2.5
};

const DENSITY = {
    comfortable: {
        space: ['4px', '8px', '12px', '16px', '24px', '32px'],
        controlH: '44px',
        sectionPad: '20px'
    },
    compact: {
        space: ['2px', '6px', '8px', '12px', '16px', '20px'],
        controlH: '36px',
        sectionPad: '14px'
    }
};

const FONT_STACKS = {
    system: {
        body: "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
        display:
            "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    },
    editorial: {
        body: "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
        display: "Georgia, 'Iowan Old Style', 'Times New Roman', serif"
    },
    mono: {
        body: "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace",
        display:
            "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace"
    },
    geometric: {
        body: "'Avenir Next', 'Century Gothic', Futura, 'Trebuchet MS', sans-serif",
        display:
            "'Avenir Next', 'Century Gothic', Futura, 'Trebuchet MS', sans-serif"
    },
    humanist: {
        body: "Seravek, 'Gill Sans', 'Segoe UI', Verdana, sans-serif",
        display: "Seravek, 'Gill Sans', 'Segoe UI', Verdana, sans-serif"
    }
};

// ---------------------------------------------------------------------------
// Fonts (IMPL_PLAN_FONTS_AND_BRAND_THEME §A.3b)
//
// A font REFERENCE is one of:
//   { source: 'stack', key }      — a FONT_STACKS key (installed fonts)
//   { source: 'bundled', key }    — a c/finalFontFamilies family
//   { source: 'uploaded', key, family, fallback, resource, regularPath, boldPath }
//                                 — a Form_Font__mdt font, file info carried along
//
// Two regimes. LEGACY (no usable `fonts` setting at either level — every form
// and theme saved before fonts A1, and an empty `fonts: {}`): today's rules
// exactly, a merged `customFont` beats a merged `typography`. NEW (a `fonts`
// setting that resolves, at either level): each side takes the first usable
// reference, form before theme:
//   form fonts.<side> → form fonts.pairing → form customFont → form typography
//   → theme fonts.<side> → theme fonts.pairing → theme customFont → theme
//   typography → system.
// In the new regime only an explicit form `customFont: null` hides an
// inherited theme customFont (legacy also hid it behind '' or a family-less
// object, through the merge).
// ---------------------------------------------------------------------------

// Same-kind fallbacks after a bundled font's alias, so a failed download
// still looks close.
const KIND_FALLBACKS = {
    sans: FONT_STACKS.system.body,
    serif: "Georgia, 'Times New Roman', serif",
    mono: FONT_STACKS.mono.body,
    condensed: "Impact, 'Arial Narrow', sans-serif",
    cursive: "'Segoe Script', 'Brush Script MT', cursive"
};

function isPlainObject(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
}

// Own keys only: a saved key such as 'constructor' or 'toString' (Import,
// crafted JSON) must miss, never reach Object.prototype.
function ownEntry(map, key) {
    return typeof key === 'string' &&
        Object.prototype.hasOwnProperty.call(map, key)
        ? map[key]
        : undefined;
}

function uploadedRef(customFont) {
    return isPlainObject(customFont) && customFont.family
        ? { ...customFont, source: 'uploaded' }
        : null;
}

/** The CSS font stack for a reference, or null when it can't be resolved. */
function refStack(ref, side) {
    if (!isPlainObject(ref)) {
        return null;
    }
    if (ref.source === 'stack') {
        return FONT_STACKS[ref.key] ? FONT_STACKS[ref.key][side] : null;
    }
    if (ref.source === 'bundled') {
        const font = ownEntry(BUNDLED_FONTS, ref.key);
        return font
            ? `'${font.alias}', ${KIND_FALLBACKS[font.kind] || KIND_FALLBACKS.sans}`
            : null;
    }
    if (ref.source === 'uploaded' && ref.family) {
        return `'${ref.family}', ${ref.fallback || 'sans-serif'}`;
    }
    return null;
}

// A reference this side can actually use. Display-only bundled faces
// (bodySafe: false — condensed, all-caps, script) never set the body, even
// when imported or generated data asks for it.
function usableRef(ref, side) {
    if (!refStack(ref, side)) {
        return false;
    }
    if (side === 'body' && ref.source === 'bundled') {
        return ownEntry(BUNDLED_FONTS, ref.key).bodySafe !== false;
    }
    return true;
}

// The new-regime part of one level, as candidates for one side.
function fontsCandidates(level, side) {
    const fonts = isPlainObject(level.fonts) ? level.fonts : {};
    const pairing = ownEntry(FONT_PAIRINGS, fonts.pairing);
    return [fonts[side], pairing && pairing[side]];
}

/** First usable reference for one side of one level (new regime). */
function levelRef(level, side, hideCustomFont) {
    if (!isPlainObject(level)) {
        return null;
    }
    const candidates = [
        ...fontsCandidates(level, side),
        hideCustomFont ? null : uploadedRef(level.customFont),
        typeof level.typography === 'string'
            ? { source: 'stack', key: level.typography }
            : null
    ];
    const ref = candidates.find((r) => usableRef(r, side));
    // a copy: shared pairing data must never be changed downstream
    return ref ? { ...ref } : null;
}

// A level is in the new regime only when its `fonts` setting resolves to a
// usable font. An empty or broken `fonts` ({}, an unknown pairing) leaves
// the legacy rules in charge, so a reset that leaves `{}` behind changes
// nothing.
function hasUsableFonts(level) {
    return ['display', 'body'].some((side) =>
        fontsCandidates(level, side).some((r) => usableRef(r, side))
    );
}

/**
 * The font reference for each side: { display, body }. Exported for the
 * publish manifest and the Studio; resolveTokens turns them into stacks.
 */
export function resolveFontRefs(themeProps, formOverrides) {
    const theme = isPlainObject(themeProps) ? themeProps : {};
    const form = isPlainObject(formOverrides) ? formOverrides : {};
    if (!hasUsableFonts(theme) && !hasUsableFonts(form)) {
        // Legacy: the merged values, exactly as before fonts A1.
        const pick = (key) => {
            return form[key] !== undefined ? form[key] : theme[key];
        };
        const custom = uploadedRef(pick('customFont'));
        if (custom) {
            return { display: custom, body: custom };
        }
        const typography = pick('typography');
        const ref = {
            source: 'stack',
            key: FONT_STACKS[typography] ? typography : 'system'
        };
        return { display: ref, body: ref };
    }
    const hideThemeCustom = form.customFont === null;
    const system = { source: 'stack', key: 'system' };
    const side = (s) =>
        levelRef(form, s, false) ||
        levelRef(theme, s, hideThemeCustom) ||
        system;
    return { display: side('display'), body: side('body') };
}

/**
 * The CSS stack the engine writes for one reference and side (the Studio's
 * font sample shows exactly what the form will use). Null when unusable.
 */
export function fontRefStack(ref, side) {
    return usableRef(ref, side) ? refStack(ref, side) : null;
}

/**
 * Every font a form must LOAD (bundled or uploaded; installed stacks need
 * nothing), deduplicated. Publishing freezes this into `resolved.fonts`,
 * because a published form never sees its theme recipe.
 */
export function fontManifest(themeProps, formOverrides) {
    if (!themeProps && !formOverrides) {
        return [];
    }
    const refs = resolveFontRefs(themeProps, formOverrides);
    const seen = new Set();
    const out = [];
    for (const ref of [refs.display, refs.body]) {
        if (ref.source === 'stack') {
            continue;
        }
        const id =
            ref.source === 'bundled'
                ? `bundled:${ref.key}`
                : `uploaded:${ref.key || ref.family}`;
        if (!seen.has(id)) {
            seen.add(id);
            out.push(ref);
        }
    }
    return out;
}

// Curated shadow scale (§3.3). `soft`/`floating` unchanged (editorialIvory uses
// `soft`); `medium` fills the gap, `brutal` is the flat offset the Neo-Brutalism
// family needs (a hard drop, no blur).
const SHADOWS = {
    none: 'none',
    soft: '0 8px 24px rgba(15, 23, 42, 0.08)',
    medium: '0 10px 30px rgba(15, 23, 42, 0.12)',
    floating: '0 18px 48px rgba(15, 23, 42, 0.16)',
    brutal: '5px 5px 0 rgba(0, 0, 0, 0.9)',
    // Immersive dark-scene lift (Neon Nights) — reads only against dark pages.
    deep: '0 30px 80px -20px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.25)'
};

const BORDER_WIDTHS = {
    hairline: '1px',
    bold: '2px'
};

// Global Section style (owner 2026-07-11): ONE Design-mode pick paints every
// section, overriding the per-section preset classes via the --c-section-*
// tokens they already read as var() overrides. The recipes ARE the presets'
// own fallbacks (finalSectionRenderer.css) — same ink-tint color-mix, so the
// global pick and the class-decided look can never drift apart. 'flat' stays
// class-only (its zero side-padding is structural, not expressible in these
// three tokens).
// bgPct/borderPct: the same recipes as JS mix() fractions — they feed the
// guaranteed-hex swatch companions (a color-mix() string means nothing to a
// color picker; round-2 audit).
const SECTION_LOOKS = {
    plain: {
        bg: 'transparent',
        border: 'none',
        shadow: 'none',
        bgPct: 0,
        borderPct: 0
    },
    card: {
        bg: 'color-mix(in srgb, var(--c-text) 4%, transparent)',
        border: '1px solid color-mix(in srgb, var(--c-text) 12%, transparent)',
        shadow: '0 1px 2px rgba(15, 23, 42, 0.05)',
        bgPct: 0.04,
        borderPct: 0.12
    },
    boxed: {
        bg: 'color-mix(in srgb, var(--c-text) 7%, transparent)',
        border: 'none',
        shadow: 'none',
        bgPct: 0.07,
        borderPct: 0
    },
    outline: {
        bg: 'transparent',
        border: '1px solid color-mix(in srgb, var(--c-text) 18%, transparent)',
        shadow: 'none',
        bgPct: 0,
        borderPct: 0.18
    },
    subtle: {
        bg: 'color-mix(in srgb, var(--c-text) 3%, transparent)',
        border: 'none',
        shadow: 'none',
        bgPct: 0.03,
        borderPct: 0
    }
};

// Fit is the property the user picks; size+repeat are the tokens it resolves to.
// The user's image owns these two tokens EXCLUSIVELY — effects never touch them (§2.1).
const PAGE_FIT = {
    cover: { size: 'cover', repeat: 'no-repeat' },
    contain: { size: 'contain', repeat: 'no-repeat' },
    tile: { size: 'auto', repeat: 'repeat' }
};

// A mesh is up to three SINGLE-layer gradients feeding three FIXED .fx slots
// (`--c-fx-mesh-1..3`). One token = one layer (§3.1 rule 2) — layer slots can
// never shift, which is what killed the old image-fit bug class.
const MESHES = {
    aurora: [
        'radial-gradient(60% 45% at 12% 8%, rgba(45, 212, 191, 0.2), transparent 68%)',
        'radial-gradient(55% 45% at 88% 14%, rgba(129, 140, 248, 0.18), transparent 68%)',
        'radial-gradient(70% 55% at 50% 102%, rgba(251, 191, 36, 0.12), transparent 72%)'
    ],
    dusk: [
        'radial-gradient(65% 50% at 15% 12%, rgba(244, 114, 182, 0.16), transparent 70%)',
        'radial-gradient(60% 50% at 85% 90%, rgba(99, 102, 241, 0.18), transparent 70%)',
        'radial-gradient(50% 40% at 60% 0%, rgba(56, 189, 248, 0.12), transparent 72%)'
    ],
    // Neon Nights (design-explorations/04): four saturated blobs on a near-black
    // page — the only preset that uses the fourth slot. Alphas are authored at
    // full look strength; pair with meshBlend:'screen' for the glow.
    // Alphas are authored HOT because this preset ships with meshBlur 60 —
    // the blur spreads the ink, roughly halving perceived intensity (the
    // mockup blurs full-alpha solid blobs).
    neon: [
        'radial-gradient(50% 50% at 6% 2%, rgba(122, 92, 255, 0.85), transparent 70%)',
        'radial-gradient(45% 45% at 94% 10%, rgba(255, 46, 147, 0.8), transparent 70%)',
        'radial-gradient(48% 48% at 30% 104%, rgba(22, 224, 196, 0.8), transparent 72%)',
        'radial-gradient(34% 34% at 82% 96%, rgba(255, 177, 61, 0.7), transparent 70%)'
    ]
};

// Every preset's blob colors, in slot order — the panel shows these as the
// LIVE picker values while a preset is active (owner 2026-07-08: "Neon is
// still fixed colors" — editing any blob converts the mesh to 'custom',
// seeded from the preset the user was looking at, never a surprise palette).
export const MESH_SEEDS = {
    aurora: ['#2dd4bf', '#818cf8', '#fbbf24'],
    dusk: ['#f472b6', '#6366f1', '#38bdf8'],
    neon: ['#7a5cff', '#ff2e93', '#16e0c4', '#ffb13d']
};

// Custom mesh (owner plan B4): mesh:'custom' builds blobs from the user's own
// colors over the neon GEOMETRY. Alphas adapt to the blur treatment — blurred
// layers are authored hot (blur spreads the ink), unblurred stay moderate.
const MESH_GEOMETRY = [
    { g: '50% 50% at 6% 2%', hot: 0.85, base: 0.55 },
    { g: '45% 45% at 94% 10%', hot: 0.8, base: 0.5 },
    { g: '48% 48% at 30% 104%', hot: 0.8, base: 0.5 },
    { g: '34% 34% at 82% 96%', hot: 0.7, base: 0.45 }
];

function customMesh(colors, blurred) {
    // Tolerate both array and {0:..,1:..} object form (sparse-override paths).
    const list = Array.isArray(colors)
        ? colors
        : colors && typeof colors === 'object'
          ? Object.keys(colors)
                .sort()
                .map((k) => colors[k])
          : [];
    // POSITIONAL — an empty slot stays null so mesh tokens 1..4 never shift.
    return MESH_GEOMETRY.map((slot, i) => {
        if (!list[i]) {
            return null;
        }
        return `radial-gradient(${slot.g}, ${rgba(list[i], blurred ? slot.hot : slot.base)}, transparent 70%)`;
    });
}

// A texture is ONE self-tiling layer (intrinsic-size SVG data URI — tiles naturally,
// needs no background-size, so it can never collide with the image's fit tokens).
// Intensity parametrizes the ink opacity (owner QA 2026-07-07: the fixed 0.05
// was invisible on most backgrounds; FormStudio had Texture Intensity).
const EFFECT_INTENSITY = {
    subtle: { texture: 0.05, meshBoost: 1 },
    medium: { texture: 0.12, meshBoost: 2 },
    strong: { texture: 0.22, meshBoost: 3.2 }
};

function textureLayer(kind, intensity) {
    const o = (EFFECT_INTENSITY[intensity] || EFFECT_INTENSITY.subtle).texture;
    if (kind === 'dots') {
        return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='22'%3E%3Ccircle cx='2' cy='2' r='1.1' fill='%23111827' fill-opacity='${o}'/%3E%3C/svg%3E")`;
    }
    if (kind === 'grid') {
        return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28'%3E%3Cpath d='M28 0H0v28' fill='none' stroke='%23111827' stroke-opacity='${o}'/%3E%3C/svg%3E")`;
    }
    // Film grain: SVG turbulence noise — grayscale, so it reads on BOTH light
    // and dark pages (dots/grid carry dark ink and vanish on dark themes).
    if (kind === 'grain') {
        return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='${o}'/%3E%3C/svg%3E")`;
    }
    return null;
}

/** Scale every rgba alpha in a mesh gradient by the intensity boost (cap 0.6). */
function boostMesh(layer, intensity) {
    const boost = (EFFECT_INTENSITY[intensity] || EFFECT_INTENSITY.subtle)
        .meshBoost;
    if (boost === 1) {
        return layer;
    }
    return layer.replace(
        /rgba\((\d+), ?(\d+), ?(\d+), ?([0-9.]+)\)/g,
        (m, r, g, b, a) =>
            `rgba(${r}, ${g}, ${b}, ${Math.min(Number(a) * boost, 0.6).toFixed(3)})`
    );
}

// The engine's own defaults for gaps a (sparse) theme leaves open. These are NOT the
// no-theme neutrals — those live at finalPageFrame :host (§3.1 rule 5).
const DEFAULT_PROPS = {
    palette: {
        accent: '#0d9488',
        pageBg: '#f4f7f5',
        contentBg: '#ffffff',
        text: '#1f2937',
        textWeak: '#6b7280',
        headerBg: 'transparent'
    },
    typography: 'system',
    // Custom brand font (CUSTOM_FONTS.md): { key, family, fallback, resource,
    // regularPath, boldPath }. The engine only TYPESETS it (family + fallback
    // into the font tokens); registering the @font-face is finalFontLoader's
    // job at the render site. Wins over `typography` when set.
    customFont: null,
    // Field chrome (owner QA 2026-07-07, FormStudio port): input shell style
    // and theme-level label defaults. Per-element label config still wins in
    // the renderer; these set the form-wide default.
    fieldStyle: 'outline', // outline | underline | filled
    // Input-corner override (radius KEY): unset = inputs share --c-radius.
    // Lets a theme pair a curvy card with tighter inputs (Neon Nights: pill/round).
    fieldRadius: null,
    // Page-canvas corner rounding (radius KEY) — EMBEDDED contexts only (the
    // LEX tab paints the scene as a deliberate rounded canvas; the guest page
    // owns the viewport and stays square/full-bleed). Conditional token.
    pageRadius: null,
    // Form title size (TITLE_SIZES key); unset = the type scale's own size.
    // Conditional token.
    titleSize: null,
    labelPosition: 'top', // top | left
    labelStyle: 'default', // default | monoCaps | mutedSm | caps
    // Global section look (plain|card|boxed|outline|subtle): null = each
    // section's own preset class decides (the §3.1 rule 5 carve-out).
    sectionStyle: null,
    // 'none' hides section borders outright — beats the look AND a custom
    // border color (owner 2026-07-12).
    sectionBorder: null,
    // 'hidden' hides every section title row (owner 2026-07-31); null = show.
    sectionHeaders: null,
    radius: 'soft',
    border: 'hairline',
    density: 'comfortable',
    effects: {
        shadow: 'soft',
        glass: false, // false | true (14px) | number (custom blur px)
        texture: null,
        mesh: null,
        textureIntensity: 'subtle',
        meshIntensity: 'subtle',
        meshAnimate: false, // slow blob drift (pageFrame pauses on reduced motion)
        meshBlend: 'normal', // 'screen' = luminous blobs (dark pages only — screen on white is invisible)
        meshBlur: 0 // px; >0 = truly soft blobs — layers oversize (bleed) and blur, clipped by .fx
    },
    fieldStates: { error: '#b42318', required: '#b42318' },
    pageImage: {
        url: null,
        fit: 'cover',
        position: 'center',
        scrim: 0,
        opacity: 100
    }
};

// Gradient surfaces (owner QA 2026-07-07, FormBuilder pattern): a gradient is
// { type: 'linear'|'radial', angle: 0-360, start: hex, end: hex } stored at
// palette.pageBgGradient / contentBgGradient / headerBgGradient. It paints as
// a background-image layer ABOVE the surface's solid color (which stays the
// fallback + the ink-derivation base for borders/contrast).
/**
 * A theme's header photo as background layers (palette.headerImage, a
 * portable `/resource/formThemeAssets/…` address that finalThemeAssets swaps
 * at paint time). `veil` 0–1 lays a black wash over the photo so white header
 * text stays readable; each photo theme's veil is measured against its image.
 * Null when there's no photo, so the token is dropped and CSS uses `none`.
 */
function headerImageLayer(url, veil) {
    if (typeof url !== 'string' || !url) {
        return null;
    }
    const v = Math.min(Math.max(Number(veil) || 0, 0), 1);
    const photo = `url("${url}")`;
    return v > 0
        ? `linear-gradient(rgba(0, 0, 0, ${v}), rgba(0, 0, 0, ${v})), ${photo}`
        : photo;
}

function gradientLayer(g, fillOpacity) {
    if (!g || !g.start || !g.end) {
        return 'none';
    }
    const start = withFillOpacity(g.start, fillOpacity);
    const end = withFillOpacity(g.end, fillOpacity);
    if (g.type === 'radial') {
        return `radial-gradient(circle at 50% 0%, ${start}, ${end})`;
    }
    const angle = Number.isFinite(Number(g.angle)) ? Number(g.angle) : 135;
    return `linear-gradient(${angle}deg, ${start}, ${end})`;
}

/**
 * Banner image layer (header + split-hero pane, owner bug 2026-10-18). The
 * banner paints on its OWN element behind the content, with real CSS opacity,
 * so the surface's fill (solid + gradient, each at Fill opacity) shows through
 * as the image fades. The old recipe faked the fade with a --c-header-bg veil
 * over the image: a no-op on the 18 themes whose header fill is transparent,
 * blind to the gradient fill, and invalid CSS when the fill is a gradient
 * string. Returns '' when there is no image (callers render no layer).
 */
export function bannerLayerStyle(image) {
    const img = image && image.url;
    if (!img) {
        return '';
    }
    const url = String(img).replace(/"/g, '%22');
    // Only a real number counts: Number(null) and Number('') are 0, which
    // would hide the banner for a blank saved value.
    const o = image.opacity;
    const raw =
        typeof o === 'number' || (typeof o === 'string' && o.trim() !== '')
            ? Number(o)
            : NaN;
    const pct = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 100) : 100;
    return `background-image: url("${url}"); opacity: ${pct / 100};`;
}

// Fill opacity (owner QA 2026-07-08): each surface FILL can go translucent so
// the layers behind show through (card/header over the page backdrop). Wraps
// at token emission only — ink derivation (borders, onColor, the page veil)
// keeps reading the raw fill. color-mix because theme fills aren't always hex
// (rgba and color-mix strings exist in the catalog); at 100/unset the color
// passes through untouched so existing themes emit byte-identical tokens.
function glassPx(g) {
    if (g === true) {
        return '14px';
    }
    const n = Number(g);
    return Number.isFinite(n) && n > 0 ? `${Math.min(n, 60)}px` : '0px';
}

function withFillOpacity(color, pct) {
    const n = Number(pct);
    if (!color || !Number.isFinite(n) || n >= 100) {
        return color;
    }
    return `color-mix(in srgb, ${color} ${Math.max(n, 0)}%, transparent)`;
}

// ---------------------------------------------------------------------------
// Color utilities (deterministic JS — no color-mix() on the wire)
// ---------------------------------------------------------------------------

function hexToRgb(hex) {
    if (typeof hex !== 'string') {
        return null;
    }
    const h = hex.trim().replace(/^#/, '');
    const full =
        h.length === 3
            ? h
                  .split('')
                  .map((c) => c + c)
                  .join('')
            : h;
    if (!/^[0-9a-fA-F]{6}$/.test(full)) {
        return null;
    }
    return {
        r: parseInt(full.slice(0, 2), 16),
        g: parseInt(full.slice(2, 4), 16),
        b: parseInt(full.slice(4, 6), 16)
    };
}

function rgba(hex, alpha) {
    const c = hexToRgb(hex);
    return c ? `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha})` : hex;
}

/**
 * Blend `weight` of hexA into hexB (0..1). Non-hex inputs fall back gracefully:
 * an unparseable base surface (rgba/gradient glass themes) degrades to a
 * translucent tint of hexA — never full-strength hexA (loud borders).
 */
function mix(hexA, hexB, weight) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    if (!a) {
        return hexB;
    }
    if (!b) {
        return rgba(hexA, Math.min(Math.max(weight, 0), 1));
    }
    const w = Math.min(Math.max(weight, 0), 1);
    const ch = (x, y) =>
        Math.round(x * w + y * (1 - w))
            .toString(16)
            .padStart(2, '0');
    return `#${ch(a.r, b.r)}${ch(a.g, b.g)}${ch(a.b, b.b)}`;
}

/** Readable text color on the given background (YIQ brightness split). */
function onColor(hex) {
    const c = hexToRgb(hex);
    if (!c) {
        return '#111827';
    }
    const yiq = (c.r * 299 + c.g * 587 + c.b * 114) / 1000;
    return yiq >= 150 ? '#111827' : '#ffffff';
}

/** The minimum WCAG ratio for normal-size text. */
const TEXT_CONTRAST = 4.5;

/** Of dark #111827 and white, the ink with the higher measured contrast on
 *  `fill`. Falls back to onColor() when the fill isn't a hex color. */
function bestInk(fill) {
    const dark = contrastRatio('#111827', fill);
    const light = contrastRatio('#ffffff', fill);
    if (dark === null || light === null) {
        return onColor(fill);
    }
    return dark >= light ? '#111827' : '#ffffff';
}

/**
 * Text color for a colored fill (`palette[key]` on `fill`). Without
 * palette.inkMode this is today's rule exactly: the palette value, else the
 * YIQ guess. With inkMode 'contrast' (IMPL_PLAN_THEME_CATALOG_CUT P4) an ink
 * the USER set in the form's overrides always wins; an ink from the theme
 * recipe is kept only when it reaches 4.5 : 1 on the fill; anything else gets
 * bestInk(). Opt-in so hidden themes resolve byte-identically.
 */
function inkOn(pal, userPal, key, fill) {
    if (pal.inkMode !== 'contrast') {
        return pal[key] || onColor(fill);
    }
    if (userPal[key]) {
        return userPal[key];
    }
    const themeInk = pal[key];
    const ratio = themeInk ? contrastRatio(themeInk, fill) : null;
    return ratio !== null && ratio >= TEXT_CONTRAST ? themeInk : bestInk(fill);
}

/** Is this a light color? (Non-hex → treated as light — the neutral default.) */
function isLight(hex) {
    const c = hexToRgb(hex);
    if (!c) {
        return true;
    }
    return (c.r * 299 + c.g * 587 + c.b * 114) / 1000 >= 150;
}

/**
 * Ink for the platform's small icons (help, calendar, dropdown arrow) on a DARK
 * surface. Those icons also appear inside the platform's fixed-white popups (the
 * date picker's arrows, the list's check mark) and on the white box a focused
 * dropdown turns into, so the colour has to clear 3 : 1 on the dark field AND on
 * white. One mid grey does: 3.3 : 1 on white, 3.6 : 1 on the lightest dark field
 * fill in the catalog (pinned by finalThemeCatalog stateInkContrast.test.js).
 */
const ICON_ON_DARK = '#8d8d8d';

/**
 * Do fields sit on a dark surface? Judge by contentBg when it parses as hex —
 * that IS the panel inputs sit on, and colored-text themes (terminal's green)
 * fool a text-based probe. Glass/gradient surfaces fall back to the text ink.
 */
function isDarkSurface(pal) {
    const c = hexToRgb(pal.contentBg);
    if (c) {
        return (c.r * 299 + c.g * 587 + c.b * 114) / 1000 < 150;
    }
    return isLight(pal.text);
}

/** WCAG relative luminance of a hex color; null when unparseable. */
function relLuminance(hex) {
    const c = hexToRgb(hex);
    if (!c) {
        return null;
    }
    const lin = (v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
}

/**
 * WCAG 2.x contrast ratio between two hex colors (1..21), or null when either
 * side is unparseable. Exported as the ONE contrast computation — every badge
 * (Simple lens, Advanced lens, themeEditor) renders this number, never its own.
 * Threshold semantics live with the consumer (4.5 normal / 3 large text).
 */
export function contrastRatio(hexA, hexB) {
    const la = relLuminance(hexA);
    const lb = relLuminance(hexB);
    if (la === null || lb === null) {
        return null;
    }
    const hi = Math.max(la, lb);
    const lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
}

// ---------------------------------------------------------------------------
// Property merge — theme default → form-level override (§4.3; one cascade, here only)
// ---------------------------------------------------------------------------

const GROUP_KEYS = ['palette', 'effects', 'fieldStates', 'pageImage'];

/** Theme layers merged in order (later wins), one level into the grouped
 *  keys. Exported for previews that draw a form's theme with its overrides. */
export function mergeProps(...layers) {
    const out = { palette: {}, effects: {}, fieldStates: {}, pageImage: {} };
    for (const layer of layers) {
        if (!layer || typeof layer !== 'object') {
            continue;
        }
        for (const [key, value] of Object.entries(layer)) {
            if (value === undefined) {
                continue;
            }
            if (GROUP_KEYS.includes(key)) {
                if (value && typeof value === 'object') {
                    for (const [gk, gv] of Object.entries(value)) {
                        if (gv !== undefined) {
                            out[key][gk] = gv;
                        }
                    }
                }
            } else {
                out[key] = value;
            }
        }
    }
    return out;
}

// ---------------------------------------------------------------------------
// Readable text (IMPL_PLAN_TEXT_CONTRAST v7, PR A: the card scope)
// ---------------------------------------------------------------------------

/** Per-channel box around colours: [darkest, lightest]. A blend between
 *  colours (a gradient) never leaves the box of its stops. */
function rangeBox(ends) {
    const cs = ends.map(parseColor).filter(Boolean);
    if (!cs.length) {
        return null;
    }
    const hex = (pick) =>
        `#${['r', 'g', 'b']
            .map((k) =>
                Math.round(pick(...cs.map((c) => c[k])))
                    .toString(16)
                    .padStart(2, '0')
            )
            .join('')}`;
    return [hex(Math.min), hex(Math.max)];
}

/** A colour at a Fill opacity (0-100) as rgba, or null when it can't parse. */
function atOpacity(color, pct) {
    const c = parseColor(color);
    if (!c) {
        return null;
    }
    const n = Number(pct);
    const a = c.a * (Number.isFinite(n) && n < 100 ? Math.max(n, 0) / 100 : 1);
    return `rgba(${c.r}, ${c.g}, ${c.b}, ${a})`;
}

/** A gradient's two stops over `range`, as one box (null: no gradient). */
function gradientOver(g, fillOpacity, range) {
    if (!g || !g.start || !g.end) {
        return null;
    }
    const start = atOpacity(g.start, fillOpacity);
    const end = atOpacity(g.end, fillOpacity);
    return start && end
        ? rangeBox([...over(start, range), ...over(end, range)])
        : null;
}

/**
 * The text treatment for one resolved theme: muted text, accent words, accent
 * marks, idle stars, derived labels and the toast's ink, each moved toward the
 * main text until it reads on every surface of the CARD scope. Written only
 * for eligible themes (inkMode 'contrast' or a brand recipe), always with the
 * `--c-text-treatment` marker listing the roles it may adjust. An old
 * published snapshot (frozen tokens, no marker) never changes: every CSS
 * reader of the new tokens falls back to today's value.
 * Returns the tokens to merge ({} when the theme isn't eligible).
 */
// The readable-text result depends only on these inputs, and the Studio
// resolves on every edit (most edits touch no colour): remember a few.
const READABLE_CACHE = new Map();

function readableTextTokens(input) {
    const key = JSON.stringify([
        input.pal,
        input.userPal,
        input.eligible,
        input.labelStyle,
        input.cardRange,
        input.pageRange,
        input.fieldFills,
        input.onAccent
    ]);
    if (!READABLE_CACHE.has(key)) {
        if (READABLE_CACHE.size > 50) {
            READABLE_CACHE.clear();
        }
        READABLE_CACHE.set(key, computeReadableText(input));
    }
    return { ...READABLE_CACHE.get(key) };
}

function computeReadableText({
    pal,
    userPal,
    eligible,
    labelStyle,
    cardRange,
    pageRange,
    fieldFills,
    onAccent
}) {
    if (!eligible || !parseColor(pal.text)) {
        return {};
    }
    const text = pal.text;
    // the author's own muted colour always wins (owner ruling 2026-10-25), and
    // a Muted small / Caps label that inherits it keeps inheriting it
    const mutedRole = !userPal.textWeak;
    const labelRole =
        mutedRole &&
        !pal.labelColor &&
        (labelStyle === 'mutedSm' || labelStyle === 'caps');
    const out = {
        '--c-text-treatment': [
            ...(mutedRole ? ['muted'] : []),
            'accent',
            ...(labelRole ? ['label'] : [])
        ].join(' '),
        '--c-text-src': text,
        '--c-text-weak-src': pal.textWeak
    };

    // "Toast & go" paints the main text as its fill and the card colour as
    // its ink: keep the card colour when it reads, else the readable ink
    const card = parseColor(pal.contentBg);
    const cardHex = card
        ? `#${[card.r, card.g, card.b]
              .map((v) => v.toString(16).padStart(2, '0'))
              .join('')}`
        : null;
    out['--c-toast-ink'] =
        cardHex && readRatio(cardHex, text) >= TEXT_AIM
            ? cardHex
            : inkFor(text);

    const roles = { muted: mutedRole, label: labelRole };
    // the author's own "Text on accent" is kept on a chosen fill too; the
    // marker tells sections and published snapshots (DEFERRED 44)
    const inkFixed = Boolean(userPal.onAccent);
    if (inkFixed) {
        out['--c-on-accent-fixed'] = '1';
    }
    const judge = (container) =>
        scopeColours({
            container,
            text,
            textWeak: pal.textWeak,
            accent: pal.accent,
            sectionFill: pal.sectionBg
                ? atOpacity(pal.sectionBg, pal.sectionBgOpacity) ||
                  pal.sectionBg
                : null,
            fieldFills,
            roles,
            onAccent,
            inkFixed
        });
    // Where main text can't read (a white glass card over a photo or a glow,
    // the open page over a photo), the text gets a backing: the look's card
    // colour, else its page colour, as faint as it can be (owner D1 = A).
    const cardFill = parseColor(atOpacity(pal.contentBg, pal.contentBgOpacity));
    const page = parseColor(pal.pageBg);
    const pageHex = page
        ? `#${[page.r, page.g, page.b]
              .map((v) => v.toString(16).padStart(2, '0'))
              .join('')}`
        : null;
    const backed = () =>
        backingFor({
            colors: [cardHex, pageHex],
            ownAlpha: cardFill ? cardFill.a : 0,
            underlay: pageRange,
            judge
        });
    const solve = (container) => {
        const first = judge(container);
        if (first.ok) {
            return { container, result: first, backing: null };
        }
        const backing = backed();
        return backing
            ? {
                  container: backing.range,
                  result: judge(backing.range),
                  backing
              }
            : { container, result: first, backing: null };
    };
    const cardScope = solve(cardRange);
    const pageScope = solve(pageRange);
    const unresolved = [
        ...(cardScope.result.ok ? [] : ['card']),
        ...(pageScope.result.ok ? [] : ['page'])
    ];
    if (unresolved.length) {
        out['--c-text-unresolved'] = unresolved.join(' ');
    }

    // the card (every layout but the One at a time open page)
    if (cardScope.result.ok) {
        Object.assign(out, cardScope.result.tokens);
        out['--c-text-under'] = rangeToken(cardScope.container);
        if (cardScope.result.tokens['--c-mark-idle']) {
            // idle stars and hearts are outlines; thumb emoji go grey
            out['--c-mark-idle-fill'] = 'transparent';
            out['--c-mark-idle-opacity'] = '1';
            out['--c-mark-idle-filter'] = 'grayscale(1) opacity(0.55)';
        }
        // the untouched slider value must not pass for an answer
        if (cardScope.result.italic) {
            out['--c-idle-value-style'] = 'italic';
        }
        if (cardScope.backing) {
            // every card painter reads these (plan §4.4): the card's fill
            // becomes the backing, with no gradient on top
            out['--c-card-backing'] = cardScope.backing.css;
            out['--c-card-backing-image'] = 'none';
            out['--c-card-backing-on'] = '1';
        }
    }
    // The header: title and description on the header's own surface (its
    // fill, gradient or photo) over the card, or over the page itself on the
    // One at a time open page. Where they can't read (a photo header, an
    // author's banner, a photo page), a text plate goes behind them in the
    // card's colour, else the header's, else the page's, as faint as it can
    // be (owner 2026-10-27; card first since IMPL_PLAN_HEADER_FADE, owner
    // 2026-10-31: the plate now feeds a soft wash, and a white wash reads
    // clean where a grey header fill went muddy).
    const headerFill = parseColor(
        atOpacity(pal.headerBg, pal.headerBgOpacity) || ''
    );
    const headerHex =
        headerFill && headerFill.a > 0
            ? `#${[headerFill.r, headerFill.g, headerFill.b]
                  .map((v) => v.toString(16).padStart(2, '0'))
                  .join('')}`
            : null;
    const headerSurface = (base) => {
        let r = base;
        if (headerFill && headerFill.a > 0) {
            r = over(atOpacity(pal.headerBg, pal.headerBgOpacity), r);
        }
        r = gradientOver(pal.headerBgGradient, pal.headerBgOpacity, r) || r;
        if (pal.headerImage) {
            const v = Math.min(
                Math.max(Number(pal.headerImageVeil) || 0, 0),
                1
            );
            r = over(`rgba(0, 0, 0, ${v})`, FULL_RANGE);
        }
        return r;
    };
    const tg = pal.headerTitleGradient;
    const titleStops =
        tg && Array.isArray(tg.stops) && tg.stops.length >= 2
            ? tg.stops
                  .map((stop) => String(stop).trim().split(/\s+/)[0])
                  .filter((c) => parseColor(c))
            : null;
    const headerRoles = {
        title: !userPal.headerText && !(!pal.headerText && userPal.text),
        desc:
            !userPal.headerTextWeak &&
            !(!pal.headerTextWeak && userPal.textWeak)
    };
    const headerJudge = (container) =>
        headerColours({
            container,
            title: pal.headerText || text,
            titleStops,
            desc: pal.headerTextWeak || pal.textWeak,
            roles: headerRoles
        });
    const headerSolve = (surface) => {
        const first = headerJudge(surface);
        if (first.ok) {
            return { result: first, plate: null };
        }
        const solveHeader = (colors) => {
            const plate = backingFor({
                colors,
                ownAlpha: 0.01,
                underlay: surface,
                judge: headerJudge
            });
            return plate ? { result: headerJudge(plate.range), plate } : null;
        };
        // The card's colour first (a white wash on light looks), but only
        // where the title keeps its own ink: on a dark photo pane with white
        // type a white wash would flip the title to black, so those keep the
        // header's colour first, exactly as before.
        const cardFirst = cardHex ? solveHeader([cardHex]) : null;
        if (cardFirst && cardFirst.result.wordsSteps === 0) {
            return cardFirst;
        }
        return (
            solveHeader([headerHex, cardHex, pageHex].filter(Boolean)) || {
                result: first,
                plate: null
            }
        );
    };
    const headerHasSurface = Boolean(
        (headerFill && headerFill.a > 0) ||
        (pal.headerBgGradient &&
            pal.headerBgGradient.start &&
            pal.headerBgGradient.end) ||
        pal.headerImage
    );
    const headerScopes = {
        // inside the card (every layout but the open page)
        '': headerSolve(
            headerSurface(cardScope.result.ok ? cardScope.container : cardRange)
        ),
        // One at a time open page: the header sits on the page itself
        '-page': headerSolve(headerSurface(pageRange)),
        // a form's own banner photo: unknown, whatever is under it
        '-banner': headerSolve(FULL_RANGE)
    };
    Object.entries(headerScopes).forEach(([suffix, scope]) => {
        if (!scope.result.ok) {
            unresolved.push(`header${suffix}`);
            return;
        }
        Object.entries(scope.result.tokens).forEach(([k, v]) => {
            out[`${k}${suffix}`] = v;
        });
        // the plate's colour feeds the header text fade (IMPL_PLAN_HEADER_FADE);
        // it is never drawn as a box, so it carries no padding or size
        if (scope.plate || suffix) {
            out[`--c-header-plate${suffix}`] = scope.plate
                ? scope.plate.css
                : 'transparent';
        }
    });
    if (!headerHasSurface && headerRoles.desc && !pal.headerTextWeak) {
        if (!headerScopes[''].plate && out['--c-text-weak']) {
            out['--c-header-text-weak'] = out['--c-text-weak'];
        }
        if (
            !headerScopes['-page'].plate &&
            !pageScope.backing &&
            out['--c-text-weak-page']
        ) {
            out['--c-header-text-weak-page'] = out['--c-text-weak-page'];
        }
    }
    // the Split pane's subtitle and progress were faded; judged at full
    out['--c-pane-text-fade'] = '1';
    // the header's own colours before any change, for recalculation
    out['--c-header-text-src'] = pal.headerText || text;
    out['--c-header-text-weak-src'] = pal.headerTextWeak || pal.textWeak;
    if (unresolved.length) {
        out['--c-text-unresolved'] = unresolved.join(' ');
    }

    // the open page: its own set, swapped in by the viewer (openPageTextTokens)
    if (pageScope.result.ok) {
        Object.entries(pageScope.result.tokens).forEach(([k, v]) => {
            out[`${k}-page`] = v;
        });
        out['--c-idle-value-style-page'] = pageScope.result.italic
            ? 'italic'
            : 'normal';
        out['--c-text-under-page'] = rangeToken(pageScope.container);
        if (pageScope.backing) {
            // the question column and the top strip (progress + counter)
            out['--c-page-backing'] = pageScope.backing.css;
            out['--c-page-backing-pad'] = 'var(--c-space-5)';
            out['--c-page-backing-radius'] = 'var(--c-radius)';
            out['--c-page-backing-chip-pad'] = '2px 10px';
            out['--c-page-backing-on'] = '1';
        }
    }
    return out;
}

// ---------------------------------------------------------------------------
// The single producer
// ---------------------------------------------------------------------------

/**
 * @param {object|null} themeProps    theme-property shape (ARCH §4.1) or null = no theme
 * @param {object|null} formOverrides SPARSE same-shape deltas (spec `theme.overrides`)
 * @param {string} [sectionDefault]   the look a section without a style of its own
 *   starts with (spec `layout.sectionDefault`); Card when the form doesn't say
 * @returns {object} full `--c-*` → value map, or `{}` when nothing is themed
 */
export function resolveTokens(themeProps, formOverrides, sectionDefault) {
    if (!themeProps && !formOverrides) {
        return {};
    }
    const p = mergeProps(DEFAULT_PROPS, themeProps, formOverrides);
    const pal = p.palette;
    // inks the form author set themselves (inkOn: they always win)
    const userPal = (formOverrides && formOverrides.palette) || {};
    const fx = p.effects;
    const fs = p.fieldStates;
    const img = p.pageImage;

    const density = DENSITY[p.density] || DENSITY.comfortable;

    // ---- field chrome: input shell + label defaults (owner QA 2026-07-07) ----
    const fieldBorderColor =
        pal.fieldBorderColor || mix(pal.text, pal.contentBg, 0.3);
    const outlineBg =
        pal.fieldBg ||
        (isDarkSurface(pal) ? 'rgba(255, 255, 255, 0.06)' : '#ffffff');
    // `swatch` = the guaranteed-HEX companion the panel's Input fill picker
    // shows (round-2 audit): the painted bg can be a keyword or a translucent
    // rgba the picker can't honestly parse — so each shell composites its
    // real look over the content panel with mix() instead.
    const INPUT_SHELLS = {
        outline: {
            bg: outlineBg,
            border: fieldBorderColor,
            radius: null, // falls through to --c-radius via the CSS fallback
            shadow: 'none',
            swatch:
                pal.fieldBg ||
                (isDarkSurface(pal)
                    ? mix('#ffffff', pal.contentBg, 0.06)
                    : '#ffffff')
        },
        // the "Boutique underline": no shell, just the baseline (legacy
        // formThemes §3.2 — transparent border + inset box-shadow line)
        underline: {
            // explicit palette.fieldBg wins in EVERY shell (legacy-coverage
            // sweep 2026-07-08); the underline default stays bare
            bg: pal.fieldBg || 'transparent',
            border: 'transparent',
            radius: '0px',
            shadow: `inset 0 -1.5px 0 0 ${fieldBorderColor}`,
            // transparent shows the panel through — that IS the color you see
            swatch: pal.fieldBg || pal.contentBg
        },
        // "Flat filled": sunken surface, no border
        filled: {
            bg:
                pal.fieldBg ||
                (isDarkSurface(pal)
                    ? 'rgba(255, 255, 255, 0.08)'
                    : mix(pal.text, pal.contentBg, 0.06)),
            border: 'transparent',
            radius: null,
            shadow: 'none',
            swatch:
                pal.fieldBg ||
                (isDarkSurface(pal)
                    ? mix('#ffffff', pal.contentBg, 0.08)
                    : mix(pal.text, pal.contentBg, 0.06))
        }
    };
    const shell = INPUT_SHELLS[p.fieldStyle] || INPUT_SHELLS.outline;
    // The panel's Input fill swatch must be ONE solid hex. mix() over a
    // see-through card hands back rgba (Neon Nights: a 6% white fill on an 8%
    // white card over #08060f), and the colour box shows any rgba as its RGB
    // part — "#ffffff" — with a readability verdict measured against white.
    // Flatten every layer the eye sees: page, then card, then the fill.
    const pageSolid = composite(pal.pageBg, '#ffffff');
    const cardSolid = pageSolid ? composite(pal.contentBg, pageSolid) : null;
    const swatchSolid = cardSolid ? composite(shell.bg, cardSolid) : null;

    const LABEL_FLOWS = {
        top: {
            flow: 'column',
            basis: 'none',
            mb: density.space[0],
            gap: '0px',
            align: 'stretch'
        },
        left: {
            flow: 'row',
            basis: '0 0 10rem',
            mb: '0px',
            gap: density.space[2],
            align: 'center'
        }
    };
    const labelFlow = LABEL_FLOWS[p.labelPosition] || LABEL_FLOWS.top;
    // `size` is the LEGACY per-look size: contract v1 still emits it so
    // published snapshots stay valid, but the renderer no longer reads it —
    // the question size now comes from the layout's type scale and a look only
    // contributes a RATIO of it (`scale`: the two uppercase looks sit at 0.875
    // of the question size, the rest at 1). Delete `size` at the next contract
    // bump.
    const LABEL_LOOKS = {
        default: {
            size: '0.8125rem',
            scale: '1',
            weight: '600',
            transform: 'none',
            tracking: 'normal',
            color: pal.text,
            font: null
        },
        monoCaps: {
            size: '0.6875rem',
            scale: '0.875',
            weight: '700',
            transform: 'uppercase',
            tracking: '0.06em',
            color: pal.text,
            font: FONT_STACKS.mono.body
        },
        mutedSm: {
            size: '0.75rem',
            scale: '1',
            weight: '500',
            transform: 'none',
            tracking: 'normal',
            color: pal.textWeak,
            font: null
        },
        // Uppercase tracked SANS (Neon Nights) — monoCaps' shape without the
        // mono font; muted so the inputs carry the contrast.
        caps: {
            size: '0.74rem',
            scale: '0.875',
            weight: '600',
            transform: 'uppercase',
            tracking: '0.1em',
            color: pal.textWeak,
            font: null
        }
    };
    const labelLook = LABEL_LOOKS[p.labelStyle] || LABEL_LOOKS.default;

    const fontRefs = resolveFontRefs(themeProps, formOverrides);
    const fonts = {
        body: refStack(fontRefs.body, 'body'),
        display: refStack(fontRefs.display, 'display')
    };
    // A display face with no bold (Bebas Neue is 400 only) sets its heaviest
    // real weight, so headings never get a browser-thickened fake bold.
    // Conditional token.
    const displayWeight =
        fontRefs.display.source === 'bundled'
            ? headingWeight(fontRefs.display.key)
            : null;
    const fit = PAGE_FIT[img.fit] || PAGE_FIT.cover;
    const mesh =
        fx.mesh === 'custom'
            ? customMesh(fx.meshColors, Number(fx.meshBlur) > 0)
            : MESHES[fx.mesh] || [];
    const submitBg = pal.submitBg || pal.accent;
    const sectionLook = SECTION_LOOKS[p.sectionStyle] || null;
    // Unset global style = the look this form's sections start with.
    const sectionStart = SECTION_LOOKS[sectionDefault] || SECTION_LOOKS.card;
    const sectionSwatchLook = sectionLook || sectionStart;
    // A real translucency choice (<100) counts as a section customization —
    // it must never be an inert slider when the style is unset.
    const sectionBgOpacityOn =
        Number.isFinite(Number(pal.sectionBgOpacity)) &&
        Number(pal.sectionBgOpacity) < 100;

    // Display-title gradient ink (Neon Nights): palette.headerTitleGradient =
    // { angle, stops: ['#fff', '#d9ccff 60%', '#16e0c4'] } — stops are raw CSS
    // color-stop strings so mid-stops with positions stay expressible. Emits a
    // CONDITIONAL token pair: the gradient plus a transparent title fill (the
    // background-clip:text trick needs both or neither — a transparent title
    // with no gradient behind it is invisible text).
    const tg = pal.headerTitleGradient;
    const titleGradient =
        tg && Array.isArray(tg.stops) && tg.stops.length >= 2
            ? `linear-gradient(${
                  Number.isFinite(Number(tg.angle)) ? Number(tg.angle) : 135
              }deg, ${tg.stops.join(', ')})`
            : null;
    const scrimRaw = Number(img.scrim);
    const scrim = scrimRaw > 0 ? Math.min(scrimRaw, 100) / 100 : 0;
    // Image opacity (owner QA 2026-07-07): emulated by a pageBg-tinted veil
    // OVER the image — fading blends the image into the page fill. A slot in
    // the fixed stack, so it can never shift the image's fit tokens.
    const imgOpacityRaw = Number(img.opacity);
    const imgOpacity = Number.isFinite(imgOpacityRaw)
        ? Math.min(Math.max(imgOpacityRaw, 0), 100)
        : 100;
    const veilAlpha = img.url ? (100 - imgOpacity) / 100 : 0;
    const veilColor = veilAlpha > 0 ? rgba(pal.pageBg, veilAlpha) : null;

    // Focus (IMPL_PLAN_FOCUS_CONTRAST v5 Part B, c/finalFocusTreatment).
    // Backgrounds are ranges: anything the engine can't see (the host under a
    // translucent page, a gradient, a photo, glow layers, texture) is black to
    // white, and each known layer painted above narrows it. Paint order is
    // finalPageFrame's: page fill, gradient, image, veil, scrim, then .fx
    // (mesh, texture) ABOVE that stack, then the card.
    const focusBase = fs.focus || pal.accent;
    const fillLayer = (color, pct) => {
        const c = parseColor(color);
        if (!c) {
            return { unknown: true };
        }
        const n = Number(pct);
        const a =
            c.a * (Number.isFinite(n) && n < 100 ? Math.max(n, 0) / 100 : 1);
        return { color: `rgba(${c.r}, ${c.g}, ${c.b}, ${a})` };
    };
    const pageLayers = [
        fillLayer(pal.pageBg, pal.pageBgOpacity),
        gradientLayer(pal.pageBgGradient) !== 'none' ? { unknown: true } : null,
        img.url ? { unknown: true } : null,
        veilColor ? { color: veilColor } : null,
        scrim ? { color: `rgba(0, 0, 0, ${scrim})` } : null,
        mesh.length || textureLayer(fx.texture, fx.textureIntensity)
            ? { unknown: true }
            : null
    ];
    const pageRange = stackRange(pageLayers);
    const cardRange = stackRange([
        ...pageLayers,
        fillLayer(pal.contentBg, pal.contentBgOpacity)
    ]);
    const cardGradient =
        gradientLayer(pal.contentBgGradient, pal.contentBgOpacity) !== 'none';
    // what the outer ring can sit on, over a given background: the background
    // itself, every section look's tint, the theme's own section colour, and
    // the field fill (an underline is judged against it)
    const focusOutside = (under) => [
        under,
        ...Object.values(SECTION_LOOKS).map((look) =>
            over(rgba(pal.text, look.bgPct), under)
        ),
        ...(pal.sectionBg
            ? [
                  over(
                      fillLayer(pal.sectionBg, pal.sectionBgOpacity).color,
                      under
                  )
              ]
            : []),
        over(shell.bg, under),
        // the form's field fill too: choice chips and other fields paint it
        // even when the input style is a bare underline
        over(outlineBg, under)
    ];
    // the fills the inner ring touches: the button (and its gradient stops)
    // and the accent (selected tiles)
    const focusInside = [
        exact(submitBg),
        ...(pal.submitBgGradient &&
        pal.submitBgGradient.start &&
        pal.submitBgGradient.end
            ? [
                  exact(pal.submitBgGradient.start),
                  exact(pal.submitBgGradient.end)
              ]
            : []),
        exact(pal.accent)
    ];
    const focusToward = parseColor(pal.text) ? pal.text : FOCUS_DARK;
    const cardFocus = focusTreatment({
        base: focusBase,
        toward: focusToward,
        outside: focusOutside(cardRange),
        inside: focusInside,
        fallback: cardGradient
    });
    // the One at a time open page: no card, controls sit on the page
    const pageFocus = focusTreatment({
        base: focusBase,
        toward: focusToward,
        outside: focusOutside(pageRange),
        inside: focusInside
    });
    const focusOut = focusTokens(cardFocus, p.fieldStyle);
    const pageFocusOut = focusTokens(pageFocus, p.fieldStyle);

    const tokens = {
        // Page (finalPageFrame .page — fixed 4-layer stack, top to bottom:
        // scrim, image-opacity veil, the user's image, gradient)
        '--c-page-bg': withFillOpacity(pal.pageBg, pal.pageBgOpacity),
        '--c-page-bg-image': img.url ? `url("${img.url}")` : 'none',
        '--c-page-bg-size': fit.size,
        '--c-page-bg-position': img.position || 'center',
        '--c-page-bg-repeat': fit.repeat,
        '--c-page-scrim': scrim
            ? `linear-gradient(rgba(0, 0, 0, ${scrim}), rgba(0, 0, 0, ${scrim}))`
            : 'none',
        '--c-page-veil': veilColor
            ? `linear-gradient(${veilColor}, ${veilColor})`
            : 'none',
        '--c-page-bg-gradient': gradientLayer(
            pal.pageBgGradient,
            pal.pageBgOpacity
        ),
        // Conditional: unset = square (guest/full-bleed default; embedded CSS
        // falls back to 0)
        '--c-page-radius': RADIUS[p.pageRadius],
        // Conditional: unset = the type scale's title size
        '--c-title-scale': TITLE_SIZES[p.titleSize],

        // Effects (finalPageFrame .fx ONLY — fixed slots, one layer per token)
        '--c-fx-mesh-1': mesh[0]
            ? boostMesh(mesh[0], fx.meshIntensity)
            : 'none',
        '--c-fx-mesh-2': mesh[1]
            ? boostMesh(mesh[1], fx.meshIntensity)
            : 'none',
        '--c-fx-mesh-3': mesh[2]
            ? boostMesh(mesh[2], fx.meshIntensity)
            : 'none',
        '--c-fx-mesh-4': mesh[3]
            ? boostMesh(mesh[3], fx.meshIntensity)
            : 'none',
        // Presentation of the mesh layers, not the layers themselves: drift
        // animation is declared in pageFrame CSS and toggled via play-state;
        // 'screen' blend makes blobs luminous (Neon Nights, dark pages).
        '--c-mesh-anim': fx.meshAnimate ? 'running' : 'paused',
        '--c-mesh-blend': fx.meshBlend === 'screen' ? 'screen' : 'normal',
        // One prop, two tokens: real blur needs the layers oversized (bleed)
        // so the softened edges never show inside the clipped .fx viewport.
        '--c-mesh-filter':
            Number(fx.meshBlur) > 0
                ? `blur(${Math.min(Number(fx.meshBlur), 120)}px)`
                : 'none',
        '--c-mesh-bleed': Number(fx.meshBlur) > 0 ? '-15%' : '0',
        '--c-fx-texture':
            textureLayer(fx.texture, fx.textureIntensity) || 'none',

        // Content panel
        '--c-content-bg': withFillOpacity(pal.contentBg, pal.contentBgOpacity),
        '--c-content-bg-gradient': gradientLayer(
            pal.contentBgGradient,
            pal.contentBgOpacity
        ),
        '--c-content-border': BORDER_WIDTHS[p.border]
            ? `${BORDER_WIDTHS[p.border]} solid ${pal.borderColor || mix(pal.text, pal.contentBg, 0.16)}`
            : 'none',
        // The border COLOR alone — consumed by nothing in CSS; emitted so the
        // panel's Border color swatch shows the LIVE derived ink, never a
        // stale static hex (audit "swatch lies" fix 2026-07-11).
        '--c-border-color':
            pal.borderColor || mix(pal.text, pal.contentBg, 0.16),
        '--c-content-shadow': SHADOWS[fx.shadow] || SHADOWS.none,
        // true = legacy 14px; numbers AND numeric strings (the panel's depth
        // select writes strings) = custom depth, capped sane.
        '--c-glass-blur': glassPx(fx.glass),

        // Section — pad always; bg/border/shadow ONLY when the global Section
        // style or an explicit color/opacity is set (unset keeps the preset
        // carve-out; null values drop via the guard below). Explicit colors
        // win over the look; Fill opacity wraps whatever fill is in play
        // (every surface fill gets one — owner ruling 2026-07-08, sections
        // caught up 2026-07-12). Setting ONLY the opacity activates the
        // look the sections start with, so on Card the slider is never inert.
        '--c-section-pad': density.sectionPad,
        // Section headers (owner 2026-07-31): 'hidden' removes every title
        // row (display:none — gone from the a11y tree too). Unset = show;
        // per-section escape stays "leave the title empty".
        '--c-sec-head-display':
            p.sectionHeaders === 'hidden' ? 'none' : undefined,
        '--c-section-bg': withFillOpacity(
            pal.sectionBg ||
                (sectionLook
                    ? sectionLook.bg
                    : sectionBgOpacityOn
                      ? sectionStart.bg
                      : null),
            pal.sectionBgOpacity
        ),
        '--c-section-border':
            p.sectionBorder === 'none'
                ? 'none'
                : pal.sectionBorderColor
                  ? `1px solid ${pal.sectionBorderColor}`
                  : sectionLook
                    ? sectionLook.border
                    : null,
        '--c-section-shadow': sectionLook ? sectionLook.shadow : null,
        // Panel-only swatch companions (guaranteed hex; the painted values
        // are color-mix() strings a picker can't parse). Unset style shows
        // the per-section default look (card). Borderless looks emit no
        // border swatch — an empty picker is the honest answer there.
        '--c-section-bg-swatch':
            pal.sectionBg ||
            mix(pal.text, pal.contentBg, sectionSwatchLook.bgPct),
        '--c-section-border-swatch':
            p.sectionBorder === 'none'
                ? null
                : pal.sectionBorderColor ||
                  (sectionSwatchLook.borderPct
                      ? mix(
                            pal.text,
                            pal.contentBg,
                            sectionSwatchLook.borderPct
                        )
                      : null),

        // Field — the input surface adapts to theme darkness: a dark surface
        // gets a lifted translucent input instead of a jarring white box;
        // light surfaces stay white. (Overridable via palette.fieldBg.)
        '--c-field-bg': outlineBg,
        // A COLOR, not a border shorthand — consumers write their own
        // `1px solid var(--c-field-border)` / `background:` / SLDS hooks.
        '--c-field-border': fieldBorderColor,

        // Input shell (fieldStyle: outline | underline | filled). The renderer's
        // SLDS hooks read these with --c-field-* / --c-radius fallbacks.
        '--c-input-bg': shell.bg,
        '--c-input-border-color': shell.border,
        // Shell first (underline pins 0), then the theme's fieldRadius KEY,
        // else absent → the CSS fallback chain lands on --c-radius.
        '--c-input-radius': shell.radius ?? RADIUS[p.fieldRadius],
        '--c-input-shadow': shell.shadow,
        '--c-input-shadow-focus': focusOut['--c-input-shadow-focus'],
        // Panel-only swatch companion (guaranteed hex) — no CSS consumes it.
        '--c-input-bg-swatch': swatchSolid || shell.swatch,

        // Label defaults (labelPosition + labelStyle) — flow drives the .field
        // flex axis; look drives the label typography. Per-element classes win.
        '--c-label-flow': labelFlow.flow,
        '--c-label-basis': labelFlow.basis,
        '--c-label-mb': labelFlow.mb,
        '--c-label-gap': labelFlow.gap,
        '--c-label-align': labelFlow.align,
        '--c-label-size': labelLook.size, // legacy — nothing reads it (see LABEL_LOOKS)
        '--c-label-scale': labelLook.scale,
        '--c-label-weight': labelLook.weight,
        '--c-label-transform': labelLook.transform,
        '--c-label-tracking': labelLook.tracking,
        // explicit palette.labelColor wins over the look's derived ink
        '--c-label-color': pal.labelColor || labelLook.color,
        '--c-label-font': labelLook.font,

        '--c-field-focus': focusOut['--c-field-focus'],
        '--c-field-error': fs.error,
        '--c-field-required': fs.required,
        // Conditional (null → dropped by the guard below): only dark surfaces
        // emit it; on light ones the platform's own icon colours already pass
        // and the CSS hooks that read this token fall back to them.
        '--c-icon': isDarkSurface(pal) ? ICON_ON_DARK : null,
        '--c-control-h': density.controlH,

        // Text & brand
        '--c-text': pal.text,
        '--c-text-weak': pal.textWeak,
        '--c-accent': pal.accent,
        '--c-on-accent': inkOn(pal, userPal, 'onAccent', pal.accent),
        '--c-focus-ring': focusOut['--c-focus-ring'],
        // The focus contract (Part B). NEVER give these a CSS default: an
        // old published snapshot lacks them, and that absence is what keeps
        // old forms drawing exactly as before.
        '--c-focus-partner': focusOut['--c-focus-partner'],
        '--c-focus-shadow': focusOut['--c-focus-shadow'],
        '--c-focus-ring-inset': focusOut['--c-focus-ring-inset'],
        // focused idle emoji faces and stars show at full strength
        '--c-focus-idle-filter': 'none',
        '--c-focus-idle-opacity': '1',
        '--c-focus-outline': focusOut['--c-focus-outline'],
        '--c-input-focus-style': focusOut['--c-input-focus-style'],
        '--c-focus-base': focusBase,
        '--c-focus-under': rangeToken(cardGradient ? null : cardRange),
        '--c-focus-page-field': pageFocusOut['--c-field-focus'],
        '--c-focus-page-partner': pageFocusOut['--c-focus-partner'],
        '--c-focus-page-ring': pageFocusOut['--c-focus-ring'],
        '--c-focus-page-input': pageFocusOut['--c-input-shadow-focus'],
        '--c-focus-page-under': rangeToken(pageRange),

        // Header
        '--c-header-bg': withFillOpacity(pal.headerBg, pal.headerBgOpacity),
        '--c-header-bg-gradient': gradientLayer(
            pal.headerBgGradient,
            pal.headerBgOpacity
        ),
        // Conditional (null → dropped by the guard below, CSS falls back to
        // none): a THEME's header photo, part of the header fill — a form's
        // own banner (header.bgImage) still paints above it.
        '--c-header-bg-image': headerImageLayer(
            pal.headerImage,
            pal.headerImageVeil
        ),
        // Conditional: where the photo crops (CSS background-position), for a
        // photo whose centre is empty sky or mist. CSS falls back to center.
        '--c-header-bg-position':
            pal.headerImage && typeof pal.headerImagePosition === 'string'
                ? pal.headerImagePosition
                : null,
        '--c-header-text': pal.headerText || pal.text,
        '--c-header-text-weak': pal.headerTextWeak || pal.textWeak,
        // Conditional pair (null → dropped by the guard below, CSS falls back
        // to --c-header-text): see titleGradient above.
        '--c-header-title-gradient': titleGradient,
        '--c-header-title-fill': titleGradient ? 'transparent' : null,

        // Actions
        '--c-submit-bg': submitBg,
        '--c-submit-text': inkOn(pal, userPal, 'submitText', submitBg),
        // Gradient paints ABOVE the solid (same layering rule as the surface
        // fills); glow derives from the gradient's start (else the solid).
        '--c-submit-bg-gradient': gradientLayer(pal.submitBgGradient),
        '--c-submit-glow': pal.submitGlow
            ? `0 16px 40px -12px ${rgba(
                  (pal.submitBgGradient && pal.submitBgGradient.start) ||
                      submitBg,
                  0.6
              )}`
            : 'none',

        // Shape · space · type
        '--c-radius': RADIUS[p.radius] || RADIUS.soft,
        '--c-space-1': density.space[0],
        '--c-space-2': density.space[1],
        '--c-space-3': density.space[2],
        '--c-space-4': density.space[3],
        '--c-space-5': density.space[4],
        '--c-space-6': density.space[5],
        '--c-font-body': fonts.body,
        '--c-font-display': fonts.display,
        '--c-font-display-weight': displayWeight
    };

    // Readable text (IMPL_PLAN_TEXT_CONTRAST v7). The card's own gradient
    // paints above its fill, so text judges against the box of its stops.
    Object.assign(
        tokens,
        readableTextTokens({
            pal,
            userPal,
            eligible: pal.inkMode === 'contrast' || Boolean(p.brand),
            labelStyle: p.labelStyle,
            cardRange:
                gradientOver(
                    pal.contentBgGradient,
                    pal.contentBgOpacity,
                    cardRange
                ) || cardRange,
            pageRange,
            fieldFills: [shell.bg, outlineBg],
            onAccent: tokens['--c-on-accent']
        })
    );

    // Guard: an explicit `null`/empty palette value must never emit invalid
    // CSS (`--c-page-bg: null`). Dropping the token lets pageFrame's neutral win.
    for (const key of Object.keys(tokens)) {
        if (
            tokens[key] === null ||
            tokens[key] === undefined ||
            tokens[key] === ''
        ) {
            delete tokens[key];
        }
    }
    return withErrorText(tokens);
}

/** Token map → inline-style string for the ONE application point (finalPageFrame root). */
export function tokensToStyle(tokens) {
    return Object.entries(tokens || {})
        .map(([k, v]) => `${k}: ${v}`)
        .join('; ');
}
