# Roomcade

A website where anyone can post games they made with AI, play other people's games online with friends, and download them. It works on computers and phones, and installs like an app from the browser.

- **Publishing it:** [LAUNCH.md](LAUNCH.md)
- **Promoting it:** [MARKETING.md](MARKETING.md)

## Try it on your computer

You need [Node.js](https://nodejs.org) 22 or newer. In this folder, run:

```bash
npm ci
```

```bash
npm run seed -- --demo
```

```bash
npm start
```

Open http://localhost:3000 and log in as `demo_player` with the password `try-the-demo`. To see online play, open a game in two different browsers and use the room code. Emails are printed in the terminal until you set up a mail service.

To be an admin on your computer, copy `.env.example` to `.env`, put your email in `ADMIN_EMAILS`, restart, sign up with that email, and open the confirmation link printed in the terminal. The Admin button then appears.

## What it does

| Part | How it works |
|---|---|
| Posting | Upload one `.html` file or a `.zip`. A new creator's first game waits for your approval. |
| Playing online | Each room has a code and a link. There is also quick match and friend invites. Games use a small `Arcade` toolkit, explained on the site's "Make a game" page. |
| Downloading | Every downloadable game becomes one `.html` file. It works offline, and can still join online rooms when connected. |
| Popularity | Ranks by different people per day, not raw plays, with ratings and recent activity. Creators' own plays do not count. |
| Recommendations | Learns from what each person plays, rates and saves, and what similar players enjoy. Every fifth pick is something newer. Adults only by default; [LAUNCH.md](LAUNCH.md) says why. |
| Safety | Uploaded games run locked away from accounts and the rest of the site. No free text chat, only preset phrases. Reports, blocking, takedowns and an admin page are built in. |

## Where things are

- `server/` the site itself. `config.js` lists every setting, `realtime.js` runs rooms, `recommend.js` is the recommendation engine, `legal.js` holds the draft policies.
- `public/` what people see. `sdk.js` is the `Arcade` toolkit that games use.
- `seed-games/` the five starter games.
- `data/` accounts and uploaded games, made on first run. Never commit it.

## Tests

```bash
npm test
```

```bash
npm run test:browser
```

The browser tests need [Playwright](https://playwright.dev) installed.
