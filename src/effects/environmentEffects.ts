import Phaser from 'phaser';
import { WIDTH, HEIGHT, GROUND, segments, platforms } from '../config';
import type { EnvironmentAnchors } from '../world/environment';
import { effectsQuality } from './quality';

type Image = Phaser.GameObjects.Image;
interface Drop { x: number; y: number; speed: number; }
interface Splash { x: number; y: number; age: number; }
interface Steam { image: Image; age: number; drift: number; }
const surfaces = [...segments.map(([left,right]) => [left,GROUND,right-left]), ...platforms];

export class EnvironmentEffects {
  private rain: Phaser.GameObjects.Graphics;
  private splashes: Splash[] = [];
  private drops: Drop[] = [];
  private steam: Steam[] = [];
  private signs: { sign: Image; glow: Image }[];
  private relay: Image;
  private clock = 0;
  private steamClock = 0;
  private seed = 28091;
  constructor(private scene: Phaser.Scene, private anchors: EnvironmentAnchors, private levelSurfaces: number[][] = surfaces, private relayX = 5535, private outdoors = true) {
    this.rain = scene.add.graphics().setScrollFactor(0).setDepth(10);
    this.signs = anchors.signs.map((sign, i) => ({ sign, glow: scene.add.image(sign.x, sign.y, 'fx-glow').setTint(i%2 ? 0x59f5e6 : 0xff418e).setScale(1.5).setDepth(-4).setBlendMode(Phaser.BlendModes.ADD).setAlpha(.25) }));
    this.relay = scene.add.image(this.relayX, GROUND - 61, 'fx-glow').setScale(1.9).setDepth(-1.5).setTint(0xff477c).setBlendMode(Phaser.BlendModes.ADD).setAlpha(.35);
  }
  private rand(): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  update(dt: number, relayOffline: boolean): void {
    this.clock += dt;
    const q = effectsQuality(), high = q === 'high', low = q === 'low';
    const desired = this.outdoors ? (high ? 120 : low ? 38 : 75) : 0;
    const cam = this.scene.cameras.main, left = cam.scrollX;
    for (let i = this.drops.length; i < desired; i++) this.drops.push({ x: this.rand()*WIDTH, y: this.rand()*HEIGHT, speed: 210+this.rand()*260 });
    this.drops.length = desired;
    this.rain.clear().lineStyle(1, 0x9dc9ec, high ? .33 : .25);
    for (const drop of this.drops) {
      const oldY = drop.y;
      drop.x -= dt*.07; drop.y += drop.speed*dt/1000;
      if (drop.x < 0) drop.x += WIDTH;
      // Only decorative splashes; query the existing platform coordinates, not physics.
      if (!low && this.splashes.length < (high ? 44 : 18)) {
        const wx = drop.x+left;
        let hit = Infinity;
        for (const [x,y,w] of this.levelSurfaces) if (wx >= x && wx <= x+w && oldY < y && drop.y >= y) hit = Math.min(hit,y);
        if (Number.isFinite(hit)) {
          if (this.rand() < (high ? .65 : .4)) this.splashes.push({ x: wx, y: hit, age: 0 });
          drop.y = -15; drop.x = this.rand()*WIDTH;
        }
      }
      if (drop.y > HEIGHT+15) { drop.y = -15; drop.x = this.rand()*WIDTH; }
      this.rain.lineBetween(drop.x,drop.y,drop.x-4,drop.y+13);
    }
    for (let i=this.splashes.length-1; i>=0; i--) {
      const s=this.splashes[i]; s.age+=dt;
      if (s.age>=180 || low) { this.splashes.splice(i,1); continue; }
      const t=s.age/180, x=s.x-left, y=s.y-1;
      this.rain.lineStyle(1,0xa7d9ef,(1-t)*.5).lineBetween(x,y,x-2-t*4,y-5*Math.sin(t*Math.PI)).lineBetween(x,y,x+2+t*4,y-5*Math.sin(t*Math.PI));
    }
    for (let i=0; i<this.signs.length; i++) {
      const {sign,glow}=this.signs[i];
      // Brief, shallow flicker instead of hard on/off flashes.
      const cycle=(this.clock+i*713)%5700, flicker=cycle>5050&&cycle<5350 ? .78+.12*Math.sin(cycle*.025) : .96+.04*Math.sin(this.clock*.002+i);
      sign.setAlpha(low ? 1 : flicker);
      glow.setVisible(!low && sign.x>=left-100 && sign.x<=left+WIDTH+100).setAlpha(flicker*(high?.38:.22));
    }
    this.relay.setVisible(!low && left+WIDTH>this.relayX-185).setTint(relayOffline?0x59f5e6:0xff477c).setAlpha((relayOffline?.24:.40)*( .8+.2*Math.sin(this.clock*.004)));
    this.steamClock += dt;
    if (this.steamClock >= (high?270:620)) {
      this.steamClock=0;
      const visible=this.anchors.vents.filter(v=>v.x>left-70&&v.x<left+WIDTH+70);
      if (!low && visible.length && this.steam.length<(high?20:7)) {
        const v=visible[Math.floor(this.rand()*visible.length)];
        const image=this.scene.add.image(v.x,v.y,'fx-smoke',0).setDepth(-1).setAlpha(.65).setScale(.7);
        this.steam.push({image,age:0,drift:12+this.rand()*15});
      }
    }
    for(let i=this.steam.length-1;i>=0;i--){
      const s=this.steam[i];s.age+=dt;
      if(low||s.age>=1600){s.image.destroy();this.steam.splice(i,1);continue;}
      const t=s.age/1600;s.image.setFrame(Math.min(3,Math.floor(t*4))).setPosition(s.image.x+s.drift*dt/1000,s.image.y-dt*.032).setScale(.7+t*.8).setAlpha(.65*(1-t));
    }
    // Tiny local arcs by industrial outlets, not a full-screen flash.
    if(high){
      for(const v of this.anchors.vents){
        const t=(this.clock+v.x*7)%4100;if(t>130||v.x<left||v.x>left+WIDTH)continue;
        const x=v.x-left,y=v.y;this.rain.lineStyle(1,0xffc675,(1-t/130)*.65).lineBetween(x,y,x+5,y-8).lineBetween(x+5,y-8,x+9,y-4);
      }
    }
  }
}
