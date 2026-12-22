# Judge Report: Iteration 7  (2026-12-22)

**Build tested:** clean export of commit c0a1ae1. "Old" means the round 6 build (3e18858), run with the same scripts.
**Viewports tested:** 844x390 and 667x375 touch, 390x844 touch, 1280x720 keyboard
**Console errors observed:** 0 in every browser run, including with Web Audio removed
**FPS:** not evidence here (software rendering, 13-18 fps). Real-device speed is unmeasured; 4x throttle was not run.

`npm test`, smoke and audio tests pass (58 of 58 trials; 56 sounds, peak 0.91). Sound was measured, not heard. Screenshots and scripts stayed in a scratch folder. Ranges in brackets are 95% confidence intervals.

## Scores

| ID | Criterion | ★ | Score (0-5) | Evidence (screenshot file / source line / measurement) | Required fix (if < 5; mandatory if below bar) |
|----|-----------|---|-------------|--------------------------------------------------------|-----------------------------------------------|
| C1 | Touch control scheme & layout | ★ | 4 | 66 px buttons, 5.7 px smallest gap, rotation remaps. In landscape the far-left fighter now clears the stick (x 169, stick ends 150), but the far-right one still stands under Jump, L and Heavy (x 677). | Fix 2 |
| C2 | Input responsiveness & buffering | ★ | 5 | 0 ms tap attacks, buffer and cancels unchanged, no leaks from pause or versus card. | |
| C3 | Keyboard parity | | 5 | Results to rematch, pause and both players' key lists rechecked. | |
| C4 | Move set & combat systems | ★ | 5 | Counters only answer attacks; grabs recharge alone; win rates 44-57% by the named command, 43-58% on two other seed sets. | |
| C5 | Combo feedback & skill | | 3 | Tapping light from arm's length beats Normal with all 12 patterns tested, 60-87%. A structured bot wins 42/60 (70%). The rubric expects mashing to stay below 50%. | Fix 1 |
| C6 | Hit impact | ★ | 5 | Unchanged code; hits and K.O. seen working. | |
| C7 | Audio | ★ | 5 | 56 clean sounds; error-free without Web Audio. | |
| C8 | Animation | | 5 | No broken poses in this round's stills. | |
| C9 | Roster | ★ | 5 | Ten distinct fighters; name test passes. | |
| C10 | Spectacle & stages | | 5 | Cut-ins, arenas and versus card unchanged. | |
| C11 | AI quality | ★ | 3 | The same light tapping wins up to 75% on Hard and 71% on Boss. This is the rubric's 3: "exploitable by one repeated trick". | Fix 1 |
| C12 | HUD readability | ★ | 5 | Jumps stay below the bars (head at y 87 or lower on screen); "Recharging" call shows. | |
| C13 | Orientation & resize | ★ | 5 | Mid-fight rotation, scroll and both layouts fine. | |
| C14 | Menus & flow | | 5 | Versus card, rematch, auto-pause and quit rechecked. | |
| C15 | Tutorial | ★ | 5 | All 11 steps driven to completion and saved. | |
| C16 | Performance & stability | ★ | 5 | Zero errors; heap flat at 37.3 MB across 12 match starts. Scored under rule 4b.5; phone speed is unknown. | |
| C17 | Modes & replayability | | 5 | Time attack on Easy cleared (3:53.7, saved); Survival on Normal ran and saved. Story was not replayed; it passed in rounds 5 and 6. | |

## Summary
- **Average:** 4.71 / 5 (need >= 4.50 under section 4b)
- **Min score:** 3 on C5 and C11 (need >= 4)
- **Must-haves below 4:** C11
- **Auto-fail conditions:** none (no console errors, no trademark names)
- **Win-rate bar (4b.4):** met
- **VERDICT:** FAIL

C5 drops from 4 to 3 because I found a stronger mashing pattern, not because the game got worse. The same pattern was stronger in the old build; my earlier searches used only 95 and 150 unit spacing and missed it.

## Status of the round 6 bugs
1. **Counter stances hitting non-attackers: fixed.** No damage at 70, 130 or 150 units, normal or EX. Repeating Down + S now wins 2/54 (Orrel, Hard) and 0/54 in the other three cases (old 45-51).
2. **Light then Star: fixed at the reported rhythm.** Bram 19/54 on Hard, 16/54 on Boss (old 47, 41). Dune, Halla and Moss are at 22/54 or lower. From further out, Moss (21/27) and Orrel (19/27) still win on Hard, which is the spacing problem in fix 1.
3. **Normal against low chains: fixed for that bot.** 31% (old 46, target 35). Spaced lows still win; see fix 1.
4. **Far-apart fighters under the controls: half fixed.** Left side clear at 844x390, right side not. At 667x375 both sides overlap.
5. **Clamp locking all specials: fixed.** Down + S came out at frame 53, when the clamp's own recovery ended (old 84). A second S shows "Recharging".

