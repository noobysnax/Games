# Anime Fighter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A phone-playable 2D anime-homage fighting game, then iterate it via Researcher -> Judge -> Fixer agents until it meets STANDARDS.md.

**Architecture:** Static page `anime-fighter/index.html` loading ES modules from `anime-fighter/src/`. Pure, DOM-free simulation (`sim.js`, `roster.js`, `ai.js`) so Node tests can run fights headless; canvas rendering, input, audio and UI are separate browser modules.

**Tech Stack:** Vanilla JS ES modules, Canvas 2D, WebAudio, Node (tests), Playwright (judge).

**Spec:** docs/superpowers/specs/2026-12-16-anime-fighter-design.md

## Global Constraints
- No copyrighted character names or art; original names, procedural canvas art.
- No build step, no runtime dependencies; works from any static server.
- Touch (landscape and portrait) and keyboard both fully playable.
- Fixed 60 Hz simulation step independent of render rate.

## Review Focus
- Portrait phone: game must still fit/ask to rotate, controls reachable.
- Multi-touch: holding the stick while tapping attack buttons must work.
- Tab hidden / resumed: no giant dt spike, game pauses.
- Simultaneous KO / time-out draws: round resolves, no softlock.
- AI on hardest difficulty must remain beatable (blocks/reacts with human-like delay).

---

### Task 1: Simulation core + roster (`src/sim.js`, `src/roster.js`, `test/sim.test.mjs`)
- Produces: `createMatch({p1, p2, difficulty}) -> Match`, `step(match, inputs:{p1:Input,p2:Input})`, `Input = {left,right,up,down,light,heavy,special,block}`; fighters with hp, meter, state machine (idle/walk/jump/attack/hitstun/blockstun/ko), hitboxes per move with startup/active/recovery frames, damage, chip, knockback, hit-stop; rounds (best of 3, 99s timer).
- [ ] Test: P1 light attack at close range reduces P2 hp; blocked hit deals only chip; meter fills on hit; KO ends round; draw on simultaneous KO resolves; full match ends with a winner.
- [ ] Implement, run `node test/sim.test.mjs`, commit.

### Task 2: AI (`src/ai.js`) — `aiInput(match, side, difficulty) -> Input`
- [ ] Test: 3 difficulty levels; AI-vs-AI headless matches finish within time; easy AI loses to hard AI majority of 20 seeds.
- [ ] Implement with reaction delay per difficulty, commit.

### Task 3: Browser shell — render, input, audio, UI (`index.html`, `src/render.js`, `src/input.js`, `src/audio.js`, `src/main.js`)
- Title -> character select -> difficulty -> fight (HUD: hp bars, meter, timer, round pips, combo counter) -> results; pause; rotate hint in portrait; touch stick + buttons (multi-touch), keyboard.
- [ ] Playwright smoke test `test/smoke.mjs`: loads at 844x390 with touch, reaches fight, sends inputs, no console errors, screenshot.
- [ ] Commit.

### Task 4: Judge/Fix loop
- Judge agent grades against `anime-fighter/STANDARDS.md`, writes `anime-fighter/reviews/round-N.md`.
- If fail: Fixer agent writes `anime-fighter/plans/fix-round-N.md`, implements, keeps tests green, commits. Repeat (max 4 rounds).
