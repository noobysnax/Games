/* TRASH TONGUE: game content.
   Lexicon rows: [term, meaning, register 0 clean | 1 rude | 2 vulgar, note, example, example meaning, tier, aliases]
   Lines rows:   [line, meaning, reading (Japanese only)] */
window.TT = {};

TT.LANGS = {
  es: { name: 'Spanish', native: 'Español', tts: 'es-MX', flavor: 'Mexico City street + a little Madrid', ink: '#0b7a4b' },
  fr: { name: 'French', native: 'Français', tts: 'fr-FR', flavor: 'Paris banlieue, verlan included', ink: '#1f4fd1' },
  de: { name: 'German', native: 'Deutsch', tts: 'de-DE', flavor: 'Berlin schoolyard, Hamburg docks', ink: '#111111' },
  it: { name: 'Italian', native: 'Italiano', tts: 'it-IT', flavor: 'Milan to Rome, hands mandatory', ink: '#b5121b' },
  pt: { name: 'Portuguese', native: 'Português', tts: 'pt-BR', flavor: 'São Paulo and Rio, pure zoeira', ink: '#e07a00' },
  ja: { name: 'Japanese', native: '日本語', tts: 'ja-JP', flavor: 'Tokyo yankii, Osaka comebacks', ink: '#c2185b' }
};

