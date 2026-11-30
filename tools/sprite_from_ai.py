"""
AI로 생성한 "도트풍" 스프라이트시트를 진짜 픽셀아트 스프라이트시트로 정리한다.

입력: 마젠타(#FF00FF) 배경 위에 프레임 N개가 가로 한 줄로 같은 간격으로 그려진 이미지
출력: 프레임마다 SIZE×SIZE, 투명 배경, 색 MAX_COLORS개 이하인 가로 스프라이트시트 PNG

처리 순서
 1. 마젠타 배경을 마스크로 분리 (JPEG 노이즈·분홍 테두리까지 허용 오차로 제거)
 2. 이미지를 N칸으로 나누고, 모든 프레임의 사물 영역을 합친 박스를 구한다
    → 모든 프레임을 같은 박스로 자르므로 프레임이 바뀌어도 사물이 제자리에 있다
 3. 사물 영역의 색을 MAX_COLORS개로 줄인다 (팔레트 통일)
 4. SIZE×SIZE 격자로 나눠 칸마다 가장 많은 색 하나만 고른다
    → 평균을 내면 외곽선과 몸통 색이 섞여 탁해지지만, 다수결로 고르면 경계가 또렷하다

사용법:
  python3 tools/sprite_from_ai.py 원본.png public/sprites/banana.png --frames 4
"""

import argparse
from collections import Counter

from PIL import Image

MAGENTA = (255, 0, 255)


def is_background(rgb: tuple[int, int, int], tolerance: int) -> bool:
    r, g, b = rgb
    # 마젠타는 R·B가 높고 G가 낮다. 분홍빛 번짐(R·B 높고 G 중간)도 배경으로 친다.
    return r > 255 - tolerance and b > 255 - tolerance and g < tolerance + 60


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("dst")
    ap.add_argument("--frames", type=int, default=4)
    ap.add_argument("--size", type=int, default=32, help="출력 프레임 한 변 픽셀 수")
    ap.add_argument("--colors", type=int, default=16, help="최대 색 수")
    ap.add_argument("--tolerance", type=int, default=90, help="마젠타 배경 판정 허용 오차")
    ap.add_argument("--margin", type=float, default=0.06, help="사물 주변 여백 비율")
    args = ap.parse_args()

    img = Image.open(args.src).convert("RGB")
    w, h = img.size
    px = img.load()
    mask = [[not is_background(px[x, y], args.tolerance) for x in range(w)] for y in range(h)]

    cell_w = w / args.frames

    # 2. 프레임별 사물 영역을 칸 기준 좌표로 구해서 합친다
    left, top, right, bottom = cell_w, h, 0, 0
    for f in range(args.frames):
        x0, x1 = int(f * cell_w), int((f + 1) * cell_w)
        for y in range(h):
            row = mask[y]
            for x in range(x0, x1):
                if row[x]:
                    cx = x - x0
                    left, right = min(left, cx), max(right, cx)
                    top, bottom = min(top, y), max(bottom, y)
    if right <= left:
        raise SystemExit("사물을 찾지 못했어요. 배경이 마젠타인지, --tolerance 값을 확인해 주세요.")

    # 정사각형으로 맞추고 여백 추가 (가운데 정렬)
    side = max(right - left, bottom - top) * (1 + args.margin * 2)
    cx, cy = (left + right) / 2, (top + bottom) / 2
    box_left, box_top = cx - side / 2, cy - side / 2

    # 3. 사물 픽셀만 모아 팔레트를 만든다
    opaque = [px[x, y] for y in range(h) for x in range(w) if mask[y][x]]
    sample = Image.new("RGB", (len(opaque), 1))
    sample.putdata(opaque)
    pal_img = sample.quantize(colors=args.colors, method=Image.Quantize.MEDIANCUT)
    palette = pal_img.getpalette()[: args.colors * 3]
    colors = [tuple(palette[i : i + 3]) for i in range(0, len(palette), 3)]
    cache: dict[tuple[int, int, int], int] = {}

    def nearest(rgb: tuple[int, int, int]) -> int:
        if rgb not in cache:
            cache[rgb] = min(range(len(colors)), key=lambda i: sum((a - b) ** 2 for a, b in zip(rgb, colors[i])))
        return cache[rgb]

    # 4. 격자 칸마다 다수결
    out = Image.new("RGBA", (args.size * args.frames, args.size), (0, 0, 0, 0))
    op = out.load()
    step = side / args.size
    for f in range(args.frames):
        x_off = f * cell_w + box_left
        for gy in range(args.size):
            sy0, sy1 = int(box_top + gy * step), int(box_top + (gy + 1) * step)
            for gx in range(args.size):
                sx0, sx1 = int(x_off + gx * step), int(x_off + (gx + 1) * step)
                votes: Counter[int] = Counter()
                total = 0
                for y in range(max(sy0, 0), min(sy1, h)):
                    for x in range(max(sx0, 0), min(sx1, w)):
                        total += 1
                        if mask[y][x]:
                            votes[nearest(px[x, y])] += 1
                # 칸의 절반 이상이 사물일 때만 칠한다
                if total and sum(votes.values()) * 2 >= total:
                    op[f * args.size + gx, gy] = (*colors[votes.most_common(1)[0][0]], 255)

    out.save(args.dst)
    used = len({op[x, y] for x in range(out.width) for y in range(out.height) if op[x, y][3]})
    print(f"저장: {args.dst} ({out.width}×{out.height}, 프레임 {args.frames}개, 색 {used}개)")


if __name__ == "__main__":
    main()
