import Phaser from 'phaser';
import { FONT, FONT_SIZE } from '../config/fonts';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/game';
import type { WeatherEvent } from '../logic/weather';

/**
 * 날씨 이벤트의 "보이는 부분" (파티클, 상단 문구).
 * 새 날씨를 추가하면 createWeatherEffect()에 해당 id의 연출만 추가하면 된다.
 */
export interface WeatherView {
  destroy(): void;
}

const RAINDROP_TEXTURE = 'weather-raindrop';
const RAIN_MIN_SPEED = 550;
/** 가장 느린 빗방울이 화면 아래까지 떨어지는 시간 */
const RAIN_LIFESPAN_MS = ((GAME_HEIGHT + 40) / RAIN_MIN_SPEED) * 1000;

function ensureRaindropTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(RAINDROP_TEXTURE)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0xffffff, 1);
  g.fillRect(0, 0, 2, 12);
  g.generateTexture(RAINDROP_TEXTURE, 2, 12);
  g.destroy();
}

function createRain(scene: Phaser.Scene): Phaser.GameObjects.GameObject {
  ensureRaindropTexture(scene);
  return scene.add
    .particles(0, -20, RAINDROP_TEXTURE, {
      x: { min: 0, max: GAME_WIDTH },
      speedY: { min: RAIN_MIN_SPEED, max: 750 },
      speedX: { min: -40, max: -20 },
      lifespan: RAIN_LIFESPAN_MS,
      quantity: 3,
      frequency: 16,
      tint: 0x5dade2,
      alpha: { min: 0.5, max: 0.9 },
    })
    .setDepth(10);
}

/** 이벤트 id별 파티클 연출. 연출이 없는 날씨는 문구만 표시된다. */
function createWeatherEffect(scene: Phaser.Scene, event: WeatherEvent): Phaser.GameObjects.GameObject | null {
  switch (event.id) {
    case 'rain':
      return createRain(scene);
    default:
      return null;
  }
}

export function createWeatherView(scene: Phaser.Scene, event: WeatherEvent): WeatherView {
  const effect = createWeatherEffect(scene, event);
  const label = scene.add
    .text(GAME_WIDTH / 2, 96, event.label, {
      fontFamily: FONT,
      fontSize: FONT_SIZE.body,
      color: '#bfe3ff',
      backgroundColor: '#00000066',
      padding: { x: 12, y: 4 },
    })
    .setOrigin(0.5)
    .setDepth(11);

  return {
    destroy() {
      label.destroy();
      if (effect instanceof Phaser.GameObjects.Particles.ParticleEmitter) {
        // 새 빗방울만 멈추고, 이미 떨어지는 빗방울은 끝까지 떨어진 뒤 정리
        effect.stop();
        scene.time.delayedCall(RAIN_LIFESPAN_MS, () => effect.destroy());
      } else {
        effect?.destroy();
      }
    },
  };
}
