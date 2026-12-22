# Judge Report: Iteration 8  (2026-12-22)

**Build tested:** clean export of commit 6334110. "Old" means the round 7 build (c0a1ae1), run with the same scripts.
**Viewports tested:** 844x390 and 667x375 touch, 390x844 touch, 1280x720 keyboard
**Console errors observed:** 0 in every browser run, including with Web Audio removed
**FPS:** not evidence here (software rendering). Real-device speed is unmeasured; 4x throttle was not run.

`npm test`, smoke and audio tests pass (58 of 58 trials; 56 sounds, peak 0.91). Sound was measured, not heard. Screenshots and scripts stayed in a scratch folder. Ranges in brackets are 95% confidence intervals.

## Scores

| ID | Criterion | ★ | Score (0-5) | Evidence (screenshot file / source line / measurement) | Required fix (if < 5; mandatory if below bar) |
|----|-----------|---|-------------|--------------------------------------------------------|-----------------------------------------------|
| C1 | Touch control scheme & layout | ★ | 4 | 66 px buttons, 5.7 px smallest gap. At 844x390 at most 11% of a fighter is covered, only feet when far apart. At 667x375 the controls still cover 38-49% of far-apart fighters. | Fix 3 |
| C2 | Input responsiveness & buffering | ★ | 5 | 0 ms tap attacks; no leaks from pause or versus card. | |
| C3 | Keyboard parity | | 5 | Rematch, pause and both key lists rechecked. | |
| C4 | Move set & combat systems | ★ | 5 | Win rates 42-54% by the named command, 43-57% on two other seed sets; counters and grab recharge still correct. | |
| C5 | Combo feedback & skill | | 4 | Edge-of-range tapping on Normal now wins 28-54% (old 60-87%); walk-in mash 6/60; structured bot 37/60. | Lumen's L at 135 (54%) is the only one above half |
| C6 | Hit impact | ★ | 5 | Sparks land on the contact point with the shifted camera. | |
| C7 | Audio | ★ | 5 | 56 clean sounds; error-free without Web Audio. | |
| C8 | Animation | | 5 | No broken poses in this round's stills. | |
| C9 | Roster | ★ | 5 | Ten distinct fighters; name test passes. | |
| C10 | Spectacle & stages | | 5 | Cut-in, super name and K.O. framing still correct with the new camera. | |
| C11 | AI quality | ★ | 4 | Tapping light no longer beats Hard or Boss. One narrow Gantry routine still wins 62-63%. | Fix 2 |
| C12 | HUD readability | ★ | 3 | New: at 844x390, whenever fighters are close, their heads are behind the health bars. Damage numbers land on the bars and timer. | Fix 1 |
| C13 | Orientation & resize | ★ | 5 | Mid-fight rotation and scroll fine; portrait is not affected by the lift. | |
| C14 | Menus & flow | | 5 | Versus card, rematch, auto-pause and quit rechecked. | |
| C15 | Tutorial | ★ | 5 | Driven to completion and saved. | |
| C16 | Performance & stability | ★ | 5 | Zero errors; heap flat at 39.6 MB across 13 match starts. Scored under rule 4b.5; phone speed is unknown. | |
| C17 | Modes & replayability | | 5 | Story on Normal played to the ending and saved; Survival on Hard ran and saved. | |

## Summary
- **Average:** 4.71 / 5 (need >= 4.50 under section 4b)
- **Min score:** 3 on C12 (need >= 4)
- **Must-haves below 4:** C12
- **Auto-fail conditions:** none (no console errors, no trademark names)
- **Win-rate bar (4b.4):** met
- **VERDICT:** FAIL

The AI problem that failed rounds 4 to 7 is solved. This round fails on a new camera regression, which looks like a one-line fix.

## Status of the round 7 bugs
1. **Tapping light from the edge of range: fixed.** 180 fresh matches per cell:

   | Pattern | Normal | Hard | Boss | Old Hard / Boss |
   |---|---|---|---|---|
   | Orrel, Down + L | 32% | 9% (6-14) | 13% (9-18) | 75% / 70% |
   | Moss, Down + L | 28% | 12% (8-18) | 8% (5-13) | 75% / 71% |
   | Vesper, Down + L | 28% | 16% (11-22) | 9% (6-14) | 74% / 68% |
   | Moss, L | 28% | 19% (14-25) | 21% (16-28) | 71% / 58% |
   | Orrel, L | 46% | 27% (21-34) | 22% (16-28) | 71% / 54% |
   | Ashgar, L | 44% | 27% (21-34) | 28% (22-35) | 67% / 58% |
   | Halla, L at 120 | 40% | 41% (34-48) | 41% (34-48) | 65% / 56% |

