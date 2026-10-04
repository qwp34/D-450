import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/game';
import { formatDuration } from '../config/objects';

export interface ResultData {
  score: number;
  /** 플레이어가 수거하지 못하고 자연에 남겨진 사물 */
  remaining: { name: string; decomposeDays: number }[];
}

const TEXT_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: 'sans-serif',
  color: '#ffffff',
};

export class ResultScene extends Phaser.Scene {
  constructor() {
    super('ResultScene');
  }

  create(data: ResultData): void {
    const cx = GAME_WIDTH / 2;

    this.add.text(cx, 70, 'D+500년, 게임 종료', { ...TEXT_STYLE, fontSize: '36px', fontStyle: 'bold' }).setOrigin(0.5);
    this.add.text(cx, 130, `점수 ${data.score}`, { ...TEXT_STYLE, fontSize: '32px', color: '#7CFC9A' }).setOrigin(0.5);

    this.add
      .text(cx, 200, '수거하지 못한 사물', { ...TEXT_STYLE, fontSize: '22px', color: '#a8c5b5' })
      .setOrigin(0.5);

    if (data.remaining.length === 0) {
      this.add.text(cx, 250, '모두 수거했어요!', { ...TEXT_STYLE, fontSize: '20px' }).setOrigin(0.5);
    } else {
      data.remaining.forEach((item, i) => {
        this.add
          .text(cx, 245 + i * 36, `${item.name} — 실제 분해 기간 ${formatDuration(item.decomposeDays)}`, {
            ...TEXT_STYLE,
            fontSize: '20px',
          })
          .setOrigin(0.5);
      });
    }

    const retry = this.add
      .text(cx, 520, '[ 다시 하기 ]', { ...TEXT_STYLE, fontSize: '24px', color: '#f4d03f' })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    retry.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.scene.start('GameScene'));
  }
}
