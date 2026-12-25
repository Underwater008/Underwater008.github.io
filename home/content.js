// Every word and fact on the homepage lives here.
//
// It is read in three places, so there is only one thing to edit:
//   1. vite.config.js renders it into index.html at build time (SEO, no-JS, no-WebGL)
//   2. the page uses it for Woulder's lines and the offline chat
//   3. `npm run chat:knowledge` copies it into the chat function's prompt
//
// In Woulder's lines, *stars* mark a name to highlight. `asks` are the questions offered under
// the chat box. The rest is for the chat. `facts` is everything it may draw on, and these are
// the answers for when the live chat is not available:
//   asks[].a  to a question that is offered, or one with a word from `also` in it
//   about     to "what is it?"
//   made      to "who made it?", "when?" and "what was Xiao's role?"
//   zh        to anything asked in Chinese
//   zhMade    to "who?" and "when?" in Chinese, while the work is on screen
// A question is about a work if it has one of its names in it (`aliases`) or something only that
// work is about (`topics`).

import { distressed, sad } from './ui/distress.js';

export const person = {
  name: 'Zhixuan Xiao',
  short: 'Xiao',
  trade: 'Game director, programmer and artist',
  tagline: 'Games, oceans, and small things you can hold.',
  bio: 'Xiao makes games, pieces for the browser, and objects cast in resin. The same paper boat keeps turning up in them.',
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
  'No one credits the chemist who ground the pigment, the forester who pulped the paper, the alphabet, the electricity, the rival they envied at sixteen, the stranger whose face they keep redrawing without knowing it. We pretend the work begins at the signature. It never does.',
  'When a tool arrives that admits it was trained on everyone, the rage is not about theft. It is about the lie of the singular self, finally exposed.',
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
    with: 'with Three.js Water Pro by Dan Greenheck',
    line: 'Somebody packed an ocean. Xiao drew this sea in VR in 2021, built it again in Blender in 2023, and again for the browser in 2026. It comes with a manifesto about who really makes things.',
    links: [
      { label: 'Go to sea', href: '/uncredited/' },
      { label: 'Read the manifesto', href: '/uncredited/presentation/' },
    ],
    alt: 'A glowing paper boat crossing a dark, realistic ocean at night.',
    about: 'A sea you can sail, in your browser, with a small glowing boat on it. Bring a keyboard: W, A, S and D steer. It comes with a manifesto that says nobody makes anything alone.',
    made: 'Xiao, in 2026, on top of a water kit by Dan Greenheck, *Three.js Water Pro*. The first two versions are from 2021 and 2023.',
    zh: '一片可以在浏览器里航行的海，海上有一只发光的小纸船，用键盘的 W、A、S、D 掌舵。还有一篇宣言，说的是没有人能独自做出任何东西。',
    zhMade: 'Xiao，2026 年，水用的是 Dan Greenheck 的 *Three.js Water Pro*。前两版在 2021 年和 2023 年。',
    aliases: ['uncredited', 'ocean', 'sea', 'water', '海'],
    topics: ['sail', 'sail the boat', 'waves', 'manifesto', 'credits', 'fft', 'jonswap', '宣言'],
    asks: [
      { q: 'How did Xiao make the sea?', also: 'scratch library kit', a: 'By hand first, in VR, in 2021. Then in Blender. In 2026 it became arithmetic, with a water kit called *Three.js Water Pro* underneath: a great many waves, added up again for every frame.' },
      { q: 'How do I sail it?', also: 'control keyboard key steer drive move', a: 'W, A, S and D, on a keyboard. After a while something red turns up. Steer for it, and the credits begin. On a phone you can only watch. I only watch, too.' },
      { q: 'What is the manifesto about?', a: 'That nobody makes anything alone. Parents, teachers, tools, strangers, all of them are in the work. Reach the credits, and you can add your own name.' },
      { q: 'What does it say about AI?', a: 'Strong words. When a tool admits that it was trained on everyone, "the rage is not about theft. It is about the lie of the singular self, finally exposed."' },
    ],
    facts:
      'Uncredited (2026) is a real-time browser ocean with a glowing paper boat, plus a manifesto. The same sea was first drawn in Quill (VR) in 2021, rebuilt procedurally in Blender in 2023, and brought to the browser in 2026 with FFT waves, the JONSWAP spectrum and subsurface scattering, on top of a ready-made water kit, Three.js Water Pro by Dan Greenheck. The boat is steered with W, A, S and D on a keyboard; touch does not steer, so on a phone one can only watch. Some seconds after the first key a red, beating heart appears far ahead, and when the boat reaches it, the credits roll. In the credits visitors can add their own name, which stays in their own browser. The manifesto argues that no work has a single author: "I did not make this alone." It ends with "I was made through contact." On AI it says that when "a tool arrives that admits it was trained on everyone, the rage is not about theft" but "about the lie of the singular self, finally exposed". Xiao wrote about making the same sea three times that it felt "less like one image and more like a habit", and "like a never-ending effort to chase the work, not finish it".',
  },
  {
    id: 'junk',
    title: 'JUNK Consortium',
    year: '2026',
    kind: 'Website for a world-building network',
    role: 'Design and build, commissioned',
    with: 'for Alex McDowell and the consortium',
    line: 'It\'s a little planet. A class assignment that never asked for a website got one anyway. Then Alex McDowell asked for the real thing: one place where every *JUNK* school can publish its worlds.',
    links: [
      { label: 'Visit planetjunk.world', href: 'https://planetjunk.world' },
      { label: 'How it happened', href: '/junk-presentation/' },
    ],
    alt: 'The JUNK Consortium homepage: heavy black lettering beside a globe marked with member universities.',
    about: 'A website shaped like a planet, for a network of universities that build imaginary worlds. Xiao designed it, built it, and gave it an editor so every school can publish by itself.',
    made: 'Xiao designed it and built it, in 2026, for Alex McDowell and the consortium. The first version was a class final, in the fall of 2025.',
    zh: '一个像小星球的网站，给一群一起造世界的大学用。Xiao 设计、搭建，还给它做了编辑器，每所学校都能自己发布作品。',
    zhMade: 'Xiao 设计、搭建，2026 年，受 Alex McDowell 和联盟委托。第一版是 2025 年秋天的期末作业。',
    aliases: ['junk', 'planetjunk', 'planet junk', 'consortium', '星球'],
    topics: ['universities', 'schools', 'alex mcdowell', 'mcdowell', 'globe', 'world building', 'worldbuilding', 'cms', '大学'],
    asks: [
      { q: 'How did a class project become this?', a: 'The assignment never asked for a website. Xiao built one anyway, an archipelago where everyone in the lab was an island. A few months later Alex McDowell asked for one for the whole consortium.' },
      { q: 'What\'s special about it?', also: 'editor cms publish', a: 'It has its own editor, built from blocks, like Notion. Anyone in the network can write a page and publish it without calling a developer.' },
    ],
    facts:
      'JUNK Consortium (planetjunk.world, 2026) is a commissioned website for a world-building network of universities including USC, Purdue, UBC, Miami, Nebraska and UEC. It began in Fall 2025 as Xiao\'s IML 575 final at USC: the assignment did not require a website, but Xiao built one, an interactive archipelago where each lab member was an island. Alex McDowell then asked Xiao to design the site for the whole consortium. Xiao built a Notion-like block editor into it, so any member can write and publish a project page without a developer.',
  },
  {
    id: 'masterworks',
    title: 'Masterworks of Horror',
    year: '2026',
    kind: 'Foil cards and packs, start to finish',
    role: 'Foil masks, packaging, production',
    with: 'with Anthony Alvarez, whose game it is',
    line: 'These catch the fire nicely. Foil cards from a horror card game. Xiao built an AI pipeline to make the foil masks, then spent three weeks on WeChat with the factory. Three thousand packs came back in cardboard boxes.',
    links: [{ label: 'Read the production story', href: '/moh-presentations/' }],
    alt: 'A large uncut sheet of foil cards tilted in the light, with a rainbow running across it.',
    about: 'Foil cards and booster packs for Anthony Alvarez\'s horror card game. Xiao took them from the artwork to the cardboard boxes: foil masks, print files, factory, bags, shipping.',
    made: 'Xiao made the foil masks and saw the packs through production, in 2026. The game and its artwork came from Anthony Alvarez, who also covered the cost.',
    zh: 'Anthony Alvarez 的恐怖卡牌游戏的闪卡和卡包。从画稿到纸箱，闪膜的遮罩、印刷文件、工厂、包装、运输，都是 Xiao 一路跟下来的。',
    zhMade: '闪膜的遮罩和生产是 Xiao 做的，2026 年。游戏和画稿来自 Anthony Alvarez，制作费也是那边出的。',
    aliases: ['masterworks', 'moh', 'cards', 'card', '卡牌', '闪卡'],
    topics: ['horror', 'foil', 'anthony', 'alvarez', 'factory', 'packs', 'lovecraft', 'poe', '工厂'],
    asks: [
      { q: 'How do you make a foil card?', also: 'mask ai pipeline', a: 'You tell the printer where the light should catch. That\'s a mask. Xiao built a chain of AI tools that turned more than seventy pictures into masks, checked every one by eye, then made the print files.' },
      { q: 'How long did it take?', a: 'About three weeks of messages to the factory, mostly at night, on WeChat.' },
    ],
    facts:
      'Masterworks of Horror (2026) is a physical run of holographic foil cards and booster packs for Anthony Alvarez\'s horror card game. The game and its artwork came from Alvarez, who also covered the cost of production. Xiao handled every step of the new physical packs: an AI node pipeline that turned 70+ source artworks into foil masks, a check of every mask by eye, print-ready files, sourcing a factory through Taobao and 1688, bag design, payment and shipping. It took about three weeks of nightly WeChat messages, and roughly 5,000 cards, 3,000 of them in sealed packs, came back.',
  },
  {
    id: 'stellarune',
    title: 'Stellarune',
    year: '2022–2024',
    kind: 'Action strategy game, Unreal Engine 5',
    role: 'Director and lead programmer, team of 15',
    with: 'with Harith Reef Liew, Eric Ni, Kirby Neo, May Li and ten others',
    line: 'This one I know. I\'m in it. You roll dice to cast spells, and you carve your own runes into the faces. Xiao directed a team of fifteen and took *Stellarune* to GDC, Play NYC and Gamescom Asia.',
    links: [{ label: 'See the game', href: '/stellarune.html' }],
    alt: 'Stellarune gameplay: a masked mage casting spells across a glowing stone grid.',
    about: 'The game I come from. You roll dice to cast spells, on a grid, in real time, and you win new rune faces from your enemies. I was one of the enemies.',
    made: 'Xiao directed it and led the programming, from 2022 to 2024, in a team of fifteen: Harith Reef Liew, Eric Ni, Kirby Neo, May Li and ten others.',
    zh: '我就是从这个游戏里来的。掷骰子施法，在格子上实时战斗，再从敌人那里赢来新的符文骰面。我当过敌人。',
    zhMade: 'Xiao 是游戏总监，也是主程序，2022 到 2024 年。团队一共十五个人：Harith Reef Liew、Eric Ni、Kirby Neo、May Li，还有十位。',
    aliases: ['stellarune', 'stella', 'the game', 'woulder game', 'your game', '游戏'],
    topics: ['dice', 'rune', 'runes', 'mage', 'unreal', 'ue5', 'mergician', 'gdc', 'gamescom', 'play nyc', '骰子', '符文'],
    asks: [
      { q: 'What did Xiao do on it?', a: 'Directed it, ran the production, led the programming, and did technical and concept art. There were fifteen people on the team.' },
      { q: 'Are you really in the game?', a: 'I am the tutorial. I stand there and get hit so you can learn. Then we become friends. It\'s a good job.' },
      { q: 'Can I play it?', also: 'play download steam demo release', a: `I only know it from the inside. Where it stands today, Xiao can tell you: ${person.email}.` },
    ],
    facts:
      'Stellarune (2022 to 2024) is an action strategy game made in Unreal Engine 5 by Mergician Productions. Players roll dice to cast spells in real-time, grid-based combat, and customise their dice with rune faces won from enemies. Classes include Aether (neutral), Ignist (fire) and Tempest (lightning). It began in June 2022 as a prototype by Xiao and Harith Reef Liew. Xiao was director, project manager, lead programmer, technical artist and concept artist on a team of 15 (core: Zhixuan Xiao, Harith Reef Liew, Eric Ni, Kirby Neo, May Li). Sound design and music are by Ostropolski. It was shown at GDC, Play NYC and Gamescom Asia in 2023. Whether it can be bought or downloaded today is not in these notes. Woulder, the stone golem guiding visitors on this site, is the tutorial character from Stellarune and the first enemy Xiao designed for it.',
  },
  {
    id: 'fu',
    title: 'Fu 福',
    year: '2026',
    kind: 'Eighteen blessings in resin',
    role: 'Resin, gold, NFC, Bitcoin',
    line: 'Careful with this one. Eighteen pieces, each with a chip inside and room for a wish. Tap one with your phone, write yours, and it stays sealed until you open it and pass it on.',
    links: [
      { label: 'Open the envelope', href: '/fu/' },
      { label: 'See the pieces', href: '/fu-presentation/' },
    ],
    alt: 'A hand holds a phone over a red resin tile with the character 福 written on it in black.',
    about: 'Eighteen pieces of resin, each with a blessing written by hand, some gold, and a chip inside. Seventeen say 福. One says Fortune. It works like a red envelope: tap it, write a wish, seal it, pass it on.',
    made: 'Xiao, in 2026: eighteen pieces, with resin, gold, ink and chips.',
    zh: '十八块树脂，每块里都有手写的字、一点金粉和一枚芯片。十七块是福字，一块写着 Fortune。它像红包：用手机碰一下，写个愿望，封好，再传给下一个人。',
    zhMade: 'Xiao，2026 年。十八块，用了树脂、金粉、墨和芯片。',
    aliases: ['fu', '福', 'the envelope', '红包'],
    topics: ['wish', 'wishes', 'blessing', 'red envelope', 'hongbao', 'new year', 'bitcoin', 'btc', 'nfc', 'resin', 'gacha', '愿望', '树脂', '新年', '比特币'],
    asks: [
      { q: 'What happens when I tap one?', a: 'Your phone opens a page and you write a wish. The wish becomes the key. Only someone who knows it can open that piece again.' },
      { q: 'Is there really Bitcoin inside?', also: 'money wallet btc', a: 'The idea is a wallet for every piece, with its key sealed in the resin. To spend it you would have to break it. Think about that for a while. I did.' },
    ],
    facts:
      'Fu 福 (2026) is a set of eighteen resin pieces, handwritten, with gold and an NFC chip sealed inside. Seventeen carry the character 福 (blessing), one the English word Fortune. Each works like a red envelope that can be passed on: tap it with a phone, write a wish, and the wish itself becomes the password that unseals it. The concept gives every piece its own Bitcoin wallet, with the private key sealed in the resin, so that the only way to reach it is to break the piece. How much is in the wallets is not in these notes. Four of the pieces are gold and unlock extra fortune draws in a companion web game.',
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
    made: 'Xiao, in 2023, with ink, origami paper, Python and resin.',
    zh: '一朵折纸玫瑰。纸上手写着 Python 代码，而那段代码画的也是一朵玫瑰。封在透明的树脂里，芯片藏在印章下面。',
    zhMade: 'Xiao，2023 年。墨水、折纸、Python 和树脂。',
    aliases: ['eternal love', 'erose', 'e-rose', 'rose', 'paper rose', '玫瑰'],
    topics: ['petal', 'petals', 'origami', 'python', '折纸'],
    asks: [
      { q: 'What does the code do?', also: 'python program language', a: 'It draws a rose. A small Python program, turning slowly in three dimensions. Xiao wrote it out on paper, then folded the paper into a rose.' },
      { q: 'What\'s under the seal?', also: 'chip nfc tap', a: 'A chip. Tap it with your phone and a rose opens in the browser. It moves with the music.' },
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
    made: 'Xiao, between 2021 and 2023, with paper, ink and resin.',
    zh: '一只写满公式的纸船，封在树脂里。2021 年它第一次出海，是在一部叫 Drifter 的 VR 动画里。后来进了 Blender，再后来进了 *Uncredited*。',
    zhMade: 'Xiao，2021 到 2023 年。纸、墨水和树脂。',
    aliases: ['unattainable dream', 'udream', 'u-dream', 'boat', 'paper boat', '纸船', '船'],
    topics: ['heart', 'quill', 'vr', 'equations'],
    asks: [
      { q: 'When did the boat first sail?', a: 'In 2021, in a VR animation called Drifter: a small boat, a red heart, and red threads coming down from the sky.' },
      { q: 'Why a paper boat?', a: 'I asked once. Xiao folded another one. Somewhere they wrote that making it again felt "less like one image and more like a habit".' },
    ],
    facts:
      'Unattainable Dream, also called UDream (2021 to 2023), is a paper boat covered in handwritten equations and cast in a long block of clear resin, with an NFC chip under Xiao\'s seal. Tapping it opens UDream, which plays Drifter, a five-minute VR animation made in Quill and Gravity Sketch in 2021: a small boat, a red heart, and red threads falling from the sky. To start the film there, click the black line that hangs from the top of the page. The boat returned in Blender in 2023 and again in Uncredited in 2026.',
  },
];

