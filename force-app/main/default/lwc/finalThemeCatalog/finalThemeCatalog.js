/**
 * finalThemeCatalog — L4 built-in theme data (ARCHITECTURE_LAYOUTS_THEMES §4).
 *
 * Data only: theme-property objects (§4.1 shape). Zero CSS, zero component knowledge —
 * the engine owns translation to tokens. Lives in MANAGED code so built-in recipes are
 * not browsable in a subscriber org (§4.2, decision closed 2026-07-03). Loaded by
 * BUILDER components only — the published/guest runtime uses the spec's `resolved`
 * token snapshot and never imports this module (resolve-at-publish).
 *
 * Roster source: theme-comparison.html (owner-curated; formStudio's set, cleaned).
 * Colours map raw; radius/shadow/border quantize onto the engine's named scales (§3.3).
 * `layout` = affinity metadata (classic|stepped|split) — drives gallery preview + a
 * suggested-layout default; NEVER forces a layout (themes stay decoupled, §0). Fonts are
 * `system`, except on the six looks of 2026-12-24, which use bundled fonts through
 * `fonts` (c/finalFontFamilies). Page/split images come from
 * the `formThemeAssets` static resource (guest-safe). Split themes paint their brand pane
 * via `palette.headerBg` (finalNavSplitHero consumes --c-header-bg when unconfigured).
 */
import {
    resolveTokens,
    fontManifest,
    ENGINE_VERSION
} from 'c/finalThemeEngine';
import { neutralFocusTokens } from 'c/finalFocusTreatment';

/**
 * Error message, required marker and invalid border on the DARK themes. The
 * engine's default red (#b42318) is 6.5 : 1 on a light panel but only 1.7 to
 * 2.5 : 1 on these, against 4.5 : 1 (text) and 3 : 1 (border) required. This
 * lighter red keeps the hue and clears 4.5 : 1 on the lightest dark panel plus
 * the 8 % text tint a card section adds, and 3 : 1 on every dark field fill.
 * One value for all ten keeps their errors looking alike; Neon Nights keeps
 * its own pinks (nudged lighter). Pinned for all 32 themes by
 * __tests__/stateInkContrast.test.js (cross-host audit A5 to A7).
 */
const ERROR_ON_DARK = '#ff8a80';

