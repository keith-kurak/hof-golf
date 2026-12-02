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
- Browse team rosters by year
- Search players and view career stats
- Player awards (MVP, Cy Young, Rookie of the Year, Gold Glove, All-Star) by season; each game mode can show or hide them
- Offline Lahman database (SQLite)
- Expo Observe: error reporting, startup and navigation metrics, and a `game.start` event; a new error opens a GitHub issue
- Developer screen (tap the "HOF Golf" title 8 times) with a button that triggers a JS crash, to test Expo Observe
- Native look: large titles, native header search, inset grouped lists, SF Symbols / Material icons, brand tint, light and dark mode

## TODO

- Filter for history and results
- Haptics
