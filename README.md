# Emberfall Tactics — Lantern Company

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Sesshomaru-9/emberfall-tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Sesshomaru-9/emberfall-tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete, original turn-based tactics campaign that plays offline in a
desktop browser from static files. Lead five lantern heroes — Bram the
knight, Wren the archer, Mira the ember mage, Sol the cleric and Pip the
scout — across three hand-built maps (Ember Ford, Ruins of the Bell,
Gloomkeep Gate) against thorn imps, hex acolytes, stone wardens and the
Gloom Warlord. Every map ends: defeat the whole enemy force before your
company falls.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `game/index.html`.
No network requests, no build step, no dependencies, no image or audio
assets — every sprite is drawn in code and every sound is synthesized.

## Controls

- **Click a hero (▼)** — blue tiles show where they can move (path preview
  follows your mouse); click one to move, **U** undoes the move
- **Click a red foe** — attack, with a damage / hit% / crit% forecast and
  counterattack warning before you commit
- **Click a hurt ally** with Sol selected — heal instead of attacking
- **Q / Ability button** — Shield Bash (stun), Volley, Ember Nova,
  Dawn Mend, Slip Away (strike + dash), each on a round cooldown
- **Tab** next hero · **E** wait · **Space** end turn · **H** help ·
  **M** mute · arrows/WASD + Enter for full keyboard play

## The game

- 11×8 grid, five hero classes vs six foe types, each with HP/ATK/DEF/
  SPD/MOVE/RANGE/CRIT, distinct ranges (archer 2–3, mage/cleric 1–2,
  melee 1) and a signature ability.
- Terrain that matters: pine forest (+2 DEF, +15 avoid, costs 2), hills
  (+1 bow/magic range), rivers crossed only at plank bridges, ruins that
  block movement, and lantern forts that heal 4 HP a round.
- Turn order strip by SPD; foes act fastest-first in the enemy phase.
  The AI weighs expected damage, kills, hunting the cleric, cover and
  counterattack risk before it moves.
- Counterattacks, crits, misses, stun, XP and level-ups that carry
  between maps, par rounds, score, stars, battle log, damage forecast,
  animated moves/projectiles/particles, and synthesized WebAudio sound.

## Layout

- `game/index.html` + `game/src/*.js` — the game (config, random, audio,
  render, main)
- `main.ts` — Node 22 hand-in program: copies `game/` and
  `screenshots/` to `$MAKEFUN_OUTPUT_DIR` (or `/output`) and writes
  `dossier.json` via `vendor/makefun-game.ts`; never writes to the repo
- `screenshots/` — 4 real renders of the game (`?shot=play|menu|battle|victory`)
- `shots.json` — the screenshot scenes used

## License

MIT (see `LICENSE`).
