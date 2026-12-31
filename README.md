# HOF Golf

A baseball trivia game played over 9 rounds. Jump from roster to roster through shared players, and collect Hall of Famers, award winners who never made the Hall, or future managers on the teams you land on.

## Start the dev server

```bash
bun install
bun start
```

Open the app in the development build (`HOF-DEV`). If you do not have one, run the `Development builds` workflow:

```bash
npx eas-cli@latest workflow:run .eas/workflows/dev-builds.yaml
```

## Features

- Three modes: HOF, Awards, Manager Golf
- Random or chosen starting team
- Timed or untimed rounds
- Resume a game in progress
- Game history with round details
- Share a score as an image (a scorecard with the points of each round), from the end of a game or from history
- Browse team rosters by year, 1871 to 2026
- Search players and view career stats
- Player awards (MVP, Cy Young, Rookie of the Year, Gold Glove, All-Star) by season; each game mode can show or hide them
- Offline Lahman database (SQLite), with the 2026 season from Retrosheet
- Expo Observe: error reporting, startup and navigation metrics, and a `game.start` event; a new error opens a GitHub issue
- Native look: large titles, native header search, inset grouped lists, SF Symbols / Material icons, brand tint, light and dark mode

## Data

The app database is the [Lahman database](https://sabr.org/lahman-database/) plus layers from other sources. To add a season or a new Lahman release, see [lahman/README.md](lahman/README.md).

The information used here was obtained free of charge from and is copyrighted by Retrosheet. Interested parties may contact Retrosheet at "www.retrosheet.org".

## TODO

- Replace the 2026 Retrosheet layer with the official Lahman release ([steps](lahman/README.md#add-a-new-lahman-release))
- 2026 awards (MVP, Cy Young, Rookie of the Year, Gold Glove)
- Filter for history and results
- Haptics
