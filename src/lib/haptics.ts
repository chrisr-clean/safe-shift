/**
 * haptics.ts — SafeShift / Cleansheet
 *
 * Thin wrapper around the Web Vibration API.
 *
 * navigator.vibrate() is supported on Android Chrome/Firefox but not on
 * iOS Safari (which ignores it silently). The optional-chaining calls here
 * mean the module is always safe to call — it's a no-op on unsupported
 * browsers.
 *
 * ─── Migration path ──────────────────────────────────────────────────────────
 * When moving to Capacitor or React Native, replace the bodies of each
 * function with the appropriate native haptic call. All call sites stay
 * the same — only this file changes.
 *
 *   Capacitor:      import { Haptics, ImpactStyle } from "@capacitor/haptics"
 *   React Native:   import * as Haptics from "expo-haptics"
 *
 * ─── Usage ───────────────────────────────────────────────────────────────────
 *   haptics.alertNew()       — new alert appears in queue
 *   haptics.alertCritical()  — critical severity alert
 *   haptics.consequence()    — consequence fires (missed alert)
 *   haptics.taskNew()        — new job task appears
 *   haptics.taskDone()       — task or alert successfully resolved
 *   haptics.delegateFail()   — NPC delegation failure, item returns to queue
 *   haptics.select()         — card tap / UI selection
 *   haptics.arrive()         — player arrives at destination zone
 */

function vibe(pattern: number | number[]): void {
  navigator.vibrate?.(pattern);
}

export const haptics = {
  /** New alert appears — short double-tap to signal attention needed */
  alertNew:      () => vibe([60, 40, 60]),

  /** Critical severity alert — stronger, urgent pattern */
  alertCritical: () => vibe([180, 60, 180]),

  /** Consequence fired on a missed or unresolved alert */
  consequence:   () => vibe([300, 80, 100]),

  /** New job task appears in queue — gentle single pulse */
  taskNew:       () => vibe(80),

  /** Alert or task successfully resolved — clean single tap */
  taskDone:      () => vibe(60),

  /** NPC delegation failed — alert returning to queue */
  delegateFail:  () => vibe([120, 50, 120, 50, 120]),

  /** Card tap / sheet open — light UI feedback */
  select:        () => vibe(30),

  /** Player arrives at destination zone */
  arrive:        () => vibe(50),
} as const;
