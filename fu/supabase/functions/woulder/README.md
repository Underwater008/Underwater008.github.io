# Woulder's chat

Visitors of the homepage can ask Woulder anything. The page sends the question here, this function
asks a small OpenAI model, with Woulder's character and the notes about your works, and streams the
answer back. The OpenAI key never leaves the function. While this is switched off, out of questions
or broken, Woulder answers from the notes that are in the page.

## Switch it on

From the folder `fu/`:

```sh
npx supabase@2 login
npx supabase@2 link --project-ref eakkajhgtmjrpylntbgl

npx supabase@2 db push --linked --dry-run
npx supabase@2 db push --linked

npx supabase@2 secrets set OPENAI_API_KEY=sk-...
npx supabase@2 functions deploy woulder --no-verify-jwt
```

- **The dry run must list only `20261225120000_woulder_limits.sql`.** If it lists more, or fails
  ("Found local migration files to be inserted..."), stop there, and never use the `--include-all` it
  suggests: an older migration, `register_4_pieces`, deletes wishes and scans when it runs again.
  Paste the new file into the SQL editor of the dashboard instead. It is safe to run twice.
- `@2`, because version 3 stops at the `[inbucket]` section in `config.toml`.
- `--no-verify-jwt`, because visitors have no Supabase key to show.
- The key can also go in through the dashboard, under Edge Functions, Secrets. Then it does not end
  up in the history of your shell.

Ask it something. The words should arrive one by one:

```sh
curl -N https://eakkajhgtmjrpylntbgl.supabase.co/functions/v1/woulder \
  -H 'Origin: https://underwater008.github.io' -H 'Content-Type: application/json' \
  -d '{"messages":[{"role":"user","content":"Are you really a rock?"}],"context":null}'
```

`unavailable` means the key or the migration is missing, `upstream` means OpenAI said no. The reason
is in the dashboard, under Edge Functions, woulder, Logs.

When the words arrive, tell the page. In `home/config.js`:

```js
export const CHAT_URL = 'https://eakkajhgtmjrpylntbgl.supabase.co/functions/v1/woulder';
```

Then push. Under the box it now says that questions go to OpenAI. Look at it in a new tab: one in which
the chat was off stays with the notes.

## Change it

These are secrets too. They work at once, without deploying again. Before a show, for example:
`npx supabase@2 secrets set WOULDER_PER_MINUTE=20 WOULDER_PER_DAY=100`

| Secret | Default | |
| --- | --- | --- |
| `OPENAI_MODEL` | `gpt-6-luna` | The model that answers. |
| `OPENAI_EFFORT` | `none` | How long it thinks first: `none`, `low`, `medium`... More is slower and costs more. Not every model knows `none`. |
| `WOULDER_PER_MINUTE` | `5` | Questions per internet address. An office, a school or an exhibition shares one. |
| `WOULDER_PER_DAY` | `20` | The same, for a whole day. Days are UTC. |
| `WOULDER_SITE_PER_DAY` | `300` | Questions from everyone together. |
| `WOULDER_ORIGINS` | | More addresses the page may be at, like `https://example.com`, with commas in between. |

Woulder knows what is in `home/content.js`. After changing that, run `npm run chat:knowledge` and
deploy again. How Woulder talks is in `prompt.ts`.

`npm run chat:test`, from the top folder, tests all of this without the network and without cost.

## What it costs

A thousand ordinary questions cost 10 to 90 cents. Each one sends 6,500 tokens, nearly all of them the
notes, and gets about 50 back. `gpt-6-luna` takes $0.10 per million tokens in, a little more for text it
reads for the first time, a tenth for notes it has read a few minutes ago, and $0.50 per million out
(December 2026). The worst month possible, with 300 questions every day and each as long as it can be,
stays under $20.

For a lid that holds whatever happens, give the key a project of its own at OpenAI. In the project's
settings, under Limits, set a monthly spend limit and switch on "Enforce a hard limit".

Supabase's free plan is enough. It pauses a project that nobody has used for a week, though. Woulder is
back on the notes then, until you restore the project in the dashboard.

## What it keeps

One row per question in `woulder_usage`: the time, and a scrambled form of the visitor's address that
is different every day. Yesterday's rows go when the first question of the day comes. The function
never stores or logs a question or an address. OpenAI gets the conversation and the scrambled address.
It is told not to store the conversation, but may keep its own logs for up to 30 days, to catch abuse.

## Switch it off

`npx supabase@2 secrets unset OPENAI_API_KEY` works at once. For good: set `CHAT_URL` to `''` in
`home/config.js`, run `npx supabase@2 functions delete woulder`, and in the SQL editor
`drop function woulder_take; drop table woulder_usage;`. To switch it on again after that, paste the
migration into the SQL editor, because `db push` believes it is still there.