TT.LEX = {
  es: [
    ['güey', 'dude / you idiot (depends on tone)', 0, 'Mexico. Glue word, goes anywhere.', 'Güey, tu outfit grita "me vestí a oscuras".', 'Dude, your outfit screams "I got dressed in the dark".', 1, ['guey', 'wey', 'we']],
    ['cállate', 'shut up', 1, 'Everywhere. Add "ya" for extra edge: "ya cállate".', 'Ya cállate, que hasta el micrófono se avergüenza.', 'Shut up already, even the mic is embarrassed.', 1, ['callate']],
    ['menso', 'dummy, airhead', 0, 'Mexico, playground-level. Safe to use on your tía.', 'Eres tan menso que te perdiste en una escalera.', 'You are so dumb you got lost on a staircase.', 1],
    ['qué oso', 'how embarrassing (lit. what a bear)', 0, 'Mexico. Pure second-hand cringe.', 'Qué oso, tu voz suena como licuadora rota.', 'How embarrassing, your voice sounds like a broken blender.', 1, ['que oso']],
    ['chafa', 'cheap, knockoff, crappy', 0, 'Mexico. For stuff and for people with fake energy.', 'Tus zapatos son tan chafas que se derriten con el sol.', 'Your shoes are so cheap they melt in the sun.', 1, ['chafas']],
    ['ridículo', 'ridiculous', 0, 'Universal. Pair with "bien" in Mexico: "bien ridículo".', 'Te ves bien ridículo con esa gorra.', 'You look super ridiculous in that cap.', 1, ['ridicula', 'ridiculo', 'ridícula']],
    ['no mames', 'no way / you are kidding me', 2, 'Mexico, vulgar but everywhere. Disbelief.', 'No mames, ¿ese carro todavía arranca?', 'No way, that car still starts?', 2],
    ['lana', 'money (lit. wool)', 0, 'Mexico. "No tiene lana" = broke.', 'No tienes ni lana para el camión, güey.', 'You do not even have money for the bus, dude.', 2],
    ['pendejo', 'idiot, dumbass', 2, 'Strong in Mexico. Use it with confidence or not at all.', 'Solo un pendejo cocina huevos con agua de horchata.', 'Only an idiot cooks eggs in horchata.', 3, ['pendeja']],
    ['fresa', 'preppy snob (lit. strawberry)', 0, 'Mexico. Rich-kid energy, "like, totally".', 'Te crees muy fresa pero tu cartera está vacía.', 'You think you are so posh but your wallet is empty.', 3, ['fresas']],
    ['pinche', 'damn, lousy (before a noun)', 2, 'Mexico. Intensifier: "tu pinche peinado".', 'Tu pinche peinado parece un nido abandonado.', 'Your damn hairdo looks like an abandoned nest.', 4],
    ['chamba', 'job, gig', 0, 'Mexico. "Ponte a chambear" = get to work.', 'Consíguete una chamba y deja de rapear, compa.', 'Get a job and stop rapping, pal.', 4, ['chambear']],
    ['cutre', 'shabby, tacky, low-budget', 0, 'Spain. Bad taste in everything.', 'Tu fiesta fue tan cutre que hasta las sillas se fueron.', 'Your party was so shabby even the chairs left.', 5, ['cutres']],
    ['tío', 'dude, man', 0, 'Spain. "Tío, qué dices" = man, what are you saying.', 'Tío, bailas como un perchero con hipo.', 'Dude, you dance like a coat rack with hiccups.', 5, ['tio', 'tía', 'tia']],
    ['flipar', 'to freak out, be amazed', 0, 'Spain. "Flipo contigo" = I cannot believe you.', 'Flipo con tu voz, parece una puerta oxidada.', 'I am losing it over your voice, it sounds like a rusty door.', 6, ['flipo', 'flipas', 'flipando']],
    ['ni de pedo', 'no f-ing way', 2, 'Mexico, vulgar. Hard refusal.', 'Ni de pedo me ganas, si ni sabes conjugar.', 'No way you beat me, you cannot even conjugate.', 6],
    ['mamón', 'arrogant show-off', 2, 'Mexico. Someone way too full of himself.', 'Bien mamón con tus likes comprados.', 'Such a show-off with your bought likes.', 7, ['mamon', 'mamona']],
    ['hacer el ridículo', 'to make a fool of yourself', 0, 'Universal. A gift that keeps giving.', 'Cada vez que bailas haces el ridículo, papá.', 'Every time you dance you make a fool of yourself, pops.', 7, ['haces el ridiculo', 'hiciste el ridiculo']],
    ['valer madre', 'to be worthless, to not matter', 2, 'Mexico, vulgar. "Me vale madre" = I do not give a damn.', 'Tu opinión me vale madre, abuelita.', 'I do not give a damn about your opinion, granny.', 8, ['vale madre', 'me vale']],
    ['chido', 'cool', 0, 'Mexico. Best used ironically: "qué chido... no".', 'Tu teléfono está bien chido... para 2009.', 'Your phone is super cool... for 2009.', 8, ['chida']]
  ],
  fr: [
    ['mec', 'dude, guy', 0, 'Everyday. "Wesh mec" in the banlieue.', 'Mec, ton look crie "j\'ai perdu un pari".', 'Dude, your look screams "I lost a bet".', 1],
    ['nul', 'lame, rubbish', 0, 'Universal. "T\'es nul" hits clean.', 'T\'es tellement nul que même ton ombre te quitte.', 'You are so lame even your shadow leaves you.', 1, ['nulle']],
    ['la honte', 'so embarrassing (lit. the shame)', 0, 'Universal. Say it like a sigh.', 'La honte, ta voix fait pleurer les micros.', 'So embarrassing, your voice makes mics cry.', 1],
    ['moche', 'ugly', 0, 'Universal. For clothes, cars, faces.', 'Ta chemise est plus moche que le métro à 8h.', 'Your shirt is uglier than the subway at 8 a.m.', 1, ['moches']],
    ['relou', 'annoying (verlan of lourd)', 0, 'Verlan. Heavy energy, flipped.', 'T\'es trop relou, même ton GPS te dit de te taire.', 'You are so annoying even your GPS tells you to shut up.', 1],
    ['ferme-la', 'shut it', 1, 'Rude. Ruder: "ta gueule".', 'Ferme-la, tu fais fuir les pigeons.', 'Shut it, you are scaring off the pigeons.', 1, ['ferme la']],
    ['fauché', 'broke', 0, 'Universal. "Fauché comme les blés".', 'T\'es tellement fauché que tu payes en tickets resto.', 'You are so broke you pay in meal vouchers.', 2, ['fauche', 'fauchée']],
    ['chelou', 'weird, sketchy (verlan of louche)', 0, 'Verlan. Something is off.', 'Ta coupe est chelou, on dirait un balai fatigué.', 'Your haircut is weird, looks like a tired broom.', 2],
    ['bouffon', 'clown, idiot', 1, 'Rude but playful. Classic schoolyard.', 'Assieds-toi, bouffon, le cirque est fermé.', 'Sit down, clown, the circus is closed.', 3, ['bouffonne']],
    ['ringard', 'corny, outdated', 0, 'Universal. Your style is stuck in 1998.', 'Ta danse est tellement ringarde que les années 90 veulent la rendre.', 'Your dance is so corny the 90s want to return it.', 3, ['ringarde']],
    ['ta gueule', 'shut your trap', 2, 'Vulgar. Short and nasty.', 'Ta gueule, ton accent fait rire la salle.', 'Shut your trap, your accent makes the room laugh.', 4],
    ['frimeur', 'show-off', 0, 'Universal. Someone who flexes too hard.', 'Frimeur avec ta fausse Rolex et ton vrai découvert.', 'Show-off with your fake Rolex and your real overdraft.', 4, ['frimeuse', 'frimer']],
    ['boloss', 'loser, sucker', 1, 'Banlieue slang. A bit 2010 but still cuts.', 'Même ton chat te trouve boloss.', 'Even your cat thinks you are a loser.', 5, ['bolosse', 'bolos']],
    ['c\'est abusé', 'that is too much / out of line', 0, 'Youth slang. "Abusé" alone works too.', 'Ta cuisine c\'est abusé, même le chien refuse.', 'Your cooking is too much, even the dog refuses.', 5, ['abuse', 'abusé']],
    ['dégage', 'get lost', 1, 'Rude. Pointing at the door, verbally.', 'Dégage, ton téléphone a moins de batterie que ton cerveau.', 'Get lost, your phone has less battery than your brain.', 6, ['degage']],
    ['t\'es grillé', 'you are busted (lit. grilled)', 0, 'Youth slang. Caught red-handed.', 'T\'es grillé, tes abonnés sont des bots.', 'You are busted, your followers are bots.', 6, ['grille', 'grillé']],
    ['kiffer', 'to like, to dig', 0, 'From Arabic kif. "Personne te kiffe" = nobody likes you.', 'Personne te kiffe, même pas ton miroir.', 'Nobody likes you, not even your mirror.', 7, ['kiffe', 'kif']],
    ['tocard', 'useless loser', 1, 'Rude. A horse that never wins.', 'Tocard, tu perds même au morpion.', 'Loser, you even lose at tic-tac-toe.', 7, ['tocarde']],
    ['à l\'ouest', 'spaced out (lit. in the west)', 0, 'Universal. Brain left the building.', 'T\'es complètement à l\'ouest, mamie.', 'You are completely out of it, granny.', 8, ['a l\'ouest', 'alouest']],
    ['cheh', 'serves you right', 0, 'Banlieue, from Arabic. Gloating in one syllable.', 'Tu as perdu ? Cheh.', 'You lost? Serves you right.', 8, ['cheh!']]
  ],
  de: [
    ['Alter', 'dude, man (lit. old one)', 0, 'Everywhere. Exclamation or address.', 'Alter, dein Outfit sieht aus wie ein Unfall im Kleiderschrank.', 'Dude, your outfit looks like an accident in a wardrobe.', 1],
    ['peinlich', 'embarrassing', 0, 'Universal. "Voll peinlich" for maximum cringe.', 'Voll peinlich, sogar dein Spiegel schaut weg.', 'So embarrassing, even your mirror looks away.', 1],
    ['Halt die Klappe', 'shut your trap', 1, 'Rude but everyday.', 'Halt die Klappe, du singst wie ein Rasenmäher.', 'Shut your trap, you sing like a lawnmower.', 1, ['halt die klappe', 'klappe']],
    ['Lauch', 'weakling (lit. leek)', 0, 'Youth slang. Skinny, no muscles, no game.', 'Du Lauch, dein Auto hat mehr Muskeln als du.', 'You leek, your car has more muscle than you.', 1],
    ['lost', 'clueless', 0, 'Youth word of the year 2020. Pure confusion.', 'Du bist so lost, du suchst das WLAN im Wald.', 'You are so clueless you look for wifi in the forest.', 1],
    ['hässlich', 'ugly', 0, 'Universal. Hits hard and simple.', 'Deine Frisur ist hässlicher als ein Montag.', 'Your haircut is uglier than a Monday.', 1, ['hasslich']],
    ['Digga', 'bro', 0, 'Hamburg, now everywhere.', 'Digga, du bist so pleite, du leihst dir WLAN.', 'Bro, you are so broke you borrow wifi.', 2, ['digger', 'diggah']],
    ['pleite', 'broke', 0, 'Universal.', 'Er ist so pleite, sein Sparschwein hat Schulden.', 'He is so broke his piggy bank is in debt.', 2],
    ['Pfeife', 'loser, useless person (lit. whistle)', 1, 'Rude, football-terrace classic.', 'Du Pfeife, sogar die Mikrowelle kocht besser.', 'You loser, even the microwave cooks better.', 3],
    ['Knalltüte', 'goofball', 0, 'Playful. Grandparent-approved insult.', 'Na, du Knalltüte, wieder verlaufen?', 'Well, goofball, lost again?', 3, ['knalltute']],
    ['Vollpfosten', 'total idiot (lit. full post)', 1, 'Rude. Dense as a fence post.', 'Nur ein Vollpfosten tanzt so zur Musik.', 'Only a total idiot dances to music like that.', 4],
    ['Opfer', 'loser (lit. victim)', 1, 'Schoolyard. Harsh, use sparingly.', 'Was guckst du so, du Opfer?', 'What are you looking at, loser?', 4],
    ['cringe', 'cringe', 0, 'Youth word of the year 2021. Borrowed and Germanized.', 'Deine Tanzvideos sind so cringe, Digga.', 'Your dance videos are so cringe, bro.', 5],
    ['Hackfresse', 'ugly mug (lit. minced-meat face)', 2, 'Vulgar. Do not say this to a cop.', 'Mit der Hackfresse brauchst du keinen Filter, du brauchst eine Maske.', 'With that ugly mug you do not need a filter, you need a mask.', 5],
    ['ehrenlos', 'dishonorable, shameless', 0, 'Youth slang. The opposite of "Ehrenmann".', 'Gekaufte Follower? Komplett ehrenlos.', 'Bought followers? Completely shameless.', 6],
    ['Schnarchnase', 'bore, slowpoke (lit. snore nose)', 0, 'Playful. For the dullest person in the room.', 'Wach auf, Schnarchnase, die Battle läuft.', 'Wake up, snore-nose, the battle is on.', 6],
    ['Spinner', 'nutcase', 0, 'Universal. Someone with wild ideas.', 'Du Spinner hast dein Geld in Kartoffel-Coins gesteckt.', 'You nutcase put your money in potato coins.', 7],
    ['Pappnase', 'clown (lit. cardboard nose)', 0, 'Playful. A clown in every sense.', 'Setz dich hin, Pappnase.', 'Sit down, clown.', 7],
    ['Was geht, Oma?', 'what\'s up, granny?', 0, 'Disrespect through greeting. Use on elders who roast.', 'Was geht, Oma? Immer noch mit Tastenhandy?', 'What\'s up, granny? Still on a button phone?', 8, ['was geht']],
    ['Laber nicht', 'stop talking nonsense', 1, 'Youth. "Labern" = to babble.', 'Laber nicht, du hast null Ahnung.', 'Stop babbling, you have zero clue.', 8, ['laber', 'labern']]
  ],
  it: [
    ['sfigato', 'loser, unlucky dork', 1, 'Everywhere. Born without luck.', 'Sei così sfigato che piove solo sopra di te.', 'You are such a loser it only rains on you.', 1, ['sfigata']],
    ['stai zitto', 'shut up', 1, 'Everywhere. Firm. Use with a hand gesture.', 'Stai zitto, la tua voce rompe i bicchieri.', 'Shut up, your voice breaks glasses.', 1, ['stai zitta', 'zitto', 'zitta']],
    ['scemo', 'dumb, silly', 0, 'Mild. Friends say it to each other.', 'Scemo, hai messo la pizza nel tostapane?', 'Dummy, you put pizza in the toaster?', 1, ['scema']],
    ['brutto', 'ugly', 0, 'Universal.', 'Quella giacca è più brutta di un lunedì.', 'That jacket is uglier than a Monday.', 1, ['brutta', 'brutti']],
    ['fai schifo', 'you suck (lit. you make disgust)', 1, 'Universal. Direct.', 'Fai schifo a cantare, bello.', 'You suck at singing, pretty boy.', 1, ['schifo']],
    ['che figura', 'how embarrassing', 0, 'Universal. Shortened from a vulgar original.', 'Che figura, hai perso contro un piccione.', 'How embarrassing, you lost to a pigeon.', 1],
    ['tamarro', 'tacky show-off', 0, 'North Italy. Gold chain, loud car.', 'Tamarro con la macchina più rumorosa che veloce.', 'Show-off with a car that is louder than it is fast.', 2, ['tamarra']],
    ['squattrinato', 'broke, penniless', 0, 'Universal.', 'Sei così squattrinato che paghi con i complimenti.', 'You are so broke you pay with compliments.', 2, ['squattrinata']],
    ['pirla', 'idiot', 1, 'Milan. Iconic Lombard insult.', 'Pirla, hai bruciato anche l\'acqua.', 'Idiot, you even burned the water.', 3],
    ['rosicare', 'to be salty, seethe', 0, 'Rome. "Rosichi?" = are you salty?', 'Rosichi perché il mio taglio è più bello.', 'You are salty because my haircut is nicer.', 3, ['rosichi', 'rosica', 'rosicone']],
    ['coglione', 'dumbass', 2, 'Vulgar. Very common.', 'Coglione, la ricetta diceva sale, non zucchero.', 'Dumbass, the recipe said salt, not sugar.', 4, ['cogliona']],
    ['sei una pippa', 'you are useless at it', 0, 'Universal. Especially sports and games.', 'Sei una pippa a ballare, amico.', 'You are useless at dancing, friend.', 4, ['pippa']],
    ['cesso', 'ugly mess (lit. toilet)', 2, 'Vulgar. For people or things.', 'Quel taglio è un cesso, chi te l\'ha fatto?', 'That haircut is a disaster, who did it?', 5],
    ['che palle', 'what a drag', 1, 'Universal. Boredom on demand.', 'Che palle, parli di cripto anche al funerale.', 'What a drag, you talk crypto even at a funeral.', 5],
    ['ma va\'', 'oh come on / get outta here', 0, 'Universal. Disbelief with a hand flick.', 'Ma va\', tu ricco? Con quel telefono?', 'Get outta here, you rich? With that phone?', 6, ['ma va', 'mavva']],
    ['secchione', 'nerd, teacher\'s pet', 0, 'School slang.', 'Secchione, conosci tutti i verbi ma nessun amico.', 'Nerd, you know every verb but no friends.', 6, ['secchiona']],
    ['figo', 'cool', 0, 'North. "Non sei figo" is the move.', 'Ti credi figo ma sembri un parcheggio.', 'You think you are cool but you look like a parking lot.', 7, ['fico', 'figa']],
    ['gasato', 'pumped, full of himself', 0, 'Universal. Too hyped for no reason.', 'Troppo gasato per uno con cento follower.', 'Way too full of himself for someone with a hundred followers.', 7, ['gasata']],
    ['vaffa', 'get lost (short for the vulgar original)', 2, 'Vulgar, shortened. Still spicy.', 'Vaffa, nonna, torna al bingo.', 'Get lost, granny, go back to bingo.', 8, ['vaffanculo']],
    ['sei fuori', 'you are nuts (lit. you are outside)', 0, 'Universal. You lost your mind.', 'Sei fuori, nessuno ti segue.', 'You are nuts, nobody follows you.', 8, ['fuori']]
  ],
  pt: [
    ['mano', 'bro', 0, 'São Paulo. Glue word.', 'Mano, tua roupa parece de espantalho.', 'Bro, your clothes look like a scarecrow\'s.', 1, ['mana']],
    ['cara', 'dude', 0, 'Brazil everywhere.', 'Cara, até o Google se perde com você.', 'Dude, even Google gets lost with you.', 1],
    ['cala a boca', 'shut up', 1, 'Universal.', 'Cala a boca, tua voz assusta o microfone.', 'Shut up, your voice scares the mic.', 1, ['cala boca']],
    ['mané', 'fool, dork', 0, 'Rio and beyond.', 'Vai, mané, tenta de novo.', 'Go on, dork, try again.', 1, ['mane']],
    ['feio', 'ugly', 0, 'Universal. "Feio pra caramba" = ugly as heck.', 'Teu corte é feio pra caramba.', 'Your haircut is ugly as heck.', 1, ['feia']],
    ['que mico', 'how embarrassing (lit. what a monkey)', 0, 'Brazil. Cringe moment.', 'Que mico, você dança igual robô quebrado.', 'How embarrassing, you dance like a broken robot.', 1, ['mico']],
    ['brega', 'tacky, cheesy', 0, 'Brazil. Sequins and bad love songs.', 'Teu estilo é mais brega que karaokê de tio.', 'Your style is cheesier than an uncle\'s karaoke.', 2],
    ['liso', 'broke (lit. smooth)', 0, 'Northeast Brazil. No money in the pocket.', 'Tá liso de novo, cara? Até teu cofrinho chora.', 'Broke again, dude? Even your piggy bank cries.', 2, ['lisa']],
    ['otário', 'sucker, chump', 1, 'Universal. Someone easily fooled.', 'Só um otário compra moeda de batata.', 'Only a sucker buys potato coin.', 3, ['otario', 'otária', 'otaria']],
    ['zoado', 'messed up, crappy', 0, 'São Paulo. Broken or badly done.', 'Teu carro é tão zoado que o guincho recusou.', 'Your car is so busted the tow truck refused.', 3, ['zoada', 'zoou']],
    ['vacilão', 'screwup, unreliable', 1, 'Brazil. Someone who drops the ball.', 'Vacilão, queimou até o miojo.', 'Screwup, you even burned instant noodles.', 4, ['vacilao', 'vacilou']],
    ['porra', 'damn / what the hell', 2, 'Vulgar, extremely common.', 'Porra, que comida é essa?', 'What the hell is this food?', 4],
    ['chato', 'annoying, boring', 0, 'Universal.', 'Você é tão chato que o eco desistiu.', 'You are so annoying the echo gave up.', 5, ['chata']],
    ['pão-duro', 'cheapskate (lit. hard bread)', 0, 'Universal.', 'Pão-duro, você divide até o Wi-Fi.', 'Cheapskate, you even split the wifi.', 5, ['pao duro', 'pão duro', 'pao-duro']],
    ['tá tirando', 'are you kidding me / you are mocking me', 0, 'Brazil. Short for "tá tirando onda".', 'Tá tirando? Esse é teu melhor passo?', 'Are you kidding? That is your best move?', 6, ['ta tirando', 'tirando onda']],
    ['se liga', 'wake up, get it together', 0, 'Brazil. Pay attention.', 'Se liga, vovó, celular não é controle remoto.', 'Wake up, grandma, a phone is not a remote.', 6],
    ['mó', 'super, very (from maior)', 0, 'São Paulo. "Mó feio" = super ugly.', 'Mó vergonha teu vídeo, mano.', 'Super embarrassing, your video, bro.', 7, ['mo']],
    ['lixo', 'trash', 1, 'Universal. Gamer favorite.', 'Teu conteúdo é lixo reciclado.', 'Your content is recycled trash.', 7],
    ['vai catar coquinho', 'go jump in a lake (lit. go pick little coconuts)', 0, 'Playful old-school brush-off.', 'Vai catar coquinho, tua rima não presta.', 'Go jump in a lake, your rhyme is worthless.', 8, ['catar coquinho']],
    ['não presta', 'is no good, worthless', 0, 'Universal.', 'Teu dinheiro não presta nem pra pagar o pão.', 'Your money is no good, not even for bread.', 8, ['nao presta']]
  ],
  ja: [
    ['ダサい', 'lame, uncool', 0, 'Universal. Rougher: ダセえ (dasee).', 'お前の服、マジでダサい。', 'Your clothes are seriously lame.', 1, ['dasai', 'ダセえ', 'dasee', 'ださい']],
    ['うざい', 'annoying', 1, 'Casual. Shortened: うざ (uza).', 'お前の声、まじでうざい。', 'Your voice is seriously annoying.', 1, ['uzai', 'うざ', 'uza', 'ウザい']],
    ['黙れ', 'shut up', 1, 'Blunt command form.', '黙れ、マイクが泣いてるぞ。', 'Shut up, the mic is crying.', 1, ['だまれ', 'damare']],
    ['バカ', 'idiot', 1, 'Universal, softer than you think in Tokyo.', 'バカは料理するな。', 'Idiots should not cook.', 1, ['baka', 'ばか', '馬鹿']],
    ['お前', 'you (rough)', 1, 'Rough second person. Starts fights alone.', 'お前、それで本気？', 'You, that is your best?', 1, ['omae', 'おまえ']],
    ['マジで', 'seriously, for real', 0, 'Universal youth intensifier.', 'マジでセンスゼロ。', 'Seriously zero taste.', 1, ['maji', 'majide', 'まじ', 'まじで', 'マジ']],
    ['キモい', 'gross, creepy', 1, 'Youth. Short for 気持ち悪い.', 'その髪型キモい。', 'That hairstyle is gross.', 2, ['kimoi', 'きもい']],
    ['アホ', 'idiot (Kansai)', 1, 'Osaka. Less harsh than baka there.', 'アホか、車にガソリン入れ忘れたんか。', 'Are you an idiot, you forgot to put gas in the car?', 2, ['aho', 'あほ']],
    ['しょぼい', 'pathetic, shabby', 0, 'Casual. Underwhelming.', 'しょぼい車だな、自転車の方が速い。', 'What a shabby car, a bicycle is faster.', 3, ['shoboi', 'ショボい']],
    ['ヘタクソ', 'terrible at it (lit. bad shit)', 2, 'Vulgar-ish. Skill insult.', '歌がヘタクソすぎる。', 'You are way too terrible at singing.', 3, ['hetakuso', 'へたくそ', '下手くそ']],
    ['ムカつく', 'irritating, pisses me off', 1, 'Casual.', 'お前の顔ムカつく。', 'Your face pisses me off.', 4, ['mukatsuku', 'むかつく']],
    ['雑魚', 'small fry, weakling (lit. small fish)', 1, 'Gamer and yankii favorite.', '雑魚はすっこんでろ。', 'Small fry, stay out of it.', 4, ['zako', 'ざこ', 'ザコ']],
    ['イタい', 'cringe (lit. painful)', 0, 'Youth. Painful to watch.', 'そのダンス、イタすぎる。', 'That dance is way too cringe.', 5, ['itai', 'いたい', '痛い']],
    ['ありえない', 'unbelievable, no way', 0, 'Universal. Shortened: ありえん.', 'その料理ありえない。', 'That cooking is unbelievable.', 5, ['arienai', 'ありえん', 'arien']],
    ['草', 'lol (lit. grass)', 0, 'Internet. From www.', 'お前のフォロワー数、草。', 'Your follower count, lol.', 6, ['kusa', 'w', 'www']],
    ['貧乏', 'poor, broke', 0, 'Universal.', '貧乏すぎて夢も買えない。', 'Too broke to even buy dreams.', 6, ['binbou', 'binbo', 'びんぼう']],
    ['調子に乗るな', 'do not get cocky', 1, 'Fight-starter classic.', '調子に乗るな、雑魚。', 'Do not get cocky, small fry.', 7, ['choushi ni noru na', 'chōshi', 'chooshi', 'ちょうしにのるな', '調子乗んな']],
    ['ガチ', 'serious, hardcore', 0, 'Youth. "ガチで" = for real.', 'ガチでセンスない。', 'For real no taste.', 7, ['gachi', 'がち']],
    ['ババア', 'old hag', 2, 'Vulgar. Only for the boss who started it.', 'うるせえ、ババア。', 'Shut it, old hag.', 8, ['babaa', 'ばばあ']],
    ['うるせえ', 'shut up / you are loud', 1, 'Rough form of うるさい.', 'うるせえ、スマホの使い方覚えろ。', 'Shut up, learn how to use a smartphone.', 8, ['urusee', 'うるさい', 'urusai']]
  ]
};

