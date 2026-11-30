import Phaser from 'phaser';
import { WIDTH, HEIGHT } from '../config';
import { effectsQuality } from './quality';

type Sprite = Phaser.Physics.Arcade.Sprite;
type Image = Phaser.GameObjects.Image;
const root = '/assets/effects/';
const sheets = [
  ['fx-muzzle', 'muzzle-flashes.png', 64, 64],
  ['fx-projectile', 'projectiles.png', 48, 16],
  ['fx-explosion', 'explosions.png', 96, 96],
  ['fx-impact', 'impact-sparks.png', 32, 32],
  ['fx-smoke', 'smoke.png', 48, 48],
  ['fx-thruster', 'dash-thrusters.png', 48, 48],
] as const;
export function preloadEffects(scene: Phaser.Scene): void {
  for (const [key, name, frameWidth, frameHeight] of sheets) {
    if (!scene.textures.exists(key)) scene.load.spritesheet(key, root + name, { frameWidth, frameHeight });
  }
  for (const [key, name] of [['fx-glow', 'light-glow.png'], ['fx-vignette', 'damage-vignette.png']]) {
    if (!scene.textures.exists(key)) scene.load.image(key, root + name);
  }
}
const palette = [0x59f5e6, 0xffce78, 0xf45eff, 0xff477c];
function weaponIndex(color: number): number { const i = palette.indexOf(color); return i < 0 ? 3 : i; }
interface Burst {
  image: Image; age: number; life: number; delay: number; first: number; count: number;
  alpha: number; fade: boolean; vx: number; vy: number; scale: number; growth: number;
}
interface Ring { x: number; y: number; age: number; life: number; radius: number; color: number; }
interface NumberLabel { text: Phaser.GameObjects.Text; age: number; life: number; }
interface Tracer { shot: Sprite; art: Image; color: number; angle: number; age: number; speed: number; }

