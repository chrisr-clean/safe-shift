/**
 * alertEngine.ts — SafeShift
 *
 * The cascade alert system. This is the most architecturally critical code in SafeShift.
 *
 * Responsibilities:
 * - Load alerts from data/alerts-grocery.json (or other environment files)
 * - Schedule alert arrivals according to spawn_time_range
 * - Track alert state: pending, active, resolved, missed
 * - Fire cascade children when parent alerts are unresolved at consequence time
 * - Record decision outcomes for the end-of-shift illness calculator and debrief
 *
 * See docs/game-design.md for the alert schema and cascade design rationale.
 * See data/alerts-grocery.json for all Level 1 alert definitions.
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export type AlertType =
  | "temperature"
  | "contamination"
  | "receiving"
  | "documentation"
  | "personnel";

export type AlertSeverity = "low" | "medium" | "critical";

export type ConsequenceType =
  | "immediate_illness"
  | "delayed_illness"
  | "regulatory"
  | "none";

export type DecisionQuality = "best" | "acceptable" | "deferred" | "wrong";

export type AlertStatus =
  | "scheduled"    // Not yet visible to player
  | "active"       // On player's alert queue, awaiting decision
  | "in_progress"  // Player chose an option; work is being executed
  | "delegated"    // NPC is handling it; hidden from player queue until resolution attempt
  | "resolved"     // Work complete; outcome applied
  | "missed"       // Consequence window elapsed without resolution
  | "cascade_child"; // Spawned by a parent alert — only becomes active when parent fails

export interface ResolutionOption {
  option_id: string;
  label: string;
  quality: DecisionQuality;
  outcome: string;
  illness_delta: number;
  cascade_triggers?: string[];
  educational_note?: string;
  source?: string;
  deferred_consequence_delay_seconds?: number;
  /** Semantic tags used to filter options per persona. e.g. ["log_and_report"] */
  option_tags?: string[];
  /** Work duration in seconds for this specific option. If absent, falls back to severity-based default. */
  work_duration_seconds?: number;
}

/**
 * A quiet window during the shift when few or no alerts arrive.
 * Task spawning is biased toward these windows so players have
 * breathing room to do operational work.
 */
export interface TaskWindow {
  start_ms: number;
  end_ms: number;
}

/**
 * Per-persona gameplay modifiers wired from data/personas.json.
 * All fields optional — missing values mean "no modifier applied".
 */
export interface PersonaMechanicalModifiers {
  /** Multiplier on total alert count. Carmen: 1.4 */
  alert_volume_multiplier?: number;
  /** Probability (0–1) that each low-severity alert is silently dropped from Darnell's queue. */
  low_severity_miss_rate?: number;
  /** Seconds added to each alert's consequence window — more time to react. Darnell: 10 */
  response_window_bonus_seconds?: number;
  /** Alert types on which persona-specific option filtering is applied. */
  exclusive_decisions?: { alert_types: AlertType[] };
  /** Movement speed multiplier. >1.0 = faster (Darnell 1.5×); <1.0 = slower (Maya 0.8×). Default 1.0. */
  movement_speed?: number;
  /** Probability (0–1) NPC succeeds when alert/task is delegated. Default 0.65. */
  npc_success_rate?: number;
  /** Carmen only: can force-reassign with elevated NPC success rate. */
  can_force_reassign?: boolean;
}

export interface DebriefContent {
  learning_point: string;
  citation: string;
  servsafe_domain: string;
}

export interface AlertDefinition {
  alert_id: string;
  alert_type: AlertType;
  severity: AlertSeverity;
  title: string;
  description: string;
  time_to_consequence_seconds: number;
  time_visible_to_player: boolean;
  consequence_type: ConsequenceType;
  illness_load: number;
  spawn_time_range: { min_minutes: number; max_minutes: number } | null;
  persona_visibility: string[];
  is_cascade_child?: boolean;
  parent_alert_id?: string;
  resolution_options: ResolutionOption[];
  educational_tag: string;
  cascade_triggers_if_unresolved?: string[];
  debrief_content: DebriefContent;
}

