import type { SQLiteDatabase } from "expo-sqlite";

import hofFreeTeams from "@/metadata/hof-free-teams.json";
import managerFreeTeams from "@/metadata/manager-free-teams.json";
import awardsStartTeams from "@/metadata/awards-start-teams.json";

import type { TargetLookup } from "./target-lookups";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ScoringOverride = {
  when: "gte" | "eq" | "lte";
  threshold: number;
  points: number;
};

export type GameBonus = {
  label: string;
  description: string;
  /** Why the player got the bonus, shown with the final score */
  reason: string;
  points: number;
  condition: string;
};

export type GameMode = {
  id: string;
  name: string;
  shortName: string;
  label: string;
  emoji: string;
  version: string;
  active: boolean;
  rounds: number;
  scoring: {
    type: string;
    targetSet: string;
    pointsPer: number | string;
    uniqueOnly: boolean;
  };
  start: {
    pool: string;
    yearRange: [number, number];
    freebie?: boolean;
  };
  /** Seasons a pick can go to, in every league. Absent: any season. */
  picks?: {
    yearRange: [number, number];
  };
  /** Show the player's awards (MVP, Cy Young, etc.) on the player screen during this game. Absent: hidden. */
  showAwards?: boolean;
  bonuses: {
    scoringOverrides: ScoringOverride[];
    gameBonus: GameBonus | null;
  } | null;
  info: {
    overview: string;
    overviewBrief: string;
    howToPlay: string[];
    bullets: string[];
  };
};

export type StartingTeam = {
  teamID: string;
  yearID: number;
  teamName: string;
};

type TeamPoolEntry = {
  yearID: number;
  teamID: string;
  name: string;
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function randomPick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

// ---------------------------------------------------------------------------
// Pool builders — return full list of eligible starting teams
// ---------------------------------------------------------------------------

// Teams from a pregenerated JSON pool, limited to the mode's start.yearRange
function getJsonPool(pool: TeamPoolEntry[], mode: GameMode): StartingTeam[] {
  const [minYear, maxYear] = mode.start.yearRange;
  return pool
    .filter((t) => t.yearID >= minYear && t.yearID <= maxYear)
    .map((t) => ({ teamID: t.teamID, yearID: t.yearID, teamName: t.name }));
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function getEligibleTeams(
  db: SQLiteDatabase,
  mode: GameMode,
  lookup: TargetLookup,
): Promise<StartingTeam[]> {
  switch (mode.start.pool) {
    case "hof-free-teams":
      return getJsonPool(hofFreeTeams as TeamPoolEntry[], mode);
    case "manager-free-teams":
      return getJsonPool(managerFreeTeams as TeamPoolEntry[], mode);
    case "awards-start-teams":
      return getJsonPool(awardsStartTeams as TeamPoolEntry[], mode);
    default:
      throw new Error(`Unknown starting pool: ${mode.start.pool}`);
  }
}

export async function getRandomStart(
  db: SQLiteDatabase,
  mode: GameMode,
  lookup: TargetLookup,
): Promise<StartingTeam> {
  const pool = await getEligibleTeams(db, mode, lookup);
  return randomPick(pool);
}
