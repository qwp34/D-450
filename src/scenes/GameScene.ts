import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { FONT, FONT_BOLD, FONT_SIZE } from '../config/fonts';
import {
  END_GAME_DAYS,
  GAME_DURATION_MS,
  GAME_HEIGHT,
  GAME_WIDTH,
  RAIN_START_MAX_MS,
  RAIN_START_MIN_MS,
  SCORE_COLLECT,
  SCORE_WRONG,
} from '../config/game';
import { OBJECTS, type ObjectDef } from '../config/objects';
import { getDecayState, type DecayState } from '../logic/decay';
import { elapsedMsToGameDays, formatGameDay } from '../logic/time';
import { DAYS_PER_YEAR } from '../config/objects';
import { RAIN, WeatherTimeline, type WeatherContext, type WeatherEvent } from '../logic/weather';
import { createObjectView, type ObjectView } from '../render/ObjectView';
import { preloadObjectSprites } from '../render/SpriteObjectView';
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
  fontFamily: FONT,
  color: '#ffffff',
  stroke: '#24353b',
  strokeThickness: 4,
};

/** 카운터가 이 연수를 넘는 순간 "쿵" 하고 강조한다 */
const MILESTONE_YEARS = [1, 10, 50] as const;
/** 남은 시간이 이 초 이하가 되면 매초 경고음 + 빨간 글씨 */
const WARNING_SECONDS = 5;

// 800×600 해변 그림 기준. 종류별 후보는 서로 떨어져 있고 비가 올 때도 재사용한다.
const BEACH_SPOTS: Record<string, { x: number; y: number }[]> = {
  banana:     [{ x: 86, y: 183 }, { x: 160, y: 401 }],
  newspaper:  [{ x: 217, y: 323 }, { x: 95, y: 347 }],
  plasticBag: [{ x: 260, y: 240 }, { x: 442, y: 171 }, { x: 367, y: 337 }],
  aluminumCan: [{ x: 457, y: 313 }, { x: 707, y: 312 }],
  petBottle:  [{ x: 603, y: 188 }, { x: 529, y: 335 }, { x: 623, y: 249 }],
};
const RELOCATE_TWEEN_MS = 500;
/** HUD 텍스트는 날씨 파티클(depth 10~11)보다 위에 그린다 */
const HUD_DEPTH = 20;

export class GameScene extends Phaser.Scene {
  private entities: ObjectEntity[] = [];
  private elapsedMs = 0;
  private gameDays = 0;
  private sunlight!: Phaser.GameObjects.Rectangle;
  private parasolShadow!: Phaser.GameObjects.Ellipse;
  private running = false;
  private score = 0;
  private nextMilestone = 0;
  private lastSecondsLeft = 0;

  private weather!: WeatherTimeline;
  private weatherViews = new Map<WeatherEvent, WeatherView>();

  private dayText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private timeLeftText!: Phaser.GameObjects.Text;
  private feedbackText!: Phaser.GameObjects.Text;

  constructor() {
    super('GameScene');
  }

  preload(): void {
    this.load.image('beach', 'backgrounds/beach.png');
    this.load.image('beach-parasol', 'backgrounds/beach-parasol.png');
    preloadObjectSprites(this);
  }

  create(): void {
    this.entities = [];
    this.elapsedMs = 0;
    this.gameDays = 0;
    this.running = false;
    this.score = 0;
    this.nextMilestone = 0;
    this.lastSecondsLeft = GAME_DURATION_MS / 1000;
    this.weatherViews = new Map();
    this.weather = new WeatherTimeline([
      { event: RAIN, startMs: Phaser.Math.Between(RAIN_START_MIN_MS, RAIN_START_MAX_MS) },
    ]);

    this.add.image(0, 0, 'beach').setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setDepth(-1);
    // 햇빛은 쓰레기(depth 0)보다 위에 깔아서 배경과 같은 빛을 받게 한다.
    // 파라솔(depth 2)보다는 아래라 파라솔은 원래 색 그대로.
    this.sunlight = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0xffbc78)
      .setOrigin(0).setDepth(1);
    this.parasolShadow = this.add.ellipse(590, 548, 265, 58, 0x594637, 0.19)
      .setDepth(-0.5);
    this.updateSunlight();

    this.createHud();
    this.createObjects();
    // 불투명한 천만 뒤의 사물을 가린다. 선베드 다리 사이의 빈 공간은 클릭할 수 있다.
    this.add.image(392, 285, 'beach-parasol')
      .setOrigin(0).setDisplaySize(450, 420).setDepth(2)
      .setInteractive({ pixelPerfect: true, alphaTolerance: 96 });
    this.showStartPrompt();

