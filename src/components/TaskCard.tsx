/**
 * TaskCard.tsx — SafeShift
 *
 * Operational job task in the player's queue. Visually distinct from AlertCards:
 * - Green left border instead of severity color
 * - Shows work progress bar when in_progress
 * - Shows expiry countdown
 * - No severity badge — tasks aren't safety-critical
 */

import type { ActiveTask } from "../game/taskEngine";

const TASK_COLOR = "#4ade80"; // green — operationally normal, not a safety issue

interface Props {
  task: ActiveTask;
  elapsed: number;
  progressFraction: number;
  onSelect: (taskId: string) => void;
}

export default function TaskCard({ task, elapsed, progressFraction, onSelect }: Props) {
  const { definition, status, expires_at_ms } = task;
  const isWorking = status === "in_progress";

  // Time until task expires
  const remainingMs  = Math.max(0, expires_at_ms - elapsed);
  const remainingMin = Math.floor(remainingMs / 60000);
  const remainingSec = Math.floor((remainingMs % 60000) / 1000);
  const expiryStr    = `${remainingMin}:${String(remainingSec).padStart(2, "0")}`;
  const isUrgent     = remainingMs < 45000; // under 45 seconds

  const hasPartialProgress = task.progress_ms > 0 && !isWorking;

  return (
    <button
      style={{
        ...s.card,
        borderLeftColor: isUrgent ? "#E8A838" : TASK_COLOR,
        opacity: 1,
      }}
      onClick={() => onSelect(definition.task_id)}
      aria-label={`Job task: ${definition.title}. Tap to manage.`}
    >
      {/* Header row */}
      <div style={s.headerRow}>
        <span style={s.typeLabel}>📋 job task</span>
        {isWorking && <span style={s.workingBadge}>Working…</span>}
      </div>

      {/* Title */}
      <p style={s.title}>{definition.title}</p>

      {/* Progress bar — shown when in progress or partially done */}
      {(isWorking || hasPartialProgress) && (
        <div style={s.progressTrack}>
          <div
            style={{
              ...s.progressFill,
              width: `${progressFraction * 100}%`,
              backgroundColor: isWorking ? TASK_COLOR : "#4ade8088",
            }}
          />
        </div>
      )}

      {/* Footer */}
      <div style={s.footer}>
        {hasPartialProgress && !isWorking && (
          <span style={s.partial}>Interrupted — {Math.round(progressFraction * 100)}% done</span>
        )}
        <span
          style={{
            ...s.expiry,
            color: isUrgent ? "#E8A838" : "#666",
            marginLeft: "auto",
          }}
        >
          {remainingMs === 0 ? "Expired" : `${expiryStr} left`}
        </span>
      </div>
    </button>
  );
}

const s: Record<string, React.CSSProperties> = {
  card: {
    display: "flex",
    flexDirection: "column",
    gap: "0.35rem",
    backgroundColor: "#1a2332",
    border: "none",
    borderLeft: "4px solid transparent",
    borderRadius: 10,
    padding: "0.75rem 1rem",
    cursor: "pointer",
    textAlign: "left",
    color: "#e8e8e8",
    width: "100%",
  },
  headerRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },
  typeLabel: {
    fontSize: "0.68rem",
    color: "#4ade80",
    fontWeight: 600,
    letterSpacing: "0.04em",
  },
  workingBadge: {
    fontSize: "0.68rem",
    color: "#4ade80",
    fontWeight: 700,
    letterSpacing: "0.04em",
  },
  title: {
    margin: 0,
    fontSize: "0.9rem",
    fontWeight: 600,
    color: "#d1d5db",
  },
  progressTrack: {
    height: 4,
    backgroundColor: "#374151",
    borderRadius: 99,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 99,
    transition: "width 0.5s linear",
  },
  footer: {
    display: "flex",
    alignItems: "center",
    marginTop: "0.1rem",
  },
  partial: {
    fontSize: "0.7rem",
    color: "#888",
  },
  expiry: {
    fontSize: "0.72rem",
    fontWeight: 600,
    fontVariantNumeric: "tabular-nums",
  },
};
