/**
 * AlertCard.tsx — SafeShift
 *
 * One active alert in the player's queue. Severity is communicated by
 * color + shape + animation — never color alone (see docs/game-design.md).
 *
 * Structural colors (card surface, text) use CSS variables so they respond
 * to the theme toggle. Severity accent colors use the Cleansheet semantic
 * color system — same accent hues in both modes, adjusted lightness.
 */

import type { ActiveAlert } from "../game/alertEngine";
import { ALERT_TYPE_TO_ZONE, ZONES } from "../game/storeGraph";
import { useTheme } from "../hooks/useTheme";
import {
  getSeverityScale,
  TASK_SCALE,
  toHsl,
  toHslAlpha,
  type ColorMode,
} from "../lib/colors";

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
  const { isDark } = useTheme();
  const mode: ColorMode = isDark ? "dark" : "light";

  const { definition, consequence_at_ms, acknowledged, status } = alert;
  const { severity, title, description, time_visible_to_player, alert_type } = definition;

  const zoneId    = ALERT_TYPE_TO_ZONE[alert_type];
  const zoneLabel = ZONES.find((z) => z.id === zoneId)?.label ?? zoneId;

  const isWorking = status === "in_progress";
  const shape     = SEVERITY_SHAPE[severity];

  const accentScale = isWorking
    ? TASK_SCALE[mode]
    : getSeverityScale(severity, mode);

  const accentColor      = toHsl(accentScale.accent);
  const accentBg         = toHslAlpha(accentScale.accent, 0.13);

  // Work progress (0–1) while executing the chosen action
  const workFraction = isWorking && alert.work_required_ms && alert.work_started_at_ms !== undefined
    ? Math.min(1, (elapsed - alert.work_started_at_ms) / alert.work_required_ms)
    : 0;

  // Countdown to consequence — only shown while awaiting player decision
  const remainingMs  = Math.max(0, consequence_at_ms - elapsed);
  const remainingMin = Math.floor(remainingMs / 60000);
  const remainingSec = Math.floor((remainingMs % 60000) / 1000);
  const countdownStr = `${remainingMin}:${String(remainingSec).padStart(2, "0")}`;

  const isUrgent = severity === "critical" && remainingMs < 60000 && !isWorking;
  const urgentAccent = toHsl(getSeverityScale("critical", mode).accent);

  return (
    <button
      style={{
        ...s.card,
        backgroundColor: "hsl(var(--card))",
        color:           "hsl(var(--foreground))",
        borderLeftColor: accentColor,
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
      <div style={{ ...s.badge, backgroundColor: accentBg, color: accentColor }}>
        <span style={s.badgeShape} aria-hidden>{isWorking ? "⟳" : shape}</span>
        <span style={s.badgeLabel}>{isWorking ? "RESOLVING" : severity.toUpperCase()}</span>
      </div>

      {/* Content */}
      <div style={s.content}>
        <p style={s.title}>{title}</p>

        {isWorking ? (
          // Work progress bar
          <div style={{ ...s.progressTrack, backgroundColor: "hsl(var(--background))" }}>
            <div style={{ ...s.progressFill, width: `${workFraction * 100}%`, backgroundColor: accentColor }} />
          </div>
        ) : (
          <p style={{ ...s.description, color: "hsl(var(--muted-foreground))" }}>{description}</p>
        )}

        <div style={s.footer}>
          <span style={{ ...s.alertType, color: "hsl(var(--muted-foreground))" }}>
            {alert_type}
          </span>
          {!isWorking && (
            <span style={{ ...s.zonePip, color: "hsl(var(--muted-foreground))" }}>
              📍 {zoneLabel}
            </span>
          )}

          {isWorking && (
            <span style={{ ...s.countdown, color: accentColor }}>
              {alert.pending_option?.label ?? "Working…"}
            </span>
          )}

          {!isWorking && time_visible_to_player && (
            <span style={{ ...s.countdown, color: isUrgent ? urgentAccent : "hsl(var(--muted-foreground))" }}>
              {remainingMs === 0 ? "Consequence imminent" : `${countdownStr} left`}
            </span>
          )}

          {!isWorking && !acknowledged && (
            <span style={{ ...s.tapHint, color: toHsl(getSeverityScale("low", mode).accent) }}>
              Tap to respond →
            </span>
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
    border: "none",
    borderLeft: "4px solid transparent",
    borderRadius: 10,
    padding: "0.85rem 1rem",
    cursor: "pointer",
    textAlign: "left",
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
    textTransform: "capitalize",
  },
  countdown: {
    fontSize: "0.75rem",
    fontWeight: 600,
    fontVariantNumeric: "tabular-nums",
  },
  tapHint: {
    fontSize: "0.7rem",
    marginLeft: "auto",
  },
  zonePip: {
    fontSize: "0.68rem",
  },
  progressTrack: {
    height: 6,
    borderRadius: 99,
    overflow: "hidden",
    marginTop: "0.15rem",
  },
  progressFill: {
    height: "100%",
    borderRadius: 99,
    transition: "width 0.5s linear",
  },
};
