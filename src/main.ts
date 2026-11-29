import Phaser from 'phaser';
import './style.css';
import { loadFonts } from './config/fonts';
import { BG_COLOR, GAME_HEIGHT, GAME_WIDTH } from './config/game';
import { GameScene } from './scenes/GameScene';
import { ResultScene } from './scenes/ResultScene';

// 도트 폰트가 로드된 뒤에 게임을 만들어야 텍스트가 갈무리로 그려진다
await loadFonts();

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: BG_COLOR,
  // 도트 그래픽용: 확대해도 픽셀이 흐려지지 않게 nearest-neighbor 샘플링
  pixelArt: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [GameScene, ResultScene],
});
