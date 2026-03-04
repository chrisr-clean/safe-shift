/**
 * ShiftScreen.tsx — SafeShift
 *
 * The core gameplay screen. Time-gated — not completion-gated.
 * Safety alerts and operational job tasks compete for the same attention.
 *
 * Layout (mobile-first):
 *   [Header: persona + countdown timer + performance indicator]
 *   [Game world: top-down grocery store zones with alert indicators]
 *   [Queue: safety alerts (red/orange) and job tasks (green) interleaved]
 *   [Decision sheet or Task sheet: bottom sheet on card tap]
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
import {
  TaskEngine,
  type ActiveTask,
  type TaskDefinition,
  performanceRating,
} from "../game/taskEngine";
import { ShiftTimer, formatShiftTime } from "../game/shiftTimer";
import AlertCard from "./AlertCard";
import DecisionSheet from "./DecisionSheet";
import TaskCard from "./TaskCard";
import TaskSheet from "./TaskSheet";
import alertsRaw from "../../data/alerts-grocery.json";
import tasksRaw  from "../../data/tasks-grocery.json";

const ALERT_DEFINITIONS = (
  alertsRaw as { _meta: unknown; alerts: AlertDefinition[] }
).alerts;

const TASK_DEFINITIONS = (
  tasksRaw as { _meta: unknown; tasks: TaskDefinition[] }
).tasks;

// Maps alert types to grocery store zones for the game world display
const ALERT_TYPE_TO_ZONE: Record<string, string> = {
  temperature:   "walkin",
  contamination: "deli",
  receiving:     "dock",
  documentation: "office",
  personnel:     "floor",
};

interface Props {
  persona: Persona;
  config: ShiftSettings;
  onShiftEnd: (alertState: AlertEngineState, performanceScore: number) => void;
}

type ShiftPhase = "running" | "paused" | "ended";

export default function ShiftScreen({ persona, config, onShiftEnd }: Props) {
  const [elapsed, setElapsed]           = useState(0);
  const [activeAlerts, setActiveAlerts] = useState<ActiveAlert[]>([]);
  const [activeTasks, setActiveTasks]   = useState<ActiveTask[]>([]);
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId]   = useState<string | null>(null);
  const [perfScore, setPerfScore]       = useState(100);
  const [phase, setPhase]               = useState<ShiftPhase>("running");

  const alertEngineRef = useRef<AlertEngine | null>(null);
  const taskEngineRef  = useRef<TaskEngine  | null>(null);
  const timerRef       = useRef<ShiftTimer  | null>(null);

  const onShiftEndRef = useRef(onShiftEnd);
  useEffect(() => { onShiftEndRef.current = onShiftEnd; }, [onShiftEnd]);

  useEffect(() => {
    const alertEngine = new AlertEngine(ALERT_DEFINITIONS, persona.id, "grocery_store");
    const taskEngine  = new TaskEngine(TASK_DEFINITIONS, persona.id);
    const timer       = new ShiftTimer(Date.now().toString(), config.durationMs);

    alertEngineRef.current = alertEngine;
    taskEngineRef.current  = taskEngine;
    timerRef.current       = timer;

    alertEngine.scheduleShift(config.durationMs, config.maxAlerts);
    taskEngine.scheduleShift(config.durationMs, Math.ceil(config.maxAlerts * 0.6));

    const unsubTimer = timer.on((event) => {
      if (event.type === "tick") {
        alertEngine.tick(event.elapsed_ms);
        taskEngine.tick(event.elapsed_ms);
        setElapsed(event.elapsed_ms);
        setActiveAlerts([...alertEngine.getActiveAlerts()]);
        setActiveTasks([...taskEngine.getActiveTasks()]);
        setPerfScore(taskEngine.getPerformanceScore());
      }
      if (event.type === "shift_ended") {
        setPhase("ended");
        onShiftEndRef.current(alertEngine.getState(), taskEngine.getPerformanceScore());
      }
    });

    timer.start();

    return () => {
      unsubTimer();
      if (timerRef.current?.isRunning()) timerRef.current.pause();
    };
  }, [persona.id, config.durationMs, config.maxAlerts]);

  // ── Alert handlers ──────────────────────────────────────────────────────────

  const handleAlertSelect = useCallback((alertId: string) => {
    alertEngineRef.current?.acknowledgeAlert(alertId);
    setSelectedAlertId(alertId);
    setSelectedTaskId(null);
  }, []);

  const handleDecision = useCallback((alertId: string, optionId: string) => {
    const engine = alertEngineRef.current;
    if (!engine) return;
    engine.resolveAlert(alertId, optionId);
    setActiveAlerts([...engine.getActiveAlerts()]);
    setSelectedAlertId(null);
  }, []);

  // ── Task handlers ───────────────────────────────────────────────────────────

  const handleTaskSelect = useCallback((taskId: string) => {
    setSelectedTaskId(taskId);
    setSelectedAlertId(null);
  }, []);

  const handleTaskStart = useCallback((taskId: string) => {
    const engine = taskEngineRef.current;
    if (!engine) return;
    engine.startWork(taskId, timerRef.current ? timerRef.current.getElapsed() : 0);
    setActiveTasks([...engine.getActiveTasks()]);
    setPerfScore(engine.getPerformanceScore());
  }, []);

  const handleTaskInterrupt = useCallback((taskId: string) => {
    const engine = taskEngineRef.current;
    if (!engine) return;
    engine.interruptWork(taskId, timerRef.current ? timerRef.current.getElapsed() : 0);
    setActiveTasks([...engine.getActiveTasks()]);
  }, []);

  // ── Pause ───────────────────────────────────────────────────────────────────

  function togglePause() {
    const timer = timerRef.current;
    if (!timer) return;
    if (phase === "running") { timer.pause(); setPhase("paused"); }
    else if (phase === "paused") { timer.resume(); setPhase("running"); }
  }

  // ── Derived display values ──────────────────────────────────────────────────

  const remaining = Math.max(0, config.durationMs - elapsed);
  const timerColor =
    remaining < 2 * 60 * 1000 ? "#C85250" :
    remaining < 5 * 60 * 1000 ? "#E8A838" :
    "#e8e8e8";

  const personaColor =
    { maya: "#6BA3BE", darnell: "#E8A838", carmen: "#C85250" }[persona.id] ?? "#fff";

  const alertZones = new Set(activeAlerts.map((a) => ALERT_TYPE_TO_ZONE[a.definition.alert_type]));
  const criticalZones = new Set(
    activeAlerts.filter((a) => a.definition.severity === "critical")
      .map((a) => ALERT_TYPE_TO_ZONE[a.definition.alert_type])
  );

  const selectedAlert = selectedAlertId
    ? (activeAlerts.find((a) => a.definition.alert_id === selectedAlertId) ??
       alertEngineRef.current?.getAlertById(selectedAlertId))
    : null;

  const selectedTask = selectedTaskId
    ? taskEngineRef.current?.getTaskById(selectedTaskId)
    : null;

  const perf = performanceRating(perfScore);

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

        <div style={s.rightHeader}>
          <span style={{ ...s.perfLabel, color: perf.color }}>{perf.label}</span>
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

      {/* ── Unified queue: alerts + tasks ── */}
      <div style={s.queueSection}>

        {/* Safety alerts */}
        {activeAlerts.length > 0 && (
          <>
            <div style={s.sectionHeader}>
              <span style={s.sectionLabel}>Safety alerts</span>
              <span style={s.alertCount}>{activeAlerts.length}</span>
            </div>
            <div style={s.cardList}>
              {activeAlerts.map((alert) => (
                <AlertCard
                  key={alert.definition.alert_id}
                  alert={alert}
                  elapsed={elapsed}
                  onSelect={handleAlertSelect}
                />
              ))}
            </div>
          </>
        )}

        {/* Job tasks */}
        {activeTasks.length > 0 && (
          <>
            <div style={{ ...s.sectionHeader, marginTop: activeAlerts.length > 0 ? "1rem" : 0 }}>
              <span style={{ ...s.sectionLabel, color: "#4ade80" }}>Job tasks</span>
              <span style={s.taskCount}>{activeTasks.length}</span>
            </div>
            <div style={s.cardList}>
              {activeTasks.map((task) => (
                <TaskCard
                  key={task.definition.task_id}
                  task={task}
                  elapsed={elapsed}
                  progressFraction={
                    taskEngineRef.current?.progressFraction(task, elapsed) ?? 0
                  }
                  onSelect={handleTaskSelect}
                />
              ))}
            </div>
          </>
        )}

        {activeAlerts.length === 0 && activeTasks.length === 0 && (
          <p style={s.queueClear}>Queue clear — enjoy it while it lasts.</p>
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

      {/* ── Decision sheet (safety alert) ── */}
      {selectedAlert && selectedAlertId && (
        <DecisionSheet
          alert={selectedAlert}
          onDecide={handleDecision}
          onClose={() => setSelectedAlertId(null)}
        />
      )}

      {/* ── Task sheet (job task) ── */}
      {selectedTask && selectedTaskId && (
        <TaskSheet
          task={selectedTask}
          elapsed={elapsed}
          progressFraction={
            taskEngineRef.current?.progressFraction(selectedTask, elapsed) ?? 0
          }
          onStart={handleTaskStart}
          onInterrupt={handleTaskInterrupt}
          onClose={() => setSelectedTaskId(null)}
        />
      )}
    </div>
  );
}

