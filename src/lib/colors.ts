/**
 * colors.ts — Cleansheet Semantic Color System
 *
 * Shared across SafeShift and clinical products. Extend, don't replace.
 *
 * ─── Architecture ───────────────────────────────────────────────────────────
 *
 *   Tier 1 — Primitive: named hue + saturation constants with identity rationale
 *   Tier 2 — Semantic:  makeScale() generates a full dark+light ColorScale
 *   Tier 3 — Token:     named exports consumed by components
 *
 * ─── Color math ─────────────────────────────────────────────────────────────
 *
 *   Hue  — carries semantic identity. cold=207° always means cold storage,
 *           regardless of dark/light/high-contrast mode.
 *
 *   Saturation — held constant per semantic group. Same chromatic weight
 *                in both modes.
 *
 *   Lightness — inverts across modes:
 *     dark:   bg = 7%,  accent = 57%,  border = 18%
 *     light:  bg = 93%, accent = 44%,  border = 82%
 *
 *   Background saturation asymmetry — intentional:
 *     Dark bg:  full saturation. Hue only reads at very low lightness if
 *               saturation is high. hsl(207, 10%, 7%) is indistinguishable
 *               from hsl(33, 10%, 7%) — both look black.
 *     Light bg: 35% of base saturation. Prevents the "Easter egg" effect
 *               where every zone tile is a different vivid pastel.
 *               At 93% lightness, subtle tints (S≈26%) are clearly readable
 *               without visual noise.
 *
 *   Accent saturation — held at full across modes. Accents are signals;
 *                        they must pop against both dark and light surfaces.
 *
 * ─── WCAG targets ───────────────────────────────────────────────────────────
 *
 *   All accent-on-bg pairs target AA (4.5:1) for body text contexts.
 *   Accents used solely for iconography/borders target AA Large (3:1).
 *   Clinical callers should verify against final background pairings.
 *
 * ─── Migration path ─────────────────────────────────────────────────────────
 *
 *   This system uses HSL for Tailwind v3 / CSS custom property compatibility.
 *   Migrate to OKLCH when adopting Tailwind v4 for perceptual uniformity
 *   (equal L steps look equal to human eyes). The tier structure is unchanged
 *   by that migration — only the color math in makeScale() changes.
 */

// ─── Types ───────────────────────────────────────────────────────────────────

/** Raw HSL channels, no wrapper. Construct strings with toHsl() / toHslAlpha(). */
export interface ColorChannels {
  /** Hue 0–360° */
  h: number;
  /** Saturation 0–100% */
  s: number;
  /** Lightness 0–100% */
  l: number;
}

/**
 * One complete color scale for a single mode (dark or light).
 *
 * bg     — tinted surface (zone tile, status cell background)
 * accent — vivid indicator (badge bg, left border stripe, dot, countdown)
 * border — subtle edge between surface and container
 *
 * Foreground text on surfaces is handled by CSS variables
 * (--foreground, --muted-foreground) rather than this system,
 * because text color is structural, not semantic.
 */
export interface ColorScale {
  bg:     ColorChannels;
  accent: ColorChannels;
  border: ColorChannels;
}

/** Complete dark + light pair. */
export type SemanticScale = Record<"dark" | "light", ColorScale>;

export type ColorMode = "dark" | "light";

// ─── Tier 1: Primitive hues ──────────────────────────────────────────────────

/**
 * Semantic hue registry.
 *
 * Environment hues — zone / room / category identity:
 *   cold      cold storage, refrigeration, ICU, cryo
 *   warm      hot food, cooking, isolation rooms, febrile
 *   produce   fresh produce, pharmacy, green spaces, go/safe
 *   neutral   administrative, charting rooms, office
 *   dock      receiving, logistics, supply chain, unspecified
 *
 * Status / severity hues — safety-critical, do not theme-adjust:
 *   danger    critical alert, patient deterioration, STAT
 *   warning   medium severity, caution state, PRN
 *   info      low severity, informational, advisory
 *   success   resolved, safe state, task complete, normal
 */
export const HUE = {
  // Environments
  cold:    207,
  warm:    33,
  produce: 122,
  neutral: 44,
  dock:    30,
  // Status
  danger:  1,
  warning: 37,
  info:    204,
  success: 142,
} as const;

/**
 * Characteristic saturation per semantic group.
 *
 * These values are calibrated so that:
 *   - Environment zones read as distinctly colored even at near-black lightness
 *   - Severity indicators are vivid without being harsh
 *   - Utility surfaces are near-achromatic
 */
