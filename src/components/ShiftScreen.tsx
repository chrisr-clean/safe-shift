/**
 * ShiftScreen.tsx — SafeShift
 *
 * The core gameplay screen. 15 minutes, time-gated — not completion-gated.
 * An unresolved alert is a choice. The queue never fully clears. That's the point.
 *
 * Layout (mobile-first):
 *   [Header: persona + countdown timer]
 *   [Game world: top-down grocery store zones with alert indicators]
 *   [Alert stack: scrollable card list]
 *   [Decision sheet: bottom sheet modal on card tap]
 *
 * See docs/game-design.md for design rationale.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import type { Persona } from "./PersonaSelect";
import type { ShiftSettings } from "./ShiftConfig";
import {
  AlertEngine,
  type ActiveAlert,
  type AlertDefinition,
  type AlertEngineState,
} from "../game/alertEngine";
import { ShiftTimer, formatShiftTime } from "../game/shiftTimer";
import AlertCard from "./AlertCard";
import DecisionSheet from "./DecisionSheet";
import alertsRaw from "../../data/alerts-grocery.json";

const ALERT_DEFINITIONS = (
  alertsRaw as { _meta: unknown; alerts: AlertDefinition[] }
).alerts;

// Maps alert types to grocery store zones for the game world display
const ALERT_TYPE_TO_ZONE: Record<string, string> = {
  temperature:    "walkin",
  contamination:  "deli",
  receiving:      "dock",
  documentation:  "office",
  personnel:      "floor",
};

interface Props {
  persona: Persona;
  config: ShiftSettings;
  onShiftEnd: (state: AlertEngineState) => void;
}

type ShiftPhase = "running" | "paused" | "ended";

export default function ShiftScreen({ persona, config, onShiftEnd }: Props) {
  const [elapsed, setElapsed] = useState(0);
  const [activeAlerts, setActiveAlerts] = useState<ActiveAlert[]>([]);
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);
  const [phase, setPhase] = useState<ShiftPhase>("running");

  const engineRef = useRef<AlertEngine | null>(null);
  const timerRef  = useRef<ShiftTimer  | null>(null);

  // Keep onShiftEnd stable across renders without adding it to the effect dep array
  const onShiftEndRef = useRef(onShiftEnd);
  useEffect(() => { onShiftEndRef.current = onShiftEnd; }, [onShiftEnd]);

  useEffect(() => {
    const engine = new AlertEngine(ALERT_DEFINITIONS, persona.id, "grocery_store");
    const timer  = new ShiftTimer(Date.now().toString(), config.durationMs);

    engineRef.current = engine;
    timerRef.current  = timer;

    engine.scheduleShift(config.durationMs, config.maxAlerts);

    const unsubTimer = timer.on((event) => {
      if (event.type === "tick") {
        engine.tick(event.elapsed_ms);
        setElapsed(event.elapsed_ms);
        setActiveAlerts([...engine.getActiveAlerts()]);
      }
      if (event.type === "shift_ended") {
        setPhase("ended");
        onShiftEndRef.current(engine.getState());
      }
    });

    timer.start();

    return () => {
      unsubTimer();
      if (timerRef.current?.isRunning()) {
        timerRef.current.pause();
      }
    };
  }, [persona.id, config.durationMs, config.maxAlerts]);

  const handleAlertSelect = useCallback((alertId: string) => {
    engineRef.current?.acknowledgeAlert(alertId);
    setSelectedAlertId(alertId);
  }, []);

  const handleDecision = useCallback((alertId: string, optionId: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.resolveAlert(alertId, optionId);
    setActiveAlerts([...engine.getActiveAlerts()]);
    setSelectedAlertId(null);
  }, []);

  function togglePause() {
    const timer = timerRef.current;
    if (!timer) return;
    if (phase === "running") {
      timer.pause();
      setPhase("paused");
    } else if (phase === "paused") {
      timer.resume();
      setPhase("running");
    }
  }

  const remaining = Math.max(0, config.durationMs - elapsed);
  const timerColor =
    remaining < 2 * 60 * 1000 ? "#C85250" :
    remaining < 5 * 60 * 1000 ? "#E8A838" :
    "#e8e8e8";

  const personaColor =
    { maya: "#6BA3BE", darnell: "#E8A838", carmen: "#C85250" }[persona.id] ?? "#fff";

  // Which zones have active alerts (for game world indicators)
  const alertZones = new Set(
    activeAlerts.map((a) => ALERT_TYPE_TO_ZONE[a.definition.alert_type])
  );
  const criticalZones = new Set(
    activeAlerts
      .filter((a) => a.definition.severity === "critical")
      .map((a) => ALERT_TYPE_TO_ZONE[a.definition.alert_type])
  );

  const selectedAlert = selectedAlertId
    ? (activeAlerts.find((a) => a.definition.alert_id === selectedAlertId) ??
       engineRef.current?.getAlertById(selectedAlertId))
    : null;

  return (
    <div style={s.screen}>
      {/* ── Header ── */}
      <header style={s.header}>
        <div style={s.personaInfo}>
          <span style={{ ...s.dot, backgroundColor: personaColor }} />
          <div>
            <span style={s.personaName}>{persona.name}</span>
            <span style={s.personaRole}>{persona.role}</span>
          </div>
        </div>

        <div style={s.timerArea}>
          <span style={{ ...s.timer, color: timerColor }}>
            {formatShiftTime(remaining)}
          </span>
          <button
            style={s.pauseBtn}
            onClick={togglePause}
            aria-label={phase === "paused" ? "Resume shift" : "Pause shift"}
          >
            {phase === "paused" ? "▶" : "⏸"}
          </button>
        </div>
      </header>

      {/* ── Progress bar ── */}
      <div style={s.progressTrack}>
        <div
          style={{
            ...s.progressFill,
            width: `${(elapsed / config.durationMs) * 100}%`,
            backgroundColor: timerColor,
          }}
        />
      </div>

      {/* ── Game world ── */}
      <GameWorld alertZones={alertZones} criticalZones={criticalZones} />

      {/* ── Alert stack ── */}
      <div style={s.alertSection}>
        <div style={s.alertHeader}>
          <span style={s.alertLabel}>Active alerts</span>
          {activeAlerts.length > 0 && (
            <span style={s.alertCount}>{activeAlerts.length}</span>
          )}
        </div>

        {activeAlerts.length === 0 ? (
          <p style={s.noAlerts}>Queue clear — enjoy it while it lasts.</p>
        ) : (
          <div style={s.alertList}>
            {activeAlerts.map((alert) => (
              <AlertCard
                key={alert.definition.alert_id}
                alert={alert}
                elapsed={elapsed}
                onSelect={handleAlertSelect}
              />
            ))}
          </div>
        )}
      </div>

      {/* ── Pause overlay ── */}
      {phase === "paused" && (
        <div style={s.pauseOverlay}>
          <p style={s.pauseText}>Shift paused</p>
          <button style={s.resumeBtn} onClick={togglePause}>
            Resume shift
          </button>
        </div>
      )}

      {/* ── Decision sheet ── */}
      {selectedAlert && selectedAlertId && (
        <DecisionSheet
          alert={selectedAlert}
          onDecide={handleDecision}
          onClose={() => setSelectedAlertId(null)}
        />
      )}
    </div>
  );
}

