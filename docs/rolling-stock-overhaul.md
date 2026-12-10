# Sepur Simulator — Indonesian Rolling Stock Visual Overhaul V2

This document summarizes the complete V2 rolling stock visual overhaul executed across all **14 Indonesian railway vehicles** in `Sepur-Simulator` while preserving the existing Three.js rendering architecture, gameplay balance, vehicle identifiers, and save-game compatibility.

---

## 1. Initial Repository Audit Findings

Before writing V2 code, the existing `v0.1.7` rolling stock pipeline was audited across simulation data, Blender scripts, Three.js runtime loaders, and React UI components:

| Layer | v0.1.7 State | V2 Overhaul Solution |
|---|---|---|
| **Catalog & Saves** | `src/sim/javaData.ts` (`LOCO_CATALOG`: 4 locos, `CARRIAGE_CATALOG`: 10 coaches) — saved games persist `locoSpecId` & `carriageSpecIds`. | **100% preserved** (zero changes to IDs, prices, seats, comfort, weights, electrical kW, or save format). |
| **Blender Source** | Monolithic script (`scripts/blender/build_rolling_stock.py`) generating single-LOD GLBs and reusing similar coach shells/window layouts across generations. | Replaced with modular pipeline under `tools/rolling-stock/` (config JSONs, component library, vector SVG livery generator, Cycles studio renderer, WebP optimizer, automated QA validator). |
| **Stainless Steel Shading** | Dark charcoal metallic appearance on `K3_PREM`, `K1_GEN2`, `M1`, `MP1` due to missing sRGB-to-linear gamma decoding & weak studio fill reflections. | Fixed sRGB-to-linear conversion in `components/materials.py`, tuned PBR brushed/satin stainless presets (`metalness 0.92–0.96`, `roughness 0.28–0.43`), and added neutral Blender Cycles studio world + 3 soft-angle studio lights. |
| **LOD Architecture** | Single GLB per vehicle (no LOD1/LOD2). | Exported **3 runtime LODs per vehicle** (`LOD0`, `LOD1`, `LOD2` — 42 GLBs total) integrated via native `THREE.LOD` (`0m / 55m / 125m`) in `src/three3d/rollingStock3D.ts` & `src/three3d/glbLoader.ts`. |
| **UI Sprites** | 14 fixed-aspect PNGs (`3,743 KB` total) that stretched short locomotives (13.4–15.8 m) to match 20 m coach proportions; no 3/4 shop previews. | **42 transparent WebP runtime sprites (`574.5 KB` total, -84.7%)**: `side-left.webp`, `side-right.webp` at uniform `40 px/m` with identical `railBaselinePx: 185.6` and programmatic coupler anchors + `preview.webp` 3/4 perspective renders for shop/catalog cards. |

---

## 2. Upgraded Vehicle Fleet (All 14 Units)

All 14 vehicles are completely **unbranded** (zero KAI logos, zero KAI lettering, zero official operator marks or real registration numbers):

### Locomotives (4)
1. **`CC201`** (`cc201`, 14.2 m) — GE U18C asymmetric short-hood/long-hood diesel-electric, raised cab, recessed radiator louvers, external side walkways & handrails, crimson cowcatcher pilots, **two 3-axle Co-Co bogies** (6 axles / 12 wheels).
2. **`CC203`** (`cc203`, 15.2 m) — Aerodynamic sloped-cab U20C body, **two 3-axle Co-Co bogies**, clean off-white + orange + slate diagonal livery.
3. **`CC206`** (`cc206`, 15.8 m) — Dual-cab double-ended CM20EMP body, dual roof radiator domes, **two 3-axle Co-Co bogies**, symmetric dual-end navy/orange chevron livery.
4. **`BB304`** (`bb304`, 13.4 m) — Compact center-cab Krupp diesel-hydraulic shunter/flood-penetration unit, **two 2-axle Bo-Bo bogies**, heritage teal & orange livery.

