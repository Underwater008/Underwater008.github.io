// The one place that talks to OpenAI: sends a conversation, gives back the answer in pieces.
// Uses the Responses API, https://developers.openai.com/api/reference/resources/responses/methods/create

import type { Message } from './prompt.ts';

interface Question {
  key: string;
  instructions: string;
  input: Message[];
  visitor: string;
  signal: AbortSignal;
}

/** Server-sent events, however the network cuts them up. */
async function* events(body: ReadableStream<Uint8Array>) {
  let rest = '';
  for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
    const blocks = (rest + chunk).split(/\r?\n\r?\n/);
    rest = blocks.pop()!;
    for (const block of blocks) {
      const data = block.split(/\r?\n/).filter((line) => line.startsWith('data:')).map((line) => line.slice(5)).join('\n').trim();
      if (data.startsWith('{')) yield JSON.parse(data);
    }
  }
}

/** Yields the answer as it comes. Throws if OpenAI refuses, breaks off or is hung up on. */
export async function* ask({ key, instructions, input, visitor, signal }: Question): AsyncGenerator<string> {
  // Remembering what the notes say takes no thinking, and thinking is slow and billed as output.
  const effort = Deno.env.get('OPENAI_EFFORT') || 'none';
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: Deno.env.get('OPENAI_MODEL') || 'gpt-6-luna',
      instructions,
      input,
      reasoning: { effort },
      max_output_tokens: effort === 'none' ? 300 : 2000, // thinking counts too
      stream: true,
      store: false, // OpenAI would keep the conversation for 30 days
      safety_identifier: visitor, // lets OpenAI block one troublemaker instead of the whole account
    }),
    signal,
  });
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    throw new Error(`OpenAI answered ${response.status} ${error?.code ?? ''} ${error?.param ?? ''}`);
  }
  let said = '';
  for await (const event of events(response.body!)) {
    switch (event.type) {
      case 'response.output_text.delta':
      case 'response.refusal.delta':
        said += event.delta ?? '';
        if (event.delta) yield event.delta;
        break;
      case 'response.incomplete':
        console.warn(`OpenAI had to stop early: ${event.response?.incomplete_details?.reason}`);
        if (said.trim()) yield '…'; // so that half an answer does not look like a whole one
        return;
      case 'response.completed':
        return;
      case 'response.failed':
      case 'error':
        throw new Error(`OpenAI gave up ${event.response?.error?.code ?? event.code ?? ''}`);
    }
  }
  throw new Error('OpenAI stopped in the middle');
}
