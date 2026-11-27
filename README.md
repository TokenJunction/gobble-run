# Fowl Protocol: Kitchen Zero

[![make.fun turkey-run-game-01](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/TokenJunction/gobble-run/rank.svg)](https://make.fun/bounty/turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/TokenJunction/gobble-run/reward.svg)](https://make.fun/bounty/turkey-run-game-01)

A 3D turkey escape game for the browser. Thanksgiving Eve, half past six: Chef Silas Crumb has the
cleaver out, the oven is already hot, and the only road out of the farm runs twelve hundred metres
through the kitchen, the courtyard and the timberline to a portal in the trees.

![Fowl Protocol](screenshots/02-kitchen-chase.jpg)

## The run

You are Kip Vance. Chef Silas is behind you with a cleaver, and the road ahead is the kitchen he
means to cook you in.

Before the run, on the title: pick a **turkey build** (Glider Plumage, Iron Spurs, Gravy Blaster) and a
**run mutator** (Butcher Blitz, Open Hearth, Pro Chase Cam). The builds change how Kip flies, fights
or dashes; the mutators make the farm harsher and pay more for it.

- **WASD / arrows** change lane and duck, **Space** flutters (jump), **Shift** burns a panic dash.
- **Mouse + click** opens a parry window: 320 ms, and the first 140 ms of it is perfect. Aim at the
  blade and click — a perfect deflection sends it back out along your reticle at 2.5× speed, resets
  the dash, and lands 38 ms of hitstop. A covered deflection still sends it back, just slower.
- **G** is the war gobble: score, and a little more distance between you and him.
- **P** freezes the game and hides the HUD, for a clean capture.
- **Touch** (phones): swipe left or right to change lane, up to flutter, down to slide, tap to parry.
  A jump press buffers for 100 ms, so one made just before landing still fires.

The title is the same kitchen you are about to run through. The **gravy boat** cycles the build, the
**oven dial** sets the heat, the **prism** switches the camera between Chase and Tactical, and `V`
flips the whole look to Cyber-Noir. Pressing `Space` dollies the camera down behind Kip's shoulders
in 0.62 seconds and hands over control without a cut; the world is at full speed when it lands.

Under the pointer is a reticle, and it lights cyan with a dashed reach ring whenever a thrown blade
is inside parry range. The gap to Silas is a meat thermometer — empty is SAFE, full is WELL DONE —
and the edges of the frame warm as he closes. Caught or escaped, the report orbits the final frame
until you press `R`.

Corn is the only thing that buys road — every ear pushes Silas back. Every hit costs you three
metres of it, and he is never far enough behind. Reach zero and he has you.

- **The Kitchen** to 400 m: brick ovens with their doors open, butcher-block road, thrown blades.
- **The Forked Courtyard** to 800 m: hay, pumpkins, and the Pantry Protocol draft — three cards,
  pick one, and the whole act changes its rules.
- **The Autumn Timberline** to 1200 m: pines, cold light, and the portal.

## The screenshots

Four renders of the real game, staged through `?shot=` with the game's own rules and its autopilot
(see `shots.json`). The first by name is the cover.

| | |
|---|---|
| `01-cover-title.jpg` | the title over the living countertop: the boat, the dial and the prism, with the build and mutator chips |
| `02-kitchen-chase.jpg` | mid-run: the reticle locked on an airborne blade, the callout, the thermometer, an oven lit |
| `03-pantry-draft.jpg` | the Pantry Protocol draft over the live courtyard |
| `04-escaped.jpg` | the report after the portal takes you |

## Running it

```sh
node serve.ts          # http://localhost:8080
```

The game is plain files under `game/` and loads nothing from the network: Three.js and Rapier are
vendored beside it, every texture is painted into one 512×512 canvas at boot, and every sound is
synthesised with Web Audio.

For the entry itself, Node 22 and the vendored make.fun library do the rest:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That copies `game/` and `screenshots/` into the output directory and writes `dossier.json`, the
summary the judge reads. To check the three rules that are easy to break by accident — zero network
calls, four 1280×720 screenshots under 256 KiB, and a byte-identical dossier across two builds —
run `node verify-bounty.mjs`.

## How it is built

`game/js/` is one responsibility per module:

| Module | What it owns |
|---|---|
| `main.js` | boot, the frame loop, input, screens, the staged captures |
| `palette.js` | the six-tile procedural atlas and the painted sky |
| `perfGovernor.js` | the 12 ms frame budget and the pixel-ratio ladder |
| `lightingEngine.js` | sun, shadow map, oven lights, and the two studio looks |
| `physicsWorld.js` | Rapier: Kip's capsule, static colliders, CCD blades, contacts |
| `turkeyRig.js` | Kip's model and every animation he has |
| `farmerAI.js` | Chef Silas, his chase, his tells and his throw |
| `sabotageSystem.js` | every hazard and every prop, in instanced pools |
| `pantryDraft.js` | the three-card draft between acts |
| `killCamBuffer.js` | the 180-frame replay buffer, one Float32Array |
| `countertopCustomizer.js` | the living countertop and its three clickable props |
| `customization.js` | the three turkey builds and the three run mutators |
| `particles.js` | feathers and embers, one pooled Points cloud |
| `diegeticHud.js` | the HUD and every line of interface text |
| `feel.js` | hitstop, slow motion, screen shake |
| `combatMomentum.js` | the parry window and its perfect core, heat, and the style rank |
| `audioSynth.js` | every sound, synthesised |
| `storyMap.js` | the run's numbers and its three acts |

Perfect parries bank heat and build a style rank, D through S; coast and the rank decays. A full heat
gauge starts six seconds of Overdrive — 1.3× speed, double points, and a scanline across the frame.

Performance notes: the scene holds 45–55 draw calls and around 11k triangles, hazards and props are
instanced pools, and the frame loop allocates nothing. `perfGovernor.js` scales the pixel ratio from
the device ceiling down to 0.45×, redraws the one 1024 shadow map every second or third frame once it
has stepped down, and `compileAsync` warms every shader on the countertop before a run can start.

## Licence

MIT. See [LICENSE](LICENSE).
