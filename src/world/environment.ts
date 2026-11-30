import Phaser from 'phaser';
import { WIDTH, HEIGHT, WORLD, GROUND, segments } from '../config';

const root = '/assets/';
const layers = [
  { key: 'ns-distant', file: 'neon-slums-distant.png', factor: 0.15, depth: -18, scale: 4.5 },
  { key: 'ns-midground', file: 'neon-slums-midground.png', factor: 0.40, depth: -15, scale: 3.4 },
  { key: 'ns-near', file: 'neon-slums-near.png', factor: 0.72, depth: -12, scale: 2.15 },
] as const;

export function preloadEnvironment(scene: Phaser.Scene): void {
  const image = (key: string, path: string) => {
    if (!scene.textures.exists(key)) scene.load.image(key, root + path);
  };
  const sheet = (key: string, path: string, size: number) => {
    if (!scene.textures.exists(key)) scene.load.spritesheet(key, root + path, { frameWidth: size, frameHeight: size });
  };
  image('ns-sky', 'backgrounds/neon-slums-sky.png');
  for (const layer of layers) image(layer.key, 'backgrounds/' + layer.file);
  sheet('ns-terrain', 'tilesets/industrial-terrain.png', 32);
  sheet('ns-props', 'props/industrial-props.png', 64);
  sheet('ns-signs', 'props/neon-signs.png', 64);
  image('ns-relay', 'props/signal-relay.png');
}

export interface EnvironmentAnchors { signs: Phaser.GameObjects.Image[]; vents: {x: number; y: number}[]; }

export function createEnvironment(scene: Phaser.Scene): EnvironmentAnchors {
  const anchors: EnvironmentAnchors = { signs: [], vents: [] };
  scene.add.image(0, 0, 'ns-sky').setOrigin(0).setDisplaySize(WIDTH, HEIGHT).setScrollFactor(0).setDepth(-20);
  for (const { key, factor, depth, scale } of layers) {
    const source = scene.textures.get(key).getSourceImage();
    const width = source.width * scale;
    // Images repeat in world space. Cover the entire camera travel plus one viewport.
    const extent = (WORLD - WIDTH) * factor + WIDTH;
    for (let x = 0; x < extent + width; x += width) {
      scene.add.image(x, GROUND + 10, key).setOrigin(0, 1).setScale(scale).setScrollFactor(factor, 0).setDepth(depth);
    }
  }
  // Props are background-only: never add an Arcade body or place in gaps.
  const rng = new Phaser.Math.RandomDataGenerator(['neon-slums-v04']);
  for (const [left, right] of segments) {
    for (let x = left + 155; x < Math.min(right - 50, 5300); x += rng.between(140, 250)) {
      const frame = rng.between(0, 7);
      const prop = scene.add.image(x, GROUND, 'ns-props', frame).setOrigin(.5, 1).setDepth(-3).setAlpha(.82);
      prop.setScale(rng.pick([.9, 1, 1.15]));
      if (frame === 6) anchors.vents.push({ x: x + 17 * prop.scaleX, y: GROUND - 53 * prop.scaleY });
    }
  }
  for (let x = 220, i = 0; x < 5100; x += 460, i++) {
    const y = 218 + (i % 3) * 27;
    anchors.signs.push(scene.add.image(x, y, 'ns-signs', i % 6).setDepth(-5).setScale(1.25));
  }
  return anchors;
}

// Render the exact same rectangles as the existing invisible collision geometry.
// Partial tiles are cropped, never stretched or extended beyond a platform edge.
export function drawTerrain(scene: Phaser.Scene, x: number, y: number, w: number, h: number): void {
  for (let dy = 0; dy < h; dy += 32) {
    for (let dx = 0; dx < w; dx += 32) {
      const col = Math.floor((x + dx) / 32);
      const frame = (dy === 0 ? 0 : 4) + ((col + Math.floor(dy / 32)) % 4);
      const tile = scene.add.image(x + dx, y + dy, 'ns-terrain', frame).setOrigin(0).setDepth(0);
      if (w - dx < 32 || h - dy < 32) tile.setCrop(0, 0, Math.min(32, w - dx), Math.min(32, h - dy));
    }
  }
}

export function drawSignalRelay(scene: Phaser.Scene): void {
  scene.add.image(5535, GROUND, 'ns-relay').setOrigin(.5, 1).setScale(.85).setDepth(-2);
}
