/**
 * taskEngine.ts — SafeShift
 *
 * Manages operational job tasks that run alongside safety alerts.
 * Missing tasks hits job performance score — a separate track from illness count.
 *
 * Task lifecycle:
 *   scheduled → active (appears in queue)
 *             → in_progress (player working on it)
 *             → completed (work duration reached)
 *             → missed (window expired without completion)
 *
 *   in_progress → active (player interrupted — progress saved)
 *
 * Progress is measured in shift-elapsed milliseconds so it stays consistent
 * with the shift timer's time base.
 *
 * Only one task can be in_progress at a time. Starting a new task
 * auto-interrupts the current one.
 *
 * See data/tasks-grocery.json for grocery store task definitions.
 */

import type { TaskWindow } from "./alertEngine";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TaskDefinition {
  task_id: string;
  title: string;
  description: string;
  /** Which zone the player must be in to start this task */
  zone_id: string;
  /** How long the player must actively work to complete the task (in JSON seconds, scaled at runtime) */
  duration_seconds: number;
  /** How long the task stays available before auto-expiring (in JSON seconds, scaled at runtime) */
  window_seconds: number;
  /** Performance score delta applied when task is missed (negative) */
  performance_impact: number;
  persona_visibility: string[];
  spawn_time_range: { min_minutes: number; max_minutes: number };
}

export type TaskStatus =
  | "scheduled"    // not yet visible to player
  | "active"       // in queue, not started or interrupted
  | "in_progress"  // player actively working on it
  | "completed"    // work finished in time
  | "missed";      // window expired

export interface ActiveTask {
  definition: TaskDefinition;
  status: TaskStatus;
  /** Shift elapsed ms when this task appeared in the queue */
  activated_at_ms: number;
  /** Shift elapsed ms when this task auto-expires */
  expires_at_ms: number;
  /** Scaled work duration in ms */
  required_duration_ms: number;
  /** Accumulated work already done (ms) */
  progress_ms: number;
  /** Shift elapsed ms when the current work session started (null if not in progress) */
  work_started_at_shift_ms: number | null;
}

export interface TaskEngineState {
  persona_id: string;
  tasks: Record<string, ActiveTask>;
  queue_order: string[];
  /** Completed task count */
  completed: number;
  /** Missed task count */
  missed: number;
  /** 0–100 */
  performance_score: number;
  shift_elapsed_ms: number;
}

export type TaskEngineEvent =
  | { type: "task_activated"; task_id: string }
  | { type: "task_started"; task_id: string }
  | { type: "task_interrupted"; task_id: string; progress_fraction: number }
  | { type: "task_completed"; task_id: string }
  | { type: "task_missed"; task_id: string; performance_impact: number };

// ─── Engine ───────────────────────────────────────────────────────────────────

const BASE_DURATION_MS = 15 * 60 * 1000;
const PERF_COMPLETE_BONUS = 5;

export class TaskEngine {
  private state: TaskEngineState;
  private definitions: TaskDefinition[];
  private listeners: Array<(event: TaskEngineEvent) => void> = [];

  constructor(taskDefinitions: TaskDefinition[], personaId: string) {
    this.definitions = taskDefinitions;
    this.state = {
      persona_id: personaId,
      tasks: {},
      queue_order: [],
      completed: 0,
      missed: 0,
      performance_score: 100,
      shift_elapsed_ms: 0,
    };
  }

  // ─── Scheduling ─────────────────────────────────────────────────────────────

  /**
   * Schedules job tasks for the shift.
   *
   * @param taskWindows  Quiet windows from alertEngine.scheduleShift(). 70% of tasks
   *                     are biased to spawn just before a window (up to 20s before start)
   *                     so players have tasks ready to work on during breathing room.
   */
  scheduleShift(
    durationMs: number = BASE_DURATION_MS,
    maxTasks: number = 8,
    taskWindows: TaskWindow[] = []
  ): void {
    const scale = durationMs / BASE_DURATION_MS;

    const candidates = this.definitions.filter((def) =>
      def.persona_visibility.includes(this.state.persona_id)
    );

    // Trim to maxTasks — prioritise higher performance_impact (more consequential misses first)
    const sorted = [...candidates].sort(
      (a, b) => a.performance_impact - b.performance_impact // most negative = highest priority
    );
    const selected = sorted.slice(0, maxTasks);

    for (const def of selected) {
      let activateAtMs: number;

      if (taskWindows.length > 0 && Math.random() < 0.70) {
        // Spawn up to 20s before a randomly chosen quiet window
        const w = taskWindows[Math.floor(Math.random() * taskWindows.length)];
        const earliestMs = Math.max(0, w.start_ms - 20 * 1000);
        activateAtMs = randomBetween(earliestMs, w.start_ms);
      } else {
        const minMs = def.spawn_time_range.min_minutes * 60 * 1000 * scale;
        const maxMs = def.spawn_time_range.max_minutes * 60 * 1000 * scale;
        activateAtMs = randomBetween(minMs, maxMs);
      }

      const windowMs = def.window_seconds * 1000 * scale;
      const durationScaledMs = def.duration_seconds * 1000 * scale;

      this.state.tasks[def.task_id] = {
        definition: def,
        status: "scheduled",
        activated_at_ms: activateAtMs,
        expires_at_ms: activateAtMs + windowMs,
        required_duration_ms: durationScaledMs,
        progress_ms: 0,
        work_started_at_shift_ms: null,
      };
    }
  }

  // ─── Tick ────────────────────────────────────────────────────────────────────

