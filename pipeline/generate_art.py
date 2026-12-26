#!/usr/bin/env python3
"""
呼叫 Gemini 生圖 API，依據專案風格基準圖 (assets/reference/style_guide.png)
與色票 (soul/art-style.json) 產出單一「台灣田野手繪筆記風」2.5D 等角鋼筆淡彩物件原圖至 assets/raw/。
支援：
- --style-mode watercolor（預設：1620s 鋼筆墨線＋極輕薄透明淡彩）
- --style-mode tracing（今昔透視：建築師硫酸描圖紙藍灰單色細線速寫）
- --subject-ref <真實參考照路徑>（雙參考圖模式：圖 1 鎖定畫風、圖 2 鎖定真實建築外觀）
"""
import argparse
import json
import os
import sys
from pathlib import Path
from PIL import Image

try:
    from google import genai
    from google.genai import types
except ImportError:
    print("請先安裝套件: pip install -r pipeline/requirements.txt", file=sys.stderr)
    sys.exit(1)

ROOT = Path(__file__).resolve().parent.parent
STYLE_GUIDE = ROOT / "assets" / "reference" / "style_guide.png"
ART_STYLE_JSON = ROOT / "soul" / "art-style.json"
RAW_DIR = ROOT / "assets" / "raw"


def build_prompt(
    user_prompt: str,
    category: str,
    art_style: dict,
    style_mode: str = "watercolor",
    has_subject_ref: bool = False,
) -> str:
    outline = art_style.get("outlineColor", "#1E1B18")

    category_hints = {
        "building": (
            "a single isolated 2.5D isometric semi-realistic 17th-century Taiwanese Siraya "
            "village building or structure drawn in crisp architectural field-sketch detail"
        ),
        "character": (
            "a single isolated miniature hand-sketched Taiwanese field-notebook figure or animal "
            "in 2.5D isometric three-quarter view matching the EXACT tiny slender 3-to-3.5-head-tall "
            "figures in the reference image (minimalist tiny black dot eyes, NO large anime eyes, "
            "NO rosy cheek blush, NO oversized big-head chibi sticker look)"
        ),
        "vehicle": (
            "a single isolated 2.5D isometric 17th-century Taiwanese shallow-sea bamboo raft "
            "(or coastal watercraft) with miniature hand-sketched figures matching the EXACT tiny "
            "slender 3-to-3.5-head-tall proportions, minimalist tiny black dot eyes (NO anime eyes, "
            "NO rosy blush), and crisp pure ink-black dog silhouette style in the reference image"
        ),
        "prop": (
            "a single isolated 2.5D isometric Taiwanese cultural prop, natural landmark, fishing weir, "
            "or glossary spot illustration drawn in delicate field-sketch detail"
        ),
    }
    cat_hint = category_hints.get(category, category_hints["building"])

    if style_mode == "tracing":
        style_block = (
            "Render in a refined Taiwanese architectural tracing-paper monochrome technical-pen sketch style: "
            "crisp fine-liner blueprint-indigo (#3B5978) ink outlines with delicate architectural hatching and "
            "ultra-light translucent cool blue-grey washes only, with generous untouched white breathing highlights. "
            "NO full color, NO heavy fills, NO Chinese ink wash, NO red seals, NO photorealistic textures."
        )
    else:
        style_block = (
            f"Strictly match the EXACT Taiwanese field-notebook hand-drawn illustration style of Image 1 "
            f"(style_guide.png): delicate, airy, variable-width black fountain-pen ink outlines ({outline}) "
            f"with fine architectural pen hatching, and VERY LIGHT, airy, transparent low-saturation watercolor "
            f"washes (soft warm straw yellow, muted sage green, pale earthy ochre) leaving plenty of natural "
            f"unpainted white breathing highlights. "
            f"For any human figures: match the EXACT slender 3-to-3.5-head-tall hand-sketched miniature look "
            f"of the walking hunter in Image 1 — simple tiny black dot eyes, NO large glossy anime eyes, "
            f"NO rosy cheek blush, NO heavy digital cel-shading. "
            f"For any Taiwanese black dog: match the crisp pure ink-black silhouette with minimal fine white "
            f"highlight strokes seen in Image 1 (NOT fuzzy realistic grey fur rendering). "
            f"NOT pixel art, NOT 3D render, NOT heavy opaque painting."
        )

    ref_block = ""
    if has_subject_ref:
        ref_block = (
            "DUAL-REFERENCE RULE: Use Image 1 ONLY for the hand-drawn pen-and-wash artistic style and line weight. "
            "Use Image 2 ONLY as the real-world architectural/subject likeness reference — faithfully redraw the "
            "exact real building structure, roofline, silhouette, and proportions from Image 2 into the hand-drawn "
            "2.5D isometric field-sketch style of Image 1. Do NOT paste photographic textures. "
        )

    return (
        f"Generate {cat_hint}: {user_prompt}. "
        f"{ref_block}"
        f"{style_block} "
        f"CRITICAL ISOLATION RULES: Place ONLY this single subject cleanly centered on a 100% solid, "
        f"flat pure white (#FFFFFF) background with generous empty white margin all around it. "
        f"NO paper grain, NO cream background, NO notebook borders, NO grass patches, NO ground tiles, "
        f"NO dirt floor, NO water ripples underneath, NO dotted trails, NO cast ground shadows, "
        f"NO extra background trees, NO extra clutter or secondary objects, NO text or labels."
    )


