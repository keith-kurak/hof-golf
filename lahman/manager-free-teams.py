"""Write src/metadata/manager-free-teams.json: the Manager Golf starting pool.

A team+year is in the pool if no player on its roster (Batting or Pitching)
is in src/metadata/managers-who-played.json. Only AL and NL seasons from 1947
on. The game mode's start.yearRange selects the years it uses.

Run from the repository root after a database update:
    python3 lahman/manager-free-teams.py
"""

import json
import sqlite3

MIN_YEAR = 1947

with open("src/metadata/managers-who-played.json") as f:
    managers = {m["playerID"] for m in json.load(f)}

db = sqlite3.connect("lahman/db/database.sqlite")
teams = db.execute(
    """
    SELECT yearID, teamID, franchID, lgID, name FROM Teams
    WHERE yearID >= ? AND lgID IN ('AL', 'NL')
    ORDER BY yearID, teamID
    """,
    (MIN_YEAR,),
).fetchall()

rosters = {}
for year, team, player in db.execute(
    """
    SELECT yearID, teamID, playerID FROM Batting WHERE yearID >= ?
    UNION
    SELECT yearID, teamID, playerID FROM Pitching WHERE yearID >= ?
    """,
    (MIN_YEAR, MIN_YEAR),
):
    rosters.setdefault((year, team), set()).add(player)

pool = [
    {"yearID": y, "teamID": t, "franchID": fr, "lgID": lg, "name": name}
    for y, t, fr, lg, name in teams
    if not rosters.get((y, t), set()) & managers
]

with open("src/metadata/manager-free-teams.json", "w") as f:
    json.dump(pool, f, indent=2)
    f.write("\n")

print(f"Wrote {len(pool)} teams")
