import Phaser from 'phaser';
import { WIDTH, HEIGHT, GROUND } from '../config';
import type { LevelDefinition } from '../levels/definitions';
import type { EnvironmentAnchors } from './environment';

const layers = [
  ['distant', .15, -18, 1],
  ['midground', .40, -15, .83],
  ['near', .72, -12, .67],
] as const;
const wallSections = [
  { key: 'tl-station-wall', file: 'transit-station-wall.png', start: 0, end: 1500 },
  { key: 'tl-tunnel-wall', file: 'transit-tunnel-wall.png', start: 1500, end: 3760 },
  { key: 'tl-depot-wall', file: 'transit-depot-wall.png', start: 6670, end: 8500 },
] as const;

export function preloadTransit(s: Phaser.Scene): void {
  const image = (key: string, path: string) => {
    if (!s.textures.exists(key)) s.load.image(key, '/assets/' + path);
  };
  const sheet = (key: string, path: string, size: number) => {
    if (!s.textures.exists(key)) s.load.spritesheet(key, '/assets/' + path, { frameWidth: size, frameHeight: size });
  };
  image('tl-sky', 'backgrounds/transit-sky.png');
  for (const [name] of layers) image('tl-' + name, 'backgrounds/transit-' + name + '.png');
  for (const wall of wallSections) image(wall.key, 'backgrounds/' + wall.file);
  image('tl-train', 'props/transit-train.png');
  image('tl-relay', 'props/transit-relay.png');
  sheet('tl-terrain', 'tilesets/transit-terrain.png', 32);
  sheet('tl-props', 'props/transit-props.png', 64);
  sheet('tl-signs', 'props/transit-signs.png', 64);
}

// Visual architecture only: all objects in this module are non-physics objects.
function enclosedSection(s: Phaser.Scene, key: string, left: number, right: number): void {
  const source = s.textures.get(key).getSourceImage();
  const w = source.width, h = source.height;
  const top = GROUND - h;
  // A dim tunnel roof above the textured wall, behind all game actors.
  const g = s.add.graphics().setDepth(-10);
  g.fillStyle(0x101321).fillRect(left, 0, right-left, top);
  g.fillStyle(0x1d2230).fillRect(left, top-24, right-left, 24);
  g.lineStyle(2, 0x424450, .9).lineBetween(left, top-24, right, top-24);
  g.lineStyle(3, 0x563b36, .8).lineBetween(left, top-12, right, top-12);
  g.lineStyle(2, 0x273945, .9).lineBetween(left, top-5, right, top-5);
  for (let x = left + 60; x < right - 26; x += 192) {
    g.fillStyle(0x171e2a).fillRect(x, 0, 14, top-26);
    g.lineStyle(2, 0x303c4a).lineBetween(x+3, 0, x+3, top-26);
    g.fillStyle(0x35414a).fillRect(x-4, top-31, 22, 7);
    g.fillStyle(0x846047).fillRect(x+2, top-28, 3, 2);
    // Ceiling utilities, recessed well behind the playable platforms.
    if (x + 94 < right) {
      g.fillStyle(0x252e3d).fillRect(x+38, top-49, 62, 9);
      g.fillStyle(0x46606b, .8).fillRect(x+43, top-46, 52, 2);
    }
  }
  for (let x = left; x < right; x += w) {
    const wall = s.add.image(x, top, key).setOrigin(0).setDepth(-9);
    if (right-x < w) wall.setCrop(0, 0, right-x, h);
  }
}

function elevatedRail(s: Phaser.Scene): void {
  // Open-air segment exposes the parallax city. Thin catenary structures
  // are intentionally muted and never look like solid playable platforms.
  const g = s.add.graphics().setDepth(-8);
  const left = 3760, right = 6670;
  g.lineStyle(2, 0x171c2b, .75).lineBetween(left, 122, right, 122);
  g.lineStyle(1, 0x48505e, .6).lineBetween(left, 130, right, 130);
  for (let x = left + 125; x < right-40; x += 290) {
    g.fillStyle(0x18202c, .8).fillRect(x, 108, 10, GROUND-108);
    g.lineStyle(2, 0x465260, .7).lineBetween(x+2, 110, x+2, GROUND);
    g.fillStyle(0x26313c).fillRect(x-36, 110, 62, 6);
    g.fillStyle(0xb96a45, .9).fillRect(x+2, 106, 5, 3);
    g.lineStyle(2, 0x37424d, .6).lineBetween(x, 157, x-32, 116);
  }
}

