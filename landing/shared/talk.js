// What the chat on a landing page says. A stand-in: the finished site asks a language model.
//   for await (const words of ask('who are you?')) line.textContent += words;

export const person = { name: 'Zhixuan Xiao', trade: 'Game director, programmer and artist' };

/** Good first questions, if a page wants to offer some. */
export const prompts = ['What does Xiao make?', 'Which games?', 'How can I reach Xiao?'];

const answers = [
  [/^\W*(hi|hello|hey|yo|good (morning|evening|afternoon))\b[\s,!.?]*(there|xiao)?[\s!.?]*$|^\s*(你好|嗨)/i, 'Hello. Ask me something about Xiao.'],
  [/\b(reach|contact|e-?mail|mail|hire|write to|get in touch|talk to)\b|联系|邮箱/i, 'By email, at xiao@example.com. Xiao reads everything.'],
  [/\b(who are you|are you|ai|gpt|chatgpt|bot|robot|real)\b/i, 'In this preview my answers are written in advance. On the finished site a language model will answer.'],
  [/\b(tools?|engine|code|built|how|language)\b/i, 'Unreal Engine for games, three.js for the browser, Blender and Python in between, and whatever else a thing needs.'],
  [/\b(games?|stellarune|play)\b|游戏/i, 'The biggest one is Stellarune, an action strategy game. Xiao directed it and led the programming, with a team of fifteen, from 2022 to 2024.'],
  [/\bwho\b|\babout (xiao|zhixuan|you|yourself|them)\b|谁/i, 'Zhixuan Xiao is a game director, programmer and artist. Some of the work runs in a browser, some you can hold in your hand.'],
  [/\b(make|makes|made|works?|projects?|portfolio|do|does|done|show)\b|作品|做/i, 'Games, pieces for the browser, and objects. Seven works so far, made between 2021 and 2026.'],
  [/\b(xiao|zhixuan|about)\b/i, 'Zhixuan Xiao is a game director, programmer and artist. Some of the work runs in a browser, some you can hold in your hand.'],
];
const unknown = 'I only know a few answers in this preview. Try: What does Xiao make?';

const sleep = (ms, signal) => new Promise((done) => { const t = setTimeout(done, ms); signal?.addEventListener('abort', () => { clearTimeout(t); done(); }, { once: true }); });

/** The whole answer at once. */
export const answer = (question) => (answers.find(([pattern]) => pattern.test(question)) ?? [, unknown])[1];

/** The answer word by word, at the pace of a model that is thinking aloud. */
export async function* ask(question, { signal, pause = 650, pace = 55 } = {}) {
  await sleep(pause, signal);
  for (const word of answer(question).split(/(?<=\s)/)) {
    if (signal?.aborted) return;
    yield word;
    await sleep(pace + word.length * 6, signal);
  }
}