const THEMES = {
    editorialIvory: {
        name: 'Editorial Ivory',
        tags: ['light', 'editorial'],
        layout: 'classic',
        palette: {
            accent: '#0f766e',
            // readable ink on coloured controls (IMPL_PLAN_THEME_CATALOG_CUT P4)
            inkMode: 'contrast',
            pageBg: '#f6f4ee',
            contentBg: '#fffdf8',
            text: '#232019',
            textWeak: '#6f6a5e',
            headerBg: 'transparent',
            headerText: '#232019',
            headerTextWeak: '#6f6a5e',
            borderColor: '#dcdad4'
        },
        typography: 'editorial',
        radius: 'soft',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'soft', glass: false, texture: null, mesh: null },
        fieldStates: { focus: '#0f766e', error: '#b42318', required: '#b42318' }
    },

    // ---- Classic family -----------------------------------------------------
    nordic: {
        name: 'Nordic Minimalist',
        tags: ['light', 'minimalist'],
        layout: 'classic',
        palette: {
            accent: '#1e3a8a',
            // readable ink on coloured controls (IMPL_PLAN_THEME_CATALOG_CUT P4)
            inkMode: 'contrast',
            onAccent: '#ffffff',
            pageBg: '#f3f4f6',
            contentBg: '#ffffff',
            text: '#1f2937',
            textWeak: '#6b7280',
            headerBg: 'transparent',
            borderColor: '#d1d5db'
        },
        typography: 'system',
        radius: 'soft',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'soft', glass: false, texture: null, mesh: null }
    },

    neoBrutalism: {
        name: 'Neo-Brutalism',
        tags: ['light', 'creative'],
        layout: 'classic',
        palette: {
            accent: '#d946ef',
            // readable ink on coloured controls (IMPL_PLAN_THEME_CATALOG_CUT P4)
            inkMode: 'contrast',
            onAccent: '#ffffff',
            pageBg: '#fef08a',
            contentBg: '#ffffff',
            text: '#000000',
            textWeak: '#4b5563',
            headerBg: 'transparent',
            borderColor: '#000000'
        },
        typography: 'system',
        radius: 'sharp',
        border: 'bold',
        density: 'comfortable',
        effects: { shadow: 'brutal', glass: false, texture: null, mesh: null }
    },

    dracula: {
        name: 'Dracula Dark',
        tags: ['dark', 'creative'],
        layout: 'classic',
        palette: {
            accent: '#ff79c6',
            // readable ink on coloured controls (IMPL_PLAN_THEME_CATALOG_CUT P4)
            inkMode: 'contrast',
            onAccent: '#1e1f29',
            pageBg: '#1e1f29',
            contentBg: '#282a36',
            text: '#f8f8f2',
            textWeak: '#6272a4',
            headerBg: 'transparent',
            borderColor: '#44475a'
        },
        typography: 'system',
        radius: 'soft',
        border: 'hairline',
        density: 'comfortable',
        effects: {
            shadow: 'floating',
            glass: false,
            texture: null,
            mesh: null
        },
        fieldStates: { error: ERROR_ON_DARK, required: ERROR_ON_DARK }
    },

    terracotta: {
        name: 'Warm Terracotta',
        tags: ['light', 'editorial'],
        layout: 'classic',
        palette: {
            inkMode: 'contrast',
            accent: '#c2410c',
            onAccent: '#ffffff',
            pageBg: '#faf7f2',
            contentBg: '#ffffff',
            text: '#27272a',
            textWeak: '#71717a',
            headerBg: 'transparent',
            borderColor: '#d4d4d8'
        },
        typography: 'system',
        radius: 'xs',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'soft', glass: false, texture: null, mesh: null }
    },

    forest: {
        name: 'Forest Moss',
        tags: ['light', 'minimalist'],
        layout: 'classic',
        palette: {
            accent: '#14532d',
            onAccent: '#ffffff',
            pageBg: '#f4f7f5',
            contentBg: '#ffffff',
            text: '#1e293b',
            textWeak: '#64748b',
            headerBg: 'transparent',
            borderColor: '#cbd5e1'
        },
        typography: 'system',
        radius: 'md',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'soft', glass: false, texture: null, mesh: null }
    },

    slate: {
        name: 'Steel Slate',
        tags: ['light', 'minimalist'],
        layout: 'classic',
        palette: {
            accent: '#0f172a',
            onAccent: '#ffffff',
            pageBg: '#f1f5f9',
            contentBg: '#ffffff',
            text: '#334155',
            textWeak: '#64748b',
            headerBg: 'transparent',
            borderColor: '#cbd5e1'
        },
        typography: 'system',
        radius: 'soft',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'soft', glass: false, texture: null, mesh: null }
    },

    tokyo: {
        name: 'Tokyo Midnight',
        tags: ['dark', 'creative'],
        layout: 'classic',
        palette: {
            inkMode: 'contrast',
            accent: '#06b6d4',
            onAccent: '#0c0f1d',
            pageBg: '#0c0f1d',
            contentBg: '#161b33',
            text: '#e2e8f0',
            textWeak: '#64748b',
            headerBg: 'transparent',
            borderColor: '#1e293b'
        },
        typography: 'system',
        radius: 'xs',
        border: 'hairline',
        density: 'comfortable',
        effects: {
            shadow: 'floating',
            glass: false,
            texture: null,
            mesh: null
        },
        fieldStates: { error: ERROR_ON_DARK, required: ERROR_ON_DARK }
    },

    sandstone: {
        name: 'Sandstone & Copper',
        tags: ['light', 'editorial'],
        layout: 'classic',
        palette: {
            accent: '#7c2d12',
            // readable ink on coloured controls (IMPL_PLAN_THEME_CATALOG_CUT P4)
            inkMode: 'contrast',
            onAccent: '#ffffff',
            pageBg: '#f5e0d3',
            contentBg: '#fffdfa',
            text: '#3c1508',
            textWeak: '#8c6250',
            headerBg: 'transparent',
            borderColor: '#e7d5c7'
        },
        typography: 'system',
        radius: 'round',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'soft', glass: false, texture: null, mesh: null }
    },

    terminal: {
        name: 'Retro Terminal',
        tags: ['dark', 'minimalist'],
        layout: 'classic',
        palette: {
            accent: '#22c55e',
            // readable ink on coloured controls (IMPL_PLAN_THEME_CATALOG_CUT P4)
            inkMode: 'contrast',
            onAccent: '#000000',
            pageBg: '#000000',
            contentBg: '#000000',
            text: '#22c55e',
            textWeak: '#15803d',
            headerBg: 'transparent',
            borderColor: '#22c55e'
        },
        typography: 'system',
        radius: 'sharp',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'none', glass: false, texture: null, mesh: null },
        fieldStates: { error: ERROR_ON_DARK, required: ERROR_ON_DARK }
    },

    lavender: {
        name: 'Lavender Mist',
        tags: ['light', 'creative'],
        layout: 'classic',
        palette: {
            inkMode: 'contrast',
            accent: '#7e22ce',
            onAccent: '#ffffff',
            pageBg: '#f3e8ff',
            contentBg: '#ffffff',
            text: '#3b0764',
            textWeak: '#7b3a9c',
            headerBg: 'transparent',
            borderColor: '#e9d5ff'
        },
        typography: 'system',
        radius: 'lg',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'medium', glass: false, texture: null, mesh: null }
    },

    execNav: {
        name: 'Steel Side-Nav',
        tags: ['light', 'minimalist'],
        layout: 'classic',
        palette: {
            accent: '#1e40af',
            onAccent: '#ffffff',
            pageBg: '#f1f5f9',
            contentBg: '#ffffff',
            text: '#0f172a',
            textWeak: '#475569',
            headerBg: 'transparent',
            borderColor: '#cbd5e1'
        },
        typography: 'system',
        radius: 'soft',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'soft', glass: false, texture: null, mesh: null }
    },

    startupNav: {
        name: 'Tech Startup Nav',
        tags: ['light', 'minimalist'],
        layout: 'classic',
        palette: {
            accent: '#4f46e5',
            onAccent: '#ffffff',
            pageBg: '#f8fafc',
            contentBg: '#ffffff',
            text: '#0f172a',
            textWeak: '#64748b',
            headerBg: 'transparent',
            borderColor: '#e2e8f0'
        },
        typography: 'system',
        radius: 'md',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'medium', glass: false, texture: null, mesh: null }
    },

    // ---- Stepper family -----------------------------------------------------
    mintStepper: {
        name: 'Neo-Mint Stepper',
        tags: ['dark', 'stepped', 'minimalist'],
        layout: 'stepped',
        palette: {
            accent: '#10b981',
            onAccent: '#111827',
            pageBg: '#111827',
            contentBg: '#1f2937',
            text: '#f9fafc',
            textWeak: '#9ca3af',
            headerBg: 'transparent',
            borderColor: '#374151'
        },
        typography: 'system',
        radius: 'soft',
        border: 'hairline',
        density: 'comfortable',
        effects: {
            shadow: 'floating',
            glass: false,
            texture: null,
            mesh: null
        },
        fieldStates: { error: ERROR_ON_DARK, required: ERROR_ON_DARK }
    },

    retroStepper: {
        name: 'Amber Terminal',
        tags: ['dark', 'stepped', 'creative'],
        layout: 'stepped',
        palette: {
            inkMode: 'contrast',
            accent: '#f97316',
            onAccent: '#0c0703',
            pageBg: '#0c0703',
            contentBg: '#1a0e05',
            text: '#fb923c',
            textWeak: '#c2410c',
            headerBg: 'transparent',
            borderColor: '#ea580c'
        },
        typography: 'system',
        radius: 'sharp',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'none', glass: false, texture: null, mesh: null },
        fieldStates: { error: ERROR_ON_DARK, required: ERROR_ON_DARK }
    },

    snowStepper: {
        name: 'Nordic Snow Stepper',
        tags: ['light', 'stepped', 'minimalist'],
        layout: 'stepped',
        palette: {
            accent: '#3b82f6',
            onAccent: '#ffffff',
            pageBg: '#f0f4f8',
            contentBg: '#ffffff',
            text: '#1e293b',
            textWeak: '#64748b',
            headerBg: 'transparent',
            borderColor: '#cbd5e1'
        },
        typography: 'system',
        radius: 'lg',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'soft', glass: false, texture: null, mesh: null }
    },

    // ---- Split-hero family (pane painted via headerBg) ----------------------
    marbleSplit: {
        name: 'Quiet Studio',
        tags: ['light', 'split', 'creative', 'bgimage'],
        layout: 'split',
        palette: {
            inkMode: 'contrast',
            accent: '#d97706',
            onAccent: '#ffffff',
            pageBg: '#fafaf9',
            contentBg: '#ffffff',
            text: '#1c1917',
            textWeak: '#78716c',
            // Header photo now paints (headerImage); headerBg was a CSS url()
            // in a COLOR slot, so it was dropped. Veil measured: text 4.5:1 on
            // 98% of the photo. Solid fallback = the veiled photo's tone.
            headerBg: '#c2c1c2',
            headerImage: '/resource/formThemeAssets/marble.jpg',
            headerImageVeil: 0,
            headerText: '#1c1917',
            headerTextWeak: '#292524',
            borderColor: '#e7e5e4'
        },
        typography: 'system',
        radius: 'xs',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'medium', glass: false, texture: null, mesh: null }
    },

    cyberSplit: {
        name: 'Cyber Midnight',
        tags: ['dark', 'split', 'creative', 'bgimage'],
        layout: 'split',
        palette: {
            inkMode: 'contrast',
            accent: '#ec4899',
            onAccent: '#ffffff',
            pageBg: '#09090b',
            contentBg: '#18181b',
            text: '#fafafa',
            textWeak: '#a1a1aa',
            // Header photo now paints (headerImage); headerBg was a CSS url()
            // in a COLOR slot, so it was dropped. Veil measured: text 4.5:1 on
            // 98% of the photo. Solid fallback = the veiled photo's tone.
            headerBg: '#1c2327',
            headerImage: '/resource/formThemeAssets/tech.jpg',
            headerImageVeil: 0.45,
            headerText: '#ffffff',
            headerTextWeak: '#ffffff',
            borderColor: '#27272a'
        },
        typography: 'system',
        radius: 'xs',
        border: 'hairline',
        density: 'comfortable',
        effects: {
            shadow: 'floating',
            glass: false,
            texture: null,
            mesh: null
        },
        fieldStates: { error: ERROR_ON_DARK, required: ERROR_ON_DARK }
    },

    claySplit: {
        name: 'Pine Header',
        tags: ['light', 'split', 'editorial', 'bgimage'],
        layout: 'split',
        palette: {
            inkMode: 'contrast',
            accent: '#c2410c',
            onAccent: '#ffffff',
            pageBg: '#fdfbf7',
            contentBg: '#ffffff',
            text: '#292524',
            textWeak: '#78716c',
            // Header photo now paints (headerImage); headerBg was a CSS url()
            // in a COLOR slot, so it was dropped. Veil measured: text 4.5:1 on
            // 98% of the photo. Solid fallback = the veiled photo's tone.
            headerBg: '#454846',
            headerImage: '/resource/formThemeAssets/desert.jpg',
            headerImageVeil: 0.55,
            // the photo's top half is mist; a short header band shows trees
            headerImagePosition: 'center 70%',
            headerText: '#ffffff',
            headerTextWeak: '#ffffff',
            borderColor: '#e7d5c7'
        },
        typography: 'system',
        radius: 'soft',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'soft', glass: false, texture: null, mesh: null }
    },

    botanicalSplit: {
        name: 'Botanical',
        tags: ['light', 'split', 'minimalist', 'bgimage'],
        layout: 'split',
        palette: {
            inkMode: 'contrast',
            accent: '#15803d',
            onAccent: '#ffffff',
            pageBg: '#f4f7f5',
            contentBg: '#ffffff',
            text: '#1e293b',
            textWeak: '#64748b',
            // Header photo now paints (headerImage); headerBg was a CSS url()
            // in a COLOR slot, so it was dropped. Veil measured: text 4.5:1 on
            // 98% of the photo. Solid fallback = the veiled photo's tone.
            headerBg: '#29272a',
            headerImage: '/resource/formThemeAssets/forest.jpg',
            headerImageVeil: 0.45,
            headerText: '#ffffff',
            headerTextWeak: '#ffffff',
            borderColor: '#e2e8f0'
        },
        typography: 'system',
        radius: 'md',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'medium', glass: false, texture: null, mesh: null }
    },

    auraSplit: {
        name: 'Bioluminescent',
        tags: ['dark', 'split', 'creative'],
        layout: 'split',
        palette: {
            inkMode: 'contrast',
            accent: '#2dd4bf',
            onAccent: '#090d16',
            pageBg: '#090d16',
            contentBg: 'rgba(255, 255, 255, 0.08)',
            text: '#f8fafc',
            textWeak: '#a1a1aa',
            // Gradient moved to headerBgGradient (a gradient in the headerBg
            // COLOR slot was dropped); stops darkened only where white text
            // fell under 4.5:1.
            headerBg: '#6d28d9',
            headerBgGradient: {
                type: 'linear',
                angle: 135,
                start: '#6d28d9',
                end: '#0e7490'
            },
            headerText: '#ffffff',
            headerTextWeak: '#f5f3ff',
            borderColor: 'rgba(255, 255, 255, 0.15)'
        },
        typography: 'system',
        radius: 'lg',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'floating', glass: true, texture: null, mesh: null },
        fieldStates: { error: ERROR_ON_DARK, required: ERROR_ON_DARK }
    },

    // ---- Background-image showcase (page image + frosted glass) --------------
    sunsetDunes: {
        name: 'Sunset Dunes',
        tags: ['light', 'creative', 'bgimage'],
        layout: 'classic',
        palette: {
            inkMode: 'contrast',
            accent: '#f97316',
            onAccent: '#ffffff',
            pageBg: '#e8a87c',
            contentBg: 'rgba(255, 255, 255, 0.78)',
            text: '#27272a',
            textWeak: '#52525b',
            // Gradient moved to headerBgGradient (a gradient in the headerBg
            // COLOR slot was dropped); stops darkened only where white text
            // fell under 4.5:1.
            headerBg: '#c2410c',
            headerBgGradient: {
                type: 'linear',
                angle: 135,
                start: '#c2410c',
                end: '#b45309'
            },
            headerText: '#ffffff',
            headerTextWeak: '#fff7ed',
            borderColor: 'rgba(255, 255, 255, 0.3)'
        },
        typography: 'system',
        radius: 'lg',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'floating', glass: true, texture: null, mesh: null },
        pageImage: {
            url: '/resource/formThemeAssets/sunset.jpg',
            fit: 'cover',
            position: 'center',
            scrim: 0
        }
    },

    forestMist: {
        name: 'Forest Mist',
        tags: ['light', 'editorial', 'bgimage'],
        layout: 'classic',
        palette: {
            inkMode: 'contrast',
            accent: '#15803d',
            onAccent: '#ffffff',
            pageBg: '#8ba99b',
            contentBg: 'rgba(255, 255, 255, 0.85)',
            text: '#1e293b',
            textWeak: '#475569',
            // Gradient moved to headerBgGradient (a gradient in the headerBg
            // COLOR slot was dropped); stops darkened only where white text
            // fell under 4.5:1.
            headerBg: '#052e16',
            headerBgGradient: {
                type: 'linear',
                angle: 90,
                start: '#052e16',
                end: '#15803d'
            },
            headerText: '#ffffff',
            headerTextWeak: '#f0fdf4',
            borderColor: 'rgba(255, 255, 255, 0.3)'
        },
        typography: 'system',
        radius: 'md',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'floating', glass: true, texture: null, mesh: null },
        pageImage: {
            url: '/resource/formThemeAssets/forest.jpg',
            fit: 'cover',
            position: 'center',
            scrim: 0
        }
    },

    marbleLuxury: {
        name: 'Modern Home',
        tags: ['light', 'creative', 'bgimage'],
        layout: 'classic',
        palette: {
            inkMode: 'contrast',
            accent: '#18181b',
            onAccent: '#ffffff',
            pageBg: '#e8e6e3',
            contentBg: '#ffffff',
            text: '#18181b',
            textWeak: '#71717a',
            // Header photo now paints (headerImage); headerBg was a CSS url()
            // in a COLOR slot, so it was dropped. Veil measured: text 4.5:1 on
            // 98% of the photo. Solid fallback = the veiled photo's tone.
            headerBg: '#2a2c2d',
            headerImage: '/resource/formThemeAssets/wood.jpg',
            headerImageVeil: 0.5,
            headerText: '#ffffff',
            headerTextWeak: '#ffffff',
            borderColor: '#e4e4e7'
        },
        typography: 'system',
        radius: 'xs',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'medium', glass: false, texture: null, mesh: null },
        pageImage: {
            url: '/resource/formThemeAssets/marble.jpg',
            fit: 'cover',
            position: 'center',
            scrim: 0
        }
    },

    carbonMatrix: {
        name: 'Carbon Matrix',
        tags: ['dark', 'creative', 'bgimage'],
        layout: 'classic',
        palette: {
            inkMode: 'contrast',
            accent: '#22c55e',
            onAccent: '#0f172a',
            pageBg: '#0a0f18',
            contentBg: 'rgba(15, 23, 42, 0.88)',
            text: '#f8fafc',
            textWeak: '#94a3b8',
            // Gradient moved to headerBgGradient (a gradient in the headerBg
            // COLOR slot was dropped); stops darkened only where white text
            // fell under 4.5:1.
            headerBg: '#090d16',
            headerBgGradient: {
                type: 'linear',
                angle: 90,
                start: '#090d16',
                end: '#0f172a'
            },
            headerText: '#ffffff',
            headerTextWeak: '#f8fafc',
            borderColor: 'rgba(255, 255, 255, 0.15)'
        },
        typography: 'system',
        radius: 'xs',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'floating', glass: true, texture: null, mesh: null },
        pageImage: {
            url: '/resource/formThemeAssets/tech.jpg',
            fit: 'cover',
            position: 'center',
            scrim: 0
        },
        fieldStates: { error: ERROR_ON_DARK, required: ERROR_ON_DARK }
    },

    oceanBreeze: {
        name: 'Ocean Breeze',
        tags: ['light', 'creative', 'bgimage'],
        layout: 'classic',
        palette: {
            accent: '#06b6d4',
            // readable ink on coloured controls (IMPL_PLAN_THEME_CATALOG_CUT P4)
            inkMode: 'contrast',
            onAccent: '#ffffff',
            pageBg: '#7ec8d8',
            contentBg: 'rgba(255, 255, 255, 0.72)',
            text: '#0e7490',
            textWeak: '#4b5563',
            // The header paints headerBg as a background COLOR, so a gradient
            // string there was dropped and the white title vanished on the
            // card. Gradient in headerBgGradient, solid start as the fallback;
            // darker stops so title and description reach 4.5 : 1 (P6).
            headerBg: '#0e7490',
            headerBgGradient: {
                type: 'linear',
                angle: 135,
                start: '#0e7490',
                end: '#0f766e'
            },
            headerText: '#ffffff',
            headerTextWeak: '#ecfeff',
            borderColor: 'rgba(255, 255, 255, 0.35)'
        },
        typography: 'system',
        radius: 'xl',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'floating', glass: true, texture: null, mesh: null },
        pageImage: {
            url: '/resource/formThemeAssets/ocean.jpg',
            fit: 'cover',
            position: 'center',
            scrim: 0
        }
    },

    cosmicVortex: {
        name: 'Cosmic Vortex',
        tags: ['dark', 'creative', 'bgimage'],
        layout: 'classic',
        palette: {
            inkMode: 'contrast',
            // 2% lighter than #a855f7: near-black ink reaches 4.6:1 (4.48
            // before; theme families plan step 3)
            accent: '#aa58f7',
            onAccent: '#ffffff',
            pageBg: '#1a0f2e',
            contentBg: 'rgba(15, 10, 30, 0.8)',
            text: '#f3e8ff',
            textWeak: '#c084fc',
            // Gradient moved to headerBgGradient (a gradient in the headerBg
            // COLOR slot was dropped); stops darkened only where white text
            // fell under 4.5:1.
            headerBg: '#6d28d9',
            headerBgGradient: {
                type: 'linear',
                angle: 135,
                start: '#6d28d9',
                end: '#9333ea'
            },
            headerText: '#ffffff',
            headerTextWeak: '#faf5ff',
            borderColor: 'rgba(255, 255, 255, 0.15)'
        },
        typography: 'system',
        radius: 'lg',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'floating', glass: true, texture: null, mesh: null },
        pageImage: {
            url: '/resource/formThemeAssets/nebula.jpg',
            fit: 'cover',
            position: 'center',
            scrim: 0
        },
        fieldStates: { error: ERROR_ON_DARK, required: ERROR_ON_DARK }
    },

    desertOasis: {
        name: 'Misty Pines',
        tags: ['light', 'editorial', 'bgimage'],
        layout: 'classic',
        palette: {
            accent: '#ea580c',
            // readable ink on coloured controls (IMPL_PLAN_THEME_CATALOG_CUT P4)
            inkMode: 'contrast',
            onAccent: '#ffffff',
            pageBg: '#d99b6c',
            contentBg: 'rgba(253, 251, 247, 0.85)',
            text: '#3f2b18',
            textWeak: '#7c5f43',
            // Same fix as Ocean Breeze: gradient moved to headerBgGradient,
            // darker stops for 4.5 : 1 (P6).
            headerBg: '#c2410c',
            headerBgGradient: {
                type: 'linear',
                angle: 90,
                start: '#c2410c',
                end: '#9a3412'
            },
            headerText: '#ffffff',
            headerTextWeak: '#fff7ed',
            borderColor: 'rgba(255, 255, 255, 0.25)'
        },
        typography: 'system',
        radius: 'md',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'medium', glass: true, texture: null, mesh: null },
        pageImage: {
            url: '/resource/formThemeAssets/desert.jpg',
            fit: 'cover',
            position: 'center',
            scrim: 0
        }
    },

    vintagePaper: {
        name: 'Vintage Paper',
        tags: ['light', 'minimalist', 'bgimage'],
        layout: 'classic',
        palette: {
            inkMode: 'contrast',
            accent: '#4b5563',
            onAccent: '#ffffff',
            pageBg: '#e8e2d5',
            contentBg: 'rgba(255, 253, 247, 0.95)',
            text: '#1c1917',
            textWeak: '#44403c',
            headerBg: 'transparent',
            headerText: '#1c1917',
            headerTextWeak: '#78716c',
            borderColor: '#78716c'
        },
        typography: 'system',
        radius: 'sharp',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'soft', glass: false, texture: null, mesh: null },
        pageImage: {
            url: '/resource/formThemeAssets/paper.jpg',
            fit: 'cover',
            position: 'center',
            scrim: 0
        }
    },

    auroraBorealis: {
        name: 'Palm Dusk',
        tags: ['dark', 'creative', 'bgimage'],
        layout: 'classic',
        palette: {
            inkMode: 'contrast',
            accent: '#2dd4bf',
            onAccent: '#041d1a',
            pageBg: '#0a1518',
            contentBg: 'rgba(15, 23, 25, 0.85)',
            text: '#ccfbf1',
            textWeak: '#14b8a6',
            // Gradient moved to headerBgGradient (a gradient in the headerBg
            // COLOR slot was dropped); colours unchanged, they already pass.
            headerBg: '#041b18',
            headerBgGradient: {
                type: 'linear',
                angle: 90,
                start: '#041b18',
                end: '#155e54'
            },
            headerText: '#ffffff',
            headerTextWeak: '#f0fdfa',
            borderColor: 'rgba(255, 255, 255, 0.15)'
        },
        typography: 'system',
        radius: 'md',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'floating', glass: true, texture: null, mesh: null },
        pageImage: {
            url: '/resource/formThemeAssets/aurora.jpg',
            fit: 'cover',
            position: 'center',
            scrim: 0
        },
        fieldStates: { error: ERROR_ON_DARK, required: ERROR_ON_DARK }
    },

    silkLuxury: {
        name: 'Rose & Leaf',
        tags: ['light', 'creative', 'bgimage'],
        layout: 'classic',
        palette: {
            inkMode: 'contrast',
            accent: '#db2777',
            onAccent: '#ffffff',
            pageBg: '#f5d5e0',
            contentBg: 'rgba(255, 255, 255, 0.85)',
            text: '#4c0519',
            textWeak: '#be185d',
            // Gradient moved to headerBgGradient (a gradient in the headerBg
            // COLOR slot was dropped); colours unchanged, they already pass.
            headerBg: '#fbcfe8',
            headerBgGradient: {
                type: 'linear',
                angle: 135,
                start: '#fbcfe8',
                end: '#f472b6'
            },
            headerText: '#4c0519',
            headerTextWeak: '#500724',
            borderColor: 'rgba(255, 255, 255, 0.4)'
        },
        typography: 'system',
        radius: 'lg',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'medium', glass: true, texture: null, mesh: null },
        pageImage: {
            url: '/resource/formThemeAssets/silk.jpg',
            fit: 'cover',
            position: 'center',
            scrim: 0
        }
    },

    // Pixel port of design-explorations/04-glass-event-registration.html
    // (owner 2026-07-08). Exercises the full immersive stack: 4-blob animated
    // screen-blend mesh, grain, 26px glass, gradient title ink, gradient+glow
    // CTA, caps labels, pill card over round inputs.
    neonNights: {
        name: 'Neon Nights',
        tags: ['dark', 'creative'],
        layout: 'classic',
        palette: {
            accent: '#ff2e93',
            // readable ink on coloured controls (IMPL_PLAN_THEME_CATALOG_CUT P4)
            inkMode: 'contrast',
            onAccent: '#ffffff',
            pageBg: '#08060f',
            contentBg: 'rgba(255, 255, 255, 0.08)',
            text: '#f3f0ff',
            textWeak: '#b9b4d6',
            headerBg: 'transparent',
            headerText: '#ffffff',
            headerTextWeak: '#b9b4d6',
            headerTitleGradient: {
                angle: 100,
                stops: ['#ffffff', '#d9ccff 60%', '#16e0c4']
            },
            borderColor: 'rgba(255, 255, 255, 0.22)',
            fieldBorderColor: 'rgba(255, 255, 255, 0.22)',
            submitBg: '#16e0c4',
            submitText: '#0a0612',
            submitBgGradient: {
                type: 'linear',
                angle: 100,
                start: '#16e0c4',
                end: '#7af6e0'
            },
            submitGlow: true
        },
        typography: 'geometric',
        fieldStyle: 'outline',
        fieldRadius: 'round',
        labelStyle: 'caps',
        radius: 'pill',
        border: 'hairline',
        density: 'comfortable',
        pageRadius: 'xl',
        effects: {
            shadow: 'deep',
            glass: 26,
            texture: 'grain',
            textureIntensity: 'subtle',
            mesh: 'neon',
            meshIntensity: 'subtle',
            meshAnimate: true,
            meshBlend: 'screen',
            meshBlur: 60
        },
        // error and required nudged lighter (same hues) to clear 4.5 : 1 on the glass panel
        fieldStates: { focus: '#ff2e93', error: '#ff617b', required: '#ff59a9' }
    },

    // Six looks named for the job they suit (owner 2026-12-24). The first
    // built-in themes on bundled fonts; each has one thing you remember.

    // a solid teal header on plain white
    serviceDesk: {
        name: 'Service Desk',
        tags: ['light', 'minimalist'],
        layout: 'classic',
        palette: {
            accent: '#0b6b72',
            inkMode: 'contrast',
            onAccent: '#ffffff',
            pageBg: '#ffffff',
            contentBg: '#ffffff',
            text: '#16282b',
            textWeak: '#526468',
            headerBg: '#0a5a61',
            headerText: '#ffffff',
            headerTextWeak: '#d5ebed',
            borderColor: '#bccdd0'
        },
        fonts: {
            display: { source: 'bundled', key: 'publicSans' },
            body: { source: 'bundled', key: 'publicSans' }
        },
        radius: 'xs',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'none', glass: false, texture: null, mesh: null }
    },

    // pale aqua and very round
    clinic: {
        name: 'Clinic',
        tags: ['light', 'minimalist'],
        layout: 'classic',
        palette: {
            accent: '#1b628f',
            inkMode: 'contrast',
            onAccent: '#ffffff',
            pageBg: '#d3edf0',
            contentBg: '#ffffff',
            text: '#143443',
            textWeak: '#4c6875',
            headerBg: 'transparent',
            borderColor: '#b5d5db'
        },
        fonts: {
            display: { source: 'bundled', key: 'figtree' },
            body: { source: 'bundled', key: 'figtree' }
        },
        radius: 'xl',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'none', glass: false, texture: null, mesh: null }
    },

    // a forest-green header and a bookish serif
    campus: {
        name: 'Campus',
        tags: ['light', 'editorial'],
        layout: 'classic',
        palette: {
            accent: '#1f5638',
            inkMode: 'contrast',
            onAccent: '#ffffff',
            pageBg: '#ece7d3',
            contentBg: '#fffdf5',
            text: '#1d2a22',
            textWeak: '#56625a',
            headerBg: '#1c4a31',
            headerText: '#fdf8e4',
            headerTextWeak: '#d9e2cf',
            borderColor: '#cfc8ae'
        },
        fonts: {
            display: { source: 'bundled', key: 'libreBaskerville' },
            body: { source: 'bundled', key: 'sourceSerif4' }
        },
        radius: 'sharp',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'none', glass: false, texture: null, mesh: null }
    },

    // a coral wash and pill shapes
    goodCause: {
        name: 'Good Cause',
        tags: ['light', 'creative'],
        layout: 'classic',
        palette: {
            accent: '#c23a2a',
            inkMode: 'contrast',
            onAccent: '#ffffff',
            pageBg: '#ffd0c2',
            contentBg: '#ffffff',
            text: '#43201a',
            textWeak: '#7d564e',
            headerBg: 'transparent',
            borderColor: '#f0c3b6'
        },
        fonts: { pairing: 'friendly' },
        radius: 'pill',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'soft', glass: false, texture: null, mesh: null }
    },

    // charcoal and brass
    boardroom: {
        name: 'Boardroom',
        tags: ['dark', 'editorial'],
        layout: 'classic',
        palette: {
            accent: '#cdb07a',
            inkMode: 'contrast',
            onAccent: '#1f1e1b',
            pageBg: '#242321',
            contentBg: '#302f2c',
            text: '#f1eee6',
            textWeak: '#b5b0a4',
            headerBg: 'transparent',
            borderColor: '#55524b'
        },
        fonts: {
            display: { source: 'bundled', key: 'ebGaramond' },
            body: { source: 'bundled', key: 'lato' }
        },
        radius: 'sharp',
        border: 'hairline',
        density: 'comfortable',
        effects: { shadow: 'none', glass: false, texture: null, mesh: null },
        fieldStates: { error: ERROR_ON_DARK, required: ERROR_ON_DARK }
    },

    // one ink on coloured paper, and an enormous headline
    poster: {
        name: 'Poster',
        tags: ['light', 'creative'],
        layout: 'classic',
        palette: {
            accent: '#2433c9',
            inkMode: 'contrast',
            onAccent: '#ffffff',
            pageBg: '#a5efc5',
            contentBg: '#ffffff',
            text: '#10153f',
            textWeak: '#4b5178',
            headerBg: 'transparent',
            headerText: '#2433c9',
            headerTextWeak: '#10153f',
            borderColor: '#2433c9'
        },
        fonts: { pairing: 'poster' },
        titleSize: 'huge',
        radius: 'sharp',
        border: 'bold',
        density: 'comfortable',
        effects: { shadow: 'none', glass: false, texture: null, mesh: null }
    }
};