## Prioritized fix list (FAIL only)
1. [C11, C5] **Tapping light from the edge of its range beats every level.** Walk to about 135 units (120 for shorter arms), then tap L or Down + L. Fresh seeds, all nine opponents, 360 matches each on Hard and Boss, 144 on Normal:

   | Pattern | Normal | Hard | Boss | Old Hard / Boss |
   |---|---|---|---|---|
   | Orrel, Down + L | 85% | 75% (70-79) | 70% (65-75) | 89% / 81% |
   | Moss, Down + L | 85% | 75% (71-79) | 71% (66-75) | 84% / 87% |
   | Vesper, Down + L | 81% | 74% (69-78) | 68% (63-73) | 84% / 65% |
   | Moss, L | 87% | 71% (67-76) | 58% (53-63) | 89% / 77% |
   | Orrel, L | 81% | 71% (66-75) | 54% (48-59) | 91% / 76% |
   | Ashgar, L | 81% | 67% (62-71) | 58% (53-63) | 79% / 68% |
   | Halla, L at 120 | 74% | 65% (60-69) | 56% (51-61) | 78% / 69% |

   - Juno and Bram with Down + L at 120 also pass half on Hard (64%, 63%) but not on Boss. Lumen and Dune do not clearly pass half on either.
   - It does not need machine speed: at one press every 10 frames the four patterns I tried still win 58-78% on Hard and 54-69% on Boss.
   - The CPU's own answer is part of the cause. When not already in a combo, it is hit most often while swinging Heavy (10-12 frames to start) into the taps. That comes from the anti-masher poke at `ai.js:211`.
   - In a scratch copy I turned that poke off. Halla fell to 28% on Hard, Moss's L to 47% and Ashgar to 44%, but Orrel, Moss and Vesper with Down + L stayed at 66-70%. So the poke is one part, and long low jabs are the other.
   - `tools/balance.mjs` misses this because its `low` bot walks in to 95 units.
   - Acceptance: L and Down + L at 110, 120, 135 and 150 units win under 50% on Normal, Hard and Boss for every fighter, over at least 180 matches each. Add those spacings to the balance tool.
2. [C1] **Right-hand fighter under the buttons** in landscape when far apart, and at middle distance too (x 634 at 500 units apart). Shift the view left on touch rather than zooming further out. Acceptance: body clear of the buttons at full distance, 844x390.

## One- and two-button search
- **Coverage:** 1,093 patterns (409 one-button, 684 two-button), all ten fighters, Hard and Boss, about 67,000 matches in three stages of 3, 12 and 36. The finalists' spacing was then widened, and the best 12 were replayed on fresh seeds.
- **Confidence in what was found:** the seven rows above have intervals wholly above 50% on Hard, and all but Orrel's L on Boss too.
- **Confidence in what was not found:** a pattern that truly wins 70% had about a 77% chance of being caught, 60% about 58%, 80% about 89%. Neighbouring patterns raise those odds. Edges under about 60% could remain.
- **Every finalist was a light-button pattern.** Heavies, throws, sweeps, specials, jump-ins and grabs all dropped out.

## Regressions vs previous iteration
- **Scores:** C4 up from 4 to 5; C5 down from 4 to 3 for the reason above. Average unchanged at 4.71.
- **Not too passive:** against another CPU it attacks 58 times a minute on Hard and 59 on Boss (old 58, 60). Guard is held 16-18% of the time against mashers (old 11-14). It still beats idle and always-blocking players 40/40. Matches run about 101 s (old 91-95).
- **Not baited:** jabbing to make it guard, then throwing, wins 2/40 on Hard and 1/40 on Boss.
- **EX moves are worth using, narrowly:** a CPU with EX beat one that saves for supers 378/720, 53% (49-56). The benefit is now speed and safety; damage is only 8% higher.
- **Counters still work:** started just before a heavy, low or special landed, the normal versions answered 8-9 of 9 opponents, and 7 of 9 for a jab.
- **Far camera:** fighters are 77-94 px tall at full distance on 844x390 and 61-74 px on 667x375 (about 211 px up close). Poses are readable; I would not zoom out more.
- **Not verified:** real phones and iOS, real frame rate, how it sounds, physical gamepads, 4x CPU throttle.