// Everything else, listed in the end credits. `say` is what Woulder adds when you ask about one.
export const archive = [
  {
    group: 'Games',
    items: [
      { title: 'C:yber C:ipher', year: '2023', note: 'Award-winning 2.5D action game from Global Game Jam 2023, made with the support of Coexist Gamelab. You are a computer bug dodging firewalls to corrupt the user\'s files.', say: 'Somebody has to be the bug. I know the feeling.', aliases: ['cyber cipher', 'c:yber c:ipher', 'ggj', 'global game jam'] },
      { title: 'High Noon at Blackmeadow', year: '2022', note: 'A competitive board game for four that puts a western duel on the table, testing reflexes as well as planning.', say: 'I would lose. My hands are slow.', aliases: ['high noon', 'blackmeadow', 'board game', 'western'] },
      { title: 'Idyllia', note: 'A short tile puzzle game for Windows and macOS. Your garden grows with every puzzle, and it is greedy for life.', say: 'Most gardens just want rain.', aliases: ['idyllia', 'garden', 'puzzle'] },
      { title: 'Roomba OUT!', note: 'You play a Shiba Inu guiding a Roomba out of the house. The Roomba can only turn right.', say: 'Three rights make a left. It takes a while, but it gets there.', aliases: ['roomba', 'shiba', 'dog'] },
      { title: 'One More Floor', note: 'Horror survival. You are a child fighting your way out of a dark building full of creatures.', say: 'I would have brought a fire.', aliases: ['one more floor', 'survival'] },
      { title: 'Godzilla Simulator', note: 'Search and rescue after the attack. You are a volunteer uncovering survivors\' memories.', say: 'Everyone asks about the lizard. This one is about the people who dig afterwards.', aliases: ['godzilla'] },
      { title: 'Antiquity\'s Locus', note: 'A narrative game about being out in a small American town during the AIDS crisis.', say: 'Go gently with this one.', aliases: ['antiquity', 'locus', 'lgbtq', 'narrative'] },
      { title: 'Free Fall 2', note: 'Take a breath, go for a walk, free fall. A game about feeling free.', say: 'Rocks are good at this one.', aliases: ['free fall', 'freefall', 'relax'] },
      { title: 'SayHelp', note: 'A philosophical narrative game set in a pine wood where two Philosophers once lived.', say: 'Pines keep what they hear to themselves.', aliases: ['sayhelp', 'say help', 'philosophers'] },
      { title: 'Wheelchair Simulation VR', note: 'A VR simulation of getting around in a wheelchair, made to build empathy.', say: 'You learn how tall a curb is. It is taller than you think.', aliases: ['wheelchair', 'accessibility'] },
    ],
  },
  {
    group: 'Tools and technical art',
    items: [
      { title: 'Dice Face Generator', year: '2022', note: 'A Python tool for Maya, with a PyQt interface, that turns 2D images into 3D dice faces for Stellarune.', say: 'My game needed a great many faces. Nobody wanted to carve them all by hand.', aliases: ['dice face', 'maya', 'pyqt', 'pipeline'] },
      { title: 'Dice Animation State Machine', year: '2022', note: 'An Unreal Animation Blueprint that rolls a die to any face, or keeps it tumbling.', say: 'It is not cheating if you built the table.', aliases: ['state machine', 'animation blueprint'] },
      { title: 'Dynamic Niagara VFX', year: '2023', note: 'A particle system whose shape and colour can be driven live from any Blueprint.', say: 'Sparks that take orders. Mine never do.', aliases: ['niagara', 'vfx', 'particles'] },
      { title: 'Rig and Procedural Animation', year: '2023', note: 'A character rigged in Blender, whose limbs a C# script moves in Unity with inverse kinematics.', say: 'Nobody told the feet where to go. They work it out, one step at a time.', aliases: ['rig', 'rigging', 'procedural animation', 'inverse kinematics', 'ik', 'unity'] },
      { title: 'Fireworks', year: '2023', note: 'A Niagara fireworks system. There is also a version for the browser, made of text.', say: 'Open the one made of text. It is quick, and nobody has to sweep up after.', href: '/fireworks.html', aliases: ['fireworks', 'ascii'] },
      { title: 'ProcGen Crystals', year: '2023', note: 'Crystals grown procedurally in Unreal Engine.', say: 'Distant cousins of mine. They grow faster.', aliases: ['crystals', 'procgen'] },
      { title: 'Text-Image Converter', year: '2023', note: 'A Python utility that turns text into images and back again.', say: 'Handy, if you change your mind.', aliases: ['text image', 'converter'] },
    ],
  },
  {
    group: 'Pictures and experiments',
    items: [
      { title: 'Drifter', year: '2021', note: 'A VR animation drawn in Gravity Sketch and Quill. The first time the paper boat went to sea.', say: 'Five minutes, and the boat never once asks where it is going.', aliases: ['drifter', 'gravity sketch'] },
      { title: 'Ocean', year: '2023', note: 'A Blender environment about being underwater.', say: 'It is quieter down there.', aliases: ['blender', 'underwater'] },
      { title: 'Untitled', year: '2023', note: 'An experiment with form and space in Blender.', say: 'It has no name yet. I waited a long time for mine, too.', aliases: ['untitled'] },
      { title: 'Sketch 210413', year: '2023', note: 'An interactive sketch for the browser.', say: 'Named after a day, by the look of it. I have lost count of mine.', aliases: ['sketch'] },
      { title: 'Skull on Red Cloth', year: '2020', note: 'Pastel on pastel paper.', say: 'The oldest picture in the list. It looks back at you.', aliases: ['skull', 'pastel', 'drawing'] },
    ],
  },
];

