# SafeShift — Game Design Document (v0.1)

> Maintainer: Paul Galjan (paulg@cleansheet.dev)
> Status: Design locked for v1 implementation
> See also: [`CLAUDE.md`](../CLAUDE.md) for contributor guide

---

## What Is SafeShift?

SafeShift is a free, open-source food safety training game. Players pick a persona, choose a work environment, and simulate a shift — making real-time decisions about food temperatures, storage, cleaning, and handling. At the end of the shift, the game calculates how many people got sick and why.

**Papa's Pizzeria meets food safety certification.**

---

## Decisions Locked

| Decision | Choice | Rationale |
|---|---|---|
| Visual style | Farming sim (2D top-down sprite) | Approachable to non-gamers; matches mobile-first audience; tile-based environments |
| v1 scope | Level 1 (Grocery Store) complete | Single polished environment before expanding |
| Shift duration | 15 minutes | Fits real break; ~14 alerts; enough cascade depth for real learning |
| Content anchor | FDA/USDA primary + ServSafe mapping layer | Accuracy without licensing friction; enables exam prep use case |

---

## Visual Direction

- **Style:** Top-down 2D with slight isometric tilt (Stardew Valley angle, not fully flat orthographic)
- **Tile-based** environments — the walk-in cooler looks like a walk-in cooler, the deli case looks like a deli case
- **Character sprites** in role-appropriate uniforms, matching persona selection
- **Alert system:** colored badge overlays on game objects + pulsing border animations
- **Accessible palette:** severity communicated by color + shape + animation (never color alone)
- **Two skins** (single CSS/theme pass, not two separate builds):
  - Game Mode — full sprites, cozy palette, sound
  - Pro Mode — flat vector, reduced animation, dashboard-like (for classroom/kiosk/Roku) *(post-v1)*
- **Art asset strategy:** launch with CC-licensed placeholder assets or simple geometric stand-ins; upgrade as contributors provide proper sprites. AI-generated asset policy must be defined before accepting art contributions.

---

## Core Game Loop

```
CHARACTER SELECT (1-2 min)
  → Pick persona (role + experience + trait)

ENVIRONMENT SELECT (30 sec)
  → Level 1: Grocery Store (only option at v1)

SHIFT (15 min, time-gated — NOT completion-gated)
  → Animated tile-world environment
  → Alerts fire at escalating frequency and overlap
  → Player triage: acknowledge alert → choose action (3-4 options) → consequence resolves
  → Some consequences are hidden and accumulate silently

END-OF-SHIFT REPORT
  → Illness count (headline — not a score)
  → Causal chain diagram (timeline of decisions → consequences)
  → What you got right
  → Educational debrief (tied to this shift's specific failures)
  → Trend data (local storage, no account required)

REPLAY or NEXT PERSONA
```

**Critical mechanic:** The shift ends when time runs out, not when the queue is clear. An unresolved alert is a choice. The anxiety of an uncleared queue is the point.

---

## Persona System (v1 — 3 personas)

| Persona | Role | Experience | Trait | Mechanical effect |
|---|---|---|---|---|
| Maya | Deli lead | 2 years | Detail-oriented | +accuracy on temp decisions; slower traversal |
| Darnell | Stock clerk | 3 months | Fast | Faster response time; higher miss rate on low-severity alerts |
| Carmen | Shift supervisor | 8 years | Overwhelmed | Full alert visibility; decisions affect NPC workers |

- Full pronoun/name customization allowed (presets are starting points, not locked identities)
- Personas are not cosmetic — they change which alerts appear and which decisions are available
- No persona trivializes the educational content; harder personas are harder in different ways

---

## Alert System

Every alert has:

```
alert_id
alert_type          [temperature | contamination | receiving | documentation | personnel]
severity            [low | medium | critical]
time_to_consequence [seconds — may be hidden from player]
consequence_type    [immediate_illness | delayed_illness | regulatory | none]
illness_load        [integer — people affected if unresolved]
resolution_options  [2-4 actions with outcome mappings]
educational_tag     [links to debrief content]
cascade_triggers    [alert_ids this alert spawns if unresolved]
```

### Cascade System

Unresolved alerts spawn child alerts. Example chain:

```
walk-in cooler alarm (medium)
  → product temp excursion (critical)
    → contaminated product served
      → illness count: 12 people
```

The causal chain is the post-shift debrief's primary visualization.

### Decision Option Quality Spectrum

Decisions are not binary right/wrong:

1. **Best action** — correct procedure, addresses root cause
2. **Acceptable action** — addresses symptom, not root cause
3. **Deferred action** — note for later (sometimes valid, sometimes catastrophic)
4. **Wrong action** — plausible to a busy undertrained worker, actually harmful

Wrong answers must be sourced from real ServSafe case studies and FDA inspection reports, not invented.

