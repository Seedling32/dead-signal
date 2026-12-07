export type AudioPhase = 'ready' | 'playing' | 'paused' | 'dead' | 'won';
export type AudioSettings = { master: number; music: number; sfx: number; ambient: number; muted: boolean };
export const DEFAULT_AUDIO: AudioSettings = {master:.8,music:.45,sfx:.85,ambient:.35,muted:false};
const STORAGE='dead-signal.audio.v1';
const ROOT='/assets/audio/';
const MUSIC={ready:'music/dead-signal',playing:'music/neon-slums',boss:'music/hostile-transmission',won:'music/relay-offline',dead:'music/connection-lost'} as const;
const CORPORATE_MUSIC=['music/corporate-district','music/aegis'] as const;
const TRANSIT_MUSIC=['music/transit-line','music/switchback'] as const;
const AMBIENCE=['ambience/rain','ambience/city','ambience/interference'] as const;
const SFX=['weapons/pulse-pistol','weapons/neon-smg','weapons/arc-shotgun','player/step-1','player/step-2','player/land','player/jump','player/dash','player/hurt','player/death','enemies/hollow-fire','enemies/drone-fire','enemies/turret-fire','enemies/boss-fire','enemies/hollow-glitch','enemies/drone-motor','enemies/turret-servo','enemies/boss-step','combat/impact','combat/terrain-impact','combat/explosion','combat/boss-explosion','ui/select','ui/health','ui/weapon','ui/switch','ui/win','ui/relay','enemies/crawler-snap','enemies/arc-charge','enemies/arc-fire','enemies/blockade-fire','enemies/switchback-fire','enemies/crawler-step','enemies/arc-motor','enemies/blockade-step','enemies/switchback-step','ui/checkpoint','enemies/praetorian-fire','enemies/wraith-charge','enemies/aberration-lunge','enemies/executioner-beam','enemies/aegis-fire','ui/security-panel'] as const;
export type Effect = typeof SFX[number];
const clamp=(v:number)=>Math.min(1,Math.max(0,v));
function readSettings():AudioSettings {
 const out={...DEFAULT_AUDIO};try{const saved=JSON.parse(localStorage.getItem(STORAGE)??'null');if(saved){for(const k of ['master','music','sfx','ambient'] as const)if(typeof saved[k]==='number'&&Number.isFinite(saved[k]))out[k]=clamp(saved[k]);if(typeof saved.muted==='boolean')out.muted=saved.muted;}}catch{/* Optional storage. */}return out;
}
type Bus='music'|'rain'|'city'|'signal';
type Loop={key:string;source:AudioBufferSourceNode;gain:GainNode;started:number;offset:number;duration:number;level:number;retiring:boolean};
type Voice={source:AudioBufferSourceNode;gain:GainNode;pan?:StereoPannerNode;ui:boolean};
export class AudioManager {
 private ctx?:AudioContext;private master?:GainNode;private music?:GainNode;private sfx?:GainNode;private ambient?:GainNode;
 private cache=new Map<string,AudioBuffer>();private pending=new Map<string,Promise<AudioBuffer|undefined>>();private failed=new Set<string>();
 private loops=new Map<Bus,Loop>();private retiring=new Set<Loop>();private offsets=new Map<Bus,{key:string;offset:number}>();private voices=new Set<Voice>();private requested=new Map<Bus,string>();
 private district:1|2|3=1;
 setDistrict(id:1|2|3):void{this.district=id;}
 private generation=0;private phase:AudioPhase='ready';private boss=false;private cleared=false;private hidden=false;private listenerX=100;private listenerY=438;private prewarmed=false;private unlocking?:Promise<void>;
 private settings=readSettings();private listeners=new Set<()=>void>();
 getSettings():AudioSettings{return {...this.settings};}
 subscribe(fn:()=>void):()=>void{this.listeners.add(fn);return()=>{this.listeners.delete(fn);};}
 setSettings(patch:Partial<AudioSettings>):void{
  for(const k of ['master','music','sfx','ambient'] as const){const v=patch[k];if(typeof v==='number'&&Number.isFinite(v))this.settings[k]=clamp(v);}
  if(typeof patch.muted==='boolean')this.settings.muted=patch.muted;
  try{localStorage.setItem(STORAGE,JSON.stringify(this.settings));}catch{/* session only */}
  this.applyMix();for(const fn of this.listeners)fn();
 }
 private gainTo(g:GainNode|undefined,v:number):void{if(g&&this.ctx){const t=this.ctx.currentTime;g.gain.cancelScheduledValues(t);g.gain.setTargetAtTime(v,t,.035);}}
 private applyMix():void{this.gainTo(this.master,this.settings.muted?0:this.settings.master);this.gainTo(this.music,this.settings.music);this.gainTo(this.sfx,this.settings.sfx);this.gainTo(this.ambient,this.settings.ambient);}
 unlock():void{
  try{
   if(!this.ctx){const ctx=new AudioContext();this.ctx=ctx;this.master=ctx.createGain();this.music=ctx.createGain();this.sfx=ctx.createGain();this.ambient=ctx.createGain();for(const g of [this.music,this.sfx,this.ambient])g.connect(this.master);const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-5;limiter.knee.value=10;limiter.ratio.value=8;limiter.attack.value=.003;limiter.release.value=.15;this.master.connect(limiter);limiter.connect(ctx.destination);this.master.gain.value=this.settings.muted?0:this.settings.master;this.music.gain.value=this.settings.music;this.sfx.gain.value=this.settings.sfx;this.ambient.gain.value=this.settings.ambient;}
   if(this.ctx.state==='running'){this.sync();this.warm();return;}
   if(!this.unlocking){this.unlocking=this.ctx.resume().then(()=>{this.sync();this.warm();}).catch(()=>{}).finally(()=>{this.unlocking=undefined;});}
  }catch{/* Audio must never block gameplay. */}
 }
 private warm():void{if(this.prewarmed)return;this.prewarmed=true;for(const key of SFX)void this.load('sfx/'+key,false);for(const key of Object.values(MUSIC))void this.load(key,true);for(const key of AMBIENCE)void this.load(key,true);for(const key of [...TRANSIT_MUSIC,...CORPORATE_MUSIC])void this.load(key,true);}
 private load(key:string,loop:boolean):Promise<AudioBuffer|undefined>{
  const cached=this.cache.get(key);if(cached)return Promise.resolve(cached);const pending=this.pending.get(key);if(pending)return pending;if(!this.ctx||this.failed.has(key))return Promise.resolve(undefined);
  const ctx=this.ctx;const job=(async()=>{for(const ext of loop?['ogg','mp3']:['wav']){try{const res=await fetch(ROOT+key+'.'+ext);if(!res.ok)continue;const b=await ctx.decodeAudioData(await res.arrayBuffer());this.cache.set(key,b);return b;}catch{/* Try fallback. */}}this.failed.add(key);return undefined;})();this.pending.set(key,job);void job.finally(()=>this.pending.delete(key));return job;
 }
 private get blocked():boolean{return this.phase==='paused'||this.hidden;}
 private stopLoop(l:Loop):void{try{l.source.stop();}catch{}l.source.disconnect();l.gain.disconnect();this.retiring.delete(l);}
 private stopVoice(v:Voice):void{try{v.source.stop();}catch{}v.source.disconnect();v.gain.disconnect();v.pan?.disconnect();this.voices.delete(v);}
 private cancelVoices():void{for(const v of [...this.voices])this.stopVoice(v);}
 private stopAll(save:boolean):void{
  this.generation++;this.requested.clear();const now=this.ctx?.currentTime??0;
  for(const [bus,l] of this.loops){if(save)this.offsets.set(bus,{key:l.key,offset:(l.offset+Math.max(0,now-l.started))%l.duration});this.stopLoop(l);}
  this.loops.clear();for(const l of [...this.retiring])this.stopLoop(l);this.cancelVoices();if(!save)this.offsets.clear();
 }
 reset():void{this.stopAll(false);this.phase='ready';this.boss=false;this.cleared=false;this.listenerX=100;this.listenerY=438;/* phase() starts the next appropriate track. */}
 setPhase(p:AudioPhase):void{const was=this.blocked;this.phase=p;if(this.blocked){if(!was)this.stopAll(true);return;}if(p==='dead'||p==='won'){this.generation++;this.requested.clear();this.cancelVoices();}this.sync();}
 setHidden(hidden:boolean):void{if(this.hidden===hidden)return;const was=this.blocked;this.hidden=hidden;if(this.blocked&&!was)this.stopAll(true);else if(!this.blocked)this.sync();}
 setEncounter(boss:boolean,cleared:boolean):void{if(boss===this.boss&&cleared===this.cleared)return;this.boss=boss;this.cleared=cleared;this.sync();}
 listener(x:number,y:number):void{this.listenerX=x;this.listenerY=y;const l=this.loops.get('signal');if(l&&!l.retiring){const v=this.signalLevel();if(Math.abs(v-l.level)>.015){l.level=v;this.gainTo(l.gain,v);}}}
 private signalLevel():number{return this.cleared?0:.65*Math.max(0,1-Math.abs(this.listenerX-(this.district===3?10360:this.district===2?8340:5535))/900);}
 private desiredMusic():string{return this.phase==='playing'?(this.cleared?MUSIC.won:this.boss?(this.district===3?CORPORATE_MUSIC[1]:this.district===2?TRANSIT_MUSIC[1]:MUSIC.boss):(this.district===3?CORPORATE_MUSIC[0]:this.district===2?TRANSIT_MUSIC[0]:MUSIC.playing)):this.phase==='paused'?MUSIC.playing:MUSIC[this.phase];}
 private sync():void{
  if(this.blocked||!this.ctx||this.ctx.state!=='running')return;
  this.ensure('music',this.desiredMusic(),1);
  const playing=this.phase==='playing';this.ensure('rain',playing&&this.district===1?AMBIENCE[0]:undefined,.56);this.ensure('city',playing?AMBIENCE[1]:undefined,.48);this.ensure('signal',playing&&!this.cleared?AMBIENCE[2]:undefined,this.signalLevel());
 }
 private fadeOut(l:Loop):void{
  if(!this.ctx||l.retiring)return;const t=this.ctx.currentTime;l.retiring=true;this.retiring.add(l);l.gain.gain.cancelScheduledValues(t);l.gain.gain.setTargetAtTime(0,t,.13);try{l.source.stop(t+.75);}catch{this.stopLoop(l);}
 }
 private ensure(bus:Bus,key:string|undefined,level:number):void{
  const old=this.loops.get(bus);if(!key){this.requested.delete(bus);this.offsets.delete(bus);if(old){this.loops.delete(bus);this.fadeOut(old);}return;}
  if(old?.key===key){this.requested.delete(bus);if(Math.abs(old.level-level)>.015){old.level=level;this.gainTo(old.gain,level);}return;}
  if(this.requested.get(bus)===key)return;this.requested.set(bus,key);const generation=this.generation;
  void this.load(key,true).then(buffer=>{
   if(generation!==this.generation||this.requested.get(bus)!==key||this.blocked||!this.ctx||this.ctx.state!=='running')return;
   this.requested.delete(bus);if(!buffer)return;const ctx=this.ctx;const current=this.loops.get(bus);if(current?.key===key)return;
   const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=buffer;source.loop=true;source.loopStart=0;source.loopEnd=buffer.duration;source.connect(gain);gain.connect(bus==='music'?this.music!:this.ambient!);
   const saved=this.offsets.get(bus),offset=saved?.key===key?saved.offset%buffer.duration:0;this.offsets.delete(bus);const t=ctx.currentTime;
   const volume=bus==='signal'?this.signalLevel():level;gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(volume,t+.65);
   const loop:Loop={key,source,gain,started:t,offset,duration:buffer.duration,level:volume,retiring:false};source.onended=()=>{source.disconnect();gain.disconnect();this.retiring.delete(loop);if(this.loops.get(bus)===loop)this.loops.delete(bus);};
   try{source.start(t,offset);this.loops.set(bus,loop);if(current)this.fadeOut(current);}catch{source.disconnect();gain.disconnect();}
  });
 }
 effect(key:Effect,x?:number,y?:number,volume=1,ui=false):void{
  if(!this.ctx||this.ctx.state!=='running'||this.hidden||(!ui&&this.phase==='paused')||this.settings.muted||this.settings.master===0||this.settings.sfx===0)return;
  const dx=x===undefined?0:x-this.listenerX,dy=y===undefined?0:y-this.listenerY;const distance=Math.hypot(dx,dy*.8);const attenuation=x===undefined?1:Math.max(0,1-distance/760)**1.4;if(attenuation<.025)return;
  const id='sfx/'+key,gen=this.generation,start=this.ctx.currentTime;
  const play=(buffer:AudioBuffer|undefined)=>{
   if(!buffer||gen!==this.generation||!this.ctx||this.ctx.state!=='running'||this.hidden||(!ui&&this.phase==='paused')||this.ctx.currentTime-start>.22||this.voices.size>=24||this.settings.muted)return;
   const ctx=this.ctx,source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=buffer;gain.gain.value=clamp(volume)*attenuation*.7;source.connect(gain);let pan:StereoPannerNode|undefined;
   if(x!==undefined&&typeof ctx.createStereoPanner==='function'){pan=ctx.createStereoPanner();pan.pan.value=Math.max(-.85,Math.min(.85,dx/480));gain.connect(pan);pan.connect(this.sfx!);}else gain.connect(this.sfx!);
   const voice:Voice={source,gain,pan,ui};this.voices.add(voice);source.onended=()=>{source.disconnect();gain.disconnect();pan?.disconnect();this.voices.delete(voice);};try{source.start();}catch{this.stopVoice(voice);}
  };const cached=this.cache.get(id);if(cached)play(cached);else void this.load(id,false).then(play);
 }
}
export const audio=new AudioManager();
if(typeof document!=='undefined'){
 document.addEventListener('visibilitychange',()=>audio.setHidden(document.hidden));
 // First trusted interaction unlocks the title theme; no autoplay promise on initial load.
 document.addEventListener('pointerdown',()=>audio.unlock(),{capture:true,passive:true});
 document.addEventListener('keydown',()=>audio.unlock(),{capture:true});
}