/** Catalog key → theme-property object (a defensive copy), or null when unknown. */
export function getBuiltinTheme(key) {
    const theme = THEMES[key];
    return theme ? JSON.parse(JSON.stringify(theme)) : null;
}

/**
 * Themes kept for existing forms but no longer offered in any picker. The
 * catalog cut (IMPL_PLAN_THEME_CATALOG_CUT P1) hid 23; the theme families
 * re-measure (IMPL_PLAN_THEME_FAMILIES, 2026-10-25) brought 17 back as family
 * variants. These six differ from their family head only in accent, a barely
 * visible page tint, corners or shadow. Their recipes stay byte-identical, so
 * forms already on them keep their exact look; this list only decides what
 * the pickers show.
 */
const HIDDEN_THEMES = new Set([
    'slate',
    'execNav',
    'startupNav',
    'forest',
    'snowStepper',
    'mintStepper'
]);

/** Every theme: [{ key, name, tags, layout, hidden }] — never the recipes.
 *  Use for lookups by key (a form can still be on a hidden theme). */
export function listBuiltinThemes() {
    return Object.entries(THEMES).map(([key, t]) => ({
        key,
        name: t.name,
        tags: [...t.tags],
        layout: t.layout || 'classic',
        hidden: HIDDEN_THEMES.has(key)
    }));
}

