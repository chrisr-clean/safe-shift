/**
 * DebriefScreen.tsx — SafeShift
 *
 * End-of-shift report. This is the payoff — the moment the player learns
 * what their decisions actually caused.
 *
 * Sections:
 *   1. Illness count — animated reveal, headline metric
 *   2. Shift summary — shadcn Card stat tiles (2 × 2 grid)
 *   3. Causal chains — quality-coded timeline steps
 *   4. What you got right — positive reinforcement
 *   5. Learning points — Callout components with left-border accents
 *   6. Trend — recharts BarChart (last 5 shifts)
 *
 * Quality labels (best/acceptable/wrong) are hidden during play.
 * The debrief is where they're revealed.
 *
 * See docs/game-design.md: "Do not display a numerical score. Illness count
 * is the metric."
 *
 * Colors: structural via CSS variables (theme-responsive).
 *         semantic via colors.ts system (accent hues preserved in both modes).
 */

import { useState, useEffect } from "react";
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import type { EndOfShiftReport, CausalChainStep } from "../game/illnessCalculator";
import { performanceRating } from "../game/taskEngine";
import type { Persona } from "./PersonaSelect";
import type { ShiftSettings } from "./ShiftConfig";
import { useOrientation } from "../hooks/useOrientation";
import { useTheme } from "../hooks/useTheme";
import {
  getSeverityScale,
  TASK_SCALE,
  toHsl,
  type ColorMode,
} from "../lib/colors";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Callout, CalloutBody, CalloutMeta } from "./ui/callout";
import { Button } from "./ui/button";
import { cn } from "../lib/utils";

interface Props {
  report: EndOfShiftReport;
  perfScore: number;
  persona: Persona;
  config: ShiftSettings;
  onPlayAgain: () => void;
}

// Persona accent hex — kept for recharts SVG fills (CSS vars don't resolve in SVG attributes)
const PERSONA_HEX: Record<string, string> = {
  maya:    "#6BA3BE",
  darnell: "#E8A838",
  carmen:  "#C85250",
};

const QUALITY_CONFIG = {
  best:       { label: "Best action",  icon: "✓", variant: "success"     },
  acceptable: { label: "Acceptable",   icon: "◑", variant: "success"     },
  deferred:   { label: "Deferred",     icon: "◷", variant: "warning"     },
  wrong:      { label: "Wrong action", icon: "✗", variant: "destructive" },
  missed:     { label: "Not resolved", icon: "✕", variant: "destructive" },
} as const;

