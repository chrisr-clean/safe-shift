# SafeShift UX Review

> Reviewed: 2026-03-05
> Reviewer: Claude (claude-sonnet-4-6)
> Scope: Full web app — all screens, components, and cross-cutting concerns

---

## Critical — blocks understanding or play

### 1. No onboarding — players have no idea what to do

The game starts directly at persona selection with no explanation of the core mechanic. First-time players don't know what "a persona changes what you see and what you can do" means until after they've played. A brief one-liner before persona select ("You're simulating an 8-hour grocery shift. Manage food safety alerts before people get sick.") would set the stage.

### 2. Two-tap persona interaction is non-obvious

`PersonaSelect.tsx:119-127` — First tap selects, second tap on the same card opens the detail sheet. This is invisible to users. Most players will expect a single tap to either open detail or select, not a two-step sequence. The "How does X play?" button in the fixed footer partially compensates, but the card interaction model needs a cue (e.g., a "i" icon on the card, or tap-to-select with an explicit "Learn more" row).

### 3. No context when the shift starts

`ShiftScreen.tsx` — First-time players see a map and an empty queue with no explanation. The zone mechanic (you must physically travel to a zone to respond to alerts there) is the core of the game but is never explained anywhere in the UI. Without that, the "Traveling..." text and auto-navigation feel like a bug.

### 4. Alert type displayed as raw internal identifier

`AlertCard.tsx:106` — The `alert_type` field is rendered directly (e.g., `temperature_monitoring`, `pest_control`). This exposes internal data model identifiers to players. It should either be mapped to a display label or removed.

---

## Significant — degrades the experience

### 5. "Get help" vs. "Delegate to staff" are indistinguishable to players

`DecisionSheet.tsx:127-177` — The sheet has two different delegation mechanisms: a "Get help with this" toggle (shared = faster resolution with you still working), and a "Delegate to staff" footer button (hands it off entirely). These sound identical from a player's perspective. The distinction isn't explained and the button labels don't convey the mechanical difference.

### 6. Pause/theme toggle buttons have no touch target

`ShiftScreen.tsx:385-399` — The pause and theme toggle buttons are bare Unicode characters styled with `background: none; border: none`. They have no visual affordance and their tap targets are tiny (`padding: 0.25rem`). On mobile, these are very easy to miss-tap or miss entirely.

### 7. Zone label font size is barely readable

`StoreMap.tsx:214` — Zone labels are `0.62rem` (~9.9px). At mobile viewport sizes and typical device DPR, these are at or below legible threshold, especially for narrower zones like `floor` and `receiving`.

### 8. "Play again" restarts the full flow without warning

`DebriefScreen.tsx:321-329` — Pressing "Play again" drops the player back to persona select and clears all state. A player who just finished a Carmen run may want to retry with the same setup. No "Play same setup again" shortcut exists, and there's no indication the button clears everything.

### 9. Fixed map height clips content on small screens

`ShiftScreen.tsx:560` — Portrait map height is hardcoded to `220`. At 320px viewport width (older iPhones), zone tiles are very small, badges can overlap each other, and the avatar can land on top of zone labels.

---

## Polish / Minor

### 10. Styling approaches are fragmented across screens

`PersonaSelect`, `DebriefScreen` use Tailwind className. `ShiftScreen` uses an inline `s` object. `ShiftConfig` mixes both heavily. This isn't visible to players, but makes global style changes (spacing scale, radius, etc.) require touching multiple patterns and creates maintenance inconsistency.

### 11. Trend chart x-axis shows persona initial only

`DebriefScreen.tsx:485` — Bars are labeled with a single letter (e.g., "M", "D", "C"). Multiple consecutive Carmen runs show "C C C C C" with no temporal context. A shift number or relative label ("-4", "-3", ... "Now") would be more useful.

### 12. "Stop — I need to deal with something else" wraps on small screens

`TaskSheet.tsx:105-107` — This button label is the longest in the UI and will wrap to two lines on narrow viewports. "Interrupt task" or "Pause and handle alert" is shorter and clearer.

### 13. Force-reassign is styled as destructive for Carmen

`DecisionSheet.tsx:169-177` — Carmen's primary power is force-reassigning staff. Styling this as `variant="destructive"` (red) makes it look like a danger action when it's Carmen's routine workflow. A distinct "supervisor" variant or secondary styling would be more appropriate.

### 14. Section headers on the debrief blend into content

`DebriefScreen.tsx:336-356` — `SectionTitle` uses `text-xs uppercase tracking-widest muted-foreground`. These are visually identical to the muted metadata rows in each section, making it hard to scan which section you're in while scrolling.

### 15. "Consequence imminent" has no visual escalation

`AlertCard.tsx:123` — When `remainingMs === 0`, the countdown changes to "Consequence imminent" in the same color and size as the normal countdown. This is the highest-urgency state and should be more alarming — larger, bolded, or combined with the existing `alert-critical` pulse animation.

### 16. No visual highlight on destination zone during travel

`StoreMap.tsx` — When the avatar is traveling toward a zone, only the "Traveling..." corner label indicates it. The destination zone has no visual highlight (e.g., pulsing border in persona color). Players lose the connection between "I tapped an alert" and "my character is walking somewhere."

---

## Not a Bug, But Worth Noting

- **No error boundary** — A crash in any engine (bad alert data, etc.) renders a blank screen with no recovery. An error boundary with a "Something went wrong — restart shift" fallback would prevent silent failures.

- **No way to abandon a shift** — Intentional per the design doc (time-gated), but there's no escape for players who accidentally started a 15-minute session. Worth at least a long-press confirmation flow.

- **Debrief section order** — "What went wrong" comes before "What you got right." For educational framing, showing wins first (positive reinforcement before critique) is typically more effective for retention.