TT.LINES = {
  es: [
    ['¿Eso es todo lo que tienes?', 'Is that all you\'ve got?'],
    ['Hablas como turista perdido, güey.', 'You talk like a lost tourist, dude.'],
    ['Mi abuela insulta mejor que tú.', 'My grandma insults better than you.'],
    ['Qué oso, hasta el público se durmió.', 'How embarrassing, even the crowd fell asleep.'],
    ['Ni con diccionario me haces daño.', 'Not even with a dictionary can you hurt me.'],
    ['Tu acento me da risa.', 'Your accent makes me laugh.'],
    ['Vete a casa, aquí no hay chamba para ti.', 'Go home, there\'s no work for you here.'],
    ['Eres más chafa que un reloj de mercado.', 'You\'re cheaper than a flea-market watch.'],
    ['Ándale, inténtalo otra vez, menso.', 'Go on, try again, dummy.'],
    ['Te falta calle, te falta todo.', 'You lack street smarts, you lack everything.'],
    ['No mames, ¿eso fue un insulto?', 'No way, was that supposed to be an insult?'],
    ['Con esa lengua no asustas ni a una paloma.', 'With that tongue you couldn\'t scare a pigeon.']
  ],
  fr: [
    ['C\'est tout ce que t\'as ?', 'Is that all you\'ve got?'],
    ['Tu parles comme un touriste perdu.', 'You talk like a lost tourist.'],
    ['Ma grand-mère clashe mieux que toi.', 'My grandma roasts better than you.'],
    ['La honte, même le public s\'endort.', 'Embarrassing, even the crowd is falling asleep.'],
    ['Même avec un dico, tu me fais pas mal.', 'Even with a dictionary you can\'t hurt me.'],
    ['Ton accent me fait rire.', 'Your accent makes me laugh.'],
    ['Rentre chez toi, y\'a rien pour toi ici.', 'Go home, there\'s nothing for you here.'],
    ['T\'es plus nul qu\'une baguette d\'hier.', 'You\'re lamer than yesterday\'s baguette.'],
    ['Vas-y, réessaie, bouffon.', 'Go on, try again, clown.'],
    ['T\'as zéro répartie, mec.', 'You\'ve got zero comebacks, man.'],
    ['Sérieux ? C\'était censé être une insulte ?', 'Seriously? Was that supposed to be an insult?'],
    ['Avec ta langue, tu fais même pas peur à un pigeon.', 'With that tongue you couldn\'t scare a pigeon.']
  ],
  de: [
    ['Ist das alles, was du drauf hast?', 'Is that all you\'ve got?'],
    ['Du redest wie ein verlorener Tourist.', 'You talk like a lost tourist.'],
    ['Meine Oma disst besser als du.', 'My grandma disses better than you.'],
    ['Wie peinlich, sogar das Publikum schläft ein.', 'How embarrassing, even the crowd is falling asleep.'],
    ['Nicht mal mit Wörterbuch tust du mir weh.', 'Not even with a dictionary can you hurt me.'],
    ['Dein Akzent bringt mich zum Lachen.', 'Your accent makes me laugh.'],
    ['Geh nach Hause, hier gibt\'s nichts für dich.', 'Go home, there\'s nothing for you here.'],
    ['Du bist lahmer als ein Montagmorgen.', 'You\'re lamer than a Monday morning.'],
    ['Na los, versuch\'s nochmal, du Lauch.', 'Come on, try again, you leek.'],
    ['Du hast null Konter, Alter.', 'You\'ve got zero comebacks, dude.'],
    ['Ernsthaft? Sollte das eine Beleidigung sein?', 'Seriously? Was that supposed to be an insult?'],
    ['Mit der Zunge erschreckst du nicht mal eine Taube.', 'With that tongue you couldn\'t scare a pigeon.']
  ],
  it: [
    ['Tutto qui?', 'Is that all?'],
    ['Parli come un turista perso.', 'You talk like a lost tourist.'],
    ['Mia nonna insulta meglio di te.', 'My grandma insults better than you.'],
    ['Che figura, perfino il pubblico si addormenta.', 'How embarrassing, even the crowd is falling asleep.'],
    ['Nemmeno col dizionario mi fai male.', 'Not even with a dictionary can you hurt me.'],
    ['Il tuo accento mi fa ridere.', 'Your accent makes me laugh.'],
    ['Torna a casa, qui non c\'è niente per te.', 'Go home, there\'s nothing for you here.'],
    ['Sei più moscio di una pasta scotta.', 'You\'re limper than overcooked pasta.'],
    ['Dai, riprova, scemo.', 'Come on, try again, dummy.'],
    ['Hai zero risposte, bello.', 'You\'ve got zero comebacks, pretty boy.'],
    ['Sul serio? Doveva essere un insulto?', 'Seriously? Was that supposed to be an insult?'],
    ['Con quella lingua non spaventi nemmeno un piccione.', 'With that tongue you couldn\'t scare a pigeon.']
  ],
  pt: [
    ['Só isso?', 'That\'s it?'],
    ['Você fala igual turista perdido.', 'You talk like a lost tourist.'],
    ['Minha avó xinga melhor que você.', 'My grandma cusses better than you.'],
    ['Que mico, até a plateia dormiu.', 'How embarrassing, even the crowd fell asleep.'],
    ['Nem com dicionário você me machuca.', 'Not even with a dictionary can you hurt me.'],
    ['Teu sotaque me faz rir.', 'Your accent makes me laugh.'],
    ['Vai pra casa, aqui não tem nada pra você.', 'Go home, there\'s nothing for you here.'],
    ['Você é mais sem graça que chuchu.', 'You\'re blander than a chayote.'],
    ['Vai, tenta de novo, mané.', 'Go on, try again, dork.'],
    ['Você não tem resposta nenhuma, cara.', 'You\'ve got no comebacks at all, dude.'],
    ['Sério? Isso era pra ser um insulto?', 'Seriously? Was that supposed to be an insult?'],
    ['Com essa língua você não assusta nem pombo.', 'With that tongue you couldn\'t scare a pigeon.']
  ],
  ja: [
    ['それだけ？', 'That\'s it?', 'Sore dake?'],
    ['迷子の観光客みたいな話し方だな。', 'You talk like a lost tourist.', 'Maigo no kankōkyaku mitai na hanashikata da na.'],
    ['うちのばあちゃんの方が口悪いぞ。', 'My grandma has a fouler mouth than you.', 'Uchi no baachan no hō ga kuchi warui zo.'],
    ['恥ずかしい、客まで寝てるじゃん。', 'Embarrassing, even the crowd is asleep.', 'Hazukashii, kyaku made neteru jan.'],
    ['辞書使っても全然効かねえよ。', 'Even with a dictionary it doesn\'t hurt at all.', 'Jisho tsukatte mo zenzen kikanee yo.'],
    ['お前の発音、草。', 'Your pronunciation, lol.', 'Omae no hatsuon, kusa.'],
    ['帰れよ、ここにお前の居場所はない。', 'Go home, there\'s no place for you here.', 'Kaere yo, koko ni omae no ibasho wa nai.'],
    ['お前、月曜の朝よりだるいわ。', 'You\'re more of a drag than Monday morning.', 'Omae, getsuyō no asa yori darui wa.'],
    ['ほら、もう一回やってみろ、雑魚。', 'Come on, try again, small fry.', 'Hora, mō ikkai yatte miro, zako.'],
    ['返しがゼロだな。', 'Zero comebacks, huh.', 'Kaeshi ga zero da na.'],
    ['マジで？今の悪口のつもり？', 'Seriously? Was that supposed to be an insult?', 'Maji de? Ima no warukuchi no tsumori?'],
    ['その口じゃハトも逃げないぞ。', 'With that mouth not even a pigeon would run.', 'Sono kuchi ja hato mo nigenai zo.']
  ]
};

