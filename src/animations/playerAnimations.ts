import Phaser from 'phaser';

export const GHOST_TEXTURE = 'ghost';
export const GHOST_FRAME_SIZE = 64;

export function registerGhostAnimations(scene: Phaser.Scene): void {
  const definitions = [
    { key: 'ghost-idle',  row: 0, count: 4, frameRate: 6,  repeat: -1 },
    { key: 'ghost-run',   row: 1, count: 8, frameRate: 12, repeat: -1 },
    { key: 'ghost-jump',  row: 2, count: 3, frameRate: 10, repeat: 0 },
    { key: 'ghost-fall',  row: 3, count: 2, frameRate: 6,  repeat: -1 },
    { key: 'ghost-shoot', row: 4, count: 4, frameRate: 24, repeat: 0 },
    { key: 'ghost-dash',  row: 5, count: 4, frameRate: 24, repeat: 0 },
    { key: 'ghost-hurt',  row: 6, count: 2, frameRate: 12, repeat: 0 },
    { key: 'ghost-death', row: 7, count: 6, frameRate: 8,  repeat: 0 },
  ] as const;

  for (const { key, row, count, frameRate, repeat } of definitions) {
    // Animation Manager is global; avoid duplicate definitions after restart.
    if (scene.anims.exists(key)) continue;
    const start = row * 8;
    scene.anims.create({
      key,
      frames: scene.anims.generateFrameNumbers(GHOST_TEXTURE, {
        start,
        end: start + count - 1,
      }),
      frameRate,
      repeat,
    });
  }
}
