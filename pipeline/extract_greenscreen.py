#!/usr/bin/env python3
"""
《麻豆社 1620s》連續動畫生產線工具（步驟 3 & 4）：
綠幕／藍幕／洋紅幕動作影片 → 去背＋鋼筆墨線去溢色（Despill）→ 均勻抽幀去重
→ 統一腳底中線錨點與固定頭身高度 → 輸出精靈表 PNG、棋盤格 3× 邊緣目檢圖、循環預覽 GIF
並可選登記至 assets/manifest.json。

用法範例：
  python3 pipeline/extract_greenscreen.py \
    --input assets/raw/mada_walk_blue.mp4 \
    --id mada_walk \
    --action move \
    --key-color auto \
    --frames 8 \
    --fps 10 \
    --display-h 58 \
    --preview-out assets/raw/mada_walk_preview.png \
    --gif-out assets/raw/mada_walk_loop.gif
"""
import argparse
import json
import shutil
import subprocess
import sys
import tempfile
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SPRITES_DIR = ROOT / "assets" / "sprites"
MANIFEST_PATH = ROOT / "assets" / "manifest.json"


def probe_video_info(video_path: Path) -> tuple[float, float]:
    """Return (duration_sec, fps) using ffprobe."""
    cmd = [
        "ffprobe",
        "-v", "error",
        "-select_streams", "v:0",
        "-show_entries", "stream=r_frame_rate,duration:format=duration",
        "-of", "json",
        str(video_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    info = json.loads(res.stdout)
    stream = (info.get("streams") or [{}])[0]
    dur = float(stream.get("duration") or info.get("format", {}).get("duration") or 0.0)
    fps_str = stream.get("r_frame_rate", "24/1")
    if "/" in fps_str:
        num, den = fps_str.split("/")
        fps = float(num) / max(1.0, float(den))
    else:
        fps = float(fps_str)
    return dur, fps


def extract_raw_frames(
    input_path: Path,
    target_frames: int,
    start_sec: float = 0.0,
    end_sec: float = 0.0,
    trim_start: float = 0.0,
    trim_end: float = 0.0,
) -> list[Image.Image]:
    """Extract evenly spaced RGB frames from a video file (or load PNGs from a directory)."""
    if input_path.is_dir():
        pngs = sorted(list(input_path.glob("*.png")) + list(input_path.glob("*.jpg")))
        if not pngs:
            raise ValueError(f"資料夾內找不到任何影格圖片：{input_path}")
        if len(pngs) > target_frames:
            idxs = np.linspace(0, len(pngs) - 1, target_frames, endpoint=True)
            pngs = [pngs[int(round(i))] for i in idxs]
        return [Image.open(p).convert("RGB") for p in pngs]

    if not shutil.which("ffmpeg"):
        raise RuntimeError("找不到 ffmpeg，請先安裝 ffmpeg 後再執行影片拆幀。")

    duration, src_fps = probe_video_info(input_path)
    eff_start = max(0.0, start_sec if start_sec > 0 else trim_start)
    if end_sec > 0:
        eff_end = min(duration, end_sec) if duration > 0 else end_sec
    elif duration > 0:
        eff_end = max(eff_start + 0.05, duration - max(0.0, trim_end))
    else:
        eff_end = 0.0
    eff_dur = max(0.05, eff_end - eff_start) if eff_end > eff_start else 0.0

    with tempfile.TemporaryDirectory(prefix="twgame_gs_") as tmpdir:
        out_pat = str(Path(tmpdir) / "frame_%04d.png")
        cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(input_path)]
        vf_parts = []
        if eff_start > 0 or (eff_end > 0 and (end_sec > 0 or trim_end > 0)):
            if eff_end > eff_start:
                vf_parts.append(f"trim=start={eff_start:.4f}:end={eff_end:.4f},setpts=PTS-STARTPTS")
            else:
                vf_parts.append(f"trim=start={eff_start:.4f},setpts=PTS-STARTPTS")
        if vf_parts:
            cmd += ["-vf", ",".join(vf_parts)]
        cmd += ["-vsync", "0", out_pat]
        subprocess.run(cmd, check=True)

        extracted = sorted(Path(tmpdir).glob("frame_*.png"))
        if not extracted:
            raise RuntimeError(f"ffmpeg 無法從影片抽出任何影格：{input_path}")
        return [Image.open(p).convert("RGB") for p in extracted]


def detect_key_mode(frame_rgb: np.ndarray, requested: str) -> tuple[str, np.ndarray]:
    """Detect backdrop chroma mode and exact median border RGB."""
    h, w, _ = frame_rgb.shape
    strip = max(4, min(h, w) // 40)
    border = np.concatenate([
        frame_rgb[:strip, :, :].reshape(-1, 3),
        frame_rgb[h - strip:, :, :].reshape(-1, 3),
        frame_rgb[:, :strip, :].reshape(-1, 3),
        frame_rgb[:, w - strip:, :].reshape(-1, 3),
    ], axis=0)
    bg_rgb = np.median(border, axis=0).astype(np.float32)

    req = requested.strip().lower()
    if req in ("green", "blue", "magenta"):
        return req, bg_rgb
    if req.startswith("#") and len(req) == 7:
        custom = np.array([int(req[1:3], 16), int(req[3:5], 16), int(req[5:7], 16)], dtype=np.float32)
        if custom[1] > max(custom[0], custom[2]) + 40:
            return "green", custom
        if custom[2] > max(custom[0], custom[1]) + 40:
            return "blue", custom
        if min(custom[0], custom[2]) > custom[1] + 40:
            return "magenta", custom
        return "custom", custom

    # Auto-detect from border median
    r, g, b = bg_rgb
    if g > max(r, b) + 45:
        return "green", bg_rgb
    if b > max(r, g) + 45:
        return "blue", bg_rgb
    if min(r, b) > g + 45:
        return "magenta", bg_rgb
    return "custom", bg_rgb


def _connected_to_border(mask: np.ndarray) -> np.ndarray:
    """Fast border-seeded flood-fill on a boolean mask."""
    h, w = mask.shape
    vis = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        if mask[0, x] and not vis[0, x]:
            vis[0, x] = True
            q.append((0, x))
        if mask[h - 1, x] and not vis[h - 1, x]:
            vis[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if mask[y, 0] and not vis[y, 0]:
            vis[y, 0] = True
            q.append((y, 0))
        if mask[y, w - 1] and not vis[y, w - 1]:
            vis[y, w - 1] = True
            q.append((y, w - 1))
    while q:
        cy, cx = q.popleft()
        if cy > 0 and mask[cy - 1, cx] and not vis[cy - 1, cx]:
            vis[cy - 1, cx] = True
            q.append((cy - 1, cx))
        if cy + 1 < h and mask[cy + 1, cx] and not vis[cy + 1, cx]:
            vis[cy + 1, cx] = True
            q.append((cy + 1, cx))
        if cx > 0 and mask[cy, cx - 1] and not vis[cy, cx - 1]:
            vis[cy, cx - 1] = True
            q.append((cy, cx - 1))
        if cx + 1 < w and mask[cy, cx + 1] and not vis[cy, cx + 1]:
            vis[cy, cx + 1] = True
            q.append((cy, cx + 1))
    return vis


def _dilate_bool(mask: np.ndarray, iters: int = 1) -> np.ndarray:
    out = mask.copy()
    for _ in range(iters):
        p = np.pad(out, 1, mode="constant", constant_values=False)
        out = (
            p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
            | p[:-2, :-2] | p[:-2, 2:] | p[2:, :-2] | p[2:, 2:]
        )
    return out


def chroma_key_and_despill(
    im: Image.Image,
    key_mode: str,
    bg_rgb: np.ndarray,
    key_low: float = 42.0,
    key_high: float = 95.0,
    despill: float = 0.88,
) -> Image.Image:
    """
    Remove green/blue/magenta chroma backdrop with pen-ink-safe edge despill.
    Protects subtle olive/sage leaves inside the character when keying green screen
    by requiring high chroma excess + border/hole connectivity.
    """
    rgb = np.array(im.convert("RGB"), dtype=np.float32)
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]

    if key_mode == "green":
        excess = g - np.maximum(r, b)
        # Distance to exact measured backdrop color
        dist = np.linalg.norm(rgb - bg_rgb.reshape(1, 1, 3), axis=2)
        bg_candidate = (excess > key_low * 0.72) & (dist < 165.0)
        strong_hole = (excess > key_high * 0.92) & (dist < 130.0)
    elif key_mode == "blue":
        excess = b - np.maximum(r, g)
        dist = np.linalg.norm(rgb - bg_rgb.reshape(1, 1, 3), axis=2)
        bg_candidate = (excess > key_low * 0.72) & (dist < 175.0)
        strong_hole = (excess > key_high * 0.85) & (dist < 135.0)
    elif key_mode == "magenta":
        excess = np.minimum(r, b) - g
        dist = np.linalg.norm(rgb - bg_rgb.reshape(1, 1, 3), axis=2)
        bg_candidate = (excess > key_low * 0.72) & (dist < 175.0)
        strong_hole = (excess > key_high * 0.85) & (dist < 135.0)
    else:
        dist = np.linalg.norm(rgb - bg_rgb.reshape(1, 1, 3), axis=2)
        excess = np.maximum(0.0, 120.0 - dist)
        bg_candidate = dist < key_high
        strong_hole = dist < key_low

    # Exterior connected backdrop + unmistakable interior chroma holes (e.g. between legs/arms)
    exterior = _connected_to_border(bg_candidate)
    key_zone = exterior | strong_hole
    # Narrow 2px transition fringe adjacent to key_zone for smooth anti-aliased ink edges
    fringe_zone = _dilate_bool(key_zone, iters=2)

    alpha = np.full(r.shape, 255.0, dtype=np.float32)
    # Fully transparent in pure backdrop
    alpha[key_zone & (excess >= key_high)] = 0.0
    # Smooth soft ramp in anti-aliased edge zone
    in_ramp = fringe_zone & (excess > key_low * 0.45) & (excess < key_high)
    t = np.clip((excess - key_low * 0.45) / max(1.0, key_high - key_low * 0.45), 0.0, 1.0)
    alpha[in_ramp] = np.minimum(alpha[in_ramp], (1.0 - t[in_ramp]) * 255.0)
    alpha[key_zone & (excess >= key_low * 0.78)] = np.minimum(
        alpha[key_zone & (excess >= key_low * 0.78)],
        np.clip((1.0 - (excess[key_zone & (excess >= key_low * 0.78)] - key_low * 0.78) / max(1.0, key_high - key_low * 0.78)) * 180.0, 0.0, 180.0),
    )

    # Suppress tiny low-alpha compression dust
    alpha[alpha < 18.0] = 0.0

    # Pen-Ink Despill on edge halo (3px border around keyed area)
    # Neutral-metal safe: avoids shifting gray spearhead to warm yellow or leaving magenta fringe!
    despill_zone = _dilate_bool(alpha < 245.0, iters=2) & (alpha > 0.0)
    if key_mode == "green":
        limit = np.maximum(r, b)
        spill = np.maximum(0.0, g - limit)
        g = np.where(despill_zone, g - spill * despill, g)
        dark_ink = despill_zone & (limit < 72.0) & (spill > 8.0)
        g = np.where(dark_ink, np.minimum(g, limit * 0.98), g)
    elif key_mode == "blue":
        limit = np.maximum(r, g)
        spill = np.maximum(0.0, b - limit)
        # Protect neutral gray steel spearhead (low R-G diff, high brightness): clamp softly toward neutral avg
        avg_rg = (r + g) * 0.5
        is_neutral_gray = (np.abs(r - g) < 16.0) & (avg_rg > 95.0)
        target_b = np.where(is_neutral_gray, avg_rg, limit)
        b = np.where(despill_zone, b - np.maximum(0.0, b - target_b) * despill, b)
        # Prevent magenta halo when blue drops slightly below red on anti-aliased rims
        mag_rim = despill_zone & (alpha < 210.0) & ((r - g) > 22.0) & ((b - g) > 10.0)
        r = np.where(mag_rim, r - (r - g) * 0.35 * despill, r)
        dark_ink = despill_zone & (limit < 72.0) & (spill > 8.0)
        b = np.where(dark_ink, np.minimum(b, limit * 0.98), b)
    elif key_mode == "magenta":
        spill = np.maximum(0.0, np.minimum(r, b) - g)
        r = np.where(despill_zone, r - spill * despill, r)
        b = np.where(despill_zone, b - spill * despill, b)

    # Un-premultiply faint backdrop color from semi-transparent anti-aliased rim pixels
    a_norm = alpha / 255.0
    semi = (a_norm > 0.08) & (a_norm < 0.88)
    if key_mode in ("green", "blue", "magenta"):
        r = np.where(semi, np.clip((r - bg_rgb[0] * (1.0 - a_norm) * 0.55) / np.maximum(a_norm, 0.25), 0, 255), r)
        g = np.where(semi, np.clip((g - bg_rgb[1] * (1.0 - a_norm) * 0.55) / np.maximum(a_norm, 0.25), 0, 255), g)
        b = np.where(semi, np.clip((b - bg_rgb[2] * (1.0 - a_norm) * 0.55) / np.maximum(a_norm, 0.25), 0, 255), b)

    out = np.stack([
        np.clip(r, 0, 255).astype(np.uint8),
        np.clip(g, 0, 255).astype(np.uint8),
        np.clip(b, 0, 255).astype(np.uint8),
        np.clip(alpha, 0, 255).astype(np.uint8),
    ], axis=2)

    fg = out[:, :, 3] >= 30
    if fg.any():
        out = _remove_tiny_specks(out, min_area=25)

    return Image.fromarray(out, "RGBA")


def _remove_tiny_specks(arr: np.ndarray, min_area: int = 25) -> np.ndarray:
    h, w, _ = arr.shape
    fg = arr[:, :, 3] >= 30
    vis = np.zeros((h, w), dtype=bool)
    ys, xs = np.nonzero(fg)
    for y0, x0 in zip(ys.tolist(), xs.tolist()):
        if vis[y0, x0]:
            continue
        q = deque([(y0, x0)])
        vis[y0, x0] = True
        pts = [(y0, x0)]
        while q:
            cy, cx = q.popleft()
            for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                if 0 <= ny < h and 0 <= nx < w and fg[ny, nx] and not vis[ny, nx]:
                    vis[ny, nx] = True
                    q.append((ny, nx))
                    pts.append((ny, nx))
        if len(pts) < min_area:
            for py, px in pts:
                arr[py, px, 3] = 0
    return arr


def deduplicate_and_select_frames(
    frames: list[Image.Image], target_count: int, dedup_loop: bool = True
) -> list[Image.Image]:
    """Drop duplicate closing loop frame if nearly identical to frame 0, then pick target_count with exact periodic spacing."""
    if len(frames) <= 1:
        return frames
    pool = list(frames)
    if dedup_loop and len(pool) > target_count:
        a0 = np.array(pool[0].resize((96, 96)), dtype=np.float32)
        al = np.array(pool[-1].resize((96, 96)), dtype=np.float32)
        mae = float(np.mean(np.abs(a0 - al)))
        if mae < 6.5:
            pool = pool[:-1]
    n = len(pool)
    if n > target_count:
        if dedup_loop:
            # Periodic spacing over [0, n) so the wrap step (last -> 0) matches every internal step!
            idxs = [int(round(i * n / target_count)) % n for i in range(target_count)]
        else:
            idxs = [int(round(i * n / target_count)) % n for i in range(target_count)]
        pool = [pool[idx] for idx in idxs]
    return pool


def align_and_pack_frames(
    keyed_frames: list[Image.Image],
    target_height: int = 256,
    anchor_x: float = 0.5,
    anchor_y: float = 0.92,
    pad_x_ratio: float = 0.12,
    pad_y: int = 10,
    flip_x: bool = False,
    align_mode: str = "locked",
) -> tuple[list[Image.Image], Image.Image, dict]:
    """
    Align every frame using a FULL-SEQUENCE UNION BOUNDING BOX + 12% horizontal safe margin.
    - align_mode='locked' (DEFAULT for locked-camera Flow/Seedance videos): crops EVERY frame
      with the exact same global union box so torso & head have ZERO horizontal/vertical jitter!
    - align_mode='per-frame': re-centers each frame by its own foot median (only for drifting cameras).
    """
    work_frames = [im.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for im in keyed_frames] if flip_x else keyed_frames

    measurements = []
    union_x0, union_y0 = 10**9, 10**9
    union_x1, union_y1 = -1, -1
    all_foot_xs = []
    for im in work_frames:
        arr = np.array(im)
        mask = arr[:, :, 3] >= 40
        if not mask.any():
            raise ValueError("去背後發現空白影格，請調整 --key-color 或 --key-low / --key-high。")
        ys, xs = np.nonzero(mask)
        y0, y1 = int(ys.min()), int(ys.max())
        x0, x1 = int(xs.min()), int(xs.max())
        union_x0, union_y0 = min(union_x0, x0), min(union_y0, y0)
        union_x1, union_y1 = max(union_x1, x1), max(union_y1, y1)
        char_h = max(1, y1 - y0 + 1)
        foot_band_y = y1 - max(4, int(char_h * 0.14))
        foot_xs = xs[ys >= foot_band_y]
        foot_cx = float(np.median(foot_xs)) if len(foot_xs) > 0 else (x0 + x1) * 0.5
        if len(foot_xs) > 0:
            all_foot_xs.append(foot_cx)
        measurements.append((x0, y0, x1, y1, char_h, foot_cx))

    union_w = max(1, union_x1 - union_x0 + 1)
    union_h = max(1, union_y1 - union_y0 + 1)
    usable_h = max(48, int(round(target_height * anchor_y)) - pad_y)
    scale = usable_h / union_h

    if align_mode == "locked":
        global_foot_cx = float(np.median(all_foot_xs)) if all_foot_xs else (union_x0 + union_x1) * 0.5
        max_left = (global_foot_cx - union_x0) * scale
        max_right = (union_x1 - global_foot_cx) * scale
        max_above = union_h * scale
    else:
        max_left = max((fcx - min(x0, union_x0)) * scale for (x0, _, _, _, _, fcx) in measurements)
        max_right = max((max(x1, union_x1) - fcx) * scale for (_, _, x1, _, _, fcx) in measurements)
        max_above = max((y1 - min(y0, union_y0)) * scale for (_, y0, _, y1, _, _) in measurements)

    union_w_scaled = union_w * scale
    safe_pad_x = max(10, int(np.ceil(union_w_scaled * pad_x_ratio)))
    half_w = int(np.ceil(max(max_left, max_right))) + safe_pad_x
    cell_w = max(48, half_w * 2)
    cell_h = max(target_height, int(np.ceil((max_above + pad_y) / anchor_y)))
    if cell_w % 2 != 0:
        cell_w += 1
    if cell_h % 2 != 0:
        cell_h += 1

    foot_target_x = int(round(cell_w * anchor_x))
    foot_target_y = int(round(cell_h * anchor_y))

    aligned = []
    if align_mode == "locked":
        nw = max(1, int(round(union_w * scale)))
        nh = max(1, int(round(union_h * scale)))
        local_foot_x = int(round((global_foot_cx - union_x0) * scale))
        paste_x = foot_target_x - local_foot_x
        paste_y = foot_target_y - nh
        for im in work_frames:
            crop = im.crop((union_x0, union_y0, union_x1 + 1, union_y1 + 1))
            resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)
            rarr = np.array(resized)
            rarr[:, :, 3] = np.where(rarr[:, :, 3] < 16, 0, rarr[:, :, 3])
            resized = Image.fromarray(rarr, "RGBA")
            cell = Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
            cell.alpha_composite(resized, (paste_x, paste_y))
            aligned.append(cell)
    else:
        for im, (x0, y0, x1, y1, _ch, foot_cx) in zip(work_frames, measurements):
            crop = im.crop((x0, y0, x1 + 1, y1 + 1))
            nw = max(1, int(round(crop.width * scale)))
            nh = max(1, int(round(crop.height * scale)))
            resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)
            rarr = np.array(resized)
            rarr[:, :, 3] = np.where(rarr[:, :, 3] < 16, 0, rarr[:, :, 3])
            resized = Image.fromarray(rarr, "RGBA")
            cell = Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
            local_foot_x = int(round((foot_cx - x0) * scale))
            paste_x = foot_target_x - local_foot_x
            paste_y = foot_target_y - nh
            cell.alpha_composite(resized, (paste_x, paste_y))
            aligned.append(cell)

    sheet = Image.new("RGBA", (cell_w * len(aligned), cell_h), (0, 0, 0, 0))
    for i, cell in enumerate(aligned):
        sheet.paste(cell, (i * cell_w, 0))

    metrics = {
        "frames": len(aligned),
        "frameW": cell_w,
        "frameH": cell_h,
        "anchorX": anchor_x,
        "anchorY": anchor_y,
        "scale": round(scale, 4),
    }
    return aligned, sheet, metrics


