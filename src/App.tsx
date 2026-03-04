/**
 * App.tsx — SafeShift
 *
 * Top-level game state router:
 *   persona_select → shift_config → shift → report
 */

import { useState, useCallback } from "react";
import PersonaSelect, { type Persona } from "./components/PersonaSelect";
import ShiftConfigScreen, { type ShiftSettings } from "./components/ShiftConfig";
import ShiftScreen from "./components/ShiftScreen";
import type { AlertEngineState } from "./game/alertEngine";
import { performanceRating } from "./game/taskEngine";

type Screen = "persona_select" | "shift_config" | "shift" | "report";

export default function App() {
  const [screen, setScreen]       = useState<Screen>("persona_select");
  const [persona, setPersona]     = useState<Persona | null>(null);
  const [config, setConfig]       = useState<ShiftSettings | null>(null);
  const [shiftResult, setShiftResult]   = useState<AlertEngineState | null>(null);
  const [perfScore, setPerfScore]       = useState<number>(100);

  function handlePersonaSelected(p: Persona) {
    setPersona(p);
    setScreen("shift_config");
  }

  function handleConfigStart(c: ShiftSettings) {
    setConfig(c);
    setScreen("shift");
  }

  const handleShiftEnd = useCallback((state: AlertEngineState, score: number) => {
    setShiftResult(state);
    setPerfScore(score);
    setScreen("report");
  }, []);

  if (screen === "persona_select") {
    return <PersonaSelect onSelect={handlePersonaSelected} />;
  }

  if (screen === "shift_config" && persona) {
    return (
      <ShiftConfigScreen
        persona={persona}
        onStart={handleConfigStart}
        onBack={() => setScreen("persona_select")}
      />
    );
  }

  if (screen === "shift" && persona && config) {
    return (
      <ShiftScreen
        persona={persona}
        config={config}
        onShiftEnd={handleShiftEnd}
      />
    );
  }

  // Report screen — placeholder until built
  const personaColor =
    { maya: "#6BA3BE", darnell: "#E8A838", carmen: "#C85250" }[
      persona?.id ?? ""
    ] ?? "#fff";

  const perf = performanceRating(perfScore);

  return (
    <main style={styles.report}>
      <p style={styles.reportLabel}>Shift complete</p>

      {/* Illness count — headline */}
      <h1 style={{ ...styles.illnessCount, color: shiftResult?.total_illness === 0 ? "#6BA3BE" : "#C85250" }}>
        {shiftResult?.total_illness ?? 0}
      </h1>
      <p style={styles.illnessLabel}>
        {shiftResult?.total_illness === 1 ? "person made sick" : "people made sick"}
      </p>

      {/* Job performance — secondary */}
      <div style={styles.perfBlock}>
        <span style={styles.perfDivider}>·</span>
        <span style={{ ...styles.perfRating, color: perf.color }}>{perf.label}</span>
        <span style={styles.perfSub}>on the job</span>
      </div>

      <p style={styles.meta}>
        {config?.durationLabel} · {config?.densityLabel} · {persona?.name}
      </p>
      <p style={styles.coming}>Full debrief coming next.</p>
      <button
        style={{ ...styles.restart, color: personaColor }}
        onClick={() => {
          setScreen("persona_select");
          setPersona(null);
          setConfig(null);
          setShiftResult(null);
          setPerfScore(100);
        }}
      >
        Play again
      </button>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  report: {
    minHeight: "100vh",
    backgroundColor: "#111827",
    color: "#e8e8e8",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "0.4rem",
    padding: "2rem",
    textAlign: "center",
  },
  reportLabel: {
    margin: 0,
    fontSize: "0.8rem",
    color: "#888",
    textTransform: "uppercase",
    letterSpacing: "0.1em",
  },
  illnessCount: {
    margin: "0.25rem 0 0",
    fontSize: "5rem",
    fontWeight: 700,
    lineHeight: 1,
  },
  illnessLabel: {
    margin: 0,
    fontSize: "1.1rem",
    color: "#aaa",
  },
  meta: {
    margin: "0.25rem 0 0",
    fontSize: "0.78rem",
    color: "#555",
  },
  perfBlock: {
    display: "flex",
    alignItems: "baseline",
    gap: "0.4rem",
    marginTop: "0.75rem",
  },
  perfDivider: {
    color: "#444",
    fontSize: "1rem",
  },
  perfRating: {
    fontSize: "1.1rem",
    fontWeight: 700,
  },
  perfSub: {
    fontSize: "0.82rem",
    color: "#888",
  },
  coming: {
    marginTop: "2rem",
    color: "#E8A838",
    fontSize: "0.9rem",
  },
  restart: {
    marginTop: "0.5rem",
    background: "none",
    border: "none",
    fontSize: "0.9rem",
    cursor: "pointer",
    textDecoration: "underline",
    padding: 0,
  },
};
