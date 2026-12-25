// Every word and fact on the homepage lives here.
//
// It is read in three places, so there is only one thing to edit:
//   1. vite.config.js renders it into index.html at build time (SEO, no-JS, no-WebGL)
//   2. the page uses it for Woulder's lines and the offline chat
//   3. `npm run chat:knowledge` copies it into the chat function's prompt
//
// In Woulder's lines, *stars* mark a name to highlight. `asks` are the questions offered
// under the chat box, with the answer Woulder gives when the live chat is not available;
// `about` is the answer to "what is it?", and `facts` is everything the chat may draw on.

export const person = {
  name: 'Zhixuan Xiao',
  short: 'Xiao',
  tagline: 'Games, oceans, and small things you can hold.',
  bio: 'I make games, pieces for the browser, and objects cast in resin. The same paper boat keeps turning up in them.',
  email: 'xiaozhixuan2000@gmail.com',
  github: 'https://github.com/Underwater008',
};

// From the Uncredited manifesto. Also the text the world is written in while you chat.
export const quote = {
  text: 'Play is the only honest answer: to enter what others have left, change it by carrying it, and leave it changed for someone else.',
  source: 'Uncredited, 2026',
};

export const manifesto = [
  'This begins with the death of the solitary author. Before my name, there were parents, teachers, rivals, tools, roads, images, strangers: every hand that left something behind for me to carry. I did not make this alone. I was made through contact.',
  'We pretend the work begins at the signature. It never does.',
  'For humans, repetition is a form of keeping. We sing the song again to keep the dead alive. We trace the master\'s line to keep their hand in ours.',
  quote.text,
];

