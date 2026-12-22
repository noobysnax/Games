# Judge Report: Iteration 6  (2026-12-22)

**Build tested:** clean export of commit 3e18858. "Old" means the round 5 build (a992846) unless stated.
**Viewports tested:** 844x390 touch, 390x844 touch, 1280x720 keyboard
**Console errors observed:** 0 in every browser run, including with Web Audio removed
**FPS:** not evidence here (software rendering, 13-17 fps). Real-device speed is unmeasured; 4x throttle was not run.

`npm test`, smoke and audio tests pass (58 of 58 trials; 56 sounds, peak 0.86). Sound was measured, not heard. Screenshots and scripts stayed in a scratch folder.

## Scores

| ID | Criterion | ★ | Score (0-5) | Evidence (screenshot file / source line / measurement) | Required fix (if < 5; mandatory if below bar) |
|----|-----------|---|-------------|--------------------------------------------------------|-----------------------------------------------|
| C1 | Touch control scheme & layout | ★ | 4 | 66 px buttons, 5.7 px smallest gap, rotation remaps, corners mostly clear. In landscape, far-apart fighters still stand under the stick (x 133) and under Star and Heavy (x 716). | Widen the framing when far apart |
| C2 | Input responsiveness & buffering | ★ | 5 | 0 ms tap attacks; 8-frame buffer; burst works in hitstop (round 5); no action leaks from the pause menu or the versus card. | |
| C3 | Keyboard parity | | 5 | Title to rematch by keyboard, correct lists for both players. | |
| C4 | Move set & combat systems | ★ | 4 | Win rates 46-54%, inside the bar. The two counter stances are really fast attacks (fix 1). | Fix 1 |
| C5 | Combo feedback & skill | | 4 | Light-and-heavy mash wins 8/60 on Normal, structured bot 47/60. Repeating Orrel's counter wins 51/54 on Hard. | Fixes 1 and 2 |
| C6 | Hit impact | ★ | 5 | Unchanged; flashes in the super remeasured about 1.25 s apart. | |
| C7 | Audio | ★ | 5 | 56 clean sounds; silent and error-free without Web Audio. | |
| C8 | Animation | | 5 | Jump, corner and result poses rechecked; no broken poses. | |
| C9 | Roster | ★ | 5 | Ten distinct fighters; name test passes. | |
| C10 | Spectacle & stages | | 5 | Cut-ins and arenas as before; the new versus card is strong in both orientations. | |
| C11 | AI quality | ★ | 3 | Gantry's grab is solved, but Down + S wins 51/54 for Orrel and 45/54 for Lumen on Hard, about the same against Boss. This is the rubric's 3: "exploitable by one repeated trick". | Fixes 1 and 2 |
| C12 | HUD readability | ★ | 5 | Heads stay below the bars through whole jumps; old damage numbers are gone on rematch. | |
| C13 | Orientation & resize | ★ | 5 | Rotation, portrait framing and scroll rechecked, all fine. | |
| C14 | Menus & flow | | 5 | Versus card added; ending buttons fully visible at 844x390, 667x375 and 390x844; auto-pause works. | |
| C15 | Tutorial | ★ | 5 | All 11 steps driven to completion and saved. | |
| C16 | Performance & stability | ★ | 5 | Zero errors; heap flat at 42.1 MB over 13 matches. Scored under rule 4b.5; phone speed is unknown. | |
| C17 | Modes & replayability | | 5 | Story on Hard and Survival on Normal run to the end and save. Time attack on Hard runs and restarts correctly, but my CPU player did not clear it this round. | |

## Summary
- **Average:** 4.71 / 5 (need >= 4.50 under section 4b)
- **Min score:** 3 on C11 (need >= 4)
- **Must-haves below 4:** C11
- **Auto-fail conditions:** none (no console errors, no trademark names)
- **Win-rate bar (4b.4):** met, 46-54% over 252 matches each
- **VERDICT:** FAIL

One defect holds this back, and it has a clear cause. Everything else is at or above the bar.

