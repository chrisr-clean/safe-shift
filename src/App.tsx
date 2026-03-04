/**
 * App.tsx — SafeShift
 *
 * Top-level game state router. Drives the game loop:
 *   persona_select → shift → report
 *
 * See docs/game-design.md for the full loop design.
 */

import { useState } from "react";
import PersonaSelect, { type Persona } from "./components/PersonaSelect";

type Screen = "persona_select" | "shift" | "report";

export default function App() {
  const [screen, setScreen] = useState<Screen>("persona_select");
  const [persona, setPersona] = useState<Persona | null>(null);

  function handlePersonaSelected(p: Persona) {
    setPersona(p);
    setScreen("shift");
  }

  if (screen === "persona_select") {
    return <PersonaSelect onSelect={handlePersonaSelected} />;
  }

  // Shift and report screens are placeholders until built
  return (
    <main style={styles.placeholder}>
      <p style={styles.label}>Playing as</p>
      <h2 style={{ ...styles.name, color: personaColor(persona!.id) }}>
        {persona!.name}
      </h2>
      <p style={styles.role}>{persona!.role}</p>
      <p style={styles.coming}>Shift screen coming next.</p>
      <button style={styles.back} onClick={() => setScreen("persona_select")}>
        ← Change persona
      </button>
    </main>
  );
}

function personaColor(id: string): string {
  return { maya: "#6BA3BE", darnell: "#E8A838", carmen: "#C85250" }[id] ?? "#fff";
}

const styles: Record<string, React.CSSProperties> = {
  placeholder: {
    minHeight: "100vh",
    backgroundColor: "#111827",
    color: "#e8e8e8",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "0.5rem",
    padding: "2rem",
  },
  label: {
    margin: 0,
    fontSize: "0.85rem",
    color: "#888",
    textTransform: "uppercase",
    letterSpacing: "0.08em",
  },
  name: {
    margin: 0,
    fontSize: "2.5rem",
    fontWeight: 700,
  },
  role: {
    margin: 0,
    color: "#aaa",
    fontSize: "1rem",
  },
  coming: {
    margin: "1.5rem 0 0",
    color: "#E8A838",
    fontSize: "1rem",
  },
  back: {
    marginTop: "1rem",
    backgroundColor: "transparent",
    border: "none",
    color: "#6BA3BE",
    fontSize: "0.9rem",
    cursor: "pointer",
    textDecoration: "underline",
    padding: 0,
  },
};
