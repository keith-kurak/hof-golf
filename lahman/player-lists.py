"""Write the player lists that the game modes score.

src/metadata/managers-who-played.json: everyone in Managers who also has a
Batting or Pitching row.

src/metadata/all-stars.json: everyone in AllstarFull, with the number of
seasons they were selected.

src/metadata/latest-season.json: the newest season in the database. Browse opens
on it, and the year picker ends there.

Run from the repository root after a database update (lahman/build.py runs it):
    python3 lahman/player-lists.py
"""

import json
import sqlite3

db = sqlite3.connect("lahman/db/database.sqlite")

LISTS = {
    "managers-who-played": """
        SELECT playerID, nameFirst, nameLast FROM People
        WHERE playerID IN (SELECT playerID FROM Managers)
          AND playerID IN (SELECT playerID FROM Batting UNION SELECT playerID FROM Pitching)
        ORDER BY playerID
    """,
    "all-stars": """
        SELECT p.playerID, p.nameFirst, p.nameLast,
               COUNT(DISTINCT a.yearID) AS allStarSelections
        FROM AllstarFull a JOIN People p ON p.playerID = a.playerID
        GROUP BY p.playerID
        ORDER BY allStarSelections DESC, p.playerID
    """,
}

for name, query in LISTS.items():
    cursor = db.execute(query)
    columns = [c[0] for c in cursor.description]
    rows = [dict(zip(columns, r)) for r in cursor]
    with open(f"src/metadata/{name}.json", "w") as f:
        json.dump(rows, f, indent=2)
        f.write("\n")
    print(f"Wrote {len(rows)} {name}")

(latest,) = db.execute("SELECT MAX(yearID) FROM Teams").fetchone()
with open("src/metadata/latest-season.json", "w") as f:
    json.dump({"year": latest}, f)
    f.write("\n")
print(f"Latest season: {latest}")
