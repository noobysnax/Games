# Judge Report: Iteration 4  (2026-12-22)

**Build tested:** frozen copy of the working tree at 10:30 UTC (commit d7e6a4a plus uncommitted edits to `src/main.js`, `src/sim.js`, `test/sim.test.mjs`). The tree was being edited during the review; later edits were not judged.
**Viewports tested:** 844x390 touch, 390x844 touch, 1280x720 keyboard (device scale 1, not 3)
**Console errors observed:** 1 distinct, seen in 4 of about 20 browser runs: `TypeError: Cannot read properties of undefined (reading 'gain')` at `audio.js:77`. It happens on a K.O. when no audio context exists. Runs on the normal tap path with working audio had none.
**FPS:** not evidence here (software rendering, 12-16 fps). Simulation plus two AIs costs 10 microseconds per tick. Real-device speed is unmeasured; 4x throttle was not run.

Screenshots and scripts were kept in a scratch folder, as instructed, so evidence below is measurements and source lines. Line numbers are from the working tree at the end of the review. Sound was measured by `test/audio.mjs` (56 sounds, 0 problems), not heard.

## Scores

| ID | Criterion | ★ | Score (0-5) | Evidence (screenshot file / source line / measurement) | Required fix (if < 5; mandatory if below bar) |
|----|-----------|---|-------------|--------------------------------------------------------|-----------------------------------------------|
| C1 | Touch control scheme & layout | ★ | 4 | Six 66 px buttons, 5.7 px smallest gap, floating stick, multi-touch and post-rotation taps work. In landscape, fighters in the right corner are covered from the waist down by the buttons, and a fighter at the far left by the stick. | Bias the landscape touch camera so corners clear the controls |
| C2 | Input responsiveness & buffering | ★ | 4 | Down events, 60 Hz fixed step, 8-frame buffer, cancels. Burst is dropped if pressed in the first 5 frames after a heavy hit (`sim.js:304` with `:668`). A press released between two frames is lost, because buttons are sampled as levels (`input.js` readInput). | Keep burst presses through hitstop; latch presses until read |
| C3 | Keyboard parity | | 4 | Title to fight to results to rematch, pause and moves by keyboard only. Dialogue says "Tap to continue" on desktop. In two-player mode the move list shows the single-player keys. | Fix both texts |
| C4 | Move set & combat systems | ★ | 4 | Everything in section 4b exists; 58 of 58 trials land; AI-vs-AI win rates 43-58%. Dune has a true corner infinite. | Remove the infinite |
| C5 | Combo feedback & skill | | 4 | Counter, scaling to 35%, light-mash beats Normal 4/50, structured bot 31/50. The Dune loop reached 127 hits and a K.O. from full health. | Same as C4 |
| C6 | Hit impact | ★ | 5 | Hitstop 4/6/9/11, shake 0/3/7/12, distinct block glow, K.O. slow motion and banner. | |
| C7 | Audio | ★ | 4 | 56 clean sounds, ten themes, ten tracks, saved mute. A K.O. throws when Web Audio is missing, and the K.O. banner never appears. | Guard `duck()` |
| C8 | Animation | | 5 | Forty attack poses, throw, knockdown, block, crouch and victory checked; all distinct, no broken poses; crossovers face correctly. | |
| C9 | Roster | ★ | 5 | Ten silhouettes that read at thumbnail size, distinct kits, no franchise terms, no recognisable likeness. | |
| C10 | Spectacle & stages | | 4 | Ten strong cut-ins and ten coherent arenas. In landscape the B button hides the end of long super names ("Shatterstorm", "Overgrowth"). | Move the name clear of the buttons |
| C11 | AI quality | ★ | 3 | One repeated move beats every level: Bram's Steam Riser wins 36/36 against Normal, Hard and Boss. | Teach the AI to block and punish rising specials |
| C12 | HUD readability | ★ | 4 | Clean, no text under 12 px found, safe areas used. At jump height in landscape the fighter's head and torso go behind the HUD and off the top of the screen. | Pull the camera back for jumps |
| C13 | Orientation & resize | ★ | 5 | Real portrait layout, rotation mid-fight remaps buttons, no scroll, fullscreen fails gracefully (source). | |
| C14 | Menus & flow | | 4 | Fast, clear, auto-pause works. There is no versus screen, only intro shots. "Home arena" does not say whose (it is the opponent's). | Name the arena; add a brief versus card |
| C15 | Tutorial | ★ | 5 | All 11 steps driven to completion; each advanced after its own action; completion saved. | |
| C16 | Performance & stability | ★ | 2 | Capped at 2 by the section 4 rule: an uncaught error occurred. Otherwise strong: heap 31.2 to 31.2 MB over 13 matches, adaptive resolution, 540 KB, no external files. Would be 5 without the error. | Guard `duck()` |
| C17 | Modes & replayability | | 4 | All modes work. Survival's Easy and Normal are the same; Time attack's best time ignores difficulty; two players on a phone with one gamepad leaves player 1 without controls. | See fixes 5-7 |

## Summary
- **Average:** 4.12 / 5 (need >= 4.50 under section 4b)
- **Min score:** 2 on C16 (need >= 4); next lowest 3 on C11
- **Must-haves below 4:** C11, C16
- **Auto-fail conditions:** console error (missing-audio path only); no trademark names
- **VERDICT:** FAIL

The look, roster, tutorial and presentation are excellent. The failure comes from a small number of specific defects.

## Prioritized fix list (FAIL only)
1. [C11] AI cannot handle rising specials (Down + S). A bot that walks in and repeats it wins, against Normal / Hard / Boss out of 36 each: Bram 36/36/36, Dune 35/33/33, Halla 33/30/30, Moss 31/29/26. The move is about -24 to -34 on block, but the AI is hit far more often than it blocks, and rarely punishes Dune. See `ai.js:171-182`. Acceptance: this bot wins under 50% against Hard with every fighter; add it to `tools/balance.mjs`.
2. [C7, C16] `audio.js:77` `duck()` is called unguarded at `audio.js:90`. Reproduce: delete `AudioContext`, start a match by tapping, win by K.O. Acceptance: no error, and "K.O." shows.
3. [C4, C5] Dune corner infinite: opponent in the corner, hold forward, press L every 18 frames. 127 hits, K.O. from 1080 health in 38 s while the defender holds block; Down + L every 15 frames does it in 29 s. Vesper reaches 13 hits. Cause: jab is startup 3, recovery 7, hitstun 15 (`roster.js:102`), with no hitstun decay (`sim.js:273`) or corner pushback. Acceptance: no single-button loop above about 6 hits for anyone.
4. [C12] Jump framing in landscape: Dune or Ashgar at the top of a jump is behind the HUD and partly off screen, while the opponent's feet are cut off below (`camera.js:10-12`). Acceptance: the whole fighter is below the HUD at the top of a jump.
5. [C17] Two players on a phone with one gamepad: the pad drives player 2 and touch controls are hidden, so player 1 cannot act (`main.js:183`, `input.js` readInput). Acceptance: touch stays for player 1, or two pads are required and the message says so.
6. [C17] Survival Easy equals Normal (`main.js:106` only checks for Hard). Acceptance: the setting changes the foes.
7. [C17] Time attack keeps one best time for all difficulties (`main.js:162`), so Easy sets the record. Acceptance: store per difficulty, or show the difficulty.
8. [C2] Burst pressed 0-4 frames after a heavy lands does nothing, because its 4-frame buffer expires inside the 9-frame hitstop. Acceptance: any press during hitstop bursts when it ends.
9. [C1, C10] Landscape touch: keep corner fighters clear of the buttons, and move `#superName` (`style.css:57`) above or left of B.
10. [C3] Two-player move list: show F G H R T and J K L I O, and let player 2's moves be opened (`main.js:172`). Change "Tap to continue" on desktop (`index.html:43`).
11. [C6, safety] Multi-hit supers flash the whole screen black and white 3.8-4.0 times a second by default (`scene.js:54`); common photosensitivity guidance is at most 3. Acceptance: limit to 3 a second, or flash only the first and last hit.

Taste, not required: the pause button sits on fighters' faces in cut-ins; the two-player message covers four portraits; Juno's and Ashgar's heads overlap the select title in landscape.

## Regressions vs previous iteration
Not comparable: earlier reports graded the 2D version. All 17 criteria were scored fresh.
