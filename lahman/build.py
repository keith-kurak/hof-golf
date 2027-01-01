"""Build the app database: the Lahman base plus the layers.

    lahman/base/lahman.sqlite        an unchanged Lahman release
  + lahman/layers/<name>/<Table>.csv  rows from other sources
  = lahman/db/database.sqlite        the file that the app embeds (never edit it)

Rules (lahman/README.md has the details):
- The base wins. A layer's rows for a table and season are used only while the
  base has no rows for that table and season.
- Layers identify people by retroID, never by playerID. This script finds the
  Lahman playerID. A person who is not in the base gets the temporary playerID
  "retro-<retroID>".
- Any row that cannot be matched stops the build. The old database then stays.

When a new base has the official playerID of a temporary one, the pair goes in
lahman/id-aliases.json.

Run from the repository root (Python standard library only):
    python3 lahman/build.py
"""

import csv
import json
import os
import shutil
import sqlite3
import subprocess
import sys
from collections import Counter
from pathlib import Path

ROOT = Path("lahman")
BASE = ROOT / "base/lahman.sqlite"
LAYERS = ROOT / "layers"
OUTPUT = ROOT / "db/database.sqlite"
ALIASES = ROOT / "id-aliases.json"
TEMP_PREFIX = "retro-"

# src/metadata files that are made from the database, in this order
METADATA_SCRIPTS = ["player-lists.py", "manager-free-teams.py", "awards-golf.py"]


def read_csv(path):
    with open(path, encoding="utf-8", newline="") as f:
        return [{k: v if v != "" else None for k, v in r.items()} for r in csv.DictReader(f)]


def insert(db, table, rows):
    """Insert dicts. Every key must be a column of the base table."""
    columns = [c[1] for c in db.execute(f'PRAGMA table_info("{table}")')]
    if not columns:
        sys.exit(f"The base has no table {table}. Did the Lahman schema change?")
    unknown = {k for r in rows for k in r} - set(columns)
    if unknown:
        sys.exit(f"The base table {table} has no columns {sorted(unknown)}. Did the Lahman schema change?")
    for row in rows:
        names = ", ".join(f'"{k}"' for k in row)
        marks = ", ".join("?" * len(row))
        db.execute(f'INSERT INTO "{table}" ({names}) VALUES ({marks})', list(row.values()))


def people_by_retro_id(db):
    ids = {}
    for player_id, retro_id in db.execute(
        "SELECT playerID, retroID FROM People WHERE retroID IS NOT NULL"
    ):
        ids.setdefault(retro_id, []).append(player_id)
    return ids


def add_people(db, layer):
    path = layer / "People.csv"
    if not path.exists():
        return
    known = people_by_retro_id(db)
    new = [
        {"playerID": TEMP_PREFIX + r["retroID"], **r}
        for r in read_csv(path)
        if r["retroID"] not in known
    ]
    insert(db, "People", new)
    print(f"  People: {len(new)} not in the base")


def add_table(db, path, ids, base_seasons, taken):
    table = path.stem
    if table not in base_seasons:
        base_seasons[table] = {y for (y,) in db.execute(f'SELECT DISTINCT yearID FROM "{table}"')}
    rows, skipped, unidentified = [], set(), set()
    for row in read_csv(path):
        year = int(row["yearID"])
        if year in base_seasons[table]:
            skipped.add(year)
            if ids.get(row.get("retroID"), [""])[0].startswith(TEMP_PREFIX):
                unidentified.add(row["retroID"])
            continue
        owner = taken.setdefault((table, year), path)
        if owner != path:
            sys.exit(f"{owner} and {path} both have {table} rows for {year}")
        if "playerID" in row:
            sys.exit(f"{path}: use retroID, not playerID")
        if "retroID" in row:
            retro_id = row.pop("retroID")
            matches = ids.get(retro_id, [])
            if len(matches) != 1:
                sys.exit(f"{path}: retroID {retro_id} matches {matches or 'nobody'} in People")
            row = {"playerID": matches[0], **row}
        rows.append(row)
    if unidentified:
        # Without this check, these people would be in the database twice
        sys.exit(
            f"The base has {table} for {sorted(skipped)}, but no retroID for {sorted(unidentified)}. "
            f'Find their official playerIDs, add "{TEMP_PREFIX}<retroID>": "<playerID>" to {ALIASES}, '
            "and run again."
        )
    insert(db, table, rows)
    note = f" (the base already has {sorted(skipped)})" if skipped else ""
    print(f"  {table}: {len(rows)} rows{note}")


def check(db):
    ids = [p for (p,) in db.execute("SELECT playerID FROM People")]
    repeated = [p for p, n in Counter(ids).items() if n > 1]
    if repeated:
        sys.exit(f"playerID is not unique: {repeated[:10]}")
    for table in ("Batting", "Pitching", "Managers"):
        teams = db.execute(
            f"""SELECT DISTINCT x.yearID, x.teamID FROM {table} x
            LEFT JOIN Teams t ON t.yearID = x.yearID AND t.teamID = x.teamID
            WHERE t.teamID IS NULL AND x.yearID > 2000"""
        ).fetchall()
        if teams:
            sys.exit(f"{table} has teams that are not in Teams: {teams[:5]}")


def read_aliases():
    return json.loads(ALIASES.read_text()) if ALIASES.exists() else {}


def apply_aliases(db):
    """Give a base person the retroID that the base does not have."""
    for temp_id, player_id in read_aliases().items():
        db.execute(
            "UPDATE People SET retroID = ? WHERE playerID = ? AND retroID IS NULL",
            (temp_id.removeprefix(TEMP_PREFIX), player_id),
        )


def update_aliases(db):
    """Record temporary playerIDs of the last build that now have an official one."""
    if not OUTPUT.exists():
        return
    previous = sqlite3.connect(OUTPUT)
    old = previous.execute(
        "SELECT playerID, retroID FROM People WHERE playerID LIKE ?", (TEMP_PREFIX + "%",)
    ).fetchall()
    previous.close()
    now = people_by_retro_id(db)
    aliases = read_aliases()
    for temp_id, retro_id in old:
        match = now.get(retro_id, [])
        if len(match) != 1:
            sys.exit(f"Temporary player {temp_id} matches {match or 'nobody'} in the new database")
        if match[0] != temp_id:
            aliases[temp_id] = match[0]
    if aliases:
        ALIASES.write_text(json.dumps(aliases, indent=2, sort_keys=True) + "\n")
        print(f"{ALIASES}: {len(aliases)} aliases")


def main():
    if not BASE.exists():
        sys.exit(f"{BASE} is missing")
    partial = OUTPUT.with_suffix(".partial")
    shutil.copyfile(BASE, partial)
    db = sqlite3.connect(partial)
    try:
        apply_aliases(db)
        base_seasons, taken = {}, {}
        for layer in sorted(p for p in LAYERS.iterdir() if p.is_dir()):
            print(f"Layer {layer.name}")
            add_people(db, layer)
            ids = people_by_retro_id(db)
            for path in sorted(layer.glob("*.csv")):
                if path.name != "People.csv":
                    add_table(db, path, ids, base_seasons, taken)
        check(db)
        update_aliases(db)
        db.commit()
        db.execute("VACUUM")
        db.close()
        os.replace(partial, OUTPUT)
    finally:
        if partial.exists():
            partial.unlink()
    print(f"Built {OUTPUT}", flush=True)
    for script in METADATA_SCRIPTS:
        subprocess.run([sys.executable, str(ROOT / script)], check=True)


if __name__ == "__main__":
    main()
