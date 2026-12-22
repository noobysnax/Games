# Lanternvale Slopes

A snowboarding game that runs in the browser: eight runs, trick chains, badges, avalanches. Voxel trees, lodges and rider
on smooth sculpted snow, lit the same way as Lanternvale Skies. Everything is generated in code: no image, model or sound
files, no paid services.

| Run | Kind | What it is about |
|---|---|---|
| Lanternvale Run | Freeride, blue | The original hill: rollers, kickers, bends, rails, gully |
| Goldleaf Glades | Trees, green | Open golden larch woods |
| Hollow Pines | Trees, black | Tight spruce, a gully, fallen logs to slide |
| Blackwood | Trees, double black | Night, dense, pillow drops and boulders |
| Ember Park | Park, blue | Four kickers, eleven rails and boxes |
| Skyline Superpark | Park, double black | Big tables, curved rails, a huge booter, a halfpipe |
| Whumpf Couloir | Chute, black | 42°, one loaded slab |
| Widowmaker Face | Chute, double black | 50°, a pinch, two cliffs, two slabs |

## Play

```bash
npm run dev
```

Then open http://localhost:8080/. `dist/index.html` is the whole game in one file (three.js loads from a CDN).

## Controls

| | Keyboard | Xbox controller | Touch |
|---|---|---|---|
| Carve / spin in the air | A D | Left stick | Left thumb |
| Tuck, brake / front flip, back flip | W S | Stick up, down (LT brakes) | Stick up, down |
| Jump: hold to crouch, release | Space | A | Jump |
| Boost | Shift | RT | Boost |
| Grab in the air / press nose or tail on snow and rails | Arrow keys | Right stick, or B X Y | Hold Grab, drag to choose |
| Barrel roll | Q E | LB RB | |
| Look back | C | LB on snow | Look back (during a slide) |
| Restart / pause | R / Esc | View / Menu | Pause button |

Also: 1–4 time of day, T time-lapse, G graphics level (and a frame counter), M sound, H hide the HUD. Menus work with the
controller: stick or d-pad to move, A to choose, B back, LB/RB for tabs.

## Scoring

Tricks, butters, near misses, speed chains and outrunning slides all link into one chain. Each link raises the
multiplier and refreshes a 2.6 second timer. When the timer runs out the chain banks; a crash loses it. Pressing the
nose or tail between jumps keeps it alive. Repeating a trick pays less each time. Badges are judged on single runs and
unlock boards.

**Avalanches:** hard turns, hard landings and speed load the slab (the meter at the top). When it goes, a front releases
above you, follows the slope's own speed and buries you if it catches up. Riding within 15 m of it scores. Riding gently
enough can leave the slab standing on Whumpf Couloir; Widowmaker always goes.

## How it is put together

| File | What it does |
|---|---|
| `src/maps.js` | The eight runs as data: slope profile, features, theme, badges |
| `src/course.js` | Turns a map into a height grid, features, trees, colliders |
| `src/physics.js` | Rider physics at 120 Hz. `TUNE` holds every feel constant |
| `src/avalanche.js`, `src/score.js`, `src/sim.js` | Slides, chains and run stats, and the three stepped together |
| `src/gfx.js`, `src/post.js` | Renderer, snow shader, sky, time of day; bloom, light shafts, grading |
| `src/world.js`, `src/voxel.js` | Terrain and forest with levels of detail, buildings, rails, lift |
| `src/riderRig.js`, `src/fx.js` | The rider and boards; tracks, spray, avalanche cloud |
| `src/audio.js` | Sound effects and generative music |
| `src/input.js`, `src/ui.js`, `src/save.js`, `src/main.js` | Controls, menus and HUD, progress, main loop |

Physics and drawing read the same grid, so the board sits on exactly the snow you see.

To add a run, copy an entry in `src/maps.js` and change its `slope`, `kickers`, `rails` and `trees`.

## Tests

```bash
npm test
```

Bot riders go down every map without a browser and check that it can be finished, that near misses, spins, rails,
the halfpipe and avalanches work, and that speeds stay sane. `npm test hollow` runs one map. `npm run build` writes `dist/`.
