# Seawall

A 3D street skating game for phones. It runs in the browser from one offline file, `dist/index.html` (about 0.8 MB). There are no downloaded models, textures or sounds: the city, skater, materials, animation and audio are all generated in code.

## Controls

| Touch | Keyboard | Action |
| --- | --- | --- |
| Rest left thumb, slide sideways | W, A, D | Push, steer, spin in the air |
| Left thumb down | S | Brake |
| Tap or swipe up, right thumb | Up arrow, Space | Ollie. Hold first to go higher |
| Swipe or scoop | Arrows, Q E I J K L U | Flip tricks, shown in the Tricks tab |
| Hold in the air, drag | G with WASD | Grabs |
| Ollie onto an edge | same | Grind. Drag to change it, flick to pop out |
| Manual button, slide up for nose | Shift, C | Manuals |
| Pin: tap to return, hold to set | R returns | Marker |

A mouse can flick, and a controller works with the right stick for tricks.

## Work on it

```bash
npm install
npm run dev      # rebuilds on every load and prints an address to open on your phone
npm test         # bots ride every spot, 80 simulated minutes of random input, gesture checks, feel measurements
npm run build    # writes dist/index.html
```

## Where things are

- `src/map.js` the city, spots, gaps and spawn points, built with the shapes in `builder.js`
- `src/skater.js` physics at a fixed 120 Hz. `TUNE` holds the feel, `ASSIST` the three difficulty levels
- `src/flick.js` turns strokes into tricks. `input.js` merges touch, keys, mouse and controller
- `src/tricks.js` flips, grabs and grinds. `game.js` scoring and challenges
- `src/human.js`, `pose.js` the skater mesh, procedural animation and ragdoll
- `src/render.js`, `shade.js`, `textures.js`, `world.js` lighting, shadows, materials and scenery
- `src/camera.js`, `audio.js`, `fx.js`, `ui.js`, `main.js` the rest

Settings has three graphics levels. Auto lowers the render resolution when frames run slow.
