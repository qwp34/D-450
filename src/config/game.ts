import { DAYS_PER_YEAR } from './objects';

export const GAME_WIDTH = 800;
export const GAME_HEIGHT = 600;

/** 실제 플레이 시간 (ms) */
export const GAME_DURATION_MS = 60_000;
/** 플레이 시간이 끝났을 때 도달하는 게임 내 일수 (500년) */
export const END_GAME_DAYS = 500 * DAYS_PER_YEAR;

/** 분해 기간의 이 비율이 지나면 "부패중" 상태가 된다. */
export const DECAY_START_RATIO = 0.5;

export const SCORE_COLLECT = 10;
export const SCORE_WRONG = -5;

export const BG_COLOR = '#1e2a24';
