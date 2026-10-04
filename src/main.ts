import Phaser from 'phaser';
import './style.css';
import { BG_COLOR, GAME_HEIGHT, GAME_WIDTH } from './config/game';
import { GameScene } from './scenes/GameScene';
import { ResultScene } from './scenes/ResultScene';

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: BG_COLOR,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [GameScene, ResultScene],
});
