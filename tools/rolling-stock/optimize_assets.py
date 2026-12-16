"""
Sepur Simulator V2 — Sprite WebP Optimizer, Manifest Compiler & Visual QA Sheet Composer
========================================================================================
Runs via system Python 3 (with Pillow WebP support):
  1. Converts Blender master RGBA PNGs -> crisp transparent WebP runtime sprites (`public/assets/trains/v2/`).
  2. Updates backward-compatible legacy side PNGs (`public/assets/trains/`).
  3. Compiles unified `public/assets/trains/v2/manifest.json` AND `src/ui/rollingStockManifest.ts`.
  4. Generates:
     - Uniform-scale Fleet Contact Sheet (all 14 vehicles at identical 40 px/m scale)
     - Before-vs-After Comparison Sheet (v0.1.7 baseline vs V2 side + 3/4 preview)
     - 120px Thumbnail Readability Validation Sheet

Usage:
    python3 tools/rolling-stock/optimize_assets.py --qa-dir <path> [--baseline-dir <path>]
"""

import argparse
import json
import os
from PIL import Image, ImageDraw


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--qa-dir", default="")
    parser.add_argument("--baseline-dir", default="")
    parser.add_argument("--webp-quality", type=int, default=92)
    args = parser.parse_args()

    script_dir = os.path.dirname(os.path.abspath(__file__))
    repo_root = os.path.abspath(os.path.join(script_dir, "../.."))
    with open(os.path.join(script_dir, "config/vehicles.json"), "r", encoding="utf-8") as f:
        cfg = json.load(f)

    renders_root = os.path.join(repo_root, "assets/rolling-stock/renders")
    v2_out_dir = os.path.join(repo_root, "public/assets/trains/v2")
    legacy_dir = os.path.join(repo_root, "public/assets/trains")
    os.makedirs(v2_out_dir, exist_ok=True)
    os.makedirs(legacy_dir, exist_ok=True)

    manifest = {
        "assetVersion": 2,
        "pixelsPerMeter": cfg["spriteConfig"]["runtimePixelsPerMeter"],
        "orthoHeightMeters": cfg["spriteConfig"]["orthoHeightMeters"],
        "vehicles": {},
    }

    webp_total_kb = 0.0
    converted = []

    for spec in cfg["vehicles"]:
        vid = spec["id"]
        slug = spec["slug"]
        vdir = os.path.join(renders_root, slug)
        meta_path = os.path.join(vdir, "metadata.json")
        if not os.path.exists(meta_path):
            continue
        with open(meta_path, "r", encoding="utf-8") as mf:
            rec = json.load(mf)

        left_png = os.path.join(vdir, "side-left.png")
        right_png = os.path.join(vdir, "side-right.png")
        prev_png = os.path.join(vdir, "preview-front.png")

        left_webp = os.path.join(v2_out_dir, f"{slug}-side-left.webp")
        right_webp = os.path.join(v2_out_dir, f"{slug}-side-right.webp")
        prev_webp = os.path.join(v2_out_dir, f"{slug}-preview.webp")

        for src, dst in ((left_png, left_webp), (right_png, right_webp), (prev_png, prev_webp)):
            if os.path.exists(src):
                im = Image.open(src).convert("RGBA")
                im.save(dst, "WEBP", quality=args.webp_quality, method=6)
                webp_total_kb += os.path.getsize(dst) / 1024.0

        # Update backward-compatible legacy PNG path from crisp V2 side-left master
        if os.path.exists(left_png):
            legacy_dst = os.path.join(legacy_dir, spec["legacySpritePng"])
            Image.open(left_png).convert("RGBA").save(legacy_dst, "PNG", optimize=True)

        # Update orthographic 2D map top-down PNG when configured for this vehicle
        top_png = os.path.join(vdir, "top.png")
        if spec.get("topSpritePng") and os.path.exists(top_png):
            top_dst = os.path.join(legacy_dir, spec["topSpritePng"])
            Image.open(top_png).convert("RGBA").save(top_dst, "PNG", optimize=True)

        # Refresh live GLB sizes from disk so manifest always reflects latest export
        lod0_p = os.path.join(repo_root, "public", rec["modelPaths"]["lod0"])
        lod1_p = os.path.join(repo_root, "public", rec["modelPaths"]["lod1"])
        lod2_p = os.path.join(repo_root, "public", rec["modelPaths"]["lod2"])
        rec["sizesKb"] = {
            "lod0_kb": round(os.path.getsize(lod0_p) / 1024.0, 1) if os.path.exists(lod0_p) else 0.0,
            "lod1_kb": round(os.path.getsize(lod1_p) / 1024.0, 1) if os.path.exists(lod1_p) else 0.0,
            "lod2_kb": round(os.path.getsize(lod2_p) / 1024.0, 1) if os.path.exists(lod2_p) else 0.0,
        }

        rec["spriteSizesKb"] = {
            "leftWebp": round(os.path.getsize(left_webp) / 1024.0, 1) if os.path.exists(left_webp) else 0.0,
            "rightWebp": round(os.path.getsize(right_webp) / 1024.0, 1) if os.path.exists(right_webp) else 0.0,
            "previewWebp": round(os.path.getsize(prev_webp) / 1024.0, 1) if os.path.exists(prev_webp) else 0.0,
        }
        manifest["vehicles"][vid] = rec
        converted.append((spec, rec, right_png, prev_png))

    # Write runtime JSON manifest
    manifest_json_path = os.path.join(v2_out_dir, "manifest.json")
    with open(manifest_json_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)

    # Emit typed TypeScript module so React UI accesses physical dimensions & coupler anchors synchronously (zero waterfall!)
    ts_lines = [
        "// Auto-generated by tools/rolling-stock/optimize_assets.py — do not edit manually.",
        "export interface RollingStockSideSpriteMeta {",
        "  widthPx: number;",
        "  heightPx: number;",
        "  pixelsPerMeter: number;",
        "  railBaselinePx: number;",
        "  couplerBaselinePx: number;",
        "  frontCouplerPx: number;",
        "  rearCouplerPx: number;",
        "}",
        "",
        "export interface RollingStockAssetManifestEntry {",
        "  vehicleId: string;",
        "  slug: string;",
        "  kind: 'loco' | 'coach' | 'wagon' | 'special';",
        "  code: string;",
        "  assetVersion: number;",
        "  plateNo?: number;",
        "  catalogGroup?: string;",
        "  era?: string;",
        "  serialCode?: string;",
        "  rdNodeId?: string;",
        "  modelPaths: { lod0: string; lod1: string; lod2: string };",
        "  sprites: { left: string; right: string; preview: string; legacyPng: string };",
        "  dimensions: {",
        "    lengthMeters: number;",
        "    carbodyLengthMeters: number;",
        "    widthMeters: number;",
        "    heightMeters: number;",
        "    bogiePivotOffsetMeters: number;",
        "  };",
        "  spriteMetadata: {",
        "    left: RollingStockSideSpriteMeta;",
        "    right: RollingStockSideSpriteMeta;",
        "  };",
        "  sizesKb?: { lod0_kb: number; lod1_kb: number; lod2_kb: number };",
        "  spriteSizesKb?: { leftWebp: number; rightWebp: number; previewWebp: number };",
        "}",
        "",
        f"export const ROLLING_STOCK_MANIFEST_PPM = {cfg['spriteConfig']['runtimePixelsPerMeter']};",
        "",
        "export const ROLLING_STOCK_V2_MANIFEST: Record<string, RollingStockAssetManifestEntry> = "
        + json.dumps(manifest["vehicles"], indent=2)
        + ";",
        "",
    ]
    ts_path = os.path.join(repo_root, "src/ui/rollingStockManifest.ts")
    with open(ts_path, "w", encoding="utf-8") as f:
        f.write("\n".join(ts_lines))

    print(
        f"[V2 OPTIMIZE] Compiled {len(converted)} vehicles -> {webp_total_kb:.1f} KB total WebP sprites "
        f"(left+right+3/4) + manifest.json + rollingStockManifest.ts"
    )

    if args.qa_dir and converted:
        os.makedirs(args.qa_dir, exist_ok=True)
        _build_fleet_contact_sheet(converted, os.path.join(args.qa_dir, "v2_fleet_contact_sheet.png"))
        _build_thumbnail_120px_sheet(converted, os.path.join(args.qa_dir, "v2_thumbnail_120px_check.png"))
        if args.baseline_dir and os.path.isdir(args.baseline_dir):
            _build_before_after_sheet(
                converted, args.baseline_dir, os.path.join(args.qa_dir, "v2_before_after_comparison.png")
            )


