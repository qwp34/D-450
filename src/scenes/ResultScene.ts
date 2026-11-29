import Phaser from 'phaser';
import { END_GAME_YEARS, GAME_WIDTH } from '../config/game';
import { formatDuration } from '../config/objects';
import { FONT, FONT_BOLD, FONT_SIZE } from '../config/fonts';

export interface ResultItem {
  name: string;
  decomposeDays: number;
}

export interface ResultData {
  score: number;
  /** 수거되지 않았고 게임 종료 시점까지 분해되지도 않은 사물 */
  remaining: ResultItem[];
  /** 플레이어가 수거한 사물 */
  collected: ResultItem[];
}

const TEXT_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: FONT,
  color: '#ffffff',
};

const LINE_HEIGHT = 30;

export class ResultScene extends Phaser.Scene {
  constructor() {
    super('ResultScene');
  }

  create(data: ResultData): void {
    const cx = GAME_WIDTH / 2;
    this.cameras.main.fadeIn(400, 0, 0, 0);

    this.add.text(cx, 40, `점수 ${data.score}`, { ...TEXT_STYLE, fontFamily: FONT_BOLD, fontSize: FONT_SIZE.title, color: '#7CFC9A' }).setOrigin(0.5);

    let y = 100;
    y = this.addSection(
      y,
      `${END_GAME_YEARS}년이 지났습니다. 아직 남아있는 것들:`,
      '#ffffff',
      data.remaining,
      '모두 사라졌어요',
    );
    y = this.addSection(y + 24, '수거 완료', '#a8c5b5', data.collected, '수거한 사물이 없어요');

    const retry = this.add
      .text(cx, Math.max(y + 40, 540), '[ 다시 하기 ]', { ...TEXT_STYLE, fontSize: FONT_SIZE.body, color: '#f4d03f' })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    retry.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.scene.start('GameScene'));
  }

  /** 제목 + "이름 — 실제 분해 기간 N" 목록을 그리고, 다음 섹션이 시작할 y를 돌려준다. */
  private addSection(y: number, title: string, titleColor: string, items: ResultItem[], emptyText: string): number {
    const cx = GAME_WIDTH / 2;
    this.add.text(cx, y, title, { ...TEXT_STYLE, fontFamily: FONT_BOLD, fontSize: FONT_SIZE.body, color: titleColor }).setOrigin(0.5);
    y += 44;

    const lines = items.length > 0
      ? items.map((item) => `${item.name} — 실제 분해 기간 ${formatDuration(item.decomposeDays)}`)
      : [emptyText];
    for (const line of lines) {
      this.add.text(cx, y, line, { ...TEXT_STYLE, fontSize: FONT_SIZE.body }).setOrigin(0.5);
      y += LINE_HEIGHT;
    }
    return y;
  }
}
