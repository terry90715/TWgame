#!/usr/bin/env python3
"""
自動去背（Flood-fill 移除純色邊緣背景與大型封閉純白背景孔洞）、留安全邊距緊密裁切、
最佳化縮放 PNG，存進 assets/sprites/<id>.png 並自動更新 assets/manifest.json。
"""
import argparse
import json
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SPRITES_DIR = ROOT / "assets" / "sprites"
MANIFEST_PATH = ROOT / "assets" / "manifest.json"

CATEGORIES = ["building", "character", "vehicle", "prop", "icon"]

DEFAULT_MAX_DIM = {
    "building": 360,
    "character": 160,
    "vehicle": 220,
    "prop": 240,
    "icon": 220,
}

DEFAULT_DISPLAY_W = {
    "building": 120,
    "character": 44,
    "vehicle": 76,
    "prop": 80,
    "icon": 96,
}

DEFAULT_ANCHOR_Y = {
    "building": 0.82,
    "character": 0.92,
    "vehicle": 0.78,
    "prop": 0.85,
    "icon": 0.5,
}


def remove_edge_background(
    im: Image.Image,
    tolerance: int = 28,
    remove_inner_white_holes: bool = True,
    min_hole_area: int = 180,
) -> Image.Image:
    rgba = im.convert("RGBA")
    arr = np.array(rgba)
    h, w, _ = arr.shape

    # 若四角本身已經是透明背景，跳過 flood-fill
    corners = [arr[0, 0], arr[0, w - 1], arr[h - 1, 0], arr[h - 1, w - 1]]
    if all(c[3] < 20 for c in corners):
        return rgba

    # 取四邊中位數作為基準背景色（避免單一角點雜點干擾）
    border_pixels = np.concatenate(
        [arr[0, :, :3], arr[h - 1, :, :3], arr[:, 0, :3], arr[:, w - 1, :3]], axis=0
    )
    bg_rgb = np.median(border_pixels, axis=0).astype(np.int16)

    visited = np.zeros((h, w), dtype=bool)
    q = deque()

    for x in range(w):
        q.append((0, x))
        q.append((h - 1, x))
    for y in range(h):
        q.append((y, 0))
        q.append((y, w - 1))

    while q:
        y, x = q.popleft()
        if y < 0 or y >= h or x < 0 or x >= w or visited[y, x]:
            continue
        visited[y, x] = True
        px = arr[y, x]
        if px[3] < 20:
            diff = 0
        else:
            diff = np.abs(px[:3].astype(np.int16) - bg_rgb).max()
        if diff <= tolerance:
            arr[y, x, 3] = 0
            q.append((y - 1, x))
            q.append((y + 1, x))
            q.append((y, x - 1))
            q.append((y, x + 1))

    # 安全清除大型封閉純白背景孔洞（如禾間高腳柱縫隙、薩鼓宜鐵環內圈、葫蘆繩圈）
    # 嚴格限制近純中性白 (min>=246, chroma<=7) 且面積 >= min_hole_area，避免誤刪米白衣料、鹿斑與小塵土
    if remove_inner_white_holes and bg_rgb.min() >= 240:
        pure_white = (
            (arr[:, :, 3] > 20)
            & (arr[:, :, 0] >= 246)
            & (arr[:, :, 1] >= 246)
            & (arr[:, :, 2] >= 246)
            & ((arr[:, :, :3].max(axis=2) - arr[:, :, :3].min(axis=2)) <= 7)
        )
        hvis = np.zeros((h, w), dtype=bool)
        for y in range(h):
            for x in range(w):
                if pure_white[y, x] and not hvis[y, x]:
                    hq = deque([(y, x)])
                    hvis[y, x] = True
                    pts = []
                    while hq:
                        cy, cx = hq.popleft()
                        pts.append((cy, cx))
                        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                            if 0 <= ny < h and 0 <= nx < w and pure_white[ny, nx] and not hvis[ny, nx]:
                                hvis[ny, nx] = True
                                hq.append((ny, nx))
                    if len(pts) >= min_hole_area:
                        # 額外擴張 1px 柔和消除孔洞白邊
                        for py, px2 in pts:
                            arr[py, px2, 3] = 0
                            for ny, nx in ((py - 1, px2), (py + 1, px2), (py, px2 - 1), (py, px2 + 1)):
                                if 0 <= ny < h and 0 <= nx < w and arr[ny, nx, 3] > 20:
                                    d = np.abs(arr[ny, nx, :3].astype(np.int16) - bg_rgb).max()
                                    if d <= tolerance + 14:
                                        arr[ny, nx, 3] = int(arr[ny, nx, 3] * 0.4)

    return Image.fromarray(arr, "RGBA")


