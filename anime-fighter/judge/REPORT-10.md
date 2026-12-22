# Judge Report: Iteration 10  (2026-12-22)

**Build tested:** clean export of commit f60a369. "Old" means the round 9 build (6e7b7dd), run with the same scripts.
**Viewports tested:** 844x390 and 667x375 touch, 390x844 touch, 1280x720 keyboard
**Console errors observed:** 0 in every browser run, including with Web Audio removed
**FPS:** not evidence here (software rendering). Real-device speed is unmeasured; 4x throttle was not run.

`npm test`, smoke and audio tests pass (58 of 58 trials; 56 sounds, peak 0.90). Sound was measured, not heard. Screenshots and scripts stayed in a scratch folder. Ranges in brackets are 95% confidence intervals.

## Scores

| ID | Criterion | ★ | Score (0-5) | Evidence (screenshot file / source line / measurement) | Required fix (if < 5; mandatory if below bar) |
|----|-----------|---|-------------|--------------------------------------------------------|-----------------------------------------------|
| C1 | Touch control scheme & layout | ★ | 5 | Buttons 66 px (57 at 667x375). Near a wall at most 13% of a fighter is covered at 844x390 and 14% at 667x375 (old 37%, 33%). Mid-stage peak 16%. | |
| C2 | Input responsiveness & buffering | ★ | 5 | Instant taps register; no leaks from pause or versus card. | |
| C3 | Keyboard parity | | 5 | Pause by four key routes and both key lists rechecked. | |
| C4 | Move set & combat systems | ★ | 5 | Win rates 42-55% by the named command, 45-58% on two other seed sets. | |
| C5 | Combo feedback & skill | | 4 | On Normal, Gantry mashing Down + L wins 150/180, 83% (77-88), and Halla L and Down + L 37/54. Walk-in mash wins 21/60. | Fix 1, 2 |
| C6 | Hit impact | ★ | 5 | Unchanged; hits, throw and K.O. seen working. | |
| C7 | Audio | ★ | 5 | 56 sounds, 0 problems; error-free without Web Audio. | |
| C8 | Animation | | 5 | Clamp, knockdown, low block and K.O. stills show no broken poses. | |
| C9 | Roster | ★ | 5 | Ten distinct fighters; name test passes. | |
| C10 | Spectacle & stages | | 5 | Both corners of all ten arenas viewed at 844x390: no gaps or stage edges. | |
| C11 | AI quality | ★ | 4 | Both reported loops are gone or below half. New: one button as Gantry is about even on Hard and Boss. | Fix 1, 2 |
| C12 | HUD readability | ★ | 5 | Heads stay below the bars (y 60) at every distance and in jumps (highest y 72) on both phone sizes. | |
| C13 | Orientation & resize | ★ | 5 | Mid-fight rotation and portrait framing fine. | |
| C14 | Menus & flow | | 5 | Versus card, results, retry and auto-pause rechecked. | |
| C15 | Tutorial | ★ | 5 | All 11 steps driven to completion and saved. | |
| C16 | Performance & stability | ★ | 5 | Zero errors; heap flat at 33.1 MB across 13 match starts. Scored under rule 4b.5; phone speed is unknown. | |
| C17 | Modes & replayability | | 5 | Story on Normal finished with ending and unlock; Time Attack finished; Survival on Hard ran and saved. | |

## Summary
- **Average:** 4.88 / 5 (need >= 4.50 under section 4b)
- **Min score:** 4 on C5 and C11 (need >= 4)
- **Must-haves below 4:** none
- **Auto-fail conditions:** none (no console errors, no trademark names)
- **Win-rate bar (4b.4):** met
- **VERDICT:** PASS

**C11 is the close call.** The rubric's 3 is "exploitable by one repeated trick". I gave 3 when a trick won 88% (round 9) and 4 when one won about 62% (round 8). The best human-timed trick now is about 50-57%, so 4 is consistent. A stricter reader could say 3, which would fail the build. Fix 1 removes most of that doubt.

## Status of the round 9 bugs
1. **Gantry alternating L and S: fixed.** From 90, 105 and 125 units, every 6 to 28 frames, it wins 0-4 of 54 on Hard and 0-3 on Boss (old 87/99 and 78/99 at 14 frames).
2. **Near-wall fighters under the controls: fixed.** With the foe 200 to 500 units away, the peak is 10% at 844x390 and 14% at 667x375. The scene still moves about 70 px in a jump from 500 units, as before.

