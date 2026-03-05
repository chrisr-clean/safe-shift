/**
 * TaskSheet.tsx — SafeShift
 *
 * Bottom sheet for managing a job task. Three states:
 * - not started / interrupted: shows description + Start/Resume + delegation options
 * - in_progress: shows live progress + Interrupt button
 *
 * Tasks are interruptible — player can always stop and come back.
 * Progress is saved when interrupted.
 */

import type { ActiveTask } from "../game/taskEngine";
import { useOrientation } from "../hooks/useOrientation";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "./ui/sheet";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";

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
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent
        showClose={false}
        maxHeightClass={isLandscape ? "max-h-[90vh]" : "max-h-[80vh]"}
      >
        {/* Green accent bar */}
        <div className="h-1 -mx-0 rounded-t-2xl bg-success" />

        <SheetHeader>
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-col gap-1">
              <Badge variant="success" className="w-fit text-[0.6rem] tracking-wider uppercase">
                job task
              </Badge>
              <SheetTitle>{definition.title}</SheetTitle>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close" className="shrink-0 -mt-1 -mr-2">
              ✕
            </Button>
          </div>
          <SheetDescription>{definition.description}</SheetDescription>
        </SheetHeader>

        {/* Progress bar */}
        <div className="px-5 py-3 flex flex-col gap-1.5">
          <div className="h-2 rounded-full bg-secondary overflow-hidden">
            <div
              className="h-full rounded-full bg-success transition-[width] duration-500 linear"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-xs text-muted-foreground">
            {isWorking
              ? `Working… ${pct}%`
              : hasProgress
              ? `Interrupted at ${pct}% — progress saved`
              : "Not started"}
          </span>
        </div>

        <SheetFooter className="flex-col gap-2">
          {isWorking ? (
            <>
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => { onInterrupt(definition.task_id); onClose(); }}
              >
                Stop — I need to deal with something else
              </Button>
              <Button variant="ghost" className="w-full text-muted-foreground" onClick={onClose}>
                Keep working (close this)
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="success"
                className="w-full"
                onClick={() => { onStart(definition.task_id); onClose(); }}
              >
                {hasProgress ? "Resume working" : "Start working"}
              </Button>

              {!hasProgress && canDelegate && (
                <>
                  <Button
                    variant="outline"
                    className="w-full justify-start text-primary"
                    onClick={() => { onShare(definition.task_id); onStart(definition.task_id); onClose(); }}
                  >
                    Get help — start now (half the time)
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full justify-start text-muted-foreground"
                    onClick={() => { onDelegate(definition.task_id); onClose(); }}
                  >
                    Delegate to staff
                  </Button>
                  {canForceReassign && (
                    <Button
                      variant="destructive"
                      className="w-full justify-start"
                      onClick={() => { onForceReassign(definition.task_id); onClose(); }}
                    >
                      Force-reassign
                    </Button>
                  )}
                </>
              )}

              <Button variant="ghost" className="w-full text-muted-foreground" onClick={onClose}>
                Not right now
              </Button>
            </>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