  tick(elapsedMs: number): void {
    this.state.shift_elapsed_ms = elapsedMs;

    for (const task of Object.values(this.state.tasks)) {
      switch (task.status) {
        case "scheduled":
          if (elapsedMs >= task.activated_at_ms) {
            this.activateTask(task.definition.task_id);
          }
          break;

        case "active":
          if (elapsedMs >= task.expires_at_ms) {
            this.expireTask(task.definition.task_id);
          }
          break;

        case "in_progress": {
          const currentProgress = this.currentProgressMs(task, elapsedMs);
          if (currentProgress >= task.required_duration_ms) {
            this.completeTask(task.definition.task_id, elapsedMs);
          } else if (elapsedMs >= task.expires_at_ms) {
            // Ran out of time even while working
            this.expireTask(task.definition.task_id);
          }
          break;
        }
      }
    }
  }

  // ─── Player Actions ──────────────────────────────────────────────────────────

  startWork(taskId: string, elapsedMs: number): void {
    const task = this.requireStatus(taskId, "active");

    // Interrupt any currently in-progress task
    const current = this.getWorkingTask();
    if (current) {
      this.interruptWork(current.definition.task_id, elapsedMs);
    }

    task.status = "in_progress";
    task.work_started_at_shift_ms = elapsedMs;
    this.emit({ type: "task_started", task_id: taskId });
  }

  interruptWork(taskId: string, elapsedMs: number): void {
    const task = this.requireStatus(taskId, "in_progress");

    // Save accumulated progress
    task.progress_ms = this.currentProgressMs(task, elapsedMs);
    task.work_started_at_shift_ms = null;
    task.status = "active";

    const fraction = task.progress_ms / task.required_duration_ms;
    this.emit({ type: "task_interrupted", task_id: taskId, progress_fraction: fraction });
  }

  // ─── Internal ────────────────────────────────────────────────────────────────

  private activateTask(taskId: string): void {
    const task = this.state.tasks[taskId];
    task.status = "active";
    this.state.queue_order.push(taskId);
    this.emit({ type: "task_activated", task_id: taskId });
  }

  private completeTask(taskId: string, elapsedMs: number): void {
    const task = this.state.tasks[taskId];
    task.progress_ms = task.required_duration_ms;
    task.work_started_at_shift_ms = null;
    task.status = "completed";
    this.state.completed += 1;
    this.state.performance_score = Math.min(
      100,
      this.state.performance_score + PERF_COMPLETE_BONUS
    );
    this.emit({ type: "task_completed", task_id: taskId });
    void elapsedMs; // used indirectly via currentProgressMs check
  }

  private expireTask(taskId: string): void {
    const task = this.state.tasks[taskId];
    // Save any partial progress before marking missed
    if (task.status === "in_progress" && task.work_started_at_shift_ms !== null) {
      task.progress_ms = this.currentProgressMs(task, this.state.shift_elapsed_ms);
      task.work_started_at_shift_ms = null;
    }
    task.status = "missed";
    this.state.missed += 1;
    this.state.performance_score = Math.max(
      0,
      this.state.performance_score + task.definition.performance_impact
    );
    this.emit({
      type: "task_missed",
      task_id: taskId,
      performance_impact: task.definition.performance_impact,
    });
  }

  private requireStatus(taskId: string, status: TaskStatus): ActiveTask {
    const task = this.state.tasks[taskId];
    if (!task) throw new Error(`Task "${taskId}" not found`);
    if (task.status !== status) {
      throw new Error(`Task "${taskId}" has status "${task.status}", expected "${status}"`);
    }
    return task;
  }

  // ─── Progress ────────────────────────────────────────────────────────────────

  /** Current accumulated progress in ms, accounting for active work session. */
  currentProgressMs(task: ActiveTask, elapsedMs: number): number {
    if (task.status === "in_progress" && task.work_started_at_shift_ms !== null) {
      return task.progress_ms + (elapsedMs - task.work_started_at_shift_ms);
    }
    return task.progress_ms;
  }

  /** Progress as a 0–1 fraction for display. */
  progressFraction(task: ActiveTask, elapsedMs: number): number {
    return Math.min(1, this.currentProgressMs(task, elapsedMs) / task.required_duration_ms);
  }

  // ─── Read-only accessors ──────────────────────────────────────────────────────

  getState(): Readonly<TaskEngineState> {
    return this.state;
  }

  getActiveTasks(): ActiveTask[] {
    return this.state.queue_order
      .map((id) => this.state.tasks[id])
      .filter((t) => t.status === "active" || t.status === "in_progress");
  }

  getTaskById(taskId: string): ActiveTask | undefined {
    return this.state.tasks[taskId];
  }

  getWorkingTask(): ActiveTask | null {
    return (
      Object.values(this.state.tasks).find((t) => t.status === "in_progress") ?? null
    );
  }

  getPerformanceScore(): number {
    return this.state.performance_score;
  }

  // ─── Events ──────────────────────────────────────────────────────────────────

  on(listener: (event: TaskEngineEvent) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private emit(event: TaskEngineEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}

// ─── Utilities ────────────────────────────────────────────────────────────────

function randomBetween(minMs: number, maxMs: number): number {
  return Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
}

/** Performance score → human-readable rating */
export function performanceRating(score: number): {
  label: string;
  color: string;
} {
  if (score >= 90) return { label: "Model employee",    color: "#6BA3BE" };
  if (score >= 75) return { label: "Solid shift",       color: "#6BA3BE" };
  if (score >= 60) return { label: "Could do better",   color: "#E8A838" };
  if (score >= 40) return { label: "Warning issued",    color: "#E8A838" };
  return              { label: "Terminated",            color: "#C85250" };
}
