// OAIX, the voice of the site (Xiao, read backwards). A stand-in: on the finished site a language model answers,
// with the same shape of reply.
//   const { text, works, go } = answer('show me the games');   works: ids to point at, go: "take me there"
//   for await (const words of ask('who are you?')) line.textContent += words;
import { person, works, work } from './works.js';

export { person, works, work };
export const greeting = 'Hi, I’m OAIX. Ask me about Xiao.';

/** Good first questions, if a page wants to offer some. */
export const prompts = ['Who is Xiao?', 'What does Xiao make?', 'Show me the games'];

const names = {
  uncredited: /\buncredited\b|\bocean\b|\bmanifesto\b|\bsail/i,
  junk: /\bjunk\b|\bconsortium\b|\bwebsites?\b|\buniversit/i,
  masterworks: /\bmasterworks?\b|\bhorror\b|\bcards?\b|\bfoil\b|\bmoh\b/i,
  fu: /\bfu\b|福|\bbless|\bwish|\bresin\b/i,
  stellarune: /\bstellarune\b|\bunreal\b|\bstrategy\b/i,
  erose: /\beternal love\b|\be-?rose\b|\brose\b/i,
  udream: /\bunattainable\b|\bu-?dream\b|\bpaper boat\b|\bboat\b/i,
};
const told = {
  uncredited: 'Uncredited is an ocean that runs in your browser, with a small text about who really makes things. Xiao finished it in 2026.',
  junk: 'JUNK Consortium is a website for a network of universities that build imaginary worlds. Xiao designed it, built it, and gave every school a way to publish.',
  masterworks: 'Masterworks of Horror is a card game by Anthony Alvarez. Xiao made the foil and saw the packs through the factory.',
  fu: 'Fu is eighteen blessings cast in resin. Tap one with a phone, write a wish, and pass it on.',
  stellarune: 'Stellarune is an action strategy game. Xiao directed it and led the programming, with a team of fifteen, from 2022 to 2024.',
  erose: 'Eternal Love is a paper rose. The paper is covered in a handwritten program, and the program draws a rose.',
  udream: 'Unattainable Dream is a paper boat covered in equations, kept in resin. It first sailed in a film Xiao drew in VR.',
};
const who = 'Zhixuan Xiao directs games, writes the code and draws the pictures. Some of the work runs in a browser, some you can hold in your hand.';
const all = works.map((it) => it.id);

const answers = [
  [/^\W*(hi|hello|hey|yo|good (morning|evening|afternoon|night))\b[\s,!.?]*(there|oaix|xiao)?[\s!.?]*$|^\s*(你好|嗨)/i, 'Hello. Ask me anything about Xiao.'],
  [/\b(reach|contact|e-?mail|mail|hire|write to|get in touch|talk to xiao|work with)\b|联系|邮箱/i, `Write to ${person.email}. Xiao reads everything.`],
  [/\b(why|what does|what is|what's|mean)\b.*\boaix\b|\boaix\b.*\b(mean|name|stand)/i, 'Read my name backwards.'],
  [/\b(who|what) are you\b|\byour name\b|\bare you\b|\b(ai|gpt|chatgpt|bot|robot)\b/i, 'I’m OAIX. I know Xiao’s work and I like to talk about it. In this preview my answers are written in advance.'],
  [/\b(tools?|engine|code|coding|program(s|ming)? in|built with|language)\b/i, 'Unreal Engine for the games, three.js for the browser, Blender and Python in between, and whatever else a thing needs.'],
  [/\b(games?|play)\b|游戏/i, 'The biggest one is Stellarune, an action strategy game. Xiao directed it and led the programming, with a team of fifteen.', ['stellarune']],
  [/\b(hold|touch|object|objects|physical|thing|things|hand)\b/i, 'Four of them you can hold: foil cards, eighteen blessings in resin, a paper rose and a paper boat.', ['masterworks', 'fu', 'erose', 'udream']],
  [/\b(newest|latest|new|recent|2026)\b/i, 'Four are from this year: Uncredited, JUNK Consortium, Masterworks of Horror and Fu.', ['uncredited', 'junk', 'masterworks', 'fu']],
  [/\bwho\b|\babout (xiao|zhixuan|you|yourself|them)\b|谁/i, who],
  [/\b(make|makes|made|works?|projects?|portfolio|do|does|done|show|see|everything|all)\b|作品|做/i, 'Games, pieces for the browser, and objects. There are seven works, made between 2021 and 2026.', all],
  [/\b(xiao|zhixuan|about)\b/i, who],
];
const unknown = 'I only know a few answers in this preview. Try: what does Xiao make?';
const asksToGo = /\b(take|bring|lead|walk|guide) me\b|\b(go|walk) (there|to)\b|\bshow me\b/i;

/** The whole reply at once. */
export function answer(question) {
  const go = asksToGo.test(question), named = all.filter((id) => names[id].test(question));
  if (named.length && named.length < 4) return { text: named.map((id) => told[id].match(/^.*?[.]( |$)/)[0].trim()).join(' ') + (named.length === 1 ? told[named[0]].slice(told[named[0]].match(/^.*?[.]( |$)/)[0].trim().length) : ''), works: named, go: go && named.length === 1 };
  const [, text, ids = named] = answers.find(([pattern]) => pattern.test(question)) ?? [null, unknown];
  return { text, works: ids, go: go && ids.length === 1 };
}

const sleep = (ms, signal) => new Promise((done) => { const t = setTimeout(done, ms); signal?.addEventListener('abort', () => { clearTimeout(t); done(); }, { once: true }); });

/** The words one by one, at the pace of a model that is thinking aloud. */
export async function* ask(question, { signal, pause = 650, pace = 55 } = {}) {
  await sleep(pause, signal);
  for (const word of answer(question).text.match(/\S+\s*/g) ?? []) {
    if (signal?.aborted) return;
    yield word;
    await sleep(pace + word.length * 6, signal);
  }
}
