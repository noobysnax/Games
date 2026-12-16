# Judge Report: Iteration 3  (2026-12-16)

**Build tested:** /home/user/Games/anime-fighter/ (index.html + src/*.js) @ git c025423 (served by tools/serve.mjs on :8097)
**Viewports tested:** 844x390 touch, 390x844 touch, 1280x720 keyboard
**Console errors observed:** 0 from the game under real input. console.error, console.warning, pageerror and requestfailed were collected in every session: tutorial, versus, multitouch, pause/rotate, training (all 8 fighters' specials and supers), full arcade ladder with boss and ending, retry, audio, fullscreen, desktop keyboard run, 3-match session with rematch and character change, perf runs (15 unthrottled and 9 at 4x throttle), the hitch test and the victory-pose run.
  - One harness artifact is not counted: `e.target.closest is not a function` (main.js:531). My ko.mjs dispatched a synthetic `pointerdown` whose target was `document` itself, which real input can never produce. That line is unchanged since round 1. After re-targeting the synthetic event at the canvas, the error is gone.
**FPS:** unthrottled avg 58.1-60.0 / 1% low 59.5 in 11 of 15 ten-second fights, and 29.9-30.0 in 4 of 15 (clusters of 12-19 frames at 33 ms). 4x throttle avg 40.7-57.1 (mean 50.5 over 9 runs), with adaptive scale settling at 1.0-1.25.

Evidence:
- Screenshots are in `judge/round3/`. Contact sheets: `contact-victory.png`, `contact-victory-zoom.png`, `contact-super-cutins.png`, `contact-super-payoffs.png`, `contact-specials.png`, `contact-tutorial.png`, `contact-menus.png`, `contact-desktop.png`, `contact-portrait.png`.
- Scripts and raw logs are in `judge/round3/scripts/`:
  - Round-2 scripts, retargeted to :8097: a1-a9, au, fs, d1, p1, ui, ko, vic, hitch, idle, mash2, bots, perf, perf2, session.
  - New scripts: `port.mjs` (button taps across 3 rotations), `perf3-6.mjs` (long-frame logging, cold runs, repeated 4x runs), `ctl.mjs` (blank-canvas rAF control) and `sheet.py`.
  - Logs: `run1.log`, `run2.log`, `bots.log`.

### Verification of the round-2 required fixes
1. **[C9] Franchise technique names and the Itachi look: DONE.**
   - The round-2 acceptance grep returns 0 hits. So do the round-1 grep and the C9 trademark list. The builder's much wider list (plans/fix-round-2.md) also returns 0.
   - I ran my own extra grep of about 60 more Naruto/JJK/Bleach/DB terms (sasuke…aizen, kamehameha, kaioken, getsuga, bankai, kido, genjutsu, shuriken, kunai, ryomen, hakari, boogie, straw doll, raiton/katon/fuuton…). The only hits are generic words: `drawShadow`, "shadow" in Tobari's blurb, and the game title "Cursed Shinobi Clash".
   - `node test/names.test.mjs`: 4 passed. `node test/sim.test.mjs`: 21 passed.
   - Karasu now has slate feather hair, violet eyes and a black mantle with violet chevrons and a feather hem. The red oval/cloud motif and red eyes are gone (contact-victory-zoom.png, L11-select-p1.png).
   - Kaito's leaf-style plated headband is now goggles, and his whiskers are now a cheek plaster. Sora's black blindfold is now a silver gem band. Compare round2/L01-title.png with round3/L01-title.png.
2. **[C12] Adaptive-resolution ratchet: DONE.**
   - hitch.mjs: three 150 ms stalls leave the scale at 2 → 2 → 2 → 2, and it is `[2, 60, '2']` after 15 s.
   - Under real sustained load (4x throttle) the scale drops to 1.0. It returns to 2.0 within one match after the throttle is removed (perf.mjs "mem run 0 scale 1.25 → run 1 scale 2").
   - Median-window logic is at main.js:594-616. Persistence happens only after 10 s (main.js:601).
   - The combo counter now sits under the HUD, outside the fighters' columns (L16-multitouch-1.png, L05-tut-combo.png, P06). "X WINS / PERFECT" sit above every head (contact-victory.png, X-corner-ko.png).
3. **[C8] Victory poses: DONE.** All 8 victory crops show both arms clear of the face (contact-victory-zoom.png).
4. **[C11] Friendlier Easy: DONE.**
   - mash vs Easy: 25, 25, 28, 25 and 24 of 40 (60-70%) over 5 seed sets, including a new seed, 31337.
   - Idle loses 0/12 at every level including boss.
   - Structured vs Easy is 40/40.
5. **[C17/C7] polish (unlock, super stingers): not done.** These were optional.

### Key measurements (fresh this round)
- **Load and offline:** loadEventEnd 58-63 ms. No external http(s) script or style sources.
- **Taps to fight:** Versus takes 4. Arcade takes 2, then the VS screen auto-advances.
- **Latency/buffer (a3):** keydown to attack takes 1 frame (3 of 3 trials). Mashing H then L1 during recovery produced the buffered chain `H…,L1…`.
- **Multi-touch (a4):** with the stick held, 3 Light taps gave 3 attack starts, and the player moved 125 px.
- **Pinch and double-tap (a2):** visualViewport.scale = 1. scrollHeight = innerHeight in both orientations.
- **Landscape rects (a2), in px:**

  | Light | Heavy | Special | Block | Jump | Super | Pause |
  |---|---|---|---|---|---|---|
  | 72 | 64 | 62 | 58 | 56 | 58 | 44 |

  No pairwise overlap.
- **Portrait rects (a8):** 62-80 px, clear of the stick zone.
- **Rotation (port.mjs):** across 390x844 → 844x390 → 390x844, every Heavy, Light and Special tap gave the right attack state and damage (9/9).
  - The a8 portrait "heavy tap: no damage" line was a harness artifact: P1 was still in hitstun from the AI when the tap landed. port.mjs resets the state first.
- **Hit feel (a5/a6):**
  - Heavy: hitstop 9, shake 7.0 decaying, flash 5, 20 particles.
  - Light: hitstop 3-4, shake 0.
  - Blocked heavy: shake 0, blue shield.
  - Throw beats a blocking dummy (1000 → 905, thrown).
  - Meter: the attacker goes 0 → 10.0 and the defender to 6.4.
- **Bot win-rates** (bots.mjs, 40 best-of-3 matches per cell, P1 bot wins, 5 seed sets: 1, 2, 1000, 77777, 31337):

| Bot | vs Easy | vs Normal | vs Hard |
|---|---|---|---|
| idle (idle.mjs, N=12 per level incl. boss) | 0 | 0 | 0 (boss 0) |
| mash | 24-28 (60-70%) | **3-7 (7.5-17.5%)** | 1-3 (2.5-7.5%) |
| mashAll | 38-40 (95-100%) | 10-18 (25-45%) | 0-3 (0-7.5%) |
| structured | 40 (100%) | **29-33 (72-82%)** | 15-20 (37-50%) |

  AI vs AI: Hard beat Easy 40/40, Normal beat Easy 40/40, Hard beat Normal 36/40, for every seed.
  - mash2: Normal blocks 6.6 per match and Easy 2.9.
  - Easy still uses every tool against an idle player: L1 323, L2 144, JH 108, S 40, X 14, S2 7, …
  - Matches last 51-99 s.
- **KO to results (ko.mjs):** 2.45-2.52 s natural (147-151 frames). Tap-skip takes 0.88 s (53 frames).
- **Heap (CDP after GC):**
  - perf2: 2.73 → 3.02 MB over 3 matches.
  - session.mjs: 2.85 → 3.05 → 3.17 MB across match, rematch and character change (+11%).
  - Particles stay capped (max seen 66).
- **Audio (au.mjs):** no AudioContext before the gesture. It is `running` after the first tap, with 35 oscillators in a fight. Mute stops synthesis (0 new oscillators) and persists across reload.
- **Fullscreen (fs.mjs):** set on tap and cleared on the second tap.
- **Arcade (a9):**
  - The 5-fight ladder runs normal ×3, hard, then **boss** (Shuzen, hp 1375).
  - The Kaito ending splash ("…a plate of dumplings") is followed by CHAMPION!.
  - Clears and stats persist. The lose path shows RETRY/QUIT.
- **Frame pacing:**
  - perf2 measures game work per frame at a median of 0.70 ms and p95 1.2 ms unthrottled (DSF 2).
  - A blank-canvas control page had 0 long frames in 3×10 s.
  - The 33 ms clusters in 4 of 15 game runs are intermittent. When logged (perf6) they did not line up with supers or particle peaks, and three repeat cold runs were clean.

### C9 likeness and name audit (independent)
- **Names, titles, blurbs, endings, moves, supers, stages and HUD strings:** I read all of them in roster.js, stages.js, render.js, main.js and index.html. There are no verbatim lifts or literal translations of a technique, character or place name.
  - Stage names: Maplewind Rooftops, Torii Hilltop (Blood Moon), Neon District Rooftop.
  - Supers: Gale Squad Barrage, Prism Lance, Ember Breaker, Skyfall Serpent, Ink Abyss, Blossom Tempest, Red Moon Carnage, Raven Reverie.
- **Remaining homage-level echoes.** These are not violations, but they are the closest points to the line:
  - **HARU, "Blossom Brawler".** "Haru" plus "Blossom" glosses Haru(no) Sakura. The kit adds pink hair, green eyes, super strength from "precise energy control" and a self-heal on the super. That is a full Sakura trait bundle, but there is no lifted name and no costume copy (flower pin, plum top).
  - **KAITO, "Whirlwind Ninja".** "Whirlwind" sits near "Uzumaki" (whirlpool). He has blond spiky hair and an orange top with teal. This is the standard's own example archetype ("orange-clad ninja with clone/spiral-orb techniques").
  - **TOBARI.** The name is the common Japanese word 帳 ("curtain"), which JJK also uses for its barrier. It is a generic word.
  - **SORA.** Gravity Well (blue pull orb) plus Prism Lance (purple beam) echoes the Blue/Purple pairing. This is VFX homage under the standard's allowed "blindfolded strongest" archetype.
- **Looks:** none of the 8 is a one-to-one likeness at select-screen or fight size (L11-select-p1.png, contact-victory-zoom.png).

## Scores

| ID | Criterion | ★ | Score (0-5) | Evidence (screenshot file / source line / measurement) | Required fix (if < 5; mandatory if below bar) |
|----|-----------|---|-------------|--------------------------------------------------------|-----------------------------------------------|
| C1 | Touch control scheme & layout | ★ | 5 | L16-multitouch-1.png: stick on the left, 6 semi-transparent ringed buttons on the right, 56-72 px, no overlap (a2), pressed state on Light. Floating stick. Multi-touch: 3/3 attacks while moving 125 px (a4). No zoom or scroll after double-tap and pinch (L17). Portrait buttons are clear of the stick (a8). Fighters are kept left of the cluster in the corner (X-corner-right.png). | (polish) A KO'd body lying near centre can sit under the Jump button (contact-victory.png). |
| C2 | Input responsiveness & buffering | ★ | 5 | pointerdown/keydown only. 1-frame latency (a3, 3/3). BUFFER = 8 (sim.js:9), buffered L1 out of H recovery (a3). Special/super cancels. Fixed 60 Hz accumulator, dt clamp 100 ms, max 8 steps (main.js:624-638). | none |
| C3 | Keyboard / desktop parity | | 5 | d1.mjs ran title → first-run Skip → select P1/P2 → VS → fight → Esc pause/resume → results → Enter rematch, keyboard only (D01-D12, contact-desktop.png). Touch overlay hidden on desktop. Crossover flips both (958/-1, 782/+1). Key legend on the title and in Controls. | (polish) The title key legend is small at 1280x720. |
| C4 | Move set & combat systems | ★ | 5 | roster.js:13-55: 3-hit chain, H, launcher and air normals from 4 archetype profiles with distinct frame data. 2 unique specials plus a super per fighter (roster.js:57-207). Block with chip and blockstun, punishable enders, throw beats block (a6), throw tech, counters, backdash invuln, knockdown/wake-up, juggles, meter build and spend (a6: 0 → 10 attacker, 6.4 defender). Training readout shows the frame data (contact-specials.png). | none |
| C5 | Combo feedback & skill expression | | 5 | Counter with hits and damage (L05, P06, L16). Scaling and PUNISH bonus (sim.js:195-201). Mash beats Normal only 7.5-17.5% (5 seed sets × 40). Structured beats Normal 72-82%. | none |
| C6 | Hit impact | ★ | 5 | Hitstop 9 / shake 7 / flash / 20 sparks on heavy. Light: hitstop 3-4, shake 0 (a5/a6, L20-L22). Blocked: blue shield, shake 0 (L24). KO: slow-mo, flash and "K.O." (L37-ko.png). | none |
| C7 | Audio | ★ | 5 | Layered noise+tone SFX and per-element special sounds (audio.js:81-92). Super, KO, throw and counter sounds, announcer and music loop. Unlocks on the first gesture, 35 oscillators in a fight, mute persists (au.mjs). | (polish) The super start sound is still shared by all fighters. |
| C8 | Animation & motion quality | | 5 | Distinct eased idle/walk/jump/crouch/block/hitstun/juggle/down/getup/throw poses (contact-specials, contact-tutorial). Crossover correct (d1). **All 8 victory poses now keep the arms clear of the face** (contact-victory-zoom.png). | (polish) 5 of 8 share the same raised-fist victory pose. |
| C9 | Roster & differentiation | ★ | 4 | 8 fighters, each with name, title, bio, style and ending. Stats: hp 900-1100, speed 0.9-1.2, power 1.0-1.12. 4 normal profiles. Silhouettes are distinct at thumbnail size (L11-select-p1.png). Unique special and super VFX (contact-specials/cutins/payoffs). Trademark grep: 0 hits. Round-1, round-2 and the extended grep: 0 hits. names.test passes. Karasu's Itachi markers (red eyes, red-oval cloak, Fireball/Crow Clone) are gone. Kaito's plated headband and whiskers and Sora's black blindfold are replaced. Remaining issues are minor: HARU's name and title gloss Haru(no) Sakura (with pink hair, green eyes, energy-control strength and heal), KAITO's "Whirlwind" sits near Uzumaki, and Kaito's Gale Orb and Sora's Gravity Well are both blue ring-orbs (orbs.png). | Recommended, not blocking: retitle HARU (e.g. drop "Blossom" for a non-floral title) or change the hair/eye pairing. Give Kaito's Gale Orb a distinct colour (e.g. teal/wind streaks) so it doesn't read like Sora's Gravity Well. |
| C10 | Signature spectacle & stages | | 5 | Cut-in with portrait band, move name, fighter name and speed lines for all 8 (contact-super-cutins.png). Screen-filling payoffs for all 8 (contact-super-payoffs.png): petal storm, clone swarm, violet crescent night, sky bolt, slash storm, prism beam, ink spikes. 3 parallax stages with ambient leaves, rain, neon and lanterns. | none |
| C11 | AI quality & fairness | ★ | 5 | Same input interface plus reaction delay (ai.js:1-16). Idle loses 0/12 at every level incl. boss. A newcomer masher beats Easy 60-70%. Structured beats Easy 100%, Normal 72-82% and Hard 37-50%. Hard beats mash 92-97%. AI-vs-AI ordering is clean (40/40, 40/40, 36/40). Every level uses a varied move mix including specials and super (idle.mjs). No loops seen. | none |
| C12 | HUD readability | ★ | 4 | Damage-trail HP bars, meter with SUPER READY, timer, pips, names, combo with damage. All visible DOM text ≥ 12 px on 6 screens (ui.mjs). Viewport meta, safe-area and DPR all handled. Adaptive scale is now robust (hitch.mjs stays at 2.0). In fights, the combo and announcer text are clear of heads (L16, L05, contact-victory). **New minor issue (training only):** the moved combo counter now draws under the "DUMMY: STAND" chip, so the hit number is half hidden. The frame-data chip also covers the special-name callout (contact-specials.png; crop of S-kaito-S.png). | In Training, move the frame-data/dummy chips below the combo block, or offset the combo counter when `training` is on. Acceptance: S-*-S.png crops show the combo number and the move callout unobstructed. |
| C13 | Orientation, resize, fullscreen | ★ | 5 | Real portrait layout (contact-portrait.png). Mid-fight rotations 390x844 ↔ 844x390 keep state, and all 9 taps across 3 rotations attack correctly (port.mjs, PT-*.png). Fullscreen API with fallback (fs.mjs). No scroll in either orientation. | none |
| C14 | Menus & flow | | 5 | Title → mode → select (bio, stats, moves, Move List, difficulty, stage) → VS → Round 1/Fight → KO/TIME/DRAW → results → rematch/characters/menu (contact-menus.png, a8). Pause has resume, move list, restart, sound, hitboxes and quit. Auto-pause on visibilitychange (0 frames advanced). Time-over by health and draws handled. 4 taps to fight. KO to results 2.5 s, 0.9 s with tap. | none |
| C15 | Tutorial & discoverability | ★ | 5 | 9-step interactive tutorial. Idle stays on step 0, and each step advanced only after its action (a1: walk, jump, combo, heavy, special, block, throw, super). Skip works and is persisted (no first-run after reload). Box docked above the fighters (contact-tutorial.png). Move list from pause and select. Labeled icon buttons. | none |
| C16 | Performance & stability | ★ | 4 | 0 game console errors (one harness-only artifact explained above). Heap +6-11% over 3 matches. Particles capped. Self-contained. 58-63 ms load. Unthrottled avg 58.1-60.0 in all 15 runs. 4x throttle mean 50.5 (9 runs). **Minor issues:** in 4 of 15 unthrottled 10 s fights, clusters of 33 ms frames pulled the 1% low to 30 fps (below the 40 fps target), and one 4x run averaged 40.7 (below the 45 needed for a 5). Game work per frame is only 0.7 ms median, and the blank-canvas control is clean, so the cause is intermittent and not CPU-bound. | Find the source of the intermittent 33 ms clusters (e.g. log `performance.now()` around stage-cache builds, speechSynthesis calls and canvas resizes in the first seconds of a fight). Acceptance: 10 cold perf5 runs all show 1% low ≥ 40 and 4x avg ≥ 45. |
| C17 | Modes & replayability | | 5 | Arcade 5-fight ladder with escalation, boss (hp 1375, aura, BOSS tag), per-fighter ending and CHAMPION. Retry on loss. Versus with difficulty and stage. Training with dummy modes, infinite hp/meter and frame data. Persisted wins/losses/clears/best combo on the title. 99 s rounds, matches 51-99 s, 1-tap rematch. | (polish) Add an unlock (alt palette or stage) on arcade clear. |

## Summary
- **Average:** 4.82 / 5 (need ≥ 4.00)   [5+5+5+5+5+5+5+5+4+5+5+4+5+5+5+4+5 = 82 / 17]
- **Min score:** 4 on C9, C12, C16 (need ≥ 3)
- **Must-haves below 4:** none
- **Auto-fail conditions:** none.
  - Zero game console errors under real input.
  - The trademark-name grep is clean.
  - The round-1, round-2 and extended franchise-term greps are clean.
- **VERDICT:** PASS

## Prioritized fix list (FAIL only)
Not required (PASS). Remaining polish, in priority order:
1. [C16] Find and remove the intermittent 33 ms frame clusters seen on cold fights. Acceptance: 10 cold perf5.mjs runs each show 1% low ≥ 40 fps, and perf4.mjs 4x runs each average ≥ 45.
2. [C12] In Training, stop the combo counter from drawing under the DUMMY/frame-data chips, and stop the frame-data chip covering the special-name callout.
3. [C9] Move HARU further from Haruno Sakura: change the "Blossom" title, or the pink-hair/green-eye pairing. Recolour Kaito's Gale Orb so it differs from Sora's blue Gravity Well.
4. [C1] Keep downed bodies out from under the Jump button, or fade buttons slightly during the round-end outro.
5. [C8/C7/C17] Per-fighter victory poses and super stingers, plus an arcade-clear unlock.

## Regressions vs previous iteration
- **C16: 5 → 4.**
  - This round I ran more trials: 15 unthrottled and 9 throttled, against 3 and 2 last round.
  - 4 of the 15 unthrottled runs had 1% lows of 30 fps, and one throttled run averaged 40.7.
  - Averages are unchanged (58-60 unthrottled), so I can't separate this from environment variance with certainty. I still score it as a minor issue.
- **New minor defect (scored under C12, which stays at 4):**
  - The round-2 fix moved the combo counter into the top band.
  - In Training mode it now collides with the "DUMMY: STAND" chip.
  - In normal fights the new placement is an improvement.
- **No other score dropped**, and no new console errors, softlocks or flow bugs appeared.
- **Improvements:**
  - C8 4 → 5 (victory poses fixed).
  - C9 3 → 4 (all lifted names removed; Itachi markers and Naruto headband/whiskers and black blindfold redesigned).
  - C11 4 → 5 (Easy now beatable by a masher, 60-70%, while idle still loses 100%).
  - The C12 adaptive-scale ratchet is fixed. C12 stays at 4 only because of the training overlap.
