# Seawall

A 3D street skating game for phones. It runs in the browser from one offline file, `dist/index.html` (about 0.9 MB). There are no downloaded models, textures or sounds: the city, skater, materials, animation and audio are all generated in code.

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
| Tap the Manual button | X | Hippie jump |
| Left thumb down, then flick up | S, then up arrow | Boneless. Flick sideways for a no comply |
| Hold at the top of a ramp | G | Handplants, axle stall, rock to fakie |
| Steer hard after landing | A or D | Revert |
| Figure button | F | Get off the board, walk, climb, jump |
| Hold behind a car | G | Hold on for a ride |
| Pin: tap to return, hold to set | R returns | Marker |

A mouse can flick, and a controller works with the right stick for tricks.

## What is in it

- Four districts: Pier District, Hillcrest Campus, The Works and The Lot, with traffic, people, security and other skaters
- A park builder with 31 pieces that works in every district, eight saved layouts and share codes
- Career: 7 races against three rivals, games of S.K.A.T.E. (or pass the phone), contests, Hall of Meat, spots to own, and 42 challenges
- Replays with magazine covers and saved clips, and a deck you brand yourself

## Work on it

```bash
npm install
npm run dev      # rebuilds on every load and prints an address to open on your phone
npm test         # 72 physics targets measured from the drawn skeleton, joint-by-joint motion checks, bots ride every spot, 80 simulated minutes of random input, gesture checks, feel measurements
npm run atlas    # after changing spots or events, refreshes the menu list
npm run build    # writes dist/index.html
```

## Where things are

- `src/map.js` the city, spots, gaps and spawn points, built with the shapes in `builder.js`
- `src/districts.js` the other three districts and the event data. `build.js` the park builder, `modes.js` career events, `studio.js` covers and clips
- `src/city.js` traffic, people and rivals. `moves.js` lip tricks, reverts, walking and holding on to cars
- `src/body.js` the rider's weight: legs as springs, lean, tuck, pumping. `LEG` holds the numbers
- `src/skater.js` physics at a fixed 120 Hz. `TUNE` holds the feel, `ASSIST` the three difficulty levels
- `src/flick.js` turns strokes into tricks. `input.js` merges touch, keys, mouse and controller
- `src/tricks.js` flips, grabs and grinds. `game.js` scoring and challenges
- `src/human.js`, `pose.js` the skater mesh, procedural animation and ragdoll
- `src/render.js`, `shade.js`, `textures.js`, `world.js` lighting, shadows, materials and scenery
- `src/buildings.js` shopfronts, awnings, balconies, cornices and rooftops; the window rooms are drawn in `world.js`
- `src/camera.js`, `audio.js`, `fx.js`, `ui.js`, `main.js` the rest

Settings has three graphics levels. When frames run slow the picture steps down: contact shadows, resolution, light shafts, then window rooms. If that is not enough the game locks to half the screen's refresh rate. Settings, Frame rate shows the current speed and step.
