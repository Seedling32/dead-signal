import Phaser from 'phaser';
import {WIDTH,HEIGHT,WORLD,GROUND,segments,platforms,weapons,enemySpawns,pickupSpawns,type EnemyKind} from './config';
import {makeTextures} from './art';
import {preloadEnvironment,createEnvironment,drawTerrain,drawSignalRelay} from './world/environment';
import {audio,sound} from './audio';
import {CombatEffects, preloadEffects} from './effects/combatEffects';
import {EnvironmentEffects} from './effects/environmentEffects';
import {installEffectsQuality} from './effects/quality';
import {GHOST_TEXTURE,GHOST_FRAME_SIZE,registerGhostAnimations} from './animations/playerAnimations';
import {ENEMY_SHEETS, registerEnemyAnimations} from './animations/enemyAnimations';
import {RIOT9,Riot9Controller,type BossFire,type BossFrame} from './bosses/riot9';
import {phase,hud,touch,taps,setAction,setAudioPause,type Phase} from './ui';

type Sprite=Phaser.Physics.Arcade.Sprite;
type Keys=Record<'a'|'d'|'left'|'right'|'space'|'up'|'w'|'j'|'shift'|'one'|'two'|'three'|'esc',Phaser.Input.Keyboard.Key>;
interface Enemy {sprite:Sprite;kind:EnemyKind;hp:number;homeX:number;homeY:number;nextFire:number;direction:number;attackUntil:number;hurtUntil:number;dead:boolean;cleanupAt:number;}
const BOSS_HP=RIOT9.hp;
const ENEMY_DEATH_TIME: Record<EnemyKind, number> = { thug: 700, drone: 650, turret: 700, boss: 1300 };
// Frame artwork is anchored to the original world-space body center.