/* Sore-spot vocabulary: stems matched against normalized words (prefix match for stems of 4+ letters). */
TT.TOPICS = {
  fashion: { en: 'their clothes', es: 'ropa outfit zapat camis pantal calcet moda vist chancl sandal gorra', fr: 'fringue vetement sape chaussure chemise pantalon chaussette mode tenue look sandale', de: 'klamott kleid outfit schuh hemd hose socke mode sandal style jacke', it: 'vestit scarp camicia pantalon calz moda outfit sandal look giacca', pt: 'roupa look sapato camis calca meia moda chinelo sandalia tenis', ja: '服 ファッション 靴 靴下 fuku kutsu fasshon' },
  singing: { en: 'their singing', es: 'cant voz cancion karaoke desafin notas', fr: 'chant voix karaoke faux note micro', de: 'sing stimme karaoke schief lied', it: 'cant voce karaoke stonat canzon', pt: 'cant voz karaoke desafin musica', ja: '歌 声 カラオケ 音痴 uta koe karaoke onchi' },
  car: { en: 'their car', es: 'carro coche auto nave manej conduc llanta motor', fr: 'voiture caisse bagnole conduire conduis moteur pneu', de: 'auto karre wagen fahr motor reifen kiste', it: 'macchina auto guid motore gomme', pt: 'carro carroca dirig motor pneu possante', ja: '車 運転 kuruma unten' },
  cooking: { en: 'their cooking', es: 'cocin comida sabor quemad recet chef tacos sopa huevo', fr: 'cuisine bouffe plat gout brul recette chef', de: 'koch essen gericht geschmack verbrannt rezept kuche chef', it: 'cucin cibo piatto sapore bruciat ricetta chef pasta', pt: 'cozinh comida prato sabor queimad receita chef tempero miojo', ja: '料理 飯 味 焦げ ryouri ryori meshi aji' },
  hair: { en: 'their hair', es: 'pelo cabell corte peinad calv greñ fade cabeza', fr: 'cheveu coupe coiffure chauve tignasse frange crane', de: 'haar frisur glatze schnitt kopf matte', it: 'capell taglio pettinatura pelat testa ciuff', pt: 'cabel corte careca penteado cabeca franja', ja: '髪 ハゲ 頭 kami hage atama' },
  dancing: { en: 'their dancing', es: 'bail pasos ritmo perreo pista', fr: 'dans chore piste rythme', de: 'tanz schritt rhythmus', it: 'ball passi ritmo pista', pt: 'danc passinho ritmo rebol pista', ja: 'ダンス 踊 dansu odori' },
  money: { en: 'their money', es: 'lana diner plata pobre quebrad pagar cripto varo feria deuda cartera', fr: 'thune fric argent pauvre fauche payer crypto dette ble', de: 'kohle geld knete pleite zahl krypto schulden', it: 'soldi grana pover pagar cripto debit squattrinat euro', pt: 'grana dinheiro pobre liso quebrad pagar cripto divida bufunfa', ja: '金 貧乏 借金 okane kane binbou binbo' },
  tech: { en: 'their phone and tech skills', es: 'telefon celular internet wifi app compu pantalla mensaj', fr: 'telephone portable internet wifi appli ordi ecran', de: 'handy telefon internet wlan wifi app computer bildschirm tastenhandy', it: 'telefon cellulare internet wifi app computer schermo', pt: 'celular telefone internet wifi app computador tela zap', ja: 'スマホ 携帯 ネット アプリ パソコン sumaho keitai netto' },
  fame: { en: 'their fame and followers', es: 'seguidor likes famos influencer views fans vistas viral', fr: 'abonne likes celebre influenceu vues fans viral star', de: 'follower likes beruhmt influencer views fans viral klicks', it: 'follower like famos influencer visual fan viral', pt: 'seguidor likes famos influencer views fas viral curtida', ja: 'フォロワー いいね 有名 バズ forowa yuumei bazu' }
};

