import Phaser from 'phaser';
import {
  GAME_DURATION_MS,
  GAME_HEIGHT,
  GAME_WIDTH,
  PLAY_AREA,
  RAIN_START_MAX_MS,
  RAIN_START_MIN_MS,
  SCORE_COLLECT,
  SCORE_WRONG,
} from '../config/game';
import { OBJECTS, type ObjectDef } from '../config/objects';
import { getDecayState, type DecayState } from '../logic/decay';
import { elapsedMsToGameDays, formatGameDay } from '../logic/time';
import { RAIN, WeatherTimeline, type WeatherContext, type WeatherEvent } from '../logic/weather';
import { createObjectView, OBJECT_SIZE, type ObjectView } from '../render/ObjectView';
import { createWeatherView, type WeatherView } from '../render/WeatherView';
import type { ResultData } from './ResultScene';

interface ObjectEntity {
  def: ObjectDef;
  view: ObjectView;
  state: DecayState;
  /**
   * 이 사물이 겪은 분해 일수. 평소엔 게임 내 시간과 같이 흐르지만
   * 날씨에 따라 더 빠르게 쌓일 수 있다 (예: 비 → 종이류 2배).
   */
  ageDays: number;
  collected: boolean;
  /** 부패중일 때 클릭해서 이미 감점된 적이 있는지 (감점은 사물당 1회) */
  penalized: boolean;
}

const TEXT_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: 'sans-serif',
  color: '#ffffff',
};

/** 떠내려간 사물이 다른 사물과 겹치지 않도록 유지할 최소 중심 거리 */
const RELOCATE_MIN_GAP = OBJECT_SIZE * 1.3;
const RELOCATE_TWEEN_MS = 500;
/** HUD 텍스트는 날씨 파티클(depth 10~11)보다 위에 그린다 */
const HUD_DEPTH = 20;

export class GameScene extends Phaser.Scene {
  private entities: ObjectEntity[] = [];
  private elapsedMs = 0;
  private gameDays = 0;
  private running = false;
  private score = 0;

  private weather!: WeatherTimeline;
  private weatherViews = new Map<WeatherEvent, WeatherView>();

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
    this.gameDays = 0;
    this.running = false;
    this.score = 0;
    this.weatherViews = new Map();
    this.weather = new WeatherTimeline([
      { event: RAIN, startMs: Phaser.Math.Between(RAIN_START_MIN_MS, RAIN_START_MAX_MS) },
    ]);

    this.createHud();
    this.createObjects();
    this.showStartPrompt();
  }

  update(_time: number, delta: number): void {
    if (!this.running) return;

    this.elapsedMs = Math.min(this.elapsedMs + delta, GAME_DURATION_MS);
    this.updateWeather();

    const nextGameDays = elapsedMsToGameDays(this.elapsedMs);
    const deltaDays = nextGameDays - this.gameDays;
    this.gameDays = nextGameDays;

    for (const entity of this.entities) {
      if (entity.collected || entity.state === 'gone') continue;
      entity.ageDays += deltaDays * this.weather.decaySpeedMultiplier(entity.def);
      const next = getDecayState(entity.ageDays, entity.def.decomposeDays);
      if (next !== entity.state) {
        entity.state = next;
        entity.view.setDecayState(next);
      }
    }

    this.dayText.setText(formatGameDay(this.gameDays));
    const secondsLeft = Math.ceil((GAME_DURATION_MS - this.elapsedMs) / 1000);
    this.timeLeftText.setText(`남은 시간 ${secondsLeft}초`);

    if (this.elapsedMs >= GAME_DURATION_MS) this.finish();
  }

  private updateWeather(): void {
    const { started, ended } = this.weather.update(this.elapsedMs);
    const ctx = this.weatherContext();

    for (const event of ended) {
      event.onEnd?.(ctx);
      this.weatherViews.get(event)?.destroy();
      this.weatherViews.delete(event);
    }
    for (const event of started) {
      this.weatherViews.set(event, createWeatherView(this, event));
      event.onStart?.(ctx);
    }
  }

  private weatherContext(): WeatherContext {
    const active = this.entities.filter((e) => !e.collected && e.state !== 'gone');
    return {
      activeObjects: active.map((e) => e.def),
      relocate: (def) => {
        const entity = active.find((e) => e.def === def);
        if (entity) this.relocate(entity);
      },
    };
  }

  /** 다른 사물과 겹치지 않는 랜덤 위치로 이동. 적당한 자리가 없으면 마지막 후보로 이동. */
  private relocate(entity: ObjectEntity): void {
    const others = this.entities.filter((e) => e !== entity && !e.collected && e.state !== 'gone');
    let x = entity.view.x;
    let y = entity.view.y;
    for (let attempt = 0; attempt < 30; attempt++) {
      x = Phaser.Math.Between(PLAY_AREA.left, PLAY_AREA.right);
      y = Phaser.Math.Between(PLAY_AREA.top, PLAY_AREA.bottom);
      const clear = others.every(
        (o) => Phaser.Math.Distance.Between(x, y, o.view.x, o.view.y) >= RELOCATE_MIN_GAP,
      );
      if (clear) break;
    }
    entity.view.moveTo(x, y, RELOCATE_TWEEN_MS);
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
    for (const t of [this.dayText, this.scoreText, this.timeLeftText, this.feedbackText]) t.setDepth(HUD_DEPTH);
    this.updateScoreText();
  }

  private createObjects(): void {
    const spacing = GAME_WIDTH / (OBJECTS.length + 1);
    const y = GAME_HEIGHT / 2;

    OBJECTS.forEach((def, i) => {
      const view = createObjectView(this, def, spacing * (i + 1), y);
      const entity: ObjectEntity = {
        def,
        view,
        state: 'intact',
        ageDays: 0,
        collected: false,
        penalized: false,
      };
      view.setDecayState('intact');
      view.onClick(() => this.handleClick(entity));
      this.entities.push(entity);
    });
  }

  private showStartPrompt(): void {
    const overlay = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.6)
      .setInteractive()
      .setDepth(100);
    const prompt = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2, '클릭해서 시작', { ...TEXT_STYLE, fontSize: '36px' })
      .setOrigin(0.5)
      .setDepth(101);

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
        // 감점은 사물당 한 번만. 이후 클릭은 무반응.
        if (entity.penalized) return;
        entity.penalized = true;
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
    const toItem = (e: ObjectEntity) => ({ name: e.def.name, decomposeDays: e.def.decomposeDays });
    const data: ResultData = {
      score: this.score,
      remaining: this.entities.filter((e) => !e.collected && e.state !== 'gone').map(toItem),
      collected: this.entities.filter((e) => e.collected).map(toItem),
    };
    this.scene.start('ResultScene', data);
  }
}
