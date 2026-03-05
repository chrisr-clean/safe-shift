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

import { useMemo } from "react";
import type { ActiveAlert, ResolutionOption } from "../game/alertEngine";
import type { Persona } from "./PersonaSelect";
import { useOrientation } from "../hooks/useOrientation";

const SEVERITY_COLOR = {
  critical: "#C85250",
  medium:   "#E8A838",
  low:      "#6BA3BE",
} as const;

interface Props {
  alert: ActiveAlert;
  persona: Persona;
  onDecide: (alertId: string, optionId: string) => void;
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

export default function DecisionSheet({ alert, persona, onDecide, onClose }: Props) {
  const { isLandscape } = useOrientation();
  const { definition } = alert;

  // Filter by persona, then shuffle on open. useMemo so they don't re-shuffle on re-render.
  const shuffledOptions = useMemo(
    () =>
      [...filterOptionsForPersona(definition.resolution_options, alert, persona)].sort(
        () => Math.random() - 0.5
      ),
    [definition.alert_id, persona.id] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const color = SEVERITY_COLOR[definition.severity];

  function handleOption(optionId: string) {
    onDecide(definition.alert_id, optionId);
  }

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
        {/* Severity accent bar */}
        <div style={{ ...s.accent, backgroundColor: color }} />

        {/* Header */}
        <div style={s.header}>
          <div>
            <span style={{ ...s.severityLabel, color }}>{definition.severity.toUpperCase()}</span>
            <h2 style={s.title}>{definition.title}</h2>
          </div>
          <button style={s.closeBtn} onClick={onClose} aria-label="Close">✕</button>
        </div>

        {/* Alert description */}
        <p style={s.description}>{definition.description}</p>

        <p style={s.prompt}>What do you do?</p>

        {/* Decision options */}
        <div style={s.options}>
          {shuffledOptions.map((option) => (
            <button
              key={option.option_id}
              style={s.option}
              onClick={() => handleOption(option.option_id)}
            >
              {option.label}
            </button>
          ))}
        </div>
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
    backgroundColor: "#1f2937",
    borderRadius: "16px 16px 0 0",
    padding: "0 1.25rem 2.5rem",
    width: "100%",
    maxWidth: 480,
    margin: "0 auto",
    position: "relative",
    overflow: "hidden",
    maxHeight: "80vh",
    overflowY: "auto",
  },
  accent: {
    height: 4,
    marginLeft: -20,
    marginRight: -20,
    marginBottom: "1rem",
    position: "sticky",
    top: 0,
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: "0.75rem",
  },
  severityLabel: {
    fontSize: "0.65rem",
    fontWeight: 700,
    letterSpacing: "0.08em",
    display: "block",
    marginBottom: "0.2rem",
  },
  title: {
    margin: 0,
    fontSize: "1.15rem",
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
    margin: "0 0 1rem",
    fontSize: "0.9rem",
    color: "#ccc",
    lineHeight: 1.55,
    fontFamily: "'Segoe UI', system-ui, sans-serif",
  },
  prompt: {
    margin: "0 0 0.65rem",
    fontSize: "0.8rem",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.07em",
    color: "#888",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
  },
  options: {
    display: "flex",
    flexDirection: "column",
    gap: "0.6rem",
  },
  option: {
    backgroundColor: "#111827",
    border: "1px solid #374151",
    borderRadius: 10,
    padding: "0.85rem 1rem",
    color: "#e8e8e8",
    fontSize: "0.9rem",
    cursor: "pointer",
    textAlign: "left",
    lineHeight: 1.45,
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    width: "100%",
  },
};
