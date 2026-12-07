import Phaser from 'phaser';
import {WIDTH,HEIGHT,GROUND,weapons} from './config';
import {makeTextures} from './art';
import {preloadEnvironment,createEnvironment,drawTerrain,drawSignalRelay} from './world/environment';
import {audio,sound} from './audio';
import {CombatEffects, preloadEffects} from './effects/combatEffects';
import {EnvironmentEffects} from './effects/environmentEffects';
import {installEffectsQuality} from './effects/quality';
import {GHOST_TEXTURE,GHOST_FRAME_SIZE,registerGhostAnimations} from './animations/playerAnimations';
import {ENEMY_SHEETS, registerEnemyAnimations} from './animations/enemyAnimations';
import {Riot9Controller,type BossFire,type BossFrame} from './bosses/riot9';
import {phase,hud,touch,taps,setAction,setAudioPause,setDistrict,setLevelAction,type Phase} from './ui';

import {LEVELS,type District,type SpawnKind,type TransitEnemy,type CorporateEnemy} from './levels/definitions';
import {entryLoadout,unlockTransit,unlockCorporate,isUnlocked,normalize,type Loadout,type Checkpoint} from './levels/progression';
import {SwitchbackController} from './bosses/switchback';
import {preloadTransit,createTransit,drawTransitTerrain} from './world/transitEnvironment';
import {TRANSIT_ENEMIES,preloadTransitEnemies,registerTransitAnimations} from './animations/transitAnimations';

import {AegisController} from './bosses/aegis';
import {CORPORATE_ENEMIES,preloadCorporateEnemies,registerCorporateAnimations} from './animations/corporateAnimations';
import {preloadCorporate,createCorporate,drawCorporateTerrain} from './world/corporateEnvironment';

type Sprite=Phaser.Physics.Arcade.Sprite;
type Keys=Record<'a'|'d'|'left'|'right'|'space'|'up'|'w'|'j'|'shift'|'one'|'two'|'three'|'esc',Phaser.Input.Keyboard.Key>;
interface Enemy {sprite:Sprite;kind:SpawnKind;id:number;hp:number;homeX:number;homeY:number;nextFire:number;direction:number;attackUntil:number;hurtUntil:number;dead:boolean;cleanupAt:number;windup:number;beamAim?:number;}
const isBoss=(kind:SpawnKind)=>kind==='boss'||kind==='switchback'||kind==='aegis';
const isTransit=(kind:SpawnKind):kind is TransitEnemy=>kind in TRANSIT_ENEMIES;
const isCorporate=(kind:SpawnKind):kind is CorporateEnemy=>kind in CORPORATE_ENEMIES;
const ENEMY_DEATH_TIME: Record<SpawnKind, number> = { thug: 700, drone: 650, turret: 700, boss: 1300,crawler:700,arc:700,blockade:700,switchback:1500,praetorian:700,wraith:700,aberration:700,executioner:700,aegis:1700 };
// Frame artwork is anchored to the original world-space body center.

export class PlayScene extends Phaser.Scene {
 private player!:Sprite;private terrain!:Phaser.Physics.Arcade.StaticGroup;private shots!:Phaser.Physics.Arcade.Group;private hostile!:Phaser.Physics.Arcade.Group;private enemyGroup!:Phaser.Physics.Arcade.Group;private pickups!:Phaser.Physics.Arcade.Group;
 private riot9:Riot9Controller|SwitchbackController=new Riot9Controller();
 private aegis=new AegisController();
 private elevator?:Sprite;private elevatorDir=-1;private panelGroup?:Phaser.Physics.Arcade.StaticGroup;private panels:{id:number;image:Phaser.Physics.Arcade.Image;hp:number;barrierX:number;dead:boolean}[]=[];private corporateArt?:Phaser.GameObjects.Graphics;
 private level=LEVELS[1];private checkpoint?:Checkpoint;private collectedIds=new Set<number>();private entry:Loadout=entryLoadout(1);
 private moving!:Phaser.Physics.Arcade.Group;private movers:{sprite:Sprite;home:number;amplitude:number;speed:number;direction:number}[]=[];
 private hazardArt!:Phaser.GameObjects.Graphics;private checkpointMarkers:Phaser.GameObjects.Text[]=[];private arcWarnings!:Phaser.GameObjects.Graphics;private lastSummon=0;
 private get arena(){return this.level.arena;}
 private snapshot():Loadout{return normalize({weapon:this.weapon,ammo:this.ammo,unlocked:this.unlocked,score:this.score,hp:this.hp});}

