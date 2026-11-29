import Phaser from 'phaser';
import type { ObjectDef } from '../config/objects';
import type { DecayState } from '../logic/decay';
import { OBJECT_SIZE } from '../config/game';
import type { ObjectView } from './ObjectView';

/**
 * 도트 스프라이트가 준비된 사물 id 목록.
 * public/sprites/{id}.png 에 FRAME_SIZE×FRAME_SIZE 프레임이 가로로 SPRITE_FRAMES개 있어야 한다.
 * (tools/sprite_from_ai.py 로 만든 파일이 이 규격)
 */
export const SPRITE_IDS: readonly string[] = ['banana', 'newspaper', 'plasticBag', 'aluminumCan', 'petBottle'];

export const FRAME_SIZE = 32;
/** 멀쩡 → 낡음 → 부패중 → 거의 사라짐 */
export const SPRITE_FRAMES = 4;

export function spriteKey(id: string): string {
  return `obj-${id}`;
}

/** GameScene.preload()에서 호출 */
export function preloadObjectSprites(scene: Phaser.Scene): void {
  for (const id of SPRITE_IDS) {
    scene.load.spritesheet(spriteKey(id), `sprites/${id}.png`, {
      frameWidth: FRAME_SIZE,
      frameHeight: FRAME_SIZE,
    });
  }
}

/** 32px 도트를 OBJECT_SIZE(64px)로 정수배 확대. pixelArt 모드라 흐려지지 않는다. */
const SCALE = OBJECT_SIZE / FRAME_SIZE;

/**
 * 바닥 접지 그림자. 그림자가 없으면 사물이 모래 위에 "붙어" 보이지 않고 떠 보인다.
 * 부패할수록 사물이 납작해지고 작아지므로 프레임마다 그림자 크기도 줄인다.
 */
const SHADOW_COLOR = 0x5a3a22;
const SHADOW_ALPHA = 0.3;
const SHADOW_SCALE_BY_FRAME = [1, 1, 0.8, 0.45] as const;

export class SpriteObjectView implements ObjectView {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private frame = 0;

  constructor(scene: Phaser.Scene, def: ObjectDef, x: number, y: number) {
    this.scene = scene;
    this.sprite = scene.add.sprite(0, 0, spriteKey(def.id), 0).setScale(SCALE);
    this.shadow = scene.add.ellipse(0, OBJECT_SIZE * 0.26, OBJECT_SIZE * 0.72, OBJECT_SIZE * 0.2, SHADOW_COLOR, SHADOW_ALPHA);
    this.container = scene.add.container(x, y, [this.shadow, this.sprite]);
    // 빈 픽셀로 정답 위치를 알아낼 수 없게 현재 프레임의 알파를 검사한다.
    this.sprite.setInteractive({ pixelPerfect: true, alphaTolerance: 96 });
  }

  get x(): number {
    return this.container.x;
  }

  get y(): number {
    return this.container.y;
  }

  setDecayState(state: DecayState): void {
    if (state !== 'gone') {
      this.container.setVisible(true).setAlpha(1);
      return;
    }
    // 마지막 프레임(거의 사라짐)에서 스르륵 흩어지며 사라진다
    this.sprite.disableInteractive();
    this.scene.tweens.add({
      targets: this.container,
      alpha: 0,
      duration: 400,
      onComplete: () => this.container.setVisible(false),
    });
  }

  setDecayProgress(progress: number): void {
    const next = Phaser.Math.Clamp(Math.floor(progress * SPRITE_FRAMES), 0, SPRITE_FRAMES - 1);
    if (next === this.frame) return;
    this.frame = next;
    this.sprite.setFrame(next);
    this.shadow.setScale(SHADOW_SCALE_BY_FRAME[next] ?? 1);
    // 프레임이 바뀌는 순간 살짝 주저앉아서 "변했다"가 눈에 들어오게
    this.scene.tweens.add({
      targets: this.sprite,
      scaleY: { from: SCALE * 0.85, to: SCALE },
      scaleX: { from: SCALE * 1.08, to: SCALE },
      duration: 180,
      ease: 'Back.easeOut',
    });
  }

  onClick(handler: () => void): void {
    this.sprite.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, handler);
  }

  playCollected(): void {
    this.sprite.disableInteractive();
    this.scene.tweens.add({
      targets: this.container,
      y: this.container.y - 40,
      alpha: 0,
      scale: 0.6,
      duration: 250,
      ease: 'Quad.easeIn',
      onComplete: () => this.container.setVisible(false),
    });
  }

  playWrong(): void {
    this.scene.tweens.add({
      targets: this.sprite,
      x: { from: -6, to: 6 },
      duration: 50,
      yoyo: true,
      repeat: 2,
      onComplete: () => this.sprite.setX(0),
    });
  }

  moveTo(x: number, y: number, durationMs: number): void {
    this.scene.tweens.add({ targets: this.container, x, y, duration: durationMs, ease: 'Sine.easeInOut' });
  }

  destroy(): void {
    this.container.destroy();
  }
}
