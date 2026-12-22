# Judge Report: Iteration 5  (2026-12-22)

**Build tested:** clean export of commit a992846. Comparison figures marked "old" are from the round 4 build, run with the same scripts.
**Viewports tested:** 844x390 touch and 390x844 touch (device scale 1, plus stills at 3), 1280x720 keyboard
**Console errors observed:** 0 in every browser run, including with Web Audio removed
**FPS:** not evidence here (software rendering, 13-14 fps). Simulation plus two AIs costs about 10 microseconds per tick. Real-device speed is unmeasured; 4x throttle was not run.

`npm test`, the smoke test and the audio test pass (58 of 58 trials; 56 sounds, peak 0.86, 0 problems). Sound was measured, not heard. Screenshots and scripts stayed in a scratch folder, so evidence is given as measurements and source lines.

## Scores

| ID | Criterion | ★ | Score (0-5) | Evidence (screenshot file / source line / measurement) | Required fix (if < 5; mandatory if below bar) |
|----|-----------|---|-------------|--------------------------------------------------------|-----------------------------------------------|
| C1 | Touch control scheme & layout | ★ | 4 | 66 px buttons, 5.7 px smallest gap, rotation remaps. Corner fights now sit mostly clear (feet x 453 and 550, B starts at 568). When far apart in landscape, one fighter is still under the stick (x 133) and the other under Star and Heavy (x 717). | Keep far-apart fighters clearer of the controls |
| C2 | Input responsiveness & buffering | ★ | 4 | A 0 ms tap now attacks; burst works on every press in hitstop. New side effect: menu keys leak into the fight, so the fighter jumps on resume. | Clear latched presses on resume |
| C3 | Keyboard parity | | 5 | Title to rematch by keyboard; correct key lists for both players; desktop dialogue wording is changed in source. | |
| C4 | Move set & combat systems | ★ | 4 | All section 4b systems exist; corner infinite gone. `npm run balance` prints Moss 29%, Halla 72%. New bug: a fighter thrown while landing a missed uppercut cannot block afterwards. | Fixes 2 and 3 |
| C5 | Combo feedback & skill | | 4 | Light-mash wins 5/50 on Normal, structured bot 41/50. One fighter breaks this: repeating Gantry's S wins 54/54 on Normal. | Fix 1 |
| C6 | Hit impact | ★ | 5 | Strength-tuned hitstop and shake, distinct block, K.O. banner. Flashes now at least 0.75 s apart in the five supers measured. | |
| C7 | Audio | ★ | 5 | 56 clean sounds, ten themes, saved mute; plays silently and without error when Web Audio is missing. | |
| C8 | Animation | | 5 | Throw, knockdown, low block, jump, corner and K.O. rechecked; no broken poses. | |
| C9 | Roster | ★ | 5 | Ten distinct silhouettes and kits; name test passes. | |
| C10 | Spectacle & stages | | 5 | All ten super names end at x 430, clear of B at 568. Arenas hold up in the scale 3 stills. | |
| C11 | AI quality | ★ | 3 | Rising specials are handled, but walking in and repeating Gantry's Crane Clamp (S) wins 46/54 on Hard and 42/54 against Boss. This is the rubric's 3: "exploitable by one repeated trick". | Fix 1 |
| C12 | HUD readability | ★ | 4 | Jumps stay on screen and feet are never cut. Heads still pass behind the bars near the top of a landscape jump. Damage numbers from the last match reappear on rematch. | Fixes 5 and 6 |
| C13 | Orientation & resize | ★ | 5 | Mid-fight rotation works, no page scroll, portrait framing unchanged and clean. | |
| C14 | Menus & flow | | 4 | Fast flow and auto-pause. Still no versus screen. The Story ending card cuts off its Title button at 844x390 until scrolled. | Fix 7; add a brief versus card |
| C15 | Tutorial | ★ | 5 | All 11 steps driven to completion again and saved. | |
| C16 | Performance & stability | ★ | 5 | Zero errors; heap 31.2 to 31.2 MB over 13 matches; adaptive resolution. Scored under rule 4b.5; phone speed is unknown. | |
| C17 | Modes & replayability | | 5 | Full Story, Survival and Time attack runs completed and saved (below). | |

## Summary
- **Average:** 4.53 / 5 (need >= 4.50 under section 4b)
- **Min score:** 3 on C11 (need >= 4)
- **Must-haves below 4:** C11
- **Auto-fail conditions:** none (no console errors, no trademark names)
- **Win-rate bar (4b.4):** not met by the named command; see fix 2
- **VERDICT:** FAIL

A large improvement: the average now clears the bar. What blocks a pass is the Gantry grab exploit and the balance command's result.

