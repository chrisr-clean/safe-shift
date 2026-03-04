/**
 * illnessCalculator.ts — SafeShift
 *
 * Aggregates illness load from the alert engine's resolved/unresolved alerts
 * and produces the end-of-shift report data structures.
 *
 * The illness count is the primary metric in SafeShift — not a score.
 * "You made 23 people sick" is the headline. The causal chain explains why.
 *
 * Responsibilities:
 * - Sum illness_contribution across all alerts
 * - Build causal chain: originating alert → decisions made → illness outcome
 * - Identify correctly resolved alerts for positive reinforcement
 * - Tag debrief content for this shift's specific failures
 * - Persist trend data (last 5 shifts) to localStorage
 *
 * See docs/game-design.md for end-of-shift report design.
 */

import type { ActiveAlert, AlertEngineState, DecisionQuality } from "./alertEngine";

// ─── Report Types ─────────────────────────────────────────────────────────────

export interface CausalChainEntry {
  /** The originating alert in this chain */
  root_alert_id: string;
  root_alert_title: string;
  root_alert_type: string;
  /** Steps in the chain: alert → decision → consequence → illness */
  steps: CausalChainStep[];
  /** Total illness load attributable to this chain */
  total_illness: number;
  /** The debrief content for the root alert */
  debrief_learning_point: string;
  debrief_citation: string;
  debrief_servsafe_domain: string;
}

export interface CausalChainStep {
  alert_id: string;
  alert_title: string;
  alert_type: string;
  severity: string;
  /** When the alert activated (shift ms) */
  activated_at_ms: number;
  /** When the player decided, if at all */
  resolved_at_ms?: number;
  /** null if alert was missed (no decision made) */
  decision_made: string | null;
  decision_quality: DecisionQuality | "missed";
  illness_contribution: number;
  /** true if this step spawned the next step in the chain */
  spawned_cascade: boolean;
}

export interface SuccessEntry {
  alert_id: string;
  alert_title: string;
  alert_type: string;
  severity: string;
  decision_made: string;
  decision_quality: "best" | "acceptable";
}

export interface ShiftTrendEntry {
  shift_id: string;
  persona_id: string;
  environment: string;
  timestamp: number;
  total_illness: number;
  alerts_received: number;
  alerts_resolved: number;
  alerts_missed: number;
  most_missed_alert_type: string | null;
}

export interface EndOfShiftReport {
  /** Unique id for this shift run */
  shift_id: string;
  persona_id: string;
  environment: string;
  /** Total shift duration in ms */
  duration_ms: number;

  /** The headline number */
  total_illness: number;

  /** Summary counts */
  summary: {
    alerts_received: number;
    alerts_resolved: number;
    alerts_missed: number;
    alerts_deferred_consequence: number;
    alerts_resolved_best: number;
    alerts_resolved_acceptable: number;
    alerts_resolved_wrong: number;
  };

  /** Causal chains for all illness-generating paths */
  causal_chains: CausalChainEntry[];

  /** Correctly handled alerts for positive reinforcement section */
  successes: SuccessEntry[];

  /** 2-3 focused debrief points from this shift's specific failures */
  debrief_points: DebriefPoint[];

  /** Local storage trend (last 5 shifts including this one) */
  trend: ShiftTrendEntry[];
}

export interface DebriefPoint {
  educational_tag: string;
  learning_point: string;
  citation: string;
  servsafe_domain: string;
  /** How many illness points this topic contributed */
  illness_contribution: number;
}

// ─── Calculator ───────────────────────────────────────────────────────────────

const TREND_STORAGE_KEY = "safeshift_trend";
const MAX_TREND_ENTRIES = 5;

