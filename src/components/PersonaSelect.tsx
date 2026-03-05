/**
 * PersonaSelect.tsx — SafeShift
 *
 * First screen of the game loop. Player picks one of three personas.
 * Each persona changes which alerts appear and which decisions are available.
 * This is not a cosmetic choice — see docs/game-design.md and data/personas.json.
 */

import { useState } from "react";
import type { PersonaMechanicalModifiers } from "../game/alertEngine";
import { useOrientation } from "../hooks/useOrientation";
import { useTheme } from "../hooks/useTheme";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "./ui/sheet";
import { cn } from "../lib/utils";

export type { PersonaMechanicalModifiers };

export interface Persona {
  id: string;
  name: string;
  role: string;
  experience_years: number;
  trait: string;
  flavor_text: string;
  difficulty_profile: string;
  teaching_focus: string;
  color: string;
  mechanical_modifiers: PersonaMechanicalModifiers;
}

// Pulled from data/personas.json — mechanical modifiers live there, display data here.
const PERSONAS: Persona[] = [
  {
    id: "maya",
    name: "Maya",
    role: "Deli Lead",
    experience_years: 2,
    trait: "Detail-oriented",
    flavor_text:
      "Two years on the deli counter has made Maya methodical. She notices things others miss — and takes longer because of it.",
    difficulty_profile:
      "Fewer critical misses on temperature, but slow response creates its own cascade risk.",
    teaching_focus: "Temperature monitoring, allergen management, equipment sanitation",
    color: "#6BA3BE",
    // Maya: methodical and detail-oriented — slower movement, but catches temperature issues
    mechanical_modifiers: { movement_speed: 0.8, npc_success_rate: 0.65 },
  },
  {
    id: "darnell",
    name: "Darnell",
    role: "Stock Clerk",
    experience_years: 0.25,
    trait: "Fast",
    flavor_text:
      "Three months in. Darnell moves fast and learns by doing — which means he's learning what mistakes look like in real time.",
    difficulty_profile:
      "May not see every alert. Gaps only become visible in the debrief.",
    teaching_focus: "FIFO, receiving inspection, contamination awareness",
    color: "#E8A838",
    // Darnell: fast mover (1.5× speed) but misses low-severity alerts and cuts corners.
    // 35% chance each low-severity alert is silently dropped (blind spot);
    // 10s extra on every consequence window (moves fast, but cuts corners);
    // log-and-report options hidden on contamination/documentation alerts.
    mechanical_modifiers: {
      movement_speed: 1.5,
      low_severity_miss_rate: 0.35,
      response_window_bonus_seconds: 10,
      exclusive_decisions: { alert_types: ["documentation", "contamination"] },
      npc_success_rate: 0.65,
    },
  },
  {
    id: "carmen",
    name: "Carmen",
    role: "Shift Supervisor",
    experience_years: 8,
    trait: "Overwhelmed",
    flavor_text:
      "Eight years in, Carmen has seen everything. She's also responsible for everything. The queue never gets shorter.",
    difficulty_profile:
      "More alerts than anyone else — including her workers' mistakes. Can force-reassign with 90% NPC reliability.",
    teaching_focus:
      "Food safety management systems, supervisor accountability, personnel hygiene",
    color: "#C85250",
    // Carmen: 40% more alerts than baseline — she owns her staff's mistakes too.
    // Higher NPC reliability (90%) and can force-reassign with supervisor authority.
    mechanical_modifiers: {
      alert_volume_multiplier: 1.4,
      npc_success_rate: 0.90,
      can_force_reassign: true,
    },
  },
];

function experienceLabel(years: number): string {
  if (years < 1) return `${Math.round(years * 12)} months`;
  return `${years} year${years !== 1 ? "s" : ""}`;
}

interface Props {
  onSelect: (persona: Persona) => void;
}

