/**
 * storeGraph.ts — SafeShift
 *
 * Store zone definitions, adjacency graph, and Dijkstra pathfinding.
 * Used by StoreMap and ShiftScreen for travel-time calculations.
 *
 * The player's avatar must physically travel between zones.
 * Travel takes real shift time. Distance is a gameplay variable — do you
 * race to the critical temperature alert in the walk-in, or finish the
 * task you're already working on at the deli?
 *
 * Zone layout (top-down, percentage coordinates):
 *   +----------------+---------------------------+
 *   | Walk-In Cooler | Deli Counter              |
 *   +----------------+-------------------+-------+
 *   | Sales Floor                        | Office|
 *   +------------------------------------+-------+
 *   | Receiving Dock                     |
 *   +------------------------------------+
 */

export interface ZoneDefinition {
  id: string;
  label: string;
  emoji: string;
  /** Position + size as percentages of map container */
  layout: { x: number; y: number; w: number; h: number };
  /** Avatar anchor within zone (percentage of container), used for positioning */
  anchor: { x: number; y: number };
}

export const ZONES: ZoneDefinition[] = [
  {
    id: "walk_in",
    label: "Walk-In Cooler",
    emoji: "❄️",
    layout: { x: 0, y: 0, w: 38, h: 44 },
    anchor: { x: 19, y: 22 },
  },
  {
    id: "deli",
    label: "Deli Counter",
    emoji: "🔪",
    layout: { x: 38, y: 0, w: 62, h: 44 },
    anchor: { x: 69, y: 22 },
  },
  {
    id: "floor",
    label: "Sales Floor",
    emoji: "🛒",
    layout: { x: 0, y: 44, w: 70, h: 33 },
    anchor: { x: 35, y: 61 },
  },
  {
    id: "office",
    label: "Office",
    emoji: "📋",
    layout: { x: 70, y: 44, w: 30, h: 33 },
    anchor: { x: 85, y: 61 },
  },
  {
    id: "dock",
    label: "Receiving Dock",
    emoji: "📦",
    layout: { x: 0, y: 77, w: 55, h: 23 },
    anchor: { x: 28, y: 89 },
  },
];

// Edge list: [zoneA, zoneB, base travel seconds at 1.0× speed]
const EDGES: [string, string, number][] = [
  ["walk_in", "deli",   5],
  ["walk_in", "dock",   5],
  ["walk_in", "floor",  7],
  ["deli",    "floor",  4],
  ["floor",   "office", 5],
  ["floor",   "dock",   6],
];

/**
 * Dijkstra shortest path between two zones.
 * With 5 nodes this is precomputable and fast enough to call on every interaction.
 * Non-adjacent pairs route through intermediate zones (e.g. deli→dock = deli→floor→dock = 10s).
 */
export function findPath(from: string, to: string): { path: string[]; seconds: number } {
  if (from === to) return { path: [from], seconds: 0 };

  // Build adjacency list
  const adj: Record<string, Array<{ node: string; seconds: number }>> = {};
  for (const zone of ZONES) adj[zone.id] = [];
  for (const [a, b, sec] of EDGES) {
    adj[a].push({ node: b, seconds: sec });
    adj[b].push({ node: a, seconds: sec });
  }

  const dist: Record<string, number> = {};
  const prev: Record<string, string | null> = {};
  const visited = new Set<string>();
  for (const zone of ZONES) {
    dist[zone.id] = Infinity;
    prev[zone.id] = null;
  }
  dist[from] = 0;

  for (;;) {
    let u: string | null = null;
    let minDist = Infinity;
    for (const zone of ZONES) {
      if (!visited.has(zone.id) && dist[zone.id] < minDist) {
        minDist = dist[zone.id];
        u = zone.id;
      }
    }
    if (u === null || u === to) break;
    visited.add(u);
    for (const { node: v, seconds } of adj[u]) {
      const alt = dist[u] + seconds;
      if (alt < dist[v]) {
        dist[v] = alt;
        prev[v] = u;
      }
    }
  }

  const path: string[] = [];
  let cur: string | null = to;
  while (cur !== null) {
    path.unshift(cur);
    cur = prev[cur] ?? null;
  }

  return { path, seconds: dist[to] };
}

/**
 * Returns travel time in milliseconds, adjusted by persona movement speed.
 * speed > 1.0 = faster (Darnell 1.5×); speed < 1.0 = slower (Maya 0.8×)
 */
export function getTravelMs(from: string, to: string, speed: number = 1.0): number {
  const { seconds } = findPath(from, to);
  return Math.round((seconds / speed) * 1000);
}

/**
 * Maps alert types to the zone where the player must be to respond.
 * Centralized here so StoreMap and ShiftScreen share the same source of truth.
 */
export const ALERT_TYPE_TO_ZONE: Record<string, string> = {
  temperature:   "walk_in",
  contamination: "deli",
  receiving:     "dock",
  documentation: "office",
  personnel:     "floor",
};