// The seven blocks, in the order they come out of the boat.
export const works = [
  {
    id: 'uncredited',
    title: 'Uncredited',
    year: '2026',
    kind: 'Real-time ocean and manifesto',
    role: 'three.js, FFT and JONSWAP waves',
    line: 'A whole ocean! Xiao drew this sea in VR in 2021, built it again in Blender in 2023, and again for the browser in 2026. It comes with a manifesto about who really makes things.',
    links: [
      { label: 'Sail it', href: '/uncredited/' },
      { label: 'Read the manifesto', href: '/uncredited/presentation/' },
    ],
    alt: 'A glowing paper boat crossing a dark, realistic ocean at night.',
    about: 'A sea you can sail, in your browser, with a small glowing boat on it. It comes with a manifesto: nobody makes anything alone. When the credits roll, you can add your own name.',
    aliases: ['uncredited', 'sail', 'sail the boat', 'ocean', 'sea', 'water', 'waves', 'manifesto', 'credits', 'fft', 'jonswap'],
    asks: [
      { q: 'How did Xiao make the sea?', a: 'By hand first, in VR, in 2021. Then in Blender. In 2026 it became arithmetic: a great many waves, added up again for every frame.' },
      { q: 'What is the manifesto about?', a: 'That nobody makes anything alone. Parents, teachers, tools, strangers, all of them are in the work. You can add your own name to its credits.' },
    ],
    facts:
      'Uncredited (2026) is a real-time browser ocean with a glowing paper boat, plus a manifesto. The same sea was first drawn in Quill (VR) in 2021, rebuilt procedurally in Blender in 2023, and made more realistic for the browser in 2026 with FFT, the JONSWAP spectrum and subsurface scattering. The manifesto argues that no work has a single author: "I did not make this alone. I was made through contact." When the credits roll in the piece, visitors can add their own name if they think they influenced Xiao.',
  },
  {
    id: 'junk',
    title: 'JUNK Consortium',
    year: '2026',
    kind: 'Website for a world-building network',
    role: 'Design and build, commissioned',
    line: 'It\'s a little planet. A class assignment that never asked for a website got one anyway. Then Alex McDowell asked for the real thing: one place where every *JUNK* school can publish its worlds.',
    links: [
      { label: 'Visit planetjunk.world', href: 'https://planetjunk.world' },
      { label: 'How it happened', href: '/junk-presentation/' },
    ],
    alt: 'The JUNK Consortium homepage: heavy black lettering beside a globe marked with member universities.',
    about: 'A website shaped like a planet, for a network of universities that build imaginary worlds. Xiao designed it, built it, and gave it an editor so every school can publish by itself.',
    aliases: ['junk', 'university', 'universities', 'schools', 'planetjunk', 'planet junk', 'consortium', 'alex mcdowell', 'mcdowell', 'globe', 'world building', 'worldbuilding', 'website', 'cms', 'editor'],
    asks: [
      { q: 'How did a class project become this?', a: 'The assignment never asked for a website. Xiao built one anyway, an archipelago where every student was an island. Alex McDowell saw it and asked for one for the whole consortium.' },
      { q: 'What\'s special about it?', a: 'It has its own editor, built from blocks, like Notion. Anyone in the network can write a page and publish it without calling a developer.' },
    ],
    facts:
      'JUNK Consortium (planetjunk.world, 2026) is a commissioned website for a world-building network of universities including USC, Purdue, UBC, Miami, Nebraska and UEC. It began in Fall 2025 as Xiao\'s IML 575 final at USC: the assignment did not require a website, but Xiao built one, an interactive archipelago where each lab member was an island. Alex McDowell then asked Xiao to design the site for the whole consortium. Xiao built a Notion-like block editor into it, so any member can write and publish a project page without a developer.',
  },
  {
    id: 'masterworks',
    title: 'Masterworks of Horror',
    year: '2026',
    kind: 'Foil cards and packs, start to finish',
    role: 'Foil masks, packaging, production, with Anthony Alvarez',
    line: 'Ooh, shiny. Foil cards from a horror card game. Xiao built an AI pipeline to cut the foil masks, then spent three weeks on WeChat with the factory. Three thousand packs came back in cardboard boxes.',
    links: [{ label: 'Read the production story', href: '/moh-presentations/' }],
    alt: 'Stacks of holographic foil cards spread across a wooden table.',
    about: 'Foil cards and booster packs for Anthony Alvarez\'s horror card game. Xiao did everything between the paintings and the cardboard boxes: foil masks, print files, factory, bags, shipping.',
    aliases: ['masterworks', 'masterworks of horror', 'moh', 'horror', 'cards', 'card', 'foil', 'anthony', 'alvarez', 'factory', 'packs', 'lovecraft', 'poe'],
    asks: [
      { q: 'How do you make a foil card?', a: 'You tell the printer where the light should catch. That\'s a mask. Xiao built a chain of AI tools that turned more than seventy paintings into masks, then made the print files.' },
      { q: 'How long did it take?', a: 'About three weeks of messages to the factory, mostly at night, on WeChat.' },
    ],
    facts:
      'Masterworks of Horror (2026) is a physical run of holographic foil cards and booster packs for Anthony Alvarez\'s horror card game. Xiao handled every step of the new physical packs: an AI node pipeline that turned 70+ source artworks into foil masks, print-ready files, sourcing a factory through Taobao and 1688, bag design, payment and shipping. It took about three weeks of nightly WeChat messages, and roughly 5,000 cards, 3,000 of them in sealed packs, came back.',
  },
  {
    id: 'stellarune',
    title: 'Stellarune',
    year: '2022–2024',
    kind: 'Action strategy game, Unreal Engine 5',
    role: 'Director and lead programmer, team of 15',
    line: 'This is where I\'m from! You roll dice to cast spells, and you carve your own runes into the faces. Xiao directed a team of fifteen and took *Stellarune* to GDC, Play NYC and Gamescom Asia.',
    links: [{ label: 'See the game', href: '/stellarune.html' }],
    alt: 'Stellarune gameplay: a masked mage casting spells across a glowing stone grid.',
    about: 'The game I come from. You roll dice to cast spells, on a grid, in real time, and you win new rune faces from your enemies. I was one of the enemies.',
    aliases: ['stellarune', 'the game', 'stella', 'dice', 'die', 'rune', 'runes', 'mage', 'unreal', 'ue5', 'mergician', 'gdc', 'gamescom', 'play nyc', 'woulder game'],
    asks: [
      { q: 'What did Xiao do on it?', a: 'Directed it, ran the production, led the programming, and did technical and concept art. There were fifteen people on the team.' },
      { q: 'Are you really in the game?', a: 'I am the tutorial. I stand there and get hit so you can learn. Then we become friends. It\'s a good job.' },
    ],
    facts:
      'Stellarune (2022 to 2024) is an action strategy game made in Unreal Engine 5 by Mergician Productions. Players roll dice to cast spells in real-time, grid-based combat, and customise their dice with rune faces won from enemies. Classes include Aether (neutral), Ignist (fire) and Tempest (lightning). Xiao was director, project manager, lead programmer, technical artist and concept artist on a team of 15 (core: Zhixuan Xiao, Harith Reef Liew, Eric Ni, Kirby Neo, May Li). It was shown at GDC, Play NYC and Gamescom Asia in 2023. Woulder, the stone golem guiding visitors on this site, is the tutorial character from Stellarune and the first enemy Xiao designed for it.',
  },
  {
    id: 'fu',
    title: 'Fu 福',
    year: '2026',
    kind: 'Eighteen blessings in resin',
    role: 'Resin, gold, NFC, Bitcoin',
    line: 'Careful, there\'s a wish in this one. There are eighteen of them, each with a chip inside. Tap one with your phone, write a wish, and it stays sealed until you open it and pass it on.',
    links: [
      { label: 'Open the envelope', href: '/fu/' },
      { label: 'See the pieces', href: '/fu-presentation/' },
    ],
    alt: 'Red resin tiles with brushed gold characters for blessing, held up like New Year decorations.',
    about: 'Eighteen pieces of resin, each with a 福 written by hand, some gold, and a chip inside. It works like a red envelope: tap it, write a wish, seal it, pass it on.',
    aliases: ['fu', '福', 'wish', 'wishes', 'blessing', 'red envelope', 'hongbao', 'new year', 'bitcoin', 'btc', 'nfc', 'resin', 'gacha'],
    asks: [
      { q: 'What happens when I tap one?', a: 'Your phone opens a page and you write a wish. The wish becomes the key. Only someone who knows it can open that piece again.' },
      { q: 'Is there really Bitcoin inside?', a: 'Every piece has its own wallet, and the key is sealed in the resin. To spend it you would have to break it. Think about that for a while. I did.' },
    ],
    facts:
      'Fu 福 (2026) is a set of eighteen resin pieces with handwritten 福 (blessing) characters, gold, and an NFC chip sealed inside. Each works like a red envelope that can be passed on: tap it with a phone, write a wish, and the wish itself becomes the password that unseals it. Every piece also has its own Bitcoin wallet; the private key is sealed in the resin, so the only way to reach it is to break the piece. Four of the pieces are gold and unlock extra fortune draws in a companion web game.',
  },
  {
    id: 'erose',
    title: 'Eternal Love',
    year: '2023',
    kind: 'A paper rose that holds its own code',
    role: 'Ink, origami paper, Python, resin, NFC',
    line: 'A paper rose. Look at the petals: that\'s Python, written out by hand, and the program draws a rose. So it\'s a rose folded out of a rose. I think about this one a lot.',
    links: [{ label: 'Open eRose', href: '/erose/erose.html' }],
    alt: 'An origami rose covered in handwritten code, cast inside a clear resin cube.',
    about: 'A rose folded from a page of handwritten Python. The code draws a rose. Xiao sealed it in clear resin, with a chip inside that opens the rose in your browser.',
    aliases: ['eternal love', 'petal', 'petals', 'erose', 'e-rose', 'rose', 'flower', 'origami', 'python', 'paper rose', 'love'],
    asks: [
      { q: 'What does the code do?', a: 'It draws a rose. A small Python program, turning slowly in three dimensions. Xiao wrote it out on paper, then folded the paper into a rose.' },
      { q: 'What\'s under the seal?', a: 'A chip. Tap it with your phone and a rose opens in the browser. It moves with the music.' },
    ],
    facts:
      'Eternal Love, also called eRose (2023), is an origami rose folded from paper covered in handwritten Python, the code of a small program that draws a rotating 3D rose. It is cast in a clear resin cube with an NFC chip hidden under Xiao\'s seal; tapping it opens eRose, a browser piece with a rose that reacts to music.',
  },
  {
    id: 'udream',
    title: 'Unattainable Dream',
    year: '2021–2023',
    kind: 'A paper boat, kept',
    role: 'Paper, ink, resin, NFC, VR animation',
    line: 'That\'s everything in the boat. Except the boat. It\'s covered in handwritten equations, and Xiao has been making this same little boat since 2021.',
    links: [{ label: 'Open UDream', href: '/udream/udream.html' }],
    alt: 'A paper boat covered in handwritten equations, cast inside a long block of clear resin.',
    about: 'A paper boat covered in handwritten equations, sealed in resin. It first sailed in 2021, in a VR animation called Drifter. Then in Blender. Then in *Uncredited*. It gets around.',
    aliases: ['unattainable dream', 'udream', 'u-dream', 'dream', 'boat', 'paper boat', 'drifter', 'heart', 'quill', 'vr'],
    asks: [
      { q: 'When did the boat first sail?', a: 'In 2021, in a VR animation called Drifter: a small boat, a red heart, and red threads coming down from the sky.' },
      { q: 'Why a paper boat?', a: 'I asked once. Xiao folded another one instead of answering.' },
    ],
    facts:
      'Unattainable Dream, also called UDream (2021 to 2023), is a paper boat covered in handwritten equations and cast in a long block of clear resin, with an NFC chip under Xiao\'s seal. Tapping it opens UDream, which plays Drifter, a VR animation made in Quill and Gravity Sketch in 2021: a small boat, a red heart, and red threads falling from the sky. The boat returned in Blender in 2023 and again in Uncredited in 2026.',
  },
];