export default function PersonaSelect({ onSelect }: Props) {
  const { isLandscape } = useOrientation();
  const { isDark, toggle: toggleTheme } = useTheme();
  const [selected, setSelected] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState<string | null>(null);

  function handleCardClick(id: string) {
    // First tap selects; second tap on same card opens detail
    if (selected === id) {
      setDetailOpen(id);
    } else {
      setSelected(id);
      setDetailOpen(null);
    }
  }

  const selectedPersona = PERSONAS.find((p) => p.id === selected) ?? null;

  return (
    <div
      className={cn(
        "min-h-screen bg-background text-foreground flex flex-col px-4 pt-6 pb-24 mx-auto box-border",
        isLandscape ? "max-w-2xl" : "max-w-[480px]"
      )}
    >
      <header className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold text-primary m-0 mb-1">SafeShift</h1>
          <p className="text-xl font-semibold text-foreground m-0 mb-2">Pick your persona</p>
          <p className="text-sm text-muted-foreground m-0">
            This isn&rsquo;t cosmetic — your persona changes what you see and what you can do.
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
          className="shrink-0 mt-1 text-muted-foreground"
        >
          {isDark ? "☀" : "☾"}
        </Button>
      </header>

      <div
        className={cn(
          "flex flex-col gap-3 flex-1",
          isLandscape && "grid grid-cols-2"
        )}
      >
        {PERSONAS.map((persona) => (
          <PersonaCard
            key={persona.id}
            persona={persona}
            isSelected={selected === persona.id}
            onClick={() => handleCardClick(persona.id)}
          />
        ))}
      </div>

      {selected && (
        <div
          className={cn(
            "fixed bottom-0 left-0 right-0 px-4 py-4 flex flex-col gap-2 items-stretch mx-auto box-border",
            "bg-background/95 backdrop-blur",
            "border-t border-border",
            isLandscape ? "max-w-2xl" : "max-w-[480px]"
          )}
        >
          <Button
            size="lg"
            className="w-full"
            onClick={() => onSelect(selectedPersona!)}
          >
            Start shift as {selectedPersona!.name}
          </Button>
          <Button
            variant="ghost"
            className="w-full text-muted-foreground text-sm underline"
            onClick={() => setDetailOpen(selected)}
          >
            How does {selectedPersona!.name} play?
          </Button>
        </div>
      )}

      {detailOpen && (
        <DetailSheet
          persona={PERSONAS.find((p) => p.id === detailOpen)!}
          onClose={() => setDetailOpen(null)}
        />
      )}
    </div>
  );
}

// ─── Persona Card ─────────────────────────────────────────────────────────────

function PersonaCard({
  persona,
  isSelected,
  onClick,
}: {
  persona: Persona;
  isSelected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className={cn(
        "flex items-start gap-4 text-left rounded-xl p-4 w-full cursor-pointer",
        "bg-card text-card-foreground border-2 transition-all duration-150",
        "relative overflow-hidden",
        isSelected
          ? "border-current shadow-[0_0_0_2px_currentColor]"
          : "border-transparent hover:border-border"
      )}
      style={{ color: isSelected ? persona.color : undefined }}
      onClick={onClick}
      aria-pressed={isSelected}
    >
      {/* Avatar */}
      <div
        className="w-13 h-13 rounded-xl shrink-0 flex items-center justify-center"
        style={{ backgroundColor: persona.color, width: 52, height: 52 }}
        aria-hidden
      >
        <span className="text-2xl font-bold text-white">{persona.name[0]}</span>
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5 flex-wrap">
          <span className="text-lg font-bold text-foreground">{persona.name}</span>
          <Badge
            variant="outline"
            className="text-[0.65rem] uppercase tracking-wider border-current"
            style={{ color: persona.color, borderColor: persona.color + "55" }}
          >
            {persona.trait}
          </Badge>
        </div>
        <div className="flex gap-2 items-baseline mb-1.5">
          <span className="text-sm text-muted-foreground">{persona.role}</span>
          <span className="text-xs text-muted-foreground/60">{experienceLabel(persona.experience_years)}</span>
        </div>
        <p className="text-sm text-muted-foreground m-0 leading-relaxed">{persona.flavor_text}</p>
      </div>

      {/* Selection indicator bar */}
      {isSelected && (
        <div
          className="absolute left-0 top-0 bottom-0 w-1 rounded-l-xl"
          style={{ backgroundColor: persona.color }}
          aria-hidden
        />
      )}
    </button>
  );
}

// ─── Detail Sheet ─────────────────────────────────────────────────────────────

function DetailSheet({
  persona,
  onClose,
}: {
  persona: Persona;
  onClose: () => void;
}) {
  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent showClose={false}>
        <div className="h-1 rounded-t-2xl" style={{ backgroundColor: persona.color }} />

        <SheetHeader>
          <div className="flex items-start justify-between">
            <div>
              <SheetTitle className="text-xl">{persona.name}</SheetTitle>
              <SheetDescription>
                {persona.role} &mdash; {experienceLabel(persona.experience_years)} experience
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <div className="px-5 py-2 flex flex-col gap-4">
          <section>
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
              How this persona plays
            </h3>
            <p className="text-sm text-foreground leading-relaxed">{persona.difficulty_profile}</p>
          </section>
          <section>
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
              What you&rsquo;ll learn
            </h3>
            <p className="text-sm text-foreground leading-relaxed">{persona.teaching_focus}</p>
          </section>
        </div>

        <SheetFooter>
          <Button
            variant="ghost"
            className="font-bold"
            style={{ color: persona.color }}
            onClick={onClose}
          >
            Got it
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
