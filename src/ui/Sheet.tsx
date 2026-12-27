// A window over the table or the menu, «Да / Отмена» and Esc: apart from game/Overlays.tsx, so that the menu (the rules, the
// settings) does not load the table with them.
import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './menus/Menus';

/** The windows open now, the last on top: Esc closes the top one only (fix-ui). */
const ESC: { current: () => void }[] = [];
let escOn = false;
function onEsc(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !ESC.length || e.defaultPrevented) return;
  e.preventDefault();
  ESC[ESC.length - 1].current();
}
/** fix-ui: Esc closes this window (a sheet, the book of the log). */
export function useEscape(onClose: () => void) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    ESC.push(ref);
    if (!escOn) addEventListener('keydown', onEsc), (escOn = true);
    return () => {
      ESC.splice(ESC.indexOf(ref), 1);
      if (!ESC.length) removeEventListener('keydown', onEsc), (escOn = false);
    };
  }, []);
}

/** A window over the table: on a laptop in the middle, on a phone a bottom sheet. Closed by the cross, outside or Esc. */
export function Sheet({ title, onClose, children, wide, testid, foot, className='' }: { title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean; testid?: string; foot?: ReactNode; className?:string }) {
  useEscape(onClose);
  return (
    <div className={`sheet-backdrop${testid==='friend-left'?' polish-top-backdrop':''}`} onClick={onClose}>
      <section className={`sheet ${wide ? 'sheet-wide' : ''} ${foot ? 'with-foot' : ''} ${className}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={typeof title==='string'?title:testid==='settings'?'Настройки':undefined} data-testid={testid}>
        <header className="sheet-head">
          <b>{testid==='confirm-sheet'&&<Icon name="wheel" size={30}/>} {title}</b>
          <button className="btn small close" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </header>
        <div className="sheet-body">{children}</div>
        {/* fix-ui: the buttons at the bottom stay in sight, the middle scrolls */}
        {foot && <footer className="sheet-foot">{foot}</footer>}
      </section>
    </div>
  );
}

/**
 * ui-fixes: «Начать новую партию?», «Сдаться?», «Выйти из комнаты?» — asked from «Настройки», so they open as a window of the
 * same kind (the backdrop, in the middle on a laptop, a sheet from the bottom on a phone), not as a panel over the sea.
 */
export function ConfirmSheet({ title, sub, yes, onYes, onNo }: { title: string; sub: string; yes: string; onYes: () => void; onNo: () => void }) {
  return (
    <Sheet
      title={title}
      onClose={onNo}
      testid="confirm-sheet"
      foot={
        <div className="row buttons">
          <button className="btn" onClick={onNo}>
            Отмена
          </button>
          <button className="btn primary" data-testid="confirm-yes" onClick={onYes}>
            {yes}
          </button>
        </div>
      }
    >
      <p className="confirm-sub">{sub}</p>
    </Sheet>
  );
}
