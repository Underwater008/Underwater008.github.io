// Who is asking, and whether they may ask again. The function forgets everything between two
// questions, so Postgres keeps count: see woulder_take in ../../migrations/*_woulder_limits.sql.

import { sha256Hex } from '../_shared/hash.ts';

export interface Turn {
  allowed: boolean;
  reason?: 'minute' | 'day' | 'site';
  remaining?: number; // questions left today
  retry_after?: number; // seconds
}

const PATIENCE = 4000; // ms the database may take

const limit = (name: string, usual: number) => {
  const value = Deno.env.get(name)?.trim() ?? '';
  return /^\d+$/.test(value) ? Number(value) : usual;
};

/** Supabase is replacing the service_role key with secret keys. A project has one, the other, or both. */
function databaseKey(): string {
  const { default: secret } = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}');
  return secret ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
}

/**
 * A home usually gets a whole block of IPv6 addresses that begin with the same 56 bits: only those
 * count. With fewer, too many strangers on a phone network would share one allowance.
 */
function household(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [before, after = []] = ip.split('::').map((half) => half.split(':').filter(Boolean));
  const gap = Array(Math.max(0, 8 - before.length - after.length)).fill('0');
  const [a, b, c, d] = [...before, ...gap, ...after].map((group) => parseInt(group, 16));
  return [a, b, c, d >> 8].join(':');
}

/**
 * A name for a visitor that means nothing to anyone else and nothing at all tomorrow.
 *
 * cf-connecting-ip comes from Cloudflare, which stands in front of every Supabase function and
 * turns away requests that bring their own. x-forwarded-for would not do: visitors can write
 * into it, and get a fresh allowance with every address they make up.
 */
export async function nameFor(request: Request): Promise<string> {
  const ip = request.headers.get('cf-connecting-ip');
  if (!ip) console.warn('No cf-connecting-ip: everyone without one shares an allowance');
  const day = new Date().toISOString().slice(0, 10);
  return await sha256Hex(`${databaseKey()} ${day} ${household(ip ?? '')}`);
}

/** Counts one more question, if there is still room for it. Throws if the database cannot say. */
export async function take(visitor: string): Promise<Turn> {
  const key = databaseKey();
  const response = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/woulder_take`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      apikey: key,
      ...(key.startsWith('sb_') ? {} : { authorization: `Bearer ${key}` }), // only the old keys are tokens
    },
    body: JSON.stringify({
      who: visitor,
      per_minute: limit('WOULDER_PER_MINUTE', 5),
      per_day: limit('WOULDER_PER_DAY', 20),
      site_per_day: limit('WOULDER_SITE_PER_DAY', 300),
    }),
    signal: AbortSignal.timeout(PATIENCE),
  });
  if (!response.ok) throw new Error(`The database answered ${response.status}`);
  const turn = await response.json();
  if (typeof turn?.allowed !== 'boolean') throw new Error('The database answered something else');
  return turn;
}
