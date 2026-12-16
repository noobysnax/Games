# Fix plan: judge round 2

Source: `judge/REPORT-2.md` (FAIL, avg 4.65; must-have C9 = 3; C8, C11, C12 = 4).
Each item: judge fix → concrete change → how it is verified.

## 1. [C9★, blocking] No franchise names or one-to-one likenesses

### Renames (shipped UI text, internal ids too where they echo a franchise term)

| Fighter / place | Old | New |
|---|---|---|
| KAITO S | Spiral Sphere | Gale Orb |
| KAITO X | Thousand Clone Barrage | Gale Squad Barrage |
| KAITO ending | "...a bowl of noodles" | "...a plate of dumplings" |
| SORA title | Blindfold Savant | Starveil Savant |
| SORA S2 | Null Veil | Still Mirror |
| SORA X | Void Lance (fx `voidlance`) | Prism Lance (fx `prismlance`) |
| RYO title | Cursed Brawler | Hex-Fist Brawler |
| RYO X | Crimson Spark (+ "CRIMSON SPARK!" text) | Ember Breaker ("EMBER BREAK!") |
| RYO fx | `cursed` | `hexfist` |
| RAIKEN title | Lightning Avenger | Storm Blade Wanderer |
| RAIKEN S | Thunder Chirp | Arc Talon |
| RAIKEN S2 | Flash Step | Volt Blink |
| RAIKEN X | Storm Dragon Bolt | Skyfall Serpent |
| TOBARI S | Shadow Hound | Ink Hound |
| TOBARI S2 | Night Owl Rise | Inkwing Rise |
| HARU S2 | Cherry Upper | Bloom Uppercut |
| SHUZEN S2 | Butcher's Arc | Oni Crescent |
| SHUZEN X | Crimson Altar (fx `shrine`) | Red Moon Carnage (fx `carnage`) |
| KARASU S | Great Fireball | Ember Bloom |
| KARASU S2 | Crow Clone | Feather Decoy |
| KARASU X | Scarlet Dream (fx `dream`) | Raven Reverie (fx `reverie`) |
| Stage | Leafshade Rooftops | Maplewind Rooftops |
| Stage | Cursed Shrine (id `shrine`) | Torii Hilltop (id `torii`) |

### Look changes (archetype kept, distinctive details changed)
- KARASU (crow illusionist): no red oval/cloud motif. Feathered mantle in black/indigo with violet feather trim along
  the hem and collar; slate-grey layered "feather" hairstyle instead of long black ponytail; violet eyes instead of red;
  no under-eye lines; violet aura. Super VFX: violet night with a crescent moon (no red world / ringed moon).
- KAITO (whirlwind ninja): goggles on the forehead instead of a plated headband; a cheek plaster instead of whisker
  marks; teal accents instead of black/blue; green eyes.
- SORA (blindfold savant): silver eye-band with a central gem instead of a black cloth blindfold; pale lavender hair;
  navy coat with gold trim instead of an all-black uniform.
- RAIKEN (storm swordsman): new topknot hairstyle instead of the spiky back "duck" hair; amber eyes instead of red;
  slate jacket with a gold sash instead of a white open shirt and purple rope.
- RYO (hex-fist brawler): sandy-brown hair instead of orange-pink; bandage-wrapped forearms; deep green jacket with a
  gold collar stripe instead of the navy uniform with a red hood.
- HARU (blossom brawler): flower hairpin instead of a red forehead band; plum top; rose-gold hair.
- SHUZEN (oni king): ash-white hair; no second pair of eyes or under-eye bars (oni cheek stripes instead);
  dark crimson robe instead of a white kimono. Horns stay.

### Verification
- New test `test/names.test.mjs` (run by `npm test`) fails on any banned term in src, index.html, README.md, test.
- Acceptance grep (must print nothing):

