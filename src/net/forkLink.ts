// The link of «А если бы?» (src/engine/whatIf.ts): the whole fork — the setup and the actions — packed into the address
// after «#», so it never goes to a server. deflate-raw + base64url: a game of 60–90 actions is about 1000 letters.
import { replay, type MatchRecord } from '../engine/match';
import type { Fork, ForkSeat } from '../engine/whatIf';
import { cleanProby, probyData } from '../engine/proby';
import type { GameData } from '../engine/types';

const KEY = 'razvilka';
/** A longer link is cut by some chats: then only «Играть отсюда» on this device. */
export const MAX_LINK = 6000;

interface Packed {
  v: 1;
  d: string;
  s: MatchRecord['setup'];
  a: MatchRecord['actions'];
  /** The generator after the last action: other cards or rules since the link was made give another number. */
  r: number;
}

async function pipe(bytes: Uint8Array, stream: GenericTransformStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

const toText = (bytes: Uint8Array) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const toBytes = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** «#razvilka=…» of a fork; null — too long, a preset of the admin page inside, or a browser without the packer. */
export async function forkHash(data: GameData, record: MatchRecord): Promise<string | null> {
  if (record.setup.preset || typeof CompressionStream === 'undefined') return null;
  const state = replay(data, record.setup, record.actions);
  const packed: Packed = { v: 1, d: record.dataVersion, s: record.setup, a: record.actions, r: state.rng };
  const text = toText(await pipe(new TextEncoder().encode(JSON.stringify(packed)), new CompressionStream('deflate-raw')));
  return text.length > MAX_LINK ? null : `#${KEY}=${text}`;
}

export const hasFork = (hash: string) => hash.startsWith(`#${KEY}=`);

const OLD = 'Эта партия сыграна по старым картам: с тех пор числа изменились, и развилку уже не открыть.';
const BROKEN = 'Ссылка на развилку повреждена: скопируйте её целиком.';
/** What the unpacked text may weigh: a link is anybody's, and a small one must not unpack into gigabytes. */
const MAX_JSON = 400_000;

async function unpack(bytes: Uint8Array): Promise<string> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw') as ReadableWritablePair<Uint8Array, Uint8Array>);
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_JSON) {
      void reader.cancel();
      throw new Error(BROKEN);
    }
    parts.push(value);
  }
  return new TextDecoder().decode(await new Blob(parts as BlobPart[]).arrayBuffer());
}

const SIDES = ['ПИРАТЫ', 'КОМПАНИЯ'];

/** The fork of a link, checked by playing it. Throws an Error in Russian: a broken link or a game by older cards. */
export async function readFork(main: GameData, hash: string): Promise<MatchRecord & { setup: { fork: Fork } }> {
  let p: Packed;
  try {
    p = JSON.parse(await unpack(toBytes(hash.slice(KEY.length + 2).split('&')[0]))) as Packed;
  } catch {
    throw new Error(BROKEN);
  }
  const f = p?.s?.fork;
  const round = (x: unknown) => Number.isInteger(x) && (x as number) >= 1 && (x as number) <= 99;
  const okFork = f && round(f.round) && round(f.endRound) && SIDES.includes(f.turn) && [...SIDES, 'НИЧЬЯ'].includes(f.winner);
  if (p?.v !== 1 || !okFork || !Array.isArray(p.a) || typeof p.s.game?.seed !== 'number' || p.s.preset) throw new Error(BROKEN);
  const proby = p.s.game.proby;
  if (p.d !== main.version || (proby && cleanProby(proby).length !== proby.length)) throw new Error(OLD);
  const record: MatchRecord = { format: 'bortom-k-bortu/match', version: 1, dataVersion: p.d, setup: p.s, actions: p.a };
  let state;
  try {
    state = replay(probyData(main, proby), p.s, p.a);
  } catch {
    throw new Error(OLD);
  }
  if (state.rng !== p.r) throw new Error(OLD);
  if (state.winner) throw new Error(BROKEN);
  return record as MatchRecord & { setup: { fork: Fork } };
}

/** The same fork with other players: the friend chooses the team. */
export function seatFork<T extends MatchRecord>(record: T, seat: ForkSeat): T {
  const who = (side: 'ПИРАТЫ' | 'КОМПАНИЯ') => (seat === 'both' || seat === side ? ('human' as const) : ('bot' as const));
  return { ...record, setup: { ...record.setup, players: { ПИРАТЫ: who('ПИРАТЫ'), КОМПАНИЯ: who('КОМПАНИЯ') }, openHands: false } };
}