def make_checkerboard(w: int, h: int, sq: int = 8) -> Image.Image:
    ys = np.arange(h)[:, None] // sq
    xs = np.arange(w)[None, :] // sq
    pat = (xs + ys) % 2
    arr = np.where(pat[:, :, None] == 0, 232, 198).astype(np.uint8)
    rgb = np.repeat(arr, 3, axis=2)
    return Image.fromarray(rgb, "RGB")


def save_inspection_preview(
    aligned: list[Image.Image],
    out_path: Path,
    sprite_id: str,
    key_mode: str,
    anchor_x: float,
    anchor_y: float,
) -> None:
    """Save a checkerboard strip (wrapped at 8 cols/row) + 2x/3x zoomed edge-inspection panel."""
    n = len(aligned)
    cw, ch = aligned[0].size
    pad = 14
    header_h = 30
    cols = min(n, 8)
    rows = (n + cols - 1) // cols
    row_h = ch + 26
    strip_w = max(560, cols * (cw + pad) + pad)
    zoom = 2 if ch >= 220 else 3
    zoom_w, zoom_h = cw * zoom, ch * zoom
    total_w = max(strip_w, zoom_w * 3 + pad * 4)
    total_h = header_h + rows * row_h + 14 + header_h + zoom_h + pad * 2

    canvas = Image.new("RGB", (total_w, total_h), (245, 239, 224))
    draw = ImageDraw.Draw(canvas)
    draw.text(
        (pad, 8),
        f"{sprite_id} | key={key_mode} | {n} frames | cell={cw}x{ch} | red crosshair = foot anchor ({anchor_x:.2f}, {anchor_y:.2f})",
        fill=(30, 27, 24),
    )

    for i, frame in enumerate(aligned):
        r, c = divmod(i, cols)
        x = pad + c * (cw + pad)
        y = header_h + r * row_h
        chk = make_checkerboard(cw, ch, sq=10).convert("RGBA")
        chk.alpha_composite(frame)
        canvas.paste(chk.convert("RGB"), (x, y))
        draw.rectangle([x, y, x + cw - 1, y + ch - 1], outline=(140, 128, 110), width=1)
        ax = x + int(round(cw * anchor_x))
        ay = y + int(round(ch * anchor_y))
        draw.line([(ax - 8, ay), (ax + 8, ay)], fill=(200, 45, 35), width=2)
        draw.line([(ax, ay - 8), (ax, ay + 8)], fill=(200, 45, 35), width=2)
        draw.text((x + 4, y + ch + 4), f"#{i + 1}", fill=(60, 52, 44))

    z_top = header_h + rows * row_h + 14
    draw.text(
        (pad, z_top + 6),
        f"{zoom}x Edge & Despill Inspection (Verify crisp #1E1B18 pen ink, zero green/blue/magenta fringe):",
        fill=(30, 27, 24),
    )
    mid_idx = n // 2
    panels = [
        (f"Frame #1 ({zoom}x Checkerboard)", aligned[0], True),
        (f"Frame #1 ({zoom}x Vellum #EFEAD8)", aligned[0], False),
        (f"Frame #{mid_idx + 1} ({zoom}x Checkerboard)", aligned[mid_idx], True),
    ]
    for p_idx, (label, fr, use_chk) in enumerate(panels):
        px = pad + p_idx * (zoom_w + pad)
        py = z_top + header_h
        z_fr = fr.resize((zoom_w, zoom_h), Image.Resampling.NEAREST)
        bg = make_checkerboard(zoom_w, zoom_h, sq=12).convert("RGBA") if use_chk else Image.new("RGBA", (zoom_w, zoom_h), (239, 234, 216, 255))
        bg.alpha_composite(z_fr)
        canvas.paste(bg.convert("RGB"), (px, py))
        draw.rectangle([px, py, px + zoom_w - 1, py + zoom_h - 1], outline=(90, 82, 72), width=1)
        draw.text((px + 4, py + 4), label, fill=(30, 27, 24))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out_path, "PNG")