// ─── Game World ───────────────────────────────────────────────────────────────

const ZONES = [
  { id: "walkin", label: "Walk-in Cooler", emoji: "❄️", col: 1, row: 1 },
  { id: "deli",   label: "Deli Counter",   emoji: "🔪", col: 2, row: 1 },
  { id: "dock",   label: "Receiving Dock", emoji: "📦", col: 1, row: 2 },
  { id: "floor",  label: "Sales Floor",    emoji: "🛒", col: 2, row: 2 },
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
          const color = isCritical ? "#C85250" : "#E8A838";

          return (
            <div
              key={zone.id}
              style={{
                ...gw.zone,
                borderColor: hasAlert ? color : "#1f2937",
              }}
            >
              <span style={gw.zoneEmoji} aria-hidden>{zone.emoji}</span>
              <span style={gw.zoneLabel}>{zone.label}</span>
              {hasAlert && (
                <div style={gw.indicatorWrap} aria-hidden>
                  <div style={{ ...gw.dot, backgroundColor: color }} className="zone-ping" />
                  <div style={{ ...gw.dot, backgroundColor: color, position: "absolute" }} />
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
  rightHeader: {
    display: "flex",
    alignItems: "center",
    gap: "0.6rem",
  },
  perfLabel: {
    fontSize: "0.68rem",
    fontWeight: 600,
    letterSpacing: "0.04em",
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
  queueSection: {
    flex: 1,
    padding: "0.5rem 1rem 1.5rem",
    overflow: "auto",
  },
  sectionHeader: {
    display: "flex",
    alignItems: "center",
    gap: "0.5rem",
    padding: "0.5rem 0 0.4rem",
  },
  sectionLabel: {
    fontSize: "0.72rem",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.07em",
    color: "#888",
  },
  alertCount: {
    backgroundColor: "#C85250",
    color: "#fff",
    fontSize: "0.65rem",
    fontWeight: 700,
    borderRadius: 99,
    padding: "1px 6px",
  },
  taskCount: {
    backgroundColor: "#14532d",
    color: "#4ade80",
    fontSize: "0.65rem",
    fontWeight: 700,
    borderRadius: 99,
    padding: "1px 6px",
  },
  cardList: {
    display: "flex",
    flexDirection: "column",
    gap: "0.5rem",
  },
  queueClear: {
    color: "#555",
    fontSize: "0.85rem",
    fontStyle: "italic",
    margin: "0.75rem 0 0",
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
  dot: {
    width: 10,
    height: 10,
    borderRadius: "50%",
    position: "absolute",
    top: 0,
    left: 0,
  },
};
