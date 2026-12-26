#!/usr/bin/env python3
"""
呼叫 Gemini 生圖 API，依據專案風格基準圖 (assets/reference/style_guide.png)
與色票 (soul/art-style.json) 產出單一 2.5D 開羅風像素物件原圖至 assets/raw/。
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
    outline = art_style.get("outlineColor", "#3B281E")
    cat_hint = (
        "a single 17th-century Taiwanese Siraya isometric village building/structure"
        if category == "building"
        else "a single cute chibi isometric pixel art character or animal"
    )
    return (
        f"Generate {cat_hint}: {user_prompt}. "
        f"Match the EXACT charming warm 2D isometric pixel art style, proportions, "
        f"golden thatched/bamboo textures, and dark brown pixel outlines ({outline}) "
        f"of the provided reference image. "
        f"Center the single subject on a completely solid pure white (#FFFFFF) background "
        f"with generous empty margin around it. "
        f"Crisp pixel art, NO ground tiles, NO grass, NO cast shadows on the floor, NO text."
    )


def main():
    parser = argparse.ArgumentParser(description="呼叫 Gemini API 生成像素遊戲素材")
    parser.add_argument("--id", required=True, help="物件英文 ID，例如 field_hut")
    parser.add_argument("--category", choices=["building", "character"], default="building")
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
    print(f"[generate_art] 呼叫 {args.model} 生成 '{args.id}'...")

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