/** The themes a person can pick: listBuiltinThemes() minus the hidden ones. */
export function listGalleryThemes() {
    return listBuiltinThemes().filter((t) => !t.hidden);
}

/**
 * The theme picker shows FAMILIES (IMPL_PLAN_THEME_FAMILIES): one card per
 * family, with a dot per variant. A variant is here only when it looks
 * clearly different from its family head at a glance (measured 2026-10-25:
 * page or card colour, a photo, the header, light vs dark, text colour or
 * font). The first member is the head.
 */
const THEME_FAMILIES = Object.freeze([
    {
        key: 'clean',
        name: 'Clean',
        members: ['nordic', 'lavender', 'terracotta']
    },
    {
        key: 'editorial',
        name: 'Editorial',
        members: ['editorialIvory', 'sandstone', 'vintagePaper']
    },
    {
        key: 'frontDesk',
        name: 'Front desk',
        members: ['serviceDesk', 'clinic']
    },
    {
        key: 'community',
        name: 'Community',
        members: ['campus', 'goodCause']
    },
    { key: 'poster', name: 'Poster', members: ['poster'] },
    {
        key: 'dark',
        name: 'Dark',
        members: ['dracula', 'tokyo', 'boardroom']
    },
    {
        key: 'photoHeader',
        name: 'Photo header',
        members: [
            'marbleSplit',
            'claySplit',
            'botanicalSplit',
            'cyberSplit',
            'marbleLuxury'
        ]
    },
    {
        key: 'scenic',
        name: 'Scenic',
        members: [
            'oceanBreeze',
            'desertOasis',
            'sunsetDunes',
            'forestMist',
            'silkLuxury'
        ]
    },
    {
        key: 'darkGlass',
        name: 'Dark glass',
        members: ['carbonMatrix', 'cosmicVortex', 'auroraBorealis', 'auraSplit']
    },
    {
        key: 'terminal',
        name: 'Terminal',
        members: ['terminal', 'retroStepper']
    },
    { key: 'neonNights', name: 'Neon Nights', members: ['neonNights'] },
    { key: 'neoBrutalism', name: 'Neo-Brutalism', members: ['neoBrutalism'] }
]);

