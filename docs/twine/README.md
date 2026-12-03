# Twine Scenario & Flowchart Workspace (Sepur Simulator)

Workspace ini menghubungkan **Twine 2 Desktop** (editor visual *node-graph*) dengan **Tweego CLI** (source `.twee` yang ramah Git dan mudah diedit bersama AI).

## Struktur Folder (Total 44 Skenario Aktif)
- `src/sepur-new-player-tutorial-dialogue.twee` — **Skenario 01–10**: Multi-Dialogue Tutorial New Player + Deep-Dive + Act 7 Pro Hub.
- `src/sepur-scenarios-ops-finance.twee` — **Skenario 11–25**: Operasional Harian, Teknis Armada, Tarif & Analisis Keuangan.
- `src/sepur-scenarios-hr-network.twee` — **Skenario 26–37**: SDM/Kru, Kualitas Layanan, Ekspansi Jaringan & Jalur Heritage.
- `src/sepur-scenarios-events-endgame.twee` — **Skenario 38–44**: Event Musiman (Mudik/Nataru/Cuaca/Hari KA) & Endgame Direksi.
- `src/sepur-tutorial-flow.twee` & `src/sepur-gamedev-roadmap-flow.twee` — Peta arsitektur alur game & roadmap pengembangan.
- `MULTI_DIALOGUE_TUTORIAL_DESIGN.md` — Cetak biru arsitektur Multi-Dialogue System.
- `dist/*.html` — Hasil kompilasi Twine 2 HTML yang langsung bisa dimainkan di browser dan tersinkron otomatis ke `~/Documents/Twine/Stories/`.
- `twine-sync.sh` — Script sinkronisasi dua arah `.twee` ↔ `~/Documents/Twine/Stories/*.html`.

## Perintah Cepat (dari root repo)
```bash
pnpm twine:build   # Compile .twee -> dist/*.html & sync ke library Twine 2 Desktop
pnpm twine:pull    # Tarik hasil edit visual dari Twine 2 Desktop balik ke file .twee
pnpm twine:open    # Buka aplikasi Twine 2 Desktop
```