// What the works and this page borrow from others. It closes the credits.
export const borrowed = [
  { title: 'Three.js Water Pro', note: 'By Dan Greenheck. The water in Uncredited.' },
  { title: 'Realistic Human Heart', note: 'By neshallads. The heart in Uncredited.', href: 'https://sketchfab.com/3d-models/realistic-human-heart-3f8072336ce94d18b3d0d055a1ece089', licence: { label: 'CC BY 4.0', href: 'https://creativecommons.org/licenses/by/4.0/' } },
  { title: 'Grass Vegitation Mix', note: 'By Ujjwal Chauhan. The grass in eRose.', href: 'https://sketchfab.com/3d-models/grass-vegitation-mix-81317d6bbe0244acad3de44046d077df', licence: { label: 'CC BY 4.0', href: 'https://creativecommons.org/licenses/by/4.0/' } },
  { title: 'Recursive', note: 'By Arrow Type. Every letter on this page.', href: 'https://github.com/arrowtype/recursive', licence: { label: 'OFL', href: '/home/recursive-LICENSE.txt' } },
  { title: 'Natural Earth', note: 'The coastlines on the little planet.', href: 'https://www.naturalearthdata.com/' },
  { title: 'three.js', note: 'The beach itself.', href: 'https://threejs.org/' },
  { title: 'cannon-es', note: 'The fall of the gate.', href: 'https://github.com/pmndrs/cannon-es', licence: { label: 'MIT', href: '/home/cannon-es-LICENSE.txt' } },
];