const SAT = {
  environment: 75,   // zone tiles — rich identity tints
  critical:    53,   // slightly muted red — legible under sustained clinical viewing
  warning:     78,   // vivid amber — high visibility
  info:        37,   // muted blue — low urgency
  success:     71,   // standard green
  utility:     22,   // near-achromatic administrative
  dock:        10,   // near-neutral receiving / logistics
} as const;

// ─── Tier 2: Scale generation ─────────────────────────────────────────────────

function ch(h: number, s: number, l: number): ColorChannels {
  return { h, s, l };
}

/**
 * Generate a SemanticScale from a hue and base saturation value.
 *
 * Lightness formula (dark → light):
 *   bg:     7%  → 93%    near-black tinted surface ↔ near-white tinted surface
 *   accent: 57% → 44%    vivid indicator, darker in light mode for contrast budget
 *   border: 18% → 82%    subtle edge, tracks bg direction
 *
 * Saturation formula:
 *   dark bg:  full sat (baseSaturation)     — hue must be visible at 7% L
 *   light bg: baseSaturation × 0.35         — prevents oversaturation
 *   accents:  full sat in both modes        — signal, not surface
 */
function makeScale(hue: number, baseSaturation: number): SemanticScale {
  const lightBgSat = Math.round(baseSaturation * 0.35);

  return {
    dark: {
      bg:     ch(hue, baseSaturation, 7),
      accent: ch(hue, baseSaturation, 57),
      border: ch(hue, baseSaturation, 18),
    },
    light: {
      bg:     ch(hue, lightBgSat, 93),
      accent: ch(hue, baseSaturation, 44),
      border: ch(hue, lightBgSat, 82),
    },
  };
}

// ─── Tier 3: Named token exports ─────────────────────────────────────────────

/**
 * Zone color scales — keyed by zone_id from storeGraph.ts.
 *
 * Extend this map when new environments (restaurant, warehouse, hospital
 * wing, pharmacy) are added. Each zone_id maps to a SemanticScale.
 */
export const ZONE_SCALES: Record<string, SemanticScale> = {
  walk_in: makeScale(HUE.cold,    SAT.environment),
  deli:    makeScale(HUE.warm,    SAT.environment),
  floor:   makeScale(HUE.produce, SAT.environment),
  office:  makeScale(HUE.neutral, SAT.utility),
  dock:    makeScale(HUE.dock,    SAT.dock),
};

/**
 * Alert severity color scales.
 *
 * accent — the primary output: badge background, left border stripe, countdown text
 * bg     — available for full-surface severity coding (debrief rows, clinical
 *           status cells, timeline bands)
 *
 * These are absolute safety communication signals. Do not adjust hue or
 * saturation for aesthetic reasons.
 */
export const SEVERITY_SCALES: Record<string, SemanticScale> = {
  critical: makeScale(HUE.danger,  SAT.critical),
  medium:   makeScale(HUE.warning, SAT.warning),
  low:      makeScale(HUE.info,    SAT.info),
};

/** Task completion / safe-state color scale. */
export const TASK_SCALE: SemanticScale = makeScale(HUE.success, SAT.success);

// ─── Convenience accessors ────────────────────────────────────────────────────

/**
 * Get a zone's color scale for the given mode.
 * Falls back to floor (produce/green) if zone_id not in map.
 */
export function getZoneScale(zoneId: string, mode: ColorMode): ColorScale {
  return (ZONE_SCALES[zoneId] ?? ZONE_SCALES.floor)[mode];
}

/**
 * Get alert severity colors for the given mode.
 */
export function getSeverityScale(
  severity: "critical" | "medium" | "low",
  mode: ColorMode
): ColorScale {
  return SEVERITY_SCALES[severity][mode];
}

// ─── CSS string helpers ───────────────────────────────────────────────────────

/**
 * "hsl(H, S%, L%)" — solid color string for inline style values.
 */
export function toHsl({ h, s, l }: ColorChannels): string {
  return `hsl(${h}, ${s}%, ${l}%)`;
}

/**
 * "hsl(H S% L% / alpha)" — translucent color string.
 *
 * Use for badge backgrounds, overlay tints, etc.
 * Replaces the `hexColor + "22"` hex-alpha pattern.
 *
 * alpha: 0–1 (e.g. 0.13 ≈ "#22" hex alpha)
 */
export function toHslAlpha({ h, s, l }: ColorChannels, alpha: number): string {
  return `hsl(${h} ${s}% ${l}% / ${alpha})`;
}
