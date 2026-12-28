# Desain Skenario & Multi-Dialogue System — Tutorial New Player

Dokumen ini menjadi cetak biru arsitektur **Multi-Dialogue Tutorial System** untuk **Sepur Simulator**, selaras dengan skenario interaktif di [sepur-new-player-tutorial-dialogue.twee](file:///home/synx/Sepur-Simulator/docs/twine/src/sepur-new-player-tutorial-dialogue.twee).

---

## 1. Struktur Kurikulum Bertahap (Act 0 – Act 7)

Seluruh mekanik game diperkenalkan secara bertahap agar pemain baru tidak langsung kewalahan (*progressive disclosure*):

| Act | Step Engine | Mekanik yang Dikenalkan | Advisor | Cabang Tanya (Deep-Dive) | Reward / Trigger |
|---|---|---|---|---|---|
| **Act 0** | `1` | Mandat konsesi, peran 3 advisor, gambaran besar 4 roda permainan | Wibowo → Hendra → Rania | Ringkasan 4 roda permainan / Lewati ke Sandbox | `advanceTutorialIntroAction()` |
| **Act 1** | `2` | Rakit rangkaian: Lokomotif (`CC201/203/206`), kelas gerbong (`Ekonomi/Eksekutif/Luxury`), `Makan`, `Pembangkit` | Hendra → Rania | Cara kerja Bongkar Pasang & Inventory Depo gratis | `buyTrainsetAction()` |
| **Act 2** | `3` | Buka relasi asal–tujuan, membaca Supply-Demand (`Defisit`), Stasiun Besar vs Kecil, Tab Koridor & Heritage | Rania → Wibowo | Perbedaan Stasiun Besar, Stasiun Kecil, & Jalur Heritage | `createRouteAction()` |
| **Act 3** | `4` | Akademi GAPEKA 24H (garis pergi/balik, turnaround aman, headway fleksibel `30m–16j`, pilihan stop) & Tarif Ideal | Rania → Wibowo | Penjelasan detail Headway, Turnaround, & Tarif Ideal | `updateRouteScheduleAction()` (**+Rp 12 M**) |
| **Act 4** | `5` → `6` | Depo Solar (cadangan 120 L, grafik harga industri, upgrade tangki), Bengkel Servis, lalu Penugasan Slot + `Setujui / Batal` | Hendra → Rania | Kapan mengirim kereta ke bengkel & upgrade slot | `buyFuelAction()` → `assignTrainToRouteAction()` |
| **Act 5** | `7` | Inspeksi live di peta: **Detail Kereta**, **Detail Stasiun** (papan keberangkatan KAI FIDS), & menu **Jadwal** global | Wibowo → Rania | — | `completeTutorialInspectAction()` (**+Rp 10 M, +4 Rep**) |
| **Act 6** | `8` → `10` | **Misi Karir (Chapter 1–3)**, **Kontrak PSO** (+Rp 25 M di muka, subsidi/trip, syarat tarif & OTP), rakit & tugaskan armada kedua | Wibowo → Hendra | Perbedaan Milestone Karir vs Kontrak PSO | `acceptPsoContractAction()` → `buyTrainsetAction()` → `assignTrainToRouteAction()` |
| **Act 7 (Pro)** | `'done'` (opsional) | 3 mekanik lanjutan: **Dinas Idle + Auto-Fit**, **Analisis Keuangan (Untung/Tipis/Rugi & 4 biaya) + SDM/Kru**, **Reputasi ★ & Tempo Simulasi** | Wibowo, Hendra, Rania | 3 modul terpisah yang bisa dipicu kontekstual | Trigger saat idle ≥ 3 jam / ada relasi rugi / hari ke-2 |

---

## 2. Arsitektur Multi-Dialogue System (Siap Integrasi ke React/Zustand)

Saat ini `NarrativeCommsBar.tsx` hanya menampilkan 1 kartu satu baris (`objective` + 1 tombol CTA). Untuk mendukung percakapan multi-giliran (*multi-turn*) dan lintas karakter (*multi-speaker*) dengan cabang pertanyaan opsional:

### A. Model Data TypeScript (`src/sim/dialogueTypes.ts`)
```ts
export type AdvisorExpression = 'neutral' | 'happy' | 'alert' | 'teaching' | 'proud';

export interface DialogueTurn {
  id: string;
  speaker: AdvisorId;              // 'wibowo' | 'hendra' | 'rania'
  expression: AdvisorExpression;
  text: string;                    // 1–2 kalimat singkat, padat, komunikatif
  highlightTarget?: string;        // opsional: 'dock:fleet' | 'dock:routes' | 'map:train'
}

export interface DialogueChoice {
  id: string;
  label: string;
  style?: 'primary' | 'secondary' | 'ghost';
  nextSceneId?: string;            // lompat ke cabang deep-dive / scene berikut
  action?:
    | { type: 'open_panel'; panel: ActivePanel; tab?: string }
    | { type: 'advance_tutorial_intro' }
    | { type: 'skip_tutorial' }
    | { type: 'close_dialogue' };
}

export interface DialogueScene {
  id: string;                      // mis. 'ACT1_01_ARMADA'
  act: string;                     // mis. 'ACT 1 · Armada'
  tutorialStep?: TutorialStep;
  turns: DialogueTurn[];           // urutan percakapan multi-dialog (Next / Back)
  choices: DialogueChoice[];       // muncul di turn terakhir
  skippable?: boolean;
}
```

### B. State Mesin Dialog di Store (`useGameStore.ts`)
```ts
export interface ActiveDialogueState {
  sceneId: string;
  turnIndex: number;               // 0 .. scene.turns.length - 1
  visitedSceneIds: Record<string, boolean>;
  minimized: boolean;              // saat pemain buka panel, mengecil jadi strip objektif
}
```

### C. Alur UI yang Tetap Ringkas & Tidak Menghalangi Peta
1. **Mode Dialog Aktif (Peta Terbuka)**:
   - Kotak dialog bergaya drawer tipis di kiri-bawah (`border: 2px solid var(--rule)`, `background: var(--surface)`, strip aksen warna advisor).
   - Menampilkan potret `AdvisorPortrait`, nama + jabatan, indikator giliran (`2/3`), tombol **Lanjut** (`Enter`/`Space`), dan pada giliran terakhir menampilkan **2–3 pilihan ringkas** (Aksi Utama + opsional *"Tanya detail..."*).
2. **Mode Praktik (Panel Navbar Terbuka)**:
   - Begitu pemain memilih aksi praktik (mis. *"Buka Armada"*), dialog otomatis mengecil menjadi **1-baris Objective Strip** di atas layar (sama seperti `.am4-tutorial-mini-strip` saat ini) agar tidak menghalangi formulir panel.
3. **Trigger Otomatis ke Act Berikutnya**:
   - Begitu aksi engine selesai (`buyTrainsetAction`, `createRouteAction`, `updateRouteScheduleAction`, dst.), engine memicu `sceneId` Act berikutnya secara otomatis.
4. **Pipeline Dua Arah dari Twine**:
   - Semua naskah & cabang diedit secara visual di **Twine 2 Desktop** atau lewat file `.twee`.
   - Langkah selanjutnya (bila disetujui): buat script parser `scripts/export-twine-dialogue.ts` yang membaca `sepur-new-player-tutorial-dialogue.twee` menjadi `src/sim/tutorialDialogues.generated.ts` sehingga Twine menjadi *single source of truth* naskah tutorial game!
