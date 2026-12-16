# Judge Report: Iteration 2  (2026-12-16)

**Build tested:** /home/user/Games/anime-fighter/ (index.html + src/*.js) @ git 5e1a0ff (served by tools/serve.mjs on :8096)
**Viewports tested:** 844x390 touch, 390x844 touch, 1280x720 keyboard
**Console errors observed:** 0. console.error, console.warning, pageerror and requestfailed were collected in every session: tutorial, versus, pause/rotate, training, arcade full ladder with ending, retry, audio, fullscreen, perf, hitch test, desktop keyboard run, 3-match session with rematch and character change, and the victory-pose run.
**FPS:** unthrottled avg 60.0 / 1% low 59.5 (844x390 DPR 3, three 10 s fights with supers). 4x throttle avg 53.5 and 58.5 (1% low 20.0 / 29.9), with adaptive scale settling at 1.25 and 1.0.

Evidence: screenshots in `judge/round2/` (contact sheets: `contact-super-cutins.png`, `contact-super-payoffs.png`, `contact-specials.png`, `contact-tutorial.png`, `contact-menus.png`, `contact-training.png`, `contact-end.png`, `contact-portrait.png`, `contact-desktop.png`, `contact-corner.png`, `contact-victory.png`, `contact-victory-zoom.png`). Every script that produced a number is in `judge/round2/scripts/`. These are the round-1 scripts with `megu` changed to `tobari` and the port set to 8096, plus new scripts: `a9.mjs` (adapted for the ending modal), `idle.mjs`, `hitch.mjs`, `session.mjs`, `ko.mjs`, `ui.mjs` and `vic.mjs`.

### Key measurements
- **Load:** loadEventEnd 44 ms. No external http(s) script/style sources (grep is empty).
- **Taps to fight:** Versus takes 4. Arcade takes 2, then the VS screen auto-advances.
- **Latency/buffer:** keydown to attack takes 1 frame (3 of 3 trials). L pressed during H recovery came out when recovery ended (a3).
- **Multi-touch (CDP, a4):** with the stick held, 3 Light taps gave 3 attack starts, and the player moved 125 px during the taps.
- **Pinch/double-tap:** visualViewport.scale = 1. scrollHeight = innerHeight in both orientations.
- **Landscape button rects (a2):** light 72, heavy 64, special 62, block 58, jump 56, super 58 px. Pause is 44 px. No pairwise overlap.
- **Portrait (a8):** stickZone spans x 0-156 and the first button starts at x 210, so there is no intersection.
- **Corner test (ui.mjs, contact-corner.png):** fighters pushed to the right wall, and a KO in the right corner, stay left of the button cluster.
- **Font scan (ui.mjs):** every visible DOM text node on title, select, VS, fight, pause and move list at 844x390 is ≥ 12 px.
- **Hit feel (a6):** heavy hit gives hitstop 9 / shake 7 / flash / 20 particles. Light gives hitstop 4 / shake 0. Blocked heavy shows a blue shield with shake 0. Throw beats a blocking dummy (1000 to 905, juggle). Meter goes 0 to 4.8 on hit for the attacker and to 7 for the defender.
- **Bot win-rates** (bots.mjs, 40 best-of-3 matches per cell, P1 bot wins; 4 seed sets: 1, 2, 1000, 77777):

| Bot | vs Easy | vs Normal | vs Hard |
|---|---|---|---|
| idle (idle.mjs, N=12 per level incl. boss) | 0 | 0 | 0 (boss 0) |
| mash | 9-14 (23-35%) | **4-7 (10-17.5%)** | 1-3 (2.5-7.5%) |
| mashAll | 23-27 (58-68%) | **10-18 (25-45%)** | 0-3 (0-7.5%) |
| structured | 39-40 (98-100%) | **29-33 (72-82%)** | 15-20 (37-50%) |

AI vs AI: Hard beat Easy 40/40, Normal beat Easy 40/40, Hard beat Normal 36/40. mash2.mjs: **Normal blocks 6.6 per match** against the masher (it was 2.0); Easy blocks 5.1. AI move mix stays varied at every level (L1/L2/L3/S/S2/LH/H/X/JH/JL all used; idle.mjs). Matches average 59-96 s.
- **KO to results (ko.mjs):** 2.65 s (159 frames) without input. Tap or key skips the outro (main.js:582-588).
- **Heap (CDP Runtime.getHeapUsage after GC, session.mjs):** 2.88 MB after match 1, 2.98 after a rematch, 3.16 after a character change (+9.7% across 3 matches). Particle pool is capped at 420 (render.js:6, 87).
- **Adaptive resolution (hitch.mjs):** unthrottled scale is 2.0 (backing 1688 px for 844 CSS). **A single 150 ms main-thread stall lowers the scale by 0.25 and it never recovers within the session.** Three stalls left it at 1.25 after 15 s of steady 60 fps. The value is also written to `acc.renderScale`. Cause: `adapt.failed` is set on every drop and blocks any step-up to that value (main.js:599-607), and one long frame in an 8-frame window pushes the average over 20 ms.
- **Audio (au.mjs):** no AudioContext before the gesture. After the first tap it is `running` with 37 oscillators in a fight. Mute stops synthesis and persists across reload.
- **Fullscreen (fs.mjs):** the element is set after the tap and cleared on the second tap.
- **Arcade (a9.mjs):** the 5-fight ladder escalates normal, normal, normal, hard, **boss** (Shuzen · BOSS, hp 1375 vs 1100, red aura; L42-arcade-fight4.png). Then comes the per-fighter ending splash (L44a-arcade-ending.png), then CHAMPION! results. Clears and stats persist in localStorage. Lose path offers Retry.
- **Franchise-name grep:** the round-1 acceptance grep (`hollow: ?purple|lapse|infinity|black flash|divergent|malevolent|dismantle|cleave|nue|moon reader|hidden leaf|shibuya|megu`) returns **0 hits**, and the C9 trademark list returns 0 hits. A wider grep for Naruto/JJK technique names finds **verbatim Naruto technique names still shipped in the UI**:
  - `Great Fireball` (roster.js:179). This is the Uchiha "Great Fireball Technique".
  - `Crow Clone` (roster.js:181). This is Itachi's "Crow Clone Technique".
  - Both belong to KARASU ("crow"), a red-eyed, black-cloaked crow illusionist whose cloak has red oval motifs (contact-victory-zoom.png). Together they reproduce the Itachi character beyond the archetype.
  - Near-glosses: `Spiral Sphere` (roster.js:65, the common English gloss of Rasengan) and `Thunder Chirp` (roster.js:114, Chidori). `Flash Step` (roster.js:116) is Bleach's English name for Shunpo.

## Scores

| ID | Criterion | ★ | Score (0-5) | Evidence (screenshot file / source line / measurement) | Required fix (if < 5; mandatory if below bar) |
|----|-----------|---|-------------|--------------------------------------------------------|-----------------------------------------------|
| C1 | Touch control scheme & layout | ★ | 5 | L15/L16 and contact-super-payoffs.png. Stick on the left, 6 semi-transparent ringed buttons on the right, 56-72 px, no overlap (a2). Floating stick with dead zone. `.down` pressed state (L16-multitouch-1: Light highlighted). Multi-touch verified (a4). No zoom or scroll after double-tap/pinch. Portrait buttons are now clear of the stick zone (a8). Fighters are kept out from under the cluster in the corner (contact-corner.png, render.js:55-77). | none |
| C2 | Input responsiveness & buffering | ★ | 5 | pointerdown/keydown only. 1-frame latency measured. BUFFER = 8 (sim.js:9, 101) with buffered attack out of recovery (a3). Special/super cancels on block, full chain only on hit (sim.js:445-455). Fixed 60 Hz accumulator, dt clamp 100 ms, max 8 steps (main.js:615-628). | none |
| C3 | Keyboard / desktop parity | | 5 | d1.mjs ran title, first-run Skip, select P1/P2, VS, fight, Esc pause/resume, results and Enter-rematch with keyboard only (D01-D12, contact-desktop.png). Key legend on the title and in Controls. `#touch.show` = false on desktop. Crossover flips both (p0 x956 facing -1, p1 x783 facing +1). Jumping fighter stays below the HUD (D09). | (polish) The title key legend is very small relative to the 1280x720 screen. |
| C4 | Move set & combat systems | ★ | 5 | roster.js:13-55: 3-hit chain, H, launcher, 2 air normals from **4 archetype profiles** (balanced/rush/power/reach) with distinct startup/recovery/reach/damage (e.g. H 8/4/17 rush vs 13/5/22 power vs 11/4/21 with 148 px reach). Each fighter has 2 unique specials and a super. Block with chip/blockstun, block penalties make enders punishable (L3 +9, H +10). Throw beats block, with throw tech (sim.js:271-277). Backdash invuln, counter stances, knockdown/wake-up invuln, juggle, meter build/spend. Training readout confirms per-archetype frame data ("Dash Hook (8/4/17)", "Quick Jab (3/3/7)", contact-training.png). | none |
| C5 | Combo feedback & skill expression | | 5 | Counter with hits and damage (L05, L16, P06). Scaling 9%/hit, floor 35% (sim.js:199). "PUNISH" +15% bonus (sim.js:195-201). Mash wins only 10-17.5% vs Normal, mashAll 25-45%, structured 72-82% (4 seed sets × 40 matches). | none |
| C6 | Hit impact | ★ | 5 | Hitstop [4,6,9,11] and shake [0,3,7,12] by power (sim.js:210-211). Measured heavy 9 f / shake 7 / flash / 20 sparks, light 4 f / shake 0 (a6, L20-L22 sequences). Blocked hits show a blue hex shield with no shake (L24). KO adds slow-mo 45, hitstop 18, shake 16, flash and "K.O." (sim.js:232, L37). | none |
| C7 | Audio | ★ | 5 | audio.js: layered noise+tone SFX, 12 per-element special sounds (audio.js:81-91), super, KO, throw, counter, clash, announcer via speechSynthesis, music loop. Unlocks on the first gesture with 0 warnings. Mute and music toggles persist (au.mjs). | (polish) Super start sound is still shared. |
| C8 | Animation & motion quality | | 4 | Distinct eased idle/walk/jump/crouch/block/hitstun/juggle/down/getup/throw/victory poses. Crossover correct (D09/D10). Downed bodies now rest on the floor (contact-victory.png). **Victory arm still clips through the face: SHUZEN's raised forearm covers his whole face, and KAITO's forearm crosses his cheek** (contact-victory-zoom.png, V-shuzen.png, V-kaito.png). The round-1 fix is only partly done. | Fix `victoryPose` for Shuzen and Kaito (and audit all 8) so the raised arm is beside or behind the head. Acceptance: vic.mjs crops show no limb over any face. |
| C9 | Roster & differentiation | ★ | **3** | 8 fighters with name, title, bio, style, ending line. Wider stats (hp 900-1100, speed 0.9-1.2, power 1.0-1.12). Archetype normals. Silhouettes now distinct (Tobari teal + ochre scarf, Raiken katana, Shuzen horns, Karasu flared cloak; L11 select). Unique special and super VFX (contact-specials/payoffs). Trademark grep: 0 hits. Round-1 term list: 0 hits. **However, shipped UI still uses verbatim Naruto technique names "Great Fireball" and "Crow Clone" (roster.js:179, 181) on KARASU**, whose look (red eyes, black cloak with red oval motifs, crow theme) plus these names reproduces Itachi rather than an archetype. "Spiral Sphere" (Rasengan gloss), "Thunder Chirp" (Chidori gloss) and "Flash Step" (Bleach) are near-verbatim. This is the same violation class that capped C9 at 3 in round 1 (the standard says no licensed names). | Rename: Great Fireball → e.g. "Ember Bloom"; Crow Clone → e.g. "Feather Decoy"; Spiral Sphere → e.g. "Gale Orb"; Thunder Chirp → e.g. "Static Lance"; Flash Step → e.g. "Arc Blink". Replace Karasu's red oval cloak motif with a different pattern (e.g. feather trim). Acceptance: `grep -rniE "great fireball|crow clone|spiral sphere|thunder chirp|flash step|chidori|rasengan|katon|amaterasu|tsukuyomi|sharingan|susanoo" src index.html` returns 0 hits, plus the round-1 grep still returns 0. |
| C10 | Signature spectacle & stages | | 5 | Cut-in with portrait band, move name, fighter name and speed lines for all 8 (contact-super-cutins.png). Screen-filling payoffs for all 8: petal storm, clone swarm, red ring burst, sky bolt (S-raiken-super3.png), full-screen slashes, void beam, ink spikes, "CRIMSON SPARK!" (contact-super-payoffs.png). 3 parallax stages with leaves, rain and embers. City signs now read as neon (CAFE/NOODLE/HOTEL). Cohesive flat style. | none |
| C11 | AI quality & fairness | ★ | 4 | Same input interface plus reaction delay, guard-after-contact, pressure pre-block, reversal and punish (ai.js:9-17). Idle loses 100% at all levels including boss. Easy loses to structured 39-40/40. Hard beats mash (wins 37-39/40). Normal is no longer mash-exploitable (above). Difficulty scales cleanly (AI v AI 40/40, 40/40, 36/40). Varied move mix with no loops seen. Minor issues: a pure light-masher (a newcomer) beats Easy only 23-35%. Structured bot vs Hard is 37-50%, so Hard is beatable but not trivially. | (polish) Lower Easy's guard/reversal slightly so a newcomer masher wins ≥ 40% vs Easy. |
| C12 | HUD readability | ★ | 4 | Damage-trail HP bars, meter with "SUPER READY" on the bar, timer, pips, names, combo with damage. TRAINING is a chip under the timer and the frame-data chip sits top-left (contact-training.png). Tutorial box clears the heads (contact-tutorial.png). All visible text ≥ 12 px (ui.mjs). Viewport meta correct, safe-area handled, DPR-aware. Remaining issues: (a) **the adaptive backing-store scale ratchets down on single hitches and never recovers in-session** (hitch.mjs: 2.0 → 1.25 after three 150 ms stalls, still 1.25 after 15 s at 60 fps; persisted to localStorage), so a DPR-3 phone can drop to a soft image (X-after-hitch-scale.png). (b) The combo counter draws over the defender's head (L16-multitouch-1.png). (c) "PERFECT"/"X WINS" announcer text covers the winner's head when the KO happens near centre (X-corner-ko-crop.png). | Make adapt() robust: use the median or drop the max frame of each window, ignore windows containing a > 50 ms frame, and let `adapt.failed` decay (e.g. reset after 10 s of good frames) so the scale climbs back. Offset the combo counter and round-end text away from fighter heads. |
| C13 | Orientation, resize, fullscreen | ★ | 5 | Real portrait layout (contact-portrait.png). Mid-fight rotate to portrait and back keeps state. Rects recomputed. Heavy in portrait dealt 78 and Light in landscape after rotating back registered (a8). Fullscreen API works with iOS fallback (fs.mjs). No scroll either way. | none |
| C14 | Menus & flow | | 5 | Title → mode → select (bio, stats, moves, Move List in header, difficulty, stage) → VS → Round 1/Fight → KO/TIME/DRAW → results → rematch/characters/menu (contact-menus.png, contact-end.png, a8). Pause has resume, move list, restart, sound, hitboxes and quit. The move-list modal is now opaque (L32). Auto-pause on visibilitychange (0 frames advanced). Time-over by health and draws handled. 4 taps to fight. KO to results takes 2.65 s and is tap-skippable. | none |
| C15 | Tutorial & discoverability | ★ | 5 | 9-step interactive tutorial. Each step advanced only after its action (idle 2 s stayed on step 0; a1). Skip exists and `acc.tutorialDone` persists (no first-run after reload). Box docked above the fighters (contact-tutorial.png). Move list reachable from pause and select. Buttons have icons and labels. | none |
| C16 | Performance & stability | ★ | 5 | Unthrottled 60.0 avg / 59.5 1% low. 4x throttle 53.5 / 58.5 avg. 0 console errors or pageerrors across all sessions. Heap +9.7% over 3 matches. Particles capped at 420. Self-contained. 44 ms load. | (see C12) The ratcheting adaptive scale is a quality bug, not an fps one. |
| C17 | Modes & replayability | | 5 | Arcade 5-fight ladder with escalating difficulty, boss variant (hp 1375, aura, "BOSS" tag), per-fighter ending splash and CHAMPION results, plus Retry on loss (a9). Versus with difficulty and stage. Training with dummy modes, infinite hp/meter, input/frame display. Persisted wins/losses/clears/best combo shown on title. 99 s rounds, matches about 60-90 s, 1-tap rematch. | (polish) An unlock (alt palette or stage) on arcade clear. |

## Summary
- **Average:** 4.65 / 5 (need ≥ 4.00)   [5+5+5+5+5+5+5+4+3+5+4+4+5+5+5+5+5 = 79 / 17]
- **Min score:** 3 on C9 (need ≥ 3)
- **Must-haves below 4:** C9 (3)
- **Auto-fail conditions:** none. Zero console errors. Trademarked character-name grep is clean. Verbatim franchise technique names are scored under C9.
- **VERDICT:** FAIL (rule 3: must-have C9 < 4)

## Prioritized fix list (FAIL only)
1. [C9★] **Remove the remaining franchise technique names and the Itachi-specific look.**
   - Rename `Great Fireball` and `Crow Clone` (roster.js:179, 181).
   - Rename the near-glosses `Spiral Sphere`, `Thunder Chirp` and `Flash Step` (roster.js:65, 114, 116) to original names that keep the archetype.
   - Change Karasu's red-oval cloak motif to a non-cloud pattern.
   - **Acceptance:** `grep -rniE "great fireball|crow clone|spiral sphere|thunder chirp|flash step|chidori|rasengan|katon|amaterasu|tsukuyomi|sharingan|susanoo" src index.html README.md` returns 0 hits. The round-1 grep still returns 0. The select screen and victory crop of Karasu show no red-oval cloak.
2. [C12★ polish, keeps 4 → 5] **Fix the adaptive-resolution ratchet.**
   - Ignore windows that contain a single > 50 ms frame (or use the median).
   - Decay or reset `adapt.failed` after about 10 s of good frames so the scale climbs back to the cap.
   - Move the combo counter and "X WINS/PERFECT" text off fighters' heads.
   - **Acceptance:** `judge/round2/scripts/hitch.mjs` ends with scale 2.0 after 15 s steady. perf.mjs still gives ≥ 40 fps at 4x throttle. Screenshots show no announcer or combo text over a head.
3. [C8] **Fix the victory poses.** Shuzen's arm covers his face and Kaito's forearm crosses his cheek. Audit all 8.
   - **Acceptance:** `judge/round2/scripts/vic.mjs` crops show no limb over any face.
4. [C11 polish] **Make Easy friendlier to newcomers.**
   - **Acceptance:** mash ≥ 40% vs Easy while idle still loses 100% and structured stays ≥ 90% vs Easy.
5. [C17/C7 polish] Add an unlock on arcade clear and per-fighter super stingers.

## Regressions vs previous iteration
None. No criterion score dropped:
- C9 stays at 3, but for a narrower reason. The round-1 term list is fully fixed; the remaining hits are terms the round-1 report did not list, found by a wider grep this round.
- Improvements: C1 4→5, C4 4→5, C5 2→5, C10 4→5, C11 3→4, C12 3→4, C13 4→5, C14 4→5, C15 4→5, C16 3→5, C17 4→5.
- No new console errors, softlocks or flow bugs found.
- One new defect: the adaptive-resolution ratchet introduced by the C16 fix (scored under C12).
