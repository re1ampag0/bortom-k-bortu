// The printed card as a React element: the face markup of face.ts, fitted like print in the big view.
import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import type { CardInstance, GameData, SeaCardInstance } from '../../engine/types';
import { faceHtml, fitFace, specOf, type FaceMode } from './face';
import './css';

export interface PrintCardProps {
  data: GameData;
  card: CardInstance | SeaCardInstance;
  mode: FaceMode;
  plan?: boolean;
  note?: string;
  className?: string;
}

/** One card face for the hand, the big view and the table (whatever the look). Its width comes from the parent. */
export const PrintCard = memo(function PrintCard({ data, card, mode, plan, note, className }: PrintCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const html = useMemo(() => faceHtml(specOf(data, card), { mode, plan, note }), [data, card, mode, plan, note]);
  useLayoutEffect(() => {
    if (mode !== 'full' || !ref.current) return;
    const el = ref.current;
    const run = () => fitFace(el);
    run();
    // the fonts may arrive after the first layout; a resize changes nothing in mm but the browser rounds per pixel
    void document.fonts?.ready.then(run);
    const ro = new ResizeObserver(run);
    ro.observe(el);
    return () => ro.disconnect();
  }, [html, mode]);
  return <div ref={ref} className={`pc-host${className ? ' ' + className : ''}`} dangerouslySetInnerHTML={{ __html: html }} />;
});

/** The old white cards stay reachable for a comparison: `?cards=old`. */
export function printCardsOn(): boolean {
  return typeof location === 'undefined' || new URLSearchParams(location.search).get('cards') !== 'old';
}
