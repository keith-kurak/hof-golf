import type { SQLiteDatabase } from "expo-sqlite";

import type { GameMode } from "./starting-pools";

// Every player on a roster who has a season with a different franchise in the
// mode's pick range. The player screen uses the same rule for its rows.
const PLAYERS_WITH_MOVES_QUERY = `
WITH roster AS (
  SELECT playerID FROM Batting WHERE yearID = $year AND teamID = $team
  UNION
  SELECT playerID FROM Pitching WHERE yearID = $year AND teamID = $team
)
SELECT DISTINCT s.playerID
FROM (
  SELECT playerID, yearID, teamID FROM Batting
  UNION ALL
  SELECT playerID, yearID, teamID FROM Pitching
) s
JOIN Teams t ON t.yearID = s.yearID AND t.teamID = s.teamID
WHERE s.playerID IN (SELECT playerID FROM roster)
  AND s.yearID BETWEEN $minYear AND $maxYear
  AND t.franchID <> (
    SELECT franchID FROM Teams WHERE yearID = $year AND teamID = $team
  )`;

/** Players on the roster who can be picked. All others are dead ends. */
export async function getPlayersWithMoves(
  db: SQLiteDatabase,
  teamID: string,
  yearID: number,
  mode: GameMode,
): Promise<Set<string>> {
  const [minYear, maxYear] = mode.picks?.yearRange ?? [0, 9999];
  const rows = await db.getAllAsync<{ playerID: string }>(
    PLAYERS_WITH_MOVES_QUERY,
    { $year: yearID, $team: teamID, $minYear: minYear, $maxYear: maxYear },
  );
  return new Set(rows.map((r) => r.playerID));
}