export interface ActiveAlert {
  definition: AlertDefinition;
  status: AlertStatus;
  /** Wall-clock shift time (ms) when this alert became active */
  activated_at_ms: number;
  /** Wall-clock shift time (ms) when consequence fires if unresolved */
  consequence_at_ms: number;
  /** The option the player chose, if resolved */
  chosen_option?: ResolutionOption;
  /** Wall-clock shift time (ms) when the player made their decision */
  resolved_at_ms?: number;
  /** Illness contributed by this alert's resolution (or non-resolution) */
  illness_contribution: number;
  /** IDs of cascade children spawned by this alert */
  spawned_children: string[];
  /** Whether player acknowledged (tapped) the alert */
  acknowledged: boolean;
  // ── Work-execution fields (set when status === "in_progress") ──
  /** Option selected; outcome applied when work completes */
  pending_option?: ResolutionOption;
  /** Shift ms when work started */
  work_started_at_ms?: number;
  /** Required work duration in ms (severity-based) */
  work_required_ms?: number;
  // ── Delegation fields (set when status === "delegated") ──
  /** NPC name displayed in UI during delegation ("Alex", "Jordan", etc.) */
  npc_name?: string;
  /** Shift ms when NPC resolution attempt concludes (success or failure) */
  delegation_resolve_at_ms?: number;
  /** Success rate captured at delegation time */
  delegation_success_rate?: number;
}

export interface AlertEngineState {
  environment: string;
  persona_id: string;
  alerts: Record<string, ActiveAlert>;
  /** alert_ids in the order they arrived in the player's queue */
  queue_order: string[];
  total_illness: number;
  shift_elapsed_ms: number;
}

// ─── Engine ───────────────────────────────────────────────────────────────────

// ─── Phase distribution constants ─────────────────────────────────────────────

const PHASE_WEIGHTS = { opening: 0.05, building: 0.30, crunch: 0.45, endgame: 0.20 } as const;
const PHASE_BOUNDS: Record<string, [number, number]> = {
  opening:  [0.00, 0.20],
  building: [0.20, 0.55],
  crunch:   [0.55, 0.85],
  endgame:  [0.85, 1.00],
};

/**
 * Generates 3 staggered 40-second quiet windows in the 22%–82% range.
 * The range is divided into equal thirds with one window per segment.
 * Alert and task engines use these to create breathing room mid-shift.
 */
export function generateTaskWindows(durationMs: number): TaskWindow[] {
  const WINDOW_MS = 40 * 1000;
  const rangeStart = 0.22 * durationMs;
  const rangeEnd   = 0.82 * durationMs;
  const segLen     = (rangeEnd - rangeStart) / 3;

  const windows: TaskWindow[] = [];
  for (let i = 0; i < 3; i++) {
    const segStart = rangeStart + i * segLen;
    const segEnd   = segStart + segLen;
    const start    = randomBetween(segStart, segEnd - WINDOW_MS);
    windows.push({ start_ms: start, end_ms: start + WINDOW_MS });
  }
  return windows;
}

export class AlertEngine {
  private state: AlertEngineState;
  private definitions: Record<string, AlertDefinition>;
  private modifiers: PersonaMechanicalModifiers;
  private listeners: Array<(event: AlertEngineEvent) => void> = [];

  constructor(
    alertDefinitions: AlertDefinition[],
    personaId: string,
    environment: string,
    modifiers: PersonaMechanicalModifiers = {}
  ) {
    this.definitions = Object.fromEntries(
      alertDefinitions.map((a) => [a.alert_id, a])
    );
    this.modifiers = modifiers;

    this.state = {
      environment,
      persona_id: personaId,
      alerts: {},
      queue_order: [],
      total_illness: 0,
      shift_elapsed_ms: 0,
    };
  }

  // ─── Scheduling ─────────────────────────────────────────────────────────────