    this.input.keyboard?.on('keydown-M', () => this.toggleMute());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => sfx.rainStop());
  }

  update(_time: number, delta: number): void {
    if (!this.running) return;

    this.elapsedMs = Math.min(this.elapsedMs + delta, GAME_DURATION_MS);
    this.updateWeather();

    const nextGameDays = elapsedMsToGameDays(this.elapsedMs);
    const deltaDays = nextGameDays - this.gameDays;
    this.gameDays = nextGameDays;
    this.updateSunlight();

    for (const entity of this.entities) {
      if (entity.collected || entity.state === 'gone') continue;
      entity.ageDays += deltaDays * this.weather.decaySpeedMultiplier(entity.def);
      entity.view.setDecayProgress(entity.ageDays / entity.def.decomposeDays);
      const next = getDecayState(entity.ageDays, entity.def.decomposeDays);
      if (next !== entity.state) {
        entity.state = next;
        entity.view.setDecayState(next);
      }
    }

    this.dayText.setText(formatGameDay(this.gameDays));
    this.checkMilestone();

    const secondsLeft = Math.ceil((GAME_DURATION_MS - this.elapsedMs) / 1000);
    if (secondsLeft !== this.lastSecondsLeft) {
      this.lastSecondsLeft = secondsLeft;
      this.timeLeftText.setText(`남은 시간 ${secondsLeft}초`);
      if (secondsLeft <= WARNING_SECONDS && secondsLeft > 0) {
        this.timeLeftText.setColor('#ff7b7b');
        sfx.tick();
      }
    }

    if (this.elapsedMs >= GAME_DURATION_MS) this.finish();
  }

  /** 100년을 한 번의 아침→한낮→노을 변화로 압축한다. */
  private updateSunlight(): void {
    const progress = Math.log1p(this.gameDays) / Math.log1p(END_GAME_DAYS);
    const sunAngle = Math.PI * progress;
    const elevation = Math.sin(sunAngle);
    if (progress < 0.5) {
      this.sunlight.setFillStyle(0xffbd78, 0.20 * (1 - elevation));
    } else {
      this.sunlight.setFillStyle(0xea795f, 0.33 * (1 - elevation));
    }
    const offset = Math.cos(sunAngle);
    this.parasolShadow.setX(585 + 65 * offset)
      .setScale(1.25 - 0.52 * elevation, 1 - 0.20 * elevation)
      .setAngle(-12 * offset);
  }

  private updateWeather(): void {
    const { started, ended } = this.weather.update(this.elapsedMs);
    const ctx = this.weatherContext();

    for (const event of ended) {
      event.onEnd?.(ctx);
      if (event.id === 'rain') sfx.rainStop();
      this.weatherViews.get(event)?.destroy();
      this.weatherViews.delete(event);
    }
    for (const event of started) {
      this.weatherViews.set(event, createWeatherView(this, event));
      event.onStart?.(ctx);
      if (event.id === 'rain') sfx.rainStart();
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

  /** 현재 위치를 제외한 같은 종류의 다른 해변 단서로 이동. */
  private relocate(entity: ObjectEntity): void {
    const candidates = BEACH_SPOTS[entity.def.id].filter(
      (spot) => spot.x !== entity.view.x || spot.y !== entity.view.y,
    );
    const next = Phaser.Utils.Array.GetRandom(candidates);
    entity.view.moveTo(next.x, next.y, RELOCATE_TWEEN_MS);
  }

  private createHud(): void {
    this.dayText = this.add
      .text(GAME_WIDTH / 2, 48, formatGameDay(0), { ...TEXT_STYLE, fontFamily: FONT_BOLD, fontSize: FONT_SIZE.counter })
      .setOrigin(0.5);
    this.scoreText = this.add.text(24, 20, '', { ...TEXT_STYLE, fontSize: FONT_SIZE.body });
    this.timeLeftText = this.add
      .text(GAME_WIDTH - 24, 20, `남은 시간 ${GAME_DURATION_MS / 1000}초`, { ...TEXT_STYLE, fontSize: FONT_SIZE.body })
      .setOrigin(1, 0);
    this.feedbackText = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT - 80, '', { ...TEXT_STYLE, fontSize: FONT_SIZE.body })
      .setOrigin(0.5);
    this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT - 36, '아직 썩지 않은 쓰레기를 클릭해서 수거하세요!', {
        ...TEXT_STYLE,
        fontSize: FONT_SIZE.body,
        color: '#a8c5b5',
      })
      .setOrigin(0.5)
      .setDepth(HUD_DEPTH);
    for (const t of [this.dayText, this.scoreText, this.timeLeftText, this.feedbackText]) t.setDepth(HUD_DEPTH);
    this.updateScoreText();
  }

  private createObjects(): void {
    OBJECTS.forEach((def) => {
      const { x, y } = Phaser.Utils.Array.GetRandom(BEACH_SPOTS[def.id]);
      const view = createObjectView(this, def, x, y);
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
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2, '클릭해서 시작', { ...TEXT_STYLE, fontFamily: FONT_BOLD, fontSize: FONT_SIZE.title })
      .setOrigin(0.5)
      .setDepth(101);
    const hint = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 140, 'M 키: 소리 켜기/끄기', { ...TEXT_STYLE, fontSize: FONT_SIZE.body, color: '#a8c5b5' })
      .setOrigin(0.5)
      .setDepth(101);
    // 시작 문구가 깜빡이면 "누르라는 거구나"가 바로 읽힌다
    this.tweens.add({ targets: prompt, alpha: 0.3, duration: 600, yoyo: true, repeat: -1 });

    overlay.once(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      overlay.destroy();
      prompt.destroy();
      hint.destroy();
      // 브라우저 정책상 소리는 사용자 클릭 이후에만 낼 수 있다
      sfx.unlock();
      sfx.start();
      this.running = true;
    });
  }

  private handleClick(entity: ObjectEntity): void {
    if (!this.running || entity.collected) return;

    switch (entity.state) {
      case 'intact':
        entity.collected = true;
        entity.view.playCollected();
        sfx.collect();
        this.popScore(entity.view.x, entity.view.y, SCORE_COLLECT);
        this.addScore(SCORE_COLLECT, `${entity.def.name} 수거!`);
        break;
      case 'decaying':
        // 감점은 사물당 한 번만. 이후 클릭은 무반응.
        if (entity.penalized) return;
        entity.penalized = true;
        entity.view.playWrong();
        sfx.wrong();
        this.cameras.main.shake(160, 0.006);
        this.popScore(entity.view.x, entity.view.y, SCORE_WRONG);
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

  /** 클릭한 자리에서 "+10" / "-5"가 튀어올랐다 사라진다 */
  private popScore(x: number, y: number, delta: number): void {
    const text = this.add
      .text(x, y - 20, `${delta > 0 ? '+' : ''}${delta}`, {
        ...TEXT_STYLE,
        fontFamily: FONT_BOLD,
        fontSize: FONT_SIZE.title,
        color: delta > 0 ? '#7CFC9A' : '#ff7b7b',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(HUD_DEPTH);
    this.tweens.add({
      targets: text,
      y: y - 80,
      alpha: 0,
      duration: 700,
      ease: 'Cubic.easeOut',
      onComplete: () => text.destroy(),
    });
  }

  /** 1년·10년·50년을 넘는 순간 카운터를 크게 튕겨서 "시간이 이만큼 흘렀다"를 체감시킨다 */
  private checkMilestone(): void {
    const target = MILESTONE_YEARS[this.nextMilestone];
    if (target === undefined || this.gameDays < target * DAYS_PER_YEAR) return;
    this.nextMilestone++;
    this.tweens.killTweensOf(this.dayText);
    this.dayText.setScale(1).setColor('#f4d03f');
    this.tweens.add({
      targets: this.dayText,
      scale: 1.35,
      duration: 120,
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => this.dayText.setColor('#ffffff'),
    });
  }

  private toggleMute(): void {
    const muted = sfx.toggleMute();
    this.feedbackText.setText(muted ? '🔇 소리 끔' : '🔊 소리 켬').setColor('#ffffff').setAlpha(1);
    this.tweens.killTweensOf(this.feedbackText);
    this.tweens.add({ targets: this.feedbackText, alpha: 0, delay: 700, duration: 400 });
  }

  private updateScoreText(): void {
    this.scoreText.setText(`점수 ${this.score}`);
  }

  private finish(): void {
    this.running = false;
    sfx.rainStop();
    sfx.end();
    const toItem = (e: ObjectEntity) => ({ name: e.def.name, decomposeDays: e.def.decomposeDays });
    const data: ResultData = {
      score: this.score,
      remaining: this.entities.filter((e) => !e.collected && e.state !== 'gone').map(toItem),
      collected: this.entities.filter((e) => e.collected).map(toItem),
    };
    // 바로 넘기지 않고 잠깐 어두워지면서 "끝났다"는 여운을 준다
    this.cameras.main.fadeOut(600, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('ResultScene', data);
    });
  }
}
