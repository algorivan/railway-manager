# Panduan Kemasan & Pembaruan — Indonesia Railway Manager (PWA + Capacitor Android)

Indonesia Railway Manager dikemas dari **satu codebase** untuk dua jalur distribusi resmi melalui **GitHub Pages** dan **GitHub Releases**:

---

## 1. PWA (Desktop Windows/macOS/Linux + Mobile Android & iOS)

Setiap kali kode di-push ke branch `master`, workflow `.github/workflows/deploy-pwa.yml` otomatis:
1. Menjalankan unit test (`pnpm test`).
2. Mem-build bundle PWA (`VITE_BASE_PATH=/ pnpm build`) lengkap dengan Service Worker offline cache, manifest, dan `CNAME` (`calanita.tech`).
3. Mempublikasikan ke **GitHub Pages** pada custom domain: `https://calanita.tech/`.

### Aktivasi Sekali Saja di GitHub
1. Buka repository GitHub → **Settings** → **Pages**.
2. Pada **Build and deployment → Source**, pilih **GitHub Actions**.
3. Selesai! Setelah workflow `Deploy PWA to GitHub Pages` hijau, game langsung bisa dibuka di `https://calanita.tech/` & dipasang (*Install App* di Chrome/Edge desktop/Android atau *Add to Home Screen* di Safari iOS).

### Cara Pembaruan PWA
- Cukup lakukan `git push origin master`.
- Pemain yang sudah memasang PWA otomatis melihat banner **"Pembaruan Tersedia! — Perbarui"** di dalam game (save game tetap aman tersimpan di `IndexedDB`).

---

## 2. Capacitor Android (`.apk` Siap Pasang)

Proyek native Android berada di folder `android/` dengan ID aplikasi `id.sepur.simulator`.

### Build APK Otomatis via GitHub Actions (Tanpa Android Studio Lokal)
Ada dua cara membangun `.apk`:
- **Rilis Resmi + Notifikasi Update di Aplikasi Android:**
  ```bash
  npm version patch   # naikkan versi di package.json & buat tag v0.1.1
  git push origin master --follow-tags
  ```
  Workflow `.github/workflows/build-android.yml` otomatis membuat `sepur-simulator-vX.Y.Z.apk` dan mengunggahnya ke **GitHub Releases**. Pemain yang sudah memasang APK versi sebelumnya akan otomatis menerima banner **"Versi vX.Y.Z Tersedia! — Unduh APK"** di dalam game.
- **Build Uji Coba Manual (Tanpa Tag):**
  Buka GitHub → tab **Actions** → **Build Android APK (Capacitor)** → klik **Run workflow**, lalu unduh file `.apk` dari bagian **Artifacts**.

### Preview `.apk` di Desktop
- **Linux (Ringan):** Pasang **Waydroid**, lalu jalankan `waydroid app install sepur-simulator-v0.1.0.apk`.
- **Semua OS (Resmi):** Buka folder `android/` di **Android Studio** lalu klik **Run** pada Android Emulator (AVD).
- **HP Android Fisik ke Layar PC:** Pasang `.apk` di HP lalu cerminkan ke desktop dengan **scrcpy**.