/** The families, in picker order: [{ key, name, members: [{ key, name, tags }] }]. */
export function listThemeFamilies() {
    const byKey = Object.fromEntries(
        listBuiltinThemes().map((t) => [t.key, t])
    );
    return THEME_FAMILIES.map((f) => ({
        key: f.key,
        name: f.name,
        members: f.members.map((k) => ({
            key: k,
            name: byKey[k].name,
            tags: byKey[k].tags
        }))
    }));
}

// Sample brand copy per theme — the personality lines every preview surface
// (theme cards, the creation flow's live sample form) shares. Matches the
// theme-comparison.html identities; unknown keys get the generic lockup.
const BRAND_COPY = {
    serviceDesk: {
        title: 'Get Help',
        subtitle: 'Tell us what went wrong.'
    },
    clinic: {
        title: 'New Patient Form',
        subtitle: 'A few details before your first visit.'
    },
    campus: {
        title: 'Autumn Admissions',
        subtitle: 'Apply for a place in the coming year.'
    },
    goodCause: {
        title: 'Lend a Hand',
        subtitle: 'Volunteer an hour or a whole weekend.'
    },
    boardroom: {
        title: 'Annual Dinner',
        subtitle: 'Kindly reply by the first of March.'
    },
    poster: {
        title: 'Block Party',
        subtitle: 'Saturday, noon till late.'
    },
    editorialIvory: {
        title: 'The Gazette',
        subtitle: 'Subscribe to our weekly print edition.'
    },
    neonNights: {
        title: 'Neon Nights 2026',
        subtitle: 'An after-hours showcase of light, sound & code.'
    },
    nordic: {
        title: 'Pre-Flight Manifest',
        subtitle: 'Verify passenger and crew credentials.'
    },
    neoBrutalism: {
        title: 'Creator Application',
        subtitle: 'Apply for the early access program.'
    },
    dracula: {
        title: 'Central Core Uplink',
        subtitle: 'Authorize security token to sync.'
    },
    terracotta: {
        title: 'Workshop Registry',
        subtitle: 'Join our pottery classes in Austin.'
    },
    forest: {
        title: 'Ranger Application',
        subtitle: 'Register for conservation patrols.'
    },
    slate: {
        title: 'Customs Declaration',
        subtitle: 'Declare global freight manifests.'
    },
    tokyo: {
        title: 'Node Connection',
        subtitle: 'Enter credentials for terminal 4-G.'
    },
    sandstone: {
        title: 'Guest Concierge',
        subtitle: 'Submit preferences for your stay.'
    },
    terminal: {
        title: 'SYSOP Authentication',
        subtitle: 'INPUT SECURE TOKENS FOR ACCESS.'
    },
    lavender: {
        title: 'Patient Admittance',
        subtitle: 'Provide medical information.'
    },
    execNav: {
        title: 'Corporate Onboarding',
        subtitle: 'Complete compliance checklists.'
    },
    startupNav: {
        title: 'API Key Generation',
        subtitle: 'Generate production credentials.'
    },
    mintStepper: {
        title: 'Developer Setup',
        subtitle: 'Initialize environment parameters.'
    },
    retroStepper: {
        title: 'Bootloader Wizard',
        subtitle: 'Mounting virtual system image.'
    },
    snowStepper: {
        title: 'Flight Check-in',
        subtitle: 'Confirm seat assignments.'
    },
    marbleSplit: {
        title: 'VIP Lounge Sign-in',
        subtitle: 'Enter the luxury rewards portal.'
    },
    cyberSplit: {
        title: 'Infiltration Gate',
        subtitle: 'Establishing remote SSH session.'
    },
    claySplit: {
        title: 'Artisan Membership',
        subtitle: 'Receive special discounts and invites.'
    },
    botanicalSplit: {
        title: 'Forest Preservation',
        subtitle: 'Join our carbon offsets program.'
    },
    auraSplit: {
        title: 'Artist Portfolio',
        subtitle: 'Upload your creative submissions.'
    },
    sunsetDunes: {
        title: 'Desert Expedition',
        subtitle: 'Book a luxury guided safari.'
    },
    forestMist: {
        title: 'Retreat Enrollment',
        subtitle: 'Escape to our off-grid cabins.'
    },
    marbleLuxury: {
        title: 'Exhibition RSVP',
        subtitle: 'Reserve private viewing passes.'
    },
    carbonMatrix: {
        title: 'Threat Assessment',
        subtitle: 'File an infrastructure hazard report.'
    },
    oceanBreeze: {
        title: 'Dive Charter Signup',
        subtitle: 'Confirm rental and experience level.'
    },
    cosmicVortex: {
        title: 'Telescope Booking',
        subtitle: 'Reserve time on deep-space optics.'
    },
    desertOasis: {
        title: 'Booking Request',
        subtitle: 'Check availability for canvas tents.'
    },
    vintagePaper: {
        title: 'Literary Submission',
        subtitle: 'Send poems or short stories.'
    },
    auroraBorealis: {
        title: 'Expedition Registry',
        subtitle: 'Register scientific equipment.'
    },
    silkLuxury: {
        title: 'Atelier Booking',
        subtitle: 'Schedule a custom fitting.'
    }
};

