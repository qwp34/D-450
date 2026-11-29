import galmuri11Url from 'galmuri/dist/Galmuri11.woff2?url';
import galmuri11BoldUrl from 'galmuri/dist/Galmuri11-Bold.woff2?url';

/**
 * 갈무리11 (한글 도트 폰트, SIL OFL). https://github.com/quiple/galmuri
 *
 * 11px 격자로 그려진 폰트라 크기를 11의 배수(11, 22, 33, 44...)로 맞추면
 * 픽셀이 뭉개지지 않고 가장 선명하게 보인다.
 */
export const FONT = 'Galmuri11';
export const FONT_BOLD = 'Galmuri11 Bold';

export const FONT_SIZE = {
  small: '11px',
  body: '22px',
  title: '33px',
  counter: '44px',
} as const;

/**
 * Phaser 텍스트는 캔버스에 그려질 때 폰트가 이미 로드돼 있어야 한다.
 * 로드 전에 그리면 기본 폰트로 그려진 채 남으므로, 게임 생성 전에 반드시 기다린다.
 */
export async function loadFonts(): Promise<void> {
  const faces = [new FontFace(FONT, `url(${galmuri11Url})`), new FontFace(FONT_BOLD, `url(${galmuri11BoldUrl})`)];
  try {
    const loaded = await Promise.all(faces.map((f) => f.load()));
    for (const face of loaded) document.fonts.add(face);
  } catch (err) {
    // 폰트가 안 떠도 게임은 기본 폰트로 진행
    console.warn('폰트 로드 실패, 기본 폰트로 진행합니다.', err);
  }
}
