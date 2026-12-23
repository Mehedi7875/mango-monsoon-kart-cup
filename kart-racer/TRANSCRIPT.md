# Build transcript — Mango Monsoon Kart Cup

Built with an AI coding assistant for make.fun's "Make the best kart racer
game" bounty (best-kart-racer-game-20261222-1600, $100, entry fee verified
null / $0.00 via the API, ends 2026-12-23 16:00 UTC). Leaderboard is blind
until results, so no top entries were visible to study; the brief and kit
RULES.txt were read live instead.

Session summary, in order:

1. Fetched the bounty page, requirements and kit; confirmed FREE entry,
   deliverables (public repo created after open, main.ts, unchanged
   vendor/makefun-game.ts, game/, 3-4 screenshots, transcripts) and the
   judge criteria (complete kart racer in screenshots first).
2. Wrote game/tracks.js: three original circuits as control-point loops
   with themes, eight named racers, five items.
3. Wrote game/audio.js: WebAudio engine hum and synthesized effects.
4. Wrote game/index.html and game/style.css: menu with track cards,
   results podium panel, touch controls.
5. Wrote game/game.js in sections: Catmull-Rom centreline, grid slots,
   item system with comeback weighting, arcade kart physics (grip, drift
   charge and release boost, off-road slowdown, spin/slow/shield), AI
   with lookahead steering and rubber-banding, collisions, laps and
   places, canvas rendering (kerbs, checker line, gantry, decor, crates,
   karts with name plates, rain and fireflies), HUD (position, lap,
   standings, item slot, speedometer, minimap), countdown and finish flow,
   plus staged ?shot= scenes driven by the game's own AI for screenshots.
6. Wrote main.ts (dossier hand-in) and README.md; copied the kit's
   vendor/makefun-game.ts, serve.ts and LICENSE unchanged.
7. Syntax-checked every module with node --check, served game/ locally,
   and took four real screenshots in headless Chromium (grid countdown,
   chili-boost race, final lap on the sunset track, menu). Reviewed each
   screenshot, fixed clipped HUD labels, and re-shot.
8. Ran main.ts into a scratch output directory and verified dossier.json
   is written with no gate errors.

No payment, signing or submission was done by the assistant; the wallet
sign in the make.fun submit dialog is the account owner's step, and only
if the dialog shows no fee.
