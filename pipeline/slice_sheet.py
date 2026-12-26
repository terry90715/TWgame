#!/usr/bin/env python3
"""
多格拼盤自動切圖腳本（支援 grid 等分與 auto 空白帶投影模式）：
將一張 cols × rows 的手繪素材拼盤切分、呼叫 process_art 去背與保留安全邊距緊密裁邊、
輸出 assets/sprites/<id>.png、更新 assets/manifest.json，並產出棋盤格目檢預覽圖。
"""
import argparse
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

# 讓腳本無論從根目錄或 pipeline/ 執行都能順利匯入 process_art
SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import process_art  # noqa: E402

ROOT = SCRIPT_DIR.parent
RAW_DIR = ROOT / "assets" / "raw"


def detect_segments_1d(is_blank: np.ndarray, expected: int, min_gap: int = 8) -> list[tuple[int, int]] | None:
    """從 1D 空白帶布林陣列偵測非空白區段，回傳 (start, end) 列表（以相鄰空白帶中點切分，避免截斷邊緣筆觸）。"""
    length = len(is_blank)
    # 找出所有連續非空白區段
    ink_spans = []
    in_ink = False
    start = 0
    for i, b in enumerate(is_blank):
        if not b and not in_ink:
            in_ink = True
            start = i
        elif b and in_ink:
            in_ink = False
            ink_spans.append((start, i))
    if in_ink:
        ink_spans.append((start, length))

    # 合併間隔小於 min_gap 的鄰近區段（例如薩鼓宜叮噹線、鬥走塵土等分離筆觸）
    merged = []
    for s, e in ink_spans:
        if merged and (s - merged[-1][1]) < min_gap:
            merged[-1] = (merged[-1][0], e)
        else:
            merged.append((s, e))

    if len(merged) != expected:
        return None

    # 使用相鄰物件之間空白帶的中點作為安全切縫
    cuts = [0]
    for i in range(len(merged) - 1):
        mid = (merged[i][1] + merged[i + 1][0]) // 2
        cuts.append(mid)
    cuts.append(length)
    return [(cuts[i], cuts[i + 1]) for i in range(expected)]


def compute_grid_boxes(w: int, h: int, cols: int, rows: int) -> list[tuple[int, int, int, int]]:
    xs = [int(round(i * w / cols)) for i in range(cols + 1)]
    ys = [int(round(j * h / rows)) for j in range(rows + 1)]
    boxes = []
    for r in range(rows):
        for c in range(cols):
            boxes.append((xs[c], ys[r], xs[c + 1], ys[r + 1]))
    return boxes


