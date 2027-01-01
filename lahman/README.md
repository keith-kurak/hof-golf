# Baseball data

The app database is a Lahman release plus layers from other sources:

```
lahman/base/lahman.sqlite          an unchanged Lahman release
+ lahman/layers/<name>/<Table>.csv   rows from other sources
= lahman/db/database.sqlite          the file that the app embeds
```

```bash
python3 lahman/build.py
```

The build also writes the player lists and starting pools in `src/metadata`, and `latest-season.json`, which sets the last year in Browse. Commit all of these files. Never edit them by hand.

## Rules

- **The base wins.** A layer's rows for a table and season are used only while the base has no rows for that table and season. So a new Lahman release replaces a layer without a code change.
- **Layers use `retroID`.** The build finds the Lahman `playerID` through `People.retroID`. Do not use Baseball Reference IDs: they look like Lahman IDs, but some belong to a different person.
- **New people get a temporary `playerID`**, `retro-<retroID>`, until a Lahman release has them.
- **Errors stop the build** and the old database stays: an unknown `retroID`, a column that the base does not have, or two layers with the same table and season.

## Layers

A layer is a folder of CSV files. Each file has the name of a Lahman table and uses its column names, with `retroID` in place of `playerID`. `People.csv` has the biographies of new people.

`retrosheet-2026` has `People`, `Batting`, `Pitching`, `Appearances`, `Teams`, `Managers` and `AllstarFull`. To make it again:

```bash
python3 lahman/retrosheet.py 2026
python3 lahman/build.py
```

To check the calculations against a season that Lahman has: `python3 lahman/retrosheet.py 2025 --compare`.

Known gaps in the Retrosheet layer:

- No awards. To add them, make `lahman/layers/awards-2026/AwardsPlayers.csv` with the columns `retroID,awardID,yearID,lgID`. Use the `awardID` values that the base has, for example `Most Valuable Player`.
- All-Stars who were selected but did not play in the game are missing (18 of 81 in 2025).
- No postseason or fielding tables, and no pitcher `GIDP` or park factors. The app does not read them.

## Add a new Lahman release

SABR expects the release with 2026 in early 2027. It changes the schema, and SABR expects to also offer a legacy version with the old schema. Use the legacy version: the app's queries need the old schema.

1. Replace the base. Do one of these:
   - Copy the SQLite file to `lahman/base/lahman.sqlite`.
   - Put the CSV files in `lahman/csvs/` and run `python3 lahman/csv-to-sqlite.py` (needs pandas).
2. Run `python3 lahman/build.py`. Keep the old `lahman/db/database.sqlite` in place until then: the build reads the temporary IDs from it.
3. Read the output. For each table that has 2026 in the new base, the layer must show `0 rows (the base already has [2026])`. If a table still uses layer rows, the release does not have that table and season.
4. If the build stops because the base has no `retroID` for a person, find the official `playerID`, add `"retro-<retroID>": "<playerID>"` to `lahman/id-aliases.json`, and run the build again.
5. Check `git diff --stat src/metadata`. Update `src/metadata/hall-of-famers.json` by hand if there are new inductees. No script makes that file or `hof-free-teams.json`.
6. Update the player counts and year ranges in `src/metadata/game-modes.json` if they changed.
7. Delete `lahman/layers/retrosheet-2026` when no table uses it. If no Retrosheet layer is left, you can remove the Retrosheet statement from `src/app/about.tsx` and `README.md`.
8. Run the regression tests, then make new native builds. The database is in the binary, so an update alone cannot deliver it.

### Temporary IDs in saved games

The build writes `lahman/id-aliases.json`, which maps each temporary `playerID` to the official one. The app does not read it now, and it does not need to:

- Finished games show saved names and points. No code reads `pickedPlayerID`.
- Active games compare target IDs, but a player who is new in 2026 is not a target in HOF, Awards or Manager Golf.

Use the file to update saved games on launch if you do one of these before the release:

- Turn on All-Star Golf. Update `seenTargets` and `targetsFound` in the active game. Without this, a player can count twice.
- Link a picked player in History to the player screen. Update `pickedPlayerID`.

## Add the next season

1. When Retrosheet publishes the season (December), run `python3 lahman/retrosheet.py <year>`, then `python3 lahman/build.py`.
2. Compare the managers and standings with another source. In 2026, Retrosheet had the wrong Cora as the Boston manager (`MANAGER_CORRECTIONS` in `retrosheet.py`).
3. Check the team names if a team moved: they come from the newest season in the base.
4. Update the year ranges in `src/metadata/game-modes.json` and the season in the home screen credit.
