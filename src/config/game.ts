import { DAYS_PER_YEAR } from './objects';

export const GAME_WIDTH = 800;
export const GAME_HEIGHT = 600;

/** 사물 한 개가 화면에서 차지하는 크기 (px). 32px 도트를 3배 확대한 값. */
export const OBJECT_SIZE = 96;

/** 실제 플레이 시간 (ms) */
export const GAME_DURATION_MS = 60_000;
/**
 * 플레이 시간이 끝났을 때 도달하는 게임 내 일수 (100년).
 * 캔(200년)·페트병(450년)은 이 시점에도 분해되지 않고 남는다.
 */
export const END_GAME_YEARS = 100;
export const END_GAME_DAYS = END_GAME_YEARS * DAYS_PER_YEAR;

/** 분해 기간의 이 비율이 지나면 "부패중" 상태가 된다. */
export const DECAY_START_RATIO = 0.5;

export const SCORE_COLLECT = 10;
export const SCORE_WRONG = -5;

/** 비 이벤트가 시작될 수 있는 실제 시간 범위 (ms). 이 범위에서 랜덤으로 1회. */
export const RAIN_START_MIN_MS = 20_000;
export const RAIN_START_MAX_MS = 40_000;

/** 사물 중심이 놓일 수 있는 영역. 상단 카운터·날씨 문구, 하단 피드백·안내 문구와 겹치지 않게 잡았다. */
export const PLAY_AREA = { left: 70, right: GAME_WIDTH - 70, top: 170, bottom: GAME_HEIGHT - 170 };

export const BG_COLOR = '#1e2a24';
