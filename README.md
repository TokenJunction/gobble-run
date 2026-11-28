# Fowl Protocol: Kitchen Zero

[![make.fun turkey-run-game-01](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/TokenJunction/gobble-run/rank.svg)](https://make.fun/bounty/turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/TokenJunction/gobble-run/reward.svg)](https://make.fun/bounty/turkey-run-game-01)

A 3D turkey escape game for the browser. Thanksgiving Eve, half past six: Chef Silas Crumb has the
cleaver out, the oven is already hot, and the only road out of the farm runs twelve hundred metres
through the kitchen, the courtyard and the timberline to a portal in the trees.

![Fowl Protocol](screenshots/03-corn-and-silas.jpg)

## The run

You are Kip Vance. Chef Silas is behind you with a cleaver, and the road ahead is the kitchen he
means to cook you in.

Before the run, on the title: pick a **turkey build** (Glider Plumage, Iron Spurs, Gravy Blaster) and a
**run mutator** (Butcher Blitz, Open Hearth, Pro Chase Cam). The builds change how Kip flies, fights
or dashes; the mutators make the farm harsher and pay more for it.

- **W / S, or up / down** set the throttle: 13 m/s at the start, ramped to a 30 m/s cap as the odometer
  grows, and 12 m/s in reverse. Release and you coast to 0 inside 0.35 s; braking bites harder than
  accelerating, +12 m/s² up and −18 m/s² down.
- **A / D, left / right, or the mouse** steer, continuously: 9 m/s sideways, eased at 13/s, never snapped
  to a lane. Kip banks 0.16 into the lean and the camera rolls a quarter of that.
- **Space** flutters (jump), **Shift** burns a panic dash.
- **Ctrl** sneaks, **E** hides behind a hay bale, and **T** vents a nearby oven to pull Silas toward the clank.
- **Mouse + click** opens a parry window: 320 ms, and the first 140 ms of it is perfect. Aim at the
  blade and click — a perfect deflection sends it back out along your reticle at 2.5× speed, resets
  the dash, and lands 38 ms of hitstop. A covered deflection still sends it back, just slower.
- **G** is the war gobble: score, and a little more distance between you and him.
- **P** freezes the game and hides the HUD, for a clean capture.
- **Touch** (phones): swipe left or right to steer, up to flutter, down to slide, tap to parry.
  A jump press buffers for 100 ms, so one made just before landing still fires.

The road does not push you forward. World scroll runs at `max(6, your forward speed)`, so stopping keeps
the rows arriving at 6 m/s, while the odometer and the score count forward motion only — backpedalling
earns and costs nothing.

Standing still is a real choice with a real price. Hold under 5 m/s for 1.6 s and Silas stops trailing
you and commits to a flank: he crosses for 1.15 s to the side of the road you are furthest from, holds
3.2 m off your x, closes at 1.9 m/s while you are under 4 m/s, and throws every 2.1 s at wherever you
actually are rather than at a lane. `HE'S FLANKING` calls it, the HUD's bearing arrow points at his
side, and within 2.2 m across and 1.6 m in z he has you. Get back above 12 m/s for 1.2 s and he falls
back to the verge over 0.8 s. An idle player with no parry ready is caught inside twelve seconds.

The title is the same kitchen you are about to run through. The **gravy boat** cycles the build, the
**oven dial** sets the heat, the **prism** switches the camera between Chase and Tactical, and `V`
flips the whole look to Cyber-Noir. Pressing `Space` dollies the camera down behind Kip's shoulders
in 0.62 seconds and hands over control without a cut; the world is at full speed when it lands.

Under the pointer is a reticle, and it lights cyan with a dashed reach ring whenever a thrown blade
is inside parry range. The gap to Silas is a meat thermometer — empty is SAFE, full is WELL DONE —
and the edges of the frame warm as he closes. Caught or escaped, the report orbits the final frame
until you press `R`.

Corn buys road — every ear is 25 points and pushes Silas back. A hit costs a life, 2.9 m of gap and
the combo, then grants 1.35 s of invulnerability; a flank catch costs a life like any hit. At zero
lives the run enters its death sequence. Deflecting the cleaver scores, 120 for a covered parry and
240 for a perfect one.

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
| `02-the-barn.jpg` | the opening: Kip on the barn boards, stall rails and lanterns either side, the lit doorway ahead |
| `03-corn-and-silas.jpg` | mid-run in the cornfield: the reticle locked on an airborne blade, the callout, the suspicion meter, Silas behind |
| `04-escaped.jpg` | the report after the portal takes you |

## Running it

Serve `game/` with any static HTTP server and open its `index.html`. Opening `game/index.html`
as a file will not load the ES modules in Chrome. The clean-room start pack does not ship a
`serve.ts`; if you write one, `node serve.ts` is the local command.

The game is plain files under `game/` and loads nothing from the network: Three.js and Rapier are
vendored beside it, every texture is painted into one 512×512 canvas at boot, and every sound is
synthesised with Web Audio.

### Transcript checkpoint (before building)

Run this as soon as the traced chat is open, before writing game code. If the clean-room folder is
not a Git repository yet, run `git init -b main` and add the GitHub remote first; `bundle` needs a
repository.

```sh
node kit/turkey-run-game-01-kit/cli/makefun.mjs bundle --repo . --out transcripts.tar.gz --effort high --dry-run
```

It should report one session `matched to the repository`, the typed opening prompt, **`system prompt:
in-session`**, the collected instruction files and no `missing:` lines. If any of that is wrong, stop
and fix the trace before building; waiting until the end of the session is too late for this check.

**If it finds no Freebuff session**, the search is looking in the wrong place and no change to the game
fixes it. `bundle` reads `~/.config/manicode`, `manicode-dev` and `manicode-test`, plus
`$FREEBUFF_CONFIG_DIR` when that holds an absolute path, and takes a chat folder there that holds a
`chat-messages.json`, with its `trace.jsonl` and `run-state.json` beside it. Find the folder that really
holds this chat:

```powershell
Get-ChildItem $env:USERPROFILE -Recurse -Filter chat-messages.json -ErrorAction SilentlyContinue |
  Select-Object -First 5 FullName
```

Then point the same command at it, without moving anything:

```powershell
$env:FREEBUFF_CONFIG_DIR = "C:\Users\<you>\.config\manicode"   # the folder those chats sit under
node kit/turkey-run-game-01-kit/cli/makefun.mjs bundle --repo . --out transcripts.tar.gz --effort high --dry-run
```

The variable is read when `bundle` runs, so Freebuff does not need relaunching, and a relative value is
ignored. The flag form is `--zazen-dir <dir>`; for one chat, `--session <path to chat-messages.json>` adds
that file whole on top of the search, and `--session ... --no-discover` takes exactly the files named.
Two things this cannot rescue: a chat begun with `/new` inside a running Freebuff, whose trace holds no
system prompt, and a session file that was copied, moved or edited to fit — leave the record where the
CLI wrote it and point at it there.

### Build the entry

Use a fresh output directory: `main.ts` copies into it and does not remove files from an earlier run.

PowerShell (Windows):

```powershell
Remove-Item -Recurse -Force out -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force out | Out-Null
$env:MAKEFUN_OUTPUT_DIR = "out"
node main.ts
Remove-Item Env:MAKEFUN_OUTPUT_DIR
```

POSIX:

```sh
rm -rf out && mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```

That copies `game/` and `screenshots/` into the output directory and writes `dossier.json`, the
summary the judge reads.

`verify-bounty.mjs` is a convenience script from this working copy; it is not part of the kit or the
start pack. The authoritative pre-flight is the kit's own gate. From the repository root that the
transcript checkpoint initialized, build the pre-flight bundle and check the working tree:

```sh
node kit/turkey-run-game-01-kit/cli/makefun.mjs bundle --repo . --out transcripts.tar.gz --effort high
node kit/turkey-run-game-01-kit/cli/makefun.mjs check --kit kit/turkey-run-game-01-kit --repo . --worktree --transcripts transcripts.tar.gz
```

The `--worktree` check tests the files you just built before you commit them. Once the entry is
committed, run the same command without `--worktree` to test the exact commit you will submit.

### Commit and submit

The kit, the output folder, the capture folder, the brief and the transcript archive are inputs or
artifacts, not entry files. Keep them out of the commit; the start pack's `.gitignore` already does,
and it also ignores `wallet.json`. Keep the keypair one level up, outside the repository, at
`../wallet.json`; every command below names that path.

The entry repository is `TokenJunction/gobble-run`, and the three badge URLs at the top of this file
already point at it and at this competition's page, so neither the badges nor the submit URL needs
editing.

1. Set the About before the first push (or do it in the repository's **Settings → About**):

   ```sh
   gh repo edit TokenJunction/gobble-run --homepage "https://make.fun/bounty/turkey-run-game-01" --add-topic makefun
   ```

2. Initialize the repository only if the clean-room folder is not one yet, then commit the files that
   `HEAD` will name. In either shell:

   ```sh
   git init -b main                        # only if this is not a repository yet
   git add -A
   git commit -m "Fowl Protocol: Kitchen Zero"
   ```

   Then push with the start pack's `shots/push-main.ps1`, from the top of the repository:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\shots\push-main.ps1
   ```

   This is the supported push step, and it runs before the gate rather than after: the commit it
   publishes is the one `check` and `submit` then name. It refuses to start when there is no commit,
   writes the remote URL itself (adding `origin`, or repointing it, and putting the old URL back if a
   check fails), verifies the stored URL character for character, checks that the remote answers,
   pushes `HEAD:main` whatever branch is checked out, and reads `refs/heads/main` back, failing unless
   it equals `HEAD`. Success is one line: `done: origin/main is <short> (<sha>)`. Anything else is a
   failure to fix, not a push to repeat blindly. The file sits in `shots/`, which `.gitignore` keeps
   out of the entry, so it exists only on the machine you push from; `-RepoUrl`, `-Remote` and
   `-Branch` override its defaults.

   Where the script is not available (a POSIX shell, or no PowerShell), the same push by hand:

   ```sh
   git remote add origin https://github.com/TokenJunction/gobble-run   # only if `git remote -v` lists none
   git push -u origin main
   git rev-parse HEAD && git ls-remote origin refs/heads/main   # both lines must print the same sha
   ```

   Check the sha before moving on either way: everything after this tests and submits the commit on
   `main`, and a push that landed something else leaves you testing the wrong tree.

3. On the committed tree, refresh the bundle, run the gate **without** `--worktree`, and submit the
   commit that is on `main`.

   POSIX:

   ```sh
   node kit/turkey-run-game-01-kit/cli/makefun.mjs bundle --repo . --out transcripts.tar.gz --effort high
   node kit/turkey-run-game-01-kit/cli/makefun.mjs check --kit kit/turkey-run-game-01-kit --repo . --transcripts transcripts.tar.gz
   node kit/turkey-run-game-01-kit/cli/makefun.mjs submit --competition turkey-run-game-01 --repo-url https://github.com/TokenJunction/gobble-run --commit "$(git rev-parse HEAD)" --title "Fowl Protocol: Kitchen Zero" --bundle transcripts.tar.gz --keypair ../wallet.json
   ```

   Windows (PowerShell):

   ```powershell
   $commit = (git rev-parse HEAD).Trim()
   node kit/turkey-run-game-01-kit/cli/makefun.mjs bundle --repo . --out transcripts.tar.gz --effort high
   node kit/turkey-run-game-01-kit/cli/makefun.mjs check --kit kit/turkey-run-game-01-kit --repo . --transcripts transcripts.tar.gz
   node kit/turkey-run-game-01-kit/cli/makefun.mjs submit --competition turkey-run-game-01 --repo-url https://github.com/TokenJunction/gobble-run --commit $commit --title "Fowl Protocol: Kitchen Zero" --bundle transcripts.tar.gz --keypair ..\wallet.json
   ```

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
