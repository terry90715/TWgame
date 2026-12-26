#!/usr/bin/env python3
"""
呼叫 Gemini 生圖 API，依據專案風格基準圖 (assets/reference/style_guide.png)
與色票 (soul/art-style.json) 產出單一「台灣田野手繪筆記風」2.5D 等角鋼筆淡彩物件原圖至 assets/raw/。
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


def build_prompt(user_prompt: str, category: str, art_style: dict) -> str:
    outline = art_style.get("outlineColor", "#1E1B18")
    category_hints = {
        "building": (
            "a single isolated 2.5D isometric semi-realistic 17th-century Taiwanese Siraya "
            "village building or structure drawn in architectural field-sketch detail"
        ),
        "character": (
            "a single isolated cute chibi-proportioned 17th-century Taiwanese character or animal "
            "in 2.5D isometric three-quarter view matching the tiny charming figures in the reference"
        ),
        "vehicle": (
            "a single isolated 2.5D isometric 17th-century Taiwanese shallow-sea bamboo raft "
            "(or coastal watercraft) drawn in authentic field-sketch detail"
        ),
        "prop": (
            "a single isolated 2.5D isometric 17th-century Taiwanese natural landmark, tree, "
            "fishing weir, or cultural prop drawn in delicate field-sketch detail"
        ),
    }
    cat_hint = category_hints.get(category, category_hints["building"])

    return (
        f"Generate {cat_hint}: {user_prompt}. "
        f"Strictly match the EXACT Taiwanese field-notebook hand-drawn illustration style of the "
        f"provided reference image (style_guide.png): expressive variable-width black fountain-pen "
        f"ink outlines ({outline}) with fine hand-drawn hatching for woven bamboo, thatch, and wood textures, "
        f"and delicate localized low-saturation watercolor wash accents (soft warm straw yellow, muted sage green, "
        f"pale earthy ochre, gentle desaturated lagoon blue-green) with natural unpainted breathing highlights. "
        f"NOT pixel art, NOT 3D render, NOT glossy anime shading, NOT heavy saturated fills. "
        f"CRITICAL ISOLATION RULES: Place ONLY this single subject cleanly centered on a 100% solid, "
        f"flat pure white (#FFFFFF) background with generous empty white margin all around it. "
        f"NO paper texture, NO cream background, NO notebook borders, NO grass patches, NO ground tiles, "
        f"NO dirt floor, NO water puddles underneath, NO dotted trails, NO cast ground shadows, "
        f"NO extra background trees, NO extra clutter or secondary objects, NO text or labels."
    )


def main():
    parser = argparse.ArgumentParser(
        description="呼叫 Gemini API 生成台灣田野手繪筆記風遊戲素材"
    )
    parser.add_argument("--id", required=True, help="物件英文 ID，例如 bamboo_raft")
    parser.add_argument(
        "--category",
        choices=["building", "character", "vehicle", "prop"],
        default="building",
        help="素材分類（building / character / vehicle / prop）",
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

    full_prompt = build_prompt(args.prompt, args.category, art_style)
    contents = [full_prompt]
    if STYLE_GUIDE.exists():
        contents.append(Image.open(STYLE_GUIDE))

    client = genai.Client(api_key=api_key)
    print(f"[generate_art] 呼叫 {args.model} 生成 '{args.id}' ({args.category})...")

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
