let ctx:AudioContext|undefined;let muted=false;
export function unlockAudio(){try{ctx??=new AudioContext();void ctx.resume().catch(()=>{});}catch{/* Audio optional */}}
export function toggleSound(){muted=!muted;return muted;}
export function sound(kind:'fire'|'hit'|'pickup'|'jump'|'dash'|'death'|'win'){
 if(muted||!ctx||ctx.state!=='running')return;
 const config={fire:[220,70,.07],hit:[100,42,.12],pickup:[440,880,.15],jump:[130,330,.09],dash:[450,80,.12],death:[100,25,.45],win:[330,990,.5]}[kind];
 const t=ctx.currentTime,o=ctx.createOscillator(),g=ctx.createGain();o.type=kind==='pickup'||kind==='win'?'triangle':'square';o.frequency.setValueAtTime(config[0],t);o.frequency.exponentialRampToValueAtTime(config[1],t+config[2]);g.gain.setValueAtTime(.035,t);g.gain.exponentialRampToValueAtTime(.001,t+config[2]);o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+config[2]);
}
