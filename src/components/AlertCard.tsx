/**
 * AlertCard.tsx — SafeShift
 *
 * One active alert in the player's queue. Severity is communicated by
 * color + shape + animation — never color alone (see docs/game-design.md).
 *
 * Tapping the card selects it and opens the DecisionSheet.
 */

import type { ActiveAlert } from "../game/alertEngine";
import { ALERT_TYPE_TO_ZONE, ZONES } from "../game/storeGraph";

const SEVERITY_COLOR = {
  critical: "#C85250",
  medium:   "#E8A838",
  low:      "#6BA3BE",
} as const;

// Shape icons so severity is readable without color
const SEVERITY_SHAPE = {
  critical: "▲",
  medium:   "◆",
  low:      "●",
} as const;

interface Props {
  alert: ActiveAlert;
  elapsed: number;
  onSelect: (alertId: string) => void;
}

export default function AlertCard({ alert, elapsed, onSelect }: Props) {
  const { definition, consequence_at_ms, acknowledged, status } = alert;
  const { severity, title, description, time_visible_to_player, alert_type } = definition;

  const zoneId    = ALERT_TYPE_TO_ZONE[alert_type];
  const zoneLabel = ZONES.find((z) => z.id === zoneId)?.label ?? zoneId;

  const isWorking = status === "in_progress";

  const color = SEVERITY_COLOR[severity];
  const shape = SEVERITY_SHAPE[severity];

  // Work progress (0–1) while executing the chosen action
  const workFraction = isWorking && alert.work_required_ms && alert.work_started_at_ms !== undefined
    ? Math.min(1, (elapsed - alert.work_started_at_ms) / alert.work_required_ms)
    : 0;

  // Countdown to consequence — only shown while waiting for player decision
  const remainingMs = Math.max(0, consequence_at_ms - elapsed);
  const remainingMin = Math.floor(remainingMs / 60000);
  const remainingSec = Math.floor((remainingMs % 60000) / 1000);
  const countdownStr = `${remainingMin}:${String(remainingSec).padStart(2, "0")}`;

  const isUrgent = severity === "critical" && remainingMs < 60000 && !isWorking;

  return (
    <button
      style={{
        ...s.card,
        borderLeftColor: isWorking ? "#4ade80" : color,
        opacity: 1,
        cursor: isWorking ? "default" : "pointer",
      }}
      className={!isWorking && severity === "critical" ? "alert-critical" : undefined}
      onClick={() => !isWorking && onSelect(definition.alert_id)}
      aria-label={
        isWorking
          ? `${title} — resolving`
          : `${severity} alert: ${title}. Tap to respond.`
      }
    >
      {/* Severity badge */}
      <div style={{ ...s.badge, backgroundColor: (isWorking ? "#4ade80" : color) + "22", color: isWorking ? "#4ade80" : color }}>
        <span style={s.badgeShape} aria-hidden>{isWorking ? "⟳" : shape}</span>
        <span style={s.badgeLabel}>{isWorking ? "RESOLVING" : severity.toUpperCase()}</span>
      </div>

      {/* Content */}
      <div style={s.content}>
        <p style={s.title}>{title}</p>

        {isWorking ? (
          // Work progress bar
          <div style={s.progressTrack}>
            <div
              style={{
                ...s.progressFill,
                width: `${workFraction * 100}%`,
              }}
            />
          </div>
        ) : (
          <p style={s.description}>{description}</p>
        )}

        <div style={s.footer}>
          <span style={s.alertType}>{alert_type}</span>
          {!isWorking && (
            <span style={s.zonePip}>📍 {zoneLabel}</span>
          )}

          {isWorking && (
            <span style={{ ...s.countdown, color: "#4ade80" }}>
              {alert.pending_option?.label ?? "Working…"}
            </span>
          )}

          {!isWorking && time_visible_to_player && (
            <span style={{ ...s.countdown, color: isUrgent ? "#C85250" : "#888" }}>
              {remainingMs === 0 ? "Consequence imminent" : `${countdownStr} left`}
            </span>
          )}

          {!isWorking && !acknowledged && (
            <span style={s.tapHint}>Tap to respond →</span>
          )}
        </div>
      </div>
    </button>
  );
}

const s: Record<string, React.CSSProperties> = {
  card: {
    display: "flex",
    flexDirection: "column",
    gap: "0.5rem",
    backgroundColor: "#1f2937",
    border: "none",
    borderLeft: "4px solid transparent",
    borderRadius: 10,
    padding: "0.85rem 1rem",
    cursor: "pointer",
    textAlign: "left",
    color: "#e8e8e8",
    width: "100%",
  },
  badge: {
    display: "inline-flex",
    alignItems: "center",
    gap: "0.3rem",
    padding: "2px 8px",
    borderRadius: 99,
    width: "fit-content",
  },
  badgeShape: {
    fontSize: "0.65rem",
  },
  badgeLabel: {
    fontSize: "0.65rem",
    fontWeight: 700,
    letterSpacing: "0.06em",
  },
  content: {
    display: "flex",
    flexDirection: "column",
    gap: "0.25rem",
  },
  title: {
    margin: 0,
    fontSize: "0.95rem",
    fontWeight: 700,
  },
  description: {
    margin: 0,
    fontSize: "0.82rem",
    color: "#aaa",
    lineHeight: 1.4,
    display: "-webkit-box",
    WebkitLineClamp: 2,
    WebkitBoxOrient: "vertical",
    overflow: "hidden",
  } as React.CSSProperties,
  footer: {
    display: "flex",
    alignItems: "center",
    gap: "0.75rem",
    flexWrap: "wrap",
    marginTop: "0.15rem",
  },
  alertType: {
    fontSize: "0.7rem",
    color: "#555",
    textTransform: "capitalize",
  },
  countdown: {
    fontSize: "0.75rem",
    fontWeight: 600,
    fontVariantNumeric: "tabular-nums",
  },
  tapHint: {
    fontSize: "0.7rem",
    color: "#6BA3BE",
    marginLeft: "auto",
  },
  zonePip: {
    fontSize: "0.68rem",
    color: "#555",
  },
  progressTrack: {
    height: 6,
    backgroundColor: "#111827",
    borderRadius: 99,
    overflow: "hidden",
    marginTop: "0.15rem",
  },
  progressFill: {
    height: "100%",
    backgroundColor: "#4ade80",
    borderRadius: 99,
    transition: "width 0.5s linear",
  },
};
