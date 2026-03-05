/**
 * StoreMap.tsx — SafeShift
 *
 * Top-down grocery store map. Zones are absolute-positioned divs.
 * The avatar animates between zones using CSS transitions driven by
 * zone anchor percentages.
 *
 * Tap a zone to navigate there. Alert/task badges show what needs
 * attention in each zone. The player must be in the correct zone
 * to interact with an alert or start a task.
 *
 * Zone colors use the Cleansheet semantic color system (src/lib/colors.ts).
 * Each zone retains its identity (cold=blue, warm=amber, produce=green)
 * in both dark and light mode via makeScale()'s lightness-inversion formula.
 */

import { ZONES, ALERT_TYPE_TO_ZONE } from "../game/storeGraph";
import type { ActiveAlert } from "../game/alertEngine";
import type { ActiveTask } from "../game/taskEngine";
import { useTheme } from "../hooks/useTheme";
import {
  getZoneScale,
  getSeverityScale,
  TASK_SCALE,
  toHsl,
  toHslAlpha,
  type ColorMode,
} from "../lib/colors";

export interface TravelState {
  from: string;
  to: string;
  path: string[];      // full route (may pass through intermediate zones)
  startedAt: number;   // shift elapsed ms when travel began
  durationMs: number;  // total travel time in ms
}

interface Props {
  playerZone: string;
  travelState: TravelState | null;
  activeAlerts: ActiveAlert[];
  activeTasks: ActiveTask[];
  onZoneTap: (zoneId: string) => void;
  personaColor: string;
  personaInitial: string;
  height?: number | string;
}

export default function StoreMap({
  playerZone,
  travelState,
  activeAlerts,
  activeTasks,
  onZoneTap,
  personaColor,
  personaInitial,
  height,
}: Props) {
  const { isDark } = useTheme();
  const mode: ColorMode = isDark ? "dark" : "light";

  // Count alerts and tasks per zone
  const alertsByZone: Record<string, number> = {};
  const criticalByZone: Record<string, boolean> = {};
  for (const alert of activeAlerts) {
    const zone = ALERT_TYPE_TO_ZONE[alert.definition.alert_type];
    if (zone) {
      alertsByZone[zone] = (alertsByZone[zone] ?? 0) + 1;
      if (alert.definition.severity === "critical") criticalByZone[zone] = true;
    }
  }

  const tasksByZone: Record<string, number> = {};
  for (const task of activeTasks) {
    const zone = (task.definition as { zone_id?: string }).zone_id;
    if (zone) tasksByZone[zone] = (tasksByZone[zone] ?? 0) + 1;
  }

  // Avatar anchor: animate toward destination when traveling
  const avatarZoneId = travelState ? travelState.to : playerZone;
  const avatarZone = ZONES.find((z) => z.id === avatarZoneId);
  const avatarLeft = avatarZone?.anchor.x ?? 50;
  const avatarTop  = avatarZone?.anchor.y ?? 50;

  const taskScale    = TASK_SCALE[mode];

  return (
    <div style={{ ...s.container, height: height ?? 220 }}>
      {/* Zone tiles */}
      {ZONES.map((zone) => {
        const alertCount   = alertsByZone[zone.id] ?? 0;
        const taskCount    = tasksByZone[zone.id]  ?? 0;
        const isCritical   = criticalByZone[zone.id] ?? false;
        const isPlayerHere = !travelState && playerZone === zone.id;

        const zoneScale   = getZoneScale(zone.id, mode);
        const alertSeverity = isCritical ? "critical" : "medium";
        const alertAccent   = getSeverityScale(alertSeverity, mode).accent;

        return (
          <div
            key={zone.id}
            style={{
              ...s.zone,
              left:            `${zone.layout.x}%`,
              top:             `${zone.layout.y}%`,
              width:           `${zone.layout.w}%`,
              height:          `${zone.layout.h}%`,
              backgroundColor: toHsl(zoneScale.bg),
              borderColor:     isPlayerHere ? personaColor : toHsl(zoneScale.border),
            }}
            onClick={() => onZoneTap(zone.id)}
            role="button"
            aria-label={`Go to ${zone.label}`}
          >
            <span style={s.zoneEmoji} aria-hidden>{zone.emoji}</span>
            <span
              style={{
                ...s.zoneLabel,
                color: "hsl(var(--muted-foreground))",
              }}
            >
              {zone.label}
            </span>

            {/* Alert badge */}
            {alertCount > 0 && (
              <div
                style={{
                  ...s.alertBadge,
                  backgroundColor: toHsl(alertAccent),
                }}
                className={isCritical ? "zone-ping" : undefined}
                aria-hidden
              >
                {alertCount}
              </div>
            )}

            {/* Task badge */}
            {taskCount > 0 && (
              <div
                style={{
                  ...s.taskBadge,
                  backgroundColor: toHslAlpha(taskScale.accent, 0.2),
                  color:           toHsl(taskScale.accent),
                }}
                aria-hidden
              >
                {taskCount}
              </div>
            )}
          </div>
        );
      })}

      {/* Avatar */}
      <div
        style={{
          ...s.avatar,
          left:            `${avatarLeft}%`,
          top:             `${avatarTop}%`,
          backgroundColor: personaColor,
          border:          `2px solid hsl(var(--background))`,
          transition: travelState
            ? `left ${travelState.durationMs}ms linear, top ${travelState.durationMs}ms linear`
            : "none",
        }}
        aria-hidden
      >
        <span style={s.avatarInitial}>{personaInitial}</span>
      </div>

      {/* Traveling indicator */}
      {travelState && (
        <div
          style={{
            ...s.travelLabel,
            color: "hsl(var(--muted-foreground))",
          }}
          aria-live="polite"
        >
          Traveling…
        </div>
      )}
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  container: {
    position: "relative",
    width: "100%",
    userSelect: "none",
  },
  zone: {
    position: "absolute",
    display: "flex",
    flexDirection: "column",
    justifyContent: "flex-end",
    padding: "0.35rem 0.5rem",
    border: "2px solid transparent",
    borderRadius: 6,
    cursor: "pointer",
    transition: "border-color 0.2s, background-color 0.3s",
    boxSizing: "border-box",
    overflow: "hidden",
  },
  zoneEmoji: {
    fontSize: "1.3rem",
    lineHeight: 1,
    marginBottom: "0.1rem",
  },
  zoneLabel: {
    fontSize: "0.62rem",
    lineHeight: 1.2,
    fontWeight: 500,
  },
  alertBadge: {
    position: "absolute",
    top: 5,
    right: 5,
    minWidth: 18,
    height: 18,
    borderRadius: 99,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "0.65rem",
    fontWeight: 700,
    color: "#fff",
    padding: "0 4px",
  },
  taskBadge: {
    position: "absolute",
    top: 26,
    right: 5,
    minWidth: 18,
    height: 18,
    borderRadius: 99,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "0.65rem",
    fontWeight: 700,
    padding: "0 4px",
  },
  avatar: {
    position: "absolute",
    width: 28,
    height: 28,
    borderRadius: "50%",
    transform: "translate(-50%, -50%)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
    boxShadow: "0 1px 4px rgba(0,0,0,0.6)",
  },
  avatarInitial: {
    fontSize: "0.8rem",
    fontWeight: 700,
    color: "#fff",
    lineHeight: 1,
  },
  travelLabel: {
    position: "absolute",
    bottom: 4,
    right: 6,
    fontSize: "0.65rem",
    fontStyle: "italic",
    pointerEvents: "none",
  },
};
