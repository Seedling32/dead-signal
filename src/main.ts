import Phaser from 'phaser';
import { inject } from '@vercel/analytics';
import { WIDTH, HEIGHT } from './config';
import { PlayScene } from './PlayScene';
import './style.css';
inject();
new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: WIDTH,
  height: HEIGHT,
  backgroundColor: '#101020',
  pixelArt: true,
  roundPixels: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: {
    default: 'arcade',
    arcade: { gravity: { x: 0, y: 1150 }, debug: false },
  },
  scene: [PlayScene],
});