// No Arcade bodies, time scaling or gameplay timers are owned by this class.
export class CombatEffects {
  private bursts: Burst[] = [];
  private rings: Ring[] = [];
  private labels: NumberLabel[] = [];
  private tracers: Tracer[] = [];
  private trails: Phaser.GameObjects.Graphics;
  private shockwaves: Phaser.GameObjects.Graphics;
  private vignette: Image;
  private hurtFlash = 0;
  private dashClock = 0;
  constructor(private scene: Phaser.Scene) {
    this.trails = scene.add.graphics().setDepth(5.5);
    this.shockwaves = scene.add.graphics().setDepth(8);
    this.vignette = scene.add.image(0, 0, 'fx-vignette').setOrigin(0).setDisplaySize(WIDTH, HEIGHT).setScrollFactor(0).setDepth(11).setAlpha(0);
  }
  private visible(x: number, margin = 160): boolean {
    const camera = this.scene.cameras.main;
    return x >= camera.scrollX - margin && x <= camera.scrollX + WIDTH + margin;
  }
  private burst(key: string, x: number, y: number, first: number, count: number, life: number, scale = 1, options: { angle?: number; alpha?: number; fade?: boolean; tint?: number; additive?: boolean; delay?: number; vx?: number; vy?: number; growth?: number; depth?: number } = {}): Image | undefined {
    const cap = effectsQuality() === 'low' ? 26 : effectsQuality() === 'balanced' ? 64 : 100;
    if (this.bursts.length >= cap || !this.visible(x)) return;
    const delay = options.delay ?? 0, alpha = options.alpha ?? 1;
    const image = this.scene.add.image(x, y, key, first).setScale(scale).setRotation(options.angle ?? 0).setDepth(options.depth ?? 8).setAlpha(alpha).setVisible(delay === 0);
    if (options.tint !== undefined) image.setTint(options.tint);
    if (options.additive) image.setBlendMode(Phaser.BlendModes.ADD);
    this.bursts.push({ image, age: 0, life, delay, first, count, alpha, fade: options.fade ?? true, vx: options.vx ?? 0, vy: options.vy ?? 0, scale, growth: options.growth ?? 0 });
    return image;
  }
  private glow(x: number, y: number, color: number, scale: number, life: number, alpha = .6): void {
    if (effectsQuality() === 'low') return;
    this.burst('fx-glow', x, y, 0, 1, life, scale, { alpha, tint: color, additive: true, depth: 2 });
  }
  muzzle(x: number, y: number, angle: number, color: number): void {
    const index = weaponIndex(color);
    const scale = index === 2 ? 1.05 : index === 1 ? .72 : .82;
    const flash = this.burst('fx-muzzle', x, y, index * 3, 3, index === 1 ? 75 : 115, scale, { angle, fade: false });
    // Art begins at x=12 in each 64px cell, i.e. the barrel, not the center.
    flash?.setOrigin(12 / 64, .5);
    this.glow(x, y, color, index === 2 ? 1.15 : .7, 130, .66);
  }
  projectile(shot: Sprite, color: number, vx: number, vy: number): void {
    if (this.tracers.length >= 96 || !this.visible(shot.x, 400)) return;
    const art = this.scene.add.image(shot.x, shot.y, 'fx-projectile', weaponIndex(color)).setOrigin(.84, .5).setDepth(6.1).setScale(.85);
    this.tracers.push({ shot, art, color, angle: Math.atan2(vy, vx), age: 0, speed: Math.hypot(vx, vy) });
    art.setRotation(Math.atan2(vy, vx));
  }
  impact(x: number, y: number, color: number, angle = 0, damage?: number): void {
    this.burst('fx-impact', x, y, 0, 4, 150, 1, { tint: color, angle, additive: true });
    if (effectsQuality() === 'high') this.burst('fx-impact', x, y, 0, 4, 210, 1.4, { tint: color, angle: angle + .7, additive: true, vx: Math.cos(angle) * 35, vy: Math.sin(angle) * 35 });
    this.glow(x, y, color, .5, 110, .45);
    if (damage !== undefined && effectsQuality() !== 'low' && this.labels.length < 24 && this.visible(x)) {
      const text = this.scene.add.text(x, y - 19, String(damage), { fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold', color: '#fff0d5', stroke: '#171321', strokeThickness: 3 }).setOrigin(.5).setDepth(9);
      this.labels.push({ text, age: 0, life: 460 });
    }
  }
  destroyEnemy(x: number, y: number, boss: boolean): void {
    const q = effectsQuality();
    this.burst('fx-explosion', x, y, 0, 8, boss ? 680 : 430, boss ? 1.7 : .82, { fade: false });
    this.glow(x, y, 0xff994b, boss ? 2.1 : .95, 320, .8);
    if (q !== 'low' && this.rings.length < 24) this.rings.push({ x, y, age: 0, life: 420, radius: boss ? 115 : 36, color: 0xffc675 });
    if (boss) {
      // Fixed visual-only delays; the original death, score and relay unlock are immediate.
      const bursts = q === 'low' ? [[-20, -14, 180], [20, 14, 390]] : [[-28,-24,120],[27,-15,240],[-15,18,390],[34,10,550],[0,-28,730],[0,0,930]];
      for (const [dx,dy,delay] of bursts) {
        this.burst('fx-explosion', x+dx, y+dy, 0, 8, 430, 1.05, { delay, fade: false });
        if (q !== 'low') this.burst('fx-smoke', x+dx, y+dy, 0, 4, 800, 1.05, { delay: delay+130, vy: -40, growth: .55 });
      }
    } else if (q !== 'low') this.burst('fx-smoke', x, y, 0, 4, 580, .8, { delay: 160, vy: -30, growth: .45 });
  }
  playerHurt(): void { this.hurtFlash = 190; }
  dash(player: Sprite, facing: number, active: boolean, dt: number): void {
    if (!active) { this.dashClock = 0; return; }
    this.dashClock -= dt;
    if (this.dashClock > 0) return;
    const q = effectsQuality(); this.dashClock = q === 'low' ? 90 : q === 'balanced' ? 52 : 33;
    const flame = this.burst('fx-thruster', player.x - facing * 15, player.y - 6, 0, 4, 115, .85, { additive: true, depth: 4.8 });
    flame?.setOrigin(44 / 48, .5).setRotation(facing < 0 ? Math.PI : 0);
    if (q !== 'low') {
      const ghost = this.burst(player.texture.key, player.x, player.y, Number(player.frame.name), 1, 180, player.scaleX, { tint: 0x59f5e6, alpha: .3, depth: 4.7 });
      ghost?.setFlipX(player.flipX).setOrigin(player.originX, player.originY);
      this.glow(player.x - facing * 12, player.y, 0x59f5e6, .8, 160, .42);
    }
  }
  update(dt: number, paused: boolean, hp: number): void {
    if (paused) return;
    const q = effectsQuality();
    this.trails.clear(); this.shockwaves.clear();
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      if (!t.shot.active || !t.shot.scene) { t.art.destroy(); this.tracers.splice(i, 1); continue; }
      t.age += dt;
      const x = t.shot.x, y = t.shot.y;
      t.art.setPosition(x, y).setRotation(t.angle).setVisible(this.visible(x));
      if (q === 'low' || !this.visible(x)) continue;
      const length = Math.min(t.age * t.speed / 1000, q === 'high' ? 36 : 20);
      const dx = Math.cos(t.angle) * length, dy = Math.sin(t.angle) * length;
      this.trails.lineStyle(q === 'high' ? 6 : 3, t.color, .13).lineBetween(x, y, x - dx, y - dy);
      this.trails.lineStyle(2, t.color, .62).lineBetween(x, y, x - dx * .7, y - dy * .7);
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]; b.age += dt;
      const age = b.age - b.delay;
      if (age < 0) continue;
      if (age >= b.life) { b.image.destroy(); this.bursts.splice(i, 1); continue; }
      const t = age / b.life;
      const frame = b.first + Math.min(b.count - 1, Math.floor(t * b.count));
      if (b.count > 1) b.image.setFrame(frame);
      b.image.setVisible(q !== 'low' || b.image.texture.key !== 'fx-glow').setPosition(b.image.x + b.vx * dt / 1000, b.image.y + b.vy * dt / 1000).setScale(b.scale * (1 + b.growth * t)).setAlpha(b.alpha * (b.fade ? 1 - t : 1));
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.age += dt;
      if (r.age >= r.life) { this.rings.splice(i, 1); continue; }
      const t = r.age / r.life;
      if (q !== 'low') this.shockwaves.lineStyle(2, r.color, (1-t)*.75).strokeCircle(r.x, r.y, 5 + r.radius*t);
    }
    for (let i = this.labels.length - 1; i >= 0; i--) {
      const l = this.labels[i]; l.age += dt;
      if (l.age >= l.life) { l.text.destroy(); this.labels.splice(i,1); continue; }
      l.text.y -= dt * .045; l.text.setAlpha(1 - l.age/l.life).setVisible(q !== 'low');
    }
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    const critical = hp > 0 && hp <= 25 ? .30 : 0;
    this.vignette.setAlpha(Math.max(critical, this.hurtFlash / 190 * .72));
  }
}
