import type {GameData,Side} from '../../engine/types';
import {MenuScene,Boat,Icon,ShipScales,shipName} from './Menus';
import {isLookV3,isLookD2} from '../look/look';
import {D2_SHIP} from '../look/d2/art';
import {shipV3,SHIPS_V3_ACCEPTED,type ShipV3} from '../art/library/ships-v3';

/** The ship of a slot: the accepted v3 drawings of the «Свод рисунка» («Месть», «Голландец») in the new look, the menu's own picture otherwise. */
const D2_KIND:Record<string,keyof typeof D2_SHIP>={Ж:'pearl',М:'revenge',И:'endeavour',Г:'dutch'};
function SlotBoat({name,code}:{name:string;code:string}){
 if(isLookD2()&&D2_KIND[code])return <div className="menu-boat d2-slot-ship" aria-hidden="true"><img src={D2_SHIP[D2_KIND[code]]} alt="" draggable={false}/></div>;
 if(isLookV3()&&(SHIPS_V3_ACCEPTED as readonly string[]).includes(name))return <div className="menu-boat v3-ship" aria-hidden="true"><img src={shipV3(name as ShipV3)} alt="" draggable={false}/></div>;
 return <Boat name={name}/>;
}
/** Opponent slots are deliberately generic; this component receives only the team's own order. */
export function PlacementBoard({data,side,order,onSwap,disabled=false}:{data:GameData;side:Side;order:readonly string[];onSwap:()=>void;disabled?:boolean}){
 return <div className="menu-placement-board"><MenuScene name="Panel"/>
  <svg className="menu-placement-lines" viewBox="0 0 1000 380" preserveAspectRatio="none" aria-hidden="true"><path d="M250 94V246M750 94V246" stroke="#151511" strokeWidth="8"/><path d="M250 94V246M750 94V246" stroke="#c4a35d" strokeWidth="3" strokeDasharray="6 4"/><path d="M250 94L750 246M750 94L250 246" stroke="#a04b35" strokeWidth="2" strokeDasharray="8 7"/></svg>
  <div className="menu-opponents">{['слева','справа'].map(label=><div className="menu-enemy-slot" key={label}><Boat name="engraved_ink" muted/><Icon name="spyglass" size={30}/><strong>{side==='ПИРАТЫ'?'Компания':'Пираты'}</strong><span><span className="menu-desktop">{label}, </span>в тумане</span><i className="menu-fog"/></div>)}</div>
  <span className="menu-opposite left">напротив</span><span className="menu-opposite right">напротив</span><span className="menu-diagonal">по диагонали · −1 урон</span><div className="menu-placement-center"><button className="menu-medal dark" onClick={onSwap} disabled={disabled} aria-label="Переставить корабли"><span className="polish-swap-art" aria-hidden="true"><img className="polish-swap-arrows" src={new URL('./art/swap-arrows.svg',import.meta.url).href} alt=""/><img className="polish-swap-anchor" src={new URL('./art/swap-anchor.svg',import.meta.url).href} alt=""/></span></button></div>
  <div className="menu-own-ships">{order.map((code,i)=>{const d=data.ships.find(s=>s.code===code)!;return <section className="menu-own-slot" key={code} data-ship={code}><b className="menu-slot-heading">{i===0?'СЛЕВА':'СПРАВА'}</b><SlotBoat name={shipName(code)} code={code}/><div className="menu-slot-name" style={{background:d.color}}><h2>{d.name}</h2><small>{d.captain}</small></div><ShipScales data={data} code={code}/></section>;})}</div>
  <span className="menu-placement-side">{side==='ПИРАТЫ'?'Пираты':'Компания'}</span>
 </div>;
}