def save_loop_gif(
    aligned: list[Image.Image],
    out_path: Path,
    fps: int = 12,
    scale: int = 1,
    anchor_x: float = 0.5,
    anchor_y: float = 0.92,
) -> None:
    """Save looping preview GIF on warm vellum background with soft ground shadow."""
    cw, ch = aligned[0].size
    eff_scale = scale if ch >= 220 else max(scale, 2)
    gw, gh = cw * eff_scale + 48, ch * eff_scale + 48
    gif_frames = []
    for fr in aligned:
        bg = Image.new("RGBA", (gw, gh), (239, 234, 216, 255))
        draw = ImageDraw.Draw(bg)
        cx = gw // 2
        cy = 24 + int(round(ch * eff_scale * anchor_y))
        draw.ellipse([cx - int(cw * eff_scale * 0.28), cy - 7, cx + int(cw * eff_scale * 0.28), cy + 7], fill=(176, 166, 146, 120))
        scaled = fr.resize((cw * eff_scale, ch * eff_scale), Image.Resampling.NEAREST)
        bg.alpha_composite(scaled, (24, 24))
        gif_frames.append(bg.convert("P", palette=Image.Palette.ADAPTIVE, colors=255))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    duration_ms = max(40, int(round(1000.0 / max(1, fps) / 10.0)) * 10)
    gif_frames[0].save(
        out_path,
        save_all=True,
        append_images=gif_frames[1:],
        duration=duration_ms,
        loop=0,
        optimize=False,
    )


