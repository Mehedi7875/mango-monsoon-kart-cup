# Mango Monsoon Kart Cup

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A complete top-down kart racer in the browser: 8 karts on a grid, 3 laps,
item crates, drifting with boost charge, and a finish line you can cross
first. Three original circuits — Dhaka Monsoon Loop (rain, tea stalls),
Cox's Bazar Sunset Run (beach, dunes) and Sundarbans Night Rally
(fireflies, mangroves) — each with a named shortcut ribbon worth learning.

Items are comeback-weighted: Chili Boost, Mango Peel, Rickshaw Horn,
Umbrella Shield and a Monsoon Cloud that slows the leader. AI rivals
(Rina, Arif, Mitu, Babul, Sadia, Tanvir, Nusrat) race their own lines with
rubber-banding, pick up and use items, and bump you off line. HUD shows
position, lap, race and best-lap times, live standings, item slot,
speedometer with drift charge, and a minimap. Engine, pickup, horn and
finish sounds are synthesized with WebAudio — no audio files, no network.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Controls: W/↑ drive, A/D steer, Space drift (release for boost),
Shift/E use item, P pause, M mute. Touch buttons appear on coarse pointers.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored make.fun library.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
