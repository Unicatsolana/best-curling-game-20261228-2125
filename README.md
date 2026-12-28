# Button & Brush

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/Unicatsolana/best-curling-game-20261228-2125/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/Unicatsolana/best-curling-game-20261228-2125/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A four-end curling match in the browser. You skip Ember (red handles)
against Rime of Frost (blue), eight stones an end, hammer passing to
the team that does not score.

## Play

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
python3 -m http.server -d game 8080
```

- Mouse sets the broom line; the dashed curve is the stone's predicted
  path with the current weight and handle.
- Wheel or arrow keys set weight, from guard weight through draw and
  hack weight to a firm takeout.
- Q/E sets the handle. In-turn and out-turn curl the stone opposite
  ways, and the bend sharpens as the stone slows.
- Click or Enter delivers. Hold the mouse button or Space while your
  stone runs to sweep: the brushes add length and hold the line, and
  leave a polished trail on the pebble.
- P pauses, R restarts, H shows help, T opens target practice,
  1/2/3 set the Frost skip's level, M mutes.

The Frost skip reads the house before every stone: it guards a lead,
draws against the hammer, freezes onto shot stone when a takeout would
open the house, and clears counting stones late in the end. It picks
aim, weight and handle by simulating whole deliveries on the same
physics the live game runs, then executes with an error sized to its
level. Hog rule and the free guard zone are enforced.

## Layout

- `game/` static files, no build step, no network: `index.html` plus
  one module per job under `game/src/` (stone physics, end scoring,
  the AI skip, match flow, sweeping, input, audio, rendering).
- `screenshots/` four renders of the game itself (`?shot=1..4` stages
  the positions deterministically).
- `main.ts` copies `game/` and `screenshots/` to `/output` and writes
  `dossier.json` with the vendored make.fun library.
- `tests/run-tests.mjs` headless checks over the game modules:
  `node tests/run-tests.mjs`.

Sound is WebAudio oscillators and filtered noise, built on the first
click. No external assets.

MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?ref=e576rhpe&utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
