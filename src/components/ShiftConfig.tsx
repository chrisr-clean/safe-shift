/**
 * ShiftConfig.tsx — SafeShift
 *
 * Lets the player set how long they want to play and how many alerts to face.
 * The game always simulates a full 8-hour shift — the duration setting controls
 * how much real time that 8 hours is compressed into.
 *
 * Sits between persona select and the shift screen.
 */

import { useState } from "react";
import type { Persona } from "./PersonaSelect";
import { useOrientation } from "../hooks/useOrientation";
import { useTheme } from "../hooks/useTheme";
import { Button } from "./ui/button";
import { cn } from "../lib/utils";

export interface ShiftSettings {
  durationMs:    number;
  maxAlerts:     number;
  durationLabel: string;
  densityLabel:  string;
}

const DURATION_OPTIONS = [
  { label: "2 min",  durationMs:  2 * 60 * 1000, description: "Quick run — 8 hours in 2 minutes" },
  { label: "5 min",  durationMs:  5 * 60 * 1000, description: "Short shift — good for learning"  },
  { label: "10 min", durationMs: 10 * 60 * 1000, description: "Standard — enough time to cascade" },
  { label: "15 min", durationMs: 15 * 60 * 1000, description: "Full shift — maximum pressure"     },
] as const;

const DENSITY_OPTIONS = [
  { label: "Light",  maxAlerts:  5, description: "Fewer alerts, more time to think"        },
  { label: "Normal", maxAlerts:  9, description: "Realistic workload"                       },
  { label: "Busy",   maxAlerts: 14, description: "Full alert load — overlapping problems"   },
] as const;

const PERSONA_HEX: Record<string, string> = {
  maya:    "#6BA3BE",
  darnell: "#E8A838",
  carmen:  "#C85250",
};

interface Props {
  persona: Persona;
  onStart: (config: ShiftSettings) => void;
  onBack: () => void;
}