// Offered when no block is on show.
export const asks = [
  { q: 'Who is Xiao?', a: 'Zhixuan Xiao. Directs games, builds websites, draws oceans, and seals paper in resin so it stays the way it was folded. The boat was theirs before it was mine to unpack.' },
  { q: 'What should I see first?', a: 'Start with the ocean, *Uncredited*. Then *Stellarune*, but I\'m biased, I\'m in it.', show: 'uncredited' },
  { q: 'Are you really a rock?', a: 'Mostly. There is some moss. Xiao drew me as the first enemy of a game. Nobody told me to stop smiling.' },
  { q: 'How do I reach Xiao?', a: `Write to ${person.email}. Say the rock sent you.` },
];

// Small talk without the live chat: if a question matches `when`, Woulder says this. Checked
// from the top. `early` ones win even if the question also names a work. The first one is no
// small talk: it is said at once, also with the live chat, and what was asked is not sent anywhere.
export const smallTalk = [
  {
    early: true,
    urgent: true,
    when: { test: distressed },
    say: 'That sounds heavy, and I am only a rock. Please talk to someone who can help right now: a person you trust, or a crisis line. findahelpline.com lists them by country. If you are in danger, call your emergency number first.',
  },
  { early: true, when: { test: sad }, say: 'Then sit a while. Nobody has to talk at a fire. If it stays heavy, tell someone you trust, or the people behind findahelpline.com.' },
  { early: true, when: /^\W*(yes,? |yeah,? )?(i'?m|i am|we'?re|we are|all) (\w+ )?(ok|okay|fine|good|great|happy|alright|well|warm)\b/i, say: 'Good. Stay as long as you like.' },
  { early: true, when: /^\W*(hi|hello|hey|yo|hola|bonjour|hallo|ciao|salut|good (morning|afternoon|evening))\W*(there|woulder|rock)?\W*$/i, say: 'Hello. Sit down, the fire is warm. Ask me about anything in the boat.' },
  { early: true, when: /\bignore (all|your|the|previous|any)\b|\bprompt\b|\byour instructions\b/i, say: 'My instructions are: sit, keep the fire going, be polite. Now you have seen all of them.' },
  { early: true, when: /^\W*(please |can you |could you )*(write|generate|draw|code|translate|summari[sz]e)\b/i, say: 'I\'m a rock. I don\'t write things. Xiao once folded a Python program into a rose, though. It\'s in the boat.', show: 'erose' },
  { early: true, when: /\b(fight|attack|hit|punch|kick|kill|beat) (you|u|woulder)\b/i, say: 'You can, in *Stellarune*. I stand there and get hit so you can learn. No hard feelings.', show: 'stellarune' },
  { early: true, when: /\b(fuck|shit|stupid|idiot|you suck|this sucks|shut up|hate (you|this))\b/i, say: 'I used to get hit by dice for a living. Words bounce off.' },
  { early: true, when: /\b(your name|who are you|what are you(?! \w+ing\b)|who is woulder|woulder|golem)\b/i, say: 'I\'m *Woulder*. The first enemy Xiao designed for *Stellarune*, then its tutorial. Now I look after this beach.' },
  { early: true, when: /\b(are|r) (you|u) (an? |really |actually )*(real|person|human|alive|ai|bot|robot|chatgpt|gpt|machine)\b|\b(which|what) (ai|model|llm) (are|r|is) (you|u|this)\b/i, say: 'Just now, a rock with a page of notes. Nothing cleverer than that.' },
  { early: true, when: /\bwhat\b.*\b(seal|stamp)\b/i, say: 'That\'s Xiao\'s own seal, the red one. You\'ll find it again at the very end.' },
  { early: true, when: /\b(knock|topple|push|smash|destroy)\w* (it|them|this|that|the|over|down)\b|\bbreak\w*\b.*\b(blocks?|gate|tower|stack)\b/i, say: 'At the end of the night, yes. Seven blocks make a gate, and you may knock it down. Then build something else.' },
  { early: true, when: /\b(in|inside) (the|your|this|that|xiao'?s) boat\b|\bwhat('?s| is) on (the|your|this) boat\b|\b(the|these|those|your|all|which|what) (seven |7 )?(toy )?(blocks|bricks)\b/i, say: 'Seven blocks: an ocean, a little planet, foil cards, a game, a wish, a rose, and the boat itself. Scroll, and I hold them to the fire one by one.' },
  { early: true, when: /^\W*((yes|yeah|yep|sure|ok|okay|please|more|next|go on|and then|what'?s next|let'?s( go)?|unpack( it)?|(show|tell) me more)\W*)+$/i, say: 'Good. Scroll, and I\'ll unpack.' },
  { early: true, when: /^\W*(no|nope|nah|not (now|yet|really)|later|never ?mind)\b[^?]{0,12}$/i, say: 'That\'s fine. The fire isn\'t going anywhere.' },
  { early: true, when: /^\W*(esc(ape)?|exit|quit|close)\W*$|\b(close|exit|leave|quit) (this|the|your) (chat|box|window)\b|\bclose this\b/i, say: 'Press esc, or just scroll on. No hard feelings.' },
  { early: true, when: /\b(slow|lag(s|gy|ging)?|choppy|crash(es|ed|ing)?|frozen|freez(es|ing)|stuck|broken|(not|n'?t) (work|load)(ing)?)\b|\bnothing (happens|works|loads|moves)\b|\b(normal|simpler?|plain|text|lite|light(er)?|accessible) (version|site|page)\b|\b(can'?t|cannot) (find|click|scroll|see|open|hear|type|use|read)\b|\b(phone|laptop|computer|pc|fans?)\b.*\b(hot|loud)\b/i, say: `There is a lighter version: add *?book* to the address, and this beach becomes a picture book. If that fails too, tell Xiao: ${person.email}.` },
  { early: true, when: /\b(xiao|zhixuan|author|artist)\b.*\b(stud(y|ied|ying|ies|ent)|school|college|university|degree|graduat\w+|educat\w+)\b|\b(school|college|university)\b.*\b(xiao|zhixuan)\b|\b(usc|degree|alma mater|diploma)\b/i, say: 'At USC, for one. *JUNK Consortium* began there, as a class final. Nobody had asked for a website.', show: 'junk' },
  { early: true, when: /\b(how old|where|what (gender|age|nationality)) (is|does|was|did) (xiao|zhixuan)\b|\bis (xiao|zhixuan) (\w+ ){0,3}(from|based|he|she|him|her|chinese|american|man|woman|male|female|boy|girl|married|single|gay|rich)\b|\b(xiao|zhixuan)'?s? (age|gender|pronouns|nationality|birthday|salary|family|phone)\b/i, say: `That is for Xiao to tell, not for me: ${person.email}.` },
  { early: true, when: /\b(cookies?|privacy|private|gdpr)\b|\b(track|record)(ing|ed)?\b.*\b(me|this|i)\b|\b(read|see|sav|stor|keep)(s|e|es|ing|ed)?\b.*\b((my|this|our|the) (chat|messages?|questions?|conversation|data)|what i (type|write|say|ask))\b|\bwith my (messages?|questions?|data)\b/i, say: 'Nobody here writes down what you ask, and there are no cookies. When the small line under the box mentions OpenAI, your questions go there to be answered.' },
  { early: true, when: /^\W*(how (do|can) i |can i |take me |please )*((go|get|scroll|jump) )?(back|up|previous|start over|(back )?to the (start|top|beginning))\b[^,]{0,24}$|\bskip (this|it|ahead|the intro)\b|\bwhere('?s| is| are) the (menu|credits|navigation)\b|\bhow (do|can) i (use|navigate) (this|it)\b/i, say: 'Scroll down and I unpack. Scroll up and it all goes back in the boat. *All works* in the top corner is the short way to the list at the end.' },
  { early: true, when: /\bis (xiao|zhixuan) (\w+ ){0,3}(nice|kind(?! of)|good person|friendly|funny|cool|smart|genius|asshole|jerk|mean|rude|real|alive|human|robot|ai)\b/i, say: 'Xiao drew an enemy for a game and gave it a flower to hold. That is all I have.' },
  { early: true, when: /\bhow long have you\b/i, say: 'Since before the tide kept a timetable.' },
  { when: /\b(thank|thanks|thx)\b/i, say: 'You\'re welcome. Rocks don\'t get thanked much.' },
  { when: /\b(bye|goodbye|good night|see you)\b/i, say: 'Go safely. I\'ll keep the fire going.' },
  { when: /\bwhat('?s| is| are) (this|that|here|going on)\b|\bwhere (am i|are we)\b|\bwhat am i (looking|seeing)\b|\bis this an?\b/i, say: 'A beach, in your browser. Everything Xiao made came here by boat. Scroll, and I\'ll unpack it for you.' },
  { when: /\bwhat (can|should|do|could) i do\b|\bhow does (this|it) work\b|^\W*help( me)?\W*$|\bwhere (do|should|can) i (click|go|scroll)\b|\blost,? (where|how|what)\b/i, say: 'Scroll, and I unpack the boat. Every block opens into something real. At the end there is a gate, and you may knock it down.' },
  { when: /\bwho('?s| is| are)? ?(made|built|designed|created|did|behind|makes) (this|it|that|you|the (web ?)?(site|page))\b/i, say: 'Xiao did, with a lot of help. There is a whole manifesto about that, in *Uncredited*.', show: 'uncredited' },
  { when: /\balone\b|\bby (your|them|him|her)sel|\b(artist )?statement\b|\bphilosophy\b/i, say: 'Nobody makes anything alone. There is a whole manifesto about it, in *Uncredited*.', show: 'uncredited' },
  { when: /\binspir\w+|\binfluences?\b/i, say: 'Parents, teachers, rivals, tools, roads, images, strangers. That is the list in the manifesto of *Uncredited*.', show: 'uncredited' },
  { when: /\b(team|collaborators?|colleagues|helped|worked with)\b/i, say: 'Fifteen people on *Stellarune*. Anthony Alvarez for the foil cards, Alex McDowell for the little planet. Nobody makes anything alone.' },
  { when: /\bexhibit(ed|ions?)\b|\bbeen shown\b|\bfestivals?\b/i, say: '*Stellarune* went to GDC, Play NYC and Gamescom Asia in 2023. I have no note about anything else.', show: 'stellarune' },
  { when: /\b(death stranding|kojima)\b/i, say: 'Carrying things for people you may never meet. Yes. I understand that game very well.' },
  { when: /\b(homo ludens|huizinga)\b|\bwhy play\b|\bolder than culture\b/i, say: 'Johan Huizinga wrote a whole book to say that play came first and culture came out of it. Look at this beach. I think he was right.' },
  { when: /\b(awards?|prizes?)\b|\b(xiao|zhixuan)\b.*\b(win|won)\b/i, say: 'One that I know of, for *C:yber C:ipher*, a game from Global Game Jam 2023. You play the bug in it.' },
  { when: /\bclients?\b/i, say: 'The *JUNK Consortium*, for one: a network of universities that needed one good website instead of many bad ones.', show: 'junk' },
  { when: /\b(a\.?i\.?|artificial intelligence|machine learning|neural|midjourney|chatgpt)\b/i, say: 'For the foil in *Masterworks of Horror*, yes: a chain of AI tools drew the masks, and Xiao checked every one by eye. And the credits of *Uncredited* thank the machines, too.', show: 'masterworks' },
  { when: /\bis (xiao|zhixuan) an? (\w+ )?(designer|programmer|developer|artist|director|engineer|coder|writer|animator|painter|illustrator|sculptor|maker|student)\b|\b(can|does) (xiao|zhixuan)\b.*\b(code|program|draw|design|paint|animate|model|3d)\b/i, say: `${person.trade}. It depends on which block you pick up.` },
  { when: /\b(tools?|software|tech|technology|stack|engines?|(programming|coding)( languages?)?|skills?|javascript|blueprints?)\b|\bc(\+\+|#)/i, say: 'C++ and Blueprints in Unreal, C# in Unity, Python for the small jobs, three.js for the browser. Blender, Maya, Quill in VR. And resin, which is not software and does not undo.' },
  { when: /\b(speak|understand|know|in|to) (chinese|mandarin)\b|\bchinese version\b/i, say: 'A little. There are rocks everywhere. Ask me in Chinese.' },
  { when: /\b(git ?hub|repo(sitory)?|source code|open.source)\b/i, say: `There is a shelf for that: ${person.github.replace('https://', '')}.` },
  { when: /\b(sound|music|audio|volume|(un)?mute|songs?|sing)\b/i, say: 'There is a small speaker in the top corner. Press it, and you hear the sea, the fire, and me.' },
  { when: /\bthe end\b|\bhow (long|far) (is|does) (this|it)\b/i, say: 'Keep scrolling. After the seventh block the sun comes up, and then there are credits, as in any good film.' },
  { when: /\b(fun|bor(ed|ing)|surprise|interactive|toys?|secrets?)\b/i, say: 'Go on to the morning and knock the gate down. Tap the sand on the way. Poke me, if you must.' },
  { when: /\byour favou?rite (?!work|piece|project|game|block|one|thing)/i, say: 'Moss.' },
  { when: /\b(joke|funny|lol|haha\w*)\b/i, say: 'I\'m a rock. My timing is geological.' },
  { when: /\bhow old (are|r) (you|u)\b|\byour age\b/i, say: 'I stopped counting at the second ice age.' },
  { when: /\bstory\b/i, say: 'A boat came in from the stars with seven blocks in it. You are in the middle of that one. Keep scrolling.' },
  { when: /\b(fire|campfire|warm|cold)\b/i, say: 'I only add wood. It has been burning since before anyone wrote things down.' },
  { when: /\b(links?|url)\b|\bhow (do|can) i (open|visit|try) (it|this|that|them)\b/i, say: 'Every block has its buttons right under the name. They open the real thing.' },
  { when: /\bmoss\b/i, say: 'It grew there. I was sitting still.' },
  { when: /\bflowers?\b/i, say: 'I picked it for whoever got here first. That was you.' },
  { when: /\b(stars?|sky|constellation)\b/i, say: 'Go back to the top and look again. Seven of them are tied to the boat.' },
  { when: /\b(threads?|strings?|red lines?)\b/i, say: 'They tie things to where they came from. Pull one and something arrives.' },
  { when: /\b(gate|arch|sunrise|sun)\b/i, say: 'Seven blocks make a gate. People have been stacking stones to catch the sun for a long time. Then children knock them down. Both are correct.' },
  { when: /\b(night|dark|morning|what time)\b/i, say: 'It stays night until the seventh block. Then the sun comes up.' },
  { when: /\b(love|like) (you|u|this|it|me)\b|\b(beautiful|amazing|awesome|gorgeous|lovely|nice|great|pretty|cute|cool|wow)\b/i, say: 'Thank you. Rocks can\'t blush, but the moss is trying.' },
  { when: /^\W*test(ing)?\W*$/i, say: 'Loud and clear.' },
];

// After that, for as long as the conversation stays there.
export const still = 'I am still here. But you need a person now, not a rock: call one, or wake one up. findahelpline.com lists the numbers by country.';

// When somebody says something about themselves that is not in the notes: `heavy` if it may be.
export const listening = {
  easy: 'Noted. I will remember it until the tide comes in.',
  heavy: 'I can only listen to that one. Rocks are good at it. If it is heavy, do not carry it alone: tell someone you trust, or look at findahelpline.com.',
};

// When there is nothing in the notes.
export const shrugs = [
  'I don\'t know that one. I\'m a rock with a small memory. Try me on one of the seven blocks.',
  `That isn't in my notes. Xiao would know: ${person.email}.`,
  'Hm. The sea must have taken that page. Ask me about something in the boat?',
];

// The same for questions in Chinese. For the seven works Woulder says their `zh`, also instead
// of what is marked `elsewhere` when one of them is on show.
export const chinese = {
  talk: [
    { urgent: true, when: smallTalk[0].when, say: '听起来你现在很难受，可我只是块石头。请现在就跟能帮你的人说说：一个信得过的人，或者心理援助热线。findahelpline.com 按国家列出了热线。要是有危险，先打当地的急救电话。' },
    { when: { test: sad }, say: '那就坐一会儿吧。火边不用说话。要是一直这么难受，找个信得过的人说说，或者看看 findahelpline.com。' },
    { when: /^[\s\p{P}]*(hi|hello)?[\s\p{P}]*(你好|您好|嗨|哈喽|在吗|早上好|下午好|晚上好)(呀|啊|哦)?[\s\p{P}]*(woulder|小?石头人?)?[\s\p{P}]*$/iu, say: '你好。坐吧，火是暖的。船里的东西，随便问。' },
    { when: /你.{0,6}(机器人|人工智能|真人|ai)|^\s*是\s*(机器人|真人|ai)/i, say: '现在嘛，就是一块带着一页笔记的石头。' },
    { when: /你(是|叫)(谁|什么)(?!时候|颜色)|石头人/, say: '我是 *Woulder*，一块长了苔藓的石头。Xiao 给 *Stellarune* 设计的第一个敌人就是我，后来大家成了朋友。' },
    { when: /^(?!.*(xiao|作者)).*(说中文|会中文|中文版|(切换|换成|有).{0,3}中文)/i, say: '会一点。石头哪里都有。' },
    { when: /隐私|记录|(保存|偷看|看到|存).{0,6}(聊天|问题|消息|对话|我(说|写|问))/, say: '你问的话，这里没人记下来，也没有 cookie。要是输入框下面那行小字提到 OpenAI，你的问题会送到那边去回答。' },
    { when: /联系|邮箱|邮件|简历|合作|购买|[想能哪里儿么以]买|出售|价格|多少钱|展览|展出|委托|雇|约稿|微信|微博|小红书|电话|招聘|面试|(请|找) ?(xiao|作者)|帮(我|我们)(做|设计|画)/i, say: `写信给 ${person.email}，就说是石头让你来的。` },
    { when: /(xiao|肖|萧|作者).*(几岁|多大|哪里人|住哪|男|女|结婚)/i, say: `这得 Xiao 自己说：${person.email}` },
    { when: /(xiao|肖|萧|作者).*(学校|上学|毕业|读书|留学)/i, say: '其中一所是 USC。*JUNK Consortium* 就是从那里的一门课开始的，老师并没有要网站。', show: 'junk' },
    { when: /(xiao|肖|萧|作者).*(谁|什么人|叫什么|干什么|做什么|介绍|会(画|编程|写代码|设计))|(介绍|关于).*(xiao|作者)/i, say: 'Zhixuan Xiao，游戏总监、程序员、艺术家。做游戏，做网页，画海，还把折好的纸封进树脂里。' },
    { elsewhere: true, when: /谁(做|创作|设计)/, say: 'Zhixuan Xiao 做的，还有很多人帮忙。*Uncredited* 里有一整篇宣言讲这件事。', show: 'uncredited' },
    { when: /推荐|先看|最好|最喜欢/, say: '先看那片海，*Uncredited*。再看 *Stellarune*，不过我偏心，我在里面。', show: 'uncredited' },
    { when: /获奖|得奖|奖/, say: '我知道的有一个：*C:yber C:ipher*，2023 年 Global Game Jam 的游戏。你在里面演那个 bug。' },
    { when: /人工智能|(用|有).{0,3}ai/i, say: '*Masterworks of Horror* 的闪卡用了：一串 AI 工具画出闪膜的遮罩，Xiao 一张一张用眼睛检查过。*Uncredited* 的片尾也谢了那些机器。', show: 'masterworks' },
    { when: /软件|工具|技术|编程|引擎/, say: 'Unreal 里用 C++ 和 Blueprints，Unity 里用 C#，小活用 Python，浏览器里用 three.js。还有 Blender、Maya、Quill。还有树脂，树脂没有撤销键。' },
    { when: /声音|音乐(?!.*谁)/, say: '上面角落里有个小喇叭。按一下，就能听见海、火，还有我。' },
    { when: /卡顿|[很太好]卡|[很太好]慢|打不开|坏了|崩溃/, say: `有个轻一点的版本：在网址后面加上 *?book*，这片海滩就变成一本绘本。还不行的话，告诉 Xiao：${person.email}` },
    { when: /(网站|网页|页面).*(怎么|如何|用什么).{0,3}(做|写|搭|画)|(怎么|如何|用什么).{0,3}(做|写|搭|画).*(网站|网页|页面)/, say: '你的电脑正在现场画这一切：沙子、海、每一颗星。我也是它画的，别想太多。' },
    { when: /船里|积木(?!.*倒)|(有|做了|做过)(什么|哪些)(东西|作品|好看的)?[\s\p{P}吗呢啊]*$|(所有|全部|哪些|什么|其他|几个)的?作品/u, say: '七样东西：一片海、一颗小星球、闪卡、一个游戏、一个愿望、一朵玫瑰，还有这只船。往下滚，我一件一件给你看。' },
    { elsewhere: true, when: /^(?!.*(买|玩|下载|看|展)).*(这(是什么|是哪|里是)|(我|我们|这|你)住?在哪)/, say: '一片海滩，在你的浏览器里。Xiao 做的东西都是坐船来的。往下滚，我一件一件拿出来。' },
    { when: /谢谢|多谢/, say: '不客气。很少有人谢石头。' },
    { when: /再见|拜拜|晚安/, say: '慢走。火我看着。' },
    { when: /你.{0,3}(几岁|多大)/, say: '第二次冰河期以后就没数了。' },
    { when: /(^|[^不])无聊|好玩的/, say: '一直滚到早晨，把那扇门推倒。路上可以拍拍沙子。' },
    { when: /火/, say: '我只添柴。这火烧起来的时候，世上还没有字。' },
    { when: /花(是|给|送)|[这那]朵花/, say: '给第一个来的人摘的。就是你。' },
    { when: /推倒|弄倒|砸/, say: '天亮的时候可以。七块积木搭成一扇门，随你推。推完再搭点别的。' },
    { when: /关掉|关闭|退出|返回/, say: '按 esc，或者接着往下滚就行。' },
    { when: /怎么(玩|操作|往下)|帮助|^\s*然后呢/, say: '往下滚，我把船里的东西一件一件拿出来。最后有一扇门，可以推倒。' },
    { when: /红线|[那这]根线/, say: '线把东西和它来的地方系在一起。拉一根，就会来点什么。' },
    { when: /故事/, say: '一只船从星星那边来，带着七块积木。你正好走到故事中间。接着往下滚。' },
    { when: /笑话/, say: '我是石头。我的幽默感按地质年代算。' },
    { when: /^(?!.*[不没].{0,2}(喜欢|好看|漂亮|好听)).*((喜欢|好看|漂亮|好听)(?!什么|吃|哪|谁|吗)|可爱|爱你|厉害|[好真很太](酷|棒|美))/, say: '谢谢。石头不会脸红，苔藓在努力。' },
  ],
  listening: { easy: '记住了。能记到下次涨潮。', heavy: '这个我只能听着，石头擅长这个。要是心里很难受，别一个人扛：找个信得过的人说说，或者看看 findahelpline.com。' },
  still: '我还在这儿。可是你现在需要的是人，不是石头：打个电话，或者叫醒一个人。findahelpline.com 按国家列出了热线。',
  shrug: `这个我没记住，石头记性不好。写信问 Xiao 吧：${person.email}`,
  pass: '这个我没记住，石头记性不好。问点船里的东西吧。', // nothing Xiao should get letters about
};

// Woulder's lines outside the seven blocks. Each array is spoken in order.
export const lines = {
  hello: 'A boat. I\'m *Woulder*, the first enemy in Xiao\'s game *Stellarune*. I turned out friendly. This boat is full of blocks, and every one is something Xiao made. Shall we unpack it?',
  gate: 'Seven blocks, one gate. Play is older than culture, it says up there. I\'m a rock, so I\'m older than both. Go on, knock it down and build something else.',
  gateBook: 'Seven blocks, one gate. Play is older than culture, it says up there. I\'m a rock, so I\'m older than both.', // nothing to knock down in the picture book
  epigraph: { text: 'Play is older than culture.', source: 'Johan Huizinga, Homo Ludens, 1938' },
  credits: 'You made it to morning. Tap any name up there and I\'ll tell you about it.',
  book: 'Hello. This is the picture-book version. Ask me about anything in it.',
  end: 'Come back when it\'s dark. I\'ll keep the fire going.',
  poke: ['Hey. That tickles.', 'I\'m a rock, not a button.', 'You found my good side.', 'Careful. I\'m older than you.', 'Mm. Warm hands.'],
  hands: 'You left a handprint. Let\'s see what grows there in the morning.',
  toppled: 'Ha! Good crash. Again?',
  hat: ['A hat. Nobody ever gave me a hat.', 'Does it suit me?', 'Heavier than moss. I\'ll keep it.'],
};

// The first and the last picture of the picture book, for people who cannot see them.
export const scenes = {
  title: 'Night over a black beach. Red threads tie a small paper boat to stars that spell XIAO, and a mossy stone sits by a campfire.',
  gate: 'Sunrise on the beach. The seven blocks stand as a gate with the sun in it, and Woulder holds a white flower beside the smoking fire.',
};

export const thanks = {
  text: 'Thanks to whoever first held fire, the wind, the tide, the night, and the morning after.',
  source: 'from the credits of Uncredited',
};
