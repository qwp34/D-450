import { END_GAME_DAYS, GAME_DURATION_MS } from '../config/game';
import { formatDuration } from '../config/objects';

/**
 * 실제 경과 시간(ms) → 게임 내 경과 일수.
 *
 * 로그 스케일: log(days + 1)이 실제 시간에 선형으로 증가한다.
 * 그래서 초반엔 하루 단위로 천천히, 후반엔 수십 년 단위로 빠르게 흐르고
 * GAME_DURATION_MS 시점에 정확히 END_GAME_DAYS에 도달한다.
 *   days(t) = (END_GAME_DAYS + 1) ^ (t / T) - 1
 */
export function elapsedMsToGameDays(elapsedMs: number): number {
  const t = Math.min(Math.max(elapsedMs / GAME_DURATION_MS, 0), 1);
  return Math.pow(END_GAME_DAYS + 1, t) - 1;
}

/** 상단 카운터용 표기: "D+37일", "D+3년", "D+120년" */
export function formatGameDay(days: number): string {
  return `D+${formatDuration(days)}`;
}
