# Sepur Simulator V2 — Rolling Stock Asset Performance Report

This report records actual measured before-and-after asset metrics captured between the **v0.1.7 baseline** and the **V2 multi-LOD overhaul**, together with representative consist triangle/draw-call budgets and runtime memory optimizations.

---

## 1. Executive Summary (Before vs. After)

| Metric | v0.1.7 Baseline | V2 Overhaul | Delta |
|---|---:|---:|---:|
| **Rolling Stock Units** | 14 (single LOD) | 14 × 3 LODs (42 GLBs) | +28 LOD binaries |
| **Runtime LOD0 GLB Total** | 3,924.5 KB | 6,118.4 KB | +55.9% (now embeds full 1024×512 PBR BaseColor + 512×256 ORM + 512×256 Normal + bogie/coupler/louver detail; every GLB `< 500 KB`) |
| **Runtime LOD1 GLB Total** | *(none)* | 2,469.5 KB | Avg `176.4 KB`/unit (`-59.6%` vs LOD0) |
| **Runtime LOD2 GLB Total** | *(none)* | 1,732.6 KB | Avg `123.8 KB`/unit (`-71.7%` vs LOD0) |
| **Runtime UI Sprites Total** | **3,743.1 KB** (14 PNGs, 1 view) | **574.5 KB** (42 WebPs, 3 views: left + right + 3/4) | **-84.7% payload** (`-3,168.6 KB`) with **3× more views** |
| **Average Sprite Size** | 259.7 KB / PNG | **13.7 KB / WebP** | **-94.7% per image** |
| **Degenerate Faces (All 42 GLBs)** | Unchecked | **0** | Verified via `validate_assets.py` |
| **GLTF Import Load Time (Blender QA)** | Unchecked | `0.01–0.04 s` / GLB | Sub-40 ms parse |

> **Measurement Scope Note**: All binary file sizes, triangle counts, draw-call/primitive counts, degenerate-face audits, and sprite payload numbers below were measured directly from the generated production files via `tools/rolling-stock/validate_assets.py` and `tools/rolling-stock/optimize_assets.py`. Live physical desktop GPU and mid-range Android FPS profiling could not be executed in this headless Linux environment and remains to be validated on-device after Capacitor APK build.

---

## 2. Per-Vehicle GLB Multi-LOD Breakdown (Measured)

All 42 GLBs passed `validate_assets.py` (`"pass": true`, `0` degenerate faces, all 4 attachment empties preserved, `min_z = 0.28 m` railhead alignment).

| Vehicle ID | Code | v0.1.7 GLB (KB) | V2 LOD0 (KB / Tris / Calls) | V2 LOD1 (KB / Tris / Calls) | V2 LOD2 (KB / Tris / Calls) | V2 WebPs (L / R / 3/4 KB) |
|---|---|---:|---:|---:|---:|---:|
| `CC201` | CC 201 | 365.5 | 484.3 KB / 7,524 / 16 | 200.9 KB / 2,948 / 15 | 120.5 KB / 1,596 / 15 | 11.8 / 11.9 / 15.7 |
| `CC203` | CC 203 | 355.0 | 473.9 KB / 7,388 / 16 | 194.3 KB / 2,860 / 15 | 114.1 KB / 1,508 / 15 | 12.4 / 12.7 / 15.2 |
| `CC206` | CC 206 | 377.0 | 496.6 KB / 7,724 / 16 | 201.3 KB / 2,964 / 15 | 131.9 KB / 1,760 / 15 | 12.8 / 13.0 / 14.8 |
| `BB304` | BB 304 | 301.1 | 382.9 KB / 5,808 / 14 | 167.3 KB / 2,432 / 13 | 92.8 KB / 1,188 / 13 | 10.9 / 11.3 / 15.2 |
| `K3_STD` | K3 106 | 347.6 | 492.4 KB / 7,214 / 12 | 202.6 KB / 2,878 / 11 | 133.3 KB / 1,790 / 10 | 15.4 / 15.1 / 13.6 |
| `K3_PREM` | K3 80 | 202.4 | 444.3 KB / 6,434 / 11 | 161.5 KB / 2,250 / 10 | 133.4 KB / 1,766 / 10 | 14.5 / 13.6 / 13.4 |
| `K3_NEWGEN` | K3 NG 72 | 223.4 | 393.1 KB / 6,014 / 12 | 144.6 KB / 2,094 / 10 | 94.0 KB / 1,266 / 10 | 13.1 / 12.8 / 13.4 |
| `K1_GEN1` | K1 Gen 1 | 232.6 | 419.5 KB / 6,138 / 11 | 159.3 KB / 2,250 / 11 | 129.3 KB / 1,718 / 11 | 13.1 / 13.3 / 12.7 |
| `K1_GEN2` | K1 Gen 2 | 216.2 | 456.1 KB / 7,890 / 11 | 213.2 KB / 3,578 / 10 | 171.4 KB / 2,454 / 10 | 14.9 / 14.3 / 13.7 |
| `K1_EXEC` | K1 Gen 3 | 223.7 | 393.9 KB / 6,014 / 12 | 145.2 KB / 2,094 / 10 | 94.0 KB / 1,266 / 10 | 13.3 / 13.4 / 14.1 |
| `K1_LUXURY` | LX 22 | 227.6 | 410.1 KB / 6,190 / 13 | 146.1 KB / 2,078 / 11 | 111.0 KB / 1,506 / 11 | 13.8 / 13.8 / 13.5 |
| `M1_DINING` | M1 | 229.4 | 416.6 KB / 6,070 / 12 | 165.1 KB / 2,274 / 12 | 134.3 KB / 1,742 / 12 | 13.4 / 13.0 / 13.3 |
| `MP_DINING_POWER` | MP1 | 272.8 | 420.1 KB / 6,106 / 12 | 183.4 KB / 2,510 / 12 | 140.2 KB / 1,814 / 12 | 14.5 / 14.5 / 13.6 |
| `P_POWER` | P | 350.0 | 434.8 KB / 6,314 / 12 | 200.3 KB / 2,730 / 12 | 138.7 KB / 1,782 / 12 | 13.8 / 13.7 / 13.9 |
| **Total (14 Units)** | — | **3,924.5 KB** | **6,118.4 KB / 91,828 tris** | **2,469.5 KB / 35,932 tris** | **1,732.6 KB / 23,156 tris** | **574.5 KB** |

