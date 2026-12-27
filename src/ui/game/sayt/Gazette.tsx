// «Свежие газеты» (proba «sayt»): two papers about the game that has ended (src/engine/gazette.ts), side by side on a
// laptop, one under the other on a phone; «Скопировать» gives the text for a chat.
import { useMemo, useState } from 'react';
import phrases from '../../../../data/gazette.json';
import { gazettes, paperText, type GazettePhrases, type Paper } from '../../../engine/gazette';
import type { MatchSetup } from '../../../engine/match';
import type { Action } from '../../../engine/state';
import type { GameData } from '../../../engine/types';
import { copyText } from '../../copyText';
import { Sheet } from '../../Sheet';
import './sayt.css';

export function Gazette({ data, record, onClose }: { data: GameData; record: { setup: MatchSetup; actions: Action[] }; onClose: () => void }) {
  const papers = useMemo(() => gazettes(data, record.setup, record.actions, phrases as unknown as GazettePhrases), [data, record]);
  const [copied, setCopied] = useState<Paper['side'] | 'fail' | null>(null);
  const copy = async (p: Paper) => setCopied((await copyText(paperText(p))) ? p.side : 'fail');
  return (
    <Sheet title="Свежие газеты" onClose={onClose} wide testid="gazette" className="gz-sheet">
      <p className="gz-note">Об одной и той же партии. Числа настоящие, остальное на совести редакций.</p>
      <div className="gz-papers">
        {papers.map((p) => (
          <article key={p.side} className="gz-paper" data-testid={`gazette-${p.side === 'ПИРАТЫ' ? 'pirates' : 'company'}`}>
            <header>
              <h2>{p.name}</h2>
              <small>{p.motto}</small>
            </header>
            <h3>{p.headline}</h3>
            {p.items.map((x) => (
              <p key={x} className={x.startsWith('ОБЪЯВЛЕНИЕ') ? 'gz-ad' : undefined}>
                {x}
              </p>
            ))}
            <button type="button" className="btn small" onClick={() => void copy(p)} data-testid={`gazette-copy-${p.side === 'ПИРАТЫ' ? 'pirates' : 'company'}`}>
              {copied === p.side ? 'Скопировано' : copied === 'fail' ? 'Не вышло: выделите текст' : 'Скопировать для чата'}
            </button>
          </article>
        ))}
      </div>
    </Sheet>
  );
}
