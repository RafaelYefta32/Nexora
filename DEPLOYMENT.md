# Panduan Deploy Nexora ke Vercel (Frontend + Backend Go)

Project ini terdiri dari 2 bagian dalam 1 repository (monorepo) yang sama-sama dideploy ke **Vercel**:
1. **`backend`** — Go + Gin Serverless API (`backend/api/index.go` + `backend/vercel.json`)
2. **`frontend`** — React + TanStack Start + Nitro (`frontend/vite.config.ts`)

---

## Langkah 0 — Push Project ke GitHub
Pastikan file rahasia tidak ikut ter-commit (sudah dilindungi `.gitignore`: `.env`, `serviceAccountKey.json`):

```powershell
git status
git add .
git commit -m "chore: prepare frontend and backend for Vercel deployment"
git push
```

---

## Langkah 1 — Deploy Backend Go di Vercel (Buat Project Pertama)
1. Buka [Vercel Dashboard](https://vercel.com/new) → **Add New… → Project** → pilih repository GitHub ini.
2. Beri nama project, misalnya `nexora-backend`.
3. Pada bagian **Root Directory**, klik **Edit** lalu pilih folder **`backend`**.
4. **Framework Preset:** pilih **Other** (biarkan Build & Output Settings kosong/default).
5. Buka bagian **Environment Variables**, tambahkan 3 variabel berikut:

| Name | Value |
| --- | --- |
| `FIREBASE_PROJECT_ID` | ID project Firebase Anda (sama seperti di `backend/.env`) |
| `FIREBASE_CREDENTIALS_JSON` | Seluruh isi file `backend/serviceAccountKey.json` dalam bentuk JSON (atau Base64) |
| `ALLOWED_ORIGINS` | Sementara isi `*` untuk tes awal, lalu ganti menjadi URL Vercel frontend Anda di Langkah 3 (mis. `https://nexora-app.vercel.app`) |

> **Tips menyalin `FIREBASE_CREDENTIALS_JSON` satu baris lewat PowerShell:**
> Jalankan perintah ini di folder `backend` untuk otomatis menyalin JSON satu baris ke clipboard Windows:
> ```powershell
> (Get-Content .\serviceAccountKey.json -Raw | ConvertFrom-Json | ConvertTo-Json -Compress) | Set-Clipboard
> ```
> Lalu tinggal `Ctrl + V` ke kolom Value `FIREBASE_CREDENTIALS_JSON` di Vercel.

6. Klik **Deploy**.
7. Setelah selesai, buka URL backend Anda (mis. `https://nexora-backend.vercel.app/api/health`). Pastikan muncul `{"status":"ok"}`. Simpan URL ini untuk Langkah 2.

---

## Langkah 2 — Deploy Frontend di Vercel (Buat Project Kedua)
1. Di Vercel Dashboard → **Add New… → Project** → pilih **repository GitHub yang sama** lagi.
2. Beri nama project, misalnya `nexora-app`.
3. Pada bagian **Root Directory**, klik **Edit** lalu pilih folder **`frontend`**.
4. Vercel akan mendeteksi Vite / Nitro secara otomatis (`Build Command`: `npm run build`).
5. Buka bagian **Environment Variables**, tambahkan variabel berikut (salin dari `frontend/.env` Anda + URL backend dari Langkah 1):

| Name | Value |
| --- | --- |
| `VITE_API_URL` | URL backend dari Langkah 1, mis. `https://nexora-backend.vercel.app/api/v1` |
| `VITE_FIREBASE_API_KEY` | Isi sesuai `frontend/.env` |
| `VITE_FIREBASE_AUTH_DOMAIN` | Isi sesuai `frontend/.env` |
| `VITE_FIREBASE_PROJECT_ID` | Isi sesuai `frontend/.env` |
| `VITE_FIREBASE_APP_ID` | Isi sesuai `frontend/.env` |
| `VITE_FIREBASE_STORAGE_BUCKET` | *(Opsional)* Isi jika ada di Firebase config |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | *(Opsional)* Isi jika ada di Firebase config |

6. Klik **Deploy**. Setelah selesai, Anda akan mendapat URL frontend (mis. `https://nexora-app.vercel.app`).

---

## Langkah 3 — Kunci CORS & Daftarkan Domain di Firebase Auth (Wajib!)
1. **Update `ALLOWED_ORIGINS` di Project Backend Vercel:**
   - Buka project `nexora-backend` di Vercel → **Settings → Environment Variables**.
   - Ubah nilai `ALLOWED_ORIGINS` menjadi domain frontend Anda (bisa lebih dari satu dipisah koma, dan mendukung wildcard untuk preview branch):
     ```text
     https://nexora-app.vercel.app,https://nexora-app-*.vercel.app
     ```
   - Masuk ke tab **Deployments** → klik menu `⋯` pada deployment terbaru → **Redeploy** agar env baru aktif.
2. **Tambahkan Domain Vercel ke Firebase Console:**
   - Buka [Firebase Console](https://console.firebase.google.com/) → pilih project Anda → **Authentication → Settings → Authorized domains**.
   - Klik **Add domain** dan masukkan domain frontend Anda tanpa `https://` (mis. `nexora-app.vercel.app`).
   - Tanpa langkah ini, login Google dan autentikasi Firebase di domain produksi akan ditolak oleh Firebase (`auth/unauthorized-domain`).