2. **Right-hand fighter under the buttons: fixed at 844x390,** 11% covered at full distance and 3% at middle distance. Not fixed at 667x375.

## Prioritized fix list (FAIL only)
1. [C12] **Heads hidden behind the health bars in close combat on touch landscape.** The bars and meters fill y 28 to 60. With fighters 100 units apart, the top of the head is at about y 30 (old about 100).
   - Centre of the head at 100 units apart: Orrel 47, Lumen 48, Ashgar 50, Vesper 58, Halla 65. Their faces are partly or wholly behind the bars. Juno, Bram, Moss, Dune and Gantry are at 73-104, so mainly hair, hats or horns are hidden.
   - It affects standing fighters, in the centre and in both corners, for as long as they are close. It clears by about 400 units apart. 667x375 is the same.
   - Damage numbers follow the fighters correctly, so they now draw at y 42-47, on top of the bars and timer.
   - Cause: `main.js` applies the full 0.36 lift at any distance, but only far-apart fighters need it.
   - In a scratch copy I multiplied the lift by `clamp((distance - 200) / 300, 0, 1)`. Heads returned to y 100 or lower at every distance. Button cover was 0% at 100 units, peaked at 16% (one fighter's legs) at 300, and was unchanged from 500 up.
   - Acceptance: head tops at y 62 or lower for all ten fighters, at 100, 200, 300 and 500 units apart and in both corners.
2. [C11] **Gantry's guard, jab and EX clamp routine.** Hold B, tap L about every 40 frames at 125 units, and press Star instead of L on alternate taps once at 35 meter. It wins 111/180 on Hard, 62% (54-68), and 113/180 on Boss, 63% (56-70); about 78% on Normal.
   - It is narrow: at 95, 110, 135 or 150 units, or at 24 or 60 frame rhythm, it falls to 6-35%. It uses three buttons and block timing, so I treat it as minor.
   - EX Crane Clamp ignores the 84-frame grab recharge: two missed ones came out 50 frames apart. Acceptance: EX clamp shares the recharge, and this routine wins under 50%.
3. [C1] **Small phones (667x375):** far-apart fighters are still 38-49% covered. Acceptance: under about 15%.

Taste: the scene moves 71 px (18% of the screen height) down and up on every jump, because the lift is dropped in the air. The movement is smooth, but the standing opponent slides with it. Fix 1 would remove it in close fights.

## One- and two-button search
- **Coverage:** 1,635 patterns (609 one-button, 1,026 two-button) at spacings of 95 to 240 units including the edge of jab range, some also holding block. All ten fighters, Hard and Boss, about 99,000 matches in stages of 3, 12 and 36, with finalists replayed 180 times on fresh seeds.
- **Above half with confidence:** only the Gantry routine in fix 2.
- **Next best on Hard / Boss:** Halla alternating L and Down + L 51% (44-58) / 47% (40-54); Lumen L then Star 43% / 39%; Juno L 42% / 39%; Halla L 42% / 37%. None is clearly above half.
- **What could be missed:** a pattern that truly wins 70% had about a 77% chance of being caught, 80% about 89%, 60% about 58%. Edges under about 60% could remain.

## Regressions vs previous iteration
- **Scores:** C5 up from 3 to 4, C11 up from 3 to 4, C12 down from 5 to 3. Average unchanged at 4.71.
- **Too passive? Slightly more careful, not passive.** Against the structured bot the CPU attacks 49-50 times a minute (old 54-55) and guards 28-29% of the time (old 20-21%). The longest single gap between attacks was 14 s (old 11 s). It still beats idle and always-blocking players 30/30.
- **Too hard? No.** The structured bot wins 37/60 on Normal, 19/60 on Hard and 16/60 on Boss. Bots that use a better plan do well: whiff punishing wins 63% on Hard and 40% on Boss, and throwing guarding opponents 46% and 35%.
- **Baiting:** jabbing to make it guard, then throwing, wins 5/30 on Hard and 2/30 on Boss, still low.
- **Trimmed jabs are usable.** Jab reach is now 116-128 units (old 116-142). The full three-hit chain still connects from 114 units or further for everyone, at each fighter's maximum jab reach or within 2 units of it, and all 58 trials land. Dune's low keeps a 152 reach, but nothing with it reached the final stage.
- **Not verified:** real phones and iOS, real frame rate, how it sounds, physical gamepads, 4x CPU throttle.
