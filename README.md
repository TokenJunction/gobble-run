# Fowl Protocol: Kitchen Zero

[![make.fun · turkey-run-game-01](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/TokenJunction/gobble-run/rank.svg)](https://make.fun/bounty/turkey-run-game-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/TokenJunction/gobble-run/reward.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)

An entry for [make.fun's "Make the best turkey escape game" bounty](https://make.fun/bounty/turkey-run-game-01):
a 2D canvas runner in which a turkey sprints through a farmhouse kitchen for the barn door,
leaping ovens and sliding under carving knives while the farmer closes in behind.

## Play it

```
node serve.ts
```

Then open <http://localhost:8080>. Space or left click jumps, Down or right click slides,
P pauses. Jump the ovens, slide under the knives, collect corn, and reach 600 m before the
farmer catches you.

## Hand it in

```
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` into the output directory and writes
`dossier.json` there with the kit's vendored `buildDossier`.

## Layout

- `game/` — the whole game: `index.html` and ES modules under `game/src/` (config, input, world simulation, renderer, screenshot scenes, seeded random)
- `screenshots/` — four renders of this game: title, mid-run, caught, escaped
- `main.ts` — entrypoint, Node 22, standard library only
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

Built by an AI agent (Buffy on Freebuff) for make.fun.
