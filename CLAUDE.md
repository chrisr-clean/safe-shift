# CLAUDE.md — SafeShift

## What Is SafeShift?

SafeShift is a free, open-source food safety training game. Players pick a persona, choose a work environment (grocery store, restaurant, warehouse, transport), and simulate a shift — making real-time decisions about food temperatures, storage, cleaning, and handling. At the end of the shift, the game calculates how many people got sick and why.

It's Papa's Pizzeria meets food safety certification. The goal is genuine occupational education delivered through gameplay.

**License:** Creative Commons (CC BY 4.0)
**Owner:** Paul Galjan
**Status:** Early development — web app first, mobile (iOS/Android) and streaming (Roku, etc.) later.

---

## Project Vision

- Free forever. No paywalls, no subscriptions.
- Primary audience: food service and cold chain workers, trainers, and students.
- Secondary audience: anyone curious about food safety (it's surprisingly dramatic).
- Long-term: expand beyond food into other alert-heavy occupational training (medical, warehouse logistics, etc.).
- Brand play: SafeShift creates awareness for temperature sensor / monitoring hardware products.

---

## Game Concept

### Core Loop
1. Pick persona (role, outfit, personality)
2. Pick environment (grocery store, restaurant, warehouse, transport leg)
3. Pick scenario parameters (crew size, volume, event type)
4. Work your shift — animated, decision-driven, alert-driven
5. End of shift: illness count, breakdown of what you did wrong (or right), educational debrief

### Alert Overload Is The Point
Players will face realistic alert fatigue — too many warnings, competing priorities. Learning to triage is the skill. This mirrors real cold chain operations.

### Environments (planned progression)
- **Level 1:** Grocery store (deli, produce, walk-in coolers)
- **Level 2:** Full-service restaurant
- **Level 3:** Distribution warehouse
- **Level 4:** Transport / last-mile cold chain
- **Future:** Hospital supply chain, pharmaceutical cold chain, catering events

---

## Tech Stack (current thinking — subject to change)

- **Web:** React + TypeScript, deployed as a static/progressive web app
- **Mobile:** React Native (share logic with web) — later
- **Streaming/TV:** TBD (Roku, Apple TV) — much later
- **State/Logic:** Game state managed client-side; no user accounts required for basic play
- **Data:** FDA/USDA food safety temperature tables baked in as reference data
- **Art style:** TBD — aiming for approachable 2D sprite/pixel art or flat vector animation

---

## For New Contributors

This repo is a learning environment as much as a codebase. When you join the SafeShift project, your first task will be:

**Build something using this repo with Claude as your coding partner.**

That means:
- Read this file and the README first.
- Ask Claude to help you understand the existing code before adding to it.
- Make small, focused changes. One feature at a time.
- Open a PR when you're done. Describe what you built and why.

You'll get comfortable with solo AI-assisted coding here. After that, we'll introduce structured team workflows.

### Ground Rules
- No AI-generated slop. If Claude writes something and you don't understand it, ask until you do.
- Keep the code readable. Prefer clarity over cleverness.
- Don't build features nobody asked for. Stay in scope.
- Comment the game logic — this will be read by people learning both code and food safety.
- Creative Commons means attribution matters. Don't paste in unlicensed assets or code.

---

## Game Design

The full game design document lives at [`docs/game-design.md`](docs/game-design.md). Read it before writing any game logic. It defines:

- Visual style and art direction (2D top-down, Stardew Valley angle)
- Core game loop and shift mechanics
- Persona system (Maya, Darnell, Carmen) and mechanical modifiers
- Alert schema and cascade system
- End-of-shift report design
- v1 scope boundary
- Verification checklist for implementation completeness

**Key design decisions locked for v1:**
- 15-minute time-gated shift (not completion-gated — an unresolved alert is a choice)
- Grocery store only
- Illness count as primary metric, not a score
- FDA/USDA as primary content source; ServSafe as reference layer

---

## Key Reference Material

- FDA Food Code (temperature danger zone: 40°F–140°F / 4°C–60°C)
- USDA HACCP guidelines
- ServSafe Manager certification curriculum (good source for scenario ideas)
- [CDC foodborne illness estimates](https://www.cdc.gov/foodsafety/burden/index.html): ~48M illnesses/year in the US

---

## Contact

Paul Galjan — maintainer
paulg@cleansheet.dev
GitHub: [@paulgCleansheet](https://github.com/paulgCleansheet)