  /**
   * Schedules non-cascade alerts visible to the current persona.
   *
   * Distributes alerts across 4 narrative arc phases (5/30/45/20%) so the shift
   * has a quiet opening, a steady build, a crunch, and a slight endgame taper.
   * Persona modifiers (volume multiplier, blind-spot miss rate, response bonus)
   * are applied here at schedule time — not at display time.
   *
   * @param durationMs  Actual play time in ms. Phase bounds scale proportionally.
   * @param maxAlerts   Base alert count before volume multiplier is applied.
   * @returns           Sorted schedule array + task windows for taskEngine.
   */
  scheduleShift(
    durationMs: number = 15 * 60 * 1000,
    maxAlerts: number = 14
  ): { schedule: Array<{ alert_id: string; activate_at_ms: number }>; taskWindows: TaskWindow[] } {
    const BASE_DURATION_MS = 15 * 60 * 1000;
    const scale = durationMs / BASE_DURATION_MS;

    // Apply volume multiplier (Carmen gets 40% more alerts)
    const effectiveMax = Math.round(maxAlerts * (this.modifiers.alert_volume_multiplier ?? 1));

    // Collect schedulable alerts for this persona
    let candidates = Object.values(this.definitions).filter(
      (def) =>
        !def.is_cascade_child &&
        def.persona_visibility.includes(this.state.persona_id) &&
        def.spawn_time_range !== null
    );

    // Apply low_severity_miss_rate — Darnell's blind spot: alert never enters queue
    const missRate = this.modifiers.low_severity_miss_rate ?? 0;
    if (missRate > 0) {
      candidates = candidates.filter(
        (def) => def.severity !== "low" || Math.random() >= missRate
      );
    }

    // Prioritise by severity so trimming drops less critical alerts first
    const SEVERITY_ORDER = { critical: 0, medium: 1, low: 2 };
    const sorted = [...candidates].sort(
      (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
    );
    const selected = sorted.slice(0, effectiveMax);

    // Shuffle to avoid all high-severity alerts landing in the same phase
    shuffleArray(selected);

    // Generate quiet task windows; alerts will be nudged out of them
    const taskWindows = generateTaskWindows(durationMs);

    // Build weighted phase assignment array, then shuffle it
    const phases: string[] = [];
    const n = selected.length;
    const phaseCounts = {
      opening:  Math.max(n > 0 ? 1 : 0, Math.round(n * PHASE_WEIGHTS.opening)),
      building: Math.round(n * PHASE_WEIGHTS.building),
      crunch:   Math.round(n * PHASE_WEIGHTS.crunch),
      endgame:  Math.round(n * PHASE_WEIGHTS.endgame),
    };
    for (const [phase, count] of Object.entries(phaseCounts)) {
      for (let i = 0; i < count; i++) phases.push(phase);
    }
    // Adjust to exact length — add or trim from crunch
    while (phases.length < n) phases.push("crunch");
    phases.length = n;
    shuffleArray(phases);

    const bonusMs = (this.modifiers.response_window_bonus_seconds ?? 0) * 1000;
    const schedule: Array<{ alert_id: string; activate_at_ms: number }> = [];

    for (let i = 0; i < selected.length; i++) {
      const def = selected[i];
      const [pMin, pMax] = PHASE_BOUNDS[phases[i]];

      let activateAtMs = randomBetween(pMin * durationMs, pMax * durationMs);
      // Nudge out of any quiet task window
      activateAtMs = nudgePastWindows(activateAtMs, taskWindows);

      // Scale consequence window; Darnell gets extra response time
      const consequenceWindowMs = def.time_to_consequence_seconds * 1000 * scale + bonusMs;

      this.state.alerts[def.alert_id] = {
        definition: def,
        status: "scheduled",
        activated_at_ms: activateAtMs,
        consequence_at_ms: activateAtMs + consequenceWindowMs,
        illness_contribution: 0,
        spawned_children: [],
        acknowledged: false,
      };

      schedule.push({ alert_id: def.alert_id, activate_at_ms: activateAtMs });
    }

    schedule.sort((a, b) => a.activate_at_ms - b.activate_at_ms);

    // Guarantee at least one alert fires within the first 15 real seconds so
    // the player gets immediate feedback regardless of shift length.
    const FIRST_FIRE_GUARANTEE_MS = 15_000;
    if (schedule.length > 0 && schedule[0].activate_at_ms > FIRST_FIRE_GUARANTEE_MS) {
      const entry  = schedule[0];
      const alert  = this.state.alerts[entry.alert_id];
      const responseWindow = alert.consequence_at_ms - alert.activated_at_ms;
      const newTime = randomBetween(5_000, 12_000);
      alert.activated_at_ms   = newTime;
      alert.consequence_at_ms = newTime + responseWindow;
      entry.activate_at_ms    = newTime;
      schedule.sort((a, b) => a.activate_at_ms - b.activate_at_ms);
    }

    return { schedule, taskWindows };
  }

  // ─── Tick ────────────────────────────────────────────────────────────────────

  /**
   * Advance the engine to the given elapsed shift time.
   * Called by shiftTimer on each tick. Activates scheduled alerts, fires
   * consequences for expired alerts, and emits events for the UI.
   */
  tick(elapsedMs: number): void {
    this.state.shift_elapsed_ms = elapsedMs;

    for (const [id, alert] of Object.entries(this.state.alerts)) {
      switch (alert.status) {
        case "scheduled":
          if (elapsedMs >= alert.activated_at_ms) {
            this.activateAlert(id);
          }
          break;

        case "active":
          if (elapsedMs >= alert.consequence_at_ms) {
            this.fireConsequence(id, "missed");
          }
          break;

        case "in_progress":
          // Consequence window is frozen — player committed to action.
          // Complete work when elapsed time reaches the required duration.
          if (
            alert.work_started_at_ms !== undefined &&
            alert.work_required_ms !== undefined &&
            elapsedMs >= alert.work_started_at_ms + alert.work_required_ms
          ) {
            this.completeWork(id);
          }
          break;

        case "delegated":
          if (elapsedMs >= alert.delegation_resolve_at_ms!) {
            if (Math.random() < alert.delegation_success_rate!) {
              this.completeDelegation(id);
            } else {
              this.failDelegation(id);
            }
          }
          break;

        // resolved / missed / cascade_child: no further processing
      }
    }
  }

  // ─── Player Actions ──────────────────────────────────────────────────────────

  /**
   * Player taps an alert to acknowledge it. Required before choosing an option.
   */
  acknowledgeAlert(alertId: string): void {
    const alert = this.requireActive(alertId);
    if (!alert.acknowledged) {
      alert.acknowledged = true;
      this.emit({ type: "alert_acknowledged", alert_id: alertId });
    }
  }

  /**
   * Player selects a resolution option for an alert.
   * Starts the work execution phase — outcome is applied when work completes.
   * If shared=true, NPC is helping: work duration is halved.
   */
  resolveAlert(alertId: string, optionId: string, shared = false): void {
    const alert = this.requireActive(alertId);

    const option = alert.definition.resolution_options.find(
      (o) => o.option_id === optionId
    );
    if (!option) {
      throw new Error(`Unknown option "${optionId}" for alert "${alertId}"`);
    }

    alert.status = "in_progress";
    alert.pending_option = option;
    alert.work_started_at_ms = this.state.shift_elapsed_ms;
    alert.work_required_ms = workDurationMs(alert.definition, option);
    if (shared) {
      alert.work_required_ms = Math.max(5000, Math.floor(alert.work_required_ms * 0.5));
    }

    this.emit({ type: "alert_work_started", alert_id: alertId, option_id: optionId });
  }

  /**
   * Player delegates an alert to an NPC. Alert leaves the player queue.
   * NPC will attempt resolution at 50–80% through the remaining consequence window.
   * On failure, alert returns to active with a shortened window.
   */
  delegateAlert(alertId: string, successRate: number): string {
    const alert = this.requireActive(alertId);
    const npcName = pickNpc();
    const remaining = alert.consequence_at_ms - this.state.shift_elapsed_ms;
    const resolveAt = this.state.shift_elapsed_ms + remaining * randomBetween(50, 80) / 100;

    alert.status = "delegated";
    alert.npc_name = npcName;
    alert.delegation_resolve_at_ms = resolveAt;
    alert.delegation_success_rate = successRate;

    this.emit({ type: "alert_delegated", alert_id: alertId, npc_name: npcName });
    return npcName;
  }

  // ─── Internal ────────────────────────────────────────────────────────────────

  /**
   * Work duration is complete — apply the outcome, fire cascades, emit resolved.
   */
  private completeWork(alertId: string): void {
    const alert = this.state.alerts[alertId];
    const option = alert.pending_option!;

    alert.status = "resolved";
    alert.chosen_option = option;
    alert.resolved_at_ms = this.state.shift_elapsed_ms;
    alert.illness_contribution = option.illness_delta;
    this.state.total_illness += option.illness_delta;

    for (const childId of option.cascade_triggers ?? []) {
      this.spawnCascadeChild(alertId, childId);
    }

    this.emit({
      type: "alert_resolved",
      alert_id: alertId,
      option_id: option.option_id,
      quality: option.quality,
      illness_delta: option.illness_delta,
    });
  }

  /** NPC successfully resolved the delegated alert — acceptable quality outcome. */
  private completeDelegation(alertId: string): void {
    const alert = this.state.alerts[alertId];
    const def = alert.definition;
    const syntheticOption: ResolutionOption = {
      option_id: "npc_handled",
      label: `Delegated to ${alert.npc_name}`,
      quality: "acceptable",
      outcome: "NPC worker handled the situation.",
      illness_delta: Math.round(def.illness_load * 0.1),
    };

    alert.status = "resolved";
    alert.chosen_option = syntheticOption;
    alert.resolved_at_ms = this.state.shift_elapsed_ms;
    alert.illness_contribution = syntheticOption.illness_delta;
    this.state.total_illness += syntheticOption.illness_delta;

    this.emit({
      type: "alert_resolved",
      alert_id: alertId,
      option_id: "npc_handled",
      quality: "acceptable",
      illness_delta: syntheticOption.illness_delta,
    });
  }

  /** NPC failed to resolve the delegated alert — returns to active with shortened window. */
  private failDelegation(alertId: string): void {
    const alert = this.state.alerts[alertId];
    const remaining = alert.consequence_at_ms - this.state.shift_elapsed_ms;
    // Give 40% of the original remaining window back
    alert.consequence_at_ms = this.state.shift_elapsed_ms + Math.max(10000, remaining * 0.4);
    alert.status = "active";
    const npcName = alert.npc_name;
    alert.npc_name = undefined;
    alert.delegation_resolve_at_ms = undefined;
    alert.delegation_success_rate = undefined;

    this.emit({ type: "alert_delegation_failed", alert_id: alertId, npc_name: npcName ?? "NPC" });
  }

  private activateAlert(alertId: string): void {
    const alert = this.state.alerts[alertId];
    alert.status = "active";
    this.state.queue_order.push(alertId);
    this.emit({ type: "alert_activated", alert_id: alertId });
  }

  private fireConsequence(alertId: string, reason: "missed"): void {
    const alert = this.state.alerts[alertId];
    alert.status = "missed";
    alert.illness_contribution = alert.definition.illness_load;
    this.state.total_illness += alert.definition.illness_load;

    // Spawn all cascades defined on the alert definition
    const cascadeIds = alert.definition.cascade_triggers_if_unresolved ?? [];
    for (const childId of cascadeIds) {
      this.spawnCascadeChild(alertId, childId);
    }

    this.emit({
      type: "alert_consequence_fired",
      alert_id: alertId,
      reason,
      illness_delta: alert.definition.illness_load,
    });
  }

  /**
   * Spawns a cascade child alert. The child activates immediately and inherits
   * its own consequence window from its definition.
   */
  private spawnCascadeChild(parentId: string, childId: string): void {
    const childDef = this.definitions[childId];
    if (!childDef) {
      console.warn(`[AlertEngine] Unknown cascade child: "${childId}" (parent: "${parentId}")`);
      return;
    }

    // Don't spawn a child that's already active (deduplication)
    if (this.state.alerts[childId]) {
      return;
    }

    // Check persona visibility for this child
    if (!childDef.persona_visibility.includes(this.state.persona_id)) {
      return;
    }

    const now = this.state.shift_elapsed_ms;
    const child: ActiveAlert = {
      definition: childDef,
      status: "active",
      activated_at_ms: now,
      consequence_at_ms: now + childDef.time_to_consequence_seconds * 1000,
      illness_contribution: 0,
      spawned_children: [],
      acknowledged: false,
    };

    this.state.alerts[childId] = child;
    this.state.queue_order.push(childId);

    const parent = this.state.alerts[parentId];
    if (parent) parent.spawned_children.push(childId);

    this.emit({ type: "cascade_spawned", parent_id: parentId, child_id: childId });
    this.emit({ type: "alert_activated", alert_id: childId });
  }

  private requireActive(alertId: string): ActiveAlert {
    const alert = this.state.alerts[alertId];
    if (!alert) throw new Error(`Alert "${alertId}" not found`);
    if (alert.status !== "active") {
      throw new Error(`Alert "${alertId}" is not active (status: ${alert.status})`);
    }
    return alert;
  }

  // ─── Events ──────────────────────────────────────────────────────────────────

  on(listener: (event: AlertEngineEvent) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private emit(event: AlertEngineEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  // ─── Read-only accessors ──────────────────────────────────────────────────────

  getState(): Readonly<AlertEngineState> {
    return this.state;
  }

  /** Returns alerts the player should see: awaiting decision + work in progress. */
  getActiveAlerts(): ActiveAlert[] {
    return this.state.queue_order
      .map((id) => this.state.alerts[id])
      .filter((a) => a.status === "active" || a.status === "in_progress");
  }

  getAlertById(alertId: string): ActiveAlert | undefined {
    return this.state.alerts[alertId];
  }

  getTotalIllness(): number {
    return this.state.total_illness;
  }

  /**
   * Called when the shift timer expires. Flushes all alerts still in "active"
   * status — the player ran out of time without resolving them. Each is treated
   * as missed: full illness_load applied, cascades spawned, consequence event emitted.
   *
   * "in_progress" alerts are left as-is: the player committed to an action even
   * if the shift clock beat them to completion. No penalty for trying.
   */
  finalizeShift(): void {
    for (const [id, alert] of Object.entries(this.state.alerts)) {
      if (alert.status === "active") {
        this.fireConsequence(id, "missed");
      } else if (alert.status === "delegated") {
        // Shift ended while NPC was still working — do a final resolution roll
        if (Math.random() < (alert.delegation_success_rate ?? 0.65)) {
          this.completeDelegation(id);
        } else {
          this.fireConsequence(id, "missed");
        }
      }
    }
  }
}

// ─── Event Types ──────────────────────────────────────────────────────────────

export type AlertEngineEvent =
  | { type: "alert_activated"; alert_id: string }
  | { type: "alert_acknowledged"; alert_id: string }
  | { type: "alert_work_started"; alert_id: string; option_id: string }
  | {
      type: "alert_resolved";
      alert_id: string;
      option_id: string;
      quality: DecisionQuality;
      illness_delta: number;
    }
  | {
      type: "alert_consequence_fired";
      alert_id: string;
      reason: "missed";
      illness_delta: number;
    }
  | { type: "cascade_spawned"; parent_id: string; child_id: string }
  | { type: "alert_delegated"; alert_id: string; npc_name: string }
  | { type: "alert_delegation_failed"; alert_id: string; npc_name: string };

// ─── Utilities ────────────────────────────────────────────────────────────────

const NPC_NAMES = ["Alex", "Jordan", "Sam", "Pat", "Riley"];
function pickNpc(): string { return NPC_NAMES[Math.floor(Math.random() * NPC_NAMES.length)]; }

function randomBetween(minMs: number, maxMs: number): number {
  return Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
}

/**
 * How long the player spends executing their chosen action.
 * Reads from the option's work_duration_seconds if present;
 * falls back to severity-based defaults (low: 20s, medium: 40s, critical: 60s).
 */
function workDurationMs(def: AlertDefinition, option: ResolutionOption): number {
  if (option.work_duration_seconds !== undefined) {
    return option.work_duration_seconds * 1000;
  }
  const BASE_SECONDS = { low: 20, medium: 40, critical: 60 } as const;
  return BASE_SECONDS[def.severity] * 1000;
}

/** Fisher-Yates in-place shuffle */
function shuffleArray<T>(arr: T[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

/**
 * If `timeMs` lands inside a quiet task window, push it to 1 second after the
 * window ends. Prevents alert bursts from colliding with task breathing room.
 */
function nudgePastWindows(timeMs: number, windows: TaskWindow[]): number {
  for (const w of windows) {
    if (timeMs >= w.start_ms && timeMs <= w.end_ms) {
      return w.end_ms + 1000;
    }
  }
  return timeMs;
}
