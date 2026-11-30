"""Write the Awards Golf data files.

src/metadata/award-winners.json: players who are not Hall of Famers, with
their award points. +1 for each All-Star selection, Silver Slugger, and Gold
Glove, +10 for each MVP and Cy Young, at most MAX_POINTS. Players who played
after LAST_ELIGIBLE_SEASON are left out (score 0): they cannot be on a Hall of
Fame ballot yet.

src/metadata/awards-start-teams.json: the starting pool. AL and NL teams from
START_YEARS whose roster total is 0 or more, with HOF_PENALTY for each Hall of
Famer. HOF_PENALTY must match AWARDS_HOF_PENALTY in src/store/target-lookups.ts.

Hall of Famers are the same set as in HOF Golf: inducted as a player, or a
manager who played and was inducted in another category.

Run from the repository root after a database update:
    python3 lahman/awards-golf.py
"""

import json
import sqlite3
from collections import Counter

MAX_POINTS = 10
HOF_PENALTY = 20
LAST_ELIGIBLE_SEASON = 2020
START_YEARS = (1947, 2005)
AWARD_POINTS = {
    "Silver Slugger": 1,
    "Gold Glove": 1,
    "Most Valuable Player": 10,
    "Cy Young Award": 10,
}

with open("src/metadata/hall-of-famers.json") as f:
    hall = json.load(f)
with open("src/metadata/managers-who-played.json") as f:
    managers = {m["playerID"] for m in json.load(f)}
with open("src/metadata/all-stars.json") as f:
    all_stars = json.load(f)

hof = {h["playerID"] for h in hall if h["category"] == "Player"}
hof |= {h["playerID"] for h in hall if h["category"] != "Player"} & managers

db = sqlite3.connect("lahman/db/database.sqlite")

rosters = {}
last_season = {}
for year, team, player in db.execute(
    "SELECT yearID, teamID, playerID FROM Batting "
    "UNION SELECT yearID, teamID, playerID FROM Pitching"
):
    rosters.setdefault((year, team), set()).add(player)
    last_season[player] = max(last_season.get(player, 0), year)

raw = Counter()
for entry in all_stars:
    raw[entry["playerID"]] += entry["allStarSelections"]
# One award per player, award, and season (ties can add rows)
for player, award, _year in db.execute(
    "SELECT DISTINCT playerID, awardID, yearID FROM AwardsPlayers "
    f"WHERE awardID IN ({','.join('?' * len(AWARD_POINTS))})",
    list(AWARD_POINTS),
):
    raw[player] += AWARD_POINTS[award]

names = {
    p: (first, last)
    for p, first, last in db.execute("SELECT playerID, nameFirst, nameLast FROM People")
}

points = {
    p: min(n, MAX_POINTS)
    for p, n in raw.items()
    if n > 0 and p not in hof and last_season.get(p, 0) <= LAST_ELIGIBLE_SEASON
}

winners = [
    {
        "playerID": p,
        "nameFirst": names[p][0],
        "nameLast": names[p][1],
        "points": points[p],
    }
    for p in sorted(points, key=lambda p: (-points[p], p))
]

teams = db.execute(
    """
    SELECT yearID, teamID, franchID, lgID, name FROM Teams
    WHERE yearID BETWEEN ? AND ? AND lgID IN ('AL', 'NL')
    ORDER BY yearID, teamID
    """,
    START_YEARS,
).fetchall()


def roster_total(year, team):
    players = rosters.get((year, team), set())
    return sum(points.get(p, 0) for p in players) - HOF_PENALTY * len(players & hof)


start_teams = [
    {"yearID": y, "teamID": t, "franchID": fr, "lgID": lg, "name": name}
    for y, t, fr, lg, name in teams
    if roster_total(y, t) >= 0
]

for path, data in [
    ("src/metadata/award-winners.json", winners),
    ("src/metadata/awards-start-teams.json", start_teams),
]:
    with open(path, "w") as f:
        json.dump(data, f, indent=2)
        f.write("\n")

print(f"Wrote {len(winners)} award winners and {len(start_teams)} of {len(teams)} start teams")
