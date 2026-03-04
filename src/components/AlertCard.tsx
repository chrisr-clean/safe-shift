/**
 * AlertCard.tsx — SafeShift
 *
 * One active alert in the player's queue. Severity is communicated by
 * color + shape + animation — never color alone (see docs/game-design.md).
 *
 * Tapping the card selects it and opens the DecisionSheet.
 */

import type { ActiveAlert } from "../game/alertEngine";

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
  const { definition, consequence_at_ms, acknowledged } = alert;
  const { severity, title, description, time_visible_to_player, alert_type } = definition;

  const color = SEVERITY_COLOR[severity];
  const shape = SEVERITY_SHAPE[severity];

  // Countdown to consequence — only shown if definition says so
  const remainingMs = Math.max(0, consequence_at_ms - elapsed);
  const remainingMin = Math.floor(remainingMs / 60000);
  const remainingSec = Math.floor((remainingMs % 60000) / 1000);
  const countdownStr = `${remainingMin}:${String(remainingSec).padStart(2, "0")}`;

  const isUrgent = severity === "critical" && remainingMs < 60000;

  return (
    <button
      style={{
        ...s.card,
        borderLeftColor: color,
        opacity: 1,
      }}
      className={severity === "critical" ? "alert-critical" : undefined}
      onClick={() => onSelect(definition.alert_id)}
      aria-label={`${severity} alert: ${title}. Tap to respond.`}
    >
      {/* Severity badge */}
      <div style={{ ...s.badge, backgroundColor: color + "22", color }}>
        <span style={s.badgeShape} aria-hidden>{shape}</span>
        <span style={s.badgeLabel}>{severity.toUpperCase()}</span>
      </div>

      {/* Content */}
      <div style={s.content}>
        <p style={s.title}>{title}</p>
        <p style={s.description}>{description}</p>

        <div style={s.footer}>
          <span style={s.alertType}>{alert_type}</span>

          {time_visible_to_player && (
            <span style={{ ...s.countdown, color: isUrgent ? "#C85250" : "#888" }}>
              {remainingMs === 0 ? "Consequence imminent" : `${countdownStr} left`}
            </span>
          )}

          {!acknowledged && (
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
};
