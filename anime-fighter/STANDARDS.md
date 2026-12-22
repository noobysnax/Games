# Emberveil: Quality Standards and Judging Rubric

Target: a single-player arcade 2D fighting game (HTML5 canvas) played in a phone browser with touch controls, plus keyboard on desktop. Original fighters inspired by anime archetypes (Naruto / Jujutsu Kaisen style: ninja, cursed-energy sorcerer, etc.). No online play and no monetization. Art is procedural canvas drawing and sound is WebAudio synthesis. **No licensed names, likenesses or audio.**

This document is the contract between the BUILDER, the JUDGE, and the FIXER. The judge scores every criterion below and writes the report in the format in section 5. The game ships only when it meets the pass bar in section 4.

---

## 1. Sources & lessons

The research used web search (December 2026). Where coverage was thin, established design knowledge filled the gaps; those lessons are marked *(knowledge)*.

| Game / source | Key lesson for us |
|---|---|
| **Shadow Fight 2** (Nekki): [Game Developer, "Designing a hardcore game for the mobile masses"](https://gamedeveloper.com/business/designing-a-hardcore-game-for-the-mobile-masses), [PhoneArena](https://www.phonearena.com/news/Five-of-the-best-fighting-games-for-Android_id64689), [Pocket Gamer on SF3](https://www.pocketgamer.com/shadow-fight-3/how-shadow-fight-3-revolutionised-the-mobile-brawler) | Nekki cut the console "mix of buttons" down to a virtual stick plus two attack buttons. Direction + button produces different moves, so depth comes from context rather than button count. Hits register only when the limb or weapon actually connects, which makes spacing meaningful. Reviewers complain about accidental jumps and missed blocks on touch, so the stick needs dead zones and a forgiving block. |
| **Marvel Contest of Champions** (Kabam): [Game Developer UX review](https://gamedeveloper.com/audio/ux-review-marvel-contest-of-champions), [Law of Game Design analysis](https://lawofgamedesign.com/tag/contest-of-champions/), [Deconstructor of Fun](https://www.deconstructoroffun.com/blog//2015/12/how-kabams-contest-of-champions-made.html) | Screen halves split the work: the right half attacks (tap = light, swipe = medium, hold = heavy) and the left half defends (hold = block, swipe back = dodge). A few taps and swipes are enough for a real fighter because "toward/away" controls space. Reviewers call it extremely responsive. The weakness is that many champions share the same basic attack patterns, so characters need distinct specials. |
| **Skullgirls Mobile** (Hidden Variable/Autumn): [Kotaku](https://kotaku.com/skullgirls-mobile-fighting-game-is-strong-1795550235), [148Apps](https://148apps.com/reviews/skullgirls-review), [AppAdvice](https://appadvice.com/review/skullgirls) | Tap chains into a combo. Swipe up launches into a juggle, swipe down attacks low, swipe forward dashes, swipe back evades, and two fingers block. Special moves are on dedicated buttons with cooldowns. Advanced mechanics (juggles, throws) are introduced gradually. One critic "forgot the controls and frantically tapped", which tells us the moves must be discoverable and shown on screen, not hidden gestures. |
| **Injustice 2 / Mortal Kombat mobile** (NetherRealm/WB): [Mic hands-on](https://mic.com/articles/172497/injustice-2-mobile-hands-on-touch-controls-and-full-story-mode-highlight-mobile-port), [Android Central](https://androidcentral.com/injustice-2-hands), [TouchArcade MKX](https://toucharcade.com/2015/04/08/mortal-kombat-x-review/) | Tap to attack and swipe to dash, with a power meter that builds from dealing and taking damage. The meter spends on specials and on a cinematic super (X-ray/Super Move). The super is the spectacle moment: camera zoom, slow motion, big damage. A recurring complaint is "just tap, hold, swipe, spam tap", so mashing must not be the optimal strategy. |
| **Street Fighter IV Champion Edition** (Capcom): [TouchArcade](https://toucharcade.com/2017/07/12/street-fighter-iv-champion-edition-review), [Pocket Gamer review](https://www.pocketgamer.com/street-fighter-4-champion-edition/review/), [Gadget Hacks](https://ios.gadgethacks.com/news/review-street-fighter-iv-champion-edition-is-knock-out-0178758/) | Porting a full console pad (stick + 4 to 6 buttons + motion inputs) to glass splits reviewers, and some call it "awful". Most players used a one-touch "SP" button for specials. Lesson: never require quarter-circle motion inputs on touch, and give specials their own buttons. |
| **Brawlhalla mobile** (Ubisoft): [Pocket Gamer](https://ee.pocketgamer.com/articles/084083/brawlhalla-review-a-mobile-port-done-right/), [148Apps](https://www.148apps.com/reviews/brawlhalla-review) | The layout is customizable, but the default layout was "poorly positioned" and virtual buttons felt "less responsive than you'd want". Lesson: the default layout must already be thumb-reachable, and input latency is a top complaint, so act on `pointerdown`/`touchstart`, never on `click`. |
| **Dragon Ball Legends** (Bandai Namco): [Pocket Gamer review](https://www.pocketgamer.com/dragon-ball-legends/dragon-ball-legends-review-one-of-the-best-anime-games-on-mobile/) | The best-reviewed anime fighter on mobile. Swipe moves, tap attacks, and flashy anime specials sit on cards. Ki blasts at range and melee rushes up close create a spacing game. Specials get big anime cut-in moments and the presentation looks excellent. Lesson: anime fans expect **signature-move spectacle** (cut-in portrait, name callout, screen-filling VFX). |
| **Jujutsu Kaisen Phantom Parade / Naruto mobile titles / Bleach Brave Souls**: [Gaming on Phone JJK PP review](https://gamingonphone.com/reviews/jujutsu-kaisen-phantom-parade-game-review), [BlueStacks JKPP guide](https://www.bluestacks.com/blog/game-guides/jujutsu-kaisen-phantom-parade/jkpp-beginners-guide-en.html) | These are mostly gacha or turn-based titles, and players criticize the pay-to-win layers. They are praised for faithful **character identity**: each fighter's technique looks and sounds unique (Domain Expansion, Rasengan-style orbs, Shadow clones). Lesson: archetype fidelity through moves and VFX matters more than roster size. Copy the vibe and never the IP. |
| **Hit-stop / juice references**: [Game Developer, "6 mistakes that drain the juice"](https://gamedeveloper.com/design/6-mistakes-that-ll-drain-the-juice-out-of-your-game), [molbv: Juice that matters](https://molbv.github.io/blog/2025-06-24-juice-polish.html), [Impact-feel paper (arXiv 2011.09201)](https://arxiv.org/pdf/2011.09201) | Freeze **both** fighters for roughly 40 to 60 ms (3 to 4 frames) on a light hit and longer on heavy hits. Shake for 0.1 to 0.3 s and scale it with hit strength, so small hits do not shake. Impact feel depends on hit-stop, sound coherence and camera together, and overuse hurts readability. |
| **Apple HIG: Game controls**: [developer.apple.com](https://developer.apple.com/design/human-interface-guidelines/game-controls.md); Gamedeveloper [touchscreen controls](https://www.gamedeveloper.com/game-platforms/designing-better-controls-for-the-touchscreen-experience) | Virtual buttons go where thumbs rest, and controls show or hide by context. Players can't feel buttons on glass, so buttons need large hit areas (at least 44 pt; we use at least 56 CSS px for primary actions) and a visual pressed state *(knowledge: Apple minimum is 44 pt)*. |

**Synthesized design principles**
1. Use the **thumb-zone layout**: movement on the left (floating stick or d-pad), actions on the right (attack, special(s), jump, block or auto-block). Never require more than 2 simultaneous touches, and never require motion inputs.
2. Get **depth from context**: direction + attack, chains, launch into juggle, meter-spent specials, a super, block/dodge, and throw or guard-break. Pure mashing must lose to a decent AI.
3. Juice every hit: hit-stop, flash, particles, shake scaled to strength, synthesized SFX, damage numbers or combo counter.
4. Give the **anime spectacle moment**: the super gets a cut-in portrait, slow-mo or freeze, and a screen-filling effect.
5. Every fighter needs **distinct identity**: silhouette, palette, specials and their VFX.
6. Keep sessions short (rounds of 45 to 99 s, best-of-3), with instant rematch and fast menus.
7. Make the game discoverable in-game: the control legend and move list are visible, and the first fight teaches.

---

## 2. Test setup the judge must use

- Serve the game (e.g. `npx http-server` or `python3 -m http.server`) and open it in Playwright Chromium.
- **Viewports:** 844x390 landscape with `hasTouch: true, isMobile: true, deviceScaleFactor: 3`, and 390x844 portrait with the same flags. Desktop is 1280x720 without touch.
- **Inputs:** dispatch real touch events (`page.touchscreen.tap`, or CDP `Input.dispatchTouchEvent` for holds, drags and multi-touch) and keyboard events (`page.keyboard.down/up`).
- **Evidence:** take a screenshot for every visual claim (save under `anime-fighter/judge/`). Read the source for timing constants. Use `page.evaluate` to inspect game state when the game exposes it (the builder is encouraged to expose `window.__game` for testing; if it does not, judge from screenshots and source).
- **Console:** collect `console` errors and `pageerror` events throughout the whole session.
- **FPS:** measure with an injected `requestAnimationFrame` counter during a 10 s fight, or the game's own debug FPS readout. Run once with CPU throttling at 4x via CDP `Emulation.setCPUThrottlingRate`.

---

## 3. Rubric

Score each criterion 0 to 5. **Must-have** criteria are marked with ★.
General anchors: 0 = missing or broken; 1 = present but barely works; 2 = works with major problems; 3 = acceptable and functional with noticeable gaps; 4 = good, minor issues only; 5 = excellent and comparable to the polish of the reference games.

### A. Controls & Responsiveness

**C1 ★ Touch control scheme and layout**
Movement controls sit on the left and action buttons on the right, inside the thumb zones (bottom ~45% of the screen in landscape). It needs at least: move L/R, jump, crouch or down, attack, special, block (hold-button, hold-back, or a dedicated button), and super. Primary buttons are at least 56 CSS px with hit areas at least 44 px. Buttons don't overlap the fighters' bodies at default zoom and don't overlap each other's hit areas. Multi-touch works, e.g. holding move while tapping attack. No motion inputs are required.
*How to verify:* In 844x390 take a screenshot during a fight and measure button rects (DOM `getBoundingClientRect` or the canvas layout constants in source). Dispatch a two-finger sequence: hold the left stick right while tapping attack 3 times, then assert the player moved and attacked (use state or screenshots). Check `touch-action: none` / `preventDefault` so the page doesn't scroll or zoom (pinch and double-tap must not zoom; take a screenshot after a double-tap).
*3:* All actions are reachable by touch. Sizes are mostly OK, with one cramped or awkward button. Multi-touch works.
*5:* Clean, ergonomic layout. Every button is at least 56 px and has a pressed-state visual. Buttons are semi-transparent so the action shows through. Joystick is floating or has a dead zone. No accidental zoom or scroll. Multi-touch is flawless.

**C2 ★ Input responsiveness and buffering**
Input is handled on `pointerdown`/`touchstart` or `keydown`, never on `click`. The action begins on the next simulation frame (≤ 1 frame of added latency, or ~16 ms). An input buffer of about 4 to 8 frames lets an attack pressed during recovery come out when recovery ends. Cancels: normals cancel into specials on hit. Fixed-timestep simulation (e.g. 60 Hz accumulator) keeps gameplay speed independent of display refresh rate.
*How to verify:* Read the source for event types, buffer logic and the game loop. In Playwright, press attack and confirm that the attack state appears within 1 or 2 frames through `__game` or source logic. Press attack during the previous attack's recovery and confirm the second attack fires. Check for fixed timestep or dt-clamping.
*3:* Uses down events with no noticeable delay, but has no buffer or the timestep is variable.
*5:* Uses down events, has an explicit input buffer, special-cancels, a fixed timestep, and dt clamped after a tab switch.

**C3 Keyboard / desktop parity**
Desktop players can play the whole game (menus included) with the keyboard. The key legend is shown on screen or on a help screen. On a non-touch device, touch buttons are hidden or optional.
*How to verify:* At 1280x720 without touch, go from the title screen through a full match to the results screen using only `keyboard`. Take screenshots.
*3:* The fight is playable on keyboard, but a menu or two needs the mouse.
*5:* Fully keyboard-navigable, with a visible legend and no touch overlay on desktop.

### B. Combat Depth

**C4 ★ Move set and combat systems**
Each fighter has light/heavy normals (or a 3+ hit chain), at least 2 unique specials, and 1 super. The system includes block (chip damage or block-stun), some anti-mash tool (a throw or guard-break, a dodge/dash with invulnerability frames, or a punish window), knockdown and wake-up, and air attacks or a launcher. Attacks have startup, active and recovery frames with hitboxes separate from hurtboxes. A meter builds from dealing and taking hits, and specials or the super spend it.
*How to verify:* Read the move data in source (frame data, hitboxes, damage, meter). In-game, perform each move for one fighter and take screenshots. Confirm that blocking reduces damage, that a throw or guard-break beats block, and that meter rises on hit and is spent.
*3:* Chain + 1 to 2 specials + super + block + meter exist, but there is no counter to blocking, or frame data is uniform.
*5:* All listed systems exist with varied frame data. Combos exist (link or chain into special, or juggle). Rock-paper-scissors between attack, block and throw/dodge is clear.

**C5 Combo feedback and skill expression**
A combo counter shows on 2+ hits. Damage scales down in long combos. There is a measurable difference between mashing and playing well.
*How to verify:* Land a 3+ hit combo and take a screenshot of the counter. Read the source for damage scaling. Run a scripted "mash attack only" bot for 3 matches against Normal AI, then a scripted "block → punish / special-cancel" bot. Mashing should not win reliably (below 50% expected).
*3:* A counter exists, but mashing is as effective as anything else.
*5:* Counter plus scaling, and mashing clearly loses to Normal AI while structured play wins.

### C. Game Feel / Juice

**C6 ★ Hit impact (hit-stop, shake, flash, particles)**
On hit, both fighters freeze for 3 to 8 frames depending on strength. The defender flashes or tints. The defender is knocked back or pushed back. Particles or sparks appear at the contact point. Screen shake scales with strength and is skipped or minimal on light hits. The super and KO get extra emphasis (bigger freeze, slow-motion or zoom). Blocked hits look visually distinct from clean hits.
*How to verify:* Read the source for hit-stop constants and shake amplitudes. Take a sequence of screenshots at roughly 16 ms intervals across a heavy hit to confirm the freeze, flash and sparks. Compare a blocked hit with a clean hit.
*3:* Hit-stop and particles exist, but shake is uniform or blocked hits look the same as clean hits.
*5:* All of the above, tuned by strength, with a distinct KO moment (slow-mo + flash + "K.O." text).

**C7 ★ Audio (WebAudio synth)**
Synthesized SFX cover: light hit, heavy hit, block, whiff/swing, special cast (distinct per fighter or element), super, KO, UI tap, and round announce (a tone sting or `speechSynthesis` text-to-speech is fine). Music or an ambient loop is optional but adds value. There is a mute toggle. The AudioContext unlocks on the first user gesture, satisfying iOS/Chrome autoplay rules, and the game doesn't error when audio is unavailable.
*How to verify:* Read the source for the sound functions and unlock logic. Use Playwright to assert that no `AudioContext was not allowed to start` errors remain after the first tap. Count distinct SFX functions or parameter sets.
*3:* 4+ distinct sounds, unlock is correct, a mute toggle exists.
*5:* 9+ distinct, layered sounds (noise burst + tone), per-fighter special sounds, a music or ambient loop, and mute is persisted.

**C8 Animation and motion quality**
Fighters have distinct poses or frames for idle (breathing/bob), walk, jump, crouch, each attack (anticipation → strike → recovery), block, hitstun, knockdown, victory and defeat. Facing flips correctly when fighters cross over. Motion uses easing or squash instead of teleporting between poses.
*How to verify:* Take screenshots of each state. Do a crossover by jumping over the opponent and confirm that both fighters flip.
*3:* Idle, walk, attack, hit and KO poses are distinct. Others are reused.
*5:* All states are distinct and animated with anticipation and follow-through. Crossovers are correct.

### D. Characters & Visual Identity

**C9 ★ Roster and character differentiation**
The roster has at least 4 original fighters (6+ is ideal) inspired by anime archetypes. Examples: an orange-clad ninja with clone/spiral-orb techniques; a cursed-energy sorcerer with a domain-style super; a cool blindfolded "strongest" type; a shadow/beast summoner; a sword-wielding rival; a lightning-blade assassin. Each fighter differs in **silhouette, palette, stats (speed, power, health), specials and the VFX of those specials**, and has a name and a one-line bio. No copyrighted names or exact likenesses, and no "Naruto"/"Gojo" names.
*How to verify:* Take a screenshot of the select screen and of each fighter's specials. Grep the source for trademarked names (`naruto|sasuke|gojo|itadori|sukuna|megumi|kakashi|goku|ichigo`); any hit **caps this criterion at 2**. Compare the stat tables.
*3:* 4 fighters with unique colors and at least 1 unique special each, but similar silhouettes and stats.
*5:* 6+ fighters, instantly distinguishable at thumbnail size, with archetype fidelity an anime fan would recognize, unique special VFX, and different play styles (zoner, rushdown, grappler, balanced).

**C10 Signature-move spectacle and stage art**
The super triggers an anime-style cut-in: a portrait or close-up banner, the move name, a background darken or speed lines, and a big VFX payoff. There are at least 2 stages (e.g. a leaf-village rooftop at dusk, a cursed shrine at night) with parallax layers and ambient animation. The art style is cohesive.
*How to verify:* Trigger a super (fill meter through `__game` or by playing) and take 3 to 5 sequential screenshots. Take a screenshot of each stage.
*3:* The super has a distinct visual and a name callout. There is 1 decent stage.
*5:* A full cut-in sequence and 2+ stages with parallax and ambient motion that look cohesive and handsome.

### E. AI & Difficulty

**C11 ★ AI quality and fairness**
The AI walks, spaces, blocks (not 100% of the time), punishes whiffs, uses specials and the super, jumps and anti-airs, and varies its behavior with randomness. There are 3 or more difficulty levels (or arcade escalation) that change reaction time, block rate and aggression. The AI uses the **same input interface** as the player, so it never gets impossible frame-1 reactions or infinite meter. Easy must be beatable by a newcomer; Hard must beat a mash-bot.
*How to verify:* Read the AI source for reaction delay and the use of shared actions. Run 3 matches each of an idle bot, a mash bot and a simple structured bot against each difficulty. Record win rates and match durations. Watch for degenerate loops (AI stuck in a corner, spamming one move, or walking off). A fully idle player should lose to every difficulty.
*3:* The AI attacks, blocks and uses specials, but is exploitable by one repeated trick or difficulty barely changes.
*5:* Varied, readable, beatable behavior. Difficulty clearly scales: Easy loses to the structured bot and Hard beats the mash bot. No degenerate loops.

### F. UI/HUD & Mobile UX

**C12 ★ HUD readability on small screens**
Health bars sit top-left and top-right with a delayed "damage trail" chip. Meter or energy bars, the round timer, round-win pips, names or portraits, and the combo counter are all included. Text is at least 12 CSS px at 844x390, with contrast against the stage. The HUD and touch buttons don't hide the fighters during normal play. Safe-area insets (`env(safe-area-inset-*)`) are respected for notches. Canvas renders crisp (DPR-aware backing store, capped at 2 or 3).
*How to verify:* Take a screenshot of the fight at 844x390, 390x844 and 1280x720. Read the canvas-sizing source for devicePixelRatio handling. Check the viewport meta (`width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no`).
*3:* All elements are present and readable, but something is cramped, blurry or overlaps.
*5:* Crisp at DPR 3, uncluttered, a damage-trail health bar, safe-area aware, and a polished look.

**C13 ★ Orientation, resizing and fullscreen**
Landscape is the primary layout. In portrait, the game either shows a clear "rotate your device" overlay **or** provides a real portrait layout with the playfield on top and controls below. Resizing or rotating mid-fight doesn't break layout, state or input mapping. A fullscreen option exists, using the Fullscreen API where supported and failing gracefully on iOS. The page has no scrollbars or rubber-band scrolling.
*How to verify:* Load at 390x844 and take a screenshot. Then `page.setViewportSize` to 844x390 mid-fight and confirm that layout and touch targets update (tap a button and confirm it works). Rotate back and confirm the same. Check that `document.documentElement.scrollHeight <= innerHeight`.
*3:* Has a rotate prompt and survives a rotation, with minor glitches.
*5:* Seamless in both orientations, button hit areas recomputed, fullscreen works, no scroll.

**C14 Menus and flow**
The flow is: title → mode select → character select (with stats/bio preview) → stage select or random → VS screen → fight (best of 3, round intro "Round 1 / Fight!", timer) → KO / time-over → results → rematch / character select / menu. A pause menu works mid-fight (resume, restart, move list, quit), and the game auto-pauses on `visibilitychange`. All menus are touch-friendly with large targets, and the number of taps from launch to fight is 4 or fewer.
*How to verify:* Drive the whole flow by touch at 844x390, take a screenshot of each screen, and count taps. Switch tabs (dispatch `visibilitychange`) mid-fight and confirm the game pauses. Finish a match by time-out (fast-forward through `__game` if available) and confirm the winner is decided by remaining health.
*3:* A complete flow, missing VS screen or move-list extras. Pause exists.
*5:* The full flow above, snappy transitions, auto-pause, and draw/time-over handled correctly.

### G. Onboarding

**C15 ★ Tutorial and discoverability**
First-time players get a short interactive tutorial or guided first fight. It prompts each core action (move, attack, block, special, super) and waits for the player to perform it. Prompts are skippable and remembered in `localStorage`. A move list per character is reachable from pause and from character select. Control buttons have icons or labels.
*How to verify:* Clear localStorage and launch. Follow the prompts by touch and confirm that each prompt advances only when its action is performed. Reload and confirm the tutorial doesn't force itself again. Open the move list from pause.
*3:* A static "how to play" screen plus labeled buttons.
*5:* An interactive step-by-step tutorial with a skip option and persistence, plus a per-character move list.

### H. Performance & Robustness

**C16 ★ Performance and stability**
The game sustains ≥ 55 fps average (and a 1% low of ≥ 40 fps) at 844x390 DPR 3 during heavy action (a super with particles). Under 4x CPU throttle it stays ≥ 40 fps average. The particle pool is capped. There are no console errors or unhandled rejections across a full session (menus → 3 matches → rematch → character change). Memory stays stable (object pools or capped arrays, no unbounded growth). It works offline as a single HTML file with no external CDN dependencies, or bundled assets only. The game loads in under 2 s on localhost.
*How to verify:* Use the injected rAF counter during a scripted 10 s fight, with and without throttling. Collect errors from `page.on('console')` and `pageerror`. Check `performance.memory.usedJSHeapSize` (Chromium) before and after 3 matches, where growth should be under ~20%. Grep for `http` script/style src.
*3:* ≥ 50 fps unthrottled, no errors, minor growth.
*5:* ≥ 58 fps unthrottled and ≥ 45 fps throttled, zero errors, flat memory, self-contained.

### I. Content & Modes

**C17 Modes, replayability and session design**
At minimum: Arcade (a ladder of 4+ opponents ending in a boss or harder final fight, with an ending or victory screen) and Versus CPU / Quick Match (pick both fighters, difficulty and stage). Nice-to-have: Training mode (dummy, infinite health/meter toggle, input display), unlockables or stats persisted in localStorage, and a Survival or Time Attack mode. Rounds last 45 to 99 s, matches about 1 to 3 minutes, and rematch takes one tap.
*How to verify:* Play through the ladder using `__game` hooks to speed it up if available. Check localStorage after a session. Take a screenshot of each mode's entry screen.
*3:* Arcade ladder + Quick Match work.
*5:* Arcade with a boss + ending, Quick Match, Training mode, persisted progress or unlocks, and good session pacing.

---

## 4. Pass bar (explicit)

The game **PASSES** only when **all** of the following are true:

1. **Overall average ≥ 4.0** across all 17 criteria (unweighted mean, reported to 2 decimals).
2. **No criterion below 3.**
3. **Every must-have (★) criterion ≥ 4.** The must-haves are C1, C2, C4, C6, C7, C9, C11, C12, C13, C15 and C16 (11 of 17).
4. **Zero console errors / uncaught exceptions** during the judge's full session. Any error caps C16 at 2, which fails the game automatically under rule 3.
5. **No trademarked character names** appear in shipped code or UI (see the C9 grep). Any hit fails the game automatically.

If the game fails, the judge's report lists a prioritized set of required fixes. The order is ★ criteria scoring < 4 first, then any criterion < 3, then the lowest scores. The FIXER plans and implements those fixes, and the JUDGE re-scores the entire rubric, not only the fixed items, to catch regressions.

Scoring discipline for the judge: award a score only for behavior you verified with a screenshot, a source line reference, or a measured number. "Probably works" scores at most 2. If you can't test something because a hook is missing, say so and score from source evidence, capped at 3.

---

## 4b. Version 2 bar (3D rebuild, supersedes section 4 where stricter)

Version 2 must beat version 1 in every category, so the bar is raised:

1. **Overall average >= 4.5**, **no criterion below 4**, and rules 4 and 5 above still apply.
2. "Arcade" in the rubric is called **Story** in version 2. Extra modes expected: two players, survival, time attack, trials.
3. **C10 Look:** real-time 3D fighters and arenas with consistent cel shading, readable silhouettes and no broken geometry, in all ten arenas.
4. **C4/C5 Depth:** guard gauge, perfect guard, EX moves, burst, throws with breaks, air dash, juggles, and distinct specials for ten fighters. AI-vs-AI win rates between 40% and 60% per fighter (`npm run balance`).
5. **C16 Performance:** headless browsers here draw in software, so their frame rate is not evidence. Judge the simulation cost, the adaptive resolution logic and the absence of errors instead, and say that real-device speed is unmeasured.
6. Sound can be measured (`test/audio.mjs`) but not heard. Say so rather than scoring taste.

---

## 5. Required judge report format

Write the report to `anime-fighter/judge/REPORT-<iteration>.md` in exactly this structure:

```markdown
# Judge Report: Iteration <N>  (<date>)

**Build tested:** <file path + git short hash if available>
**Viewports tested:** 844x390 touch, 390x844 touch, 1280x720 keyboard
**Console errors observed:** <count> (<list first 5>)
**FPS:** unthrottled avg <x> / 1% low <y>; 4x throttle avg <z>

## Scores

| ID | Criterion | ★ | Score (0-5) | Evidence (screenshot file / source line / measurement) | Required fix (if < 5; mandatory if below bar) |
|----|-----------|---|-------------|--------------------------------------------------------|-----------------------------------------------|
| C1 | Touch control scheme & layout | ★ | 4 | judge/c1-landscape.png; buttons 64px; multi-touch OK | Add pressed-state visuals |
| ... | ... | | | | |
| C17 | Modes & replayability | | 3 | ... | ... |

## Summary
- **Average:** <x.xx> / 5 (need ≥ 4.00)
- **Min score:** <n> on <ID> (need ≥ 3)
- **Must-haves below 4:** <list or "none">
- **Auto-fail conditions:** <none | console errors | trademark names>
- **VERDICT:** PASS | FAIL

## Prioritized fix list (FAIL only)
1. [C?] <specific, testable change>: acceptance check: <what the judge will verify next round>
2. ...

## Regressions vs previous iteration
<list any criterion whose score dropped, or "none / first iteration">
```
