/** 사물 재질 분류. 날씨 등 효과 대상을 판정할 때 사용. */
export type ObjectCategory = 'organic' | 'paper' | 'plastic' | 'metal';

/** 게임에 등장하는 사물 한 종류의 정적 데이터. */
export interface ObjectDef {
  /** 내부 식별자 (스프라이트 키 등으로도 재사용 가능) */
  id: string;
  /** 화면/결과에 표시할 이름 */
  name: string;
  category: ObjectCategory;
  /** 자연 상태에서 완전히 분해되기까지 걸리는 일수 */
  decomposeDays: number;
  /** 프로토타입용 네모 색상 (0xRRGGBB) */
  color: number;
}

export const DAYS_PER_YEAR = 365;

export const OBJECTS: readonly ObjectDef[] = [
  { id: 'banana', name: '바나나껍질', category: 'organic', decomposeDays: 14, color: 0xf4d03f },
  { id: 'newspaper', name: '신문지', category: 'paper', decomposeDays: 42, color: 0xbfb6a0 },
  { id: 'plasticBag', name: '비닐봉지', category: 'plastic', decomposeDays: 20 * DAYS_PER_YEAR, color: 0xf2f2f2 },
  { id: 'aluminumCan', name: '알루미늄캔', category: 'metal', decomposeDays: 200 * DAYS_PER_YEAR, color: 0xe74c3c },
  { id: 'petBottle', name: '페트병', category: 'plastic', decomposeDays: 450 * DAYS_PER_YEAR, color: 0x5dade2 },
];

/** 일수를 "14일" / "20년" 형태로 표기. 1년 미만은 일, 이상은 년 단위. */
export function formatDuration(days: number): string {
  if (days < DAYS_PER_YEAR) return `${Math.floor(days)}일`;
  return `${Math.floor(days / DAYS_PER_YEAR)}년`;
}
