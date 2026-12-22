/** The instructions a creator pastes into any AI. Must match public/sdk.js. */
export const kit = (idea, multi) => `Make a complete browser game: ${idea || '[describe your game here]'}

Rules for the code:
- Put everything in ONE file called index.html: HTML, CSS and JavaScript together. No build step.
- Draw the art with code (canvas, SVG or CSS) and make sounds with Web Audio. Don't link to image or sound files.
- If you need a library, load it from cdn.jsdelivr.net, unpkg.com or cdnjs.cloudflare.com. No other websites can be reached.
- It must work with a keyboard AND with touch. Fill the whole window, handle resizing and turning the phone, and use big touch buttons. Set touch-action: none on the game area.
- Start sound only after the first tap or key press.
- Don't use alert, confirm, prompt, pop-up windows, links to other sites, or logins.
- Save progress with localStorage. It works as usual.
- Use only original names, characters and music.
- Show a short "how to play" before the game starts and a "play again" button when it ends.

The page gets a ready-made object called window.Arcade. If it is missing, the game must still work.
- Arcade.score(number): send the player's score when a round ends. Higher is better.
${multi ? `
This is a multiplayer game for friends. Use Arcade like this:
- await Arcade.ready              wait for this before starting
- Arcade.online                   true in an online room, false when playing alone
- Arcade.me                       { id, name, color } for this player (color is a number from 0 to 7)
- Arcade.players                  everyone in the room, including me
- Arcade.isHost                   true for exactly one player. Let the host run anything shared: timers, enemies, scoring
- Arcade.send(data)               send any JSON to everyone else. Arcade.send(data, playerId) sends to one player
- Arcade.setState(key, value)     shared values the server remembers, so people who join late get them. Use null to delete.
                                  The change comes back through the 'state' event for everyone, including the sender.
- Arcade.state                    all shared values right now
- Arcade.on('message', (data, player) => {})
- Arcade.on('state', (key, value, player) => {})
- Arcade.on('join', player => {})   Arcade.on('leave', player => {})
- Arcade.on('host', (player, iAmHost) => {})   the host left and someone took over
Multiplayer rules:
- Send positions at most 15 times a second and smooth the movement in between.
- Keep each message under 8 KB. Keep each shared value small.
- Players can join or leave at any moment. Never wait forever for someone who left.
- When Arcade.online is false, add computer players labeled "Bot" so it is still fun alone.
- No text chat. Use Arcade.players names only.
` : ''}
Give me the full index.html, finished, with nothing left out.`;