// Everything else, listed in the end credits.
export const archive = [
  {
    group: 'Games',
    items: [
      { title: 'C:yber C:ipher', year: '2023', note: 'Award-winning 2.5D action game from Global Game Jam 2023. You are a computer bug dodging firewalls to corrupt the user\'s files.', aliases: ['cyber cipher', 'c:yber c:ipher', 'ggj', 'global game jam', 'bug'] },
      { title: 'High Noon at Blackmeadow', year: '2022', note: 'A competitive board game for four that puts a western duel on the table, testing reflexes as well as planning.', aliases: ['high noon', 'blackmeadow', 'board game', 'western'] },
      { title: 'Idyllia', note: 'A short tile puzzle game for Windows and macOS. Your garden grows with every puzzle, and it is greedy for life.', aliases: ['idyllia', 'garden', 'puzzle'] },
      { title: 'Roomba OUT!', note: 'You play a Shiba Inu guiding a Roomba out of the house. The Roomba can only turn right.', aliases: ['roomba', 'shiba', 'dog'] },
      { title: 'One More Floor', note: 'Horror survival. You are a child fighting your way out of a dark building full of creatures.', aliases: ['one more floor', 'survival'] },
      { title: 'Godzilla Simulator', note: 'Search and rescue after the attack. You are a volunteer uncovering survivors\' memories.', aliases: ['godzilla'] },
      { title: 'Antiquity\'s Locus', note: 'A narrative game about being out in a small American town during the AIDS crisis.', aliases: ['antiquity', 'locus', 'lgbtq', 'narrative'] },
      { title: 'Free Fall 2', note: 'Take a breath, go for a walk, free fall. A game about feeling free.', aliases: ['free fall', 'freefall', 'relax'] },
      { title: 'SayHelp', note: 'A philosophical narrative game set in a pine wood where two Philosophers once lived.', aliases: ['sayhelp', 'say help', 'philosophers'] },
      { title: 'Wheelchair Simulation VR', note: 'A VR simulation of getting around in a wheelchair, made to build empathy.', aliases: ['wheelchair', 'accessibility'] },
    ],
  },
  {
    group: 'Tools and technical art',
    items: [
      { title: 'Dice Face Generator', year: '2022', note: 'A Python tool for Maya, with a PyQt interface, that turns 2D images into 3D dice faces for Stellarune.', aliases: ['dice face', 'maya', 'pyqt', 'pipeline'] },
      { title: 'Dice Animation State Machine', year: '2022', note: 'An Unreal Animation Blueprint that rolls a die to any face, or keeps it tumbling.', aliases: ['state machine', 'animation blueprint'] },
      { title: 'Dynamic Niagara VFX', year: '2023', note: 'A particle system whose shape and colour can be driven live from any Blueprint.', aliases: ['niagara', 'vfx', 'particles'] },
      { title: 'Rig and Procedural Animation', year: '2023', note: 'A Blender-rigged character walking in Unity with inverse kinematics, no keyframes.', aliases: ['rig', 'rigging', 'procedural animation', 'inverse kinematics', 'ik', 'unity'] },
      { title: 'Fireworks', year: '2023', note: 'A Niagara fireworks system. There is also a version for the browser, made of text.', href: '/fireworks.html', aliases: ['fireworks', 'ascii'] },
      { title: 'ProcGen Crystals', year: '2023', note: 'Crystals grown procedurally in Unreal Engine.', aliases: ['crystals', 'procgen'] },
      { title: 'Text-Image Converter', year: '2023', note: 'A Python utility that turns text into images and back again.', aliases: ['text image', 'converter'] },
    ],
  },
  {
    group: 'Pictures and experiments',
    items: [
      { title: 'Drifter', year: '2021', note: 'A VR animation drawn in Gravity Sketch and Quill. The first time the paper boat went to sea.', aliases: ['drifter', 'gravity sketch'] },
      { title: 'Ocean', year: '2023', note: 'A Blender environment about being underwater.', aliases: ['blender', 'underwater'] },
      { title: 'Untitled', year: '2023', note: 'An experiment with form and space in Blender.', aliases: ['untitled'] },
      { title: 'Sketch 210413', year: '2023', note: 'An interactive sketch for the browser.', aliases: ['sketch'] },
      { title: 'Skull on Red Cloth', year: '2020', note: 'Pastel on pastel paper.', aliases: ['skull', 'pastel', 'drawing'] },
    ],
  },
];

