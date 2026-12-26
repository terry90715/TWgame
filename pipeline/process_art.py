#!/usr/bin/env python3
"""
自動去背（Flood-fill 移除純色邊緣背景）、緊密裁切、最佳化縮放 PNG，
存進 assets/sprites/<id>.png 並自動更新 assets/manifest.json。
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


def remove_edge_background(im: Image.Image, tolerance: int = 28) -> Image.Image:
    rgba = im.convert("RGBA")
    arr = np.array(rgba)
    h, w, _ = arr.shape

    # 若四角本身已經是透明背景，跳過 flood-fill
    corners = [arr[0, 0], arr[0, w - 1], arr[h - 1, 0], arr[h - 1, w - 1]]
    if all(c[3] < 20 for c in corners):
        return rgba

    # 以左上角為基準背景色做 BFS flood-fill，避免誤刪物件內部的白色（如衣服、鹿斑）
    bg_rgb = arr[0, 0, :3].astype(np.int16)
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

    return Image.fromarray(arr, "RGBA")


def crop_and_resize(im: Image.Image, max_dim: int) -> Image.Image:
    arr = np.array(im)
    alpha = arr[:, :, 3]
    ys, xs = np.where(alpha > 20)
    if len(xs) > 0 and len(ys) > 0:
        im = im.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))
    w, h = im.size
    scale = min(max_dim / w, max_dim / h, 1.0)
    nw, nh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
    return im.resize((nw, nh), Image.Resampling.LANCZOS)


def main():
    parser = argparse.ArgumentParser(description="去背裁切台灣田野手繪風精靈圖並自動更新 manifest.json")
    parser.add_argument("--input", required=True, help="輸入原圖路徑，例如 assets/raw/bamboo_raft.png")
    parser.add_argument("--id", required=True, help="精靈圖 ID，例如 bamboo_raft")
    parser.add_argument("--category", choices=["building", "character", "vehicle", "prop"], default="building")
    parser.add_argument("--max-dim", type=int, default=None, help="儲存圖片最大邊長（px）")
    parser.add_argument("--display-w", type=int, default=None, help="遊戲內預設顯示寬度")
    parser.add_argument("--anchor-x", type=float, default=0.5)
    parser.add_argument("--anchor-y", type=float, default=None)
    parser.add_argument("--tolerance", type=int, default=28, help="去背色差容忍度")
    args = parser.parse_args()

    default_max_dim = {"building": 360, "character": 160, "vehicle": 220, "prop": 240}
    default_display_w = {"building": 120, "character": 44, "vehicle": 76, "prop": 80}
    default_anchor_y = {"building": 0.82, "character": 0.92, "vehicle": 0.78, "prop": 0.85}

    max_dim = args.max_dim or default_max_dim[args.category]
    display_w = args.display_w or default_display_w[args.category]
    anchor_y = args.anchor_y if args.anchor_y is not None else default_anchor_y[args.category]

    im = Image.open(args.input)
    im = remove_edge_background(im, tolerance=args.tolerance)
    im = crop_and_resize(im, max_dim=max_dim)

    SPRITES_DIR.mkdir(parents=True, exist_ok=True)
    out_path = SPRITES_DIR / f"{args.id}.png"
    im.save(out_path, "PNG", optimize=True)

    if MANIFEST_PATH.exists():
        manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    else:
        manifest = {"tileWidth": 72, "tileHeight": 36, "sprites": {}}

    manifest.setdefault("sprites", {})[args.id] = {
        "src": f"assets/sprites/{args.id}.png",
        "anchorX": args.anchor_x,
        "anchorY": anchor_y,
        "displayW": display_w,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"[process_art] 已完成去背裁切: {out_path} ({im.size[0]}x{im.size[1]})")
    print(f"[process_art] 已自動更新: {MANIFEST_PATH}")


if __name__ == "__main__":
    main()
