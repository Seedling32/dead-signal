import Phaser from 'phaser';

export const ENEMY_SHEETS = {
  thug: {
    texture: 'thug',
    path: '/assets/enemies/the-hollow.png',
    frameWidth: 64,
    frameHeight: 64,
  },
  drone: {
    texture: 'drone',
    path: '/assets/enemies/sentinel-drone.png',
    frameWidth: 64,
    frameHeight: 64,
  },
  turret: {
    texture: 'turret',
    path: '/assets/enemies/cerberus-turret.png',
    frameWidth: 64,
    frameHeight: 64,
  },
  boss: {
    texture: 'boss',
    path: '/assets/enemies/riot-9.png',
    frameWidth: 128,
    frameHeight: 128,
  },
} as const;

export function registerEnemyAnimations(scene: Phaser.Scene): void {
  const definitions = [
    { key: 'thug-idle', row: 0, count: 4, frameRate: 6, repeat: -1, texture: 'thug' },
    { key: 'thug-run', row: 1, count: 8, frameRate: 12, repeat: -1, texture: 'thug' },
    { key: 'thug-attack', row: 2, count: 4, frameRate: 16, repeat: 0, texture: 'thug' },
    { key: 'thug-death', row: 3, count: 6, frameRate: 10, repeat: 0, texture: 'thug' },

    { key: 'drone-hover', row: 0, count: 4, frameRate: 8, repeat: -1, texture: 'drone' },
    { key: 'drone-attack', row: 1, count: 4, frameRate: 16, repeat: 0, texture: 'drone' },
    { key: 'drone-death', row: 2, count: 6, frameRate: 10, repeat: 0, texture: 'drone' },

    { key: 'turret-idle', row: 0, count: 4, frameRate: 6, repeat: -1, texture: 'turret' },
    { key: 'turret-attack', row: 1, count: 4, frameRate: 16, repeat: 0, texture: 'turret' },
    { key: 'turret-death', row: 2, count: 5, frameRate: 10, repeat: 0, texture: 'turret' },

    { key: 'boss-idle', row: 0, count: 4, frameRate: 5, repeat: -1, texture: 'boss' },
    { key: 'boss-walk', row: 1, count: 6, frameRate: 8, repeat: -1, texture: 'boss' },
    { key: 'boss-attack', row: 2, count: 6, frameRate: 14, repeat: 0, texture: 'boss' },
    { key: 'boss-enraged', row: 3, count: 4, frameRate: 7, repeat: -1, texture: 'boss' },
    { key: 'boss-death', row: 4, count: 8, frameRate: 8, repeat: 0, texture: 'boss' },
  ] as const;

  for (const { key, row, count, frameRate, repeat, texture } of definitions) {
    if (scene.anims.exists(key)) continue;
    const start = row * 8;
    scene.anims.create({
      key,
      frames: key === 'boss-attack'
        ? [16, 17, 19, 20, 21, 16].map(frame => ({ key: texture, frame }))
        : scene.anims.generateFrameNumbers(texture, {
            start,
            end: start + count - 1,
          }),
      frameRate,
      repeat,
    });
  }
}