export default function ShiftSettings({ persona, onStart, onBack }: Props) {
  const { isLandscape }           = useOrientation();
  const { isDark, toggle }        = useTheme();
  const [durationIdx, setDurationIdx] = useState(2); // default: 10 min
  const [densityIdx,  setDensityIdx]  = useState(1); // default: Normal

  const personaHex = PERSONA_HEX[persona.id] ?? "#fff";

  function handleStart() {
    const dur = DURATION_OPTIONS[durationIdx];
    const den = DENSITY_OPTIONS[densityIdx];
    onStart({
      durationMs:    dur.durationMs,
      maxAlerts:     den.maxAlerts,
      durationLabel: dur.label,
      densityLabel:  den.label,
    });
  }

  return (
    <div
      className="min-h-screen flex flex-col pb-24 font-sans"
      style={{
        backgroundColor: "hsl(var(--background))",
        color:           "hsl(var(--foreground))",
        maxWidth:        isLandscape ? 600 : 480,
        margin:          "0 auto",
        padding:         "1.25rem 1rem",
        boxSizing:       "border-box",
      }}
    >
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <header className="mb-7">
        <div className="flex items-center justify-between mb-4">
          <Button variant="ghost" size="sm" className="px-1 -ml-1" onClick={onBack} aria-label="Back">
            ← Back
          </Button>
          <button
            className="text-base px-2 py-1 rounded"
            style={{ color: "hsl(var(--muted-foreground))", background: "none", border: "none", cursor: "pointer" }}
            onClick={toggle}
            aria-label="Toggle theme"
          >
            {isDark ? "☀" : "☾"}
          </button>
        </div>

        <p className="text-sm mb-1" style={{ color: "hsl(var(--muted-foreground))" }}>
          Playing as{" "}
          <span className="font-semibold" style={{ color: personaHex }}>
            {persona.name}
          </span>
        </p>
        <h1 className="text-2xl font-bold mb-1.5">Set up your shift</h1>
        <p className="text-sm leading-relaxed" style={{ color: "hsl(var(--muted-foreground))" }}>
          You&rsquo;re simulating a full 8-hour shift. Choose how long to play and how busy it gets.
        </p>
      </header>

      {/* ── Duration ────────────────────────────────────────────────────── */}
      <section className="mb-7">
        <SectionLabel>How long?</SectionLabel>
        <div
          className="grid gap-2"
          style={{ gridTemplateColumns: isLandscape ? "repeat(4, 1fr)" : "1fr 1fr" }}
        >
          {DURATION_OPTIONS.map((opt, i) => (
            <OptionCard
              key={opt.label}
              selected={i === durationIdx}
              personaHex={personaHex}
              onClick={() => setDurationIdx(i)}
              aria-pressed={i === durationIdx}
            >
              <span className="block text-lg font-bold leading-none mb-1">{opt.label}</span>
              <span
                className="block text-xs leading-snug"
                style={{ color: "hsl(var(--muted-foreground))" }}
              >
                {opt.description}
              </span>
            </OptionCard>
          ))}
        </div>
      </section>

      {/* ── Density ─────────────────────────────────────────────────────── */}
      <section className="mb-7">
        <SectionLabel>How busy?</SectionLabel>
        <div className="flex flex-col gap-2">
          {DENSITY_OPTIONS.map((opt, i) => (
            <OptionCard
              key={opt.label}
              selected={i === densityIdx}
              personaHex={personaHex}
              onClick={() => setDensityIdx(i)}
              aria-pressed={i === densityIdx}
              className="flex-row items-center justify-between"
            >
              <div className="flex flex-col gap-1">
                <span className="text-base font-bold leading-none">{opt.label}</span>
                <span className="text-xs" style={{ color: "hsl(var(--muted-foreground))" }}>
                  {opt.description}
                </span>
              </div>
              <AlertDots
                count={opt.maxAlerts}
                max={14}
                color={personaHex}
                active={i === densityIdx}
              />
            </OptionCard>
          ))}
        </div>
      </section>

      {/* ── Footer / Start ──────────────────────────────────────────────── */}
      <div
        className="fixed bottom-0 left-0 right-0 p-4 backdrop-blur-sm"
        style={{
          backgroundColor: "hsl(var(--background) / 0.9)",
          maxWidth:        isLandscape ? 600 : 480,
          margin:          "0 auto",
          boxSizing:       "border-box",
        }}
      >
        <Button
          className="w-full text-base font-bold py-5"
          style={{ backgroundColor: personaHex, color: "#111827" }}
          onClick={handleStart}
        >
          Start shift
        </Button>
      </div>
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2
      className="text-xs font-bold uppercase tracking-widest mb-3"
      style={{ color: "hsl(var(--muted-foreground))" }}
    >
      {children}
    </h2>
  );
}

function OptionCard({
  selected,
  personaHex,
  children,
  className,
  ...props
}: {
  selected: boolean;
  personaHex: string;
  children: React.ReactNode;
  className?: string;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn(
        "rounded-xl p-3 text-left flex flex-col gap-1 cursor-pointer transition-shadow duration-150",
        className
      )}
      style={{
        backgroundColor: "hsl(var(--card))",
        color:           "hsl(var(--card-foreground))",
        border:          `2px solid ${selected ? personaHex : "hsl(var(--border))"}`,
        boxShadow:       selected ? `0 0 0 2px ${personaHex}` : "none",
      }}
      {...props}
    >
      {children}
    </button>
  );
}

function AlertDots({
  count,
  max,
  color,
  active,
}: {
  count: number;
  max: number;
  color: string;
  active: boolean;
}) {
  const filled = Math.round((count / max) * 7);
  return (
    <div className="flex gap-1 flex-shrink-0 ml-3">
      {Array.from({ length: 7 }).map((_, i) => (
        <div
          key={i}
          className="rounded-full transition-colors duration-150"
          style={{
            width:           6,
            height:          6,
            backgroundColor: i < filled
              ? active ? color : "hsl(var(--muted-foreground))"
              : "hsl(var(--border))",
          }}
        />
      ))}
    </div>
  );
}