### Passenger & Service Coaches (10)
5. **`K3_STD`** (`k3-106`, 20.0 m, 106 seats) — Classic painted mild steel (`#EDEDE7`), 10 closely-spaced split-sash rectangular windows, vibrant orange recessed doors (`#ED7923`), flowing orange/blue-gray ribbon, 3 exposed underframe split-AC condensers, classic K5 bogies.
6. **`K3_PREM`** (`k3-80`, 20.0 m, 80 seats) — Bright brushed silver stainless steel (`#C8CDD0`), 9 individual flush-framed windows, orange & slate-gray lower wave ribbon, streamlined roof HVAC, modern K10 bogies.
7. **`K3_NEWGEN`** (`k3-ng-72`, 20.0 m, 72 seats) — Satin stainless steel (`#D6DBDE`), continuous dark-glass modern window band + centered LED destination board, orange sliding doors & accent stripe, dual-pipe roof HVAC, modern K10 bogies.
8. **`K1_GEN1`** (`k1-gen-1`, 20.0 m, 52 seats) — Classic painted mild steel (`#ECEEEB`), 8 wider executive rectangular windows (distinct from K3 106), slate-blue doors, refined blue-gray & orange ribbon, classic K5 bogies.
9. **`K1_GEN2`** (`k1-gen-2`, 20.0 m, 50 seats) — Bright metallic stainless steel (`#C8CED2`), characteristic **rounded airplane-style (*jendela pesawat*) oval windows** inside a dark surround band, flowing orange & gray stainless ribbon, modern K10 bogies.
10. **`K1_EXEC`** (`k1-gen-3`, 20.0 m, 50 seats) — Satin stainless steel (`#D7DDE1`), modern panoramic dark-glass window band + LED destination board, original Sepur Simulator modern blue (`#3199C5`) sliding doors & horizontal trim band (metallic silver main body), dual-pipe roof HVAC, modern K10 bogies.
11. **`K1_LUXURY`** (`lx-22`, 20.0 m, 22 seats) — Premium satin stainless steel (`#D5D8DB`), 6 widely-spaced private-compartment windows, restrained muted gold (`#C6A35D`) & champagne wave stripe, modern K10 bogies.
12. **`M1_DINING`** (`m1`, 20.0 m) — Asymmetric dual-side layout: kitchen zone (small service windows + roof kitchen exhaust hood) + spacious panoramic dining hall windows, orange doors & service stripe.
13. **`MP_DINING_POWER`** (`mp1`, 20.0 m) — Distinct two-zone hybrid body: massive recessed multi-bay generator louvers + roof diesel exhaust stack on Zone B, dining-hall windows + passenger entrance on Zone A, asymmetric sides.
14. **`P_POWER`** (`power-car`, 20.0 m) — Industrial generator coach with full-length recessed radiator & cooling intake louvers across both sides, crew window, twin roof exhaust stacks, industrial service doors, silver & orange accent stripe.

---

## 3. Modular Asset Architecture & Coordinate Standard

- **Editable Source Assets** (excluded from Android/PWA production bundle):
  - `assets/rolling-stock/liveries/*.svg` (14 editable vector livery sources)
  - `assets/rolling-stock/renders/<slug>/*.png` (master Blender Cycles RGBA renders + per-vehicle `metadata.json`)
  - `tools/rolling-stock/` (reproducible Python/Blender generator, component library, renderer, WebP optimizer, and QA validator)
- **Production Runtime Assets** (bundled in `public/`):
  - `public/models/rolling_stock/{,lod1/,lod2/}<ID>.glb` (42 glTF 2.0 binaries)
  - `public/assets/trains/v2/<slug>-{side-left,side-right,preview}.webp` (42 transparent WebP sprites)
  - `public/assets/trains/v2/manifest.json` + compiled TS mirror `src/ui/rollingStockManifest.ts`
  - `public/assets/trains/*.png` (backward-compatible legacy side PNGs refreshed from V2 masters)
- **Coordinate System**:
  - Blender Metric `1.0 unit = 1 meter`, `Z` up, `-Y` forward (converted automatically on glTF 2.0 export to Three.js `+Y` up, `-Z` forward — matching existing `rollingStock3D.ts` conventions without per-vehicle axis hacks).
  - Railhead reference plane: `Z = 0.28 m` in Blender (all 1,067 mm Cape Gauge wheel treads rest uniformly on the railhead plane across all 14 vehicles and all 3 LODs).
  - Standardized attachment empties exported in every GLB: `coupler_front`, `coupler_rear`, `bogie_front_pivot`, `bogie_rear_pivot`.

