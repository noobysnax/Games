# Judge Report: Iteration 9  (2026-12-22)

**Build tested:** clean export of commit 6e7b7dd. "Old" means the round 8 build (6334110), run with the same scripts.
**Viewports tested:** 844x390 and 667x375 touch, 390x844 touch, 1280x720 keyboard
**Console errors observed:** 0 in every browser run, including with Web Audio removed
**FPS:** not evidence here (software rendering). Real-device speed is unmeasured; 4x throttle was not run.

`npm test`, smoke and audio tests pass (58 of 58 trials; 56 sounds, peak 0.86). Sound was measured, not heard. Screenshots and scripts stayed in a scratch folder. Ranges in brackets are 95% confidence intervals.

## Scores

| ID | Criterion | ★ | Score (0-5) | Evidence (screenshot file / source line / measurement) | Required fix (if < 5; mandatory if below bar) |
|----|-----------|---|-------------|--------------------------------------------------------|-----------------------------------------------|
| C1 | Touch control scheme & layout | ★ | 4 | Buttons 66 px (57 px at 667x375), smallest gaps 5.7 and 4.9 px. In open play at most 11% of a fighter is covered at 844x390 and 16% at 667x375. Near a wall it reaches 37%. | Fix 2 |
| C2 | Input responsiveness & buffering | ★ | 5 | 0 ms tap attacks; no leaks from pause or versus card. | |
| C3 | Keyboard parity | | 5 | Rematch, pause and both key lists rechecked. | |
| C4 | Move set & combat systems | ★ | 5 | Win rates 42-56% by the named command, 43-57% on two other seed sets. EX and normal clamps share the recharge. | |
| C5 | Combo feedback & skill | | 4 | Walk-in mash wins 10/60 on Normal, structured bot 37/60. Gantry's two-button loop wins 99/99 on Normal. | Fix 1 |
| C6 | Hit impact | ★ | 5 | Unchanged; K.O. and hits seen working. | |
| C7 | Audio | ★ | 5 | 56 clean sounds; error-free without Web Audio. | |
| C8 | Animation | | 5 | Throw, knockdown, low block and K.O. stills show no broken poses. | |
| C9 | Roster | ★ | 5 | Ten distinct fighters; name test passes. | |
| C10 | Spectacle & stages | | 5 | Super names and cut-ins correct in portrait; arenas unchanged. | |
| C11 | AI quality | ★ | 3 | New: alternating L and S as Gantry wins 88% on Hard and 79-89% on Boss. This is the rubric's 3: "exploitable by one repeated trick". | Fix 1 |
| C12 | HUD readability | ★ | 5 | Heads stay below the bars at every distance, in both corners and in jumps, on both phone sizes. | |
| C13 | Orientation & resize | ★ | 5 | Mid-fight rotation and scroll fine; portrait framing clean. | |
| C14 | Menus & flow | | 5 | Versus card, rematch, auto-pause and quit rechecked. | |
| C15 | Tutorial | ★ | 5 | Driven to completion and saved. | |
| C16 | Performance & stability | ★ | 5 | Zero errors; heap flat at 37.3 MB across 13 match starts. Scored under rule 4b.5; phone speed is unknown. | |
| C17 | Modes & replayability | | 5 | Story on Easy played to the ending and saved; Survival on Normal ran and saved. | |

## Summary
- **Average:** 4.76 / 5 (need >= 4.50 under section 4b)
- **Min score:** 3 on C11 (need >= 4)
- **Must-haves below 4:** C11
- **Auto-fail conditions:** none (no console errors, no trademark names)
- **Win-rate bar (4b.4):** met
- **VERDICT:** FAIL

The camera and small-phone work is good. The new CPU answer to command grabs is much worse than the one it replaced.

## Status of the round 8 bugs
1. **Heads behind the bars: fixed.** The bars end at y 60. Head tops are at y 95 or lower on the screen at all nine distances tested (90 to 940 units), with six fighters in the centre and two in both corners. In jumps the highest point is y 73. In a 15 second CPU fight on each phone size, no sample had a head behind the bars.
2. **Gantry's guard, jab and EX clamp routine: fixed as reported.** 48/180 on Hard, 27% (21-34), and 17/180 on Boss, 9% (6-15) (old 62%, 63%). Two missed EX clamps now come out 84 frames apart (old 50). The change opened a stronger exploit; see fix 1.
3. **Small phones: fixed for the reported case.** At 667x375, far-apart fighters are at most 6% covered (old 38-49%).