## Your numbers, checked
- **L and S, 0-5/54:** confirmed.
- **Clamp plus uppercut on reaction:** confirmed or lower. Mine wins 20/54 on Hard and 10 on Boss with no delay, 12 and 11 at 10 frames, 3 and 4 at 16.
- **Guard, L, EX clamp on meter, 24 / 17 / 36 of 54:** depends on when the clamp is used. With instant guarding and the clamp at 125 units I get 13 / 10 / 35 (Hard / Boss / Normal). Waiting until 100 units, with L every 30 frames, wins 101/108 on Hard and 100/108 on Boss.
  - Instant guarding is not human. With a 12 frame delay it wins 51% (42-60) on Hard, 48% (39-57) on Boss and 64% on Normal; at 18 frames 41%, 23% and 50%. Old at 12 frames: 52%, 44%, 76%. So it is not a regression, and I treat it as real play.
- **Gantry still works as a grappler.** 50% in CPU matches. A Hard CPU Gantry beats Normal 24/27 and Hard 13/27 (old 12/27), with 7.5-8.5 throws and clamps landed a match (old 10.1 against Hard). Foes now jump about 6.5 times a minute against it (old under 3).

## Prioritized fix list (optional; the build passes)
1. [C11, C5] **New: mashing Down + L as Gantry is about even with the CPU.** Walk to about 122 units and press every 6 frames, with human-like timing error of up to 2 frames:

   | | Hard | Boss |
   |---|---|---|
   | This build, 360 matches | 47% (42-52) | 53% (48-58) |
   | Old build, 180 matches | 8% (5-13) | 9% (6-14) |

   - With 1 frame of error, Boss is 57% (52-62). Pressing every 10 frames it drops to 29% and 37%. The other nine fighters win 6-44% with the same input.
   - **Cause:** the new lines at about 98-99 of `ai.js` ("A grappler holding enough meter for the EX clamp is a threat"). A masher fills the meter and never spends it, so the CPU keeps hopping and stepping back from a clamp that never comes.
   - **Tested in a scratch copy:** deleting those two lines gives 15% (11-21) on Hard and 21% (15-27) on Boss. L and S stays at 0-2/90, the EX routine at 12 frames is unchanged (50%, 49%), and `npm run balance` prints 42-56%.
   - Acceptance: Down + L every 6, 8 and 10 frames from 105 and 122 units under 30% on Hard and Boss over 180 matches. `tipLow` in `tools/balance.mjs` averages all fighters, so report Gantry separately.
2. [C11, C5] **Old, missed by my earlier grid: two exact rhythms beat Hard or Boss.**
   - Halla, Down + L every 10 frames at 130 units, Star when meter allows: 115/180, 64% (57-71) on Hard; 124/180, 69% (62-75) on Boss. Rounds 8 and 9 measure the same.
   - Gantry, L then Down + S every 14 frames at 110 units: 121/180, 67% (60-74) on Hard; 95/180, 53% on Boss. This was 92% and 80% in round 9, so it improved.
   - Both need near-exact timing. With 2 frames of error they win 34% and 42% (Halla), 40% and 32% (Gantry). Minor.

## One- and two-button search
- **Coverage:** complete. 1,866 patterns (669 one-button, 1,197 two-button), all ten fighters, Hard and Boss, about 115,000 matches in stages of 3, 12 and 36. The grid now includes 10, 14 and 22 frame rhythms. The 12 strongest finalists were replayed 180 times on fresh seeds.
- **Above half with confidence at exact timing:** the two rhythms in fix 2, plus Gantry's Down + L on Boss, 58% (50-65), borderline. Orrel, Moss and Ashgar Down + L then Star are 51-57%, with intervals that include half; with 2 frames of error they win 19-24%.
- **What could be missed:** a pattern that truly wins 70% had about a 77% chance of being caught, 60% about 58%. Rhythms between grid steps could slip through.

## Regressions vs previous iteration
- **Scores:** C1 up from 4 to 5, C11 up from 3 to 4. Average 4.76 to 4.88.
- **Regression:** fix 1 only. CPU activity is unchanged (48-59 attacks a minute, guard held 17-27% against active opponents).
- **Not verified:** real phones and iOS, real frame rate, how it sounds, physical gamepads, 4x CPU throttle.
