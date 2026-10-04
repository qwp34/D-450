import Phaser from 'phaser';
import {
  GAME_DURATION_MS,
  GAME_HEIGHT,
  GAME_WIDTH,
  SCORE_COLLECT,
  SCORE_WRONG,
} from '../config/game';
import { OBJECTS, type ObjectDef } from '../config/objects';
import { getDecayState, type DecayState } from '../logic/decay';
import { elapsedMsToGameDays, formatGameDay } from '../logic/time';
import { createObjectView, type ObjectView } from '../render/ObjectView';
import type { ResultData } from './ResultScene';

interface ObjectEntity {
  def: ObjectDef;
  view: ObjectView;
  state: DecayState;
  collected: boolean;
}

const TEXT_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: 'sans-serif',
  color: '#ffffff',
};

export class GameScene extends Phaser.Scene {
  private entities: ObjectEntity[] = [];
  private elapsedMs = 0;
  private running = false;
  private score = 0;

  private dayText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private timeLeftText!: Phaser.GameObjects.Text;
  private feedbackText!: Phaser.GameObjects.Text;

  constructor() {
    super('GameScene');
  }

  create(): void {
    this.entities = [];
    this.elapsedMs = 0;
    this.running = false;
    this.score = 0;

    this.createHud();
    this.createObjects();
    this.showStartPrompt();
  }

  update(_time: number, delta: number): void {
    if (!this.running) return;

    this.elapsedMs = Math.min(this.elapsedMs + delta, GAME_DURATION_MS);
    const gameDays = elapsedMsToGameDays(this.elapsedMs);

    for (const entity of this.entities) {
      if (entity.collected) continue;
      const next = getDecayState(gameDays, entity.def.decomposeDays);
      if (next !== entity.state) {
        entity.state = next;
        entity.view.setDecayState(next);
      }
    }

    this.dayText.setText(formatGameDay(gameDays));
    const secondsLeft = Math.ceil((GAME_DURATION_MS - this.elapsedMs) / 1000);
    this.timeLeftText.setText(`남은 시간 ${secondsLeft}초`);

    if (this.elapsedMs >= GAME_DURATION_MS) this.finish();
  }

  private createHud(): void {
    this.dayText = this.add
      .text(GAME_WIDTH / 2, 48, formatGameDay(0), { ...TEXT_STYLE, fontSize: '44px', fontStyle: 'bold' })
      .setOrigin(0.5);
    this.scoreText = this.add.text(24, 20, '', { ...TEXT_STYLE, fontSize: '20px' });
    this.timeLeftText = this.add
      .text(GAME_WIDTH - 24, 20, `남은 시간 ${GAME_DURATION_MS / 1000}초`, { ...TEXT_STYLE, fontSize: '20px' })
      .setOrigin(1, 0);
    this.feedbackText = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT - 80, '', { ...TEXT_STYLE, fontSize: '24px' })
      .setOrigin(0.5);
    this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT - 36, '아직 썩지 않은 쓰레기를 클릭해서 수거하세요!', {
        ...TEXT_STYLE,
        fontSize: '16px',
        color: '#a8c5b5',
      })
      .setOrigin(0.5);
    this.updateScoreText();
  }

  private createObjects(): void {
    const spacing = GAME_WIDTH / (OBJECTS.length + 1);
    const y = GAME_HEIGHT / 2;

    OBJECTS.forEach((def, i) => {
      const view = createObjectView(this, def, spacing * (i + 1), y);
      const entity: ObjectEntity = { def, view, state: 'intact', collected: false };
      view.setDecayState('intact');
      view.onClick(() => this.handleClick(entity));
      this.entities.push(entity);
    });
  }

  private showStartPrompt(): void {
    const overlay = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.6)
      .setInteractive();
    const prompt = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2, '클릭해서 시작', { ...TEXT_STYLE, fontSize: '36px' })
      .setOrigin(0.5);

    overlay.once(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      overlay.destroy();
      prompt.destroy();
      this.running = true;
    });
  }

  private handleClick(entity: ObjectEntity): void {
    if (!this.running || entity.collected) return;

    switch (entity.state) {
      case 'intact':
        entity.collected = true;
        entity.view.playCollected();
        this.addScore(SCORE_COLLECT, `${entity.def.name} 수거!`);
        break;
      case 'decaying':
        entity.view.playWrong();
        this.addScore(SCORE_WRONG, `${entity.def.name}은(는) 이미 썩고 있어요`);
        break;
      case 'gone':
        break;
    }
  }

  private addScore(delta: number, message: string): void {
    this.score += delta;
    this.updateScoreText();

    const sign = delta > 0 ? '+' : '';
    this.feedbackText
      .setText(`${message} ${sign}${delta}`)
      .setColor(delta > 0 ? '#7CFC9A' : '#ff7b7b')
      .setAlpha(1);
    this.tweens.killTweensOf(this.feedbackText);
    this.tweens.add({ targets: this.feedbackText, alpha: 0, delay: 700, duration: 400 });
  }

  private updateScoreText(): void {
    this.scoreText.setText(`점수 ${this.score}`);
  }

  private finish(): void {
    this.running = false;
    const data: ResultData = {
      score: this.score,
      remaining: this.entities
        .filter((e) => !e.collected)
        .map((e) => ({ name: e.def.name, decomposeDays: e.def.decomposeDays })),
    };
    this.scene.start('ResultScene', data);
  }
}
