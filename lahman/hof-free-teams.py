"""Write src/metadata/hof-free-teams.json: the HOF Golf starting pool.

A team+year is in the pool if no player on its roster (Batting or Pitching)
is a Hall of Famer, and no Hall of Famer (any category) managed it. Only AL and
NL seasons from MIN_YEAR to MAX_YEAR.

Hall of Famers are the same set as in buildHofLookup
(src/store/target-lookups.ts): inducted as a player, or a manager who played
and was inducted in another category.

Run from the repository root after an update of the database or of
src/metadata/hall-of-famers.json:
    python3 lahman/hof-free-teams.py
"""

import json
import sqlite3

MIN_YEAR = 1947
MAX_YEAR = 2019

with open("src/metadata/hall-of-famers.json") as f:
    hall = json.load(f)
with open("src/metadata/managers-who-played.json") as f:
    managers = {m["playerID"] for m in json.load(f)}

hof = {h["playerID"] for h in hall if h["category"] == "Player"}
hof |= {h["playerID"] for h in hall if h["category"] != "Player"} & managers

db = sqlite3.connect("lahman/db/database.sqlite")
teams = db.execute(
    """
    SELECT yearID, teamID, franchID, lgID, name FROM Teams
    WHERE yearID BETWEEN ? AND ? AND lgID IN ('AL', 'NL')
    ORDER BY yearID, teamID
    """,
    (MIN_YEAR, MAX_YEAR),
).fetchall()

rosters = {}
for year, team, player in db.execute(
    "SELECT yearID, teamID, playerID FROM Batting "
    "UNION SELECT yearID, teamID, playerID FROM Pitching"
):
    rosters.setdefault((year, team), set()).add(player)

hall_ids = {h["playerID"] for h in hall}
managed = {
    (year, team)
    for year, team, player in db.execute("SELECT yearID, teamID, playerID FROM Managers")
    if player in hall_ids
}

pool = [
    {"yearID": y, "teamID": t, "franchID": fr, "lgID": lg, "name": name}
    for y, t, fr, lg, name in teams
    if not rosters.get((y, t), set()) & hof and (y, t) not in managed
]

with open("src/metadata/hof-free-teams.json", "w") as f:
    json.dump(pool, f, indent=2)
    f.write("\n")

print(f"Wrote {len(pool)} teams")