export default function DebriefScreen({
  report,
  perfScore,
  persona,
  config,
  onPlayAgain,
}: Props) {
  const { isLandscape }   = useOrientation();
  const { isDark, toggle } = useTheme();
  const mode: ColorMode   = isDark ? "dark" : "light";

  const [displayCount, setDisplayCount] = useState(0);

  useEffect(() => {
    if (report.total_illness === 0) { setDisplayCount(0); return; }
    const target   = report.total_illness;
    const duration = 1200;
    const steps    = 30;
    const stepMs   = duration / steps;
    let current    = 0;
    const interval = setInterval(() => {
      current += 1;
      const progress = current / steps;
      setDisplayCount(Math.round(target * (1 - Math.pow(1 - progress, 3))));
      if (current >= steps) { setDisplayCount(target); clearInterval(interval); }
    }, stepMs);
    return () => clearInterval(interval);
  }, [report.total_illness]);

  const perf         = performanceRating(perfScore);
  const personaHex   = PERSONA_HEX[persona.id] ?? "#fff";
  const noChainsMsg  = report.total_illness === 0 && report.causal_chains.length === 0;

  // Illness count color: use color system (success = green = 0 ill, danger = red = any ill)
  const illnessScale = report.total_illness === 0
    ? TASK_SCALE[mode]
    : getSeverityScale("critical", mode);
  const illnessColor = toHsl(illnessScale.accent);

  const maxWidth = isLandscape ? 720 : 480;

  return (
    <div
      className="min-h-screen pb-24 font-sans"
      style={{
        backgroundColor: "hsl(var(--background))",
        color:           "hsl(var(--foreground))",
        maxWidth,
        margin:          "0 auto",
      }}
    >
      {/* ── 1. Headline ─────────────────────────────────────────────────── */}
      <section
        className="text-center px-6 pt-6 pb-6"
        style={{ borderBottom: "1px solid hsl(var(--border))" }}
      >
        <div className="flex justify-end mb-2">
          <button
            className="text-base px-2 py-1 rounded"
            style={{ color: "hsl(var(--muted-foreground))", background: "none", border: "none", cursor: "pointer" }}
            onClick={toggle}
            aria-label="Toggle theme"
          >
            {isDark ? "☀" : "☾"}
          </button>
        </div>
        <p
          className="text-xs font-semibold uppercase tracking-widest mb-4"
          style={{ color: "hsl(var(--muted-foreground))" }}
        >
          {persona.name} · {config.durationLabel} · {config.densityLabel}
        </p>

        <div
          className="text-8xl font-extrabold leading-none mb-1 tabular-nums transition-colors duration-300"
          style={{ color: illnessColor }}
        >
          {displayCount}
        </div>
        <p className="text-lg" style={{ color: "hsl(var(--muted-foreground))" }}>
          {report.total_illness === 1 ? "person made sick" : "people made sick"}
        </p>

        {report.total_illness === 0 && (
          <p
            className="mt-3 text-sm italic"
            style={{ color: toHsl(TASK_SCALE[mode].accent) }}
          >
            Clean shift. No foodborne illnesses on your watch.
          </p>
        )}
      </section>

      {/* ── 2. Shift summary ─────────────────────────────────────────────── */}
      <section
        className="px-5 py-5"
        style={{ borderBottom: "1px solid hsl(var(--border))" }}
      >
        <SectionTitle>Shift summary</SectionTitle>
        <div className="grid grid-cols-2 gap-3">
          <StatCard label="Alerts received" value={report.summary.alerts_received} />
          <StatCard
            label="Resolved"
            value={report.summary.alerts_resolved}
            valueColor={toHsl(TASK_SCALE[mode].accent)}
          />
          <StatCard
            label="Missed"
            value={report.summary.alerts_missed}
            valueColor={
              report.summary.alerts_missed > 0
                ? toHsl(getSeverityScale("critical", mode).accent)
                : undefined
            }
          />
          <StatCard
            label="Job performance"
            value={perf.label}
            valueColor={perf.cssColor}
            small
          />
        </div>
      </section>

      {/* ── 3. Causal chains ─────────────────────────────────────────────── */}
      {!noChainsMsg && (
        <section
          className="px-5 py-5"
          style={{ borderBottom: "1px solid hsl(var(--border))" }}
        >
          <SectionTitle>What went wrong</SectionTitle>

          {report.causal_chains.length === 0 ? (
            <p className="text-sm italic" style={{ color: "hsl(var(--muted-foreground))" }}>
              No illness-generating chains this shift.
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              {report.causal_chains.map((chain) => (
                <Card key={chain.root_alert_id}>
                  <CardHeader className="pb-2">
                    <div className="flex justify-between items-baseline">
                      <CardTitle className="text-sm">{chain.root_alert_title}</CardTitle>
                      <span
                        className="text-xs font-bold"
                        style={{ color: toHsl(getSeverityScale("critical", mode).accent) }}
                      >
                        +{chain.total_illness} {chain.total_illness === 1 ? "person" : "people"}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex flex-col gap-2">
                      {chain.steps.map((step, i) => (
                        <ChainStep key={step.alert_id} step={step} index={i} mode={mode} />
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── 4. What you got right ────────────────────────────────────────── */}
      {report.successes.length > 0 && (
        <section
          className="px-5 py-5"
          style={{ borderBottom: "1px solid hsl(var(--border))" }}
        >
          <SectionTitle style={{ color: toHsl(TASK_SCALE[mode].accent) }}>
            What you got right
          </SectionTitle>
          <div className="flex flex-col gap-3">
            {report.successes.map((success) => (
              <div key={success.alert_id} className="flex gap-3 items-start">
                <span
                  className="font-bold text-base flex-shrink-0 mt-0.5"
                  style={{ color: toHsl(TASK_SCALE[mode].accent) }}
                >
                  ✓
                </span>
                <div>
                  <p className="text-sm font-semibold mb-0.5">{success.alert_title}</p>
                  <p
                    className="text-xs leading-snug"
                    style={{ color: "hsl(var(--muted-foreground))" }}
                  >
                    {success.decision_made}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── 5. Learning points ───────────────────────────────────────────── */}
      {report.debrief_points.length > 0 && (
        <section
          className="px-5 py-5"
          style={{ borderBottom: "1px solid hsl(var(--border))" }}
        >
          <SectionTitle>What to remember</SectionTitle>
          <div className="flex flex-col gap-3">
            {report.debrief_points.map((point) => (
              <Callout key={point.educational_tag} variant="info">
                <CalloutBody className="text-sm mb-2">{point.learning_point}</CalloutBody>
                <CalloutMeta>
                  <span
                    className="text-xs leading-snug"
                    style={{ color: toHsl(TASK_SCALE[mode].accent) }}
                  >
                    {point.citation}
                  </span>
                  <span
                    className="text-xs capitalize"
                    style={{ color: "hsl(var(--muted-foreground))" }}
                  >
                    ServSafe: {point.servsafe_domain.replace(/_/g, " ")}
                  </span>
                </CalloutMeta>
              </Callout>
            ))}
          </div>
        </section>
      )}

      {/* ── 6. Trend ─────────────────────────────────────────────────────── */}
      {report.trend.length > 1 && (
        <section className="px-5 py-5">
          <SectionTitle>Your last {report.trend.length} shifts</SectionTitle>
          <TrendChart trend={report.trend} personaHex={personaHex} isDark={isDark} />
        </section>
      )}

      {/* ── Play again ───────────────────────────────────────────────────── */}
      <div
        className="fixed bottom-0 left-0 right-0 p-4 backdrop-blur-sm"
        style={{
          backgroundColor: "hsl(var(--background) / 0.9)",
          maxWidth,
          margin:          "0 auto",
          boxSizing:       "border-box",
        }}
      >
        <Button
          className="w-full text-base font-bold py-5"
          style={{ backgroundColor: personaHex, color: "#111827" }}
          onClick={onPlayAgain}
        >
          Play again
        </Button>
      </div>
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionTitle({
  children,
  style,
  className,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
  className?: string;
}) {
  return (
    <h2
      className={cn(
        "mb-3 text-xs font-bold uppercase tracking-widest",
        className
      )}
      style={{ color: "hsl(var(--muted-foreground))", ...style }}
    >
      {children}
    </h2>
  );
}

function StatCard({
  label,
  value,
  valueColor,
  small,
}: {
  label: string;
  value: string | number;
  valueColor?: string;
  small?: boolean;
}) {
  return (
    <Card>
      <CardContent className="pt-4">
        <p
          className={cn(
            "font-bold tabular-nums leading-none mb-1",
            small ? "text-base" : "text-3xl"
          )}
          style={{ color: valueColor ?? "hsl(var(--foreground))" }}
        >
          {value}
        </p>
        <p className="text-xs" style={{ color: "hsl(var(--muted-foreground))" }}>
          {label}
        </p>
      </CardContent>
    </Card>
  );
}

function ChainStep({
  step,
  index,
  mode,
}: {
  step: CausalChainStep;
  index: number;
  mode: ColorMode;
}) {
  const quality  = step.decision_quality as keyof typeof QUALITY_CONFIG;
  const qConfig  = QUALITY_CONFIG[quality] ?? QUALITY_CONFIG.missed;
  const isFirst  = index === 0;
  const dangerColor = toHsl(getSeverityScale("critical", mode).accent);

  // Badge variant needs to be one of the shadcn variants
  const badgeVariant = qConfig.variant as "success" | "warning" | "destructive";

  return (
    <div className="flex gap-2.5" style={{ marginLeft: isFirst ? 0 : 16 }}>
      {/* Timeline connector */}
      <div className="flex flex-col items-center flex-shrink-0 w-3">
        <div
          className="w-2.5 h-2.5 rounded-full flex-shrink-0 mt-1"
          style={{
            backgroundColor: step.illness_contribution > 0
              ? dangerColor
              : "hsl(var(--border))",
          }}
        />
        {step.spawned_cascade && (
          <div
            className="w-0.5 flex-1 mt-1 min-h-4"
            style={{ backgroundColor: "hsl(var(--border))" }}
          />
        )}
      </div>

      {/* Content */}
      <div className="flex-1 pb-1.5">
        <div className="flex items-baseline gap-2 mb-1">
          <span className="text-sm font-semibold">{step.alert_title}</span>
          <span
            className="text-xs capitalize"
            style={{ color: "hsl(var(--muted-foreground))" }}
          >
            {step.severity}
          </span>
        </div>

        {step.decision_made ? (
          <div className="flex items-start gap-1.5 mb-1">
            <Badge variant={badgeVariant} className="text-xs flex-shrink-0 mt-0.5">
              {qConfig.icon} {qConfig.label}
            </Badge>
            <span
              className="text-xs leading-snug"
              style={{ color: "hsl(var(--muted-foreground))" }}
            >
              {step.decision_made}
            </span>
          </div>
        ) : (
          <Badge variant="destructive" className="text-xs mb-1">
            ✕ Not resolved before consequence fired
          </Badge>
        )}

        {step.illness_contribution > 0 && (
          <p className="text-xs font-semibold m-0" style={{ color: dangerColor }}>
            +{step.illness_contribution}{" "}
            {step.illness_contribution === 1 ? "person" : "people"} made sick
          </p>
        )}
      </div>
    </div>
  );
}

// ─── Trend Chart (recharts) ───────────────────────────────────────────────────

function TrendChart({
  trend,
  personaHex,
  isDark,
}: {
  trend: EndOfShiftReport["trend"];
  personaHex: string;
  isDark: boolean;
}) {
  const maxIllness = Math.max(...trend.map((t) => t.total_illness), 1);

  // Normalize to at least 4% height so zero bars are still visible
  const data = trend.map((entry, i) => ({
    ...entry,
    barValue: Math.max(0.04 * maxIllness, entry.total_illness),
    isLatest: i === trend.length - 1,
    label:    entry.persona_id[0].toUpperCase(),
  }));

  // Historical bar color — use a CSS-var-friendly computed string since recharts uses SVG fill
  const historyColor = isDark ? "hsl(220, 14%, 25%)" : "hsl(220, 14%, 82%)";

  return (
    <div style={{ height: 120 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} barCategoryGap="20%">
          <XAxis
            dataKey="label"
            tick={{ fontSize: 10, fill: "hsl(220, 9%, 46%)" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const entry = payload[0].payload as (typeof data)[number];
              return (
                <div
                  className="rounded-lg px-3 py-2 text-xs shadow-md"
                  style={{
                    backgroundColor: "hsl(var(--card))",
                    border:          "1px solid hsl(var(--border))",
                    color:           "hsl(var(--foreground))",
                  }}
                >
                  <span className="font-semibold">{entry.total_illness}</span>
                  {" "}
                  {entry.total_illness === 1 ? "person" : "people"} sick
                </div>
              );
            }}
          />
          <Bar dataKey="barValue" radius={[4, 4, 0, 0]}>
            {data.map((entry, i) => (
              <Cell
                key={`cell-${i}`}
                fill={entry.isLatest ? personaHex : historyColor}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
