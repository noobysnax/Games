# Trash Tongue

A roast-battle game for learning a language. You climb a ladder of ten opponents by talking trash to them
in Spanish, French, German, Italian, Portuguese or Japanese. A judge scores every roast, corrects it in red pen,
shows how a local would have said it, then the opponent fires back in the language and you have to understand
the comeback to parry it.

Laundromat → karaoke bar → bus stop → food truck → barbershop → rooftop → co-working loft → bingo hall → late-night TV → the penthouse.

## Play

Any static file server works, or open `index.html` directly:

```bash
npx serve .
```

No build step and no assets: portraits are hand-inked SVG generated in code, sounds are synthesized with Web Audio.

## Two judges

| | Live AI judge | Street judge |
|---|---|---|
| Where | Inside Claude (published artifact) | Anywhere else, offline |
| Grammar | Real corrections, with reasons | Estimated from how much of the line is in the target language |
| Slang | Any slang, plus new terms it teaches you | Matches the built-in lexicon (120 terms) |
| Comebacks | Written live, aimed at what you said | From a bank of 72 lines |

The live judge uses the artifact `sample` capability. Speech uses `tts` when available, otherwise the browser's voices.
Progress saves to `localStorage`, and also to the artifact database (`db` + `user`) when it runs inside Claude.

## How a round works

1. **Spit it.** Type a roast. Tap words in your arsenal to drop them in. Answering inside 15 seconds adds flow.
2. **Judge's slip.** Grammar, slang, burn and flow scores, red-pen fixes, a native version you can listen to.
   Hitting the opponent's sore spot adds damage; a burn of 9, or 8 on the sore spot, is a critical.
   Fill the crowd meter and your next hit does 1.5x.
3. **Parry.** Pick what their comeback means. Right answer: you take about a third of the damage.

House rules: roast the person's style, skills and choices, not who they are. Slurs and attacks on identity are a foul.

## Progression

- **Clout**: earned per fight, more for higher tiers and more stars. Spend it at The Plug on power-ups
  (Hype Man, Decoder Ring, Ghostwriter, Thick Skin, Second Wind), mic tape colours and titles.
- **Levels and ranks** per language, from Mumbler to Mother Tongue Slayer. Higher fights need a level.
- **Burn Book**: every term you unlock, overhear or get taught, with mastery. Sparring drills earn clout.
- **Achievements** on the Rap Sheet.

## Files

- `index.html`: shell
- `style.css`: the xerox fight-flyer look
- `data.js`: languages, lexicon, comeback lines, sore-spot vocabulary, opponents, shop
- `game.js`: engine, both judges, portraits, sound, save