export class PlayScene extends Phaser.Scene {
 private player!:Sprite;private terrain!:Phaser.Physics.Arcade.StaticGroup;private shots!:Phaser.Physics.Arcade.Group;private hostile!:Phaser.Physics.Arcade.Group;private enemyGroup!:Phaser.Physics.Arcade.Group;private pickups!:Phaser.Physics.Arcade.Group;
 private riot9=new Riot9Controller();
 private arenaGates:Phaser.Physics.Arcade.Image[]=[];
 private arenaArt!:Phaser.GameObjects.Graphics;
 private bossWarning!:Phaser.GameObjects.Graphics;
 private bossNotice!:Phaser.GameObjects.Text;
 private shootAnimUntil=0;private hurtAnimUntil=0;
 private stepAt=0;private stepAlternate=false;private wasGrounded=true;private machineAt:Record<EnemyKind,number>={thug:0,drone:0,turret:0,boss:0};
 private enemies:Enemy[]=[];private keys!:Keys;private state:Phase='ready';private hp=100;private score=0;private weapon=0;private ammo=[Infinity,0,0];private unlocked=[true,false,false];private facing=1;private lastShot=0;private invulnerableUntil=0;private dashUntil=0;private dashReady=0;private bossDefeated=false;private combatFx!:CombatEffects;private environmentFx!:EnvironmentEffects;private elapsed=0;private lastGrounded=0;private exit!:Phaser.GameObjects.Text;private bossActive=false;private sparks!:Phaser.GameObjects.Particles.ParticleEmitter;
 constructor(){super('Play');}
 preload(){
  preloadEnvironment(this);
  preloadEffects(this);
  if(!this.textures.exists(GHOST_TEXTURE)){
   this.load.spritesheet(GHOST_TEXTURE,'/assets/characters/ghost.png',{frameWidth:GHOST_FRAME_SIZE,frameHeight:GHOST_FRAME_SIZE});
  }
  for (const { texture, path, frameWidth, frameHeight } of Object.values(ENEMY_SHEETS)) {
   if (!this.textures.exists(texture)) {
    this.load.spritesheet(texture, path, { frameWidth, frameHeight });
   }
  }
 }
 create(data?:{autoStart?:boolean}){
  this.riot9=new Riot9Controller();this.arenaGates=[];
  audio.reset();this.stepAt=0;this.stepAlternate=false;this.wasGrounded=true;this.machineAt={thug:0,drone:0,turret:0,boss:0};
  this.events.once('shutdown',()=>{audio.reset();setAudioPause(()=>{});});
  this.state='ready';this.hp=100;this.score=0;this.weapon=0;this.ammo=[Infinity,0,0];this.unlocked=[true,false,false];this.facing=1;this.lastShot=0;this.invulnerableUntil=0;this.dashUntil=0;this.dashReady=0;this.bossDefeated=false;this.bossActive=false;this.enemies=[];this.elapsed=0;this.lastGrounded=-1000;this.shootAnimUntil=0;this.hurtAnimUntil=0;
  this.physics.world.setBounds(0,0,WORLD,HEIGHT+300);makeTextures(this);const anchors=createEnvironment(this);registerGhostAnimations(this);registerEnemyAnimations(this);
  this.terrain=this.physics.add.staticGroup();this.shots=this.physics.add.group({allowGravity:false});this.hostile=this.physics.add.group({allowGravity:false});this.enemyGroup=this.physics.add.group({allowGravity:false});this.pickups=this.physics.add.group({allowGravity:false,immovable:true});
  for(const [left,right] of segments)this.addPlatform(left,GROUND,right-left,HEIGHT-GROUND+30);
  for(const [x,y,w] of platforms)this.addPlatform(x,y,w,18);
  for(const [left,right] of segments.slice(0,-1)){void left;const g=this.add.graphics().setDepth(-1);g.fillStyle(0xff376a,.15).fillRect(right,GROUND+30,110,65);for(let j=0;j<6;j++){g.fillStyle(0xff386b,.5).fillRect(right+j*20,GROUND+50,9,2);}}
  this.player=this.physics.add.sprite(100,GROUND-24,GHOST_TEXTURE,0).setDepth(5).setCollideWorldBounds(false);
  (this.player.body as Phaser.Physics.Arcade.Body).setSize(24,46).setOffset(20,10);
  this.player.play('ghost-idle');
  for(const [kind,x,y] of enemySpawns)this.spawnEnemy(kind,x,y);
  for(const [x,y,kind] of pickupSpawns){const p=this.pickups.create(x,y,kind) as Sprite;p.setDepth(3).setData('kind',kind);this.tweens.add({targets:p,y:y-5,duration:850,yoyo:true,repeat:-1,ease:'Sine.inOut'});}
  this.exit=this.add.text(5535,GROUND-115,'RELAY LOCKED',{fontFamily:'monospace',fontSize:'16px',color:'#ff418e',backgroundColor:'#15192c',padding:{x:8,y:6}}).setOrigin(.5).setDepth(1);
  drawSignalRelay(this);
  this.arenaArt=this.add.graphics().setDepth(3.5);
  this.bossWarning=this.add.graphics().setDepth(8.5);
  this.bossNotice=this.add.text(WIDTH/2,96,'',{fontFamily:'monospace',fontSize:'15px',fontStyle:'bold',color:'#ffce78',backgroundColor:'#141520',padding:{x:9,y:5}}).setOrigin(.5).setScrollFactor(0).setDepth(12).setVisible(false);
  this.physics.add.collider(this.player,this.terrain);this.physics.add.collider(this.shots,this.terrain,(a)=>{const b=a as Sprite;this.combatFx.impact(b.x,b.y,b.getData('fxColor') as number,b.rotation);audio.effect('combat/terrain-impact',b.x,b.y,.35);b.destroy();});this.physics.add.collider(this.hostile,this.terrain,(a)=>{const b=a as Sprite;this.combatFx.impact(b.x,b.y,b.getData('fxColor') as number,b.rotation);audio.effect('combat/terrain-impact',b.x,b.y,.35);b.destroy();});
  this.physics.add.overlap(this.shots,this.enemyGroup,(a,b)=>this.hitEnemy(a as Sprite,b as Sprite));
  this.physics.add.overlap(this.player,this.hostile,(_a,b)=>{const shot=b as Sprite;const damage=shot.getData('damage') as number;this.combatFx.impact(shot.x,shot.y,0xff477c,shot.rotation);shot.destroy();this.hurt(damage);});
  this.physics.add.overlap(this.player,this.enemyGroup,(_a,b)=>{const enemySprite=b as Sprite;if(!enemySprite.body || !(enemySprite.body as Phaser.Physics.Arcade.Body).enable)return;this.hurt(enemySprite.getData('kind')==='boss'?22:12);});
  this.physics.add.overlap(this.player,this.pickups,(_a,b)=>this.collect(b as Sprite));
  this.keys=this.input.keyboard!.addKeys({a:'A',d:'D',left:'LEFT',right:'RIGHT',space:'SPACE',up:'UP',w:'W',j:'J',shift:'SHIFT',one:'ONE',two:'TWO',three:'THREE',esc:'ESC'}) as Keys;
  this.input.keyboard!.addCapture(['SPACE','UP','LEFT','RIGHT','SHIFT']);
  this.cameras.main.setBounds(0,0,WORLD,HEIGHT).startFollow(this.player,true,.12,.12,-140,0);this.cameras.main.setBackgroundColor('#101020');
  this.sparks=this.add.particles(0,0,'bullet',{emitting:false,speed:{min:50,max:210},angle:{min:0,max:360},lifespan:240,scale:{start:.55,end:0},alpha:{start:1,end:0}}).setDepth(8);
  this.combatFx=new CombatEffects(this);this.environmentFx=new EnvironmentEffects(this,anchors);installEffectsQuality();
  setAudioPause(()=>{if(this.state==='playing')this.pause();});
  setAction(()=>{if(this.state==='ready')this.begin();else if(this.state==='paused')this.resume();else if(this.state==='dead'||this.state==='won')this.scene.restart({autoStart:true});});
  this.physics.pause();phase('ready');this.renderHud();if(data?.autoStart)this.begin();
 }
 private addPlatform(x:number,y:number,w:number,h:number){
  const p=this.terrain.create(x+w/2,y+h/2,'tile') as Phaser.Physics.Arcade.Image;p.setDisplaySize(w,h).refreshBody().setVisible(false);
  drawTerrain(this,x,y,w,h);
 }
 private configureEnemyBody(kind: EnemyKind, body: Phaser.Physics.Arcade.Body) {
  if (kind === 'thug') body.setSize(36,48).setOffset(14,8);
  else if (kind === 'drone') body.setSize(48,28).setOffset(8,18);
  else if (kind === 'turret') body.setSize(42,48).setOffset(11,8);
  else body.setSize(98,96).setOffset(15,16);
 }
 private playIfNeeded(sprite: Sprite, key: string) {
  if (sprite.anims.currentAnim?.key !== key) sprite.play(key);
 }
 private spawnEnemy(kind:EnemyKind,x:number,y:number){
  const sprite=this.enemyGroup.create(x,y,kind,0) as Sprite;sprite.setDepth(kind==='boss'?5:4).setData('kind',kind);(sprite.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
  this.configureEnemyBody(kind, sprite.body as Phaser.Physics.Arcade.Body);
  sprite.setFlipX(kind==='thug'||this.player.x<x);
  if (kind === 'thug') this.playIfNeeded(sprite, 'thug-idle');
  else if (kind === 'drone') this.playIfNeeded(sprite, 'drone-hover');
  else if (kind === 'turret') this.playIfNeeded(sprite, 'turret-idle');
  else this.playIfNeeded(sprite, 'boss-idle');
  this.enemies.push({sprite,kind,hp:kind==='boss'?BOSS_HP:kind==='thug'?46:kind==='drone'?35:65,homeX:x,homeY:y,nextFire:500+Math.random()*900,direction:-1,attackUntil:0,hurtUntil:0,dead:false,cleanupAt:0});
 }
 private begin(){this.state='playing';this.physics.resume();phase('playing');}
 private resume(){this.state='playing';this.physics.resume();this.player.anims.resume();for(const e of this.enemies)if(e.sprite.active)e.sprite.anims.resume();phase('playing');}
 private pause(){this.state='paused';this.physics.pause();this.player.anims.pause();for(const e of this.enemies)if(e.sprite.active)e.sprite.anims.pause();phase('paused');}
 private end(won:boolean){if(this.state!=='playing')return;this.state=won?'won':'dead';this.physics.pause();this.bossWarning.clear();this.bossNotice.setVisible(false);this.player.setAlpha(1);this.player.play(won?'ghost-idle':'ghost-death',true);this.renderHud();phase(this.state,this.score);sound(won?'win':'death');}
 private shoot(){
  if(this.elapsed<this.lastShot)return;const w=weapons[this.weapon];if(this.ammo[this.weapon]<=0){this.weapon=0;return;}this.lastShot=this.elapsed+w.delay;this.shootAnimUntil=this.elapsed+150;
  if(this.player.anims.currentAnim?.key==='ghost-shoot'&&!this.player.anims.isPlaying)this.player.play('ghost-shoot');
  if(Number.isFinite(this.ammo[this.weapon]))this.ammo[this.weapon]--;
  for(let i=0;i<w.pellets;i++){const angle=w.pellets===1?0:(i-2)*.14;this.projectile(this.shots,this.player.x+this.facing*20,this.player.y-1,this.facing*Math.cos(angle)*w.speed,Math.sin(angle)*w.speed,w.damage,w.color,this.weapon===2?360:950);}
  this.combatFx.muzzle(this.player.x+this.facing*20,this.player.y-1,this.facing>0?0:Math.PI,w.color);
  this.sparks.explode(4,this.player.x+this.facing*23,this.player.y);sound('fire',this.weapon);
 }
 private projectile(group:Phaser.Physics.Arcade.Group,x:number,y:number,vx:number,vy:number,damage:number,color:number,lifetime:number,bossOwned=false){
  const b=group.create(x,y,'bullet') as Sprite;b.setTint(color).setDepth(6).setData('damage',damage).setData('expires',this.elapsed+lifetime).setVelocity(vx,vy).setRotation(Math.atan2(vy,vx));(b.body as Phaser.Physics.Arcade.Body).setAllowGravity(false).setSize(10,5);
  b.setData('fxColor',color).setData('bossOwned',bossOwned);this.combatFx.projectile(b,color,vx,vy);
 }
 private killEnemy(e: Enemy, target: Sprite) {
  if (e.dead) return;
  e.dead = true;
  e.cleanupAt = this.elapsed + ENEMY_DEATH_TIME[e.kind];
  this.score += e.kind==='boss' ? 2000 : e.kind==='turret' ? 200 : 150;
  this.sparks.explode(e.kind==='boss'?50:18,target.x,target.y);
  this.combatFx.destroyEnemy(target.x,target.y,e.kind==='boss');
  audio.effect(e.kind==='boss'?'combat/boss-explosion':'combat/explosion',target.x,target.y,e.kind==='boss'?1:.8);
  const body = target.body as Phaser.Physics.Arcade.Body;
  body.enable = false;
  target.setVelocity(0,0);
  if (e.kind === 'thug') this.playIfNeeded(target, 'thug-death');
  else if (e.kind === 'drone') this.playIfNeeded(target, 'drone-death');
  else if (e.kind === 'turret') this.playIfNeeded(target, 'turret-death');
  else this.playIfNeeded(target, 'boss-death');
  if(e.kind==='boss'){this.riot9.destroy();this.releaseArena();for(const child of [...this.hostile.getChildren()]){const shot=child as Sprite;if(shot.getData('bossOwned'))shot.destroy();}this.bossDefeated=true;this.bossActive=false;audio.setEncounter(false,true);audio.effect('ui/relay',target.x,target.y,.9);this.exit.setText('RELAY OFFLINE →').setColor('#59f5e6');this.cameras.main.shake(280,.012);}
 }
 private hitEnemy(shot:Sprite,target:Sprite){
  if(!shot.active||!target.active)return;const e=this.enemies.find(e=>e.sprite===target);if(!e||e.dead)return;if(e.kind==='boss'&&!this.bossActive){this.combatFx.impact(shot.x,shot.y,shot.getData('fxColor') as number,shot.rotation);shot.destroy();return;}const damage=shot.getData('damage') as number;e.hp-=damage;this.combatFx.impact(shot.x,shot.y,shot.getData('fxColor') as number,shot.rotation,damage);audio.effect('combat/impact',shot.x,shot.y,.65);shot.destroy();this.sparks.explode(7,target.x,target.y);e.hurtUntil=this.elapsed+120;target.setTintFill(0xffffff);this.time.delayedCall(75,()=>{if(target.active)target.clearTint();});
  if(e.hp<=0)this.killEnemy(e,target);
 }
 private hurt(damage:number){if(this.state!=='playing'||this.elapsed<this.invulnerableUntil||this.elapsed<this.dashUntil)return;this.hp=Math.max(0,this.hp-damage);this.combatFx.playerHurt();this.invulnerableUntil=this.elapsed+850;this.hurtAnimUntil=this.elapsed+150;this.cameras.main.shake(120,.006);sound('hit');if(this.hp<=0)this.end(false);}
 private collect(p:Sprite){if(!p.active)return;const kind=p.getData('kind');if(kind==='health'){if(this.hp===100)return;this.hp=Math.min(100,this.hp+35);}else{const n=kind==='smg'?1:2;this.unlocked[n]=true;this.ammo[n]+=n===1?110:22;this.weapon=n;}this.score+=50;this.sparks.explode(10,p.x,p.y);p.destroy();sound('pickup',kind==='health'?0:1);}
 private updateEnemyAnimation(e: Enemy) {
  const s = e.sprite;
  if (!s.active) return;
  if (e.dead) return;
  if (e.kind === 'thug') {
   if (this.elapsed < e.attackUntil) this.playIfNeeded(s, 'thug-attack');
   else if (Math.abs((s.body as Phaser.Physics.Arcade.Body).velocity.x) > 5) this.playIfNeeded(s, 'thug-run');
   else this.playIfNeeded(s, 'thug-idle');
   return;
  }
  if (e.kind === 'drone') {
   if (this.elapsed < e.attackUntil) this.playIfNeeded(s, 'drone-attack');
   else this.playIfNeeded(s, 'drone-hover');
   return;
  }
  if (e.kind === 'turret') {
   if (this.elapsed < e.attackUntil) this.playIfNeeded(s, 'turret-attack');
   else this.playIfNeeded(s, 'turret-idle');
   return;
  }
  if (this.elapsed < e.attackUntil) this.playIfNeeded(s, 'boss-attack');
  else if (Math.abs((s.body as Phaser.Physics.Arcade.Body).velocity.x) > 2) this.playIfNeeded(s, 'boss-walk');
  else if (e.hp <= BOSS_HP/2) this.playIfNeeded(s, 'boss-enraged');
  else this.playIfNeeded(s, 'boss-idle');
 }
 private lockArena(){
  for(const x of [RIOT9.leftGate,RIOT9.rightGate]){
   const top=-80,height=GROUND-top;
   const gate=this.terrain.create(x,top+height/2,'tile') as Phaser.Physics.Arcade.Image;
   gate.setDisplaySize(RIOT9.gateWidth,height).refreshBody().setVisible(false);
   this.arenaGates.push(gate);
   this.arenaArt.fillStyle(0x182532,.85).fillRect(x-10,0,20,GROUND);
   this.arenaArt.lineStyle(2,0xff477c,.9).lineBetween(x-9,0,x-9,GROUND).lineBetween(x+9,0,x+9,GROUND);
   for(let y=0;y<GROUND;y+=24){this.arenaArt.fillStyle(0xffce78,.8).fillRect(x-7,y,14,3);}
  }
  this.exit.setText('ARENA LOCKED').setColor('#ff418e');
  audio.effect('enemies/turret-servo',RIOT9.leftGate,GROUND-40,.8);
 }
 private releaseArena(){
  for(const gate of this.arenaGates)gate.destroy();
  this.arenaGates=[];this.arenaArt.clear();this.bossWarning.clear();this.bossNotice.setVisible(false);
 }
 private drawBossWarning(s:Sprite,frame:BossFrame){
  const g=this.bossWarning;g.clear();this.bossNotice.setVisible(frame.warning!==null);
  if(!frame.warning)return;
  const labels={burst:'RIOT-9 // BURST FIRE — MOVE',spread:'RIOT-9 // SPREAD VOLLEY — EVADE',shockwave:'RIOT-9 // GROUND SHOCKWAVE — JUMP',enrage:'RIOT-9 // OVERDRIVE ENGAGED'};
  this.bossNotice.setText(labels[frame.warning]);
  if(frame.warning==='enrage'){
   g.lineStyle(3,0xff477c,.8).strokeCircle(s.x,s.y,75);return;
  }
  if(frame.warning==='shockwave'){
   g.fillStyle(0xff477c,.18).fillRect(RIOT9.leftGate+10,GROUND-24,RIOT9.rightGate-RIOT9.leftGate-20,24);
   g.lineStyle(2,0xffce78,.9).lineBetween(RIOT9.leftGate+10,GROUND-13,RIOT9.rightGate-10,GROUND-13);return;
  }
  const x=s.x+frame.facing*45,y=s.y;
  const offsets=frame.warning==='spread'?(frame.enraged?[-.34,-.17,0,.17,.34]:[-.22,0,.22]):[0];
  for(const offset of offsets){const a=frame.aim+offset;g.lineStyle(2,0xffce78,.55).lineBetween(x,y,x+Math.cos(a)*780,y+Math.sin(a)*780);}
 }
 private riot9Fire(e:Enemy,fire:BossFire){
  const s=e.sprite;const color=0xff477c;
  if(fire.attack==='shockwave'){
   // Low, bilateral projectiles: jump or use the existing invulnerable dash.
   for(const dir of [-1,1]){
    const x=s.x+dir*50,y=GROUND-12;
    this.projectile(this.hostile,x,y,dir*390,0,18,color,2700,true);
    this.combatFx.muzzle(x,y,dir>0?0:Math.PI,color);
   }
   this.cameras.main.shake(130,.004);
  }else{
   const spread=fire.attack==='spread'?(fire.enraged?[-.34,-.17,0,.17,.34]:[-.22,0,.22]):[0];
   const speed=fire.enraged?350:310,x=s.x+fire.facing*45,y=s.y;
   for(const offset of spread){const a=fire.angle+offset;this.projectile(this.hostile,x,y,Math.cos(a)*speed,Math.sin(a)*speed,16,color,3500,true);}
   this.combatFx.muzzle(x,y,fire.angle,color);
  }
  audio.effect('enemies/boss-fire',s.x,s.y,.9);
  e.attackUntil=this.elapsed+440;
  if(!s.anims.isPlaying||s.anims.currentAnim?.key!=='boss-attack')s.play('boss-attack');
 }
 private updateRiot9(e:Enemy){
  const s=e.sprite;
  if(!this.bossActive){
   if(this.player.x<RIOT9.triggerX)return;
   this.bossActive=true;this.riot9.activate(this.elapsed);this.lockArena();
  }
  // Correct genuine overshoot only; never repeatedly assign position at a boundary.
  if(s.x<RIOT9.minX||s.x>RIOT9.maxX){
   const x=Phaser.Math.Clamp(s.x,RIOT9.minX,RIOT9.maxX);
   (s.body as Phaser.Physics.Arcade.Body).reset(x,s.y);
  }
  const frame=this.riot9.update({now:this.elapsed,x:s.x,y:s.y,playerX:this.player.x,playerY:this.player.y,hp:e.hp});
  s.setVelocityX(frame.velocity);s.setFlipX(frame.facing<0);
  if(frame.state==='enrage')e.attackUntil=0;
  if(frame.fire)this.riot9Fire(e,frame.fire);
  this.drawBossWarning(s,frame);this.updateEnemyAnimation(e);
 }
 private updateEnemies(){
  for(const e of this.enemies){const s=e.sprite;if(!s.active)continue;if(e.dead){if(this.elapsed>=e.cleanupAt)s.destroy();continue;}const dx=this.player.x-s.x,dy=this.player.y-s.y,dist=Math.abs(dx);if(e.kind==='boss'){this.updateRiot9(e);continue;}
   if(e.kind==='thug'){if(s.x>e.homeX+95)e.direction=-1;if(s.x<e.homeX-95)e.direction=1;s.setVelocityX(e.direction*(dist<300?75:45));if(this.elapsed>=e.attackUntil)s.setFlipX(e.direction<0);}
   else if(e.kind==='drone'){const tx=e.homeX+Math.sin(this.elapsed/1200+e.homeX)*55,ty=e.homeY+Math.sin(this.elapsed/420+e.homeX)*18;s.setVelocity((tx-s.x)*4,(ty-s.y)*4);if(this.elapsed>=e.attackUntil&&Math.abs(dx)>3)s.setFlipX(dx<0);}
   else if(e.kind==='turret'&&this.elapsed>=e.attackUntil&&Math.abs(dx)>3)s.setFlipX(dx<0);
   if(dist<=620&&this.elapsed>=e.nextFire&&Math.abs(dy)<=300){
    s.setFlipX(dx<0); // All four source sprites face right; mirror toward the shot.
    const angle=Math.atan2(dy,dx),speed=240;this.projectile(this.hostile,s.x+Math.cos(angle)*22,s.y+Math.sin(angle)*10,Math.cos(angle)*speed,Math.sin(angle)*speed,10,0xff477c,2500); 
    this.combatFx.muzzle(s.x+Math.cos(angle)*22,s.y+Math.sin(angle)*10,angle,0xff477c);
    audio.effect(e.kind==='thug'?'enemies/hollow-fire':e.kind==='drone'?'enemies/drone-fire':'enemies/turret-fire',s.x,s.y,.85);
    e.nextFire=this.elapsed+(e.kind==='turret'?1400:e.kind==='drone'?1550:1800);
    e.attackUntil=this.elapsed+250;
   }
   this.updateEnemyAnimation(e);
  }
 }
 private updatePlayerAnimation(body:Phaser.Physics.Arcade.Body,axis:number){
  let key:string;
  if(this.elapsed<this.dashUntil)key='ghost-dash';
  else if(this.elapsed<this.hurtAnimUntil)key='ghost-hurt';
  else if(body.velocity.y < -10)key='ghost-jump';
  else if(!body.blocked.down&&!body.touching.down)key='ghost-fall';
  else if(axis)key='ghost-run';
  else if(this.elapsed<this.shootAnimUntil)key='ghost-shoot';
  else key='ghost-idle';
  if(this.player.anims.currentAnim?.key!==key)this.player.play(key);
 }
 private updateMachineAudio(){
  const cues={thug:'enemies/hollow-glitch',drone:'enemies/drone-motor',turret:'enemies/turret-servo',boss:'enemies/boss-step'} as const;
  const intervals={thug:1350,drone:480,turret:1800,boss:520};
  for(const kind of ['thug','drone','turret','boss'] as const){
   if(this.elapsed<this.machineAt[kind]||(kind==='boss'&&!this.bossActive))continue;
   let nearest:Enemy|undefined,dist=480;
   for(const e of this.enemies){if(e.kind!==kind||e.dead||!e.sprite.active)continue;if(kind==='boss'&&Math.abs(e.sprite.body!.velocity.x)<2)continue;const d=Math.hypot(e.sprite.x-this.player.x,e.sprite.y-this.player.y);if(d<dist){nearest=e;dist=d;}}
   this.machineAt[kind]=this.elapsed+(nearest?intervals[kind]:250);
   if(nearest)audio.effect(cues[kind],nearest.sprite.x,nearest.sprite.y,kind==='boss'?.7:.35);
  }
 }
 private renderHud(){const boss=this.enemies.find(e=>e.kind==='boss' && !e.dead);hud(this.hp,weapons[this.weapon].name,this.ammo[this.weapon],this.score,this.player.x/5535,this.bossActive&&boss&&!this.bossDefeated?boss.hp:null,BOSS_HP,this.bossDefeated);}
 update(_time:number,delta:number){
  const dt=Math.min(delta,40);
  this.environmentFx.update(dt,this.bossDefeated);
  this.combatFx.update(dt,this.state==='paused',this.hp);
  if(Phaser.Input.Keyboard.JustDown(this.keys.esc)){if(this.state==='playing')this.pause();else if(this.state==='paused')this.resume();}
  if(this.state!=='playing')return;this.elapsed+=dt;audio.listener(this.player.x,this.player.y);
  const k=this.keys,body=this.player.body as Phaser.Physics.Arcade.Body;const left=k.a.isDown||k.left.isDown||touch.has('left'),right=k.d.isDown||k.right.isDown||touch.has('right');const axis=Number(right)-Number(left);if(axis)this.facing=axis;
  const grounded=body.blocked.down||body.touching.down;
  if(grounded)this.lastGrounded=this.elapsed;
  if(grounded&&!this.wasGrounded)audio.effect('player/land',undefined,undefined,.7);this.wasGrounded=grounded;
  if(grounded&&axis&&this.elapsed>=this.stepAt&&this.elapsed>=this.dashUntil){this.stepAt=this.elapsed+260;this.stepAlternate=!this.stepAlternate;audio.effect(this.stepAlternate?'player/step-1':'player/step-2',undefined,undefined,.55);}
  const jump=Phaser.Input.Keyboard.JustDown(k.space)||Phaser.Input.Keyboard.JustDown(k.up)||Phaser.Input.Keyboard.JustDown(k.w)||taps.has('jump');const dash=Phaser.Input.Keyboard.JustDown(k.shift)||taps.has('dash');taps.clear();
  if(jump&&this.elapsed-this.lastGrounded<95){this.player.setVelocityY(-520);this.lastGrounded=-1000;sound('jump');}
  if(dash&&this.elapsed>=this.dashReady){this.dashUntil=this.elapsed+150;this.dashReady=this.elapsed+1000;sound('dash');this.sparks.explode(10,this.player.x,this.player.y);} 
  this.player.setVelocityX(this.elapsed<this.dashUntil?this.facing*610:axis*250);this.player.setFlipX(this.facing<0);if(this.player.x<18){this.player.setX(18);this.player.setVelocityX(0);}if(this.player.x>WORLD-18){this.player.setX(WORLD-18);this.player.setVelocityX(0);} 
  if(this.elapsed<this.invulnerableUntil)this.player.setAlpha(Math.floor(this.elapsed/70)%2?.35:1);else this.player.setAlpha(1);
  for(const [i,key] of [k.one,k.two,k.three].entries())if(Phaser.Input.Keyboard.JustDown(key)&&this.unlocked[i]&&this.ammo[i]>0){if(this.weapon!==i)audio.effect('ui/switch');this.weapon=i;}
  if(k.j.isDown||touch.has('fire'))this.shoot();this.updatePlayerAnimation(body,axis);this.combatFx.dash(this.player,this.facing,this.elapsed<this.dashUntil,dt);this.updateEnemies();audio.setEncounter(this.bossActive,this.bossDefeated);this.updateMachineAudio();
  for(const group of [this.shots,this.hostile])for(const child of [...group.getChildren()]){const b=child as Sprite;if(this.elapsed>b.getData('expires')||b.x<0||b.x>WORLD||b.y<-50||b.y>HEIGHT+60)b.destroy();}
  if(this.player.y>HEIGHT+70){this.hp=0;this.end(false);return;}
  if(this.bossDefeated&&this.player.x>5535){this.score+=1000;this.end(true);return;}
  if(this.bossActive&&this.player.x<RIOT9.leftGate+22){const vy=body.velocity.y;body.reset(RIOT9.leftGate+22,this.player.y);this.player.setVelocityY(vy);}
  if(!this.bossDefeated&&this.player.x>5500){this.player.setX(5500);this.player.setVelocityX(0);} 
  this.renderHud();
 }
}
