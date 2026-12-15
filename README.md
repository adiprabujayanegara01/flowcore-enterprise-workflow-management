# FlowCore — Enterprise Workflow Management System

![Version](https://img.shields.io/badge/version-2.2-blue)
![Framework](https://img.shields.io/badge/Next.js-14-black?logo=next.js)
![Language](https://img.shields.io/badge/TypeScript-5.6-blue?logo=typescript)
![Database](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql)
![License](https://img.shields.io/badge/license-not_specified-lightgrey)

**FlowCore** adalah aplikasi web full-stack untuk mengelola pengajuan dan proses persetujuan organisasi melalui workflow bertingkat. Sistem ini menyediakan pengelolaan pengguna dan hak akses, pemantauan status pengajuan, dokumen privat, notifikasi, eskalasi SLA, pelaporan, serta audit aktivitas.

> **Status proyek:** MVP fungsional untuk pembelajaran dan portofolio. Repository ini bukan pernyataan bahwa seluruh kebutuhan enterprise atau kontrol keamanan produksi telah terpenuhi.

---

## Daftar Isi

- [Fitur Utama](#fitur-utama)
- [Teknologi](#teknologi)
- [Arsitektur](#arsitektur)
- [Role dan Hak Akses](#role-dan-hak-akses)
- [Persyaratan Sistem](#persyaratan-sistem)
- [Instalasi Windows](#instalasi-windows)
- [Instalasi Manual](#instalasi-manual)
- [Menjalankan dengan Docker](#menjalankan-dengan-docker)
- [Konfigurasi Environment](#konfigurasi-environment)
- [Data Demo](#data-demo)
- [Modul Aplikasi](#modul-aplikasi)
- [API](#api)
- [Perintah Pengembangan](#perintah-pengembangan)
- [Backup dan Restore](#backup-dan-restore)
- [Keamanan](#keamanan)
- [Validasi dan Pengujian](#validasi-dan-pengujian)
- [Batasan yang Diketahui](#batasan-yang-diketahui)
- [Roadmap](#roadmap)
- [Struktur Direktori](#struktur-direktori)
- [Kontribusi](#kontribusi)
- [Lisensi](#lisensi)

## Fitur Utama

### Workflow dan Pengajuan
- Membuat, menyimpan sebagai draft, mengirim, membatalkan, dan memperbarui pengajuan.
- Workflow berversi sehingga pengajuan tetap menggunakan versi alur yang ditetapkan saat dibuat.
- Persetujuan bertingkat dengan approver yang ditugaskan.
- Mendukung quorum persetujuan melalui konfigurasi `minApprovals`.
- Mendukung keputusan approve, reject, dan request revision.
- Mendukung kondisi workflow `SKIP` dan `ROUTE` dengan target tahap berikutnya.
- Riwayat keputusan dan putaran persetujuan.

### Identity and Access Management
- Role-based access control (RBAC).
- Matriks permission yang dikelola melalui database.
- Pengelolaan pengguna, role, departemen, dan status akun.
- Pencabutan sesi pengguna.
- Pembatasan akses data berdasarkan pemohon, unit kerja, penugasan approval, dan permission.

### Document Management
- Upload dokumen privat dengan batas ukuran 10 MB.
- Format yang didukung: PDF, DOCX, XLSX, PNG, dan JPG.
- Penyimpanan file di luar direktori publik aplikasi.
- Nama penyimpanan menggunakan identifier acak.
- Pemeriksaan tipe MIME, ekstensi, dan signature dasar.
- Download dokumen menerapkan pemeriksaan akses terhadap pengajuan terkait.

### Monitoring, Notification, and Audit
- Dashboard dan ringkasan pengajuan.
- Notifikasi in-app.
- Eskalasi SLA melalui endpoint scheduler.
- Komentar pada pengajuan.
- Audit log dengan hash integritas untuk setiap event.
- Ekspor laporan CSV dengan pembatasan scope data dan mitigasi formula injection.

### Administration and Operations
- Administrasi dasar pengguna, role, permission, dan departemen.
- OpenAPI endpoint untuk dokumentasi API ringkas.
- PostgreSQL melalui Docker Compose.
- Dockerfile untuk container aplikasi.
- GitHub Actions untuk validasi schema, TypeScript, dan build.

## Teknologi

| Area | Teknologi |
|---|---|
| Frontend | Next.js 14 App Router, React 18 |
| Language | TypeScript 5.6 |
| Backend | Next.js Server Actions dan API Routes |
| Database | PostgreSQL 16 |
| ORM | Prisma 5 |
| Authentication | bcryptjs, opaque session token, Node.js Crypto |
| Validation | Zod |
| Container | Docker dan Docker Compose |
| CI | GitHub Actions |

## Arsitektur

```text
┌──────────────────────────────┐
│          Web Browser         │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│       Next.js 14 App         │
│                              │
│  App Router / React          │
│  Server Actions              │
│  API Routes                  │
│  Middleware                  │
└──────────────┬───────────────┘
               │
       ┌───────┴────────┐
       ▼                ▼
┌──────────────┐  ┌────────────────┐
│ Prisma ORM   │  │ Private File   │
│              │  │ Storage        │
└──────┬───────┘  └────────────────┘
       │
       ▼
┌──────────────────────────────┐
│        PostgreSQL 16         │
└──────────────────────────────┘
```

Komponen utama:
- `src/app/` — halaman aplikasi, Server Actions, dan API Routes.
- `src/lib/` — autentikasi, koneksi database, request scope, dan audit.
- `prisma/` — skema database dan seed data demo.
- `scripts/` — utilitas backup dan restore PostgreSQL.
- `docs/` — arsitektur, validasi, catatan implementasi, dan changelog.

## Role dan Hak Akses

Sistem menyediakan role dasar berikut:

| Role | Tanggung Jawab Umum |
|---|---|
| Super Administrator | Administrasi dan kontrol sistem tertinggi |
| Administrator | Administrasi operasional sesuai permission |
| Department Manager | Pemantauan unit dan proses persetujuan terkait |
| Approver | Memproses tugas persetujuan yang ditugaskan |
| Employee / Requester | Membuat dan memantau pengajuan sendiri |

Hak akses aktual ditentukan oleh matriks permission dan pemeriksaan scope di sisi server. Nama role tidak boleh dianggap sebagai satu-satunya mekanisme otorisasi.

## Persyaratan Sistem

Untuk menjalankan aplikasi secara lokal:

- Node.js 20 atau lebih baru.
- npm.
- Docker Desktop (Windows/macOS) atau Docker Engine dan Docker Compose (Linux).
- Git.
- Browser modern.

## Instalasi Windows

Cara termudah untuk menjalankan versi demo pada Windows:

1. Install [Node.js LTS](https://nodejs.org/).
2. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/).
3. Clone repository atau unduh ZIP repository, lalu extract ke folder kerja.
4. Jalankan Docker Desktop dan tunggu hingga statusnya aktif.
5. Jalankan `install.bat`.
6. Tunggu proses instalasi dependency, PostgreSQL, Prisma, dan seed data selesai.
7. Buka `http://localhost:3000` pada browser.

Untuk menjalankan kembali aplikasi setelah instalasi:
1. Pastikan Docker Desktop aktif.
2. Jalankan `start.bat`.
3. Buka `http://localhost:3000`.

Untuk menghentikan development server, tekan `Ctrl+C` pada terminal yang menjalankannya. `stop.bat` digunakan untuk menghentikan database sesuai instruksi di dalam script.

**Catatan port:** PostgreSQL dipetakan ke port host `5433` untuk menghindari konflik dengan PostgreSQL lokal pada port `5432`. Port internal container tetap `5432`. Aplikasi berjalan pada port `3000`.

## Instalasi Manual

### 1. Clone repository

```bash
git clone https://github.com/USERNAME/flowcore-enterprise-workflow-management.git
cd flowcore-enterprise-workflow-management
```

Ganti `USERNAME` dengan username GitHub pemilik repository.

### 2. Siapkan environment

Salin `.env.example` menjadi `.env`, kemudian ubah seluruh credential dan secret untuk lingkungan lokal masing-masing.

Linux/macOS:

```bash
cp .env.example .env
```

PowerShell:

```powershell
Copy-Item .env.example .env
```

Buat secret acak yang kuat. Contoh menggunakan OpenSSL:

```bash
openssl rand -hex 32
```

Gunakan nilai yang berbeda untuk `AUTH_SECRET`, `AUDIT_HASH_SECRET`, dan `CRON_SECRET`. Jangan gunakan contoh atau nilai default untuk deployment yang dapat diakses pihak lain.

### 3. Install dependency

```bash
npm install
```

### 4. Jalankan PostgreSQL

```bash
npm run db:up
```

### 5. Siapkan Prisma dan data demo

```bash
npm run setup
```

Perintah setup menjalankan Prisma Client generation, `prisma db push`, dan seed data demo. Gunakan hanya pada database development/demo yang memang disiapkan untuk proses tersebut.

### 6. Jalankan aplikasi

```bash
npm run dev
```

Buka `http://localhost:3000`.

## Menjalankan dengan Docker

Docker Compose menyediakan service PostgreSQL dan profil opsional untuk aplikasi.

1. Pastikan file `.env` sudah dibuat dan seluruh secret telah diisi.
2. Jalankan database:

```bash
docker compose up -d db
```

3. Siapkan schema dan data demo dari host:

```bash
npm install
npm run setup
```

4. Build dan jalankan container aplikasi:

```bash
docker compose --profile app up -d --build
```

5. Buka `http://localhost:3000`.

Untuk melihat log:

```bash
docker compose logs -f
```

Untuk menghentikan container tanpa menghapus volume:

```bash
docker compose down
```

Jangan menggunakan `docker compose down -v` kecuali memang ingin menghapus volume dan memahami konsekuensi kehilangan data.

## Konfigurasi Environment

Variabel yang digunakan:

| Variabel | Keterangan |
|---|---|
| `DATABASE_URL` | Connection string PostgreSQL |
| `POSTGRES_PASSWORD` | Password database PostgreSQL |
| `AUTH_SECRET` | Secret untuk HMAC token sesi; minimal 32 karakter |
| `AUDIT_HASH_SECRET` | Secret terpisah untuk hash integritas audit |
| `CRON_SECRET` | Bearer secret untuk endpoint eskalasi SLA |
| `FC_PRIVATE_STORAGE_DIR` | Lokasi penyimpanan dokumen privat |

**Penting:**
- Jangan commit `.env` ke Git.
- Jangan memasukkan credential production ke `.env.example`.
- Gunakan secret acak yang berbeda untuk setiap environment.
- Batasi akses ke database, file privat, dan backup.
- Jika secret pernah terunggah ke repository publik, segera rotasi secret tersebut. Menghapus file dari commit terbaru tidak menghilangkan secret dari riwayat Git.

## Data Demo

Seed data menyediakan data sintetis untuk membantu demonstrasi fitur, termasuk pengguna, unit kerja, role, permission, workflow, pengajuan, notifikasi, dan aktivitas audit.

Akun demo yang disediakan oleh seed hanya untuk penggunaan lokal/development. Kredensial demo bersifat publik dan tidak boleh digunakan pada server internet atau production.

Untuk melihat detail akun dan skenario demo, periksa file `docs/DEMO_DATA_CATALOG.md` serta implementasi `prisma/seed.ts`.

**Peringatan:** `npm run setup` dan `npm run db:seed` bukan prosedur deployment production. Seed dapat memperbarui akun/workflow demo dan membuat ulang pengajuan dengan nomor `FC-DEMO-*`. Jangan jalankan pada database yang berisi data organisasi sungguhan.

## Modul Aplikasi

| Modul | Fungsi |
|---|---|
| Dashboard | Ringkasan aktivitas dan status pengajuan |
| Requests | Membuat, mengirim, dan memantau pengajuan |
| Approvals | Memproses persetujuan, penolakan, dan revisi |
| Workflows | Melihat katalog workflow dan tahapan |
| Notifications | Melihat dan mengelola notifikasi |
| Reports | Filter dan ekspor laporan |
| Administration | Pengelolaan dasar pengguna, role, permission, dan departemen |
| Audit | Pencatatan aktivitas sistem |

Ketersediaan tindakan pada setiap modul mengikuti permission pengguna.

## API

Dokumentasi OpenAPI ringkas tersedia setelah aplikasi berjalan:

```text
GET /api/openapi
```

Endpoint utama:

| Method | Endpoint | Fungsi |
|---|---|---|
| `POST` | `/api/requests/{id}/files` | Upload dokumen privat |
| `GET` | `/api/files/{fileId}` | Download dokumen sesuai scope akses |
| `GET` | `/api/reports/export` | Ekspor laporan CSV |
| `POST` | `/api/cron/sla` | Memproses eskalasi SLA |

Endpoint cron menggunakan header:

```http
Authorization: Bearer YOUR_CRON_SECRET
```

Ganti `YOUR_CRON_SECRET` dengan nilai `CRON_SECRET` dari environment. Jangan menaruh secret tersebut pada kode frontend, dokumentasi publik, atau URL.

## Perintah Pengembangan

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Menjalankan development server |
| `npm run build` | Membuat production build |
| `npm run start` | Menjalankan production server |
| `npm run typecheck` | Memeriksa tipe TypeScript |
| `npm run db:up` | Menjalankan PostgreSQL melalui Docker Compose |
| `npm run db:validate` | Memvalidasi schema Prisma |
| `npm run db:format` | Memformat schema Prisma |
| `npm run db:studio` | Membuka Prisma Studio |
| `npm run setup` | Generate Prisma, push schema, dan seed demo |
| `npm run db:seed` | Menjalankan seed demo |
| `npm run db:migrate` | Membuat migration dalam workflow development |
| `npm run db:deploy` | Menerapkan migration yang sudah tersedia |
| `npm run security:check` | Menjalankan `npm audit` untuk production dependencies |

## Backup dan Restore

Script tersedia pada direktori `scripts/` dan membutuhkan `pg_dump` serta `pg_restore`.

Contoh backup:

```bash
BACKUP_DIR=./backups ./scripts/backup-postgres.sh
```

Contoh restore:

```bash
./scripts/restore-postgres.sh ./backups/flowcore-YYYYMMDDTHHMMSSZ.dump
```

Restore bersifat destruktif terhadap objek database tujuan dan meminta konfirmasi. Pastikan target database benar sebelum melanjutkan.

Praktik yang disarankan:
- Simpan backup terpisah dari server utama.
- Enkripsi backup saat disimpan maupun dipindahkan.
- Batasi akses hanya untuk personel berwenang.
- Terapkan kebijakan retensi.
- Uji pemulihan secara berkala pada staging.

## Keamanan

FlowCore telah menerapkan sejumlah kontrol keamanan pada tingkat aplikasi, antara lain:

- Password disimpan menggunakan bcrypt hash.
- Session token dibuat secara acak dan yang disimpan di database adalah HMAC-SHA-256 hash-nya.
- Cookie sesi menggunakan `HttpOnly`, `SameSite=Strict`, dan `Secure` pada production.
- Sesi dapat dicabut ketika logout, perubahan role, atau penonaktifan akun.
- Login throttle berdasarkan pasangan IP/email.
- Pemeriksaan permission dan request scope dilakukan di sisi server.
- File disimpan di luar public directory dan akses download diperiksa kembali.
- Batas ukuran dan pemeriksaan tipe dasar diterapkan pada upload.
- Security response headers dikonfigurasi pada Next.js.
- Audit event memiliki hash integritas per event.

### Catatan keamanan penting

Kontrol di atas tidak berarti aplikasi telah lulus audit keamanan independen. Sebelum deployment production, lakukan setidaknya:

1. Ganti seluruh secret dan password default.
2. Hapus atau nonaktifkan akun demo.
3. Gunakan database dan storage production yang memiliki backup serta kontrol akses.
4. Terapkan Prisma migration yang telah direview; jangan mengandalkan `prisma db push` untuk deployment production.
5. Tambahkan MFA, reset password yang aman, dan kebijakan manajemen akun.
6. Tambahkan antivirus/malware scanning untuk file unggahan.
7. Evaluasi CSP, CSRF, trusted proxy, rate limiting, dan konfigurasi reverse proxy.
8. Kirim audit log ke penyimpanan eksternal yang immutable jika diperlukan untuk compliance.
9. Jalankan dependency scanning, security testing, dan penetration testing.
10. Uji backup dan restore sebelum menerima data penting.

Lihat juga `docs/ARCHITECTURE.md` dan `docs/VALIDATION-2.2.md`.

## Validasi dan Pengujian

Workflow GitHub Actions pada `.github/workflows/ci.yml` menjalankan pemeriksaan schema Prisma, generate Prisma Client, TypeScript typecheck, dan build aplikasi pada push/pull request ke branch utama.

Pemeriksaan lokal:

```bash
npm run db:validate
npx prisma generate
npm run typecheck
npm run build
npm run security:check
```

Checklist uji manual tersedia pada `docs/VALIDATION-2.2.md`.

Status CI harus dilihat dari hasil aktual GitHub Actions. Jangan menganggap build atau seluruh skenario keamanan telah lulus sebelum workflow dan pengujian dijalankan.

## Batasan yang Diketahui

Beberapa kemampuan belum tersedia atau belum mencapai tingkat production-hardening:

- MFA/OTP dan reset password melalui email.
- Integrasi SMTP/email outbox.
- Visual workflow designer drag-and-drop.
- Generic form builder.
- Antivirus scanning untuk dokumen.
- Document versioning aktif.
- Export PDF/XLSX.
- Rate limiting terdistribusi.
- Automated unit, integration, E2E, dan security test suite yang menyeluruh.
- Audit hash-chain/WORM storage.
- Pengelolaan settings sistem dan hierarki departemen secara penuh.

Audit hash per event bukan pengganti immutable logging. Validasi MIME dan signature dasar bukan pengganti antivirus. Batasan ini perlu dipertimbangkan sebelum sistem digunakan untuk data organisasi sungguhan.

## Roadmap

- [ ] MFA/OTP dan reset password yang aman.
- [ ] SMTP/email outbox dan notifikasi email.
- [ ] Visual workflow designer dan generic form builder.
- [ ] Document versioning dan antivirus scanning.
- [ ] Export PDF/XLSX.
- [ ] Distributed rate limiting dan observability.
- [ ] Automated unit, integration, E2E, dan security tests.
- [ ] Audit hash-chain dan integrasi immutable log storage.
- [ ] Backup/restore otomatis dan deployment hardening.

## Struktur Direktori

```text
flowcore/
├── .github/
│   └── workflows/
│       └── ci.yml
├── docs/
│   ├── ARCHITECTURE.md
│   ├── CHANGELOG-2.1.md
│   ├── CHANGELOG-2.2.md
│   ├── DEMO_DATA_CATALOG.md
│   ├── IMPLEMENTATION_NOTES.md
│   ├── VALIDATION.md
│   └── VALIDATION-2.2.md
├── prisma/
│   ├── schema.prisma
│   └── seed.ts
├── scripts/
│   ├── backup-postgres.sh
│   └── restore-postgres.sh
├── src/
│   ├── app/
│   │   ├── (app)/
│   │   ├── api/
│   │   ├── login/
│   │   └── actions.ts
│   ├── lib/
│   └── middleware.ts
├── public/
├── .dockerignore
├── .env.example
├── .gitignore
├── Dockerfile
├── docker-compose.yml
├── package.json
├── README.md
└── tsconfig.json
```

## Kontribusi

Kontribusi, masukan, dan laporan bug sangat dipersilakan.

1. Fork repository.
2. Buat branch fitur atau perbaikan.
3. Lakukan perubahan dan pengujian.
4. Buat commit dengan pesan yang jelas.
5. Ajukan Pull Request disertai ringkasan perubahan dan hasil pengujian.

Jangan sertakan secret, data pribadi, dump database, atau dokumen privat dalam issue maupun pull request.

## Lisensi

Belum ada file lisensi pada paket sumber. Tambahkan file `LICENSE` dan tentukan lisensi sebelum mengizinkan penggunaan, modifikasi, atau distribusi ulang oleh pihak lain. Tanpa lisensi, hak cipta tetap melekat pada pemilik kode dan publikasi repository tidak otomatis menjadikannya open source.

---

**FlowCore — Streamlining Organizational Workflows.**
