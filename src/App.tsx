/**
 * App.tsx — SafeShift
 *
 * Top-level game state router:
 *   persona_select → shift_config → shift → debrief
 */

import { useState, useCallback, useRef } from "react";
import PersonaSelect, { type Persona } from "./components/PersonaSelect";
import ShiftConfigScreen, { type ShiftSettings } from "./components/ShiftConfig";
import ShiftScreen from "./components/ShiftScreen";
import DebriefScreen from "./components/DebriefScreen";
import type { AlertEngineState } from "./game/alertEngine";
import { calculateEndOfShiftReport, type EndOfShiftReport } from "./game/illnessCalculator";

type Screen = "persona_select" | "shift_config" | "shift" | "debrief";

export default function App() {
  const [screen, setScreen]   = useState<Screen>("persona_select");
  const [persona, setPersona] = useState<Persona | null>(null);
  const [config, setConfig]   = useState<ShiftSettings | null>(null);
  const [report, setReport]   = useState<EndOfShiftReport | null>(null);
  const [perfScore, setPerfScore] = useState<number>(100);

  // Stable ref so handleShiftEnd can read config without stale closure
  const configRef = useRef<ShiftSettings | null>(null);

  function handlePersonaSelected(p: Persona) {
    setPersona(p);
    setScreen("shift_config");
  }

  function handleConfigStart(c: ShiftSettings) {
    setConfig(c);
    configRef.current = c;
    setScreen("shift");
  }

  const handleShiftEnd = useCallback((alertState: AlertEngineState, score: number) => {
    const cfg = configRef.current;
    const shiftId = Date.now().toString();
    const fullReport = calculateEndOfShiftReport(
      alertState,
      cfg?.durationMs ?? 15 * 60 * 1000,
      shiftId
    );
    setReport(fullReport);
    setPerfScore(score);
    setScreen("debrief");
  }, []);

  function handlePlayAgain() {
    setScreen("persona_select");
    setPersona(null);
    setConfig(null);
    configRef.current = null;
    setReport(null);
    setPerfScore(100);
  }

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

  if (screen === "debrief" && report && persona && config) {
    return (
      <DebriefScreen
        report={report}
        perfScore={perfScore}
        persona={persona}
        config={config}
        onPlayAgain={handlePlayAgain}
      />
    );
  }

  // Fallback — should not be reached in normal flow
  return null;
}
