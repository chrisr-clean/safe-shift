/**
 * DecisionSheet.tsx — SafeShift
 *
 * Bottom sheet that opens when a player taps an alert card.
 * Shows the alert description and 2–4 resolution options.
 *
 * Options are shuffled on open so players can't learn to always pick position 1.
 * Quality labels (best/acceptable/wrong) are NOT shown — the debrief reveals that.
 *
 * See docs/game-design.md: "Decision option quality spectrum (not binary right/wrong)"
 */

import { useMemo, useState } from "react";
import type { ActiveAlert, ResolutionOption } from "../game/alertEngine";
import type { Persona } from "./PersonaSelect";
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
import { cn } from "../lib/utils";

const SEVERITY_VARIANT = {
  critical: "destructive",
  medium:   "warning",
  low:      "default",
} as const;

// Raw color still needed for the accent bar (not a shadcn element)
const SEVERITY_COLOR = {
  critical: "#C85250",
  medium:   "#E8A838",
  low:      "#6BA3BE",
} as const;

interface Props {
  alert: ActiveAlert;
  persona: Persona;
  canDelegate: boolean;
  canForceReassign: boolean;
  onDecide: (alertId: string, optionId: string, shared: boolean) => void;
  onDelegate: (alertId: string) => void;
  onForceReassign: (alertId: string) => void;
  onClose: () => void;
}

/**
 * Filters decision options based on persona mechanics.
 * Darnell can't see log_and_report options on contamination/documentation alerts —
 * he doesn't know the proper procedure, so the option simply isn't available to him.
 */
function filterOptionsForPersona(
  options: ResolutionOption[],
  alert: ActiveAlert,
  persona: Persona
): ResolutionOption[] {
  const restricted = persona.mechanical_modifiers?.exclusive_decisions?.alert_types ?? [];
  if (!restricted.includes(alert.definition.alert_type)) return options;
  if (persona.id === "darnell") {
    return options.filter((o) => !o.option_tags?.includes("log_and_report"));
  }
  return options;
}

export default function DecisionSheet({
  alert,
  persona,
  canDelegate,
  canForceReassign,
  onDecide,
  onDelegate,
  onForceReassign,
  onClose,
}: Props) {
  const { isLandscape } = useOrientation();
  const { definition } = alert;
  const [shared, setShared] = useState(false);

  // Filter by persona, then shuffle on open. useMemo so they don't re-shuffle on re-render.
  const shuffledOptions = useMemo(
    () =>
      [...filterOptionsForPersona(definition.resolution_options, alert, persona)].sort(
        () => Math.random() - 0.5
      ),
    [definition.alert_id, persona.id] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const accentColor = SEVERITY_COLOR[definition.severity];

  function handleOption(optionId: string) {
    onDecide(definition.alert_id, optionId, shared);
  }

  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent
        showClose={false}
        maxHeightClass={isLandscape ? "max-h-[90vh]" : "max-h-[80vh]"}
      >
        {/* Severity accent bar */}
        <div
          className="h-1 -mx-0 rounded-t-2xl"
          style={{ backgroundColor: accentColor }}
        />

        <SheetHeader className="pb-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-col gap-1">
              <Badge variant={SEVERITY_VARIANT[definition.severity]} className="w-fit text-[0.6rem] tracking-wider uppercase">
                {definition.severity}
              </Badge>
              <SheetTitle>{definition.title}</SheetTitle>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close" className="shrink-0 -mt-1 -mr-2">
              ✕
            </Button>
          </div>
          <SheetDescription>{definition.description}</SheetDescription>
        </SheetHeader>

        <div className="px-5 pb-1">
          {/* Share toggle */}
          <Button
            variant={shared ? "default" : "outline"}
            size="sm"
            className="w-full justify-start mb-4"
            onClick={() => setShared(!shared)}
          >
            {shared ? "Getting help (faster)" : "Get help with this"}
          </Button>

          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
            What do you do?
          </p>

          {/* Decision options */}
          <div className="flex flex-col gap-2">
            {shuffledOptions.map((option) => (
              <Button
                key={option.option_id}
                variant="outline"
                className="w-full justify-start text-left h-auto py-3 px-4 leading-snug whitespace-normal"
                onClick={() => handleOption(option.option_id)}
              >
                {option.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Delegation section */}
        {canDelegate && (
          <SheetFooter className={cn("flex-row gap-2 pt-3", !canForceReassign && "justify-start")}>
            <Button
              variant="ghost"
              size="sm"
              className="flex-1 text-muted-foreground border border-border"
              onClick={() => { onDelegate(definition.alert_id); onClose(); }}
            >
              Delegate to staff
            </Button>
            {canForceReassign && (
              <Button
                variant="destructive"
                size="sm"
                className="flex-1"
                onClick={() => { onForceReassign(definition.alert_id); onClose(); }}
              >
                Force-reassign
              </Button>
            )}
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