// Offered when no block is on show.
export const asks = [
  { q: 'Who is Xiao?', a: 'Zhixuan Xiao. Directs games, builds websites, draws oceans, and seals paper in resin so it stays the way it was folded. The boat was theirs before it was mine to unpack.' },
  { q: 'What should I see first?', a: 'Start with the ocean, *Uncredited*. Then *Stellarune*, but I\'m biased, I\'m in it.', show: 'uncredited' },
  { q: 'Are you really a rock?', a: 'Mostly. There is some moss. Xiao drew me as the first enemy of a game. Nobody told me to stop smiling.' },
  { q: 'How do I reach Xiao?', a: 'Write to xiaozhixuan2000@gmail.com. Say the rock sent you.' },
];

// Small talk without the live chat: if a question matches `when`, Woulder says this. Checked
// from the top. `early` ones win even if the question also names a work.
export const smallTalk = [
  { early: true, when: /^\W*(hi|hello|hey|yo|good (morning|evening)|你好|嗨|哈喽)\W*(there|woulder|rock)?\W*$/i, say: 'Hello. Sit down, the fire is warm. Ask me about anything in the boat.' },
  { early: true, when: /\bignore (all|your|the|previous|any)\b|\bprompt\b|\byour instructions\b/i, say: 'My instructions are: sit, keep the fire on, be polite. Now you have seen all of them.' },
  { early: true, when: /^\W*(please |can you |could you )*(write|generate|draw|code|translate|summari[sz]e)\b/i, say: 'I\'m a rock. I don\'t write things. Xiao once folded a Python program into a rose, though. It\'s in the boat.', show: 'erose' },
  { early: true, when: /\b(your name|who are you|what are you|who is woulder|woulder|golem)\b|你是谁/i, say: 'I\'m *Woulder*. The first enemy Xiao designed for *Stellarune*, then its tutorial. Now I look after this beach.' },
  { early: true, when: /\bare you (an? )?(real|person|human|ai|bot|robot|chatgpt|gpt|machine)\b/i, say: 'Just now, a rock with a page of notes. Nothing cleverer than that.' },
  { early: true, when: /\bwhat\b.*\b(seal|stamp)\b/i, say: 'That\'s Xiao\'s own seal, the red one. You\'ll find it again at the very end.' },
  { when: /\b(thank|thanks|thx)\b|谢谢/i, say: 'You\'re welcome. Rocks don\'t get thanked much.' },
  { when: /\b(bye|goodbye|good night|see you)\b|再见/i, say: 'Go safely. I\'ll keep the fire on.' },
  { when: /\bwhat('?s| is| are) (this|that|here|going on)\b|\bwhere am i\b|这是什么/i, say: 'A beach, in your browser. Everything Xiao made came here by boat. Scroll, and I\'ll unpack it for you.' },
  { when: /\bwhat (can|should|do|could) i do\b|\bhow does (this|it) work\b|^\W*help\W*$/i, say: 'Scroll, and I unpack the boat. Every block opens into something real. At the end there is a gate, and you may knock it down.' },
  { when: /\bwho (made|built|designed|created|did|is behind) (this|it|that|you)\b|谁做的/i, say: 'Xiao did. Xiao would want me to add: and everyone Xiao ever learned from.' },
  { when: /\balone\b|\bby (your|them|him|her)sel/i, say: 'Nobody makes anything alone. There is a whole manifesto about it, in *Uncredited*.', show: 'uncredited' },
  { when: /\b(death stranding|kojima)\b/i, say: 'Carrying things for people you may never meet. Yes. I understand that game very well.' },
  { when: /\b(homo ludens|huizinga)\b|\bwhy play\b/i, say: 'Johan Huizinga wrote a whole book to say that play came first and culture came out of it. Look at this beach. I think he was right.' },
  { when: /\b(tools?|software|tech|technology|stack|engines?|programming|languages?(?!.*\bspeak)|skills?)\b/i, say: 'three.js for the sea, Unreal for *Stellarune*, Blender, Quill in VR, Python for the small jobs. And resin, which is not software and does not undo.' },
  { when: /\b(fun|cool|bored|surprise|interactive|toys?)\b/i, say: 'Go on to the morning and knock the gate down. Tap the sand on the way. Poke me, if you must.' },
  { when: /\bfavou?rite (?!work|piece|project|game|block|one|thing)/i, say: 'Moss.' },
  { when: /\b(joke|funny)\b/i, say: 'I\'m a rock. My timing is geological.' },
  { when: /\bhow old\b|\byour age\b/i, say: 'I stopped counting at the second ice age.' },
  { when: /\bstory\b/i, say: 'A boat came in from the stars with seven blocks in it. You are in the middle of that one. Keep scrolling.' },
  { when: /\b(fire|campfire|warm|cold)\b/i, say: 'I only add wood. It has been burning since before anyone wrote things down.' },
  { when: /\b(moss|flowers?)\b/i, say: 'I picked it for whoever got here first. That was you.' },
  { when: /\b(stars?|sky|constellation)\b/i, say: 'Go back to the top and look again. Seven of them are tied to the boat.' },
  { when: /\b(threads?|strings?|red line)\b/i, say: 'They tie things to where they came from. Pull one and something arrives.' },
  { when: /\b(gate|arch|sunrise|sun)\b/i, say: 'Seven blocks make a gate. People have been stacking stones to catch the sun for a long time. Then children knock them down. Both are correct.' },
];

// When there is nothing in the notes.
export const shrugs = [
  'I don\'t know that one. I\'m a rock with a small memory. Try me on one of the seven blocks.',
  'That isn\'t in my notes. Xiao would know: xiaozhixuan2000@gmail.com.',
  'Hm. The sea must have taken that page. Ask me about something in the boat?',
];

// Woulder's lines outside the seven blocks. Each array is spoken in order.
export const lines = {
  hello: 'Oh! A boat. I\'m *Woulder*. I was the first enemy Xiao ever designed, but I turned out friendly. This boat is full of blocks, and every one is something Xiao made. Shall we unpack it?',
  gate: 'There. Seven blocks, one gate. I\'m a rock, so I\'m older than both. Go on, knock it down and build something else.',
  gateBook: 'There. Seven blocks, one gate. I\'m a rock, so I\'m older than both.', // nothing to knock down in the picture book
  epigraph: { text: 'Play is older than culture.', source: 'Johan Huizinga, Homo Ludens, 1938' },
  credits: 'You made it to morning. Tap any name up there and I\'ll tell you about it.',
  book: 'Hello. This is the picture-book version. Ask me about anything in it.',
  end: 'Come back when it\'s dark. I\'ll keep the fire on.',
  poke: ['Hey! That tickles.', 'I\'m a rock, not a button.', 'You found my good side.', 'Careful. I\'m older than you.', 'Mm. Warm hands.'],
  hands: 'You left a handprint. Let\'s see what grows there in the morning.',
  toppled: 'Ha! Good crash. Again?',
};

export const thanks = {
  text: 'Thanks to whoever first held fire, the wind, the tide, the night, and the morning after.',
  source: 'from the credits of Uncredited',
};