## Prioritized fix list (FAIL only)
1. [C11, C5] **Gantry's clamp beats every CPU level again.** Walk to 125 units and alternate L and S. Wins of 99 on fresh seeds:

   | Press every | Normal | Hard | Boss | Old Hard / Boss |
   |---|---|---|---|---|
   | 14 frames | 99 | 87, 88% (80-93) | 78, 79% (70-86) | 0 / 1 |
   | 6 frames | 95 | 73, 74% (64-81) | 63, 64% (54-72) | 9 / 7 |
   | 20 frames | 95 | 33, 33% | 65, 66% (56-74) | 0 / 0 |

   - A second set of 144 matches at 14 frames gave 126 on Hard and 128 on Boss. Starting from 95 or 110 units also works (70-83 of 99). Rhythms of 12 and 16 frames do not (0-11 of 99).
   - Over 90% of the damage is the grab. The CPU is standing idle or guarding for about 84% of the clamps that land.
   - **On the scripted Gantry you measured at 55-65%:** I built my own version (guard when attacked, clamp when ready, uppercut a jumping CPU). It wins 64-71 of 72 on Hard and 62-65 on Boss. Without the uppercut it still wins 68 and 58, so the uppercut adds little. On this build I count that as the clamp being a one-trick exploit, not real play.
   - **Cause:** the replaced grab block in `ai.js` (about lines 205-214). In a scratch copy I put the round 8 block back and kept the shared EX recharge and everything else. Results on Hard and Boss: L and S every 14 frames 0/144 and 0/144; the round 8 EX routine 0/144 and 3/144; my guard, clamp and uppercut script at most 2/72 and 1/72. So the shared recharge alone was enough.
   - With the old block back, `npm run balance` printed Gantry at 60% and the rest at 43-56%, so Gantry would need a small trim.
   - Acceptance: L and S alternated every 6, 10, 14, 18 and 20 frames at 95, 110 and 125 units, and guard plus clamp, each win under 50% on Normal, Hard and Boss over at least 180 matches. Add an L and S bot to `tools/balance.mjs`; its `grab` bot presses only S and reports 0/60.
2. [C1] **Fighters near a wall under the controls** when the foe is 200 to 500 units away. At 844x390 the left-wall fighter is 37% covered by the stick at 200 units and 25% at 300; the right-wall fighter is up to 27% covered by the buttons. At 667x375 the peaks are 33% and 27%. It is legs, not faces, so minor. Acceptance: under about 15%.

## Camera motion
- **Close jumps no longer move the scene** (0 px at 100 units). At 300 units it moves 24 px. At 500 or more it still moves about 70 px, as before.
- **Walking in or out** moves the ground line about 70 px in total, at about 2 px per tick. It reads as a normal camera pull.
- **In a CPU fight** at 844x390 the scene changed vertical direction by 15 px or more only 4 times in 15 seconds. I would not call it distracting.

## One- and two-button search
- **Coverage:** complete. 1,635 patterns (609 one-button, 1,026 two-button), all ten fighters, Hard and Boss, about 99,000 matches in stages of 3, 12 and 36, with finalists replayed on fresh seeds.
- **Above half with confidence:** only Gantry's L and S family. In the grid it appeared at 6 frames (269/360 on Hard, 75% (70-79); 217/360 on Boss, 60% (55-65)). The stronger 14 frame rhythm came from follow-up tests, because the grid steps from 12 to 20 frames.
- **Follow-up:** I tried light mixed with specials and throws at 10, 14 and 18 frames for all ten fighters on Hard, 18 matches each. Only Gantry reached half.
- **Next best on Hard / Boss:** Halla alternating L and Down + L 43% (36-51) / 47% (40-54); Lumen L then Star 43% / 36%; Juno L 41% / 41%. None is above half.
- **What could be missed:** a pattern that truly wins 70% had about a 77% chance of being caught, 60% about 58%, and narrow rhythms between grid steps could slip through.

## Regressions vs previous iteration
- **Scores:** C12 up from 3 to 5, C11 down from 4 to 3. Average 4.71 to 4.76.
- **CPU otherwise similar:** 49-57 attacks a minute, guard held 18-28%; the structured bot wins 19/60 on Hard and 16/60 on Boss, as before.
- **Not verified:** real phones and iOS, real frame rate, how it sounds, physical gamepads, 4x CPU throttle.