def compute_auto_boxes(im: Image.Image, cols: int, rows: int, tolerance: int = 24) -> tuple[list[tuple[int, int, int, int]], str]:
    rgb = np.array(im.convert("RGB"))
    h, w, _ = rgb.shape
    border = np.concatenate([rgb[0, :], rgb[h - 1, :], rgb[:, 0], rgb[:, w - 1]], axis=0)
    bg = np.median(border, axis=0).astype(np.int16)

    diff = np.abs(rgb.astype(np.int16) - bg).max(axis=2)
    is_bg = diff <= tolerance

    # 若一整行／一整列有超過 99.5% 為純白背景，視為空白帶
    row_blank = is_bg.mean(axis=1) >= 0.995
    col_blank = is_bg.mean(axis=0) >= 0.995

    row_segs = detect_segments_1d(row_blank, rows, min_gap=max(12, h // (rows * 12)))
    col_segs = detect_segments_1d(col_blank, cols, min_gap=max(12, w // (cols * 12)))

    if row_segs is None or col_segs is None:
        print(
            f"[slice_sheet] 警告：auto 空白帶偵測未找到恰好 {cols}x{rows} 個區塊，自動退回 grid 等分模式。",
            file=sys.stderr,
        )
        return compute_grid_boxes(w, h, cols, rows), "grid (auto fallback)"

    boxes = []
    for y0, y1 in row_segs:
        for x0, x1 in col_segs:
            boxes.append((x0, y0, x1, y1))
    return boxes, "auto"


def draw_checkerboard(w: int, h: int, cell: int = 12) -> Image.Image:
    board = Image.new("RGBA", (w, h), (238, 238, 238, 255))
    draw = ImageDraw.Draw(board)
    for y in range(0, h, cell):
        for x in range(0, w, cell):
            if ((x // cell) + (y // cell)) % 2 == 1:
                draw.rectangle([x, y, x + cell - 1, y + cell - 1], fill=(216, 216, 216, 255))
    return board


def render_preview_sheet(
    results: list[tuple[str, Image.Image]],
    cols: int,
    rows: int,
    out_path: Path,
) -> None:
    cell_w, cell_h = 240, 240
    label_h = 28
    pad = 14
    total_w = cols * cell_w + (cols + 1) * pad
    total_h = rows * (cell_h + label_h) + (rows + 1) * pad

    canvas = Image.new("RGBA", (total_w, total_h), (245, 241, 230, 255))
    draw = ImageDraw.Draw(canvas)

    for idx, (sid, sp) in enumerate(results):
        r, c = divmod(idx, cols)
        x0 = pad + c * (cell_w + pad)
        y0 = pad + r * (cell_h + label_h + pad)

        chk = draw_checkerboard(cell_w, cell_h, cell=12)
        canvas.alpha_composite(chk, (x0, y0))
        draw.rectangle([x0, y0, x0 + cell_w - 1, y0 + cell_h - 1], outline=(110, 95, 80, 255), width=2)

        sw, sh = sp.size
        scale = min((cell_w - 24) / sw, (cell_h - 24) / sh, 1.0)
        if scale < 1.0:
            disp = sp.resize((max(1, round(sw * scale)), max(1, round(sh * scale))), Image.Resampling.LANCZOS)
        else:
            disp = sp

        px = x0 + (cell_w - disp.width) // 2
        py = y0 + (cell_h - disp.height) // 2
        canvas.alpha_composite(disp, (px, py))

        label_y = y0 + cell_h + 6
        draw.text((x0 + 4, label_y), f"{sid} ({sw}x{sh})", fill=(30, 27, 24, 255))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out_path, "PNG", optimize=True)


def main():
    parser = argparse.ArgumentParser(description="多格手繪素材拼盤自動切圖、去背與目檢預覽腳本")
    parser.add_argument("--input", required=True, help="輸入拼盤圖檔路徑")
    parser.add_argument("--cols", type=int, required=True, help="橫向欄數（例如 3）")
    parser.add_argument("--rows", type=int, required=True, help="縱向列數（例如 2）")
    parser.add_argument("--ids", required=True, help="逗號分隔的精靈圖 ID（由左到右、由上到下）")
    parser.add_argument("--category", choices=process_art.CATEGORIES, default="icon", help="素材分類（預設 icon）")
    parser.add_argument("--display-w", type=int, default=None, help="選填：遊戲內顯示寬度")
    parser.add_argument("--max-dim", type=int, default=None, help="選填：輸出最大邊長（px）")
    parser.add_argument("--mode", choices=["grid", "auto"], default="grid", help="切圖模式：grid（預設等分）或 auto（空白帶偵測）")
    parser.add_argument("--tolerance", type=int, default=28, help="去背色差容忍度")
    parser.add_argument("--pad", type=int, default=6, help="每格去背後四周安全留白邊距（px）")
    args = parser.parse_args()

    ids = [s.strip() for s in args.ids.split(",") if s.strip()]
    expected = args.cols * args.rows
    if len(ids) != expected:
        print(f"錯誤：--ids 數量（{len(ids)}）與 cols×rows（{args.cols}×{args.rows}={expected}）不相符。", file=sys.stderr)
        sys.exit(1)

    in_path = Path(args.input)
    if not in_path.exists():
        print(f"錯誤：找不到輸入檔 {in_path}", file=sys.stderr)
        sys.exit(1)

    im = Image.open(in_path).convert("RGBA")
    w, h = im.size

    if args.mode == "auto":
        boxes, used_mode = compute_auto_boxes(im, args.cols, args.rows, tolerance=args.tolerance)
    else:
        boxes, used_mode = compute_grid_boxes(w, h, args.cols, args.rows), "grid"

    print(f"[slice_sheet] 開始切圖 {in_path.name} ({w}x{h}) -> {args.cols}x{args.rows} ({used_mode})")

    results: list[tuple[str, Image.Image]] = []
    for sid, box in zip(ids, boxes):
        cell_im = im.crop(box)
        final_im, out_path = process_art.process_image_to_sprite(
            im=cell_im,
            sprite_id=sid,
            category=args.category,
            max_dim=args.max_dim,
            display_w=args.display_w,
            tolerance=args.tolerance,
            pad=args.pad,
            remove_inner_white_holes=True,
        )
        results.append((sid, final_im))
        print(f"  [OK] {sid} -> {out_path.relative_to(ROOT)} ({final_im.size[0]}x{final_im.size[1]}, {final_im.mode})")

    preview_path = RAW_DIR / f"{in_path.stem}_preview.png"
    render_preview_sheet(results, args.cols, args.rows, preview_path)
    print(f"[slice_sheet] 目檢預覽圖已產出: {preview_path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
