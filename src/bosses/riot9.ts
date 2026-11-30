// Pure encounter controller. All times are game elapsed milliseconds, not wall time.
export const RIOT9 = {
  hp: 420, triggerX: 4650, minX: 4550, maxX: 5450,
  leftGate: 4500, rightGate: 5522, gateWidth: 20,
  preferredDistance: 160, speed: 85, enragedSpeed: 115,
} as const;
export type Attack = 'burst' | 'spread' | 'shockwave';
export type BossState = 'idle' | 'pursue' | 'windup' | 'attack' | 'recover' | 'reposition' | 'enrage' | 'destroyed';
export interface BossInput { now: number; x: number; y: number; playerX: number; playerY: number; hp: number; }
export interface BossFire { attack: Attack; angle: number; facing: number; enraged: boolean; }
export interface BossFrame { state: BossState; velocity: number; facing: number; enraged: boolean; warning: Attack | 'enrage' | null; aim: number; fire?: BossFire; }
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));
// Slow down near a target so fixed Arcade steps do not cause boundary oscillation.
export function boundedVelocity(x: number, target: number, speed: number): number {
  const distance = clamp(target, RIOT9.minX, RIOT9.maxX) - x;
  if (Math.abs(distance) < .65) return 0;
  return Math.sign(distance) * Math.min(speed, Math.abs(distance) * 10);
}
export class Riot9Controller {
  state: BossState = 'idle';
  private until = 0;
  private enraged = false;
  private attack: Attack = 'burst';
  private attackIndex = 0;
  private aim = Math.PI;
  private facing = -1;
  private shots = 0;
  private nextShot = 0;
  private targetX = 5250;
  activate(now: number): void {
    if (this.state === 'idle') this.enter('pursue', now, 4200);
  }
  destroy(): void { this.state = 'destroyed'; }
  private enter(state: BossState, now: number, duration: number): void { this.state = state; this.until = now + duration; }
  private face(dx: number): void { if (Math.abs(dx) > 4) this.facing = Math.sign(dx); }
  private windup(i: BossInput): void {
    const attacks: Attack[] = this.enraged ? ['shockwave', 'burst', 'spread'] : ['burst', 'spread'];
    this.attack = attacks[this.attackIndex++ % attacks.length];
    this.face(i.playerX - i.x);
    const muzzleX = i.x + this.facing * 45;
    this.aim = Math.atan2(i.playerY - i.y, Math.abs(i.playerX - i.x) > 45 ? i.playerX - muzzleX : i.playerX - i.x);
    this.enter('windup', i.now, this.attack === 'shockwave' ? 850 : this.enraged ? 480 : 650);
  }
  private reposition(i: BossInput): void {
    const away = i.playerX < i.x ? 1 : -1;
    this.targetX = clamp(i.x + away * 190, RIOT9.minX, RIOT9.maxX);
    if (Math.abs(this.targetX - i.x) < 75) this.targetX = clamp(i.x - away * 190, RIOT9.minX, RIOT9.maxX);
    this.enter('reposition', i.now, this.enraged ? 1800 : 2300);
  }
  update(i: BossInput): BossFrame {
    let velocity = 0;
    let fire: BossFire | undefined;
    const dx = i.playerX - i.x, distance = Math.abs(dx);
    if (i.hp <= 0) this.destroy();
    if (this.state !== 'idle' && this.state !== 'destroyed' && !this.enraged && i.hp <= RIOT9.hp / 2) {
      this.enraged = true; this.attackIndex = 0; this.face(dx);
      this.enter('enrage', i.now, 800);
    }
    const speed = this.enraged ? RIOT9.enragedSpeed : RIOT9.speed;
    switch (this.state) {
      case 'pursue': {
        this.face(dx);
        const target = i.playerX - this.facing * RIOT9.preferredDistance;
        if (distance > RIOT9.preferredDistance + 12) velocity = boundedVelocity(i.x, target, speed);
        // A player at the edge cannot force repeated outward movement.
        if (distance <= RIOT9.preferredDistance + 12 || i.now >= this.until || Math.abs(velocity) < 1) {
          velocity = 0; this.windup(i);
        }
        break;
      }
      case 'windup':
        if (i.now >= this.until) {
          this.enter('attack', i.now, 0);
          this.shots = this.attack === 'burst' ? (this.enraged ? 4 : 3) : 1;
          this.nextShot = i.now;
        }
        break;
      case 'attack':
        if (this.shots > 0 && i.now >= this.nextShot) {
          fire = { attack: this.attack, angle: this.aim, facing: this.facing, enraged: this.enraged };
          this.shots--; this.nextShot = i.now + (this.enraged ? 155 : 220);
          if (this.shots === 0) this.until = i.now + 440;
        } else if (this.shots === 0 && i.now >= this.until) this.enter('recover', i.now, this.enraged ? 450 : 700);
        break;
      case 'recover':
        this.face(dx);
        if (i.now >= this.until) this.reposition(i);
        break;
      case 'reposition':
        velocity = boundedVelocity(i.x, this.targetX, speed);
        if (Math.abs(velocity) > 1) this.facing = Math.sign(velocity);
        if (Math.abs(this.targetX - i.x) < 3 || i.now >= this.until) { velocity = 0; this.enter('pursue', i.now, 4200); }
        break;
      case 'enrage':
        if (i.now >= this.until) this.enter('pursue', i.now, 4200);
        break;
    }
    // Extra directional guard independent of state or target selection.
    if ((i.x <= RIOT9.minX && velocity < 0) || (i.x >= RIOT9.maxX && velocity > 0)) velocity = 0;
    return { state: this.state, velocity, facing: this.facing, enraged: this.enraged,
      warning: this.state === 'windup' ? this.attack : this.state === 'enrage' ? 'enrage' : null, aim: this.aim, fire };
  }
}
