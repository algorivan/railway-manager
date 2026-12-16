"""
Composes labeled per-angle PNG views (plain neutral studio backdrop + unit code + era + view label)
AND a high-resolution Contact Sheet PNG per variant (`assets/rolling-stock/catalog/<slug>/contact_sheet.png`).

Usage:
    python3 tools/rolling-stock/compose_contact_sheet.py --vehicle K3_STD
    python3 tools/rolling-stock/compose_contact_sheet.py --vol02
"""

import argparse
import json
import os
from PIL import Image, ImageDraw, ImageFont

VIEW_LABELS = [
    ("samping_kiri", "A1 · SAMPING KIRI (ORTO)"),
    ("samping_kanan", "A2 · SAMPING KANAN (ORTO)"),
    ("atas", "C · ATAS (ORTOGRAFIS)"),
    ("bawah", "D · BAWAH (ORTOGRAFIS)"),
    ("ujung_a", "B1 · UJUNG A / DEPAN"),
    ("ujung_b", "B2 · UJUNG B / BELAKANG"),
    ("perspektif_34_atas", "E1 · PERSPEKTIF 3/4 ATAS"),
    ("perspektif_34_bawah", "E2 · PERSPEKTIF 3/4 BAWAH"),
    ("closeup_bogie", "F1 · CLOSE-UP BOGIE"),
    ("closeup_pintu", "F2 · CLOSE-UP PINTU"),
    ("closeup_jendela_interior", "F3 · CLOSE-UP JENDELA / INTERIOR"),
]

BG_PANEL = (237, 241, 245, 255)
BG_SHEET = (226, 232, 239, 255)
BORDER = (188, 198, 210, 255)
HEADER_BG = (22, 34, 48, 255)
LABEL_BG = (32, 46, 62, 255)


def load_font(size):
    for path in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ):
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def load_font_reg(size):
    for path in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ):
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def paste_fit(canvas, img, box):
    x0, y0, x1, y1 = box
    bw, bh = x1 - x0, y1 - y0
    iw, ih = img.size
    scale = min(bw / max(1, iw), bh / max(1, ih))
    nw, nh = max(1, int(round(iw * scale))), max(1, int(round(ih * scale)))
    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
    px = x0 + (bw - nw) // 2
    py = y0 + (bh - nh) // 2
    canvas.alpha_composite(resized, (px, py))


def save_labeled_single(raw_png, out_png, unit_label, era_label, view_title, font_b, font_r):
    if not os.path.exists(raw_png):
        return
    src = Image.open(raw_png).convert("RGBA")
    w = max(src.width + 24, 420)
    h = src.height + 56
    out = Image.new("RGBA", (w, h), BG_PANEL)
    draw = ImageDraw.Draw(out)
    draw.rectangle((0, 0, w, 30), fill=HEADER_BG)
    draw.text((10, 8), f"{unit_label}  |  {view_title}", fill=(241, 245, 249, 255), font=font_b)
    paste_fit(out, src, (12, 34, w - 12, h - 22))
    draw.rectangle((0, h - 20, w, h), fill=(218, 225, 233, 255))
    draw.text((10, h - 16), era_label, fill=(51, 65, 85, 255), font=font_r)
    out.convert("RGB").save(out_png, "PNG", optimize=True)


