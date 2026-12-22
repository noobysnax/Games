# Emberveil

A 3D cel-shaded fighting game that runs in the browser, on phones, tablets and computers. Ten original fighters meet in
ten arenas to win one wish from the last ember. It has its own WebGL 2 engine, with no libraries and no build step.
Models, animation, effects, music and voices are all generated in code; the only asset files are [fonts](assets/FONTS.md).

## Play

```bash
npm run dev
```

Then open http://localhost:8090/ (on a phone, use your computer's network address). Sideways is best; upright works too.

| Mode | What it is |
|---|---|
| Story | Six fights ending with Ashgar. Each fighter has their own lines and ending |
| Versus / Two players | Pick both fighters and the arena; two people can share a keyboard or use gamepads |
| Survival / Time attack | One health bar against an endless line; eight foes against the clock |
| Trials | 58 combos to land, each one proven possible by a script |
| Training / How to play | Dummy settings, frame data and hitboxes; an 11-step lesson |

Finishing a fighter's trials unlocks their Eclipse colours, and clearing Story with them unlocks Gilded.

## Controls

| | Touch | Keyboard |
|---|---|---|
| Move, jump, crouch | Stick, or ▲ to jump | WASD or arrows |
| Dash, air dash | Flick the stick twice | Double-tap a direction |
| Run | Keep moving toward a distant opponent, or hold the direction after a dash | Same |
| Drop faster, get up sooner | Hold down in the air, press anything on the floor | Same |
| Light, Heavy, Special | L, H, S | J, K, L |
| Launcher / throw | Down + H / forward + H up close | same |
| Block (tap just in time for a perfect guard) | B, or hold away | O or Shift |
| ★ EX move, Burst or Super, depending on the meter | ★ | I |

For two players on one keyboard, player 1 uses WASD with F G H R T and player 2 uses the arrows with J K L I O.

## How it fits together

`src/sim.js` is a deterministic 60 Hz simulation with no graphics in it. `src/ai.js` plays it through the same buttons as
a person. `src/gfx/` draws it, `src/hud.js` and `src/main.js` are the interface and modes, `src/audio.js` is the sound.
[STANDARDS.md](STANDARDS.md) is the quality bar, and `judge/` holds the independent reviews against it.

## Tests

```bash
npm test
```

```bash
NODE_PATH=$(npm root -g) npm run smoke
```

`npm test` covers rules, AI, names and all combo trials. `smoke` plays the game in a browser in three layouts, `node test/audio.mjs`
measures every sound, and `npm run humans` (win rates for human-like players), `npm run balance` prints win rates.
