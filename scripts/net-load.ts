// The load of the game server (docs/tasks/2912-2-set.md): many rooms at once, two people and two bots or four people in
// each, over real sockets against a running server. Prints the delay from a press to the new table, traffic, the end.
//   npm run build:server && node dist-server/main.js --port 8099
//   npx vite-node scripts/net-load.ts -- --url ws://127.0.0.1:8099/ws --rooms 50 --think 1500 --seconds 60 --pid <pid>
import { readFileSync } from 'node:fs';
import WebSocket from 'ws';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import { probyData } from '../src/engine/proby';
import { createRng } from '../src/engine/rng';
import type { ClientMsg, GameInfo, RoomInfo, ServerMsg } from '../src/net/protocol';
import { randomPress } from './net-soak';

const args = process.argv.slice(2);
const arg = (name: string, def: string) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : def);
const url = arg('url', 'ws://127.0.0.1:8099/ws');
const rooms = Number(arg('rooms', '50'));
const think = Number(arg('think', '1500'));
const seconds = Number(arg('seconds', '60'));
const pid = arg('pid', '');
const data = loadGameData(raw);
const rng = createRng(1);

const delays: number[] = [];
let bytes = 0;
let messages = 0;
let finished = 0;
let dropped = 0;
const errors = new Map<string, number>();

class Player {
  ws!: WebSocket;
  room: RoomInfo | null = null;
  game: GameInfo | null = null;
  private sentAt = 0;
  private turn = '';
  private pressed = 0;
  constructor(readonly name: string) {}
  async open(): Promise<this> {
    this.ws = new WebSocket(url);
    this.ws.on('message', (x: Buffer) => {
      bytes += x.length;
      messages++;
      const m = JSON.parse(x.toString()) as ServerMsg;
      if (m.t === 'room') this.room = m.room;
      if (m.t === 'game' && !this.game) this.game = m.game;
      if (m.t === 'game') {
        if (m.game.view.winner && !this.game!.view.winner && this.room!.you.creator) finished++;
        this.game = m.game;
      }
      if (m.t === 'error') errors.set(m.message, (errors.get(m.message) ?? 0) + 1);
      if (this.sentAt && (m.t === 'game' || m.t === 'refused')) {
        delays.push(performance.now() - this.sentAt);
        this.sentAt = 0;
      }
    });
    this.ws.on('close', () => dropped++);
    await new Promise<void>((ok, fail) => (this.ws.once('open', ok), this.ws.once('error', fail)));
    return this;
  }
  send(m: ClientMsg): void {
    this.ws.send(JSON.stringify(m));
  }
  press(): void {
    const g = this.game;
    if (!g || !this.room || this.sentAt) return;
    if (g.view.winner) return void (this.room.rematch && !this.room.rematch.you && this.send({ t: 'rematch', on: true }));
    const turn = `${g.view.round}:${g.view.active}`;
    if (turn !== this.turn) [this.turn, this.pressed] = [turn, 0];
    const m = randomPress(g, this.room.you.seats, probyData(data, g.view.proby), rng, this.pressed++ * 4);
    if (!m) return;
    if (m.t === 'act') this.sentAt = performance.now();
    this.send(m.t === 'act' || m.t === 'ready' ? { ...m, at: g.actions } : m);
  }
}

const until = async (f: () => boolean) => {
  for (let i = 0; i < 1000 && !f(); i++) await new Promise((ok) => setTimeout(ok, 10));
};
/** CPU seconds and memory of the server (Linux). */
const usage = () => {
  if (!pid) return { cpu: 0, mb: 0 };
  const f = readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' ');
  return { cpu: (Number(f[11]) + Number(f[12])) / 100, mb: Math.round((Number(f[21]) * 4096) / 1e6) };
};

const all: Player[] = [];
await Promise.all(
  Array.from({ length: rooms }, async (_, i) => {
    const seats = i % 2 === 0 ? [['Ж'], ['М'], ['И'], ['Г']] : [['Ж'], ['Г']];
    const people = await Promise.all(seats.map((_, k) => new Player(`${i}-${k}`).open()));
    const [host] = people;
    host.send({ t: 'create', name: host.name, settings: i % 5 === 0 ? { proby: ['legendy', 'balans', 'eskadra', 'zavtra', 'bezbiletnik'] } : {} });
    await until(() => !!host.room);
    for (const p of people.slice(1)) p.send({ t: 'join', code: host.room!.code, name: p.name });
    await until(() => people.every((p) => p.room));
    people.forEach((p, k) => seats[k].forEach((seat) => p.send({ t: 'sit', seat })));
    await until(() => people.every((p) => p.room!.you.seats.length > 0));
    host.send({ t: 'start' });
    all.push(...people);
    const place = () => {
      for (const p of people) {
        if (p.room?.phase !== 'placement') continue;
        const mine = p.room.you.seats[0];
        const side = data.ships.find((x) => x.code === mine)!.side;
        if (!p.room.placed.includes(side)) p.send({ t: 'place', side, positions: data.ships.filter((x) => x.side === side).map((x) => x.code) as [string, string] });
      }
    };
    setInterval(place, 500);
    await until(() => people.every((p) => p.game));
  }),
);
console.log(`Комнат ${rooms}, людей ${all.length}, все за столом`);
const before = usage();
const [b0, m0, t0] = [bytes, messages, Date.now()];
delays.length = 0;
for (const p of all) {
  const step = () => {
    p.press();
    setTimeout(step, think * (0.5 + rng.next()));
  };
  setTimeout(step, think * rng.next());
}
await new Promise((ok) => setTimeout(ok, seconds * 1000));
const after = usage();
const s = (Date.now() - t0) / 1000;
delays.sort((a, b) => a - b);
const q = (x: number) => (delays[Math.min(delays.length - 1, Math.floor(delays.length * x))] ?? 0).toFixed(1);
console.log(`За ${s.toFixed(0)} с: нажатий ${delays.length}, ответ сервера: половина до ${q(0.5)} мс, 95 % до ${q(0.95)} мс, 99 % до ${q(0.99)} мс, самый долгий ${q(1)} мс`);
console.log(`Сообщений ${messages - m0}, на игрока ${((bytes - b0) / 1024 / all.length / s).toFixed(1)} КБ/с, партий доиграно ${finished}, обрывов ${dropped}, ошибки ${JSON.stringify([...errors])}`);
if (pid) console.log(`Сервер: ядро занято на ${(((after.cpu - before.cpu) / s) * 100).toFixed(0)} %, память ${after.mb} МБ`);
process.exit(0);