 private arenaGates:Phaser.Physics.Arcade.Image[]=[];
 private arenaArt!:Phaser.GameObjects.Graphics;
 private bossWarning!:Phaser.GameObjects.Graphics;
 private bossNotice!:Phaser.GameObjects.Text;
 private shootAnimUntil=0;private hurtAnimUntil=0;
 private stepAt=0;private stepAlternate=false;private wasGrounded=true;private machineAt:Record<Exclude<SpawnKind,CorporateEnemy>,number>={thug:0,drone:0,turret:0,boss:0,crawler:0,arc:0,blockade:0,switchback:0};
 private enemies:Enemy[]=[];private keys!:Keys;private state:Phase='ready';private hp=100;private score=0;private weapon=0;private ammo=[Infinity,0,0];private unlocked=[true,false,false];private facing=1;private lastShot=0;private invulnerableUntil=0;private dashUntil=0;private dashReady=0;private bossDefeated=false;private combatFx!:CombatEffects;private environmentFx!:EnvironmentEffects;private elapsed=0;private lastGrounded=0;private exit!:Phaser.GameObjects.Text;private bossActive=false;private sparks!:Phaser.GameObjects.Particles.ParticleEmitter;
 constructor(){super('Play');}
 preload(){
  preloadEnvironment(this);preloadTransit(this);preloadTransitEnemies(this);preloadCorporate(this);preloadCorporateEnemies(this);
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
 create(data?:{autoStart?:boolean;district?:District;loadout?:Loadout;checkpoint?:Checkpoint}){
  this.level=LEVELS[data?.district&&isUnlocked(data.district)?data.district:1];this.checkpoint=this.level.id!==1?data?.checkpoint:undefined;this.aegis=new AegisController();this.elevator=undefined;this.elevatorDir=-1;this.panelGroup=undefined;this.panels=[];this.corporateArt=undefined;
  this.entry=normalize(data?.loadout??entryLoadout(this.level.id));this.collectedIds=new Set(this.checkpoint?.collectedIds??[]);this.movers=[];this.checkpointMarkers=[];this.lastSummon=0;
  this.riot9=this.level.id===2?new SwitchbackController():new Riot9Controller();this.arenaGates=[];
  audio.reset();audio.setDistrict(this.level.id);setDistrict(this.level.id);this.stepAt=0;this.stepAlternate=false;this.wasGrounded=true;this.machineAt={thug:0,drone:0,turret:0,boss:0,crawler:0,arc:0,blockade:0,switchback:0};
  this.events.once('shutdown',()=>{audio.reset();setAudioPause(()=>{});});
  this.state='ready';this.hp=100;this.score=0;this.weapon=0;this.ammo=[Infinity,0,0];this.unlocked=[true,false,false];this.facing=1;this.lastShot=0;this.invulnerableUntil=0;this.dashUntil=0;this.dashReady=0;this.bossDefeated=false;this.bossActive=false;this.enemies=[];this.elapsed=0;this.lastGrounded=-1000;this.shootAnimUntil=0;this.hurtAnimUntil=0;
  const initial=this.checkpoint?.loadout??this.entry;this.hp=initial.hp;this.score=initial.score;this.weapon=initial.weapon;this.ammo=[...initial.ammo];this.unlocked=[...initial.unlocked];
  this.physics.world.setBounds(0,0,this.level.world,HEIGHT+300);makeTextures(this);const anchors=this.level.id===1?createEnvironment(this):this.level.id===2?createTransit(this,this.level):createCorporate(this,this.level);registerGhostAnimations(this);registerEnemyAnimations(this);registerTransitAnimations(this);registerCorporateAnimations(this);
  this.terrain=this.physics.add.staticGroup();this.shots=this.physics.add.group({allowGravity:false});this.hostile=this.physics.add.group({allowGravity:false});this.enemyGroup=this.physics.add.group({allowGravity:false});this.pickups=this.physics.add.group({allowGravity:false,immovable:true});
  for(const [left,right] of this.level.segments)this.addPlatform(left,GROUND,right-left,HEIGHT-GROUND+30);
  for(const [x,y,w] of this.level.platforms)this.addPlatform(x,y,w,18);
  for(const [i,[left,right]] of this.level.segments.slice(0,-1).entries()){void left;const g=this.add.graphics().setDepth(-1);if(this.level.id===1){g.fillStyle(0xff376a,.15).fillRect(right,GROUND+30,110,65);for(let j=0;j<6;j++){g.fillStyle(0xff386b,.5).fillRect(right+j*20,GROUND+50,9,2);}}else{const width=this.level.segments[i+1][0]-right;g.fillStyle(0x171c24).fillRect(right,GROUND+12,width,HEIGHT-GROUND);g.fillStyle(0x725d44).fillRect(right,GROUND+26,width,4).fillRect(right,GROUND+44,width,4);for(let x=right+5;x<right+width-5;x+=21)g.fillStyle(0x454951).fillRect(x,GROUND+21,8,32);}}
  this.player=this.physics.add.sprite(this.checkpoint?.x??100,GROUND-24,GHOST_TEXTURE,0).setDepth(5).setCollideWorldBounds(false);
  (this.player.body as Phaser.Physics.Arcade.Body).setSize(24,46).setOffset(20,10);
  this.player.play('ghost-idle');
  for(const [id,[kind,x,y]] of this.level.enemies.entries())if(!this.checkpoint?.deadIds.includes(id))this.spawnEnemy(kind,x,y,id);
  for(const [id,[x,y,kind]] of this.level.pickups.entries()){if(this.collectedIds.has(id))continue;const p=this.pickups.create(x,y,kind) as Sprite;p.setDepth(3).setData('kind',kind).setData('pickupId',id);this.tweens.add({targets:p,y:y-5,duration:850,yoyo:true,repeat:-1,ease:'Sine.inOut'});}
  this.exit=this.add.text(this.level.exitX,GROUND-150,'RELAY LOCKED',{fontFamily:'monospace',fontSize:'16px',color:'#ff418e',backgroundColor:'#15192c',padding:{x:8,y:6}}).setOrigin(.5).setDepth(1);
  if(this.level.id===1){this.exit.setY(GROUND-115);drawSignalRelay(this);}
  this.arenaArt=this.add.graphics().setDepth(3.5);
  this.bossWarning=this.add.graphics().setDepth(8.5);
  this.bossNotice=this.add.text(WIDTH/2,96,'',{fontFamily:'monospace',fontSize:'15px',fontStyle:'bold',color:'#ffce78',backgroundColor:'#141520',padding:{x:9,y:5}}).setOrigin(.5).setScrollFactor(0).setDepth(12).setVisible(false);
  this.createTransitMechanics();if(this.level.id===3)this.createCorporateMechanics();
  this.physics.add.collider(this.player,this.terrain);this.physics.add.collider(this.shots,this.terrain,(a)=>{const b=a as Sprite;this.combatFx.impact(b.x,b.y,b.getData('fxColor') as number,b.rotation);audio.effect('combat/terrain-impact',b.x,b.y,.35);b.destroy();});this.physics.add.collider(this.hostile,this.terrain,(a)=>{const b=a as Sprite;this.combatFx.impact(b.x,b.y,b.getData('fxColor') as number,b.rotation);audio.effect('combat/terrain-impact',b.x,b.y,.35);b.destroy();});
  this.physics.add.overlap(this.shots,this.enemyGroup,(a,b)=>this.hitEnemy(a as Sprite,b as Sprite));
  this.physics.add.overlap(this.player,this.hostile,(_a,b)=>{const shot=b as Sprite;const damage=shot.getData('damage') as number;this.combatFx.impact(shot.x,shot.y,0xff477c,shot.rotation);shot.destroy();this.hurt(damage);});
  this.physics.add.overlap(this.player,this.enemyGroup,(_a,b)=>{const enemySprite=b as Sprite;if(!enemySprite.body || !(enemySprite.body as Phaser.Physics.Arcade.Body).enable)return;this.hurt(isBoss(enemySprite.getData('kind') as SpawnKind)?22:12);});
  this.physics.add.overlap(this.player,this.pickups,(_a,b)=>this.collect(b as Sprite));
  this.keys=this.input.keyboard!.addKeys({a:'A',d:'D',left:'LEFT',right:'RIGHT',space:'SPACE',up:'UP',w:'W',j:'J',shift:'SHIFT',one:'ONE',two:'TWO',three:'THREE',esc:'ESC'}) as Keys;
  this.input.keyboard!.addCapture(['SPACE','UP','LEFT','RIGHT','SHIFT']);
  this.cameras.main.setBounds(0,0,this.level.world,HEIGHT).startFollow(this.player,true,.12,.12,-140,0);this.cameras.main.setBackgroundColor('#101020');
  this.sparks=this.add.particles(0,0,'bullet',{emitting:false,speed:{min:50,max:210},angle:{min:0,max:360},lifespan:240,scale:{start:.55,end:0},alpha:{start:1,end:0}}).setDepth(8);
  this.combatFx=new CombatEffects(this);this.environmentFx=new EnvironmentEffects(this,anchors,[...this.level.segments.map(([a,b])=>[a,GROUND,b-a]),...this.level.platforms],this.level.exitX,this.level.id===1);installEffectsQuality();
  setAudioPause(()=>{if(this.state==='playing')this.pause();});
  setLevelAction(id=>{if(isUnlocked(id))this.scene.restart({district:id});});
  setAction(()=>{if(this.state==='ready')this.begin();else if(this.state==='paused')this.resume();else if(this.state==='won'&&this.level.id!==3){const next:District=this.level.id===1?2:3;this.scene.restart({district:next,autoStart:true,loadout:entryLoadout(next)});}else if(this.state==='dead'||this.state==='won')this.scene.restart({district:this.level.id,autoStart:true,loadout:this.entry,checkpoint:this.state==='dead'?this.checkpoint:undefined});});
  this.physics.pause();phase('ready');this.renderHud();if(data?.autoStart)this.begin();
 }
 private addPlatform(x:number,y:number,w:number,h:number){
  const p=this.terrain.create(x+w/2,y+h/2,'tile') as Phaser.Physics.Arcade.Image;p.setDisplaySize(w,h).refreshBody().setVisible(false);
  if(this.level.id===1)drawTerrain(this,x,y,w,h);else if(this.level.id===2)drawTransitTerrain(this,x,y,w,h);else drawCorporateTerrain(this,x,y,w,h);
 }
 private configureEnemyBody(kind: SpawnKind, body: Phaser.Physics.Arcade.Body) {
  if(isCorporate(kind)){const [w,h,x,y]=CORPORATE_ENEMIES[kind].body;body.setSize(w,h).setOffset(x,y);}
  else if(isTransit(kind)){const [w,h,x,y]=TRANSIT_ENEMIES[kind].body;body.setSize(w,h).setOffset(x,y);}
  else if (kind === 'thug') body.setSize(36,48).setOffset(14,8);
  else if (kind === 'drone') body.setSize(48,28).setOffset(8,18);
  else if (kind === 'turret') body.setSize(42,48).setOffset(11,8);
  else body.setSize(98,96).setOffset(15,16);
 }
 private playIfNeeded(sprite: Sprite, key: string) {
  if (sprite.anims.currentAnim?.key !== key) sprite.play(key);
 }
 private spawnEnemy(kind:SpawnKind,x:number,y:number,id=-1){
  const sprite=this.enemyGroup.create(x,y,kind,0) as Sprite;sprite.setDepth(isBoss(kind)?5:4).setData('kind',kind);(sprite.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
  this.configureEnemyBody(kind, sprite.body as Phaser.Physics.Arcade.Body);
  sprite.setFlipX(kind==='thug'||this.player.x<x);
  if(isTransit(kind)||isCorporate(kind))this.playIfNeeded(sprite,kind+'-idle');
  else if (kind === 'thug') this.playIfNeeded(sprite, 'thug-idle');
  else if (kind === 'drone') this.playIfNeeded(sprite, 'drone-hover');
  else if (kind === 'turret') this.playIfNeeded(sprite, 'turret-idle');
  else this.playIfNeeded(sprite, 'boss-idle');
  this.enemies.push({sprite,kind,id,hp:isCorporate(kind)?CORPORATE_ENEMIES[kind].hp:isTransit(kind)?TRANSIT_ENEMIES[kind].hp:kind==='boss'?this.arena.hp:kind==='thug'?46:kind==='drone'?35:65,homeX:x,homeY:y,nextFire:500+Math.random()*900,direction:-1,attackUntil:0,hurtUntil:0,dead:false,cleanupAt:0,windup:0});
 }
 private begin(){this.state='playing';this.physics.resume();phase('playing');}
 private resume(){this.state='playing';this.physics.resume();this.player.anims.resume();for(const e of this.enemies)if(e.sprite.active)e.sprite.anims.resume();phase('playing');}
 private pause(){this.state='paused';this.physics.pause();this.player.anims.pause();for(const e of this.enemies)if(e.sprite.active)e.sprite.anims.pause();phase('paused');}
 private end(won:boolean){if(this.state!=='playing')return;this.state=won?'won':'dead';if(won&&this.level.id===1)unlockTransit(this.snapshot());if(won&&this.level.id===2)unlockCorporate(this.snapshot());this.physics.pause();this.bossWarning.clear();this.arcWarnings.clear();this.bossNotice.setVisible(false);this.player.setAlpha(1);this.player.play(won?'ghost-idle':'ghost-death',true);this.renderHud();phase(this.state,this.score);sound(won?'win':'death');}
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
  this.score += isBoss(e.kind) ? 2000 : e.kind==='turret' ? 200 : 150;
  this.sparks.explode(isBoss(e.kind)?50:18,target.x,target.y);
  this.combatFx.destroyEnemy(target.x,target.y,isBoss(e.kind));
  audio.effect(isBoss(e.kind)?'combat/boss-explosion':'combat/explosion',target.x,target.y,isBoss(e.kind)?1:.8);
  const body = target.body as Phaser.Physics.Arcade.Body;
  body.enable = false;
  target.setVelocity(0,0);
  if(isTransit(e.kind)||isCorporate(e.kind))this.playIfNeeded(target,e.kind+'-death');
  else if (e.kind === 'thug') this.playIfNeeded(target, 'thug-death');
  else if (e.kind === 'drone') this.playIfNeeded(target, 'drone-death');
  else if (e.kind === 'turret') this.playIfNeeded(target, 'turret-death');
  else this.playIfNeeded(target, 'boss-death');
  if(isBoss(e.kind)){this.riot9.destroy();this.aegis.destroy();if(this.level.id!==1)for(const n of this.enemies)if(n.id===-1&&!n.dead){n.dead=true;n.cleanupAt=this.elapsed;n.sprite.destroy();}this.releaseArena();for(const child of [...this.hostile.getChildren()]){const shot=child as Sprite;if(shot.getData('bossOwned'))shot.destroy();}this.bossDefeated=true;this.bossActive=false;audio.setEncounter(false,true);audio.effect('ui/relay',target.x,target.y,.9);this.exit.setText('RELAY OFFLINE →').setColor('#59f5e6');this.cameras.main.shake(280,.012);}
 }
 private hitEnemy(shot:Sprite,target:Sprite){
  if(!shot.active||!target.active)return;const e=this.enemies.find(e=>e.sprite===target);if(!e||e.dead)return;if(isBoss(e.kind)&&!this.bossActive){this.combatFx.impact(shot.x,shot.y,shot.getData('fxColor') as number,shot.rotation);shot.destroy();return;}let damage=shot.getData('damage') as number;if(e.kind==='blockade'){const front=target.flipX?-1:1;const vx=(shot.body as Phaser.Physics.Arcade.Body).velocity.x;if(Math.sign(vx)===-front)damage=Math.max(1,Math.round(damage*.30));}e.hp-=damage;this.combatFx.impact(shot.x,shot.y,shot.getData('fxColor') as number,shot.rotation,damage);audio.effect('combat/impact',shot.x,shot.y,.65);shot.destroy();this.sparks.explode(7,target.x,target.y);e.hurtUntil=this.elapsed+120;target.setTintFill(0xffffff);this.time.delayedCall(75,()=>{if(target.active)target.clearTint();});
  if(e.hp<=0)this.killEnemy(e,target);
 }
 private hurt(damage:number){if(this.state!=='playing'||this.elapsed<this.invulnerableUntil||this.elapsed<this.dashUntil)return;this.hp=Math.max(0,this.hp-damage);this.combatFx.playerHurt();this.invulnerableUntil=this.elapsed+850;this.hurtAnimUntil=this.elapsed+150;this.cameras.main.shake(120,.006);sound('hit');if(this.hp<=0)this.end(false);}
 private collect(p:Sprite){if(!p.active)return;const kind=p.getData('kind');if(kind==='health'){if(this.hp===100)return;this.hp=Math.min(100,this.hp+35);}else{const n=kind==='smg'?1:2;this.unlocked[n]=true;this.ammo[n]+=n===1?110:22;this.weapon=n;}this.collectedIds.add(p.getData('pickupId') as number);this.score+=50;this.sparks.explode(10,p.x,p.y);p.destroy();sound('pickup',kind==='health'?0:1);}
 private updateEnemyAnimation(e: Enemy) {
  const s = e.sprite;
  if (!s.active) return;
  if (e.dead) return;
  if(isCorporate(e.kind)){const k=e.kind;let pose='idle';if(this.elapsed<e.attackUntil)pose='attack';else if(this.elapsed<e.hurtUntil&&k!=='aegis')pose='hurt';else if(Math.abs(s.body!.velocity.x)>5&&k!=='wraith')pose='run';else if(k==='aegis'&&e.hp<=510)pose='enraged';this.playIfNeeded(s,k+'-'+pose);return;}
  if(isTransit(e.kind)){const k=e.kind;let pose='idle';if(this.elapsed<e.attackUntil)pose='attack';else if(this.elapsed<e.hurtUntil&&k!=='switchback')pose='hurt';else if(Math.abs(s.body!.velocity.x)>5&&k!=='arc')pose='run';else if(k==='switchback'&&e.hp<=this.arena.hp/2)pose='enraged';this.playIfNeeded(s,k+'-'+pose);return;}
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
  else if (e.hp <= this.arena.hp/2) this.playIfNeeded(s, 'boss-enraged');
  else this.playIfNeeded(s, 'boss-idle');
 }
 private lockArena(){
  for(const x of [this.arena.leftGate,this.arena.rightGate]){
   const top=-80,height=GROUND-top;
   const gate=this.terrain.create(x,top+height/2,'tile') as Phaser.Physics.Arcade.Image;
   gate.setDisplaySize(this.arena.gateWidth,height).refreshBody().setVisible(false);
   this.arenaGates.push(gate);
   this.arenaArt.fillStyle(0x182532,.85).fillRect(x-10,0,20,GROUND);
   this.arenaArt.lineStyle(2,0xff477c,.9).lineBetween(x-9,0,x-9,GROUND).lineBetween(x+9,0,x+9,GROUND);
   for(let y=0;y<GROUND;y+=24){this.arenaArt.fillStyle(0xffce78,.8).fillRect(x-7,y,14,3);}
  }
  this.exit.setText('ARENA LOCKED').setColor('#ff418e');
  audio.effect('enemies/turret-servo',this.arena.leftGate,GROUND-40,.8);
 }
 private releaseArena(){
  for(const gate of this.arenaGates)gate.destroy();
  this.arenaGates=[];this.arenaArt.clear();this.bossWarning.clear();this.bossNotice.setVisible(false);
 }
 private drawBossWarning(s:Sprite,frame:BossFrame){
  const g=this.bossWarning;g.clear();this.bossNotice.setVisible(frame.warning!==null);
  if(!frame.warning)return;
  const labels={burst:'RIOT-9 // BURST FIRE — MOVE',spread:'RIOT-9 // SPREAD VOLLEY — EVADE',shockwave:'RIOT-9 // GROUND SHOCKWAVE — JUMP',enrage:'RIOT-9 // OVERDRIVE ENGAGED'};
  this.bossNotice.setText(labels[frame.warning].replace('RIOT-9',this.level.bossName));
  if(frame.warning==='enrage'){
   g.lineStyle(3,0xff477c,.8).strokeCircle(s.x,s.y,75);return;
  }
  if(frame.warning==='shockwave'){
   g.fillStyle(0xff477c,.18).fillRect(this.arena.leftGate+10,GROUND-24,this.arena.rightGate-this.arena.leftGate-20,24);
   g.lineStyle(2,0xffce78,.9).lineBetween(this.arena.leftGate+10,GROUND-13,this.arena.rightGate-10,GROUND-13);return;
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
  audio.effect(e.kind==='switchback'?'enemies/switchback-fire':'enemies/boss-fire',s.x,s.y,.9);
  if(e.kind==='switchback'&&fire.enraged&&fire.attack==='shockwave'&&this.elapsed-this.lastSummon>4500&&this.enemies.filter(n=>n.id===-1&&!n.dead).length<2){this.lastSummon=this.elapsed;for(const dir of [-1,1])this.spawnEnemy('crawler',Phaser.Math.Clamp(s.x+dir*115,this.arena.minX,this.arena.maxX),GROUND-16);}
  e.attackUntil=this.elapsed+440;
  const key=e.kind==='switchback'?'switchback-attack':'boss-attack';if(!s.anims.isPlaying||s.anims.currentAnim?.key!==key)s.play(key);
 }
 private updateRiot9(e:Enemy){
  const s=e.sprite;
  if(!this.bossActive){
   if(this.player.x<this.arena.triggerX)return;
   this.bossActive=true;this.riot9.activate(this.elapsed);this.lockArena();
  }
  // Correct genuine overshoot only; never repeatedly assign position at a boundary.
  if(s.x<this.arena.minX||s.x>this.arena.maxX){
   const x=Phaser.Math.Clamp(s.x,this.arena.minX,this.arena.maxX);
   (s.body as Phaser.Physics.Arcade.Body).reset(x,s.y);
  }
  const frame=this.riot9.update({now:this.elapsed,x:s.x,y:s.y,playerX:this.player.x,playerY:this.player.y,hp:e.hp});
  s.setVelocityX(frame.velocity);s.setFlipX(frame.facing<0);
  if(frame.state==='enrage')e.attackUntil=0;
  if(frame.fire)this.riot9Fire(e,frame.fire);
  this.drawBossWarning(s,frame);this.updateEnemyAnimation(e);
 }
 private updateEnemies(){
  this.arcWarnings.clear();
  for(const e of this.enemies){const s=e.sprite;if(!s.active)continue;if(e.dead){if(this.elapsed>=e.cleanupAt)s.destroy();continue;}const dx=this.player.x-s.x,dy=this.player.y-s.y,dist=Math.abs(dx);if(e.kind==='aegis'){this.updateAegis(e);continue;}if(isBoss(e.kind)){this.updateRiot9(e);continue;}if(isCorporate(e.kind)){this.updateCorporateEnemy(e,dx,dy);continue;}if(isTransit(e.kind)){this.updateTransitEnemy(e,dx,dy);continue;}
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
 private createTransitMechanics(){
  this.arcWarnings=this.add.graphics().setDepth(8);this.hazardArt=this.add.graphics().setDepth(2);
  if(this.level.id===1)return;
  this.moving=this.physics.add.group({allowGravity:false,immovable:true});
  for(const [x,y,w,h,amplitude,speed] of this.level.movers){const s=this.moving.create(x,y+h/2,'tl-train') as Sprite;s.setDisplaySize(w,h).setDepth(1);const b=s.body as Phaser.Physics.Arcade.Body;b.setAllowGravity(false).setImmovable(true).setFriction(1,0);b.setSize(148,38);this.movers.push({sprite:s,home:x,amplitude,speed,direction:1});}
  this.physics.add.collider(this.player,this.moving);this.physics.add.collider(this.shots,this.moving,a=>(a as Sprite).destroy());this.physics.add.collider(this.hostile,this.moving,a=>(a as Sprite).destroy());
  for(const x of this.level.checkpoints){const active=(this.checkpoint?.x??0)>=x;this.checkpointMarkers.push(this.add.text(x,GROUND-80,active?'CHECKPOINT SAVED':'CHECKPOINT',{fontFamily:'monospace',fontSize:'13px',color:active?'#59f5e6':'#ffce78',backgroundColor:'#141c26',padding:{x:6,y:4}}).setOrigin(.5).setDepth(2));}
 }
 private updateTransitMechanics(_dt:number){
  if(this.level.id===1)return;
  for(const m of this.movers){const s=m.sprite;const target=m.home+m.amplitude*m.direction;const gap=target-s.x;if(Math.abs(gap)<2){m.direction*=-1;s.setVelocityX(0);}else s.setVelocityX(Math.sign(gap)*Math.min(m.speed,Math.abs(gap)*12));}
  const g=this.hazardArt;g.clear();const b=this.player.body as Phaser.Physics.Arcade.Body;
  for(const [x,w,offset] of this.level.hazards){const cycle=(this.elapsed+offset)%3300,active=cycle>=2400,warning=cycle>=1700;g.fillStyle(active?0xff477c:warning?0xffce78:0x616b72,active?.25:.16).fillRect(x,GROUND-12,w,12);g.lineStyle(2,active?0xff477c:warning?0xffce78:0x616b72,.9).lineBetween(x,GROUND-2,x+w,GROUND-2);
   if(active){for(let i=0;i<w;i+=12)g.lineBetween(x+i,GROUND-2,x+i+5,GROUND-12-(i%3)*4);if(b.right>x&&b.left<x+w&&b.bottom>GROUND-22&&b.top<GROUND)this.hurt(16);}
  }
  if(this.state!=='playing')return;
  for(const [i,x] of this.level.checkpoints.entries())if(x>(this.checkpoint?.x??0)&&this.player.x>=x&&this.player.x<x+340&&(b.blocked.down||b.touching.down)){
   this.checkpoint={x,loadout:normalize({...this.snapshot(),hp:100}),deadIds:this.enemies.filter(e=>e.dead&&e.id>=0).map(e=>e.id),collectedIds:[...this.collectedIds],panelIds:this.panels.filter(p=>p.dead).map(p=>p.id)};this.checkpointMarkers[i].setText('CHECKPOINT SAVED').setColor('#59f5e6');audio.effect('ui/checkpoint',x,GROUND-30,.9);
  }
 }
 private updateTransitEnemy(e:Enemy,dx:number,dy:number){
  const s=e.sprite,dist=Math.abs(dx);const k=e.kind;
  if(k==='crawler'||k==='blockade'){
   const segment=this.level.segments.find(([a,b])=>e.homeX>=a&&e.homeX<=b);const min=Math.max(segment?segment[0]+28:e.homeX-180,e.homeX-180,e.id===-1?this.arena.leftGate+35:-Infinity),max=Math.min(segment?segment[1]-28:e.homeX+180,e.homeX+180,e.id===-1?this.arena.rightGate-35:Infinity);
   const speed=k==='crawler'?155:58,target=Phaser.Math.Clamp(this.player.x,min,max);const gap=target-s.x;const v=dist<440&&Math.abs(gap)>25?Math.sign(gap)*Math.min(speed,Math.abs(gap)*8):0;s.setVelocityX(v);if(Math.abs(dx)>3&&(k==='crawler'||this.elapsed>=e.attackUntil))s.setFlipX(dx<0);
  }else if(k==='arc'){
   const tx=e.homeX+Math.sin(this.elapsed/1200+e.homeX)*65,ty=e.homeY+Math.sin(this.elapsed/500+e.homeX)*12;s.setVelocity((tx-s.x)*4,(ty-s.y)*4);if(Math.abs(dx)>3)s.setFlipX(dx<0);
  }
  if(k==='arc'&&e.windup>0){
   if(this.elapsed<e.windup){this.arcWarnings.lineStyle(2,0xffce78,.65).lineBetween(s.x,s.y,this.player.x,this.player.y);e.attackUntil=this.elapsed+80;}
   else{e.windup=0;e.nextFire=this.elapsed+1700;const a=Math.atan2(dy,dx);for(const o of [-.12,0,.12])this.projectile(this.hostile,s.x+Math.cos(a)*22,s.y,Math.cos(a+o)*285,Math.sin(a+o)*285,12,0xffce78,2400);this.combatFx.muzzle(s.x,s.y,a,0xffce78);audio.effect('enemies/arc-fire',s.x,s.y,.85);e.attackUntil=this.elapsed+300;}
  }else if(dist<480&&Math.abs(dy)<260&&this.elapsed>=e.nextFire){
   if(k==='arc'){e.windup=this.elapsed+650;audio.effect('enemies/arc-charge',s.x,s.y,.8);}
   else if(k==='blockade'){const a=Math.atan2(dy,dx);this.projectile(this.hostile,s.x+Math.cos(a)*26,s.y,Math.cos(a)*250,Math.sin(a)*250,12,0xff477c,2500);this.combatFx.muzzle(s.x,s.y,a,0xff477c);audio.effect('enemies/blockade-fire',s.x,s.y,.8);e.attackUntil=this.elapsed+300;e.nextFire=this.elapsed+1900;}
   else if(k==='crawler'&&dist<65){audio.effect('enemies/crawler-snap',s.x,s.y,.7);e.attackUntil=this.elapsed+250;e.nextFire=this.elapsed+900;}
  }
  this.updateEnemyAnimation(e);
 }
 private createCorporateMechanics(){
  this.corporateArt=this.add.graphics().setDepth(3);
  this.elevator=this.moving.create(6880,415,'cd-lift') as Sprite;this.elevator.setDisplaySize(96,18).setDepth(1);
  const eb=this.elevator.body as Phaser.Physics.Arcade.Body;eb.setAllowGravity(false).setImmovable(true).setFriction(0,1);
  this.panelGroup=this.physics.add.staticGroup();
  for(const [id,x,barrierX] of [[0,3820,4050],[1,4680,4940],[2,5730,5890]]){
   const panel=this.panelGroup.create(x,GROUND-35,'cd-panel') as Phaser.Physics.Arcade.Image;panel.setDepth(2).setDisplaySize(34,48).refreshBody();const dead=this.checkpoint?.panelIds?.includes(id)??false;if(dead)panel.setTint(0x446060);if(dead)(panel.body as Phaser.Physics.Arcade.StaticBody).enable=false;
   this.panels.push({id,image:panel,hp:50,barrierX,dead});
   this.add.text(x,GROUND-78,'SHOOT PANEL',{fontFamily:'monospace',fontSize:'11px',color:'#ffce78',backgroundColor:'#141c26'}).setOrigin(.5).setDepth(2);
  }
  this.physics.add.overlap(this.shots,this.panelGroup,(a,b)=>{const shot=a as Sprite,p=this.panels.find(n=>n.image===b);if(!p||p.dead||!shot.active)return;p.hp-=shot.getData('damage') as number;this.combatFx.impact(shot.x,shot.y,0xffce78,shot.rotation);shot.destroy();if(p.hp<=0){p.dead=true;(p.image.body as Phaser.Physics.Arcade.StaticBody).enable=false;p.image.setTint(0x446060);this.score+=100;this.combatFx.destroyEnemy(p.image.x,p.image.y,false);audio.effect('ui/security-panel',p.image.x,p.image.y,.8);}});
  const g=this.add.graphics().setDepth(-2);g.lineStyle(3,0x83929b,.8).lineBetween(6830,245,6830,450).lineBetween(6930,245,6930,450);this.add.text(6880,230,'LIFT / WAIT FOR CAR',{fontFamily:'monospace',fontSize:'12px',color:'#59f5e6',backgroundColor:'#14202d'}).setOrigin(.5).setDepth(2);
 }
 private updateCorporateMechanics(){
  if(this.elevator){const e=this.elevator,target=this.elevatorDir<0?310:415;const d=target-e.y;if(Math.abs(d)<2){this.elevatorDir*=-1;e.setVelocityY(0);}else e.setVelocityY(Math.sign(d)*Math.min(55,Math.abs(d)*12));}
  const g=this.corporateArt!;g.clear();if(this.state!=='playing')return;const b=this.player.body as Phaser.Physics.Arcade.Body;
  for(const p of this.panels){const x=p.barrierX,t=(this.elapsed+p.id*850)%4400,live=t>=3000,warning=t>=2200;g.fillStyle(0x313842).fillRect(x-7,GROUND-160,14,18).fillRect(x-7,GROUND-8,14,8);if(p.dead){g.fillStyle(0x59f5e6).fillRect(x-3,GROUND-155,6,5);continue;}g.lineStyle(live?5:2,live?0xff477c:warning?0xffce78:0x67747d,live?.95:.5).lineBetween(x,GROUND-142,x,GROUND-8);if(live&&b.right>x-7&&b.left<x+7&&b.bottom>GROUND-142&&b.top<GROUND)this.hurt(18);}
 }
 private updateCorporateEnemy(e:Enemy,dx:number,dy:number){
  const s=e.sprite,k=e.kind,dist=Math.abs(dx),now=this.elapsed;
  if(k==='praetorian'||k==='aberration'){
   const seg=this.level.segments.find(([a,b])=>e.homeX>=a&&e.homeX<=b);const min=Math.max(e.homeX-220,(seg?.[0]??e.homeX-220)+25),max=Math.min(e.homeX+220,(seg?.[1]??e.homeX+220)-25);
   const target=Phaser.Math.Clamp(this.player.x-(k==='praetorian'?Math.sign(dx)*160:0),min,max);const gap=target-s.x;const speed=k==='aberration'?(now<e.attackUntil?260:120):85;s.setVelocityX(dist<520&&(now>=e.attackUntil||k==='aberration')?Math.sign(gap)*Math.min(speed,Math.abs(gap)*6):0);
  }else if(k==='wraith'){
   const tx=e.homeX+Math.sin(now/1000+e.homeX)*65,ty=e.homeY+Math.sin(now/550+e.homeX)*20;s.setVelocity((tx-s.x)*4,(ty-s.y)*4);s.setAlpha(e.windup>0||now<e.attackUntil?1:(now+e.id*170)%3600<900?.24:1);
  }
  if(e.windup>0&&e.beamAim!==undefined)s.setFlipX(Math.cos(e.beamAim)<0);else if(Math.abs(dx)>3&&now>=e.attackUntil)s.setFlipX(dx<0);
  if(e.windup>0){
   const a=e.beamAim??Math.atan2(dy,dx);if(now<e.windup){this.arcWarnings.lineStyle(2,0xffce78,.65).lineBetween(s.x,s.y,s.x+Math.cos(a)*680,s.y+Math.sin(a)*680);}
   else if(k==='executioner'&&now<e.windup+750){const x=s.x,y=s.y;this.arcWarnings.lineStyle(10,0xff477c,.35).lineBetween(x,y,x+Math.cos(a)*650,y+Math.sin(a)*650).lineStyle(3,0xffa8c0,1).lineBetween(x,y,x+Math.cos(a)*650,y+Math.sin(a)*650);const along=dx*Math.cos(a)+dy*Math.sin(a),perp=Math.abs(-dx*Math.sin(a)+dy*Math.cos(a));if(along>0&&along<650&&perp<25)this.hurt(16);e.attackUntil=now+100;}
   else{e.windup=0;e.beamAim=undefined;e.nextFire=now+1900;if(k==='wraith'){for(const off of [-.12,0,.12])this.projectile(this.hostile,s.x,s.y,Math.cos(a+off)*290,Math.sin(a+off)*290,12,0xff477c,2500,e.id===-1);this.combatFx.muzzle(s.x,s.y,a,0xff477c);e.attackUntil=now+350;}}
  }else if(dist<510&&Math.abs(dy)<260&&now>=e.nextFire){
   const a=Math.atan2(dy,dx);if(k==='wraith'||k==='executioner'){e.windup=now+750;e.beamAim=a;audio.effect(k==='wraith'?'enemies/wraith-charge':'enemies/executioner-beam',s.x,s.y,.7);}
   else if(k==='praetorian'){for(const off of [-.09,0,.09])this.projectile(this.hostile,s.x+Math.cos(a)*22,s.y,Math.cos(a+off)*300,Math.sin(a+off)*300,10,0xff477c,2500);this.combatFx.muzzle(s.x,s.y,a,0xff477c);audio.effect('enemies/praetorian-fire',s.x,s.y,.8);e.attackUntil=now+360;e.nextFire=now+1750;}
   else if(k==='aberration'&&dist<180){e.attackUntil=now+350;e.nextFire=now+1250;audio.effect('enemies/aberration-lunge',s.x,s.y,.75);}
  }this.updateEnemyAnimation(e);
 }
 private updateAegis(e:Enemy){
  const s=e.sprite;if(!this.bossActive){if(this.player.x<this.arena.triggerX)return;this.bossActive=true;this.aegis.activate(this.elapsed);this.lockArena();}
  if(s.x<this.arena.minX||s.x>this.arena.maxX)(s.body as Phaser.Physics.Arcade.Body).reset(Phaser.Math.Clamp(s.x,this.arena.minX,this.arena.maxX),s.y);
  const f=this.aegis.update({now:this.elapsed,x:s.x,y:s.y,playerX:this.player.x,playerY:this.player.y,hp:e.hp});s.setVelocity(f.vx,f.vy).setFlipX(f.facing<0);const g=this.bossWarning;g.clear();this.bossNotice.setVisible(f.state==='warning'||f.state==='transition'||f.beam);this.bossNotice.setText(f.state==='transition'?`AEGIS // PHASE ${f.phase}`:`AEGIS // ${f.attack.toUpperCase()} — EVADE`);
  const x=s.x,y=s.y,angle=f.aim;
  if(f.state==='warning'){g.lineStyle(2,0xffce78,.75).lineBetween(x,y,x+Math.cos(angle)*900,y+Math.sin(angle)*900);if(f.attack==='laser')for(const off of [-.45,.45])g.lineStyle(1,0xffce78,.45).lineBetween(x,y,x+Math.cos(angle+off)*900,y+Math.sin(angle+off)*900);}
  if(f.beam){const a=f.beamAngle;g.lineStyle(13,0xff477c,.32).lineBetween(x,y,x+Math.cos(a)*1000,y+Math.sin(a)*1000).lineStyle(4,0xffb1c7,1).lineBetween(x,y,x+Math.cos(a)*1000,y+Math.sin(a)*1000);const dx=this.player.x-x,dy=this.player.y-y,t=dx*Math.cos(a)+dy*Math.sin(a),perp=Math.abs(-dx*Math.sin(a)+dy*Math.cos(a));if(t>0&&t<1000&&perp<25)this.hurt(20);e.attackUntil=this.elapsed+100;}
  if(f.fire){if(f.attack==='summon'){if(this.enemies.filter(n=>n.id===-1&&!n.dead).length<2)this.spawnEnemy('wraith',Phaser.Math.Clamp(x+(this.player.x<x?-210:210),this.arena.minX+65,this.arena.maxX-65),290,-1);}else{const offsets=f.attack==='missiles'?[-.25,0,.25]:[0];for(const off of offsets){const a=angle+off;this.projectile(this.hostile,x+Math.cos(a)*75,y+Math.sin(a)*20,Math.cos(a)*(f.phase===3?355:290),Math.sin(a)*(f.phase===3?355:290),f.attack==='missiles'?16:12,0xff477c,3500,true);}this.combatFx.muzzle(x+Math.cos(angle)*75,y,angle,0xff477c);}audio.effect('enemies/aegis-fire',x,y,.85);e.attackUntil=this.elapsed+400;}
  this.updateEnemyAnimation(e);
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
  const cues={thug:'enemies/hollow-glitch',drone:'enemies/drone-motor',turret:'enemies/turret-servo',boss:'enemies/boss-step',crawler:'enemies/crawler-step',arc:'enemies/arc-motor',blockade:'enemies/blockade-step',switchback:'enemies/switchback-step'} as const;
  const intervals={thug:1350,drone:480,turret:1800,boss:520,crawler:380,arc:550,blockade:650,switchback:600};
  for(const kind of ['thug','drone','turret','boss','crawler','arc','blockade','switchback'] as const){
   if(this.elapsed<this.machineAt[kind]||(isBoss(kind)&&!this.bossActive))continue;
   let nearest:Enemy|undefined,dist=480;
   for(const e of this.enemies){if(e.kind!==kind||e.dead||!e.sprite.active)continue;if((isBoss(kind)||kind==='crawler'||kind==='blockade')&&Math.abs(e.sprite.body!.velocity.x)<2)continue;const d=Math.hypot(e.sprite.x-this.player.x,e.sprite.y-this.player.y);if(d<dist){nearest=e;dist=d;}}
   this.machineAt[kind]=this.elapsed+(nearest?intervals[kind]:250);
   if(nearest)audio.effect(cues[kind],nearest.sprite.x,nearest.sprite.y,isBoss(kind)?.7:.35);
  }
 }
 private renderHud(){const boss=this.enemies.find(e=>isBoss(e.kind) && !e.dead);hud(this.hp,weapons[this.weapon].name,this.ammo[this.weapon],this.score,this.player.x/this.level.exitX,this.bossActive&&boss&&!this.bossDefeated?boss.hp:null,this.arena.hp,this.bossDefeated);}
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
  this.player.setVelocityX(this.elapsed<this.dashUntil?this.facing*610:axis*250);this.player.setFlipX(this.facing<0);if(this.player.x<18){this.player.setX(18);this.player.setVelocityX(0);}if(this.player.x>this.level.world-18){this.player.setX(this.level.world-18);this.player.setVelocityX(0);} 
  if(this.elapsed<this.invulnerableUntil)this.player.setAlpha(Math.floor(this.elapsed/70)%2?.35:1);else this.player.setAlpha(1);
  for(const [i,key] of [k.one,k.two,k.three].entries())if(Phaser.Input.Keyboard.JustDown(key)&&this.unlocked[i]&&this.ammo[i]>0){if(this.weapon!==i)audio.effect('ui/switch');this.weapon=i;}
  if(k.j.isDown||touch.has('fire'))this.shoot();this.updatePlayerAnimation(body,axis);this.combatFx.dash(this.player,this.facing,this.elapsed<this.dashUntil,dt);this.updateTransitMechanics(dt);if(this.level.id===3)this.updateCorporateMechanics();if(this.state!=='playing')return;this.updateEnemies();audio.setEncounter(this.bossActive,this.bossDefeated);this.updateMachineAudio();
  for(const group of [this.shots,this.hostile])for(const child of [...group.getChildren()]){const b=child as Sprite;if(this.elapsed>b.getData('expires')||b.x<0||b.x>this.level.world||b.y<-50||b.y>HEIGHT+60)b.destroy();}
  if(this.player.y>HEIGHT+70){this.hp=0;this.end(false);return;}
  if(this.bossDefeated&&this.player.x>this.level.exitX){this.score+=1000;this.end(true);return;}
  if(this.bossActive&&this.player.x<this.arena.leftGate+22){const vy=body.velocity.y;body.reset(this.arena.leftGate+22,this.player.y);this.player.setVelocityY(vy);}
  if(!this.bossDefeated&&this.player.x>this.level.exitLimit){this.player.setX(this.level.exitLimit);this.player.setVelocityX(0);} 
  this.renderHud();
 }
}