def register_manifest(
    sprite_id: str,
    rel_src: str,
    action: str,
    metrics: dict,
    fps: int,
    loop: bool,
    display_h: int,
    facing: str,
) -> None:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    display_w = int(round(display_h * (metrics["frameW"] / max(1, metrics["frameH"]))))
    manifest.setdefault("sprites", {})[sprite_id] = {
        "src": rel_src,
        "action": action,
        "facing": facing,
        "frames": metrics["frames"],
        "fps": fps,
        "loop": loop,
        "frameW": metrics["frameW"],
        "frameH": metrics["frameH"],
        "anchorX": metrics["anchorX"],
        "anchorY": metrics["anchorY"],
        "displayH": display_h,
        "displayW": display_w,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="綠幕／藍幕影片去背、去溢色並拆解對齊為 Retina 精靈表")
    parser.add_argument("--input", required=True, help="輸入綠幕／藍幕影片路徑（.mp4/.mov/.webm）或影格資料夾")
    parser.add_argument("--id", required=True, help="輸出動畫素材 ID（例如 mada_walk、dog_trot）")
    parser.add_argument("--action", default="move", choices=["idle", "move", "wave", "raft"], help="動畫狀態分類")
    parser.add_argument("--key-color", default="auto", help="背景色鍵：auto / green / blue / magenta / #RRGGBB")
    parser.add_argument("--frames", type=int, default=16, help="目標輸出影格數（預設 16，滑順手繪動態）")
    parser.add_argument("--fps", type=int, default=12, help="目標播放影格率（預設 12）")
    parser.add_argument("--loop", action="store_true", default=True, help="是否循環播放（預設 True）")
    parser.add_argument("--no-dedup", action="store_true", help="停用自動去除重複尾幀")
    parser.add_argument("--start-sec", type=float, default=0.0, help="指定擷取起始秒數（精準只切單一左右步循環）")
    parser.add_argument("--end-sec", type=float, default=0.0, help="指定擷取結束秒數（0 表示至片尾）")
    parser.add_argument("--trim-start", type=float, default=0.0, help="略過片頭秒數（未設 --start-sec 時生效）")
    parser.add_argument("--trim-end", type=float, default=0.0, help="略過片尾秒數（未設 --end-sec 時生效）")
    parser.add_argument("--key-low", type=float, default=42.0, help="色鍵羽化下限（預設 42）")
    parser.add_argument("--key-high", type=float, default=95.0, help="色鍵完全透明上限（預設 95）")
    parser.add_argument("--despill", type=float, default=0.88, help="去溢色強度 0~1（預設 0.88，防洋紅邊與灰矛頭變色）")
    parser.add_argument("--max-height", type=int, default=256, help="統一角色影格 Retina 畫素高度（預設 256）")
    parser.add_argument("--pad-ratio", type=float, default=0.12, help="聯合框左右安全留白比例（預設 0.12，防切竹矛尖）")
    parser.add_argument("--align-mode", default="locked", choices=["locked", "per-frame"], help="對齊模式：locked 鎖定鏡頭零晃動（預設）、per-frame 逐幀重對腳底")
    parser.add_argument("--anchor-x", type=float, default=0.5, help="腳底水平錨點（預設 0.5）")
    parser.add_argument("--anchor-y", type=float, default=0.92, help="腳底垂直錨點（預設 0.92）")
    parser.add_argument("--display-h", type=int, default=58, help="manifest 顯示高度 displayH（預設 58）")
    parser.add_argument("--facing", default="right", choices=["right", "left"], help="輸出精靈表角色朝向（預設 right）")
    parser.add_argument("--flip-x", action="store_true", help="拆幀時水平翻轉（例如將預設朝左黑土狗統一翻轉為朝右）")
    parser.add_argument("--out-sheet", help="精靈表輸出路徑（預設 assets/sprites/<id>_sheet.png）")
    parser.add_argument("--save-frames", action="store_true", help="額外輸出獨立影格 PNG（<id>_1.png..N.png）")
    parser.add_argument("--preview-out", help="棋盤格＋放大目檢圖輸出路徑（預設 assets/raw/<id>_preview.png）")
    parser.add_argument("--gif-out", help="循環預覽 GIF 輸出路徑（預設 assets/raw/<id>_loop.gif）")
    parser.add_argument("--register", action="store_true", help="寫入 assets/manifest.json（正式入庫才加此旗標）")
    args = parser.parse_args()

    inp = Path(args.input)
    if not inp.exists():
        print(f"錯誤：找不到輸入路徑 {inp}", file=sys.stderr)
        sys.exit(1)

    raw_frames = extract_raw_frames(inp, args.frames, args.start_sec, args.end_sec, args.trim_start, args.trim_end)
    key_mode, bg_rgb = detect_key_mode(np.array(raw_frames[0], dtype=np.float32), args.key_color)
    seg_msg = f" [{args.start_sec:.2f}s..{args.end_sec:.2f}s]" if args.end_sec > 0 or args.start_sec > 0 else ""
    print(f"[1/4] 抽出 {len(raw_frames)} 幀原生畫面{seg_msg} | 偵測色鍵={key_mode} | 邊緣中位數 RGB={bg_rgb.astype(int).tolist()}")

    # Select target_count evenly BEFORE expensive chroma-keying (faster + exact uniform loop phase!)
    selected_raw = deduplicate_and_select_frames(raw_frames, args.frames, dedup_loop=not args.no_dedup)
    keyed = [
        chroma_key_and_despill(fr, key_mode, bg_rgb, args.key_low, args.key_high, args.despill)
        for fr in selected_raw
    ]
    print(f"[2/4] 去背＋去溢色完成（despill={args.despill}），精選 {len(keyed)} 幀均勻循環序列")

    aligned, sheet, metrics = align_and_pack_frames(
        keyed,
        target_height=args.max_height,
        anchor_x=args.anchor_x,
        anchor_y=args.anchor_y,
        pad_x_ratio=args.pad_ratio,
        flip_x=args.flip_x,
        align_mode=args.align_mode,
    )
    eff_facing = ("right" if args.facing == "left" else "left") if args.flip_x else args.facing
    print(f"[3/4] {args.align_mode} 聯合框對齊完成：單格 {metrics['frameW']}x{metrics['frameH']}（facing={eff_facing}），精靈表 {sheet.width}x{sheet.height}")

    out_sheet = Path(args.out_sheet) if args.out_sheet else (SPRITES_DIR / f"{args.id}_sheet.png")
    out_sheet.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_sheet, "PNG")

    if args.save_frames:
        for i, fr in enumerate(aligned, 1):
            fr.save(out_sheet.parent / f"{args.id}_{i}.png", "PNG")

    preview_path = Path(args.preview_out) if args.preview_out else (ROOT / "assets" / "raw" / f"{args.id}_preview.png")
    save_inspection_preview(aligned, preview_path, args.id, key_mode, args.anchor_x, args.anchor_y)

    gif_path = Path(args.gif_out) if args.gif_out else (ROOT / "assets" / "raw" / f"{args.id}_loop.gif")
    save_loop_gif(aligned, gif_path, fps=args.fps, scale=1, anchor_x=args.anchor_x, anchor_y=args.anchor_y)
    print(f"[4/4] 已輸出：\n  精靈表：{out_sheet}\n  目檢圖：{preview_path}\n  預覽GIF：{gif_path}")

    if args.register:
        rel_src = str(out_sheet.relative_to(ROOT)) if out_sheet.is_relative_to(ROOT) else str(out_sheet)
        register_manifest(args.id, rel_src, args.action, metrics, args.fps, args.loop, args.display_h, eff_facing)
        print(f"  已登記至 {MANIFEST_PATH}（id={args.id}, action={args.action}, facing={eff_facing}, frames={metrics['frames']}, fps={args.fps}）")


if __name__ == "__main__":
    main()
