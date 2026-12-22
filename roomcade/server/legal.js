import { escapeHtml } from './util.js';

const UPDATED = 'December 22, 2026';

/** Starting drafts, written to match what the code really does. Have a lawyer read them before launch. */
export function legalPages(cfg) {
  const site = escapeHtml(cfg.siteName), co = escapeHtml(cfg.companyName || cfg.siteName), age = cfg.minAge;
  const mail = cfg.contactEmail ? `<a href="mailto:${escapeHtml(cfg.contactEmail)}">${escapeHtml(cfg.contactEmail)}</a>` : 'the site owner';
  const addr = cfg.companyAddress ? `<p>${co}<br>${escapeHtml(cfg.companyAddress).replace(/,\s*/g, '<br>')}</p>` : '';
  const top = `<p class="quiet">Last updated ${UPDATED}</p>`;
  return {
    terms: { title: 'Terms of use', html: `${top}
<p>These terms are an agreement between you and ${co} (“we”). By using ${site} you accept them.</p>
<h2>Who can use ${site}</h2>
<p>You must be at least ${age} to have an account. If you are under 18, a parent or guardian must agree to these terms for you. Give your real birthday. Keep your password to yourself; you are responsible for what happens on your account.</p>
<h2>Games you post</h2>
<ul>
<li>You keep whatever rights you have in your game. Under current US guidance, work made entirely by an AI may not be protected by copyright, so we make no promise about what you own.</li>
<li>You give us a non-exclusive, worldwide, royalty-free license to host, copy, adapt for technical reasons, display, and promote your game on and for ${site}. If you allow downloads, you also let people download it and play it for personal use. This license ends when you delete the game, except for copies people already downloaded.</li>
<li>You promise that you are allowed to share everything in your game, including art, music, code and names, and that it follows our <a href="/rules">rules</a>.</li>
</ul>
<h2>Games other people post</h2>
<p>Games are made by users, not by us. We check some of them but can’t check everything. Downloaded games are for your personal use. Don’t re-upload or sell someone else’s game without their permission.</p>
<h2>What you may not do</h2>
<p>Don’t break the law or our rules. Don’t attack, overload, scrape or try to get around the security of ${site}. Don’t fake plays, votes or accounts.</p>
<h2>Taking things down</h2>
<p>We can remove a game or suspend an account that breaks these terms or puts people at risk. We will tell you why when we can. To appeal, write to ${mail}. You can delete your account at any time in Settings.</p>
<h2>No warranty, and limits on liability</h2>
<p>${site} is provided “as is”. As far as the law allows, we make no warranties, and we are not liable for indirect or consequential losses. Our total liability to you is limited to the greater of what you paid us in the past year or $100. Some places do not allow these limits, so they may not apply to you.</p>
<h2>Changes and disputes</h2>
<p>If we make an important change we will post it here and update the date above.${cfg.governingLaw ? ` These terms are governed by the laws of ${escapeHtml(cfg.governingLaw)}.` : ''}</p>
<h2>Contact</h2><p>${mail}</p>${addr}` },

    privacy: { title: 'Privacy policy', html: `${top}
<p>This explains what ${co} collects when you use ${site}, and why. We do not sell personal information, show ads, or use third-party trackers.</p>
<h2>What we collect</h2>
<ul>
<li><strong>Account:</strong> username, email, a scrambled version of your password, and your birth year. We check your full birthday when you sign up and then keep only the year.</li>
<li><strong>What you do here:</strong> games you play and for how long, ratings, favorites, downloads, scores, game saves, friends, blocks, reports, and the games you post.</li>
<li><strong>Technical data:</strong> your IP address, used while you are connected to stop abuse. If you are not logged in, we count plays with a scrambled code that changes every day and can’t be traced back to you.</li>
</ul>
<h2>Why we use it</h2>
<ul>
<li>To run your account, save your progress and connect you with friends (needed to provide the service).</li>
<li>To rank games and suggest ones you may like (our legitimate interest in a useful service). ${cfg.personalizeMinors ? '' : 'People under 18 do not get personal suggestions; they see the same lists as everyone else.'}</li>
<li>To keep people safe, fix problems and meet legal duties.</li>
</ul>
<h2>What others can see</h2>
<p>Your username, color, the games you posted, and your high scores are public. Friends can also see when you are online and which game you are in. People in the same game room see your username.</p>
<h2>Who we share it with</h2>
<p>Companies that host the site and send our email, and only for that work. Authorities, when the law requires it or a child is at risk. Games run in a sealed frame. They get your username when you play, but not your email, password or IP address. Some games load common code libraries or fonts from public services such as jsDelivr, unpkg, cdnjs and Google Fonts, and those services see your IP address when that happens.</p>
<h2>Cookies and storage</h2>
<p>One cookie keeps you logged in. If a sign-up is refused, another short-lived cookie remembers that for a day. Your browser also stores settings, game saves and downloaded games. None of it is used for advertising.</p>
<h2>How long we keep it</h2>
<p>Until you delete it or your account. Deleting your account removes your profile, games, saves and history right away. Backups are overwritten within ${Math.max(cfg.backups, 1)} days of site activity. We may keep records of serious rule-breaking for longer where the law requires it.</p>
<h2>Your choices</h2>
<p>In Settings you can download your data, change your interests, or delete your account. Depending on where you live, you can also ask us to correct your data or object to how we use it, and you can complain to your local data protection authority. Write to ${mail}.</p>
<h2>Children</h2>
<p>${site} is not for children under ${age}, and we do not knowingly collect their personal information. If you think a child under ${age} has an account, write to ${mail} and we will delete it.</p>
<h2>Where data is kept</h2><p>Our servers may be in a different country from you. </p>${addr}` },

    rules: { title: 'Community rules', html: `${top}
<p>${site} is for everyone ${age} and up. These rules cover games, covers, titles, descriptions and usernames.</p>
<h2>Never allowed</h2>
<ul>
<li>Sexual content of any kind, or anything that sexualizes or endangers a minor. We report child sexual abuse material to the National Center for Missing &amp; Exploited Children.</li>
<li>Intimate images of real people, real or AI-made.</li>
<li>Hate, harassment, threats, or praise for violence and extremism.</li>
<li>Graphic gore. Cartoon and arcade violence is fine; mark it “Teen”.</li>
<li>Real-money gambling, scams, malware, or anything that asks players for passwords, addresses, payments or other personal details.</li>
<li>Encouraging self-harm or illegal drugs.</li>
</ul>
<h2>Game rules</h2>
<ul>
<li>Post only games you made and are allowed to share. Don’t use other companies’ characters, logos or music without permission.</li>
<li>Don’t build free-text chat into your game. Use names, emotes and preset phrases instead.</li>
<li>Say which AI you used. If your game has computer-controlled players, label them as bots.</li>
<li>Don’t fake plays, votes or reviews.</li>
</ul>
<h2>What happens when a rule is broken</h2>
<p>We take the game down and tell the creator why. Serious or repeated problems end in a suspended account. Use the Report button on any game or profile, or the <a href="/report">report form</a>, which works without an account.</p>` },

    copyright: { title: 'Copyright', html: `${top}
<p>If a game uses your work without permission, tell us and we will act on it under the US Digital Millennium Copyright Act.</p>
<h2>Send a notice</h2>
<p>Use the <a href="/report?reason=copyright">report form</a> or write to our designated agent at ${mail}. Include:</p>
<ol>
<li>Your name, address, phone number and email.</li><li>What work was copied.</li><li>The link to the game on ${site}.</li>
<li>This statement: “I believe in good faith that this use is not authorized by the copyright owner, its agent, or the law.”</li>
<li>This statement: “The information in this notice is accurate and, under penalty of perjury, I am the owner or am authorized to act for the owner.”</li>
<li>Your physical or electronic signature. Typing your full name counts.</li>
</ol>
<h2>If your game was taken down by mistake</h2>
<p>Send a counter-notice to the same address with your name and contact details, the link that was removed, a statement under penalty of perjury that you believe it was a mistake, your consent to the jurisdiction of your local US federal court (or ours if you live outside the US), and your signature. We pass it to the person who complained. If they do not go to court within 10 to 14 business days, we can put the game back.</p>
<h2>Repeat infringers</h2><p>We close the accounts of people who repeatedly post work that is not theirs.</p>${addr}` },

    safety: { title: 'Safety and parents', html: `${top}
<h2>How ${site} is built to be safer</h2>
<ul>
<li>There is no open chat. Players can send only a short list of emotes.</li>
<li>Only friends can invite you, and you can block or report anyone.</li>
<li>Games run in a sealed frame. They can’t see your account, open other sites, or use your camera, microphone or location.</li>
<li>${cfg.reviewMode === 'none' ? 'Anyone can report a game, and we review reports.' : 'A person checks a creator’s first game before it goes live, and later updates are checked too.'}</li>
<li>There is nothing to buy.</li>
</ul>
<h2>For parents</h2>
<p>Accounts are for people ${age} and older. Talk about who your teen plays with, and look at their friends list together. To close a teen’s account or ask a question, write to ${mail}.</p>
<h2>Get something removed</h2>
<p>If an intimate image of you, or of someone you represent, is on ${site}, real or AI-made, use the <a href="/report?reason=nonconsensual">removal form</a>. You don’t need an account. We remove it, and copies we can find, within 48 hours of a valid request.</p>
<p>If someone is in danger, call your local emergency number first. In the US you can report child exploitation at <a href="https://report.cybertip.org" target="_blank" rel="noopener">report.cybertip.org</a>.</p>` },
  };
}