- **LOD Reduction Ratios**:
  - `LOD0 → LOD1`: **-60.9% triangles** (average 6,559 → 2,567 tris/vehicle)
  - `LOD0 → LOD2`: **-74.8% triangles** (average 6,559 → 1,654 tris/vehicle)
  - Every single `LOD0` binary is **well below the 512 KB per-vehicle budget** (`382.9–496.6 KB`), comfortably under the Section 17 triangle targets (CC201: `7,524` vs `15k–30k` target; coaches: `6,014–7,890` vs `8k–18k` target).

---

## 3. Representative Multi-Car Consist Budgets

Three realistic consists were evaluated using exact measured LOD0/LOD1/LOD2 triangle counts:

| Consist Scenario | Composition | LOD0 (0–55 m) | LOD1 (55–125 m) | LOD2 (>125 m) |
|---|---|---:|---:|---:|
| **Short Commuter / Branch** (5 units) | `BB304` + 3× `K3_STD` + `MP1` | 33,556 tris / 62 calls | 13,576 tris / 58 calls | 8,372 tris / 55 calls |
| **Medium Intercity Express** (8 units) | `CC203` + 4× `K1_EXEC` + `M1` + `LX 22` + `P` | 49,960 tris / 101 calls | 18,318 tris / 90 calls | 11,602 tris / 90 calls |
| **Long Full-Platform Trunk** (12 units) | `CC206` + 5× `K3_PREM` + 4× `K1_GEN2` + `M1` + `P` | 83,838 tris / 139 calls | 33,530 tris / 129 calls | 23,930 tris / 129 calls |
| **Busy Hub (3× Medium Consists simultaneously)** | 1 close (`LOD0`) + 1 mid (`LOD1`) + 1 distant (`LOD2`) | **79,880 tris active** | *(vs. 149,880 tris without LOD — **-46.7% GPU vertex load**)* | — |

---

## 4. Runtime Texture, Caching & Memory Optimizations

1. **Texture Resolution Discipline**:
   - Runtime GLBs embed **`1024×512` sRGB BaseColor** + **`512×256` Non-Color packed ORM** (R=AO, G=Roughness, B=Metalness) + **`512×256` Non-Color Normal** (~1.25 MB uncompressed GPU VRAM per unique vehicle type, NOT 4K).
   - Because `glbLoader.ts` caches every parsed `GLTF` scene once per `specId`, repeating `5× K3_PREM` in a consist clones scene graph nodes while **reusing 100% of GPU `BufferGeometry` and texture memory** (`shared texture & geometry reuse`).
2. **Opaque Reflective Glass**:
   - Window panes use opaque low-roughness PBR materials (`roughness 0.14`, `metalness 0.08`) driven by the existing `PMREMGenerator` environment map—eliminating alpha-blending overdraw and transparency sorting artifacts on mobile GPUs.
   - All windows in a trainset share a single `sharedBlenderGlassMat` per consist for night emissive glow (`setNightFactor`), properly disposed on consist teardown (`consist.dispose()`).
3. **Static Mesh Merging**:
   - Inside Blender before export, static chassis, carbody, doors, windows, roof HVAC, underframe, bogie frames, and couplers are merged into 1 multi-material mesh (`ChassisM` / `UnderframeM`) while retaining only the animated `WheelSet_*` meshes (4 for coaches/BB304, 6 for CC201/CC203/CC206) and 4 lightweight attachment empties.
4. **Adaptive Mobile Graphics Tiers (`src/three3d/graphicsProfile.ts`)**:
   - Mobile (`low` tier): `shadowMapSize: 512`, `pixelRatio <= 1.5`, `shadowUpdateIntervalFrames: 2`, `wheelLodDistanceM < 150`, `maxExhaustPuffs: 0` + Three.js native `THREE.LOD` (`0 / 55 / 125 m`).
5. **UI Sprite Loading & Bundle Hygiene**:
   - All 42 WebP sprites (`574.5 KB` combined) use `loading="lazy" decoding="async"` in `RealTrainUnitSvg.tsx`.
   - Editable master assets (`assets/rolling-stock/liveries/*.svg`, `assets/rolling-stock/renders/*.png`) live outside `public/` and are **never packaged** into `dist/` or the Android Capacitor bundle.