export function calculateEndOfShiftReport(
  engineState: AlertEngineState,
  durationMs: number,
  shiftId: string
): EndOfShiftReport {
  const allAlerts = Object.values(engineState.alerts);

  // ─── Summary counts ───────────────────────────────────────────────────────

  const received = allAlerts.filter(
    (a) => a.status !== "scheduled" && a.status !== "cascade_child"
  );
  const resolved = allAlerts.filter((a) => a.status === "resolved");
  const missed = allAlerts.filter((a) => a.status === "missed");

  const byQuality = (q: DecisionQuality) =>
    resolved.filter((a) => a.chosen_option?.quality === q).length;

  const summary = {
    alerts_received: received.length,
    alerts_resolved: resolved.length,
    alerts_missed: missed.length,
    alerts_deferred_consequence: resolved.filter(
      (a) => a.chosen_option?.quality === "deferred" && a.illness_contribution > 0
    ).length,
    alerts_resolved_best: byQuality("best"),
    alerts_resolved_acceptable: byQuality("acceptable"),
    alerts_resolved_wrong: byQuality("wrong"),
  };

  // ─── Causal chains ────────────────────────────────────────────────────────
  //
  // Build chains starting from root alerts (non-cascade-children).
  // Each chain follows the spawned_children links depth-first.

  const chains: CausalChainEntry[] = [];
  const rootAlerts = allAlerts.filter(
    (a) => !a.definition.is_cascade_child && a.illness_contribution > 0
  );

  // Also include roots that spawned illness through cascades
  const rootsWithCascadeIllness = allAlerts.filter(
    (a) =>
      !a.definition.is_cascade_child &&
      a.illness_contribution === 0 &&
      chainTotalIllness(a, engineState.alerts) > 0
  );

  const chainRoots = [...rootAlerts, ...rootsWithCascadeIllness];
  // Deduplicate
  const seenRoots = new Set<string>();
  for (const root of chainRoots) {
    if (seenRoots.has(root.definition.alert_id)) continue;
    seenRoots.add(root.definition.alert_id);

    const steps = buildChainSteps(root, engineState.alerts);
    if (steps.length === 0) continue;

    const chainIllness = steps.reduce((sum, s) => sum + s.illness_contribution, 0);
    if (chainIllness === 0) continue;

    chains.push({
      root_alert_id: root.definition.alert_id,
      root_alert_title: root.definition.title,
      root_alert_type: root.definition.alert_type,
      steps,
      total_illness: chainIllness,
      debrief_learning_point: root.definition.debrief_content.learning_point,
      debrief_citation: root.definition.debrief_content.citation,
      debrief_servsafe_domain: root.definition.debrief_content.servsafe_domain,
    });
  }

  chains.sort((a, b) => b.total_illness - a.total_illness);

  // ─── Successes ────────────────────────────────────────────────────────────

  const successes: SuccessEntry[] = resolved
    .filter(
      (a) =>
        a.chosen_option?.quality === "best" ||
        a.chosen_option?.quality === "acceptable"
    )
    .filter((a) => a.illness_contribution === 0)
    .map((a) => ({
      alert_id: a.definition.alert_id,
      alert_title: a.definition.title,
      alert_type: a.definition.alert_type,
      severity: a.definition.severity,
      decision_made: a.chosen_option!.label,
      decision_quality: a.chosen_option!.quality as "best" | "acceptable",
    }));

  // ─── Debrief points ───────────────────────────────────────────────────────
  //
  // Pick the top 2-3 educational tags from the illness-generating alerts.
  // Group by educational_tag so we surface focused topics, not a list of every mistake.

  const tagIllness = new Map<string, { content: typeof allAlerts[0]["definition"]["debrief_content"]; total: number }>();

  for (const chain of chains) {
    for (const step of chain.steps) {
      if (step.illness_contribution === 0) continue;
      const alert = engineState.alerts[step.alert_id];
      if (!alert) continue;
      const tag = alert.definition.educational_tag;
      const existing = tagIllness.get(tag);
      if (existing) {
        existing.total += step.illness_contribution;
      } else {
        tagIllness.set(tag, {
          content: alert.definition.debrief_content,
          total: step.illness_contribution,
        });
      }
    }
  }

  const debriefPoints: DebriefPoint[] = Array.from(tagIllness.entries())
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 3)
    .map(([tag, { content, total }]) => ({
      educational_tag: tag,
      learning_point: content.learning_point,
      citation: content.citation,
      servsafe_domain: content.servsafe_domain,
      illness_contribution: total,
    }));

  // ─── Trend ────────────────────────────────────────────────────────────────

  const mostMissedType = mostMissedAlertType(missed);

  const thisEntry: ShiftTrendEntry = {
    shift_id: shiftId,
    persona_id: engineState.persona_id,
    environment: engineState.environment,
    timestamp: Date.now(),
    total_illness: engineState.total_illness,
    alerts_received: summary.alerts_received,
    alerts_resolved: summary.alerts_resolved,
    alerts_missed: summary.alerts_missed,
    most_missed_alert_type: mostMissedType,
  };

  const trend = appendTrend(thisEntry);

  // ─── Report ───────────────────────────────────────────────────────────────

  return {
    shift_id: shiftId,
    persona_id: engineState.persona_id,
    environment: engineState.environment,
    duration_ms: durationMs,
    total_illness: engineState.total_illness,
    summary,
    causal_chains: chains,
    successes,
    debrief_points: debriefPoints,
    trend,
  };
}

// ─── Internal Helpers ─────────────────────────────────────────────────────────

function buildChainSteps(
  alert: ActiveAlert,
  allAlerts: Record<string, ActiveAlert>
): CausalChainStep[] {
  const steps: CausalChainStep[] = [];

  function walk(a: ActiveAlert): void {
    const hasChildren = a.spawned_children.length > 0;
    steps.push({
      alert_id: a.definition.alert_id,
      alert_title: a.definition.title,
      alert_type: a.definition.alert_type,
      severity: a.definition.severity,
      activated_at_ms: a.activated_at_ms,
      resolved_at_ms: a.resolved_at_ms,
      decision_made: a.chosen_option?.label ?? null,
      decision_quality: a.status === "missed" ? "missed" : (a.chosen_option?.quality ?? "missed"),
      illness_contribution: a.illness_contribution,
      spawned_cascade: hasChildren,
    });

    for (const childId of a.spawned_children) {
      const child = allAlerts[childId];
      if (child) walk(child);
    }
  }

  walk(alert);
  return steps;
}

function chainTotalIllness(
  root: ActiveAlert,
  allAlerts: Record<string, ActiveAlert>
): number {
  let total = root.illness_contribution;
  for (const childId of root.spawned_children) {
    const child = allAlerts[childId];
    if (child) total += chainTotalIllness(child, allAlerts);
  }
  return total;
}

function mostMissedAlertType(missed: ActiveAlert[]): string | null {
  if (missed.length === 0) return null;
  const counts = new Map<string, number>();
  for (const a of missed) {
    counts.set(a.definition.alert_type, (counts.get(a.definition.alert_type) ?? 0) + 1);
  }
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0][0];
}

function appendTrend(entry: ShiftTrendEntry): ShiftTrendEntry[] {
  let existing: ShiftTrendEntry[] = [];
  try {
    const raw = localStorage.getItem(TREND_STORAGE_KEY);
    if (raw) existing = JSON.parse(raw) as ShiftTrendEntry[];
  } catch {
    // Corrupt storage — start fresh
  }

  const updated = [...existing, entry].slice(-MAX_TREND_ENTRIES);
  try {
    localStorage.setItem(TREND_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Storage quota exceeded — trend is optional, don't throw
  }
  return updated;
}