/* Function words that betray which language a line is written in. */
TT.STOP = {
  en: 'the you your youre you\'re is are so that my like and with this what was it its of to in at dont can\'t cant even have just look looks',
  es: 'el la los las un una de que y en es eres tu te tus mi con por para no mas como muy pero tan ni se lo le su sus yo que hasta ya esta estas bien al del son hay',
  fr: 'le la les un une de des que et en est es tu te ton ta tes mon ma avec pour pas plus comme tres mais si ne je c\'est t\'es meme qui du au sur toi',
  de: 'der die das ein eine und ist bist du dich dein deine mein mit fur nicht so wie aber sehr noch auch ich zu von den dem nur sogar als hast',
  it: 'il lo la i gli le un una di che e sei tu ti tuo tua mio con per non piu come molto ma anche io da del della hai sono al',
  pt: 'o a os as um uma de que e voce vc teu tua seu sua meu com pra para nao mais como muito mas tao nem eu do da ta te ate',
  ja: 'omae no wa ga wo o ni de maji desu da yo ne sugite sugiru zo na kono sono'
};

/* The ladder. Portrait keys drive the SVG face generator in game.js. */
TT.OPP = [
  { id: 'static', name: 'Lil\' Static', title: 'Laundromat lurker', venue: 'Suds & Duds Laundromat, 2 a.m.', topic: 'fashion', ego: 70, purse: 40, req: 1,
    persona: 'a sleepy 19-year-old in socks with sandals who thinks he is a fashion icon; mumbles, easily flustered',
    face: { skin: '#c98d5f', hair: 'mohawk', hc: '#ff4fa3', acc: 'hoops', shirt: '#38b6ff', brow: 0 } },
  { id: 'volume', name: 'Auntie Volume', title: 'Karaoke tyrant', venue: 'Mic Drop Karaoke, Thursday night', topic: 'singing', ego: 90, purse: 60, req: 1,
    persona: 'a loud aunt who hogs the karaoke mic and cannot hit a single note; dramatic, theatrical, calls everyone sweetie',
    face: { skin: '#8d5a3b', hair: 'bun', hc: '#2b1a12', acc: 'glasses', shirt: '#ffcc00', brow: 1 } },
  { id: 'turbo', name: 'Turbo Kev', title: 'Car guy, no car', venue: 'Route 9 bus stop', topic: 'car', ego: 110, purse: 90, req: 2,
    persona: 'a guy who talks nonstop about horsepower while waiting for the bus; overconfident, uses fake racing jargon',
    face: { skin: '#f1c7a5', hair: 'cap', hc: '#d8322a', acc: 'shades', shirt: '#222222', brow: 2 } },
  { id: 'brule', name: 'Chef Brûlé', title: 'Food truck menace', venue: 'The Burnt Ends food truck', topic: 'cooking', ego: 130, purse: 130, req: 3,
    persona: 'a food-truck chef whose signature dish is charcoal; arrogant about cuisine, insults your palate',
    face: { skin: '#e2a77f', hair: 'chef', hc: '#ffffff', acc: 'mustache', shirt: '#ffffff', brow: 2 } },
  { id: 'fade', name: 'Fade Master Mo', title: 'Barbershop philosopher', venue: 'Clean Cuts Barbershop', topic: 'hair', ego: 150, purse: 180, req: 4,
    persona: 'a barber with the worst haircut in the shop; smooth talker, gives life advice nobody asked for',
    face: { skin: '#5b3a26', hair: 'flattop', hc: '#111111', acc: 'chain', shirt: '#0b7a4b', brow: 1 } },
  { id: 'tumble', name: 'DJ Tumble', title: 'Rooftop party starter', venue: 'Skyline rooftop party', topic: 'dancing', ego: 175, purse: 240, req: 5,
    persona: 'a DJ who insists on dancing in front of the decks and keeps falling over; hype-man energy, shouts a lot',
    face: { skin: '#b07a52', hair: 'afro', hc: '#3a2416', acc: 'headphones', shirt: '#8a2be2', brow: 0 } },
  { id: 'cass', name: 'Crypto Cass', title: 'Co-working tycoon', venue: 'HustleHive co-working loft', topic: 'money', ego: 200, purse: 320, req: 6,
    persona: 'a hustle-culture founder who lost everything on a potato-themed coin; smug, speaks in buzzwords',
    face: { skin: '#f3d0b5', hair: 'slick', hc: '#e8c547', acc: 'airpods', shirt: '#111111', brow: 2 } },
  { id: 'venom', name: 'Grandma Venom', title: 'Retired roast champion', venue: 'Lucky 7 Bingo Hall', topic: 'tech', ego: 230, purse: 420, req: 7,
    persona: 'an 82-year-old ex-roast champion with a flip phone and a terrifying memory; sweet voice, savage words',
    face: { skin: '#e8b897', hair: 'perm', hc: '#d9d9e6', acc: 'pearls', shirt: '#b5121b', brow: 3 } },
  { id: 'vex', name: 'Velvet Vex', title: 'Late-night TV darling', venue: 'Studio 3, live on air', topic: 'fame', ego: 260, purse: 550, req: 8,
    persona: 'a talk-show influencer whose followers are 90 percent bots; glossy, condescending, camera-aware',
    face: { skin: '#a8714c', hair: 'long', hc: '#1a0f0a', acc: 'star', shirt: '#ff4fa3', brow: 3 } },
  { id: 'mother', name: 'Mother Tongue', title: 'Owner of every word', venue: 'The Penthouse', topic: 'all', ego: 300, purse: 800, req: 9,
    persona: 'the final boss, a regal native speaker who corrects your grammar mid-insult; cold, witty, untouchable',
    face: { skin: '#7a4a2e', hair: 'crown', hc: '#111111', acc: 'monocle', shirt: '#111111', brow: 3 } }
];