## Status of the 11 round 4 findings
1. **Rising specials beat the AI: fixed on Hard and Boss.** Wins of 36 on Normal/Hard/Boss: Bram 13/5/4 (old 36/36/36), Dune 12/1/0 (35/33/33), Halla 15/1/0 (33/30/30), Moss 0/0/0 (31/29/26). Orrel's Down + S still wins 6/6 on Normal, 3/6 on Hard (small sample).
2. **K.O. without Web Audio: fixed.** No error, banner shows.
3. **Dune corner infinite: fixed.** The same loop stops at 8 hits (old 127). Longest single-button loop found is 14 hits, 246 damage. That is above my "about 6" target, but it ends and I accept it.
4. **Jump framing: mostly fixed.** Highest head point in landscape is now 13-31 px from the top (old: up to 38 px off screen); opponent's feet at 339 of 390 (old 401-425). The head is behind the bars for about 15-20 of 40-48 airborne frames.
5. **Phone plus one gamepad: fixed.** Touch controls stay for player 1, with a message.
6. **Survival levels: fixed.** First four foes: Easy = easy x4; Normal = easy, easy, normal, normal; Hard = normal, normal, hard, hard.
7. **Time attack records: fixed.** Stored and shown as "Best on Normal: 4:29.1". Records from older saves are dropped without a message.
8. **Burst in hitstop: fixed.** Works for every press 0-25 frames after a heavy hit.
9. **Corner and super-name layout: fixed.** Far-apart overlap remains (C1).
10. **Two-player key help: fixed.** Both players' lists open and show the right keys.
11. **Flash rate: fixed.** At most two or three flashes per super, about 1.3 a second (old 3.8-4.0).

## Prioritized fix list (FAIL only)
1. [C11, C5] **Gantry's S beats every CPU level.** Walk to within 150 units, repeat S: 54/54 Normal, 46/54 Hard, 42/54 Boss. It is not new (old 53, 43, 45); my round 4 test pressed S from too far away and missed it. The CPU rarely jumps, backs off or hits the 30-frame recovery. Acceptance: under 50% on Hard, and added to `tools/balance.mjs`.
2. [C4] **`npm run balance` is outside 40-60%:** Moss 29, Halla 72 (old 44-58). Much of this is sampling: only 4 seeds. With 14 seeds the range is 42-61 (Halla 61); two other sets of 180 games per fighter gave 41-57 and 47-54. Acceptance: raise the default seeds to at least 14, trim Halla slightly, and have the command print all ten inside 40-60.
3. [C4] **New: stuck "landing" flag.** Miss a rising special and get thrown while landing: `f.lag` stays set, so holding B does not block until the next hit lands. Reproduced with all five fighters who have the move; the control case blocks. Rare in CPU matches (1 of 302 fighter-rounds). `sim.js:180` reads it; only `:253` and `:461` clear it. Acceptance: clear it when thrown.
4. [C2] **New: menu keys leak into the fight.** On keyboard, pause, press Down, Up, Enter: the fighter jumps on resume (old build did not). Space on Resume also jumps, as before. Cause: `I.tapped` keeps presses made while paused (`input.js:31`). Acceptance: no action on resume.
5. [C12] **Old damage numbers replay on rematch.** Win, press Enter: the last match's "32" and "89" show over the new intro. Also in the old build. Acceptance: clear `#nums` when a match starts.
6. [C12] **Landscape jumps still pass behind the bars.** Acceptance: the head stays below the meters at the top of a jump.
7. [C14] **Story ending card, 844x390:** the Title button is cut by the bottom edge. Acceptance: both buttons fully visible.
8. [C11] **Normal got weaker to crouching lights.** Low chain into Down + S wins 50% (old 9%); repeated Down + L wins 21/60 (old 11); dive attacks 22/60 (old 10). Hard is close to before. Acceptance: low chain under about 35% on Normal.
9. [C11] **Light until 35 meter, then Star, is strong for some.** On Hard: Moss 25/27, Orrel 20/27 (old 20, 23). It takes two buttons and meter, so it is less urgent.
10. [C17] Small: the Survival results show only the last fight's damage and combo (7 wins, "Damage 110").

Taste, not required: Ashgar's crown still overlaps the Trials select title in landscape; the damage number pile-up on fast hits is hard to read.

## Full mode runs
Player 1 was driven by the Boss-level CPU at 8x speed with drawing off, through the real menus and result screens. This tests flow and saving, not how the modes feel.
- **Story, Normal, Vesper:** six fights to Ashgar, 3 retries, dialogue, ending, "Gilded colours unlocked", clear saved.
- **Time attack, Normal, Bram:** eight foes, 4:29.1, record saved and shown on the title. A loss correctly restarts the clock.
- **Survival, Easy, Juno:** 7 wins; foes rise to Normal at foe 5; health carries over with partial recovery; best run saved.

## Regressions vs previous iteration
- **Scores up:** C3 4 to 5, C7 4 to 5, C10 4 to 5, C16 2 to 5, C17 4 to 5. None down. Average 4.12 to 4.53.
- **New defects:** stuck landing flag (3), more menu keys leaking on resume (4), Normal weaker to lows and dives (8), default balance output out of range (2).
- **Checked, no problem found:** CPU is not baited by two uppercuts then throws (0% on Hard, 31% on Normal); missed-uppercut landing is 17 frames for all five fighters, EX included, and 0-4 on hit; portrait camera identical; left-handed layout; auto-pause.
- **Not verified:** real phones and iOS, real frame rate, how it sounds, physical gamepads (simulated only), 4x CPU throttle.
