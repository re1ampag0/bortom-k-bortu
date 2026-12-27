// «Правила»: the rules window as a sheet, Esc closes it (moved from game/Overlays.tsx, wave 2).
import type { GameData } from '../../engine/types';
import { RulesWindow } from '../menus/RulesWindow';
import { useEscape } from '../game/Overlays';

export function RulesSheet({data,proby,onClose}:{data:GameData;proby?:string[];onClose:()=>void}){useEscape(onClose);return <RulesWindow data={data} proby={proby} onClose={onClose}/>;}
