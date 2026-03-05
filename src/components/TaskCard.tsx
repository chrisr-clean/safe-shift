/**
 * TaskCard.tsx — SafeShift
 *
 * Operational job task in the player's queue. Visually distinct from
 * AlertCards: green left border, task-specific progress + expiry logic.
 *
 * Structural colors use CSS variables. Task/success colors use the
 * Cleansheet semantic color system — green identity preserved in both modes.
 */

import type { ActiveTask } from "../game/taskEngine";
import { useTheme } from "../hooks/useTheme";
import { TASK_SCALE, getSeverityScale, toHsl, toHslAlpha, type ColorMode } from "../lib/colors";

interface Props {
  task: ActiveTask;
  elapsed: number;
  progressFraction: number;
  onSelect: (taskId: string) => void;
}

export default function TaskCard({ task, elapsed, progressFraction, onSelect }: Props) {
  const { isDark } = useTheme();
  const mode: ColorMode = isDark ? "dark" : "light";

  const { definition, status, expires_at_ms } = task;
  const isWorking = status === "in_progress";

  // Time until task expires
  const remainingMs  = Math.max(0, expires_at_ms - elapsed);
  const remainingMin = Math.floor(remainingMs / 60000);
  const remainingSec = Math.floor((remainingMs % 60000) / 1000);
  const expiryStr    = `${remainingMin}:${String(remainingSec).padStart(2, "0")}`;
  const isUrgent     = remainingMs < 45000;

  const hasPartialProgress = task.progress_ms > 0 && !isWorking;

  const taskScale    = TASK_SCALE[mode];
  const taskAccent   = toHsl(taskScale.accent);
  const warnAccent   = toHsl(getSeverityScale("medium", mode).accent);

  const borderColor  = isUrgent ? warnAccent : taskAccent;
  const partialAccent = toHslAlpha(taskScale.accent, 0.5); // dimmed when interrupted

  return (
    <button
      style={{
        ...s.card,
        backgroundColor: "hsl(var(--card))",
        color:           "hsl(var(--foreground))",
        borderLeftColor: borderColor,
      }}
      onClick={() => onSelect(definition.task_id)}
      aria-label={`Job task: ${definition.title}. Tap to manage.`}
    >
      {/* Header row */}
      <div style={s.headerRow}>
        <span style={{ ...s.typeLabel, color: taskAccent }}>📋 job task</span>
        {isWorking && (
          <span style={{ ...s.workingBadge, color: taskAccent }}>Working…</span>
        )}
      </div>

      {/* Title */}
      <p style={s.title}>{definition.title}</p>

      {/* Progress bar */}
      {(isWorking || hasPartialProgress) && (
        <div style={{ ...s.progressTrack, backgroundColor: "hsl(var(--secondary))" }}>
          <div
            style={{
              ...s.progressFill,
              width:           `${progressFraction * 100}%`,
              backgroundColor: isWorking ? taskAccent : partialAccent,
            }}
          />
        </div>
      )}

      {/* Footer */}
      <div style={s.footer}>
        {hasPartialProgress && !isWorking && (
          <span style={{ ...s.partial, color: "hsl(var(--muted-foreground))" }}>
            Interrupted — {Math.round(progressFraction * 100)}% done
          </span>
        )}
        <span
          style={{
            ...s.expiry,
            color: isUrgent ? warnAccent : "hsl(var(--muted-foreground))",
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
    border: "none",
    borderLeft: "4px solid transparent",
    borderRadius: 10,
    padding: "0.75rem 1rem",
    cursor: "pointer",
    textAlign: "left",
    width: "100%",
  },
  headerRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },
  typeLabel: {
    fontSize: "0.68rem",
    fontWeight: 600,
    letterSpacing: "0.04em",
  },
  workingBadge: {
    fontSize: "0.68rem",
    fontWeight: 700,
    letterSpacing: "0.04em",
  },
  title: {
    margin: 0,
    fontSize: "0.9rem",
    fontWeight: 600,
  },
  progressTrack: {
    height: 4,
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
  },
  expiry: {
    fontSize: "0.72rem",
    fontWeight: 600,
    fontVariantNumeric: "tabular-nums",
  },
};
