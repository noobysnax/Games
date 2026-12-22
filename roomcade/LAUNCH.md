# How to publish Roomcade

Written 22 December 2026. The website comes first, then Google Play, then Apple. A website needs nobody's approval, costs about $25 in the first month, and already works on phones.

**About the facts here.** Most outside sites were blocked where I did this research, so I read only Apple's pages directly. The other prices and rules come from search results of the linked pages. Open the link before you rely on one. This is not legal advice.

## Decisions that are yours

1. **The name.** My first name for this turned out to be used already by [an AI game-making community](https://itch.io/jam/promptcade-microjam-1), so I changed it. One web search for "Roomcade" found nothing using it. That is not a trademark check. Do step 1 below before you buy anything.
2. **Which countries.** I suggest starting without the UK, and probably without the EU. Both have rules that apply even to tiny foreign sites (step 7).
3. **How much checking.** By default you approve each creator's first game. If you cannot look daily, do not open public posting yet.

## What it costs

| Item | Cost | Needed at launch? |
|---|---|---|
| Server, [Fly.io](https://docs.fly.io/about/pricing) 1 GB plus 10 GB disk | about $8.20 a month | Yes |
| Domain name (.com) | about $11 to $12 a year | Yes |
| Email, [Resend](https://resend.com/pricing) | Free: 3,000 a month, **100 a day at most**. Then $20 a month | Yes |
| [Copyright agent registration](https://www.copyright.gov/dmca-directory/faq.html) | $6 for 3 years | Yes |
| Lawyer to read the policies | Varies, get a quote | Strongly advised |
| LLC | [about $35 to $500](https://bizee.com/llc-guides/how-much-does-it-cost-to-start-an-llc) by state. California adds [$800 a year](https://www.ftb.ca.gov/forms/2026/2026-3522.pdf) | Advised, since strangers will upload things |
| [Trademark](https://www.uspto.gov/trademarks/trademark-fee-information) | $350 per class | Later |
| [Google Play](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en) | $25 once | Later |
| [Apple Developer](https://developer.apple.com/programs/enroll/) | $99 a year | Later |

The 100-a-day email limit matters: each signup sends a confirmation. **Pay for a month of Resend Pro before any big launch day**, or signups after the first hundred will not get their email.

## Step 1. Settle the name (1 hour)

1. Search for it at [tmsearch.uspto.gov](https://tmsearch.uspto.gov), both app stores, YouTube, TikTok, Discord and itch.io. Look for similar names in games, not only exact ones.
2. Check the domain at [Cloudflare Registrar](https://www.cloudflare.com/products/registrar/), which sells at cost. Buy it.
3. Take the matching social accounts, even if you will not use them yet.

To use another name, change `SITE_NAME` in `fly.toml`. The whole site follows.

## Step 2. Open the accounts (1 hour)

- **Fly.io** for the server. Add a card and install [their command-line tool](https://fly.io/docs/flyctl/install/).
- **Resend** for email. Add your domain, copy the DNS records it shows into Cloudflare, and wait for "verified". Create an API key.
- **Two mailboxes you read daily**: one for help and one for yourself as admin. Cloudflare Email Routing can forward `help@yourdomain` to your normal inbox.

Turn on two-step login for all of them, including your email. Whoever gets into those accounts owns the site.

## Step 3. Put it online (1 to 2 hours)

Open `fly.toml` and change `app` (must be unique on Fly), `PUBLIC_URL` (`https://yourdomain.com`, no slash at the end), `CONTACT_EMAIL` and `MAIL_FROM`. Then, in this folder:

```bash
fly auth login
```

```bash
fly apps create YOUR_APP_NAME
```

```bash
fly volumes create data --region iad --size 10
```

Fly may warn that one disk is a risk. That is expected; step 8 covers backups. Now set the private settings. Include your business details if you have them, because the legal pages use them.

```bash
fly secrets set ADMIN_EMAILS="you@yourdomain.com" SMTP_URL="smtps://resend:YOUR_KEY@smtp.resend.com:465" COMPANY_NAME="Your Company LLC" COMPANY_ADDRESS="Your business address" GOVERNING_LAW="Your State"
```

```bash
fly deploy --ha=false
```

`--ha=false` matters. Game rooms live in one machine's memory, so there must be exactly one machine.

Connect the domain, then add the DNS records it prints ([Fly's guide](https://fly.io/docs/networking/custom-domain/)). In Cloudflare set them to "DNS only" for now.

```bash
fly certs add yourdomain.com
```

Check `https://yourdomain.com/healthz`. It should show `{"ok":true}`. If not, run `fly logs`.

**Without Fly:** on any Linux server with Docker, copy `.env.example` to `.env`, fill it in, and run `DOMAIN=yourdomain.com docker compose up -d --build`.

## Step 4. Make yourself admin and add the starter games (15 minutes)

1. Sign up on the live site with an address from `ADMIN_EMAILS`, and click the link in the email. This also proves email works. If it did not arrive, look in spam and `fly logs`.
2. The Admin button appears.
3. Post the five starter games under your account:

```bash
fly ssh console -C "sh /app/entrypoint.sh node /app/tools/seed.js YOUR_USERNAME"
```

## Step 5. Test on real phones (half a day)

I tested in desktop Chrome and a simulated Android phone. **I could not test an iPhone, Safari, Firefox, a real phone or a real internet connection.** Do this before inviting anyone:

- [ ] iPhone in Safari: sign up, play each starter game, add it to the home screen, open it from there
- [ ] Android phone: the same
- [ ] Two phones on *different* networks (one on mobile data) in the same Comet Catchers room
- [ ] Lock one phone for 20 seconds mid-game, unlock it, and check it rejoins
- [ ] Download a game to a computer, turn off Wi-Fi, and open it
- [ ] Post a game as a normal account, approve it as admin, then report it and take it down
- [ ] Reset a password
- [ ] Ask three people who have never seen it to start a game together. Say nothing and watch where they get stuck

## Step 6. Legal jobs before the public arrives

| Job | Why | What the site already does |
|---|---|---|
| Have a lawyer read `/terms`, `/privacy`, `/rules`, `/copyright`, `/safety` | They are **drafts** I wrote to match how the site works | Fills in your company details |
| Register a [copyright agent](https://www.copyright.gov/dmca-directory/faq.html), $6, renew every 3 years | Helps shield you when someone uploads a copied game | Copyright page, no-login form, repeat-offender rule |
| Be ready for intimate-image requests | The [TAKE IT DOWN Act](https://www.ftc.gov/business-guidance/resources/complying-take-it-down-act) requires removal within **48 hours**. The FTC names gaming platforms; [no small-business exemption](https://www.zwillgen.com/privacy/nonconsensual-intimate-imagery-platform-new-federal-law-take-it-down/) was reported; up to $53,088 per violation | No-login form with a report number, urgent email to you, a deadline on the admin page |
| Contact [NCMEC](https://report.cybertip.org/) about provider registration | If you learn of child sexual abuse material you [must report it](https://uscode.house.gov/us/usc/t18/s2258A/) and [keep it for a year](https://www.congress.gov/118/plaws/publ59/PLAW-118publ59.htm). Never email, copy or share it | Urgent reports. **It does not send NCMEC reports for you** |
| Keep the site for ages 13 and up | [US children's privacy law](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions) has heavy duties for under-13s | Neutral birthday question, no retry after a refusal, only the birth year kept |

Three questions for the lawyer:

1. **Could the site be seen as aimed at children?** "13+" in the terms does not settle that. Bright art and "like Roblox" marketing push the wrong way. Do not market it as a Roblox for kids.
2. **Does [California's AB 1709](https://www.recordinglaw.com/news/california-ab-1709-addictive-feeds-minors/) cover us?** From 1 January 2027 it limits personalized feeds for under-16s, and it is being challenged in court. [New York's rules](https://www.governor.ny.gov/news/governor-hochul-and-attorney-general-james-announce-final-safe-kids-act-rules-protect-children) start 25 January 2027. I built the cautious version: under-18s see popular and new games, not personal picks. Leave `PERSONALIZE_MINORS` at 0 until the lawyer says otherwise.
3. **What may we promise creators?** Prompts alone [do not make someone the author](https://www.copyright.gov/ai/Copyright-and-Artificial-Intelligence-Part-2-Copyrightability-Report.pdf) in US copyright, so never tell creators they own the copyright in a purely prompted game.

**Why I left out free chat.** Roblox agreed to about $46 million in state child-safety settlements in 2026 ([Alabama, West Virginia, Nevada](https://www.insurancejournal.com/news/southeast/2026/04/23/866879.htm), then [Kansas](https://www.ag.ks.gov/Home/Components/News/News/365/1292)) and now requires [age checks to chat](https://about.roblox.com/newsroom/2026/01/roblox-age-checks-required-to-chat). Preset phrases avoid most of that risk. Do not add open chat without a safety budget.

## Step 7. The UK and EU

- **UK:** the [Online Safety Act](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/illegal-content-duties-under-the-online-safety-act) wants written risk assessments from any size of site. The regulator [accepts blocking UK visitors](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/ofcom-issues-update-on-online-safety-act-investigations) instead.
- **EU:** you may need a paid legal representative there under the [Digital Services Act](https://eur-lex.europa.eu/eli/reg/2022/2065/oj) and [GDPR](https://edpb.europa.eu/sites/edpb/files/files/file1/edpb_guidelines_3_2018_territorial_scope_en.pdf).

To block countries, the traffic has to pass through Cloudflare:

1. In Cloudflare, switch your DNS records to "Proxied" and set SSL to "Full (strict)".
2. In `fly.toml`, set `CLIENT_IP_HEADER = "cf-connecting-ip"` and add `BLOCK_COUNTRIES = "GB"`. For the EU too: `"GB,AT,BE,BG,HR,CY,CZ,DK,EE,FI,FR,DE,GR,HU,IE,IT,LV,LT,LU,MT,NL,PL,PT,RO,SK,SI,ES,SE,IS,LI,NO"`.
3. Run `fly deploy --ha=false` again, and test through a UK VPN.

## Step 8. Running it

**Every day (10 to 20 minutes):** open Admin. Deal with reports marked with a deadline first, then approve waiting games. Actually play each one. Check for copied characters, sexual content, hate, and links or text asking for personal details. If you go away, give someone else admin access, because the 48-hour clock does not stop.

**Every week, copy the data off the server.** The site keeps 7 daily database copies, but on the same disk. If that disk dies, they die too.

```bash
fly ssh console -C "tar czf /data/copy.tgz -C /data backups games covers"
```

```bash
fly ssh sftp get /data/copy.tgz
```

```bash
fly ssh console -C "rm /data/copy.tgz"
```

These copies hold people's email addresses, so keep them somewhere encrypted and delete old ones. Practise once: unpack one into a folder, rename the newest file in `backups` to `site.db`, move it up beside `games`, and start the site locally with `DATA_DIR` pointing at it.

**Get told when it goes down:** point a free uptime service at `/healthz`.

**To update the site:** run `npm test`, then `fly deploy --ha=false`. Rooms drop for a few seconds, so pick a quiet hour.

## How many people it can hold

I ran 1,000 simulated players in 250 four-person rooms, each sending 15 updates a second. The server used about half of one processor core and 114 MB. Messages took 1.4 ms at the median, 8.6 ms for the slowest 1%, and no connection dropped. That was on my test machine with no internet in between.

| Simulated players at once | Share of one core |
|---|---|
| 200 | 16% |
| 600 | 36% |
| 1,000 | 50% |

Fly's cheapest machine shares its processor and slows down under constant load, so expect much less from it. **Around 100 people in rooms at the same time, or before any big launch,** move to a dedicated processor for a few days:

```bash
fly scale vm performance-1x
```

Check the price on Fly's page first. Change `size` and `memory` under `[[vm]]` in `fly.toml` to match, or the next deploy puts the small machine back.

The real ceiling is one machine. Beyond a few thousand people at once, rooms need to be spread over several servers and the database moved. That is a proper project, and a good problem to have.

## Step 9. App stores, once people come back

**Google Play first.** The site can be wrapped with [PWABuilder](https://www.pwabuilder.com). A new personal account must first run a [test with 12 people for 14 days in a row](https://support.google.com/googleplay/android-developer/answer/14151465). You will also need a small verification file hosted on the site. Google's [user content rules](https://support.google.com/googleplay/android-developer/answer/9876937?hl=en) ask for reporting and blocking, which exist.

**Apple last.** Their [guidelines](https://developer.apple.com/app-store/review/guidelines/) (which I did read) reject "a repackaged website" (4.2). Section 4.7 does allow HTML5 games, but makes you responsible for all of them and asks for an index of them and age limits. That means real extra app work. Until then, iPhone users can add the site to their home screen.

## Launch checklist

**Before anyone outside your friends:**
- [ ] Name checked, domain live, `/healthz` is ok
- [ ] Confirmation email arrives in Gmail and Outlook, not in spam
- [ ] Phone tests in step 5 done
- [ ] Copyright agent registered and policies reviewed
- [ ] Country decision made and tested
- [ ] First off-site backup made, and one restored
- [ ] Someone checks Admin every day

**Before a big public push:**
- [ ] 30 or more good games live
- [ ] Bigger server and paid email switched on
- [ ] Uptime alerts working
- [ ] You are free for the next 8 hours

## Suggested timeline

| When | What |
|---|---|
| Week 1 | Name, accounts, site online, phone tests, book the lawyer |
| Week 2 | Ten friends play. Fix what confuses them |
| Weeks 3 to 6 | Private invites to creators, build up to 30 good games |
| Week 7 | Public launch ([MARKETING.md](MARKETING.md)) |
| Week 12 on | Google Play, if people are coming back |

## What is not built

Paying creators, in-game purchases, voice or free chat, Discord login, automatic image or video scanning, automatic NCMEC reports, rooms across several servers, and native app store apps. None are needed to launch.
