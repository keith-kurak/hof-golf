"""Make a Lahman-shaped layer for one season from Retrosheet data.

Downloads the season's daily logs, the All-Star rosters, and the biographical
file from retrosheet.org, adds them up, and writes CSV files with Lahman column
names to lahman/layers/retrosheet-<year>/. People are identified by retroID
only; lahman/build.py finds the playerID.

The team rows copy the names, divisions, and IDs from the newest season in the
base. Check them if a team moved or changed its name.

Run from the repository root (Python standard library only):
    python3 lahman/retrosheet.py 2026
    python3 lahman/build.py

To check the calculations, compare a season that Lahman already has. This
writes nothing:
    python3 lahman/retrosheet.py 2025 --compare

Not in Retrosheet's files, so not in the layer: awards, park factors, and
All-Stars who were selected but did not play in the game.

The information used here was obtained free of charge from and is copyrighted
by Retrosheet. Interested parties may contact Retrosheet at
"www.retrosheet.org".
"""

import argparse
import csv
import io
import sqlite3
import sys
import urllib.request
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

BASE = "lahman/base/lahman.sqlite"
CACHE = Path("lahman/.cache")
SITE = "https://www.retrosheet.org"

BATTING = {
    "AB": "b_ab", "R": "b_r", "H": "b_h", "2B": "b_d", "3B": "b_t", "HR": "b_hr",
    "RBI": "b_rbi", "SB": "b_sb", "CS": "b_cs", "BB": "b_w", "SO": "b_k",
    "IBB": "b_iw", "HBP": "b_hbp", "SH": "b_sh", "SF": "b_sf", "GIDP": "b_gdp",
}
PITCHING = {
    "W": "wp", "L": "lp", "GS": "p_gs", "CG": "p_cg", "SV": "save", "IPouts": "p_ipouts",
    "H": "p_h", "ER": "p_er", "HR": "p_hr", "BB": "p_w", "SO": "p_k", "IBB": "p_iw",
    "WP": "p_wp", "HBP": "p_hbp", "BK": "p_bk", "BFP": "p_bfp", "GF": "p_gf",
    "R": "p_r", "SH": "p_sh", "SF": "p_sf",
}
TEAM_BATTING = ["R", "AB", "H", "2B", "3B", "HR", "BB", "SO", "SB", "CS", "HBP", "SF"]
TEAM_PITCHING = {
    "RA": "p_r", "IPouts": "p_ipouts", "HA": "p_h", "HRA": "p_hr",
    "BBA": "p_w", "SOA": "p_k", "E": "d_e", "DP": "d_dp",
}
POSITIONS = {
    "1": "G_p", "2": "G_c", "3": "G_1b", "4": "G_2b", "5": "G_3b", "6": "G_ss",
    "7": "G_lf", "8": "G_cf", "9": "G_rf",
}

# Errors in Retrosheet's files: (year, team, wrong manager) -> the right manager.
# Remove an entry when Retrosheet corrects it.
MANAGER_CORRECTIONS = {
    # Joey Cora was a Detroit coach then. Alex Cora managed Boston.
    (2026, "BOS", "coraj001"): "coraa001",
}


def num(value):
    return int(value) if value else 0


def era(er, outs):
    return round(er * 27 / outs, 2) if outs else None


class Archive:
    """A zip file from retrosheet.org, kept in lahman/.cache."""

    def __init__(self, path):
        local = CACHE / Path(path).name
        if not local.exists():
            CACHE.mkdir(parents=True, exist_ok=True)
            print(f"Downloading {SITE}/{path}")
            with urllib.request.urlopen(f"{SITE}/{path}", timeout=120) as response:
                data = response.read()
            if not zipfile.is_zipfile(io.BytesIO(data)):
                sys.exit(f"{SITE}/{path} is not a zip file. Is the season published?")
            local.write_bytes(data)
        self.zip = zipfile.ZipFile(local)

    def rows(self, name, fieldnames=None):
        with self.zip.open(name) as f:
            yield from csv.DictReader(io.TextIOWrapper(f, "utf-8", newline=""), fieldnames)