// ─── Game World ───────────────────────────────────────────────────────────────
//
// Top-down grocery store zone map. No sprites yet — zones are labeled tiles.
// Alert indicators pulse on zones with active alerts.

const ZONES = [
  { id: "walkin",  label: "Walk-in Cooler",  emoji: "❄️",  col: 1, row: 1 },
  { id: "deli",    label: "Deli Counter",    emoji: "🔪",  col: 2, row: 1 },
  { id: "dock",    label: "Receiving Dock",  emoji: "📦",  col: 1, row: 2 },
  { id: "floor",   label: "Sales Floor",     emoji: "🛒",  col: 2, row: 2 },
] as const;

function GameWorld({
  alertZones,
  criticalZones,
}: {
  alertZones: Set<string>;
  criticalZones: Set<string>;
}) {
  return (
    <div style={gw.world}>
      <div style={gw.grid}>
        {ZONES.map((zone) => {
          const hasAlert   = alertZones.has(zone.id);
          const isCritical = criticalZones.has(zone.id);
          const indicatorColor = isCritical ? "#C85250" : "#E8A838";

          return (
            <div
              key={zone.id}
              style={{
                ...gw.zone,
                gridColumn: zone.col,
                gridRow: zone.row,
                borderColor: hasAlert ? indicatorColor : "#1f2937",
              }}
            >
              <span style={gw.zoneEmoji} aria-hidden>{zone.emoji}</span>
              <span style={gw.zoneLabel}>{zone.label}</span>

              {/* Alert indicator dot */}
              {hasAlert && (
                <div style={gw.indicatorWrap} aria-hidden>
                  <div
                    style={{ ...gw.indicatorDot, backgroundColor: indicatorColor }}
                    className="zone-ping"
                  />
                  <div style={{ ...gw.indicatorDot, backgroundColor: indicatorColor, position: "absolute" }} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s: Record<string, React.CSSProperties> = {
  screen: {
    minHeight: "100vh",
    backgroundColor: "#111827",
    color: "#e8e8e8",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    display: "flex",
    flexDirection: "column",
    maxWidth: 480,
    margin: "0 auto",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "0.75rem 1rem 0.5rem",
  },
  personaInfo: {
    display: "flex",
    alignItems: "center",
    gap: "0.6rem",
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: "50%",
    flexShrink: 0,
  },
  personaName: {
    display: "block",
    fontWeight: 700,
    fontSize: "0.95rem",
  },
  personaRole: {
    display: "block",
    fontSize: "0.72rem",
    color: "#888",
  },
  timerArea: {
    display: "flex",
    alignItems: "center",
    gap: "0.6rem",
  },
  timer: {
    fontSize: "1.6rem",
    fontWeight: 700,
    fontVariantNumeric: "tabular-nums",
    letterSpacing: "-0.02em",
  },
  pauseBtn: {
    background: "none",
    border: "none",
    color: "#666",
    fontSize: "1rem",
    cursor: "pointer",
    padding: "0.25rem",
  },
  progressTrack: {
    height: 3,
    backgroundColor: "#1f2937",
    margin: "0 1rem",
    borderRadius: 99,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 99,
    transition: "width 0.5s linear, background-color 1s",
  },
  alertSection: {
    flex: 1,
    padding: "0 1rem 1.5rem",
    overflow: "auto",
  },
  alertHeader: {
    display: "flex",
    alignItems: "center",
    gap: "0.5rem",
    padding: "0.75rem 0 0.5rem",
  },
  alertLabel: {
    fontSize: "0.75rem",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.07em",
    color: "#888",
  },
  alertCount: {
    backgroundColor: "#C85250",
    color: "#fff",
    fontSize: "0.7rem",
    fontWeight: 700,
    borderRadius: 99,
    padding: "1px 7px",
  },
  alertList: {
    display: "flex",
    flexDirection: "column",
    gap: "0.6rem",
  },
  noAlerts: {
    color: "#555",
    fontSize: "0.85rem",
    fontStyle: "italic",
    margin: "0.5rem 0 0",
  },
  pauseOverlay: {
    position: "fixed",
    inset: 0,
    backgroundColor: "#111827ee",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "1rem",
    zIndex: 150,
  },
  pauseText: {
    fontSize: "1.4rem",
    fontWeight: 700,
    margin: 0,
    color: "#e8e8e8",
  },
  resumeBtn: {
    backgroundColor: "#6BA3BE",
    color: "#111827",
    border: "none",
    borderRadius: 10,
    padding: "0.85rem 2rem",
    fontSize: "1rem",
    fontWeight: 700,
    cursor: "pointer",
  },
};

const gw: Record<string, React.CSSProperties> = {
  world: {
    padding: "0.75rem 1rem 0.25rem",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "0.5rem",
  },
  zone: {
    backgroundColor: "#1f2937",
    borderRadius: 10,
    border: "2px solid transparent",
    padding: "0.6rem 0.75rem",
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "0.2rem",
    position: "relative",
    transition: "border-color 0.3s",
    minHeight: 64,
  },
  zoneEmoji: {
    fontSize: "1.1rem",
    lineHeight: 1,
  },
  zoneLabel: {
    fontSize: "0.7rem",
    color: "#aaa",
    lineHeight: 1.3,
  },
  indicatorWrap: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 10,
    height: 10,
  },
  indicatorDot: {
    width: 10,
    height: 10,
    borderRadius: "50%",
    position: "absolute",
    top: 0,
    left: 0,
  },
};