def crop_and_resize(im: Image.Image, max_dim: int, pad: int = 4) -> Image.Image:
    arr = np.array(im)
    alpha = arr[:, :, 3]
    ys, xs = np.where(alpha > 20)
    if len(xs) > 0 and len(ys) > 0:
        x0 = max(0, int(xs.min()) - pad)
        y0 = max(0, int(ys.min()) - pad)
        x1 = min(im.width, int(xs.max()) + 1 + pad)
        y1 = min(im.height, int(ys.max()) + 1 + pad)
        im = im.crop((x0, y0, x1, y1))
    w, h = im.size
    scale = min(max_dim / w, max_dim / h, 1.0)
    nw, nh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
    if (nw, nh) != (w, h):
        im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    return im


def update_manifest_entry(
    sprite_id: str,
    display_w: int,
    anchor_x: float,
    anchor_y: float,
    manifest_path: Path = MANIFEST_PATH,
) -> None:
    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    else:
        manifest = {"tileWidth": 72, "tileHeight": 36, "sprites": {}}

    manifest.setdefault("sprites", {})[sprite_id] = {
        "src": f"assets/sprites/{sprite_id}.png",
        "anchorX": anchor_x,
        "anchorY": anchor_y,
        "displayW": display_w,
    }
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def process_image_to_sprite(
    im: Image.Image,
    sprite_id: str,
    category: str = "building",
    max_dim: int | None = None,
    display_w: int | None = None,
    anchor_x: float = 0.5,
    anchor_y: float | None = None,
    tolerance: int = 28,
    pad: int = 4,
    remove_inner_white_holes: bool = True,
    sprites_dir: Path = SPRITES_DIR,
    manifest_path: Path = MANIFEST_PATH,
) -> tuple[Image.Image, Path]:
    eff_max_dim = max_dim or DEFAULT_MAX_DIM[category]
    eff_display_w = display_w or DEFAULT_DISPLAY_W[category]
    eff_anchor_y = anchor_y if anchor_y is not None else DEFAULT_ANCHOR_Y[category]

    cleaned = remove_edge_background(
        im,
        tolerance=tolerance,
        remove_inner_white_holes=remove_inner_white_holes,
    )
    final_im = crop_and_resize(cleaned, max_dim=eff_max_dim, pad=pad)

    sprites_dir.mkdir(parents=True, exist_ok=True)
    out_path = sprites_dir / f"{sprite_id}.png"
    final_im.save(out_path, "PNG", optimize=True)

    update_manifest_entry(
        sprite_id=sprite_id,
        display_w=eff_display_w,
        anchor_x=anchor_x,
        anchor_y=eff_anchor_y,
        manifest_path=manifest_path,
    )
    return final_im, out_path


def main():
    parser = argparse.ArgumentParser(description="去背裁切台灣田野手繪風精靈圖並自動更新 manifest.json")
    parser.add_argument("--input", required=True, help="輸入原圖路徑，例如 assets/raw/bamboo_raft.png")
    parser.add_argument("--id", required=True, help="精靈圖 ID，例如 bamboo_raft")
    parser.add_argument("--category", choices=CATEGORIES, default="building")
    parser.add_argument("--max-dim", type=int, default=None, help="儲存圖片最大邊長（px）")
    parser.add_argument("--display-w", type=int, default=None, help="遊戲內預設顯示寬度")
    parser.add_argument("--anchor-x", type=float, default=0.5)
    parser.add_argument("--anchor-y", type=float, default=None)
    parser.add_argument("--tolerance", type=int, default=28, help="去背色差容忍度")
    parser.add_argument("--pad", type=int, default=4, help="裁切四周保留安全邊距（px）")
    parser.add_argument("--keep-inner-white", action="store_true", help="停用封閉純白孔洞清除")
    args = parser.parse_args()

    im = Image.open(args.input)
    final_im, out_path = process_image_to_sprite(
        im=im,
        sprite_id=args.id,
        category=args.category,
        max_dim=args.max_dim,
        display_w=args.display_w,
        anchor_x=args.anchor_x,
        anchor_y=args.anchor_y,
        tolerance=args.tolerance,
        pad=args.pad,
        remove_inner_white_holes=not args.keep_inner_white,
    )

    print(f"[process_art] 已完成去背裁切: {out_path} ({final_im.size[0]}x{final_im.size[1]})")
    print(f"[process_art] 已自動更新: {MANIFEST_PATH}")


if __name__ == "__main__":
    main()