class Season:
    def __init__(self, year):
        self.year = year
        self.logs = Archive(f"downloads/{year}/{year}csvs.zip")
        self.events = Archive(f"events/{year}eve.zip")
        self.base = sqlite3.connect(f"file:{BASE}?mode=ro", uri=True)
        self.base.row_factory = sqlite3.Row
        self.games = {g["gid"]: g for g in self.logs.rows(f"{year}gameinfo.csv")}
        # Retrosheet team -> its newest Lahman Teams row. For a comparison, that is
        # the same season, so the comparison does not test the names and IDs.
        self.teams = {
            t["teamIDretro"]: t
            for t in self.base.execute(
                "SELECT * FROM Teams WHERE yearID = "
                "(SELECT MAX(yearID) FROM Teams WHERE yearID <= ?)", (year,)
            )
        }
        self.batting = self.read("batting")
        self.pitching = self.read("pitching")
        self.fielding = self.read("fielding")
        self.teamstats = self.read("teamstats")
        for r in self.teamstats:
            r["mgr"] = MANAGER_CORRECTIONS.get((year, r["team"], r["mgr"]), r["mgr"])
        unknown = {r["team"] for r in self.teamstats if r["gametype"] == "regular"} - set(self.teams)
        if unknown:
            sys.exit(f"Teams {sorted(unknown)} are not in the newest base season. Did a team move?")

    def read(self, kind):
        # Other stattypes hold official and deduced variants of the same game
        return [r for r in self.logs.rows(f"{self.year}{kind}.csv") if r["stattype"] == "value"]

    def regular(self, rows):
        return (r for r in rows if r["gametype"] == "regular")

    def key(self, retro_team):
        team = self.teams[retro_team]
        return {"yearID": self.year, "teamID": team["teamID"], "lgID": team["lgID"]}

    def stints(self):
        """(player, team) -> 1 for the first team of the season, 2 for the second..."""
        first = {}
        for r in self.regular(self.batting + self.pitching + self.fielding):
            k, when = (r["id"], r["team"]), (r["date"], r["number"])
            first[k] = min(first.get(k, when), when)
        stints, seen = {}, Counter()
        for (player, team), _ in sorted(first.items(), key=lambda x: x[1]):
            seen[player] += 1
            stints[player, team] = seen[player]
        return stints

    def add_up(self, rows, columns):
        totals = defaultdict(Counter)
        for r in self.regular(rows):
            total = totals[r["id"], r["team"]]
            total["G"] += 1
            for name, source in columns.items():
                total[name] += num(r[source])
        return totals

    def make_batting(self):
        stints = self.stints()
        for (player, team), t in sorted(self.add_up(self.batting, BATTING).items()):
            yield {
                "retroID": player, "stint": stints[player, team], **self.key(team),
                "G": t["G"], **{c: t[c] for c in BATTING},
            }

    def make_pitching(self):
        stints = self.stints()
        shutouts = Counter(
            (r["id"], r["team"])
            for r in self.regular(self.pitching)
            if num(r["p_cg"]) and not num(r["p_r"])
        )
        for (player, team), t in sorted(self.add_up(self.pitching, PITCHING).items()):
            at_bats = t["BFP"] - t["BB"] - t["HBP"] - t["SH"] - t["SF"]
            yield {
                "retroID": player, "stint": stints[player, team], **self.key(team),
                "G": t["G"], **{c: t[c] for c in PITCHING}, "SHO": shutouts[player, team],
                "BAOpp": round(t["H"] / at_bats, 3) if at_bats else None,
                "ERA": era(t["ER"], t["IPouts"]),
            }

    def make_appearances(self):
        games = defaultdict(lambda: defaultdict(set))
        for r in self.regular(self.batting):
            g = games[r["id"], r["team"]]
            g["G_all"].add(r["gid"])
            if num(r["b_pa"]) or r["dh"] or r["ph"] or r["pr"] or r["b_lp"]:
                g["G_batting"].add(r["gid"])
            for source, name in (("dh", "G_dh"), ("ph", "G_ph"), ("pr", "G_pr")):
                if num(r[source]):
                    g[name].add(r["gid"])
            if r["b_seq"] == "1" and num(r["b_lp"]):
                g["GS"].add(r["gid"])
        for r in self.regular(self.fielding):
            g = games[r["id"], r["team"]]
            g["G_all"].add(r["gid"])
            if r["d_pos"] not in POSITIONS:
                continue
            g["G_defense"].add(r["gid"])
            g[POSITIONS[r["d_pos"]]].add(r["gid"])
            if r["d_pos"] in "789":
                g["G_of"].add(r["gid"])
            if num(r["d_gs"]):
                g["GS"].add(r["gid"])
        columns = ["G_all", "GS", "G_batting", "G_defense", *POSITIONS.values(), "G_of", "G_dh", "G_ph", "G_pr"]
        for (player, team), g in sorted(games.items()):
            yield {"retroID": player, **self.key(team), **{c: len(g[c]) for c in columns}}

    def standings(self):
        """Rank in the division, and the postseason flags."""
        record, head_to_head = defaultdict(Counter), Counter()
        for r in self.regular(self.teamstats):
            record[r["team"]]["W"] += num(r["win"])
            record[r["team"]]["L"] += num(r["loss"])
            head_to_head[r["team"], r["opp"]] += num(r["win"])
        divisions = defaultdict(list)
        for team in record:
            divisions[self.teams[team]["lgID"], self.teams[team]["divID"]].append(team)
        rank = {}
        for group in divisions.values():
            def order(team):
                tied = [o for o in group if o != team and record[o] == record[team]]
                return (
                    -record[team]["W"] / sum(record[team].values()),
                    -sum(head_to_head[team, o] - head_to_head[o, team] for o in tied),
                )
            rank.update({team: i + 1 for i, team in enumerate(sorted(group, key=order))})
        rounds, series_wins = defaultdict(set), Counter()
        for r in self.teamstats:
            rounds[r["gametype"]].add(r["team"])
            if r["gametype"] == "worldseries":
                series_wins[r["team"]] += num(r["win"])
        if len(rounds["worldseries"]) != 2:
            sys.exit(f"No World Series in the {self.year} files. Is the season complete?")
        playoffs = rounds["wildcard"] | rounds["divisionseries"]
        champion = max(series_wins, key=series_wins.get)
        flag = lambda value: "Y" if value else "N"
        return {
            team: {
                "Rank": rank[team], "W": record[team]["W"], "L": record[team]["L"],
                "DivWin": flag(rank[team] == 1),
                "WCWin": flag(team in playoffs and rank[team] != 1),
                "LgWin": flag(team in rounds["worldseries"]),
                "WSWin": flag(team == champion),
            }
            for team in record
        }

    def make_teams(self):
        totals, sites, attendance = defaultdict(Counter), defaultdict(Counter), Counter()
        for r in self.regular(self.teamstats):
            t = totals[r["team"]]
            t["G"] += 1
            t["SHO"] += not num(r["p_r"])
            for name in TEAM_BATTING:
                t[name] += num(r[BATTING[name]])
            for name, source in TEAM_PITCHING.items():
                t[name] += num(r[source])
            t["chances"] += num(r["d_po"]) + num(r["d_a"]) + num(r["d_e"])
            if r["vishome"] == "h":
                game = self.games[r["gid"]]
                t["Ghome"] += 1
                sites[r["team"]][game["site"]] += 1
                attendance[r["team"]] += num(game["attendance"])
        for r in self.regular(self.pitching):
            # Lahman adds up the pitchers' earned runs. The team's own total can be lower.
            totals[r["team"]]["ER"] += num(r["p_er"])
            totals[r["team"]]["CG"] += num(r["p_cg"])
            totals[r["team"]]["SV"] += num(r["save"])
        parks = dict(self.base.execute("SELECT parkkey, parkname FROM Parks").fetchall())
        standings = self.standings()
        for team, t in sorted(totals.items()):
            before = self.teams[team]
            site = sites[team].most_common(1)[0][0]
            yield {
                **self.key(team), "franchID": before["franchID"], "divID": before["divID"],
                "G": t["G"], "Ghome": t["Ghome"], **standings[team],
                **{c: t[c] for c in [*TEAM_BATTING, *TEAM_PITCHING, "ER", "CG", "SHO", "SV"]},
                "ERA": era(t["ER"], t["IPouts"]),
                "FP": round(1 - t["E"] / t["chances"], 3),
                "name": before["name"], "park": parks.get(site), "attendance": attendance[team],
                "teamIDBR": before["teamIDBR"], "teamIDlahman45": before["teamIDlahman45"],
                "teamIDretro": team,
            }

    def make_managers(self):
        games = defaultdict(list)
        for r in sorted(self.regular(self.teamstats), key=lambda r: (r["date"], r["number"])):
            games[r["team"]].append(r)
        standings = self.standings()
        for team, rows in sorted(games.items()):
            managers = list(dict.fromkeys(r["mgr"] for r in rows))
            for i, manager in enumerate(managers):
                own = [r for r in rows if r["mgr"] == manager]
                yield {
                    "retroID": manager, **self.key(team), "inseason": i + 1, "G": len(own),
                    "W": sum(num(r["win"]) for r in own), "L": sum(num(r["loss"]) for r in own),
                    "rank": standings[team]["Rank"], "plyrMgr": "N",
                }

    def make_allstars(self):
        """The players who played in the game. Retrosheet does not list the others."""
        game = next(g for g in self.games.values() if g["gametype"] == "allstar")
        starts = {
            r["id"]: r["d_pos"]
            for r in self.fielding
            if r["gid"] == game["gid"] and num(r["d_gs"])
        }
        for r in self.batting:
            if r["gid"] == game["gid"] and num(r["dh"]) and r["b_seq"] == "1":
                starts.setdefault(r["id"], "10")
        # The player's team on the day of the game
        teams = {}
        for r in sorted(self.regular(self.batting + self.pitching), key=lambda r: r["date"]):
            if r["date"] < game["date"] or r["id"] not in teams:
                teams[r["id"]] = r["team"]
        fields = ["id", "last", "first", "bats", "throws", "team", "pos"]
        for side in ("ALS", "NLS"):
            for r in self.events.rows(f"{side}{self.year}.ROS", fields):
                yield {
                    "retroID": r["id"], **self.key(teams[r["id"]]), "gameNum": 0,
                    "gameID": game["gid"], "GP": 1, "startingPos": starts.get(r["id"]),
                }

    def make_people(self, used):
        """Biographies of the people who are not in the base. The birth state and
        country are left out: Retrosheet and Lahman spell them differently."""
        known = {r for (r,) in self.base.execute("SELECT retroID FROM People WHERE retroID IS NOT NULL")}
        missing = used - known
        for r in Archive("biofile.zip").rows("biofile0.csv"):
            if r["id"] not in missing:
                continue
            missing.remove(r["id"])
            born, debut = r["birthdate"], r["debut_p"]
            yield {
                "retroID": r["id"], "nameFirst": r["usename"], "nameLast": r["lastname"],
                "nameGiven": r["fullname"].removesuffix(r["lastname"]).strip(),
                "birthYear": num(born[:4]) or None, "birthMonth": num(born[4:6]) or None,
                "birthDay": num(born[6:8]) or None, "birthCity": r["birthcity"],
                "weight": r["weight"], "height": r["height"], "bats": r["bats"], "throws": r["throws"],
                "debut": f"{debut[:4]}-{debut[4:6]}-{debut[6:8]}" if debut else None,
            }
        if missing:
            sys.exit(f"No biography for {sorted(missing)}")

    def tables(self):
        tables = {
            "Batting": list(self.make_batting()),
            "Pitching": list(self.make_pitching()),
            "Appearances": list(self.make_appearances()),
            "Teams": list(self.make_teams()),
            "Managers": list(self.make_managers()),
            "AllstarFull": list(self.make_allstars()),
        }
        used = {r["retroID"] for rows in tables.values() for r in rows if "retroID" in r}
        return {"People": list(self.make_people(used)), **tables}