```bash
cd /home/user/Games/anime-fighter && grep -rniIE "great fireball|fireball jutsu|crow clone|spiral sphere|thunder chirp|flash step|chidori|rasengan|raikiri|lightning blade|katon|amaterasu|tsukuyomi|sharingan|rinnegan|byakugan|susanoo|kirin|kamui|izanagi|izanami|shadow clone|kage bunshin|thousand clone|rasenshuriken|jutsu|chakra|hokage|akatsuki|uchiha|uzumaki|konoha|hidden leaf|leaf village|nine.?tails|kurama|sage mode|byakugou|hundred seal|cherry upper|domain expansion|cursed technique|cursed energy|cursed shrine|cursed brawler|ten shadows|divine dog|mahoraga|divergent|black flash|hollow purple|unlimited void|limitless|six eyes|malevolent|dismantle|cleave|king of curses|sukuna|gojo|itadori|megumi|jujutsu|shunpo|bankai|zanpakuto|getsuga|kamehameha|spirit bomb|saiyan|moon reader|\blapse\b|infinity|\bnue\b|shibuya|scarlet dream|storm dragon|crimson spark|crimson altar|void lance|null veil|whisker" src index.html README.md test
```

- Screenshots (select screen, fights, victory crops) at 844x390, 390x844 and 1280x720.

## 2. [C12★] Adaptive resolution + HUD text placement
- `src/main.js` `adapt()`: keep a rolling buffer of the last 90 fight frames (≈1.5 s) and check every 12 frames once at
  least 24 are buffered. Decide on the **median** (a 150 ms stall, or any burst shorter than half the window, cannot move
  it). Step down when the median is over 20 ms; step up 0.25 after 15 good checks in a row (≈3 s), up to the cap. The
  "failed" ceiling set by a drop expires after 10 s, so the scale always climbs back. A scale is written to
  `acc.renderScale` only after it has held for 10 s, so transient stalls are never persisted.
- `src/render.js`: combo counter sits under the HUD in the top band (above head height), on the attacker's side and
  outside the fighters' columns; round-end "X WINS / PERFECT" sit in the band directly under the HUD and the whole text
  block is clamped above the highest head on screen (computed from the fighters' screen positions).
- Verify: copy of `judge/round2/scripts/hitch.mjs` → scale back to 2.0 after 15 s steady; perf.mjs 4x throttle still
  ≥ 40 fps and the scale still drops under real sustained load; screenshots of combo + round end.

## 3. [C8] Victory poses
- `src/fighterArt.js` `victoryPose`: every raised arm goes beside/behind the head (shoulder angle past vertical with
  the forearm pointing up/away), or arms stay low. Audit all 8 (default pose used by kaito/ryo/haru too).
- Verify: copy of `judge/round2/scripts/vic.mjs`, read all 8 crops.

## 4. [C11] Friendlier Easy
- `src/ai.js` Easy config: lower guard-after-contact, pre-block, reversal and punish chances, longer reaction delay,
  slightly less aggression, so a light masher wins about 50–70% of matches.
- Verify with `judge/round2/scripts/bots.mjs 40 <seed>` for seeds 1, 2, 1000, 77777 and `idle.mjs`: idle 0% at all
  levels; mash vs Easy 50–70%; mash < 50% vs Normal; Hard beats mash; structured > 70% vs Normal, ≥ 90% vs Easy;
  AI-vs-AI hard > normal > easy.

## Regression gates
`node test/sim.test.mjs`, `node test/names.test.mjs`, `NODE_PATH=$(npm root -g) node test/smoke.mjs` all pass with zero
console errors.

## Results (measured after the changes)
- Acceptance grep above: 0 hits (exit 1). Judge's round-2 grep and round-1 grep: 0 hits. `test/names.test.mjs`: 4 passed.
- hitch.mjs (three 150 ms stalls): scale 2 → 2 → 2 → 2, after 15 s steady `[2, 60, '2']`. Sustained 3 s of 35 ms frames:
  2 → 1.25, then 1.5 after 5 s and back to 2.0 after 10 s. perf.mjs 4x throttle: 48.9 / 56.2 fps avg (scale 1.0);
  unthrottled 58.5 to 59.3; recovers to 2.0 when the throttle is removed.
- bots.mjs 40 (seeds 1 / 2 / 1000 / 77777): mash vs Easy 25 / 25 / 28 / 25 (62.5–70%); mash vs Normal 7 / 7 / 5 / 4;
  mash vs Hard 2 / 1 / 2 / 3; structured vs Normal 31 / 31 / 33 / 29 (72.5–82.5%), vs Easy 40 / 40 / 40 / 40;
  AI hard>easy 40/40, normal>easy 40/40, hard>normal 36/40. idle.mjs: idle wins 0/12 at easy, normal, hard and boss.
- vic.mjs: all 8 victory crops show the arms clear of the face.