### Alert Fatigue Mechanic (Level 3+)

Include intentionally ignorable low-severity alerts. Over-responding to low alerts is a failure mode that registers in the debrief. (Not implemented in v1 but alert schema supports it.)

---

## End-of-Shift Report

```
SHIFT SUMMARY
  Environment, persona, shift time, alerts received/resolved/deferred/missed

ILLNESS COUNT  ← headline number, animated reveal
  "You made 23 people sick"

ROOT CAUSE BREAKDOWN
  Causal chain diagram — timeline view
  Each chain: alert received → decision made → consequence → illness load
  Shows what the correct action would have been

WHAT YOU GOT RIGHT
  Positive reinforcement for correctly resolved alerts

EDUCATIONAL DEBRIEF
  2-3 focused learning points from this shift's specific failures
  FDA/USDA citations (primary)
  ServSafe domain mapping (secondary reference layer)
  Inline tooltips on first use of technical terms

TREND (local storage)
  Illness count over last 5 shifts
  Alert types player consistently misses
```

**Do not display a numerical score.** Illness count is the metric. Score optimizes for the number; illness count optimizes for understanding what caused harm.

---

## Educational Content Architecture

- Alert scenarios, decision option text, debrief copy, and temperature reference data live in **JSON data files** — not hardcoded in application logic
- Allows subject matter experts and translators to contribute without touching the codebase
- Every debrief point cites its source regulation
- ServSafe domain mapping is a separate reference layer (`data/servsafe-mapping.json`)
- Content update policy: tag regulatory citations with the edition/year; flag for review when FDA Food Code is updated
- First-use glossary tooltips for: FIFO, HACCP, temperature danger zone, hot hold, cold hold, cross-contamination, receiving inspection

---

## Mobile-First UX

- **One-thumb operable** — all interactions reachable with thumb, no precision required
- **Alert cards** stack at bottom of screen as a scrollable card stack; game environment visible above
- **Decision options** appear as bottom-sheet modal on alert card tap; full-width tap targets
- **Pause on background** — localStorage preserves shift state; resume prompt on return
- **Audio off by default** — all severity info communicated visually; audio is functional (alert tones) not ambient
- **Offline-capable** — full PWA with service worker; no network calls during gameplay
- **Performance target:** 60fps on 3-year-old mid-range Android
- **D-pad navigation ready** — alert card components designed for keyboard/D-pad from the start (Roku adaptation later)

---

## Data Files

| File | Contents |
|---|---|
| `data/temperatures.json` | FDA/USDA temperature reference tables (danger zone, cook temps by protein, hold temps) |
| `data/alerts-grocery.json` | All Level 1 alert scenarios with cascade trees, illness loads, decision options, educational tags |
| `data/servsafe-mapping.json` | Maps alert types and debrief content to ServSafe Manager certification domains |
| `data/personas.json` | Persona definitions with mechanical modifiers |

---

## Core Systems

| File | Responsibility |
|---|---|
| `src/game/alertEngine.ts` | Cascade alert system — most architecturally critical code |
| `src/game/shiftTimer.ts` | 15-minute time-gated shift controller |
| `src/game/illnessCalculator.ts` | Illness load aggregation from resolved/unresolved alerts |

---

## v1 Scope Boundary

**In v1:**
- Grocery store environment (one tileset)
- 3 personas (Maya, Darnell, Carmen)
- 15-minute shift, ~14 alerts
- Full alert cascade system
- End-of-shift illness report with causal chain debrief
- Local storage trend tracking
- PWA offline capability
- Game Mode skin only

**Not in v1:**
- Environments 2–4
- Trainer features / cohort dashboards
- Account system
- Native mobile apps
- Roku adaptation
- Pro Mode skin

---

## Verification Checklist

When v1 implementation is complete, verify:

- [ ] A 15-minute shift in the grocery store environment runs to completion without errors
- [ ] Unresolved alerts correctly spawn their cascade children
- [ ] Illness count matches the sum of `illness_load` values for unresolved/mis-resolved alerts
- [ ] Shift state persists through a browser background/foreground cycle
- [ ] Game is fully functional offline after first load
- [ ] All three personas produce meaningfully different alert sets and outcomes on the same scenario
- [ ] Debrief correctly traces every illness point to its originating decision
- [ ] Audio disabled by default; alert severity is fully readable without sound

---

## Key Reference Material

- [FDA Food Code](https://www.fda.gov/food/fda-food-code/food-code-2022) (temperature danger zone: 40°F–140°F / 4°C–60°C)
- [USDA HACCP guidelines](https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/steps-keep-food-safe)
- ServSafe Manager certification curriculum (source for scenario decision options)
- [CDC foodborne illness estimates](https://www.cdc.gov/foodsafety/burden/index.html): ~48M illnesses/year in the US