def compare(season):
    """Report each difference from the base for a season that the base has."""
    keys = {"Teams": ["teamID"], "AllstarFull": ["retroID"], "Managers": ["retroID", "teamID"]}
    for table, rows in season.tables().items():
        if table == "People":
            continue
        key = keys.get(table, ["retroID", "teamID"])
        person = "" if table == "Teams" else "JOIN People p ON p.playerID = x.playerID"
        retro = "" if table == "Teams" else ", p.retroID AS retroID"
        theirs = {
            tuple(r[k] for k in key): r
            for r in season.base.execute(
                f"SELECT x.*{retro} FROM {table} x {person} WHERE x.yearID = ?", (season.year,)
            )
        }
        ours = {tuple(r[k] for k in key): r for r in rows}
        both = ours.keys() & theirs.keys()
        print(f"{table}: {len(both)} rows in both, {len(ours.keys() - both)} only here, "
              f"{len(theirs.keys() - both)} only in Lahman")
        different, example = Counter(), {}
        for k in both:
            for column, value in ours[k].items():
                other = theirs[k][column]
                same = value == other or (value is not None and other is not None and str(value) == str(other))
                if isinstance(value, float) and isinstance(other, (int, float)):
                    same = abs(value - other) < 0.0015 or (column == "ERA" and abs(value - other) < 0.011)
                if not same:
                    different[column] += 1
                    example.setdefault(column, (*k, value, other))
        for column, count in different.most_common():
            print(f"  {column}: {count} different, for example {example[column]}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("year", type=int)
    parser.add_argument("--compare", action="store_true", help="compare with the base and write nothing")
    args = parser.parse_args()
    season = Season(args.year)
    if args.compare:
        compare(season)
        return
    folder = Path(f"lahman/layers/retrosheet-{args.year}")
    folder.mkdir(parents=True, exist_ok=True)
    for table, rows in season.tables().items():
        with open(folder / f"{table}.csv", "w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, rows[0].keys(), lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)
        print(f"{folder}/{table}.csv: {len(rows)} rows")


if __name__ == "__main__":
    main()