def compose_variant(repo_root, spec):
    slug = spec["slug"]
    cat_dir = os.path.join(repo_root, "assets/rolling-stock/catalog", slug)
    views_dir = os.path.join(cat_dir, "views")
    labeled_dir = os.path.join(cat_dir, "views_labeled")
    meta_path = os.path.join(cat_dir, "metadata.json")
    if not os.path.exists(meta_path):
        return False

    with open(meta_path, "r", encoding="utf-8") as f:
        meta = json.load(f)

    os.makedirs(labeled_dir, exist_ok=True)
    f_title = load_font(20)
    f_sub = load_font_reg(13)
    f_lbl = load_font(12)
    f_sm = load_font_reg(11)

    plate_no = spec.get("plateNo", 0)
    unit_code = spec.get("serialCode") or spec["code"]
    era_livery = f"{spec.get('era', '')} — {spec.get('displayName', spec['code'])}"
    header_title = f"PLAT {plate_no:02d}  |  {spec['code']}  ({unit_code})  —  {spec['id']}"

    # 1. Save individual labeled PNGs per angle
    for key, lbl in VIEW_LABELS:
        raw_p = os.path.join(views_dir, f"{key}.png")
        out_p = os.path.join(labeled_dir, f"{key}.png")
        save_labeled_single(raw_p, out_p, f"{spec['code']} ({unit_code})", era_livery, lbl, f_lbl, f_sm)

    # 2. Compose unified 1920 x 1340 technical contact sheet!
    W, H = 1920, 1340
    sheet = Image.new("RGBA", (W, H), BG_SHEET)
    draw = ImageDraw.Draw(sheet)

    # Header bar
    draw.rectangle((0, 0, W, 74), fill=HEADER_BG)
    draw.text((24, 14), header_title, fill=(248, 250, 252, 255), font=f_title)
    draw.text((24, 44), f"{era_livery}   |   Livery: {spec.get('liveryDesc', '')[:120]}", fill=(186, 204, 224, 255), font=f_sub)
    qa = meta.get("glbValidation", {})
    qa_txt = f"GLB: {qa.get('sizeKb', 0)} KB · {qa.get('triangles', 0)} tris · {qa.get('meshCount', 0)} mesh · QA {'PASS' if qa.get('pass') else 'CHECK'}"
    draw.text((W - 430, 22), qa_txt, fill=(134, 239, 172, 255) if qa.get("pass") else (252, 165, 165, 255), font=f_lbl)

    def draw_panel(x0, y0, x1, y1, view_key, title):
        draw.rectangle((x0, y0, x1, y1), fill=BG_PANEL, outline=BORDER, width=2)
        draw.rectangle((x0, y0, x1, y0 + 26), fill=LABEL_BG)
        draw.text((x0 + 10, y0 + 6), title, fill=(241, 245, 249, 255), font=f_lbl)
        raw_p = os.path.join(views_dir, f"{view_key}.png")
        if os.path.exists(raw_p):
            im = Image.open(raw_p).convert("RGBA")
            paste_fit(sheet, im, (x0 + 10, y0 + 30, x1 - 10, y1 - 8))

    # Row 1: Samping Kiri & Samping Kanan (full-width side-by-side)
    draw_panel(18, 90, 952, 370, "samping_kiri", "A1 · SAMPING KIRI (ORTOGRAFIS · 40 PX/M)")
    draw_panel(968, 90, 1902, 370, "samping_kanan", "A2 · SAMPING KANAN (ORTOGRAFIS · 40 PX/M)")

    # Row 2: Atas & Bawah Orthographic
    draw_panel(18, 384, 952, 578, "atas", "C · TAMPAK ATAS (ORTOGRAFIS — ATAP, HVAC, VENTILASI)")
    draw_panel(968, 384, 1902, 578, "bawah", "D · TAMPAK BAWAH (ORTOGRAFIS — BOGIE, RODA, UNDERFRAME)")

    # Row 3: Ujung A, Ujung B, 3/4 Atas, 3/4 Bawah
    draw_panel(18, 592, 370, 940, "ujung_a", "B1 · UJUNG A (DEPAN)")
    draw_panel(384, 592, 736, 940, "ujung_b", "B2 · UJUNG B (BELAKANG)")
    draw_panel(750, 592, 1318, 940, "perspektif_34_atas", "E1 · PERSPEKTIF 3/4 ATAS")
    draw_panel(1332, 592, 1902, 940, "perspektif_34_bawah", "E2 · PERSPEKTIF 3/4 BAWAH")

    # Row 4: Close-up Bogie, Close-up Pintu, Close-up Jendela & Interior
    draw_panel(18, 954, 636, 1286, "closeup_bogie", "F1 · CLOSE-UP BOGIE & SUSPENSI")
    draw_panel(650, 954, 1268, 1286, "closeup_pintu", "F2 · CLOSE-UP PINTU & AKSES")
    draw_panel(1282, 954, 1902, 1286, "closeup_jendela_interior", "F3 · CLOSE-UP JENDELA / INTERIOR DI BALIK KACA")

    # Footer metadata strip
    dims = meta.get("gameDimensionsMeters", {})
    est = "; ".join(meta.get("estimatedPartsNotes", [])) or "Tidak ada catatan perkiraan"
    footer = (
        f"Dimensi Gim: P {dims.get('lengthMeters')}m × L {dims.get('widthMeters')}m × T {dims.get('heightMeters')}m  |  "
        f"Sepur: 1.067m  |  Pivot Bogie: ±{dims.get('bogiePivotOffsetMeters')}m  |  "
        f"Bagian Diperkirakan: {est}"
    )
    draw.rectangle((0, H - 38, W, H), fill=(214, 222, 232, 255))
    draw.text((20, H - 27), footer[:190], fill=(30, 41, 59, 255), font=f_sm)

    sheet_path = os.path.join(cat_dir, "contact_sheet.png")
    sheet.convert("RGB").save(sheet_path, "PNG", optimize=True)
    print(f"[SHEET] {spec['id']:14s} -> {sheet_path}")
    return True


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--vehicle", action="append", default=[])
    parser.add_argument("--group", action="append", default=[])
    parser.add_argument("--vol02", action="store_true")
    args = parser.parse_args()

    script_dir = os.path.dirname(os.path.abspath(__file__))
    repo_root = os.path.abspath(os.path.join(script_dir, "../.."))
    with open(os.path.join(script_dir, "config/vehicles.json"), "r", encoding="utf-8") as f:
        cfg = json.load(f)

    targets = cfg["vehicles"]
    if args.vehicle:
        want = {v.lower() for v in args.vehicle}
        targets = [v for v in targets if v["id"].lower() in want or v["slug"].lower() in want]
    elif args.group:
        gset = {g.lower() for g in args.group}
        targets = [v for v in targets if (v.get("catalogGroup") or "").lower() in gset]
    elif args.vol02:
        targets = [v for v in targets if v.get("plateNo")]

    count = 0
    for spec in sorted(targets, key=lambda v: (v.get("plateNo", 999), v["id"])):
        if compose_variant(repo_root, spec):
            count += 1
    print(f"[SHEET] Composed {count} contact sheet(s).")


if __name__ == "__main__":
    main()