/** Brand personality lockup for a theme key — always returns { title, subtitle }. */
export function getBrandCopy(key) {
    return (
        BRAND_COPY[key] || {
            title: 'Registration',
            subtitle: 'Tell us a little about yourself.'
        }
    );
}

/**
 * Resolve-at-publish (ARCH §5, BUILD_PHASES P2): compile a draft spec into
 * its publishable form by snapshotting the full token map into
 * `spec.resolved`. The published render then reads tokens directly and NEVER
 * imports this catalog — publishing is the only moment theme recipes and the
 * spec meet. Pure function: returns a new spec, input untouched.
 */
export function resolveSpecForPublish(spec, customThemeProps) {
    if (!spec || spec.specVersion !== 1) {
        throw new Error('resolveSpecForPublish: unsupported spec');
    }
    const out = JSON.parse(JSON.stringify(spec));
    let theme = null;
    if (out.theme && out.theme.source === 'builtin') {
        theme = getBuiltinTheme(out.theme.name);
    } else if (out.theme && out.theme.source === 'custom') {
        // the caller fetches the Theme_Definition__c JSON first — publishing
        // silently without the recipe would snapshot the wrong tokens
        if (!customThemeProps) {
            throw new Error(
                'resolveSpecForPublish: custom theme properties required'
            );
        }
        theme = customThemeProps;
    }
    const overrides = out.theme ? out.theme.overrides : null;
    const tokens = resolveTokens(
        theme,
        overrides,
        out.layout ? out.layout.sectionDefault : null
    );
    out.resolved = {
        // no theme and no overrides: freeze the focus tokens for the page
        // frame's neutral colours (IMPL_PLAN_FOCUS_CONTRAST v5 §6b)
        tokens: Object.keys(tokens).length ? tokens : neutralFocusTokens(),
        engineVersion: ENGINE_VERSION,
        resolvedAt: new Date().toISOString()
    };
    // The fonts the published form must load (bundled by key, uploaded with
    // their file info): the published viewer never sees the theme recipe, so
    // a font named only inside it would otherwise never register for guests.
    const fonts = fontManifest(theme, overrides);
    if (fonts.length) {
        out.resolved.fonts = fonts;
    }
    return out;
}
