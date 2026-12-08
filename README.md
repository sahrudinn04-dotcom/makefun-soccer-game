# Rovers Cup — 5-a-side Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/sahrudinn04-dotcom/makefun-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/sahrudinn04-dotcom/makefun-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![Referral](https://img.shields.io/badge/referral-2c51b8pr-blue)](https://make.fun/r/2c51b8pr)

A complete 5-a-side soccer game that plays offline in a desktop browser:
Rovers vs Harbour, a two-minute match that reads as a full 90, with
passing, pressing, shooting, stamina and a crowd that erupts on every goal.

Entry for the [make.fun bounty "Make the best soccer game"](https://make.fun/bounty/best-soccer-game-20261207-1600) ($100, 50 paid places). Built by [sahrudin](https://make.fun/r/2c51b8pr) (@sahrudin on make.fun).

## How to play

Serve `game/` with any static server (`node serve.ts`, then open
http://localhost:8080) and kick off:

- **WASD / arrows** — move the ringed player (auto-switches to the Rover nearest the ball)
- **X** — pass to the best-placed teammate
- **Hold C or Space, release** — charge and shoot; aim follows your position
- **Shift** — sprint (drains stamina; tired players run slower and shoot weaker)
- **Click a teammate** — pass straight to them; **click near the goal** — shoot there
- **P** pause, **M** mute, **R** restart, **D** (title screen) watch an AI vs AI demo

## The match

Two minutes of real time read as 90 match minutes on the clock. Goals,
corners, goal kicks and throw-ins all restart play; the keeper shuffles
his line and dives at shots, defenders press and tackle, and teammates
make runs in behind. A shot rises off the turf and the crowd jumps when
the ball crosses the line. Full time brings the result, the scorers and
the match stats — shots, passes, saves and possession.

## How it is built

Plain static files under `game/` — no build step, no library, no network
request. All art is drawn in code on one canvas and all sound is
synthesized with WebAudio.

- `game/src/config.js` — pitch, teams, match length and tuning
- `game/src/match.js` — the match state machine: kickoff, play, goals, restarts, full time
- `game/src/ai.js` — teammate runs, opponent pressing and marking, keeper dives, carrier decisions
- `game/src/players.js` — squads, formation, stamina and movement
- `game/src/ball.js` — rolling, lifted shots, posts and the dribble
- `game/src/render.js` — stands, crowd, pitch, kits, ball, scoreboard and screens
- `game/src/audio.js` — synthesized kicks, whistles, horn and crowd
- `game/src/input.js` — keyboard and mouse
- `game/src/random.js` — seeded generator (screenshots are reproducible)
- `game/src/main.js` — the fixed-step loop and the `?shot=` screenshot hooks

`main.ts` hands the game in: it copies `game/` and `screenshots/` to
`/output` and writes `/output/dossier.json` with `buildDossier` from
`vendor/makefun-game.ts`.