def _build_fleet_contact_sheet(items, out_path):
    """Stacks all vehicles at IDENTICAL 40 px/m physical scale with aligned railhead baseline!"""
    row_h = 152
    left_pad = 175
    max_w = max(rec["spriteMetadata"]["right"]["widthPx"] for _, rec, _, _ in items)
    scale = 0.68
    canvas_w = left_pad + int(max_w * scale) + 40
    canvas_h = 56 + len(items) * row_h + 24

    sheet = Image.new("RGBA", (canvas_w, canvas_h), (236, 240, 244, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((20, 16), "SEPUR SIMULATOR V2 - UNIFORM PHYSICAL SCALE FLEET CONTACT SHEET (40 px/m, ALIGNED RAILHEAD)", fill=(22, 34, 48, 255))

    for idx, (spec, rec, right_png, _) in enumerate(items):
        y0 = 54 + idx * row_h
        # Alternating light studio backdrop
        bg = (245, 248, 251, 255) if idx % 2 == 0 else (232, 237, 242, 255)
        draw.rectangle((12, y0, canvas_w - 12, y0 + row_h - 6), fill=bg, outline=(203, 213, 225, 255))

        meta_r = rec["spriteMetadata"]["right"]
        rail_y = y0 + int(meta_r["railBaselinePx"] * scale) + 4
        # Crisp steel railhead baseline reference line!
        draw.line((left_pad - 8, rail_y, canvas_w - 22, rail_y), fill=(100, 116, 139, 180), width=2)

        draw.text((22, y0 + 26), f"{spec['code']} ({spec['id']})", fill=(15, 23, 42, 255))
        draw.text((22, y0 + 46), f"Length: {spec['lengthMeters']:.1f} m", fill=(71, 85, 105, 255))
        draw.text((22, y0 + 64), f"Bogie: {spec['bogieStyle'].replace('_', ' ')}", fill=(71, 85, 105, 255))
        draw.text((22, y0 + 82), f"Sprite: {meta_r['widthPx']}x{meta_r['heightPx']}px", fill=(71, 85, 105, 255))

        if os.path.exists(right_png):
            im = Image.open(right_png).convert("RGBA")
            nw = int(im.width * scale)
            nh = int(im.height * scale)
            im_s = im.resize((nw, nh), Image.Resampling.LANCZOS)
            sheet.alpha_composite(im_s, (left_pad, y0 + 4))

    sheet.convert("RGB").save(out_path, "PNG")
    print(f"[V2 QA] Wrote uniform-scale fleet contact sheet -> {out_path}")


def _build_thumbnail_120px_sheet(items, out_path):
    """Validates visual readability of every vehicle at 120px wide (Section 4 & 14)."""
    cols = 4
    rows = (len(items) + cols - 1) // cols
    cell_w, cell_h = 180, 140
    canvas = Image.new("RGBA", (cols * cell_w + 24, rows * cell_h + 52), (241, 245, 249, 255))
    draw = ImageDraw.Draw(canvas)
    draw.text((16, 16), "120px THUMBNAIL READABILITY VALIDATION (3/4 SHOP PREVIEWS)", fill=(15, 23, 42, 255))

    for idx, (spec, _, _, prev_png) in enumerate(items):
        r, c = divmod(idx, cols)
        x0 = 12 + c * cell_w
        y0 = 44 + r * cell_h
        draw.rectangle((x0 + 4, y0 + 4, x0 + cell_w - 4, y0 + cell_h - 4), fill=(255, 255, 255, 255), outline=(203, 213, 225, 255))
        if os.path.exists(prev_png):
            im = Image.open(prev_png).convert("RGBA")
            tw = 120
            th = int(im.height * (tw / im.width))
            im_t = im.resize((tw, th), Image.Resampling.LANCZOS)
            canvas.alpha_composite(im_t, (x0 + (cell_w - tw) // 2, y0 + 18))
        draw.text((x0 + 14, y0 + cell_h - 24), f"{spec['code']} | {spec['id']}", fill=(30, 41, 59, 255))

    canvas.convert("RGB").save(out_path, "PNG")
    print(f"[V2 QA] Wrote 120px thumbnail validation sheet -> {out_path}")


def _build_before_after_sheet(items, baseline_dir, out_path):
    """Side-by-side comparison: BEFORE (v0.1.7 baseline) vs AFTER (V2 uniform side + V2 3/4 preview)."""
    row_h = 148
    canvas_w = 1380
    canvas_h = 56 + len(items) * row_h + 16
    sheet = Image.new("RGBA", (canvas_w, canvas_h), (242, 245, 249, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((18, 16), "BEFORE (v0.1.7 Stretched Side)          vs          AFTER V2 (Uniform 40 px/m Side + 3/4 Shop Preview)", fill=(15, 23, 42, 255))

    for idx, (spec, _, right_png, prev_png) in enumerate(items):
        y0 = 52 + idx * row_h
        draw.rectangle((10, y0, canvas_w - 10, y0 + row_h - 6), fill=(255, 255, 255, 255), outline=(203, 213, 225, 255))
        draw.text((20, y0 + 12), f"{spec['code']} ({spec['id']})", fill=(15, 23, 42, 255))

        before_path = os.path.join(baseline_dir, spec["legacySpritePng"])
        if os.path.exists(before_path):
            im_b = Image.open(before_path).convert("RGBA")
            im_b.thumbnail((420, 108), Image.Resampling.LANCZOS)
            sheet.alpha_composite(im_b, (24, y0 + 30))

        if os.path.exists(right_png):
            im_a = Image.open(right_png).convert("RGBA")
            scale = 0.56
            im_as = im_a.resize((int(im_a.width * scale), int(im_a.height * scale)), Image.Resampling.LANCZOS)
            sheet.alpha_composite(im_as, (490, y0 + 18))

        if os.path.exists(prev_png):
            im_p = Image.open(prev_png).convert("RGBA")
            im_p.thumbnail((230, 128), Image.Resampling.LANCZOS)
            sheet.alpha_composite(im_p, (1110, y0 + 8))

    sheet.convert("RGB").save(out_path, "PNG")
    print(f"[V2 QA] Wrote before-vs-after comparison sheet -> {out_path}")


if __name__ == "__main__":
    main()
