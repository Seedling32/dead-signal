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
export function phase(p:Phase,score=0){
 audio.setPhase(p);
 el('overlay').hidden=p==='playing';el('hud').hidden=p==='ready';el('touch').hidden=p!=='playing'||!matchMedia('(pointer: coarse)').matches;
 touch.clear();taps.clear();
 if(p==='playing')return;
 const content={ready:['// INCOMING TRANSMISSION — 2187','DEAD<span>SIGNAL</span>','A rogue transmission. A dying city. One last run.','INITIATE RUN','DISTRICT 01 — NEON SLUMS'],paused:['// CONNECTION SUSPENDED','RUN<span>PAUSED</span>','Your transmission is on hold.','RESUME RUN','PRESS ESC TO RESUME'],dead:['// CONNECTION LOST','SIGNAL<span>LOST</span>',`Ghost is offline. Score: ${score.toLocaleString()}`,'RECONNECT','DISTRICT 01 — RETRY'],won:['// DISTRICT RELAY OFFLINE','SIGNAL<span>SEVERED</span>',`Riot Mech neutralized. Score: ${score.toLocaleString()}`,'RUN AGAIN','NEXT DISTRICT — TRANSIT LINE / COMING SOON']}[p];
 el('kicker').textContent=content[0];el('title').innerHTML=content[1];el('description').textContent=content[2];el('start').innerHTML=`${content[3]} <span>↗</span>`;el('hint').textContent=content[4];
}
export function hud(hp:number,weapon:string,ammo:number,score:number,progress:number,bossHp:number|null,bossMax:number,cleared:boolean){
 el('health-bar').style.width=`${Math.max(0,hp)}%`;el('health-text').textContent=`${Math.max(0,hp)} HP`;el('weapon').textContent=weapon;el('ammo').textContent=Number.isFinite(ammo)?String(ammo):'∞';el('score').textContent=String(score).padStart(6,'0');el('progress').style.width=`${Math.min(100,progress*100)}%`;
 el('boss-hud').hidden=bossHp===null;el('boss-bar').style.width=`${Math.max(0,bossHp??0)/bossMax*100}%`;el('objective').textContent=cleared?'REACH THE EXIT':bossHp!==null?'NEUTRALIZE RIOT MECH':'REACH THE RELAY';
}
el('start').addEventListener('click',()=>{unlockAudio();onAction();audio.effect('ui/select',undefined,undefined,.6,true);});el('mute').addEventListener('click',()=>{unlockAudio();el('mute').textContent=toggleSound()?'SOUND OFF':'SOUND ON';});
installAudioSettings(()=>onAudioPause());
for(const button of document.querySelectorAll<HTMLButtonElement>('[data-control]')){
 const name=button.dataset.control!;button.addEventListener('pointerdown',e=>{e.preventDefault();unlockAudio();button.setPointerCapture(e.pointerId);touch.add(name);taps.add(name);button.classList.add('active');});
 const end=()=>{touch.delete(name);button.classList.remove('active');};button.addEventListener('pointerup',end);button.addEventListener('pointercancel',end);button.addEventListener('lostpointercapture',end);
}
window.addEventListener('blur',()=>{touch.clear();taps.clear();});
