# FlowCore 2.2 — Arsitektur Implementasi

## Arsitektur tingkat tinggi

```text
Browser
  │
  ▼
Next.js 14 App Router (React Server Components + Server Actions + API Routes)
  │  ├── src/app/(app)       Dashboard, request, approval, reports, administration
  │  ├── src/app/actions.ts  Validasi input dan use case server
  │  ├── src/app/api        Upload/download, cron SLA, export, OpenAPI
  │  └── src/lib            Database session, RBAC, request scope, audit
  ▼
Prisma ORM
  ▼
PostgreSQL 16 + private file storage volume
```

## Komponen aktual

- **UI:** Next.js 14, React 18, TypeScript, CSS responsif custom.
- **Authentication:** bcrypt password hash dan opaque random session token; hanya HMAC-SHA-256 token hash disimpan di database. Cookie `HttpOnly`, `SameSite=Strict`, `Secure` pada production, masa berlaku 8 jam.
- **Session lifecycle:** logout, perubahan role/permission, dan penonaktifan akun mencabut sesi database.
- **Login protection:** throttle berdasarkan hash pasangan IP/email, lima kegagalan dalam jendela 15 menit mengunci selama 15 menit. Header IP hanya dapat dipercaya bila reverse proxy dikonfigurasi dengan benar.
- **Authorization:** permission diambil dari RolePermission saat sesi diperiksa; server action dan halaman penting memeriksa permission. Request scope membatasi query berdasarkan requester, department, assigned approval, atau `request:read:all`.
- **Administration:** tambah user, role, department, ubah role, aktivasi akun, pencabutan sesi, dan pengelolaan matriks permission. SUPER_ADMIN permission matrix dikunci untuk mencegah lockout.
- **Workflow:** versi workflow dipatok pada request. Engine mendukung assigned approver, quorum `minApprovals`, nomor putaran approval untuk resubmission, evaluasi kondisi `SKIP` dan `ROUTE` maju, serta operator perbandingan dasar.
- **Documents:** file disimpan di luar `public`, nama storage acak, permission file terbatas, batas 10 MB, validasi MIME/signature dasar, dan download menerapkan request scope.
- **SLA:** endpoint cron memakai Bearer secret dan tabel SlaEscalation untuk deduplikasi notifikasi.
- **Audit:** aktivitas memiliki hash integritas per event. Ini bukan hash-chain/WORM; gunakan sinkronisasi ke penyimpanan immutable untuk audit compliance.
- **Database:** PostgreSQL dan Prisma. `SequenceCounter` mengelola nomor pengajuan tahunan; `rowVersion` menjadi optimistic concurrency guard.

## Batasan yang belum selesai

- SMTP/email outbox, MFA/OTP, reset password, visual workflow designer drag-and-drop, form builder generik, document versioning aktif, antivirus scanning, export PDF/XLSX, serta pengelolaan settings penuh.
- Tidak ada automated E2E/security test suite dalam paket ini. Validasi runtime penuh belum berhasil dijalankan di lingkungan pembuatan artefak karena instalasi dependency tidak selesai.
- Audit hash per event belum mencegah penghapusan/penyusunan ulang record oleh database administrator.
- Backup script menggunakan `pg_dump`/`pg_restore`; enkripsi, retensi, offsite storage, dan jadwal tetap harus disiapkan oleh operator.
- Production deployment wajib menggunakan migration Prisma yang direview; `prisma db push` hanya untuk development/demo.
