# CLAUDE.md - hof-golf

## Project Overview

Baseball Hall of Fame guessing/trivia game built with Expo and React Native. Early stage — currently has the default Expo template scaffolding with a Lahman Baseball Database ingestion pipeline.

## Tech Stack

- **Framework**: Expo SDK 58 (preview) with Expo Router (file-based routing)
- **Language**: TypeScript (strict mode)
- **UI**: React Native 0.88, React 19.3, react-native-reanimated, react-native-gesture-handler
- **Data**: Lahman Baseball Database (SQLite) plus layers from other sources (2026 from Retrosheet). `python3 lahman/build.py` builds `lahman/db/database.sqlite` and the player lists in `src/metadata`. Never edit the built files. Read `lahman/README.md` before you change data or add a Lahman release
  - `plugins/with-lahman-database.js` embeds `lahman/db/database.sqlite` in the native binary (iOS bundle resource, Android asset) under a hashed name. `src/components/lahman-database-provider.tsx` copies it into the SQLite directory on first launch. Web still imports it as a Metro asset. After a database update, make new builds: the fingerprint changes.
- **Package Manager**: Bun (`bun.lock` present)

## Project Structure

```
src/
  app/              # Expo Router file-based routes
    _layout.tsx     # Root layout with ThemeProvider and the root Stack
    (tabs)/         # NativeTabs; each tab ((home), history, browse) has its own Stack (components/tab-stack.tsx) with a large title
    about.tsx       # Data credits, a modal from the info button on the home screen
    game/, team/, player/  # Screens pushed on the root Stack
  components/       # Reusable UI components
    ui/             # Shared primitives: Button, SegmentedControl, Section/GroupedRow (inset grouped lists)
  constants/
    theme.ts        # Colors, Fonts, Spacing constants
  hooks/            # Custom hooks (useColorScheme, useTheme)
  global.css        # Web font CSS variables
lahman/
  README.md         # How the layers work, and how to add a Lahman release
  base/lahman.sqlite  # Unchanged Lahman release
  layers/<name>/    # CSV rows from other sources, in Lahman columns, keyed by retroID
  build.py          # Base + layers -> db/database.sqlite, then the src/metadata scripts
  retrosheet.py     # Makes layers/retrosheet-<year>/ from retrosheet.org
  csv-to-sqlite.py  # Converts Lahman CSV files in csvs/ to base/lahman.sqlite (pandas)
  db/               # Built database (the app embeds it)
assets/             # Images, icons, splash screen
```

## Commands

```bash
bun start           # Start Expo dev server
bun run lint        # Run ESLint (expo lint)
bun run ios         # Start on iOS
bun run android     # Start on Android
bun run web         # Start on web
```

## App variants

`APP_VARIANT` selects the variant: unset = development (`HOF-DEV`), `preview`, `production`.
EAS gets it from the EAS environment of the build profile. Do not add it to `eas.json`.
Runtime version policy: `appVersion`.

## Cloud simulator skills

- `eas-sim-dev`: run and drive the app on an iOS cloud simulator with Metro.
- `eas-sim-pair`: iOS and Android cloud simulators at the same time (latest development builds, a dev server with a tunnel), each with its own agent-device config. Drive one with `.agents/skills/eas-sim-pair/ad.sh <ios|android> <verb>`.
- `eas-sim-verify-pr-ios` / `eas-sim-verify-pr-android`: validate a PR and comment the result.
- `eas-sim-preview-link`: post an iOS web preview link on a PR.

EAS project owner: `keithco`.

## E2E tests

