// «Это я, с другого устройства»: a player whose phone died opens the link of the room on another device and takes the
// seat back. The ally (or the creator of the room) lets them in; with nobody else at the table it is at once.
import type { NetClient } from '../../net/ws';
import type { RoomInfo } from '../../net/protocol';

const count = (n: number) => (n > 1 ? 'корабли' : 'корабль');

/** Players at the table who are gone, once each, with the first of their seats. */
export function awayPlayers(room: RoomInfo): { id: string; seat: string; name: string; bot: boolean }[] {
  const out = new Map<string, { id: string; seat: string; name: string; bot: boolean }>();
  for (const [seat, x] of Object.entries(room.seats)) {
    if (x.player && x.player !== room.you.id && !x.online && !out.has(x.player)) out.set(x.player, { id: x.player, seat, name: x.name ?? 'Игрок', bot: x.bot });
  }
  return [...out.values()];
}

export function ClaimLines({ client, room }: { client: NetClient; room: RoomInfo }) {
  const watching = room.you.seats.length === 0;
  return (
    <>
      {(room.claims ?? []).map((x) => (
        <p key={x.id} className="net-line" data-testid="claim-ask">
          {x.name} просит {count(x.seats.length)} игрока, который пропал: это он с другого устройства?{' '}
          <button className="btn small" data-testid="claim-yes" onClick={() => client.send({ t: 'answerClaim', player: x.id, ok: true })}>
            Пустить
          </button>{' '}
          <button className="btn small" data-testid="claim-no" onClick={() => client.send({ t: 'answerClaim', player: x.id, ok: false })}>
            Нет
          </button>
        </p>
      ))}
      {watching && !!room.yours?.length && (
        <p className="net-line">
          За вас играют с другого устройства.{' '}
          <button className="btn small" data-testid="claim-back" onClick={() => client.send({ t: 'claim', seat: room.yours![0] })}>
            Вернуть место себе
          </button>
        </p>
      )}
      {watching &&
        awayPlayers(room).map((x) => (
          <p key={x.id} className="net-line">
            {room.claimed?.includes(x.seat) ? 'Ждём, пока вас пустят за стол. ' : `${x.name} не в сети. `}
            <button className="btn small" data-testid={`claim-${x.seat}`} onClick={() => client.send({ t: 'claim', seat: x.seat })}>
              {room.claimed?.includes(x.seat) ? 'Спросить ещё раз' : 'Это я: вернуться за стол'}
            </button>
          </p>
        ))}
    </>
  );
}
