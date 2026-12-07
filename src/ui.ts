import {LEVELS,type District} from './levels/definitions';
import {isUnlocked} from './levels/progression';
import './levels/levelMenu.css';
import {audio,unlockAudio,toggleSound} from './audio';
import {installAudioSettings} from './audio/audioSettings';
export type Phase='ready'|'playing'|'paused'|'dead'|'won';
const el=(id:string)=>document.getElementById(id)!;
export const touch=new Set<string>();
export const taps=new Set<string>();
export let onAction:()=>void=()=>{};
export function setAction(fn:()=>void){onAction=fn;}
let onAudioPause=()=>{};
export function setAudioPause(fn:()=>void){onAudioPause=fn;}
let district:District=1;
let levelAction:(id:District)=>void=()=>{};
export function setLevelAction(fn:(id:District)=>void){levelAction=fn;}
const districtMenu=document.createElement('div');districtMenu.id='district-menu';districtMenu.setAttribute('aria-label','Select district');
el('hint').after(districtMenu);
export function setDistrict(id:District){district=id;const l=LEVELS[id];document.title='Dead Signal — '+l.name;const edition=document.querySelector('.edition');if(edition)edition.textContent=`BUILD 0.8 · DISTRICT 0${id}`;const objective=document.querySelector('.objective > span');if(objective)objective.textContent=`0${id} / ${l.name}`;const boss=document.querySelector('#boss-hud > span');if(boss)boss.textContent=l.bossName+' // CORRUPTED';}
function renderDistrictMenu(p:Phase){districtMenu.hidden=p==='playing'||p==='paused';districtMenu.replaceChildren();if(districtMenu.hidden)return;for(const id of [1,2,3] as const){const button=document.createElement('button');button.type='button';button.disabled=!isUnlocked(id);button.textContent=`0${id} ${LEVELS[id].name}${button.disabled?' / LOCKED':''}`;button.setAttribute('aria-pressed',String(id===district));button.addEventListener('click',()=>{unlockAudio();levelAction(id);});districtMenu.append(button);}}
export function phase(p:Phase,score=0){
 audio.setPhase(p);renderDistrictMenu(p);
 el('overlay').hidden=p==='playing';el('hud').hidden=p==='ready';el('touch').hidden=p!=='playing'||!matchMedia('(pointer: coarse)').matches;
 touch.clear();taps.clear();
 if(p==='playing')return;
 const content={ready:['// INCOMING TRANSMISSION — 2187','DEAD<span>SIGNAL</span>','A rogue transmission. A dying city. One last run.','INITIATE RUN',`DISTRICT 0${district} — ${LEVELS[district].name}`],paused:['// CONNECTION SUSPENDED','RUN<span>PAUSED</span>','Your transmission is on hold.','RESUME RUN','PRESS ESC TO RESUME'],dead:['// CONNECTION LOST','SIGNAL<span>LOST</span>',`Ghost is offline. Score: ${score.toLocaleString()}`,'RECONNECT',`DISTRICT 0${district} — RETRY / LAST CHECKPOINT IF SAVED`],won:['// DISTRICT RELAY OFFLINE','SIGNAL<span>SEVERED</span>',`${LEVELS[district].bossName} neutralized. Score: ${score.toLocaleString()}`,district===1?'CONTINUE TO TRANSIT':district===2?'CONTINUE TO CORPORATE':'RUN AGAIN',district===1?'NEXT DISTRICT — TRANSIT LINE':district===2?'NEXT DISTRICT — CORPORATE DISTRICT':'NEXT DISTRICT — DATA CORE TOWER / COMING SOON']}[p];
 el('kicker').textContent=content[0];el('title').innerHTML=content[1];el('description').textContent=content[2];el('start').innerHTML=`${content[3]} <span>↗</span>`;el('hint').textContent=content[4];
}
export function hud(hp:number,weapon:string,ammo:number,score:number,progress:number,bossHp:number|null,bossMax:number,cleared:boolean){
 el('health-bar').style.width=`${Math.max(0,hp)}%`;el('health-text').textContent=`${Math.max(0,hp)} HP`;el('weapon').textContent=weapon;el('ammo').textContent=Number.isFinite(ammo)?String(ammo):'∞';el('score').textContent=String(score).padStart(6,'0');el('progress').style.width=`${Math.min(100,progress*100)}%`;
 el('boss-hud').hidden=bossHp===null;el('boss-bar').style.width=`${Math.max(0,bossHp??0)/bossMax*100}%`;el('objective').textContent=cleared?'REACH THE EXIT':bossHp!==null?'NEUTRALIZE '+LEVELS[district].bossName:'REACH THE RELAY';
}
el('start').addEventListener('click',()=>{unlockAudio();onAction();audio.effect('ui/select',undefined,undefined,.6,true);});el('mute').addEventListener('click',()=>{unlockAudio();el('mute').textContent=toggleSound()?'SOUND OFF':'SOUND ON';});
installAudioSettings(()=>onAudioPause());
for(const button of document.querySelectorAll<HTMLButtonElement>('[data-control]')){
 const name=button.dataset.control!;button.addEventListener('pointerdown',e=>{e.preventDefault();unlockAudio();button.setPointerCapture(e.pointerId);touch.add(name);taps.add(name);button.classList.add('active');});
 const end=()=>{touch.delete(name);button.classList.remove('active');};button.addEventListener('pointerup',end);button.addEventListener('pointercancel',end);button.addEventListener('lostpointercapture',end);
}
window.addEventListener('blur',()=>{touch.clear();taps.clear();});
