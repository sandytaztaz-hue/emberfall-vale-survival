# emberfall-vale-survival

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/sandytaztaz-hue/emberfall-vale-survival/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/sandytaztaz-hue/emberfall-vale-survival/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

EMBERFALL VALE — 5 nights, 3 wolves, 12 craftables, 6 upgrades, 4 events. Arka, a young forager, is stranded in a pine valley and must survive five nights against three named wolves — Greymaw the alpha, Ash the swift, and Bramble the brute. Chop pines and gather berries by day, build a campfire, lean-to, spike wall and palisade at dusk, and defend the firelight at night with torch and axe. Between nights, Old Fen the wandering trader sells 6 upgrades for pelts and points, and named events — Storm Front, Blood Moon, Aurora Night — change what is safe. A complete survival game with a day/night cycle, health/hunger/warmth, an 8-slot inventory, cooking, crafting, a shop, 3 save slots and a per-night score graph. All art is drawn in canvas and all music and sound effects are synthesized with WebAudio — no files, no network, original names throughout.

## Run it

```sh
python3 -m http.server 8080 --directory game
```

Then open http://localhost:8080 in a desktop browser and press Enter to start a new game. No build step, no network requests: every file the game loads lives under `game/`.

## How to play

- WASD / arrows — move Arka
- Click — chop trees, mine stone, fight wolves
- E — gather berries, mushrooms, herbs, flint (or fish at the river)
- F — build a campfire (5 wood, 3 stone), then feed it with wood
- B — crafting menu (12 craftables) · Q — eat · 1–8 — pick an inventory slot
- P — pause · M — mute · S — save (from pause or results)

## Screenshots

The four screenshots in `screenshots/` are real renders of this game's own code, staged deterministically with `?shot=night|day|dusk|dawn` and captured in headless Chromium at 1280×720.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