TT.RANKS = ['Mumbler', 'Heckler', 'Lip Flapper', 'Sharp Tongue', 'Menace', 'Certified Hater', 'Verbal Arsonist', 'Ego Mortician', 'Roast Lord', 'Mother Tongue Slayer'];

TT.ITEMS = [
  { id: 'hype', name: 'Hype Man', price: 60, kind: 'use', desc: 'Your next roast hits 1.6 times as hard. He yells "OHHH" behind you.' },
  { id: 'decoder', name: 'Decoder Ring', price: 30, kind: 'use', desc: 'Reveals the true meaning of the next comeback before you parry.' },
  { id: 'ghost', name: 'Ghostwriter', price: 45, kind: 'use', desc: 'Slips you a template aimed at their sore spot. Fill in the blanks.' },
  { id: 'thick', name: 'Thick Skin', price: 50, kind: 'use', desc: 'The next comeback does half damage, parried or not.' },
  { id: 'wind', name: 'Second Wind', price: 90, kind: 'use', desc: 'Restore 35 ego mid-battle. Once per fight.' }
];

TT.TAPES = [
  { id: 'yellow', name: 'Caution yellow', c: '#ffe14d', price: 0 },
  { id: 'pink', name: 'Bubblegum', c: '#ff7ac6', price: 150 },
  { id: 'cyan', name: 'Pool cyan', c: '#5fe0ff', price: 150 },
  { id: 'lime', name: 'Acid lime', c: '#b6ff3b', price: 220 },
  { id: 'silver', name: 'Gaffer silver', c: '#d9d9d9', price: 400 },
  { id: 'gold', name: 'Champion gold', c: '#f2b632', price: 900 }
];

