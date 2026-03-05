/**
 * TaskSheet.tsx — SafeShift
 *
 * Bottom sheet for managing a job task. Three states:
 * - not started / interrupted: shows description + Start/Resume button
 * - in_progress: shows live progress + Interrupt button
 *
 * Tasks are interruptible — player can always stop and come back.
 * Progress is saved when interrupted.
 */

import type { ActiveTask } from "../game/taskEngine";
import { useOrientation } from "../hooks/useOrientation";

const TASK_COLOR = "#4ade80";

interface Props {
  task: ActiveTask;
  elapsed: number;
  progressFraction: number;
  canDelegate: boolean;
  canForceReassign: boolean;
  onStart: (taskId: string) => void;
  onInterrupt: (taskId: string) => void;
  onShare: (taskId: string) => void;
  onDelegate: (taskId: string) => void;
  onForceReassign: (taskId: string) => void;
  onClose: () => void;
}

export default function TaskSheet({
  task,
  elapsed: _elapsed,
  progressFraction,
  canDelegate,
  canForceReassign,
  onStart,
  onInterrupt,
  onShare,
  onDelegate,
  onForceReassign,
  onClose,
}: Props) {
  const { isLandscape } = useOrientation();
  const { definition, status } = task;
  const isWorking = status === "in_progress";
  const hasProgress = task.progress_ms > 0;
  const pct = Math.round(progressFraction * 100);

  return (
    <div style={s.overlay} onClick={onClose}>
      <div
        style={{
          ...s.sheet,
          maxWidth: isLandscape ? 640 : 480,
          maxHeight: isLandscape ? "90vh" : "80vh",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Green accent bar */}
        <div style={s.accent} />

        {/* Header */}
        <div style={s.header}>
          <div>
            <span style={s.typeLabel}>📋 job task</span>
            <h2 style={s.title}>{definition.title}</h2>
          </div>
          <button style={s.closeBtn} onClick={onClose} aria-label="Close">✕</button>
        </div>

        {/* Description */}
        <p style={s.description}>{definition.description}</p>

        {/* Progress */}
        <div style={s.progressSection}>
          <div style={s.progressTrack}>
            <div
              style={{
                ...s.progressFill,
                width: `${pct}%`,
              }}
            />
          </div>
          <span style={s.progressLabel}>
            {isWorking
              ? `Working… ${pct}%`
              : hasProgress
              ? `Interrupted at ${pct}% — progress saved`
              : "Not started"}
          </span>
        </div>

        {/* Actions */}
        {isWorking ? (
          <div style={s.actions}>
            <button
              style={s.interruptBtn}
              onClick={() => { onInterrupt(definition.task_id); onClose(); }}
            >
              Stop — I need to deal with something else
            </button>
            <button style={s.dismissBtn} onClick={onClose}>
              Keep working (close this)
            </button>
          </div>
        ) : (
          <div style={s.actions}>
            <button
              style={s.startBtn}
              onClick={() => { onStart(definition.task_id); onClose(); }}
            >
              {hasProgress ? "Resume working" : "Start working"}
            </button>
            {!hasProgress && canDelegate && (
              <>
                <button
                  style={s.shareBtn}
                  onClick={() => { onShare(definition.task_id); onClose(); }}
                >
                  Get help (takes half the time)
                </button>
                <button
                  style={s.delegateBtn}
                  onClick={() => { onDelegate(definition.task_id); onClose(); }}
                >
                  Delegate to staff
                </button>
                {canForceReassign && (
                  <button
                    style={s.forceBtn}
                    onClick={() => { onForceReassign(definition.task_id); onClose(); }}
                  >
                    Force-reassign
                  </button>
                )}
              </>
            )}
            <button style={s.dismissBtn} onClick={onClose}>
              Not right now
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  overlay: {
    position: "fixed",
    inset: 0,
    backgroundColor: "#000000cc",
    display: "flex",
    alignItems: "flex-end",
    zIndex: 200,
  },
  sheet: {
    backgroundColor: "#1a2332",
    borderRadius: "16px 16px 0 0",
    padding: "0 1.25rem 2.5rem",
    width: "100%",
    maxWidth: 480,
    margin: "0 auto",
    position: "relative",
    overflow: "hidden",
  },
  accent: {
    height: 4,
    backgroundColor: TASK_COLOR,
    marginLeft: -20,
    marginRight: -20,
    marginBottom: "1rem",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: "0.75rem",
  },
  typeLabel: {
    fontSize: "0.65rem",
    color: TASK_COLOR,
    fontWeight: 700,
    letterSpacing: "0.06em",
    display: "block",
    marginBottom: "0.2rem",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
  },
  title: {
    margin: 0,
    fontSize: "1.1rem",
    fontWeight: 700,
    color: "#e8e8e8",
    lineHeight: 1.3,
    fontFamily: "'Segoe UI', system-ui, sans-serif",
  },
  closeBtn: {
    background: "none",
    border: "none",
    color: "#666",
    fontSize: "1rem",
    cursor: "pointer",
    padding: "0.25rem",
    flexShrink: 0,
    marginLeft: "0.5rem",
  },
  description: {
    margin: "0 0 1.25rem",
    fontSize: "0.9rem",
    color: "#ccc",
    lineHeight: 1.55,
    fontFamily: "'Segoe UI', system-ui, sans-serif",
  },
  progressSection: {
    marginBottom: "1.25rem",
    display: "flex",
    flexDirection: "column",
    gap: "0.4rem",
  },
  progressTrack: {
    height: 8,
    backgroundColor: "#374151",
    borderRadius: 99,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: TASK_COLOR,
    borderRadius: 99,
    transition: "width 0.5s linear",
  },
  progressLabel: {
    fontSize: "0.78rem",
    color: "#888",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
  },
  actions: {
    display: "flex",
    flexDirection: "column",
    gap: "0.6rem",
  },
  startBtn: {
    backgroundColor: TASK_COLOR,
    color: "#111827",
    border: "none",
    borderRadius: 10,
    padding: "0.85rem 1rem",
    fontSize: "0.95rem",
    fontWeight: 700,
    cursor: "pointer",
    width: "100%",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
  },
  interruptBtn: {
    backgroundColor: "#374151",
    color: "#e8e8e8",
    border: "none",
    borderRadius: 10,
    padding: "0.85rem 1rem",
    fontSize: "0.9rem",
    fontWeight: 600,
    cursor: "pointer",
    width: "100%",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
  },
  dismissBtn: {
    backgroundColor: "transparent",
    color: "#666",
    border: "none",
    padding: "0.4rem",
    fontSize: "0.82rem",
    cursor: "pointer",
    width: "100%",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
  },
  shareBtn: {
    backgroundColor: "transparent",
    border: "1px solid #374151",
    borderRadius: 10,
    padding: "0.7rem 1rem",
    color: "#6BA3BE",
    fontSize: "0.88rem",
    cursor: "pointer",
    width: "100%",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    textAlign: "left",
  },
  delegateBtn: {
    backgroundColor: "transparent",
    border: "1px solid #374151",
    borderRadius: 10,
    padding: "0.7rem 1rem",
    color: "#888",
    fontSize: "0.88rem",
    cursor: "pointer",
    width: "100%",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    textAlign: "left",
  },
  forceBtn: {
    backgroundColor: "#C8525022",
    border: "1px solid #C85250",
    borderRadius: 10,
    padding: "0.7rem 1rem",
    color: "#C85250",
    fontSize: "0.88rem",
    fontWeight: 600,
    cursor: "pointer",
    width: "100%",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    textAlign: "left",
  },
};