def main():
    parser = argparse.ArgumentParser(
        description="呼叫 Gemini API 生成台灣田野手繪筆記風遊戲素材"
    )
    parser.add_argument("--id", required=True, help="物件英文 ID，例如 mada_raft")
    parser.add_argument(
        "--category",
        choices=["building", "character", "vehicle", "prop"],
        default="building",
        help="素材分類（building / character / vehicle / prop）",
    )
    parser.add_argument(
        "--style-mode",
        choices=["watercolor", "tracing"],
        default="watercolor",
        help="watercolor（1620s 鋼筆淡彩）或 tracing（硫酸紙單色細線速寫）",
    )
    parser.add_argument(
        "--subject-ref",
        default=None,
        help="選填：真實建築或物件參考照路徑（雙參考圖模式，用來鎖定真實外觀）",
    )
    parser.add_argument("--prompt", required=True, help="物件視覺描述（建議英文）")
    parser.add_argument("--model", default="gemini-2.5-flash-image", help="Gemini 生圖模型名稱")
    args = parser.parse_args()

    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        print("錯誤：未設定環境變數 GEMINI_API_KEY。", file=sys.stderr)
        sys.exit(1)

    art_style = {}
    if ART_STYLE_JSON.exists():
        art_style = json.loads(ART_STYLE_JSON.read_text(encoding="utf-8"))

    has_subject_ref = bool(args.subject_ref)
    full_prompt = build_prompt(
        args.prompt,
        args.category,
        art_style,
        style_mode=args.style_mode,
        has_subject_ref=has_subject_ref,
    )
    contents = [full_prompt]
    if STYLE_GUIDE.exists():
        contents.append(Image.open(STYLE_GUIDE))
    if args.subject_ref:
        ref_path = Path(args.subject_ref)
        if not ref_path.exists():
            print(f"錯誤：找不到參考圖 {ref_path}", file=sys.stderr)
            sys.exit(1)
        contents.append(Image.open(ref_path))

    client = genai.Client(api_key=api_key)
    print(f"[generate_art] 呼叫 {args.model} 生成 '{args.id}' ({args.category}, {args.style_mode})...")

    response = client.models.generate_content(
        model=args.model,
        contents=contents,
        config=types.GenerateContentConfig(
            response_modalities=["IMAGE"],
        ),
    )

    RAW_DIR.mkdir(parents=True, exist_ok=True)
    out_path = RAW_DIR / f"{args.id}.png"

    saved = False
    for part in response.candidates[0].content.parts:
        if getattr(part, "inline_data", None) is not None:
            out_path.write_bytes(part.inline_data.data)
            saved = True
            break

    if not saved:
        print("錯誤：Gemini 回應中未包含圖片資料。", file=sys.stderr)
        sys.exit(1)

    print(f"[generate_art] 原圖已儲存至: {out_path}")


if __name__ == "__main__":
    main()