---

## 4. UI & Three.js Runtime Integration

- **Three.js Multi-LOD (`src/three3d/glbLoader.ts`, `src/three3d/rollingStock3D.ts`)**:
  - Preloads `LOD0` first and streams `LOD1`/`LOD2` in the background into a shared singleton cache (`getCachedRollingStockLodBundle`).
  - Wraps each Blender vehicle inside `THREE.LOD` with distance thresholds `0 m` (`LOD0`), `55 m` (`LOD1`), and `125 m` (`LOD2`).
  - Collects `WheelSet_*` across all LOD branches so wheel rotation remains continuous across LOD switches, and shares a single `sharedBlenderGlassMat` per trainset for unified night window glow.
- **Shop & Consist Builder UI (`src/ui/RealTrainUnitSvg.tsx`, `src/ui/FleetPanel.tsx`, `src/ui/TrainSideDrawer.tsx`, `src/styles/game-ui.css`)**:
  - Shop, R&D detail, warehouse, and unit-picker cards (`compact` / `view="preview"`) render crisp **3/4 perspective WebP previews** against clean soft studio cards (distracting blueprint grid background removed).
  - Consist builders (`consist-stage`, `fleet-consist-track`) and the live moving train carousel (`tsd-carousel-consist`) render **`view="consist"`** using uniform `40 px/m` `side-right.webp` sprites at identical CSS height with programmatic coupler margin trimming computed from `rearCouplerPx`/`frontCouplerPx`, ensuring realistic locomotive-vs-coach length proportions and aligned railhead wheel seating.

---

## 5. Visual Acceptance Verification

- **Automated Asset Validation**: `blender --background --python tools/rolling-stock/validate_assets.py` → **`pass: true`, `errors: []`** across all 42 GLBs, 14 SVGs, and 42 WebP sprites (zero degenerate faces, zero missing attachment empties, zero KAI branding matches, uniform `40 px/m` scale, uniform `185.6 px` railhead baseline).
- **Visual QA Sheets Verified**:
  - Uniform-scale Fleet Contact Sheet (all 14 vehicles stacked at identical `40 px/m` with drawn railhead baseline).
  - 120 px Thumbnail Readability Validation Sheet (all 14 vehicles distinguishable in 3/4 shop cards).
  - Before-vs-After Comparison Sheet (v0.1.7 stretched/dark sprites vs. V2 uniform-scale + 3/4 studio renders).
- **Related Documentation**:
  - Reference & Dimension Manifest: [rolling-stock-reference-manifest.md](file:///home/synx/Sepur-Simulator/docs/rolling-stock-reference-manifest.md)
  - Asset Generation & CLI Guide: [asset-generation.md](file:///home/synx/Sepur-Simulator/docs/asset-generation.md)
  - Performance Benchmark Report: [asset-performance-report.md](file:///home/synx/Sepur-Simulator/docs/asset-performance-report.md)

---

## 6. Assumptions & Remaining Limitations

1. **Dimensional Harmonization for Gameplay Platform Compatibility**: Real PT INKA coaches vary slightly in overall over-coupler length (20.4–20.92 m). Every passenger/service coach keeps the existing `20.0 m` gameplay spacing baseline (`19.6–19.65 m` carbody + couplers) so existing 300 m platform rules and saved consists remain 100% unchanged.
2. **Procedural Vector Rasterization**: Because headless Linux lacked `cairosvg`/`rsvg-convert`, `livery_generator.py` writes deterministic editable `.svg` files alongside a synchronized 2× SSAA NumPy rasterizer so base-color, ORM, and normal textures match the SVG coordinates pixel-for-pixel.
3. **Android Hardware Telemetry**: Automated geometry, GLB binary, WebP payload, TypeScript, Vitest, and Vite production bundle checks were executed and passed in this Linux environment. Live physical Android device FPS/GPU frame-time profiling was not executed in this headless environment and should be verified on target mid-range Android hardware after Capacitor sync.