[e2e](https://e2e.tester.army/docs) (TesterArmy) runs `tests/*.e2e.ts` through agent-device. `tests/hof-golf-regression.e2e.ts` plays a fixed HOF Golf route and checks the score.

- `e2e-regression-local`: local iOS Simulator or Android Emulator, with a video. Needs a release build of the preview variant.
- `e2e-regression-cloud-ios`: EAS cloud iOS Simulator. Needs an `e2e-ios-simulator` build of the current commit.
- `.eas/workflows/e2e-regression.yaml`: runs on the EAS macOS worker when a PR gets the `e2e-regression` label.
- Model: Claude through a GitHub Copilot login (`npx e2e login github-copilot`). On EAS, the `E2E_OAUTH_CREDENTIALS` secret (preview environment) holds a copy of `~/.config/e2e/oauth.json`. `ANTHROPIC_API_KEY`, if set, wins.
- `.e2e/cache` is committed: recorded agent steps replay without a model call. Commit changes to it.
- `tests/agent-device/*-golf-regression.ad` (HOF, Awards, Manager): fixed routes with known scores as deterministic agent-device scripts (no model). Each starts and ends on the "Choose a game..." screen, so they run alone or in sequence. They find elements by testID (`mode-*`, `pick-team-*`, `player-*`, `<batting|pitching>-season-*`, `roster-<year>-<team>`) and scroll instead of typing. Run one: `agent-device replay <file> --platform ios -e APP=<bundle id> --timeout 1200000` (tested with agent-device 0.22.23). Use `agent-device@latest` for EAS simulators: it must match the simulator host, and a host with a pinned `--package-version` cannot replay scripts. `.eas/workflows/agent-device-regression.yaml` runs all three on an EAS Simulator session when a PR gets the `agent-device-regression` label.
- Two agent verification workflows, for comparison. Each starts when a PR gets its label and tests the change on an EAS iOS Simulator:
  - `.eas/workflows/agent-session-verify-ios.yaml` (label `agent-session-verify`): a managed Agent Session (`type: agent`, Claude Code) with the Expo tools (`simulator_start`, `automation_*`). It has no shell. Its report is the agent's final message; the taps and screenshots are in the simulator session timeline.
  - `.eas/workflows/agent-script-verify-ios.yaml` (label `agent-script-verify`): built by hand from the Expo agentic workflows guides. `.eas/agents/start-session.sh` starts the session, `.eas/agents/run-agent.sh` runs the Claude Code CLI with agent-device (prompt: `.eas/agents/check-pr.md` + `app-facts.md`). Then `eas-simulator-evidence` publishes a public page at `https://hofgolf--pr-<number>-script.expo.app`. Needs `CLAUDE_CODE_OAUTH_TOKEN` or `ANTHROPIC_API_KEY` in the preview environment.
- Issue to PR ([guide](https://docs.expo.dev/agentic-workflows/issue-to-pr/)): when an issue gets the `agent-script-work-issue` label, the GitHub Action `.github/workflows/agent-label.yml` starts `.eas/workflows/issue-to-pr.yml`. `.eas/agents/make-change.sh` runs Claude Code in `change` mode (prompt: `.eas/agents/make-change.md`), pushes `agent/issue-<number>`, and opens a PR (`.eas/agents/github.mjs`). Add the `agent-script-verify` label to that PR to test it. Needs `GITHUB_TOKEN` and `GITHUB_REPOSITORY` in the preview environment, and the `EXPO_TOKEN` GitHub repository secret. The workflow runs from the default branch on GitHub.
  - Agent Session version: the `agent-session-work-issue` label starts `.eas/workflows/issue-to-pr-agent-session.yml` (same GitHub Action). A managed Agent Session (`type: agent`) makes the change in an Expo sandbox and uploads the patch and summary as the sandbox artifact `change`. The `open_pr` job downloads it through the agent run (`.eas/agents/agent-run-artifact.mjs`), applies it, pushes `agent-session/issue-<number>`, and opens a PR (`.eas/agents/open-agent-session-pr.sh`). The agent gets no GitHub token. Add the `agent-session-verify` label to that PR to test it.
- `.eas/workflows/expo-explore.yaml`: [Expo Explore](https://github.com/expo/explore) visual review, when a PR gets the `expo-explore` label or on demand (`eas workflow:run ... --ref <branch>`, optional `-F base= -F head= -F scope=all`). It runs `expo-explore capture` (not Explore's GitHub Actions workflows) in a full clone, hosts the report on EAS Hosting, and comments the link. Config: `.expo-explore/config.yaml` (deterministic, route parameters from the Lahman data). It builds the `explore` profile in the custom `explore` EAS environment (only `APP_VARIANT=preview`): Explore cannot build with secret-visibility variables, and every other environment has them.
- `.eas/workflows/observe-error-to-issue.yml`: when Expo Observe finds a new error group (`on.observe.new_error`), opens a GitHub issue with the `observe-error` label (`.eas/agents/github.mjs observe-error-issue`). If an open issue has the same fingerprint (the error is new in another environment), it adds a comment instead. Uses `GITHUB_TOKEN` and `GITHUB_REPOSITORY` from the preview environment. The trigger uses the workflow file on the default branch.
- Label-triggered workflows end with a `remove_label` job that calls `.eas/functions/remove-pr-label` (uses the `GH_TOKEN` EAS secret), so adding the label again starts a new run. Use the same function for any new label-triggered workflow.

## README

Keep `README.md` in this order: description, start the dev server, Features (short bullets), TODO (next major goals).
When a change adds a feature or completes a goal, update Features and TODO in the same change.

## README data credit

The Retrosheet statement on the About screen (`src/app/about.tsx`, the info button on the home screen) and in `README.md` is a license condition. Keep its words unchanged while the app has a Retrosheet layer.

## Key Conventions

- Path aliases: `@/*` maps to `./src/*`, `@/assets/*` maps to `./assets/*`
- Light/dark theme support via `Colors.light` / `Colors.dark` in `src/constants/theme.ts`: grouped `background` (page), `backgroundElement` (cards), brand `tint`, `success`/`warning`/`danger`. Use these, not hex values. `Radius` has the corner radii.
- Segmented controls with per-segment testIDs (the agent-device scripts tap `start-choose`, `timer-untimed`): keep `SegmentedControl` instead of a native picker. On iOS, agent-device cannot tap off-screen elements: keep mode options above the fold.
- Spacing system uses a scale: `Spacing.one` (4px) through `Spacing.six` (64px)
- Platform-specific files use `.web.tsx` suffix
- React Compiler and typed routes are enabled (`app.json` experiments)
- Import React Navigation APIs from `expo-router/react-navigation`, not `@react-navigation/*`
- ESLint uses `eslint-config-expo/flat`
