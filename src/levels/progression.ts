import type {District} from './definitions';
export interface Loadout {weapon:number;ammo:number[];unlocked:boolean[];score:number;hp:number}
export const fresh=():Loadout=>({weapon:0,ammo:[Infinity,0,0],unlocked:[true,false,false],score:0,hp:100});
const KEY='dead-signal.progress.v1';
export function normalize(v:unknown):Loadout {
 const a=v as Partial<Loadout>|null;const out=fresh();if(!a)return out;
 for(const i of [1,2]){out.unlocked[i]=a.unlocked?.[i]===true;const n=a.ammo?.[i];out.ammo[i]=out.unlocked[i]&&typeof n==='number'&&Number.isFinite(n)?Math.min(99999,Math.max(0,Math.floor(n))):0;}
 if(typeof a.weapon==='number'&&[1,2].includes(a.weapon)&&out.unlocked[a.weapon]&&out.ammo[a.weapon]>0)out.weapon=a.weapon;
 if(typeof a.score==='number'&&Number.isFinite(a.score))out.score=Math.max(0,Math.floor(a.score));
 if(typeof a.hp==='number'&&Number.isFinite(a.hp))out.hp=Math.max(1,Math.min(100,a.hp));return out;
}
let saved:{unlocked:District;entry:Loadout;corporate?:Loadout}={unlocked:1,entry:fresh()};
try{const p=JSON.parse(localStorage.getItem(KEY)??'null');if(p?.unlocked===2||p?.unlocked===3)saved={unlocked:p.unlocked,entry:normalize(p.entry),corporate:p.unlocked===3?normalize(p.corporate):undefined};}catch{/* session only */}
export function isUnlocked(id:District){return id<=saved.unlocked;}
export function entryLoadout(id:District):Loadout{return id===3?normalize(saved.corporate):id===2?normalize(saved.entry):fresh();}
function persist(){try{localStorage.setItem(KEY,JSON.stringify(saved));}catch{/* session only */}}
export function unlockTransit(loadout:Loadout){saved={...saved,unlocked:saved.unlocked===3?3:2,entry:normalize({...loadout,hp:100})};persist();}
export function unlockCorporate(loadout:Loadout){saved={...saved,unlocked:3,corporate:normalize({...loadout,hp:100})};persist();}
export interface Checkpoint {x:number;loadout:Loadout;deadIds:number[];collectedIds:number[];panelIds?:number[]}
