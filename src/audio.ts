import {audio,type Effect} from './audio/audioManager';
export {audio};
export function unlockAudio(){audio.unlock();}
export function toggleSound(){const muted=!audio.getSettings().muted;audio.setSettings({muted});return muted;}
export function sound(kind:'fire'|'hit'|'pickup'|'jump'|'dash'|'death'|'win',variant=0){
 const map:Record<typeof kind,Effect>={fire:variant===2?'weapons/arc-shotgun':variant===1?'weapons/neon-smg':'weapons/pulse-pistol',hit:'player/hurt',pickup:variant===1?'ui/weapon':'ui/health',jump:'player/jump',dash:'player/dash',death:'player/death',win:'ui/win'};
 audio.effect(map[kind],undefined,undefined,kind==='fire'?.9:1,kind==='win');
}
