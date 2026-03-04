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
  | "scheduled"  // Not yet visible to player
  | "active"     // On player's alert queue
  | "resolved"   // Player made a decision
  | "missed"     // Consequence window elapsed without resolution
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

export class AlertEngine {
  private state: AlertEngineState;
  private definitions: Record<string, AlertDefinition>;
  private listeners: Array<(event: AlertEngineEvent) => void> = [];

  constructor(
    alertDefinitions: AlertDefinition[],
    personaId: string,
    environment: string
  ) {
    this.definitions = Object.fromEntries(
      alertDefinitions.map((a) => [a.alert_id, a])
    );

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
   * @param durationMs   Actual play time in ms. Spawn times from the JSON are
   *                     designed for a 15-min shift and are scaled proportionally
   *                     so alerts spread evenly across whatever duration is chosen.
   * @param maxAlerts    Maximum number of alerts to schedule (density control).
   *                     Alerts are prioritised by severity before trimming.
   */
  scheduleShift(
    durationMs: number = 15 * 60 * 1000,
    maxAlerts: number = 14
  ): Array<{ alert_id: string; activate_at_ms: number }> {
    const BASE_DURATION_MS = 15 * 60 * 1000;
    const scale = durationMs / BASE_DURATION_MS;

    // Collect all schedulable alerts for this persona
    const candidates = Object.values(this.definitions).filter(
      (def) =>
        !def.is_cascade_child &&
        def.persona_visibility.includes(this.state.persona_id) &&
        def.spawn_time_range !== null
    );

    // Prioritise by severity so trimming drops less critical alerts first
    const SEVERITY_ORDER = { critical: 0, medium: 1, low: 2 };
    const sorted = [...candidates].sort(
      (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
    );
    const selected = sorted.slice(0, maxAlerts);

    const schedule: Array<{ alert_id: string; activate_at_ms: number }> = [];

    for (const def of selected) {
      const range = def.spawn_time_range!;

      // Scale spawn window to the chosen duration
      const minMs = range.min_minutes * 60 * 1000 * scale;
      const maxMs = range.max_minutes * 60 * 1000 * scale;
      const activateAtMs = randomBetween(minMs, maxMs);

      // Scale the consequence window by the same factor
      const consequenceWindowMs = def.time_to_consequence_seconds * 1000 * scale;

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

    return schedule.sort((a, b) => a.activate_at_ms - b.activate_at_ms);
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
   */
  resolveAlert(alertId: string, optionId: string): void {
    const alert = this.requireActive(alertId);

    const option = alert.definition.resolution_options.find(
      (o) => o.option_id === optionId
    );
    if (!option) {
      throw new Error(`Unknown option "${optionId}" for alert "${alertId}"`);
    }

    alert.status = "resolved";
    alert.chosen_option = option;
    alert.resolved_at_ms = this.state.shift_elapsed_ms;
    alert.illness_contribution = option.illness_delta;
    this.state.total_illness += option.illness_delta;

    // Trigger any cascades defined on the chosen option
    for (const childId of option.cascade_triggers ?? []) {
      this.spawnCascadeChild(alertId, childId);
    }

    this.emit({
      type: "alert_resolved",
      alert_id: alertId,
      option_id: optionId,
      quality: option.quality,
      illness_delta: option.illness_delta,
    });
  }

  // ─── Internal ────────────────────────────────────────────────────────────────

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

  getActiveAlerts(): ActiveAlert[] {
    return this.state.queue_order
      .map((id) => this.state.alerts[id])
      .filter((a) => a.status === "active");
  }

  getAlertById(alertId: string): ActiveAlert | undefined {
    return this.state.alerts[alertId];
  }

  getTotalIllness(): number {
    return this.state.total_illness;
  }
}

// ─── Event Types ──────────────────────────────────────────────────────────────

export type AlertEngineEvent =
  | { type: "alert_activated"; alert_id: string }
  | { type: "alert_acknowledged"; alert_id: string }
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
  | { type: "cascade_spawned"; parent_id: string; child_id: string };

// ─── Utilities ────────────────────────────────────────────────────────────────

function randomBetween(minMs: number, maxMs: number): number {
  return Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
}
