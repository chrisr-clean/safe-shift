/**
 * ShiftScreen.tsx — SafeShift
 *
 * The core gameplay screen. Time-gated — not completion-gated.
 * Safety alerts and operational job tasks compete for the same attention.
 *
 * Layout (mobile-first):
 *   [Header: persona + countdown timer + performance indicator]
 *   [StoreMap: top-down grocery store with avatar + alert/task badges]
 *   [Queue: safety alerts (red/orange) and job tasks (green) interleaved]
 *   [Decision sheet or Task sheet: bottom sheet on card tap]
 *
 * Movement: the player's avatar must physically travel to a zone before
 * they can respond to alerts or start tasks there. Travel takes real shift
 * time. Tapping an alert or task while in the wrong zone queues travel
 * and auto-opens on arrival.
 *
 * See docs/game-design.md for design rationale.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { useTheme } from "../hooks/useTheme";
import { haptics } from "../lib/haptics";
import type { Persona } from "./PersonaSelect";
import type { ShiftSettings } from "./ShiftConfig";
import { useOrientation } from "../hooks/useOrientation";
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
import StoreMap from "./StoreMap";
import type { TravelState } from "./StoreMap";
import { ALERT_TYPE_TO_ZONE, findPath, getTravelMs } from "../game/storeGraph";
import alertsRaw from "../../data/alerts-grocery.json";
import tasksRaw  from "../../data/tasks-grocery.json";

const ALERT_DEFINITIONS = (
  alertsRaw as { _meta: unknown; alerts: AlertDefinition[] }
).alerts;

const TASK_DEFINITIONS = (
  tasksRaw as { _meta: unknown; tasks: TaskDefinition[] }
).tasks;

interface Props {
  persona: Persona;
  config: ShiftSettings;
  onShiftEnd: (alertState: AlertEngineState, performanceScore: number) => void;
}

type ShiftPhase = "running" | "paused" | "ended";

type PendingAction = { type: "alert" | "task"; id: string };

export default function ShiftScreen({ persona, config, onShiftEnd }: Props) {
  const { isLandscape } = useOrientation();
  const { isDark, toggle: toggleTheme } = useTheme();
  const [elapsed, setElapsed]           = useState(0);
  const [activeAlerts, setActiveAlerts] = useState<ActiveAlert[]>([]);
  const [activeTasks, setActiveTasks]   = useState<ActiveTask[]>([]);
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId]   = useState<string | null>(null);
  const [perfScore, setPerfScore]       = useState(100);
  const [phase, setPhase]               = useState<ShiftPhase>("running");

  // Movement state
  const [playerZone, setPlayerZone]     = useState<string>("floor");
  const [travelState, setTravelState]   = useState<TravelState | null>(null);
  const playerZoneRef  = useRef("floor");
  const travelStateRef = useRef<TravelState | null>(null);
  const pendingActionRef = useRef<PendingAction | null>(null);

  const alertEngineRef = useRef<AlertEngine | null>(null);
  const taskEngineRef  = useRef<TaskEngine  | null>(null);
  const timerRef       = useRef<ShiftTimer  | null>(null);
  const readingPausedRef = useRef(false);

  const onShiftEndRef = useRef(onShiftEnd);
  useEffect(() => { onShiftEndRef.current = onShiftEnd; }, [onShiftEnd]);

  const movementSpeed = persona.mechanical_modifiers?.movement_speed ?? 1.0;
  const npcSuccessRate = persona.mechanical_modifiers?.npc_success_rate ?? 0.65;

  // ── Engine setup ─────────────────────────────────────────────────────────────

  useEffect(() => {
    const alertEngine = new AlertEngine(ALERT_DEFINITIONS, persona.id, "grocery_store", persona.mechanical_modifiers);
    const taskEngine  = new TaskEngine(TASK_DEFINITIONS, persona.id);
    const timer       = new ShiftTimer(Date.now().toString(), config.durationMs);

    alertEngineRef.current = alertEngine;
    taskEngineRef.current  = taskEngine;
    timerRef.current       = timer;

    const { taskWindows } = alertEngine.scheduleShift(config.durationMs, config.maxAlerts);
    taskEngine.scheduleShift(config.durationMs, Math.ceil(config.maxAlerts * 0.6), taskWindows);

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
        alertEngine.finalizeShift();
        onShiftEndRef.current(alertEngine.getState(), taskEngine.getPerformanceScore());
      }
    });

    const unsubAlerts = alertEngine.on((event) => {
      if (event.type === "alert_activated") {
        const alert = alertEngine.getAlertById(event.alert_id);
        if (alert?.definition.severity === "critical") haptics.alertCritical();
        else haptics.alertNew();
      }
      if (event.type === "alert_resolved")        haptics.taskDone();
      if (event.type === "alert_delegation_failed") haptics.delegateFail();
      if (event.type === "cascade_spawned")       haptics.alertCritical();
    });

    const unsubTasks = taskEngine.on((event) => {
      if (event.type === "task_activated")         haptics.taskNew();
      if (event.type === "task_completed")         haptics.taskDone();
      if (event.type === "task_delegation_failed") haptics.delegateFail();
    });

    timer.start();

    return () => {
      unsubTimer();
      unsubAlerts();
      unsubTasks();
      if (timerRef.current?.isRunning()) timerRef.current.pause();
    };
  }, [persona.id, config.durationMs, config.maxAlerts]);

  // ── Travel completion ─────────────────────────────────────────────────────────
  // Checked on every elapsed tick so arrival is detected promptly.

  useEffect(() => {
    const ts = travelState;
    if (!ts) return;
    if (elapsed < ts.startedAt + ts.durationMs) return;

    // Arrived
    playerZoneRef.current = ts.to;
    setPlayerZone(ts.to);
    travelStateRef.current = null;
    setTravelState(null);
    haptics.arrive();

    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    if (action) executePendingAction(action);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed, travelState]);

  // ── Movement helpers ──────────────────────────────────────────────────────────

  function executePendingAction(action: PendingAction) {
    if (action.type === "alert") {
      const alert = alertEngineRef.current?.getAlertById(action.id);
      if (alert && alert.status === "active") {
        alertEngineRef.current?.acknowledgeAlert(action.id);
        setSelectedAlertId(action.id);
        setSelectedTaskId(null);
        if (timerRef.current?.isRunning()) {
          readingPausedRef.current = true;
          timerRef.current.pause();
        }
      }
    } else {
      setSelectedTaskId(action.id);
      setSelectedAlertId(null);
    }
  }

  function navigateTo(targetZone: string, pendingAction?: PendingAction) {
    if (playerZoneRef.current === targetZone) {
      if (pendingAction) executePendingAction(pendingAction);
      return;
    }
    const { path } = findPath(playerZoneRef.current, targetZone);
    const durationMs = getTravelMs(playerZoneRef.current, targetZone, movementSpeed);
    const ts: TravelState = {
      from: playerZoneRef.current,
      to: targetZone,
      path,
      startedAt: elapsed,
      durationMs,
    };
    travelStateRef.current = ts;
    setTravelState(ts);
    if (pendingAction) pendingActionRef.current = pendingAction;
  }

  // ── Alert handlers ──────────────────────────────────────────────────────────

  const handleAlertSelect = useCallback((alertId: string) => {
    const alert = alertEngineRef.current?.getAlertById(alertId);
    if (!alert) return;
    const targetZone = ALERT_TYPE_TO_ZONE[alert.definition.alert_type] ?? "floor";

    haptics.select();

    if (playerZoneRef.current === targetZone) {
      // In zone — open sheet and pause clock
      alertEngineRef.current?.acknowledgeAlert(alertId);
      setSelectedAlertId(alertId);
      setSelectedTaskId(null);
      const timer = timerRef.current;
      if (timer?.isRunning()) {
        readingPausedRef.current = true;
        timer.pause();
      }
    } else {
      // Wrong zone — navigate there, auto-open on arrival
      navigateTo(targetZone, { type: "alert", id: alertId });
    }
  // navigateTo uses elapsed which changes — but this is acceptable: travel startedAt
  // will be the elapsed value at the moment the player taps the card.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed]);

  const resumeAfterReading = useCallback(() => {
    if (readingPausedRef.current) {
      readingPausedRef.current = false;
      timerRef.current?.resume();
    }
  }, []);

  const handleDecision = useCallback((alertId: string, optionId: string, shared = false) => {
    const engine = alertEngineRef.current;
    if (!engine) return;
    engine.resolveAlert(alertId, optionId, shared);
    setActiveAlerts([...engine.getActiveAlerts()]);
    setSelectedAlertId(null);
    resumeAfterReading();
  }, [resumeAfterReading]);

  const handleDelegateAlert = useCallback((alertId: string) => {
    alertEngineRef.current?.delegateAlert(alertId, npcSuccessRate);
    setActiveAlerts([...alertEngineRef.current!.getActiveAlerts()]);
    setSelectedAlertId(null);
    resumeAfterReading();
  }, [npcSuccessRate, resumeAfterReading]);

  const handleForceReassignAlert = useCallback((alertId: string) => {
    alertEngineRef.current?.delegateAlert(alertId, 0.90);
    setActiveAlerts([...alertEngineRef.current!.getActiveAlerts()]);
    setSelectedAlertId(null);
    resumeAfterReading();
  }, [resumeAfterReading]);

  // ── Task delegation handlers ────────────────────────────────────────────────

  const handleDelegateTask = useCallback((taskId: string) => {
    const engine = taskEngineRef.current;
    if (!engine) return;
    engine.delegateTask(taskId, npcSuccessRate);
    setActiveTasks([...engine.getActiveTasks()]);
  }, [npcSuccessRate]);

  const handleForceReassignTask = useCallback((taskId: string) => {
    const engine = taskEngineRef.current;
    if (!engine) return;
    engine.delegateTask(taskId, 0.90);
    setActiveTasks([...engine.getActiveTasks()]);
  }, []);

  const handleShareTask = useCallback((taskId: string) => {
    const engine = taskEngineRef.current;
    if (!engine) return;
    engine.shareTask(taskId);
    setActiveTasks([...engine.getActiveTasks()]);
  }, []);

  // ── Task handlers ───────────────────────────────────────────────────────────

  const handleTaskSelect = useCallback((taskId: string) => {
    const task = taskEngineRef.current?.getTaskById(taskId);
    if (!task) return;
    const targetZone = task.definition.zone_id ?? "floor";

    haptics.select();

    if (playerZoneRef.current === targetZone) {
      setSelectedTaskId(taskId);
      setSelectedAlertId(null);
    } else {
      navigateTo(targetZone, { type: "task", id: taskId });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed]);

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

  // ── Zone tap on map ──────────────────────────────────────────────────────────

  const handleZoneTap = useCallback((zoneId: string) => {
    // Ignore taps while already traveling (no interrupt)
    if (travelStateRef.current) return;
    navigateTo(zoneId);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed]);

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

  const selectedAlert = selectedAlertId
    ? (activeAlerts.find((a) => a.definition.alert_id === selectedAlertId) ??
       alertEngineRef.current?.getAlertById(selectedAlertId))
    : null;

  const selectedTask = selectedTaskId
    ? taskEngineRef.current?.getTaskById(selectedTaskId)
    : null;

  const perf = performanceRating(perfScore);

  // ── Shared sub-elements ─────────────────────────────────────────────────────

  const headerEl = (
    <header style={isLandscape ? { ...s.header, padding: "0.4rem 1rem" } : s.header}>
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
          style={s.themeBtn}
          onClick={toggleTheme}
          aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
          title={isDark ? "Light mode" : "Dark mode"}
        >
          {isDark ? "☀" : "☾"}
        </button>
        <button
          style={s.pauseBtn}
          onClick={togglePause}
          aria-label={phase === "paused" ? "Resume shift" : "Pause shift"}
        >
          {phase === "paused" ? "▶" : "⏸"}
        </button>
      </div>
    </header>
  );

  const progressEl = (
    <div style={s.progressTrack}>
      <div
        style={{
          ...s.progressFill,
          width: `${(elapsed / config.durationMs) * 100}%`,
          backgroundColor: timerColor,
        }}
      />
    </div>
  );

  const queueEl = (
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
  );

  const sheetsEl = (
    <>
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
          persona={persona}
          canDelegate={true}
          canForceReassign={persona.id === "carmen"}
          onDecide={handleDecision}
          onDelegate={handleDelegateAlert}
          onForceReassign={handleForceReassignAlert}
          onClose={() => { setSelectedAlertId(null); resumeAfterReading(); }}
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
          canDelegate={true}
          canForceReassign={persona.id === "carmen"}
          onStart={handleTaskStart}
          onInterrupt={handleTaskInterrupt}
          onShare={handleShareTask}
          onDelegate={handleDelegateTask}
          onForceReassign={handleForceReassignTask}
          onClose={() => setSelectedTaskId(null)}
        />
      )}
    </>
  );

  // ── Landscape layout ─────────────────────────────────────────────────────────

  if (isLandscape) {
    return (
      <div style={s.screenLandscape}>
        {headerEl}
        {progressEl}
        <div style={s.body}>
          <div style={s.mapColumn}>
            <StoreMap
              playerZone={playerZone}
              travelState={travelState}
              activeAlerts={activeAlerts}
              activeTasks={activeTasks}
              onZoneTap={handleZoneTap}
              personaColor={personaColor}
              personaInitial={persona.name[0]}
              height="100%"
            />
          </div>
          <div style={s.queueColumn}>
            {queueEl}
          </div>
        </div>
        {sheetsEl}
      </div>
    );
  }

  // ── Portrait layout ──────────────────────────────────────────────────────────

  return (
    <div style={s.screen}>
      {headerEl}
      {progressEl}

      {/* ── Store map with avatar ── */}
      <div style={s.mapWrapper}>
        <StoreMap
          playerZone={playerZone}
          travelState={travelState}
          activeAlerts={activeAlerts}
          activeTasks={activeTasks}
          onZoneTap={handleZoneTap}
          personaColor={personaColor}
          personaInitial={persona.name[0]}
          height={220}
        />
      </div>

      {queueEl}
      {sheetsEl}
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s: Record<string, React.CSSProperties> = {
  screen: {
    minHeight: "100vh",
    backgroundColor: "hsl(var(--background))",
    color: "hsl(var(--foreground))",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    display: "flex",
    flexDirection: "column",
    maxWidth: 480,
    margin: "0 auto",
  },
  screenLandscape: {
    height: "100dvh",
    backgroundColor: "hsl(var(--background))",
    color: "hsl(var(--foreground))",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
  },
  body: {
    display: "flex",
    flexDirection: "row",
    flex: 1,
    overflow: "hidden",
  },
  mapColumn: {
    flex: "0 0 55%",
    display: "flex",
    flexDirection: "column",
    borderRight: "1px solid hsl(var(--border))",
    overflow: "hidden",
  },
  queueColumn: {
    flex: 1,
    overflowY: "auto",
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
  themeBtn: {
    background: "none",
    border: "none",
    color: "#666",
    fontSize: "0.9rem",
    cursor: "pointer",
    padding: "0.25rem",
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
    backgroundColor: "hsl(var(--card))",
    margin: "0 1rem",
    borderRadius: 99,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 99,
    transition: "width 0.5s linear, background-color 1s",
  },
  mapWrapper: {
    padding: "0 1rem",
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
    backgroundColor: "hsl(var(--background) / 0.93)",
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
    color: "hsl(var(--foreground))",
  },
  resumeBtn: {
    backgroundColor: "hsl(var(--primary))",
    color: "hsl(var(--primary-foreground))",
    border: "none",
    borderRadius: 10,
    padding: "0.85rem 2rem",
    fontSize: "1rem",
    fontWeight: 700,
    cursor: "pointer",
  },
};
