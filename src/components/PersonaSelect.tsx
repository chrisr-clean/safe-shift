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
      "More alerts than anyone else — including her workers' mistakes. Can delegate, but workers aren't reliable.",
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
    <div style={{ ...s.screen, maxWidth: isLandscape ? 720 : 480 }}>
      <header style={s.header}>
        <h1 style={s.title}>SafeShift</h1>
        <p style={s.subtitle}>Pick your persona</p>
        <p style={s.hint}>This isn&rsquo;t cosmetic — your persona changes what you see and what you can do.</p>
      </header>

      <div
        style={{
          ...s.cardList,
          display: "grid",
          gridTemplateColumns: isLandscape ? "1fr 1fr" : "1fr",
        }}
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
        <div style={{ ...s.footer, maxWidth: isLandscape ? 720 : 480 }}>
          <button
            style={s.startButton}
            onClick={() => onSelect(selectedPersona!)}
          >
            Start shift as {selectedPersona!.name}
          </button>
          <button
            style={s.detailLink}
            onClick={() => setDetailOpen(selected)}
          >
            How does {selectedPersona!.name} play?
          </button>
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
      style={{
        ...s.card,
        borderColor: isSelected ? persona.color : "transparent",
        boxShadow: isSelected ? `0 0 0 2px ${persona.color}` : "none",
      }}
      onClick={onClick}
      aria-pressed={isSelected}
    >
      {/* Avatar placeholder */}
      <div
        style={{
          ...s.avatar,
          backgroundColor: persona.color,
        }}
        aria-hidden
      >
        <span style={s.avatarInitial}>{persona.name[0]}</span>
      </div>

      <div style={s.cardBody}>
        <div style={s.cardTop}>
          <span style={s.personaName}>{persona.name}</span>
          <span style={{ ...s.traitBadge, backgroundColor: persona.color + "33", color: persona.color }}>
            {persona.trait}
          </span>
        </div>
        <div style={s.roleRow}>
          <span style={s.role}>{persona.role}</span>
          <span style={s.experience}>{experienceLabel(persona.experience_years)}</span>
        </div>
        <p style={s.flavorText}>{persona.flavor_text}</p>
      </div>

      {isSelected && (
        <div style={{ ...s.selectedIndicator, backgroundColor: persona.color }} aria-hidden />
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
    <div style={s.sheetOverlay} onClick={onClose}>
      <div style={s.sheet} onClick={(e) => e.stopPropagation()}>
        <div style={{ ...s.sheetAccent, backgroundColor: persona.color }} />
        <h2 style={s.sheetName}>{persona.name}</h2>
        <p style={s.sheetRole}>
          {persona.role} &mdash; {experienceLabel(persona.experience_years)} experience
        </p>

        <section style={s.sheetSection}>
          <h3 style={s.sheetSectionTitle}>How this persona plays</h3>
          <p style={s.sheetText}>{persona.difficulty_profile}</p>
        </section>

        <section style={s.sheetSection}>
          <h3 style={s.sheetSectionTitle}>What you&rsquo;ll learn</h3>
          <p style={s.sheetText}>{persona.teaching_focus}</p>
        </section>

        <button style={{ ...s.closeButton, color: persona.color }} onClick={onClose}>
          Got it
        </button>
      </div>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s: Record<string, React.CSSProperties> = {
  screen: {
    minHeight: "100vh",
    backgroundColor: "#111827",
    color: "#e8e8e8",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    display: "flex",
    flexDirection: "column",
    padding: "1.5rem 1rem 6rem",
    maxWidth: 480,
    margin: "0 auto",
    boxSizing: "border-box",
  },
  header: {
    marginBottom: "1.5rem",
  },
  title: {
    fontSize: "1.75rem",
    fontWeight: 700,
    margin: "0 0 0.25rem",
    color: "#6BA3BE",
  },
  subtitle: {
    fontSize: "1.2rem",
    fontWeight: 600,
    margin: "0 0 0.5rem",
    color: "#e8e8e8",
  },
  hint: {
    fontSize: "0.85rem",
    color: "#888",
    margin: 0,
  },
  cardList: {
    display: "flex",
    flexDirection: "column",
    gap: "0.75rem",
    flex: 1,
  },
  card: {
    display: "flex",
    alignItems: "flex-start",
    gap: "1rem",
    backgroundColor: "#1f2937",
    border: "2px solid transparent",
    borderRadius: 12,
    padding: "1rem",
    cursor: "pointer",
    textAlign: "left",
    position: "relative",
    overflow: "hidden",
    transition: "border-color 0.15s, box-shadow 0.15s",
    color: "inherit",
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 10,
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitial: {
    fontSize: "1.5rem",
    fontWeight: 700,
    color: "#fff",
  },
  cardBody: {
    flex: 1,
    minWidth: 0,
  },
  cardTop: {
    display: "flex",
    alignItems: "center",
    gap: "0.5rem",
    marginBottom: "0.2rem",
    flexWrap: "wrap",
  },
  personaName: {
    fontSize: "1.1rem",
    fontWeight: 700,
  },
  traitBadge: {
    fontSize: "0.7rem",
    fontWeight: 600,
    padding: "2px 8px",
    borderRadius: 99,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  roleRow: {
    display: "flex",
    gap: "0.5rem",
    alignItems: "baseline",
    marginBottom: "0.4rem",
  },
  role: {
    fontSize: "0.85rem",
    color: "#aaa",
  },
  experience: {
    fontSize: "0.75rem",
    color: "#666",
  },
  flavorText: {
    fontSize: "0.85rem",
    color: "#ccc",
    margin: 0,
    lineHeight: 1.5,
  },
  selectedIndicator: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    borderRadius: "12px 0 0 12px",
  },
  footer: {
    position: "fixed",
    bottom: 0,
    left: 0,
    right: 0,
    padding: "1rem",
    backgroundColor: "#111827ee",
    backdropFilter: "blur(8px)",
    display: "flex",
    flexDirection: "column",
    gap: "0.5rem",
    alignItems: "stretch",
    maxWidth: 480,
    margin: "0 auto",
    boxSizing: "border-box",
  },
  startButton: {
    backgroundColor: "#6BA3BE",
    color: "#111827",
    border: "none",
    borderRadius: 10,
    padding: "0.9rem 1rem",
    fontSize: "1rem",
    fontWeight: 700,
    cursor: "pointer",
    width: "100%",
  },
  detailLink: {
    backgroundColor: "transparent",
    color: "#888",
    border: "none",
    padding: "0.4rem",
    fontSize: "0.85rem",
    cursor: "pointer",
    textDecoration: "underline",
    width: "100%",
  },
  sheetOverlay: {
    position: "fixed",
    inset: 0,
    backgroundColor: "#000000bb",
    display: "flex",
    alignItems: "flex-end",
    zIndex: 100,
  },
  sheet: {
    backgroundColor: "#1f2937",
    borderRadius: "16px 16px 0 0",
    padding: "1.5rem 1.5rem 2.5rem",
    width: "100%",
    maxWidth: 480,
    margin: "0 auto",
    position: "relative",
    overflow: "hidden",
  },
  sheetAccent: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 4,
  },
  sheetName: {
    fontSize: "1.4rem",
    fontWeight: 700,
    margin: "0 0 0.25rem",
  },
  sheetRole: {
    fontSize: "0.9rem",
    color: "#aaa",
    margin: "0 0 1.25rem",
  },
  sheetSection: {
    marginBottom: "1.25rem",
  },
  sheetSectionTitle: {
    fontSize: "0.75rem",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    color: "#888",
    margin: "0 0 0.4rem",
  },
  sheetText: {
    fontSize: "0.9rem",
    color: "#ccc",
    margin: 0,
    lineHeight: 1.6,
  },
  closeButton: {
    backgroundColor: "transparent",
    border: "none",
    fontSize: "1rem",
    fontWeight: 700,
    cursor: "pointer",
    padding: 0,
    marginTop: "0.5rem",
  },
};
