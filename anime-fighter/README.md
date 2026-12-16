# Cursed Shinobi Clash

A mobile-first 2D fighting game that runs in the browser. Its roster of original fighters is inspired by shonen-anime
archetypes: a whirlwind ninja with clones, a blindfolded gravity sorcerer, a crimson-fisted brawler, a storm swordsman,
an ink-beast tamer, a blossom brawler, a horned demon king and a crow illusionist. All art and sound are generated in code.
It has no assets, no dependencies and no build step.

## Play

```bash
npm run dev
```

Then open http://localhost:8090/ (on your phone use your computer's LAN IP). Landscape is best, and portrait works too.

Modes: Arcade (5-fight ladder ending in a boss), Versus CPU (pick both fighters, difficulty and stage), Training
(dummy modes, frame data, hitboxes) and a step-by-step Tutorial.

## Controls

| | Touch | Keyboard |
|---|---|---|
| Move / jump / crouch | Left-side floating stick | Arrows / WASD |
| Dash | Double-flick the stick | Double-tap left/right |
| Light (chains L, L, L) | L | J |
| Heavy (↓+H launcher, toward+H up close = throw) | H | K |
| Special (↓+S = second special) | S | L |
| Block (or hold away) | B | O / Shift |
| Super (meter full) | ★ | I |
| Pause | ❚❚ | Esc |

## How it was built

An agent loop built it: a researcher studied top mobile fighting games and wrote [STANDARDS.md](STANDARDS.md); a
judge grades the game against that rubric (`judge/REPORT-*.md`); a fixer plans and applies fixes (`plans/`) until the
judge passes it.

## Tests

```bash
npm test                         # headless simulation + AI tests (Node)
NODE_PATH=$(npm root -g) npm run smoke   # Playwright: phone viewports, multi-touch, super, KO, console errors
```
