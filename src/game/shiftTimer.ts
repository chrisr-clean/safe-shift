/**
 * shiftTimer.ts — SafeShift
 *
 * The 15-minute time-gated shift controller.
 *
 * The shift ends when time runs out — NOT when the alert queue is empty.
 * An unresolved alert is a player choice. This is the core tension of SafeShift.
 *
 * Responsibilities:
 * - Drive the shift clock (15 minutes real time)
 * - Emit tick events for the AlertEngine and UI
 * - Handle pause/resume (background tab, explicit pause)
 * - Persist shift state to localStorage for background/foreground restore
 * - Emit shift_end when time expires
 *
 * See docs/game-design.md for shift design rationale.
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export type ShiftPhase =
  | "not_started"
  | "running"
  | "paused"
  | "ended";

export type ShiftArcPhase = "opening" | "building" | "crunch" | "endgame";

/**
 * Returns the narrative arc phase for the current moment in the shift.
 * Used by alertEngine to weight alert density across the shift.
 *   opening  (0–20%):  quiet ramp-up
 *   building (20–55%): steady accumulation
 *   crunch   (55–85%): peak density
 *   endgame  (85–100%): slight taper
 */
export function getShiftArcPhase(elapsedMs: number, durationMs: number): ShiftArcPhase {
  const p = elapsedMs / durationMs;
  if (p < 0.20) return "opening";
  if (p < 0.55) return "building";
  if (p < 0.85) return "crunch";
  return "endgame";
}

export interface ShiftTimerState {
  phase: ShiftPhase;
  /** Total shift duration in milliseconds */
  duration_ms: number;
  /** Elapsed time in milliseconds (at last pause or current if running) */
  elapsed_ms: number;
  /** Wall-clock timestamp when the last resume happened */
  resumed_at: number | null;
  /** Identifier for the current shift — used to key localStorage */
  shift_id: string;
}

export type ShiftTimerEvent =
  | { type: "shift_started" }
  | { type: "shift_paused"; elapsed_ms: number }
  | { type: "shift_resumed"; elapsed_ms: number }
  | { type: "shift_ended"; elapsed_ms: number }
  | { type: "tick"; elapsed_ms: number; remaining_ms: number; arc_phase: ShiftArcPhase };

const SHIFT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const TICK_INTERVAL_MS = 500; // UI update frequency
const STORAGE_KEY_PREFIX = "safeshift_shift_";

// ─── Timer ────────────────────────────────────────────────────────────────────

export class ShiftTimer {
  private state: ShiftTimerState;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private listeners: Array<(event: ShiftTimerEvent) => void> = [];

  constructor(shiftId: string, durationMs: number = SHIFT_DURATION_MS) {
    this.state = {
      phase: "not_started",
      duration_ms: durationMs,
      elapsed_ms: 0,
      resumed_at: null,
      shift_id: shiftId,
    };
  }

  // ─── Controls ──────────────────────────────────────────────────────────────

  start(): void {
    if (this.state.phase !== "not_started") {
      throw new Error("ShiftTimer.start() called on an already-started shift");
    }
    this.state.phase = "running";
    this.state.resumed_at = Date.now();
    this.startInterval();
    this.persistState();
    this.emit({ type: "shift_started" });
  }

  pause(): void {
    if (this.state.phase !== "running") return;
    this.state.elapsed_ms = this.currentElapsed();
    this.state.resumed_at = null;
    this.state.phase = "paused";
    this.stopInterval();
    this.persistState();
    this.emit({ type: "shift_paused", elapsed_ms: this.state.elapsed_ms });
  }

  resume(): void {
    if (this.state.phase !== "paused") return;
    this.state.phase = "running";
    this.state.resumed_at = Date.now();
    this.startInterval();
    this.persistState();
    this.emit({ type: "shift_resumed", elapsed_ms: this.state.elapsed_ms });
  }

  // ─── State ─────────────────────────────────────────────────────────────────

  getElapsed(): number {
    return this.currentElapsed();
  }

  getRemaining(): number {
    return Math.max(0, this.state.duration_ms - this.currentElapsed());
  }

  getPhase(): ShiftPhase {
    return this.state.phase;
  }

  isRunning(): boolean {
    return this.state.phase === "running";
  }

  // ─── Persistence ───────────────────────────────────────────────────────────

  /**
   * Attempt to restore a paused shift from localStorage.
   * Returns true if a saveable state was found and loaded.
   * Call this on app mount before deciding whether to show resume prompt.
   */
  static restoreFromStorage(shiftId: string): ShiftTimer | null {
    const key = STORAGE_KEY_PREFIX + shiftId;
    const raw = localStorage.getItem(key);
    if (!raw) return null;

    try {
      const saved = JSON.parse(raw) as ShiftTimerState;

      // Expired shifts are not restorable
      if (saved.elapsed_ms >= saved.duration_ms) return null;

      // Only paused shifts can be restored (running shifts that crashed are treated as paused)
      const timer = new ShiftTimer(shiftId, saved.duration_ms);
      timer.state = {
        ...saved,
        phase: "paused", // Always restore as paused, let player choose to resume
        resumed_at: null,
      };
      return timer;
    } catch {
      return null;
    }
  }

  clearStorage(): void {
    localStorage.removeItem(STORAGE_KEY_PREFIX + this.state.shift_id);
  }

  // ─── Events ────────────────────────────────────────────────────────────────

  on(listener: (event: ShiftTimerEvent) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  // ─── Internal ──────────────────────────────────────────────────────────────

  private currentElapsed(): number {
    if (this.state.phase === "running" && this.state.resumed_at !== null) {
      return this.state.elapsed_ms + (Date.now() - this.state.resumed_at);
    }
    return this.state.elapsed_ms;
  }

  private startInterval(): void {
    this.stopInterval();
    this.intervalId = setInterval(() => this.onTick(), TICK_INTERVAL_MS);
  }

  private stopInterval(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private onTick(): void {
    const elapsed = this.currentElapsed();
    const remaining = Math.max(0, this.state.duration_ms - elapsed);

    this.emit({ type: "tick", elapsed_ms: elapsed, remaining_ms: remaining, arc_phase: getShiftArcPhase(elapsed, this.state.duration_ms) });

    if (elapsed >= this.state.duration_ms) {
      this.endShift();
    }
  }

  private endShift(): void {
    this.state.elapsed_ms = this.state.duration_ms;
    this.state.phase = "ended";
    this.state.resumed_at = null;
    this.stopInterval();
    this.clearStorage();
    this.emit({ type: "shift_ended", elapsed_ms: this.state.duration_ms });
  }

  private persistState(): void {
    const key = STORAGE_KEY_PREFIX + this.state.shift_id;
    // When running, persist elapsed so far (not wall-clock math — we'll re-anchor on restore)
    const toSave: ShiftTimerState = {
      ...this.state,
      elapsed_ms: this.currentElapsed(),
      resumed_at: null, // Don't persist wall-clock; re-anchor on resume
    };
    localStorage.setItem(key, JSON.stringify(toSave));
  }

  private emit(event: ShiftTimerEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}

// ─── Formatting Utilities ─────────────────────────────────────────────────────

/** Format milliseconds as "MM:SS" for the shift clock display */
export function formatShiftTime(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/** Format elapsed milliseconds as a percentage of shift duration (0–100) */
export function shiftProgressPercent(
  elapsedMs: number,
  durationMs: number = SHIFT_DURATION_MS
): number {
  return Math.min(100, (elapsedMs / durationMs) * 100);
}
