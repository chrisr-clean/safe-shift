/**
 * ShiftSettings.tsx — SafeShift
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

export interface ShiftSettings {
  durationMs: number;
  maxAlerts: number;
  durationLabel: string;
  densityLabel: string;
}

const DURATION_OPTIONS = [
  {
    label: "2 min",
    durationMs: 2 * 60 * 1000,
    description: "Quick run — 8 hours in 2 minutes",
  },
  {
    label: "5 min",
    durationMs: 5 * 60 * 1000,
    description: "Short shift — good for learning",
  },
  {
    label: "10 min",
    durationMs: 10 * 60 * 1000,
    description: "Standard — enough time to cascade",
  },
  {
    label: "15 min",
    durationMs: 15 * 60 * 1000,
    description: "Full shift — maximum pressure",
  },
] as const;

const DENSITY_OPTIONS = [
  {
    label: "Light",
    maxAlerts: 5,
    description: "Fewer alerts, more time to think",
  },
  {
    label: "Normal",
    maxAlerts: 9,
    description: "Realistic workload",
  },
  {
    label: "Busy",
    maxAlerts: 14,
    description: "Full alert load — overlapping problems",
  },
] as const;

interface Props {
  persona: Persona;
  onStart: (config: ShiftSettings) => void;
  onBack: () => void;
}

export default function ShiftSettings({ persona, onStart, onBack }: Props) {
  const { isLandscape } = useOrientation();
  const [durationIdx, setDurationIdx] = useState(2); // default: 10 min
  const [densityIdx, setDensityIdx]   = useState(1); // default: Normal

  const personaColor =
    { maya: "#6BA3BE", darnell: "#E8A838", carmen: "#C85250" }[persona.id] ?? "#fff";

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
    <div style={{ ...s.screen, maxWidth: isLandscape ? 600 : 480 }}>
      <header style={s.header}>
        <button style={s.backBtn} onClick={onBack} aria-label="Back to persona select">
          ←
        </button>
        <div>
          <p style={s.playing}>
            Playing as{" "}
            <span style={{ color: personaColor }}>{persona.name}</span>
          </p>
          <h1 style={s.title}>Set up your shift</h1>
          <p style={s.subtitle}>
            You&rsquo;re simulating a full 8-hour shift. Choose how long to play
            and how busy it gets.
          </p>
        </div>
      </header>

      {/* Duration */}
      <section style={s.section}>
        <h2 style={s.sectionTitle}>How long?</h2>
        <div style={{ ...s.optionGrid, gridTemplateColumns: isLandscape ? "repeat(4, 1fr)" : "1fr 1fr" }}>
          {DURATION_OPTIONS.map((opt, i) => (
            <button
              key={opt.label}
              style={{
                ...s.optionCard,
                borderColor: i === durationIdx ? personaColor : "transparent",
                boxShadow: i === durationIdx ? `0 0 0 2px ${personaColor}` : "none",
              }}
              onClick={() => setDurationIdx(i)}
              aria-pressed={i === durationIdx}
            >
              <span style={s.optionLabel}>{opt.label}</span>
              <span style={s.optionDesc}>{opt.description}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Density */}
      <section style={s.section}>
        <h2 style={s.sectionTitle}>How busy?</h2>
        <div style={s.densityList}>
          {DENSITY_OPTIONS.map((opt, i) => (
            <button
              key={opt.label}
              style={{
                ...s.densityCard,
                borderColor: i === densityIdx ? personaColor : "transparent",
                boxShadow: i === densityIdx ? `0 0 0 2px ${personaColor}` : "none",
              }}
              onClick={() => setDensityIdx(i)}
              aria-pressed={i === densityIdx}
            >
              <div style={s.densityTop}>
                <span style={s.densityLabel}>{opt.label}</span>
                <AlertDots count={opt.maxAlerts} max={14} color={personaColor} active={i === densityIdx} />
              </div>
              <span style={s.densityDesc}>{opt.description}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Start */}
      <div style={{ ...s.footer, maxWidth: isLandscape ? 600 : 480 }}>
        <button style={{ ...s.startBtn, backgroundColor: personaColor }} onClick={handleStart}>
          Start shift
        </button>
      </div>
    </div>
  );
}

// Visual indicator showing relative alert density as dots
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
  const filled = Math.round((count / max) * 7); // scale to 7 dots for display
  return (
    <div style={{ display: "flex", gap: 3 }}>
      {Array.from({ length: 7 }).map((_, i) => (
        <div
          key={i}
          style={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            backgroundColor: i < filled
              ? (active ? color : "#666")
              : "#333",
            transition: "background-color 0.15s",
          }}
        />
      ))}
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  screen: {
    minHeight: "100vh",
    backgroundColor: "#111827",
    color: "#e8e8e8",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    display: "flex",
    flexDirection: "column",
    padding: "1.25rem 1rem 7rem",
    maxWidth: 480,
    margin: "0 auto",
    boxSizing: "border-box",
  },
  header: {
    marginBottom: "1.75rem",
  },
  backBtn: {
    background: "none",
    border: "none",
    color: "#666",
    fontSize: "1.2rem",
    cursor: "pointer",
    padding: "0 0 0.5rem",
    display: "block",
  },
  playing: {
    margin: "0 0 0.25rem",
    fontSize: "0.82rem",
    color: "#888",
  },
  title: {
    margin: "0 0 0.4rem",
    fontSize: "1.5rem",
    fontWeight: 700,
  },
  subtitle: {
    margin: 0,
    fontSize: "0.85rem",
    color: "#888",
    lineHeight: 1.5,
  },
  section: {
    marginBottom: "1.75rem",
  },
  sectionTitle: {
    fontSize: "0.72rem",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    color: "#888",
    margin: "0 0 0.75rem",
  },
  optionGrid: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "0.5rem",
  },
  optionCard: {
    backgroundColor: "#1f2937",
    border: "2px solid transparent",
    borderRadius: 10,
    padding: "0.75rem",
    cursor: "pointer",
    textAlign: "left",
    display: "flex",
    flexDirection: "column",
    gap: "0.3rem",
    color: "inherit",
  },
  optionLabel: {
    fontSize: "1.1rem",
    fontWeight: 700,
    display: "block",
  },
  optionDesc: {
    fontSize: "0.72rem",
    color: "#aaa",
    lineHeight: 1.4,
    display: "block",
  },
  densityList: {
    display: "flex",
    flexDirection: "column",
    gap: "0.5rem",
  },
  densityCard: {
    backgroundColor: "#1f2937",
    border: "2px solid transparent",
    borderRadius: 10,
    padding: "0.75rem 1rem",
    cursor: "pointer",
    textAlign: "left",
    display: "flex",
    flexDirection: "column",
    gap: "0.4rem",
    color: "inherit",
  },
  densityTop: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },
  densityLabel: {
    fontSize: "0.95rem",
    fontWeight: 700,
  },
  densityDesc: {
    fontSize: "0.78rem",
    color: "#aaa",
  },
  footer: {
    position: "fixed",
    bottom: 0,
    left: 0,
    right: 0,
    padding: "1rem",
    backgroundColor: "#111827ee",
    backdropFilter: "blur(8px)",
    maxWidth: 480,
    margin: "0 auto",
    boxSizing: "border-box",
  },
  startBtn: {
    width: "100%",
    border: "none",
    borderRadius: 10,
    padding: "0.9rem 1rem",
    fontSize: "1rem",
    fontWeight: 700,
    cursor: "pointer",
    color: "#111827",
  },
};
