/**
 * DebriefScreen.tsx — SafeShift
 *
 * End-of-shift report. This is the payoff — the moment the player learns
 * what their decisions actually caused.
 *
 * Sections:
 *   1. Illness count — animated reveal, headline metric
 *   2. Shift summary — alert and task stats
 *   3. Causal chains — each illness traced back to its originating decision
 *   4. What you got right — positive reinforcement
 *   5. Learning points — 2-3 focused educational debrief items with citations
 *   6. Trend — last 5 shifts as a mini bar chart
 *
 * Quality labels (best/acceptable/wrong) are hidden during play.
 * The debrief is where they're revealed.
 *
 * See docs/game-design.md: "Do not display a numerical score. Illness count
 * is the metric."
 */

import { useState, useEffect } from "react";
import type { EndOfShiftReport, CausalChainStep } from "../game/illnessCalculator";
import { performanceRating } from "../game/taskEngine";
import type { Persona } from "./PersonaSelect";
import type { ShiftSettings } from "./ShiftConfig";
import { useOrientation } from "../hooks/useOrientation";

interface Props {
  report: EndOfShiftReport;
  perfScore: number;
  persona: Persona;
  config: ShiftSettings;
  onPlayAgain: () => void;
}

export default function DebriefScreen({
  report,
  perfScore,
  persona,
  config,
  onPlayAgain,
}: Props) {
  const { isLandscape } = useOrientation();
  // Animated count-up for the illness number
  const [displayCount, setDisplayCount] = useState(0);

  useEffect(() => {
    if (report.total_illness === 0) {
      setDisplayCount(0);
      return;
    }
    const target = report.total_illness;
    const duration = 1200; // ms
    const steps = 30;
    const stepMs = duration / steps;
    let current = 0;

    const interval = setInterval(() => {
      current += 1;
      const progress = current / steps;
      // Ease-out: fast start, slow finish
      setDisplayCount(Math.round(target * (1 - Math.pow(1 - progress, 3))));
      if (current >= steps) {
        setDisplayCount(target);
        clearInterval(interval);
      }
    }, stepMs);

    return () => clearInterval(interval);
  }, [report.total_illness]);

  const perf = performanceRating(perfScore);
  const personaColor =
    { maya: "#6BA3BE", darnell: "#E8A838", carmen: "#C85250" }[persona.id] ?? "#fff";

  const illnessColor = report.total_illness === 0 ? "#6BA3BE" : "#C85250";
  const noChainsMessage =
    report.total_illness === 0 && report.causal_chains.length === 0;

  return (
    <div style={{ ...s.screen, maxWidth: isLandscape ? 720 : 480 }}>
      {/* ── 1. Headline ─────────────────────────────────────────────────────── */}
      <section style={s.headline}>
        <p style={s.shiftLabel}>
          {persona.name} · {config.durationLabel} · {config.densityLabel}
        </p>

        <div style={{ ...s.illnessCount, color: illnessColor }}>
          {displayCount}
        </div>
        <p style={s.illnessLabel}>
          {report.total_illness === 1 ? "person made sick" : "people made sick"}
        </p>

        {report.total_illness === 0 && (
          <p style={s.zeroMessage}>
            Clean shift. No foodborne illnesses on your watch.
          </p>
        )}
      </section>

      {/* ── 2. Shift summary ────────────────────────────────────────────────── */}
      <section style={s.section}>
        <h2 style={s.sectionTitle}>Shift summary</h2>
        <div style={s.statGrid}>
          <Stat label="Alerts received" value={report.summary.alerts_received} />
          <Stat label="Resolved"        value={report.summary.alerts_resolved} color="#6BA3BE" />
          <Stat label="Missed"          value={report.summary.alerts_missed}   color={report.summary.alerts_missed > 0 ? "#C85250" : undefined} />
          <Stat label="Job performance" value={perf.label} color={perf.color} small />
        </div>
      </section>

      {/* ── 3. Causal chains ─────────────────────────────────────────────────── */}
      {!noChainsMessage && (
        <section style={s.section}>
          <h2 style={s.sectionTitle}>What went wrong</h2>

          {report.causal_chains.length === 0 ? (
            <p style={s.emptyNote}>No illness-generating chains this shift.</p>
          ) : (
            <div style={s.chains}>
              {report.causal_chains.map((chain) => (
                <div key={chain.root_alert_id} style={s.chain}>
                  <div style={s.chainHeader}>
                    <span style={s.chainTitle}>{chain.root_alert_title}</span>
                    <span style={s.chainIllness}>
                      +{chain.total_illness} {chain.total_illness === 1 ? "person" : "people"}
                    </span>
                  </div>
                  <div style={s.chainSteps}>
                    {chain.steps.map((step, i) => (
                      <ChainStep key={step.alert_id} step={step} index={i} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── 4. What you got right ────────────────────────────────────────────── */}
      {report.successes.length > 0 && (
        <section style={s.section}>
          <h2 style={{ ...s.sectionTitle, color: "#6BA3BE" }}>What you got right</h2>
          <div style={s.successes}>
            {report.successes.map((success) => (
              <div key={success.alert_id} style={s.successItem}>
                <span style={s.successCheck}>✓</span>
                <div>
                  <p style={s.successTitle}>{success.alert_title}</p>
                  <p style={s.successDecision}>{success.decision_made}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── 5. Learning points ───────────────────────────────────────────────── */}
      {report.debrief_points.length > 0 && (
        <section style={s.section}>
          <h2 style={s.sectionTitle}>What to remember</h2>
          <div style={s.debriefPoints}>
            {report.debrief_points.map((point) => (
              <div key={point.educational_tag} style={s.debriefPoint}>
                <p style={s.debriefText}>{point.learning_point}</p>
                <div style={s.debriefMeta}>
                  <span style={s.citation}>{point.citation}</span>
                  <span style={s.servsafe}>ServSafe: {point.servsafe_domain.replace(/_/g, " ")}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── 6. Trend ─────────────────────────────────────────────────────────── */}
      {report.trend.length > 1 && (
        <section style={s.section}>
          <h2 style={s.sectionTitle}>Your last {report.trend.length} shifts</h2>
          <TrendChart trend={report.trend} personaColor={personaColor} />
        </section>
      )}

      {/* ── Play again ───────────────────────────────────────────────────────── */}
      <div style={{ ...s.footer, maxWidth: isLandscape ? 720 : 480 }}>
        <button
          style={{ ...s.playAgainBtn, backgroundColor: personaColor }}
          onClick={onPlayAgain}
        >
          Play again
        </button>
      </div>
    </div>
  );
}

// ─── Chain Step ───────────────────────────────────────────────────────────────

const QUALITY_CONFIG = {
  best:       { label: "Best action",   color: "#6BA3BE", icon: "✓" },
  acceptable: { label: "Acceptable",    color: "#6BA3BE", icon: "◑" },
  deferred:   { label: "Deferred",      color: "#E8A838", icon: "◷" },
  wrong:      { label: "Wrong action",  color: "#C85250", icon: "✗" },
  missed:     { label: "Not resolved",  color: "#C85250", icon: "✕" },
} as const;

function ChainStep({ step, index }: { step: CausalChainStep; index: number }) {
  const quality = step.decision_quality as keyof typeof QUALITY_CONFIG;
  const qConfig = QUALITY_CONFIG[quality] ?? QUALITY_CONFIG.missed;
  const isFirst = index === 0;

  return (
    <div style={{ ...cs.step, marginLeft: isFirst ? 0 : 16 }}>
      <div style={cs.connector}>
        <div style={{ ...cs.dot, backgroundColor: step.illness_contribution > 0 ? "#C85250" : "#374151" }} />
        {step.spawned_cascade && <div style={cs.line} />}
      </div>

      <div style={cs.content}>
        <div style={cs.stepHeader}>
          <span style={cs.alertName}>{step.alert_title}</span>
          <span style={{ ...cs.severity, textTransform: "capitalize" }}>
            {step.severity}
          </span>
        </div>

        {step.decision_made ? (
          <p style={{ ...cs.decision, color: qConfig.color }}>
            <span style={cs.qualityIcon} aria-hidden>{qConfig.icon}</span>
            {qConfig.label} — {step.decision_made}
          </p>
        ) : (
          <p style={{ ...cs.decision, color: "#C85250" }}>
            <span style={cs.qualityIcon} aria-hidden>✕</span>
            Not resolved before consequence fired
          </p>
        )}

        {step.illness_contribution > 0 && (
          <p style={cs.illnessNote}>
            +{step.illness_contribution} {step.illness_contribution === 1 ? "person" : "people"} made sick
          </p>
        )}
      </div>
    </div>
  );
}

// ─── Trend Chart ──────────────────────────────────────────────────────────────

function TrendChart({
  trend,
  personaColor,
}: {
  trend: EndOfShiftReport["trend"];
  personaColor: string;
}) {
  const maxIllness = Math.max(...trend.map((t) => t.total_illness), 1);
  const isLatest = (i: number) => i === trend.length - 1;

  return (
    <div style={tc.chart}>
      {trend.map((entry, i) => {
        const heightPct = Math.max(4, (entry.total_illness / maxIllness) * 100);
        return (
          <div key={entry.shift_id} style={tc.bar}>
            <span style={tc.barCount}>{entry.total_illness}</span>
            <div
              style={{
                ...tc.barFill,
                height: `${heightPct}%`,
                backgroundColor: isLatest(i) ? personaColor : "#374151",
              }}
            />
            <span style={tc.barLabel}>{entry.persona_id[0].toUpperCase()}</span>
          </div>
        );
      })}
    </div>
  );
}

// ─── Stat ─────────────────────────────────────────────────────────────────────

function Stat({
  label,
  value,
  color,
  small,
}: {
  label: string;
  value: string | number;
  color?: string;
  small?: boolean;
}) {
  return (
    <div style={st.stat}>
      <span style={{ ...st.value, color: color ?? "#e8e8e8", fontSize: small ? "0.95rem" : "1.6rem" }}>
        {value}
      </span>
      <span style={st.label}>{label}</span>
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
    maxWidth: 480,
    margin: "0 auto",
    paddingBottom: "6rem",
  },
  headline: {
    textAlign: "center",
    padding: "2.5rem 1.5rem 1.5rem",
    borderBottom: "1px solid #1f2937",
  },
  shiftLabel: {
    margin: "0 0 1rem",
    fontSize: "0.75rem",
    color: "#555",
    textTransform: "uppercase",
    letterSpacing: "0.08em",
  },
  illnessCount: {
    fontSize: "5rem",
    fontWeight: 800,
    lineHeight: 1,
    margin: "0 0 0.25rem",
    fontVariantNumeric: "tabular-nums",
    transition: "color 0.3s",
  },
  illnessLabel: {
    margin: 0,
    fontSize: "1.1rem",
    color: "#aaa",
  },
  zeroMessage: {
    marginTop: "0.75rem",
    fontSize: "0.9rem",
    color: "#6BA3BE",
    fontStyle: "italic",
  },
  section: {
    padding: "1.25rem 1.25rem 0.5rem",
    borderBottom: "1px solid #1f2937",
  },
  sectionTitle: {
    margin: "0 0 0.9rem",
    fontSize: "0.72rem",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    color: "#888",
  },
  statGrid: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "1rem 0.75rem",
    marginBottom: "0.75rem",
  },
  chains: {
    display: "flex",
    flexDirection: "column",
    gap: "1rem",
  },
  chain: {
    backgroundColor: "#1a1f2e",
    borderRadius: 10,
    padding: "0.85rem 1rem",
    border: "1px solid #1f2937",
  },
  chainHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: "0.75rem",
  },
  chainTitle: {
    fontWeight: 700,
    fontSize: "0.9rem",
  },
  chainIllness: {
    fontSize: "0.78rem",
    color: "#C85250",
    fontWeight: 700,
  },
  chainSteps: {
    display: "flex",
    flexDirection: "column",
    gap: "0.5rem",
  },
  emptyNote: {
    color: "#555",
    fontSize: "0.85rem",
    fontStyle: "italic",
    margin: 0,
  },
  successes: {
    display: "flex",
    flexDirection: "column",
    gap: "0.65rem",
  },
  successItem: {
    display: "flex",
    gap: "0.75rem",
    alignItems: "flex-start",
  },
  successCheck: {
    color: "#6BA3BE",
    fontWeight: 700,
    fontSize: "1rem",
    flexShrink: 0,
    marginTop: "0.1rem",
  },
  successTitle: {
    margin: "0 0 0.15rem",
    fontSize: "0.88rem",
    fontWeight: 600,
  },
  successDecision: {
    margin: 0,
    fontSize: "0.78rem",
    color: "#888",
    lineHeight: 1.4,
  },
  debriefPoints: {
    display: "flex",
    flexDirection: "column",
    gap: "1rem",
  },
  debriefPoint: {
    borderLeft: "3px solid #374151",
    paddingLeft: "0.85rem",
  },
  debriefText: {
    margin: "0 0 0.5rem",
    fontSize: "0.88rem",
    lineHeight: 1.6,
    color: "#d1d5db",
  },
  debriefMeta: {
    display: "flex",
    flexDirection: "column",
    gap: "0.2rem",
  },
  citation: {
    fontSize: "0.72rem",
    color: "#6BA3BE",
    lineHeight: 1.4,
  },
  servsafe: {
    fontSize: "0.68rem",
    color: "#555",
    textTransform: "capitalize",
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
  playAgainBtn: {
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

const cs: Record<string, React.CSSProperties> = {
  step: {
    display: "flex",
    gap: "0.6rem",
    position: "relative",
  },
  connector: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    flexShrink: 0,
    width: 12,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: "50%",
    flexShrink: 0,
    marginTop: 4,
  },
  line: {
    width: 2,
    flex: 1,
    backgroundColor: "#374151",
    marginTop: 3,
    minHeight: 16,
  },
  content: {
    flex: 1,
    paddingBottom: "0.4rem",
  },
  stepHeader: {
    display: "flex",
    alignItems: "baseline",
    gap: "0.5rem",
    marginBottom: "0.2rem",
  },
  alertName: {
    fontSize: "0.85rem",
    fontWeight: 600,
  },
  severity: {
    fontSize: "0.68rem",
    color: "#555",
  },
  decision: {
    margin: "0 0 0.2rem",
    fontSize: "0.78rem",
    lineHeight: 1.45,
    display: "flex",
    gap: "0.3rem",
  },
  qualityIcon: {
    flexShrink: 0,
  },
  illnessNote: {
    margin: 0,
    fontSize: "0.72rem",
    color: "#C85250",
    fontWeight: 600,
  },
};

const tc: Record<string, React.CSSProperties> = {
  chart: {
    display: "flex",
    alignItems: "flex-end",
    gap: "0.5rem",
    height: 80,
    padding: "0.5rem 0",
  },
  bar: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: "0.25rem",
    height: "100%",
  },
  barCount: {
    fontSize: "0.65rem",
    color: "#888",
    fontVariantNumeric: "tabular-nums",
  },
  barFill: {
    width: "100%",
    borderRadius: "4px 4px 0 0",
    transition: "height 0.3s",
    minHeight: 4,
  },
  barLabel: {
    fontSize: "0.65rem",
    color: "#555",
  },
};

const st: Record<string, React.CSSProperties> = {
  stat: {
    display: "flex",
    flexDirection: "column",
    gap: "0.15rem",
  },
  value: {
    fontWeight: 700,
    fontVariantNumeric: "tabular-nums",
    lineHeight: 1,
  },
  label: {
    fontSize: "0.72rem",
    color: "#666",
    lineHeight: 1.3,
  },
};
