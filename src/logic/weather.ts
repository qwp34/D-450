import type { ObjectCategory, ObjectDef } from '../config/objects';

/**
 * 날씨 이벤트가 게임에 효과를 줄 때 쓰는 창구.
 * GameScene이 구현해서 넘겨준다 (날씨 로직은 Phaser/렌더링을 직접 모름).
 */
export interface WeatherContext {
  /** 아직 화면에 남아 있는 (수거·소멸되지 않은) 사물 */
  readonly activeObjects: readonly ObjectDef[];
  /** 사물을 화면 안의 랜덤 위치로 옮긴다 */
  relocate(def: ObjectDef): void;
}

/**
 * 날씨 이벤트 하나의 정의. 바람·햇빛 등은 이 인터페이스를 구현해서 추가한다.
 * 효과는 두 종류:
 *  - 지속 효과: 이벤트가 진행되는 동안 매 프레임 적용 (분해 속도 배율)
 *  - 일회성 효과: 시작/종료 시점에 한 번 실행 (사물 이동 등)
 */
export interface WeatherEvent {
  /** 렌더링 쪽에서 연출(파티클 등)을 고를 때 쓰는 키 */
  readonly id: string;
  /** 진행 중 상단에 표시할 문구 */
  readonly label: string;
  /** 실제 시간 기준 지속 시간 (ms) */
  readonly durationMs: number;
  /** 이 날씨 동안 해당 사물의 분해 속도 배율. 영향 없으면 1. */
  decaySpeedMultiplier(def: ObjectDef): number;
  onStart?(ctx: WeatherContext): void;
  onEnd?(ctx: WeatherContext): void;
}

const RAIN_SOAKED: readonly ObjectCategory[] = ['organic', 'paper'];
const RAIN_DRIFTING: readonly ObjectCategory[] = ['plastic'];

/** 비: 종이류 분해 2배, 플라스틱은 떠내려가 랜덤 위치로 이동 */
export const RAIN: WeatherEvent = {
  id: 'rain',
  label: '🌧️ 비가 내립니다',
  durationMs: 8_000,
  decaySpeedMultiplier: (def) => (RAIN_SOAKED.includes(def.category) ? 2 : 1),
  onStart: (ctx) => {
    for (const def of ctx.activeObjects) {
      if (RAIN_DRIFTING.includes(def.category)) ctx.relocate(def);
    }
  },
};

/** 언제 어떤 날씨가 오는지에 대한 예약 한 건 */
export interface ScheduledWeather {
  event: WeatherEvent;
  /** 게임 시작 후 실제 경과 시간 (ms) */
  startMs: number;
}

export interface WeatherChanges {
  started: WeatherEvent[];
  ended: WeatherEvent[];
}

/**
 * 예약된 날씨들을 경과 시간에 맞춰 시작/종료시키고,
 * 현재 진행 중인 날씨들의 분해 속도 배율을 합성해 준다.
 */
export class WeatherTimeline {
  private readonly pending: ScheduledWeather[];
  private readonly active: { event: WeatherEvent; endMs: number }[] = [];

  constructor(schedule: ScheduledWeather[]) {
    this.pending = [...schedule].sort((a, b) => a.startMs - b.startMs);
  }

  /** 경과 시간을 반영하고, 이번 호출에서 새로 시작/종료된 날씨를 돌려준다. */
  update(elapsedMs: number): WeatherChanges {
    const changes: WeatherChanges = { started: [], ended: [] };

    for (let i = this.active.length - 1; i >= 0; i--) {
      if (elapsedMs >= this.active[i].endMs) {
        changes.ended.push(this.active[i].event);
        this.active.splice(i, 1);
      }
    }

    while (this.pending.length > 0 && elapsedMs >= this.pending[0].startMs) {
      const { event, startMs } = this.pending.shift()!;
      this.active.push({ event, endMs: startMs + event.durationMs });
      changes.started.push(event);
    }

    return changes;
  }

  get activeEvents(): WeatherEvent[] {
    return this.active.map((a) => a.event);
  }

  /** 진행 중인 모든 날씨의 배율을 곱한 값 */
  decaySpeedMultiplier(def: ObjectDef): number {
    return this.active.reduce((m, a) => m * a.event.decaySpeedMultiplier(def), 1);
  }
}
