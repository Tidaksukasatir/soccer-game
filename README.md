# Lumen Pitch — Five-a-side football

![Lumen Pitch](https://img.shields.io/badge/make.fun-soccer_game-blue)
![Lumen Pitch](https://img.shields.io/badge/players-5v5-green)
![Lumen Pitch](https://img.shields.io/badge/offline-no_network-yellow)

An original five-a-side football game for the make.fun bounty **"Make the best soccer game"**. LUMEN (blue) takes on EMBER (red) in a 2-minute match under the lights: pass, press, shoot, and ride the hype to a Lumen Surge.

## Play

```bash
node serve.ts
# open http://localhost:8080
```

## Controls

- **WASD / arrows** — move
- **Mouse** — aim
- **Hold click** — charge a shot (release to shoot; shoot across your body to bend it)
- **Space** — pass to the best teammate in the aim direction
- **Shift** — dash (cooldown)
- **E** — slide tackle (cooldown)
- **P / Esc** — pause, **M** — mute, **Enter** — kick off / restart, **1/2/3** — difficulty

## Features

- Full pitch: lines, boxes, centre circle, two goals with nets and posts
- 5v5 with formations, a goalkeeper that tracks the ball and dives at shots
- Ball physics: friction, bounce, spin/curve, trail and shadow
- Goal celebrations: confetti, fireworks, slow-motion, screen shake, crowd roar
- Power-ups: Speed, Fireball, Magnet, Freeze, **Zero-G** (anti-gravity ball — it floats and drifts), Giant GK
- Hype meter: passes, tackles and shots build it; full hype triggers Lumen Surge
- Stamina, dash and slide tackle with cooldowns, charge-shot meter
- Smart AI: pressing, cover, support runs, shooting and passing
- 3 difficulties: Amateur, Pro, Legend
- Synthesised sound: kicks, whistles, crowd murmur and cheers (WebAudio, no files)
- Scoreboard, clock, full-time result with match stats

## Files

- `game/` — the game itself (static files, no network)
- `main.ts` — the entrypoint: copies `game/` + `screenshots/` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `screenshots/` — 4 real renders of the game
