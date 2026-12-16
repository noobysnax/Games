# Anime Fighter (mobile web) — Design

## Intent
A phone-playable 2D fighting game with an anime-homage roster (Naruto / Jujutsu Kaisen archetypes),
built and then improved by an agent loop: Researcher -> Standards; Judge -> grade; Fixer -> plan + fix; repeat.

## Goals
- Single-page HTML5 canvas game in `anime-fighter/`, playable in a mobile browser (touch) and desktop (keyboard).
- 6-8 original fighters echoing anime archetypes (original names, procedural art — no copyrighted names/art).
- Light / heavy / special / super, block, super meter, best-of-3 rounds, timer, character select, arcade vs AI (3 difficulties).
- Juice: hit-stop, screen shake, particles, synthesized sound (WebAudio).
- `anime-fighter/STANDARDS.md` written by a research agent from top mobile fighting games, with a scored rubric and pass bar.
- Judge reports saved in `anime-fighter/reviews/`; fix plans in `anime-fighter/plans/`. Loop capped at ~4 rounds.

## Non-goals
- Online multiplayer, accounts, monetization, app-store packaging.

## Anti-goals
- Using real character names/art from Naruto/JJK. A game that only works on desktop.

## Approaches
1. **Single-file vanilla JS canvas (chosen)** — matches the repo's existing web game, zero build, easy for agents to judge with Playwright.
2. Phaser/engine via npm — more features but a build step and dependency weight.
3. Native (Unity) — not testable in this container; rejected.

## Left to the builder
Exact roster, move frame data, art style within procedural canvas drawing, AI behavior.
