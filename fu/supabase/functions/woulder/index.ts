// The chat behind Woulder: a question comes in, an answer goes out a few words at a time.
// home/ui/brain.js calls it. How to switch it on, tune it and switch it off: README.md

import { corsHeaders } from '../_shared/cors.ts';
import { works } from './knowledge.ts';
import { nameFor, take } from './limits.ts';
import { ask } from './openai.ts';
import { conversation, instructions, type Message } from './prompt.ts';

const MAX_QUESTION = 400; // characters, as in the page's input
const MAX_BODY = 32_000; // characters, far more than the longest real conversation takes
const DEADLINE = 20_000; // ms for a whole answer

// What a visitor reads when there is no answer.
const SORRY = {
  bad_request: [400, 'I couldn\'t make that out. Say it again?'],
  forbidden: [403, 'I only talk on my own beach.'],
  too_long: [413, `That's long, even for a rock. ${MAX_QUESTION} characters at most.`],
  rate_limited: [429, 'I need a rest. Ask me again later.'],
  upstream: [502, 'The wind took that one. Ask me again?'],
  unavailable: [503, 'I\'m half asleep. Come back in a while.'],
} as const;

// The page keeps answering from its own notes when these are used up, so they say so.
const WAIT = {
  minute: ['Slowly. I\'m a rock, I think like one. Ask me again in a minute.', '慢一点。石头想事情慢，过一分钟再问我。'],
  day: ['That\'s more than I usually say in a century. Come back tomorrow. Until then, ask me about the seven blocks. Those I know by heart.', '今天说的话，比平时一百年还多。明天再来吧。船里那七块积木我都背得出来，想问随时问。'],
  site: ['So many visitors today that I ran out of words. Come back tomorrow. Until then, ask me about the seven blocks. Those I know by heart.', '今天来的人多，我的话说完了。明天再来吧。船里那七块积木我都背得出来，想问随时问。'],
};
const isChinese = (text: string) => /\p{Script=Han}/u.test(text) && !/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text);

const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/** Only the homepage may ask, and whoever is working on it. WOULDER_ORIGINS adds more addresses. */
function isWelcome(origin: string) {
  const more = (Deno.env.get('WOULDER_ORIGINS') ?? '').split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean);
  return ['https://underwater008.github.io', ...more].includes(origin) || LOCAL.test(origin);
}

/** The body as text, or null as soon as it is longer than any real conversation. */
async function read(request: Request) {
  let text = '';
  for await (const chunk of request.body?.pipeThrough(new TextDecoderStream()) ?? []) {
    text += chunk;
    if (text.length > MAX_BODY) return null;
  }
  return text;
}

/** The conversation and the block on screen, or null if this is not a question. */
function parse(body: string): { messages: Message[]; context: string | null } | null {
  try {
    const { messages, context } = JSON.parse(body);
    const isMessage = ({ role, content }: Message) => ['user', 'assistant'].includes(role) && typeof content === 'string';
    const question = messages.at(-1);
    if (!messages.every(isMessage) || question.role !== 'user' || !question.content.trim()) return null;
    return {
      // An emoji cut in half by the length limit is not valid text, and OpenAI refuses it.
      messages: messages.map(({ role, content }: Message) => ({ role, content: content.toWellFormed() })),
      context: Object.hasOwn(works, context) ? context : null,
    };
  } catch {
    return null;
  }
}

const TAG = /[[［【]+\s*show\s*[:：ː-][^\]］】]*[\]］】]*/gi;

/**
 * The answer as it comes, with its tag in order: [[show:id]], one at most, at the very end. Small
 * models like to add a space, a capital or a Chinese colon, and the page would print that. So
 * whatever follows a bracket waits until the answer is complete.
 */
async function* tidy(answer: AsyncIterable<string>): AsyncGenerator<string> {
  let held = '';
  for await (const words of answer) {
    held += words;
    const [clear] = held.split(/[[［【]/, 1);
    if (clear) yield clear;
    held = held.slice(clear.length);
  }
  const rest = held.replace(TAG, '');
  if (rest.trim()) yield rest;
  const tag = held.match(TAG)?.[0].toLowerCase();
  const id = Object.keys(works).find((work) => tag?.includes(work));
  if (id) yield `[[show:${id}]]`;
}

const encoder = new TextEncoder();
const event = (data: unknown) => encoder.encode(`data: ${JSON.stringify(data)}\n\n`);

Deno.serve(async (request) => {
  const origin = request.headers.get('origin') ?? '';
  const headers = isWelcome(origin)
    ? { ...corsHeaders, 'Access-Control-Allow-Origin': origin, 'Access-Control-Max-Age': '86400', Vary: 'Origin' }
    : undefined;
  const sorry = (error: keyof typeof SORRY, message: string = SORRY[error][1], retryAfter?: number) =>
    Response.json({ error, message, retryAfter }, { status: SORRY[error][0], headers });

  if (!headers) return sorry('forbidden');
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return sorry('bad_request');

  const key = Deno.env.get('OPENAI_API_KEY');
  if (!key) return sorry('unavailable');

  const body = await read(request);
  if (body === null) return sorry('too_long');
  const asked = parse(body);
  if (!asked) return sorry('bad_request');
  const question = asked.messages.at(-1)!.content;
  if (question.length > MAX_QUESTION) return sorry('too_long');

  let visitor, turn;
  try {
    visitor = await nameFor(request);
    turn = await take(visitor);
  } catch (error) {
    console.error(String(error));
    return sorry('unavailable'); // no limits, no answers
  }
  if (!turn.allowed) return sorry('rate_limited', WAIT[turn.reason!]?.[isChinese(question) ? 1 : 0], turn.retry_after);

  const left = new AbortController(); // the visitor has gone
  const words = tidy(ask({
    key,
    instructions,
    input: conversation(asked.messages, asked.context),
    visitor,
    signal: AbortSignal.any([left.signal, AbortSignal.timeout(DEADLINE)]),
  }));

  // Wait for the first word, so that whatever goes wrong before it is still a proper error.
  let first: string;
  try {
    const { value, done } = await words.next();
    if (done) throw new Error('OpenAI said nothing');
    first = value;
  } catch (error) {
    console.error(String(error));
    return sorry('upstream');
  }

  const answer = new ReadableStream({
    start(controller) {
      controller.enqueue(event({ delta: first }));
    },
    async pull(controller) {
      try {
        const { value, done } = await words.next();
        controller.enqueue(event(done ? { done, remaining: turn.remaining } : { delta: value }));
        if (done) controller.close();
      } catch (error) {
        if (left.signal.aborted) return;
        console.error(String(error));
        controller.enqueue(event({ error: 'upstream' }));
        controller.close();
      }
    },
    cancel: () => left.abort(),
  });
  return new Response(answer, { headers: { ...headers, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform' } });
});