TT.TITLES = [
  { id: 'none', name: 'No title', price: 0 },
  { id: 'goblin', name: 'Grammar Goblin', price: 250 },
  { id: 'menace', name: 'Certified Menace', price: 300 },
  { id: 'twister', name: 'Tongue Twister', price: 400 },
  { id: 'poly', name: 'Polyglot Problem', price: 600 },
  { id: 'landlord', name: 'Rent-Free Landlord', price: 1000 }
];

TT.ACH = [
  { id: 'first', name: 'First blood', desc: 'Win your first battle.' },
  { id: 'untouch', name: 'Untouchable', desc: 'Win while keeping 90% of your ego.' },
  { id: 'parry5', name: 'Parry god', desc: 'Parry 5 comebacks in a row.' },
  { id: 'crit3', name: 'Critical mass', desc: 'Land 3 criticals in one battle.' },
  { id: 'bi', name: 'Bilingual menace', desc: 'Win battles in 2 languages.' },
  { id: 'poly', name: 'Polyglot hater', desc: 'Win battles in all 6 languages.' },
  { id: 'boss', name: 'Penthouse', desc: 'Beat Mother Tongue.' },
  { id: 'book50', name: 'Burn Book', desc: 'Collect 50 slang terms.' },
  { id: 'rich', name: 'Clout chaser', desc: 'Hold 1,000 clout at once.' },
  { id: 'clean', name: 'Clean mouth', desc: 'Score 9+ grammar on a roast.' },
  { id: 'spot', name: 'Pressure point', desc: 'Hit the sore spot 10 times.' }
];