export function createTransit(s: Phaser.Scene, l: LevelDefinition): EnvironmentAnchors {
  const anchors: EnvironmentAnchors = { signs: [], vents: [] };
  s.add.image(0, 0, 'tl-sky').setOrigin(0).setDisplaySize(WIDTH, HEIGHT).setScrollFactor(0).setDepth(-20);
  for (const [name, factor, depth, scale] of layers) {
    const key = 'tl-' + name;
    const w = s.textures.get(key).getSourceImage().width * scale;
    const extent = (l.world-WIDTH)*factor + WIDTH;
    for (let x = 0; x < extent+w; x += w) {
      s.add.image(x, GROUND+8, key).setOrigin(0, 1).setScale(scale).setScrollFactor(factor, 0).setDepth(depth);
    }
  }
  for (const wall of wallSections) enclosedSection(s, wall.key, wall.start, Math.min(wall.end, l.world));
  elevatedRail(s);
  // Recessed track beds beneath the actual gaps; no new platforms or bodies.
  const beds = s.add.graphics().setDepth(-1);
  for (let i=0; i<l.segments.length-1; i++) {
    const a=l.segments[i][1], b=l.segments[i+1][0];
    beds.fillStyle(0x111725).fillRect(a,GROUND+16,b-a,HEIGHT-GROUND-16);
    beds.fillStyle(0x303847,.85).fillRect(a,GROUND+52,b-a,4);
    beds.fillStyle(0x242b36).fillRect(a,GROUND+70,b-a,5);
    for (let x=a+8;x<b-8;x+=24) {
      beds.fillStyle(0x3a3a40,.8).fillRect(x,GROUND+57,9,18);
    }
    for (const x of [a+3,b-7]) {
      beds.fillStyle(0xd97942,.8).fillRect(x,GROUND+8,4,16);
    }
  }
  const rng = new Phaser.Math.RandomDataGenerator(['transit-environment-v072']);
  for (const [left, right] of l.segments) {
    for (let x = left+160, i = 0; x < right-70 && x < l.arena.leftGate; x += rng.between(175,260), i++) {
      // Deterministic visual variety, no collisions or changes to spawn locations.
      const frame = i%8;
      const prop = s.add.image(x, GROUND, 'tl-props', frame).setOrigin(.5, 1).setDepth(-3).setAlpha(.88);
      prop.setScale(rng.pick([.90,1,1.10]));
      if (frame === 6) anchors.vents.push({ x:x+13*prop.scaleX, y:GROUND-43*prop.scaleY });
    }
    for (let x = left+260, i = 0; x < right-80; x += 520, i++) {
      const frame = x < 1500 ? i%2===0 ? 0 : 4 : x < 3760 ? i%2===0 ? 1 : 5 : x < 6670 ? i%2===0 ? 2 : 4 : i%2===0 ? 3 : 5;
      anchors.signs.push(s.add.image(x, 180+(i%2)*24, 'tl-signs', frame).setDepth(-5).setScale(1.25));
    }
  }
  // Depot dressing stays behind the arena and never creates extra bodies.
  for (const [x, frame] of [[7310,0],[7600,6],[8060,1],[8200,3]] as const) {
    s.add.image(x, GROUND, 'tl-props', frame).setOrigin(.5,1).setScale(1.15).setAlpha(.82).setDepth(-3);
    if (frame===6) anchors.vents.push({ x:x+13,y:GROUND-49 });
  }
  s.add.image(l.exitX, GROUND, 'tl-relay').setOrigin(.5, 1).setDepth(-2);
  for (const [x,label] of [[300,'01 / ABANDONED STATION'],[1500,'02 / HIGH VOLTAGE'],[3770,'03 / RUNAWAY TRANSIT'],[6720,'04 / MAINTENANCE DEPOT']] as const) {
    s.add.text(x, 92, label, {fontFamily:'monospace',fontSize:'14px',color:'#ffce78',backgroundColor:'#17212b',padding:{x:8,y:5}}).setDepth(-2);
  }
  return anchors;
}

// Preserve v0.7's exact collision rectangle visualization, including cropped edges.
export function drawTransitTerrain(s: Phaser.Scene, x: number, y: number, w: number, h: number): void {
  for (let dy=0; dy<h; dy+=32) for (let dx=0; dx<w; dx+=32) {
    const frame=(dy===0?0:4)+((Math.floor((x+dx)/32)+Math.floor(dy/32))%4);
    const tile=s.add.image(x+dx,y+dy,'tl-terrain',frame).setOrigin(0).setDepth(0);
    if(w-dx<32||h-dy<32)tile.setCrop(0,0,Math.min(32,w-dx),Math.min(32,h-dy));
  }
}
