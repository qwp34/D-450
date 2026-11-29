import Phaser from 'phaser';
import { OBJECT_SIZE } from '../config/game';
import { FONT, FONT_SIZE } from '../config/fonts';
import type { ObjectDef } from '../config/objects';
import type { DecayState } from '../logic/decay';
import { SpriteObjectView, spriteKey } from './SpriteObjectView';

/**
 * 사물 하나의 "보이는 부분"만 담당하는 인터페이스.
 *
 * GameScene은 이 인터페이스만 사용하므로, 나중에 도트 스프라이트로 바꿀 때는
 * 이 인터페이스를 구현하는 새 클래스(예: SpriteObjectView)를 만들고
 * createObjectView()만 바꾸면 된다. 게임 로직은 건드릴 필요 없음.
 */
export interface ObjectView {
  /** 현재 화면 위치 (사물 중심) */
  readonly x: number;
  readonly y: number;
  /** 분해 상태에 맞게 외형을 갱신 */
  setDecayState(state: DecayState): void;
  /**
   * 분해 진행률(0 = 새것, 1 = 완전 분해)을 매 프레임 전달받는다.
   * 스프라이트는 이 값으로 부패 프레임을 고른다. 네모는 무시.
   */
  setDecayProgress(progress: number): void;
  /** 클릭 콜백 등록 */
  onClick(handler: () => void): void;
  /** 수거 성공 연출 후 화면에서 제거 */
  playCollected(): void;
  /** 잘못 클릭했을 때 연출 */
  playWrong(): void;
  /** 지정 위치로 이동 (떠내려감 등) */
  moveTo(x: number, y: number, durationMs: number): void;
  destroy(): void;
}

export { OBJECT_SIZE };

/** 프로토타입용: 색깔 네모 + 이름 라벨 */
export class RectObjectView implements ObjectView {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly rect: Phaser.GameObjects.Rectangle;
  private readonly baseColor: number;
  private readonly decayColor: number;

  constructor(scene: Phaser.Scene, def: ObjectDef, x: number, y: number) {
    this.scene = scene;
    this.baseColor = def.color;
    this.decayColor = Phaser.Display.Color.IntegerToColor(def.color).darken(45).color;

    this.rect = scene.add
      .rectangle(0, 0, OBJECT_SIZE, OBJECT_SIZE, this.baseColor)
      .setStrokeStyle(2, 0x000000, 0.4);
    const label = scene.add
      .text(0, OBJECT_SIZE / 2 + 16, def.name, {
        fontFamily: FONT,
        fontSize: FONT_SIZE.body,
        stroke: '#24353b', strokeThickness: 3, color: '#ffffff',
      })
      .setOrigin(0.5);

    this.container = scene.add.container(x, y, [this.rect, label]);
    this.rect.setInteractive({ useHandCursor: true });
  }

  get x(): number {
    return this.container.x;
  }

  get y(): number {
    return this.container.y;
  }

  setDecayState(state: DecayState): void {
    switch (state) {
      case 'intact':
        this.rect.setFillStyle(this.baseColor);
        this.container.setAlpha(1);
        this.container.setVisible(true);
        break;
      case 'decaying':
        this.rect.setFillStyle(this.decayColor);
        this.container.setAlpha(0.5);
        this.container.setVisible(true);
        break;
      case 'gone':
        this.container.setVisible(false);
        this.rect.disableInteractive();
        break;
    }
  }

  setDecayProgress(_progress: number): void {
    // 네모는 3단계 상태만 표현한다
  }

  onClick(handler: () => void): void {
    this.rect.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, handler);
  }

  playCollected(): void {
    this.rect.disableInteractive();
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
      targets: this.rect,
      x: { from: -6, to: 6 },
      duration: 50,
      yoyo: true,
      repeat: 2,
      onComplete: () => this.rect.setX(0),
    });
  }

  moveTo(x: number, y: number, durationMs: number): void {
    this.scene.tweens.add({
      targets: this.container,
      x,
      y,
      duration: durationMs,
      ease: 'Sine.easeInOut',
    });
  }

  destroy(): void {
    this.container.destroy();
  }
}

/**
 * 렌더링 구현 선택 지점.
 * public/sprites/{id}.png 가 로드돼 있으면 도트 스프라이트, 없으면 색깔 네모로 그린다.
 * 그래서 도트를 한 개씩 완성하는 대로 SPRITE_IDS에 추가하면 된다.
 */
export function createObjectView(
  scene: Phaser.Scene,
  def: ObjectDef,
  x: number,
  y: number,
): ObjectView {
  if (scene.textures.exists(spriteKey(def.id))) return new SpriteObjectView(scene, def, x, y);
  return new RectObjectView(scene, def, x, y);
}
