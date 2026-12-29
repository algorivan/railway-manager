# Sepur Simulator — Panduan Pipeline Generasi Aset Rolling Stock V2

Pipeline ini bersifat **100% deterministik dan reproducible** menggunakan Blender CLI (`4.2+`) dan Python 3 + Pillow (dukungan WebP). Seluruh file sumber berada di [tools/rolling-stock/](file:///home/synx/Sepur-Simulator/tools/rolling-stock/build_assets.py).

---

## 1. Struktur Direktori

```text
tools/rolling-stock/
├── build_assets.py          # Orchestrator utama: SVG livery -> 3-LOD GLB -> render Cycles studio
├── render_assets.py         # Wrapper khusus render sprite (--render-only)
├── optimize_assets.py       # Konversi PNG -> WebP transparan, kompilasi manifest.json & TS, QA sheets
├── validate_assets.py       # Gate validasi otomatis Blender (dimensi, roda, LOD, normal, zero-KAI)
├── livery_generator.py      # Generator vektor SVG dual-side + 2x-SSAA PBR BaseColor/ORM/Normal
├── config/
│   ├── vehicles.json        # Spesifikasi dimensi, bogie, jendela, pintu, atap & palet 14 sarana
│   └── materials.json       # Preset material PBR glTF 2.0 (metalness, roughness, clearcoat)
├── components/
│   ├── mesh_utils.py        # Utilitas hard-surface bmesh, dual-side UV non-mirrored, empties
│   ├── materials.py         # Konversi sRGB->Linear & wiring Principled BSDF + ORM + NormalMap
│   ├── wheelsets.py         # Roda profil 1.067 mm Cape Gauge (1 mesh/gandar, LOD0/1/2)
│   ├── bogies.py            # 4 arsitektur bogie: K5 klasik, K10 pneumatik, Co-Co GE, Bo-Bo Krupp
│   ├── couplers.py          # Coupler AAR, selang rem, gangway, pilot merah & attachment empties
│   ├── doors.py             # Pintu ayun klasik, pintu geser otomatis, pintu industrial (4-bar hollow)
│   ├── windows.py           # 7 arsitektur jendela (incl. jendela pesawat K1 G2) & louver 3D
│   ├── roof_equipment.py    # Profil atap lengkung & HVAC/ventilator/knalpot per generasi
│   ├── underframe.py        # Tangki udara, baterai, inverter, AC kolong K3, tangki solar genset
│   └── studio.py            # Rig Blender Cycles + AgX 4 area-light & proyeksi kamera 40 px/m
└── vehicles/
    ├── base_coach.py        # Perakitan seluruh 10 kereta penumpang & layanan
    └── locomotives.py       # Perakitan CC201, CC203, CC206, BB304
```

### Pemisahan Aset Sumber vs Aset Produksi Mobile/Web
- **Aset sumber (TIDAK ikut ke bundle Android/PWA)**:
  - `assets/rolling-stock/liveries/*.svg` — sumber vektor SVG yang bisa diedit
  - `assets/rolling-stock/renders/<slug>/*.png` & `metadata.json` — master render RGBA mentah
- **Aset produksi runtime (disajikan di `public/`)**:
  - `public/models/rolling_stock/<ID>.glb` (LOD0), `lod1/<ID>.glb` (LOD1), `lod2/<ID>.glb` (LOD2)
  - `public/assets/trains/v2/<slug>-{side-left,side-right,preview}.webp` + `manifest.json`
  - `public/assets/trains/<legacy>-side.png` (kompatibilitas mundur)
  - `src/ui/rollingStockManifest.ts` (manifest bertipe TypeScript tanpa *fetch waterfall*)

---

## 2. Perintah CLI

### Membangun & Merender Seluruh 14 Sarana
```bash
# 1. Build 3-LOD GLB + SVG livery + render Cycles studio (semua 14 unit)
blender --background --python tools/rolling-stock/build_assets.py -- --all --quality production

# 2. Konversi WebP transparan + kompilasi manifest.json & src/ui/rollingStockManifest.ts
python3 tools/rolling-stock/optimize_assets.py

# 3. Validasi otomatis seluruh 42 GLB (14 x 3 LOD), SVG & WebP
blender --background --python tools/rolling-stock/validate_assets.py
```

Sprite peta 2D tampak atas (`public/assets/trains/*-top.webp`) dirender langsung dari GLB LOD0 tanpa Blender, cukup Node.js dan Playwright:
```bash
node tools/rolling-stock/render_topdown.mjs
```

Atau lewat script `package.json`:
```bash
npm run rolling-stock:build
npm run rolling-stock:optimize
npm run rolling-stock:validate
```

### Rebuild Parsial (Per Sarana / Mode Cepat)
```bash
# Bangun & render satu atau beberapa sarana tertentu saja
blender --background --python tools/rolling-stock/build_assets.py -- \
  --vehicle CC201 --vehicle K3_STD --vehicle K1_EXEC --quality preview

# Ekspor ulang GLB (LOD0/1/2) saja tanpa render ulang sprite (~1 detik/unit)
blender --background --python tools/rolling-stock/build_assets.py -- --all --export-only

# Render ulang sprite saja
blender --background --python tools/rolling-stock/render_assets.py -- --vehicle K1_GEN2 --quality production
```

---

## 3. Mengedit Livery & Material

1. **Mengubah warna / dimensi / konfigurasi**: edit [vehicles.json](file:///home/synx/Sepur-Simulator/tools/rolling-stock/config/vehicles.json) atau [materials.json](file:///home/synx/Sepur-Simulator/tools/rolling-stock/config/materials.json).
2. **Mengubah pola kurva vektor / layout kiri-kanan**: edit fungsi `_render_side_band()` di [livery_generator.py](file:///home/synx/Sepur-Simulator/tools/rolling-stock/livery_generator.py). Setiap eksekusi otomatis menulis ulang file vektor `.svg` di `assets/rolling-stock/liveries/` sekaligus memanggang 3 peta PBR (`BaseColor` sRGB, `ORM` Non-Color, `Normal` Non-Color) dari kurva Bézier yang sama persis.
3. **Menjalankan validasi**: selalu jalankan `validate_assets.py` dan `npx vitest run src/three3d/station3d.test.tsx` untuk memastikan ukuran LOD0 `< 512 KB`, pengurangan segitiga LOD monoton (`LOD0 > LOD1 > LOD2`), jumlah roda tepat, *railhead* rata, dan tidak ada teks merek resmi.
