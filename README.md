# When the Mountain Calls — the ASCII Roguelike

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Wwwxxxyy166/mountain-calls-roguelike/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Wwwxxxyy166/mountain-calls-roguelike/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

One adventurer (`@`) crosses a seeded mountain pass of **nine connected
regions** — Foothills, Pinewood, the Scree, Frozen Lake, Ice Cave, the
Ridge, Old Shrine, the Summit, the Far Slope — one keyboard turn at a time.
Each seed sets exactly one quest: **recover the Sun Relic**, **break the
curse**, or **drive out the Hollow Bear**. A clue stone near the start
always tells the truth about which quest, where it waits, and what gear it
wants. Gear found in the pass answers named dangers: a lantern for cave
darkness, crampons for lake ice, a rope for the ridge cliff, a warm cloak
for the cold, a silver bell for curse and beast. Taking the quest raises a
storm that changes the pass — avalanches, cracked ice, fresh hunters,
faster cold — for the walk home. Death ends the run and reports its
outcome.

## Ordinary encounters are the game

Every common enemy is a different tactical problem, and terrain is a weapon
for both sides:

- **Wolves** hunt in packs and flank: +2 damage per packmate beside you.
  Back against rock or pine, or throw a stone to break the pack.
- **Lynxes** hide and ambush for double damage. A flare reveals them.
- **Snow wraiths** keep their distance and shoot down clear sight-lines.
  Pines and rock are cover; break line of sight or close diagonally.
- **Yeti** move every other turn, hit hard, and knock you back. Kite them;
  let deep snow and crevasses work for you.
- **Acolytes** heal their allies from behind them. Reach the healer first,
  or stun it with a stone.
- **Ice imps** slide on ice and strike from the slide. Shove things onto
  ice and into crevasses.

Warmth is a clock, stamina gates snow and shoves, and stones, flares and
rations are limited — every fight is a small budget decision.

## Controls

| Key | Action |
|---|---|
| Arrows / WASD / vi keys | Move (bump an enemy to attack) |
| `.` or Space | Wait |
| `b` | Brace: half damage, regain stamina and warmth |
| `t` + direction | Throw a stone (knockback + stun) |
| `v` + direction | Shove an enemy (3 stamina) |
| `F` | Flare: reveal lynxes, blind wraiths |
| `e` | Eat a ration (+6 HP, +25 warmth) |
| `r` | Ring the silver bell |
| `?` | Help |
| `R` / `N` | Restart this seed / new seed |

The seed is shown on screen and in the URL (`?seed=`), so any run can be
shared and replayed exactly.

## Run it

Static files, no build step, no libraries, no network:

```sh
node serve.ts        # then open http://localhost:8080
# or: python3 -m http.server -d game
```

`main.ts` (Node 22) is the make.fun hand-in: it copies `game/` and
`screenshots/` to `/output` and writes `dossier.json` with the vendored
make.fun game library. Locally: `MAKEFUN_OUTPUT_DIR=out node main.ts`.

## Layout

- `game/src/rng.js` — seeded randomness; same seed, same mountain.
- `game/src/data.js` — the nine regions, terrain, gear, enemies, quests.
- `game/src/world.js` — pass generation, clue, storm transformation.
- `game/src/engine.js` — turn rules and enemy behaviours (no DOM).
- `game/src/render.js` — ASCII canvas, panel, minimap, screens.
- `game/src/shots.js` — the four screenshot scenes (`?shot=cover|quest|return|end`).
- `game/src/main.js` — keyboard input and screens.

Screenshots in `screenshots/` are real browser renders of the scenes in
`shots.json` (`?shot=cover|quest|return|end&seed=7`): the wolf-pack cover
encounter, the clue-and-gear plan, the storm-changed return, and a won
run's outcome.

Original work; all art is ASCII drawn in code. MIT licensed.
