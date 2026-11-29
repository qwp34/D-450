"""
스프라이트를 배경 화풍에 맞춘다.

AI가 만든 도트는 새까만 외곽선 + 쨍한 색이라 해변 배경 위에서 스티커처럼 떠 보인다.
배경 일러스트는 진한 갈색 외곽선과 따뜻한 햇빛 톤을 쓰므로, 같은 규칙을 스프라이트에 적용한다.

 1. 외곽선: 아주 어두운 픽셀을 배경 외곽선 색(진한 갈색)으로 바꾼다
 2. 주변광: 나머지 픽셀을 모래색 쪽으로 살짝 섞는다 (배경과 같은 햇빛을 받는 느낌)

원본은 art-src/sprites-raw/ 에 보관하고 항상 원본에서 다시 만든다 (여러 번 돌려도 결과가 같음).
처음 실행하면 public/sprites/ 의 현재 파일을 원본으로 복사해 둔다.

사용법:
  python3 tools/restyle_sprites.py            # 모든 스프라이트
  python3 tools/restyle_sprites.py banana     # 하나만
"""

import shutil
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "art-src" / "sprites-raw"
OUT_DIR = ROOT / "public" / "sprites"

# 해변 배경(public/backgrounds/beach.png)에서 뽑은 색
OUTLINE = (74, 49, 34)  # 배경 사물들의 외곽선 갈색
AMBIENT = (240, 184, 112)  # 모래색 = 장면 전체의 반사광

OUTLINE_LUMA = 60  # 이보다 어두운 픽셀은 외곽선으로 본다
AMBIENT_MIX = 0.12  # 주변광 섞는 비율


def luma(r: int, g: int, b: int) -> float:
    return 0.3 * r + 0.59 * g + 0.11 * b


def restyle(src: Path, dst: Path) -> None:
    img = Image.open(src).convert("RGBA")
    px = img.load()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if luma(r, g, b) < OUTLINE_LUMA:
                px[x, y] = (*OUTLINE, a)
            else:
                px[x, y] = (
                    round(r + (AMBIENT[0] - r) * AMBIENT_MIX),
                    round(g + (AMBIENT[1] - g) * AMBIENT_MIX),
                    round(b + (AMBIENT[2] - b) * AMBIENT_MIX),
                    a,
                )
    img.save(dst)
    print(f"정리: {dst.relative_to(ROOT)}")


def main() -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    # 원본 보관: 아직 보관 안 된 스프라이트만 복사
    for f in OUT_DIR.glob("*.png"):
        raw = RAW_DIR / f.name
        if not raw.exists():
            shutil.copy(f, raw)

    names = sys.argv[1:] or [p.stem for p in sorted(RAW_DIR.glob("*.png"))]
    for name in names:
        restyle(RAW_DIR / f"{name}.png", OUT_DIR / f"{name}.png")


if __name__ == "__main__":
    main()