## Status of the 10 round 5 findings
1. **Gantry's S: fixed.** 0/54 on Normal, Hard and Boss (old 54, 46, 42).
2. **Balance command: fixed.** Prints 46-54% in 15 seconds.
3. **Stuck landing flag: fixed.** All five fighters block after being thrown.
4. **Menu keys leaking: fixed.** Four key sequences tried, no action on resume.
5. **Old damage numbers: fixed.** None visible after a rematch.
6. **Landscape jumps: fixed.** Highest head point 73-88 px, below the bars at about 62 (old 13-31). Hidden for 0 airborne frames (old 15-20). Desktop is also clear.
7. **Ending card: fixed.** Buttons end at y 323 of 390.
8. **Normal against lows: mostly not fixed.** Low chain wins 46% (old 50, target 35); Down + L 18/60 (old 21). Dives are fixed at 10/60 (old 22).
9. **Light then Star: not fixed.** At my round 5 rhythm, on Hard: Moss 26/27, Orrel 20/27 (old 25, 20). See fix 2.
10. **Survival results: fixed.** Shows run totals ("Total damage 2726").

## Prioritized fix list (FAIL only)
1. [C11, C4, C5] **Counter stances hit people who are not attacking.** Orrel's Eclipse Guard and Lumen's Vanishing Act (Down + S) strike a motionless opponent 3 frames after the press, at up to 150 units, for about 80 damage (EX about 100). They should only answer an attack. Cause: `updateAttack` (`sim.js:543-546`) runs the normal hit check on a counter's box while the stance is active. The CPU's habit memory also skips counters (`ai.js:78`).
   - Walk in and repeat Down + S, Hard / Boss: Orrel 51 and 50 of 54, Lumen 45 and 47 of 54. Holding B between presses does as well for Orrel.
   - It is not new: the round 4 and 5 builds behave the same. My earlier tests missed it.
   - In a scratch copy I skipped the hit check for counters: both fighters fell to 0/54 on Hard and Boss, and win rates stayed at 45-53%.
   - Acceptance: no damage to an opponent who does nothing; this bot wins under 50% on Hard and Boss.
2. [C11] **Light until 35 meter, then Star, still beats Hard and Boss for some.** Pressing every 6 frames, wins of 54 on Hard / Boss: Bram 47/41, Bram with Down + Star 38/39, Dune 30/31, Halla with Down + Star 30/35, Moss with Down + Star 26/33. Only Bram is far above half; the others are close to it. The `jabEX` bot in `tools/balance.mjs` reports 13/60 because it is only a total and uses one rhythm. Acceptance: Bram under 50% on Hard and Boss.
3. [C11] **Normal is still soft against low chains** (finding 8).
4. [C1] **Far-apart fighters under the touch controls** in landscape. Acceptance: bodies clear of the stick and buttons at full distance.
5. [C4] **A clamp locks every Gantry special for 84 frames.** After a missed Crane Clamp, Down + S does nothing until frame 84, and nothing on screen says why. Acceptance: recharge only the clamp, or show the recharge.

Taste, not required: versus portraits are soft on large screens (192 px art enlarged); "Lighthouse Keeper" in white on Halla's pale panel is low contrast.

## Search for other one- and two-button strategies
About 195 one-button and 342 two-button patterns (move, range, rhythm, with or without block) were played by all ten fighters against Hard, and the best were replayed 54 times against Normal, Hard and Boss. Apart from fixes 1 and 2, nothing passed half: Bram's plain L reaches 24/54 on Hard and 16/54 on Boss. Throws, sweeps, jump-ins and plain S are near zero. Patterns that react to the opponent were treated as skill, not tricks.

## Regressions vs previous iteration
- **Scores up:** C2, C12 and C14 from 4 to 5. None down. Average 4.53 to 4.71.
- **Versus card: no fault found.** It clears itself after 1.7 s, any key or tap skips it without causing an attack, Escape pauses, Restart shows it again, quitting removes it, and hiding the tab pauses. It appears in versus and story and stays out of survival and time attack. In two-player mode I checked it only in source.
- **Gantry is still viable:** 51% in CPU matches, 18 of 27 against Hard (old 16), about 11 clamps a match as before.
- **CPU jumping is reasonable:** 5.9 jumps a minute against Gantry (old 2.7), 2.9 against Juno (old 2.7).
- **Camera:** opponent's feet stay in frame; portrait framing unchanged.
- **Not verified:** real phones and iOS, real frame rate, how it sounds, physical gamepads, 4x CPU throttle.
