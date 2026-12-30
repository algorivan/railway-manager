# Sepur Simulator — Cloudflare Workers AI Proxy (`sepur-ai-advisor`)

Proxy produksi **100% gratis** (kuota gratis Cloudflare Workers: **100.000 request/hari**, tanpa kartu kredit) untuk **SepurChat AI Assistant** menggunakan **DeepSeek-V4.1-Flash (`deepseek-flash`)**.

## Langkah Deploy (3 Perintah)

```bash
cd cloudflare-worker

# 1. Login ke akun Cloudflare (gratis, cukup sekali)
npx wrangler login

# 2. Simpan API key DeepSeek ke Cloudflare Worker Secrets (aman, tidak masuk Git)
npx wrangler secret put DEEPSEEK_API_KEY

# 3. Sync panduan AI & deploy ke Edge global Cloudflare
npm run deploy
```

Setelah deploy selesai, Wrangler akan menampilkan URL Worker Anda, misalnya:
```text
https://sepur-ai-advisor.sepursim.workers.dev
```

## Menghubungkan ke Build Produksi (PWA / Android APK / Desktop)
Tambahkan URL Worker tersebut ke `.env.local` (atau GitHub Actions Secrets saat build rilis):
```env
VITE_AI_PROXY_URL=https://sepur-ai-advisor.sepursim.workers.dev
```

## Uji Lokal dengan Wrangler Dev
```bash
cd cloudflare-worker
npm run dev
```
(`.dev.vars` sudah disiapkan secara lokal dan masuk `.gitignore` agar `DEEPSEEK_API_KEY` tidak pernah ter-commit.)

## Pembatasan akses
- Hanya alamat game (`https://algorivan.me`, aplikasi Android, dan aplikasi desktop) yang diterima. Alamat lain, misalnya `http://localhost:5173`, ditambahkan lewat variabel `ALLOWED_ORIGINS` (dipisah koma).
- Batas per menit ada di `wrangler.toml` (`[[ratelimits]]`): 10 permintaan per pemain dan 60 untuk seluruh layanan, dihitung per lokasi Cloudflare.
- Header asal bisa dipalsukan oleh skrip, jadi pantau juga saldo di dasbor DeepSeek.
- Perubahan di folder ini baru berlaku setelah `npm run deploy`; GitHub Actions tidak men-deploy Worker.
