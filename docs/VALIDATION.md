# Validation Report — FlowCore 2.2

## Dataset demo yang dikonfigurasi

- 131 pengguna: 1 super admin, 2 admin, 8 manajer unit, 24 approver, dan 96 pegawai.
- 8 unit kerja, 5 role bawaan, 23 permission, 9 template workflow, 500 pengajuan demo.
- 656 notifikasi demo, 751 aktivitas demo, dan komentar pada sebagian pengajuan.

## Pemeriksaan yang berhasil dilakukan pada paket sumber

- Transpile sintaks TypeScript/TSX dengan TypeScript compiler global: 25 file diperiksa, tanpa diagnostic sintaks.
- File proyek dan konfigurasi ZIP diperiksa secara statis.
- Seed mempertahankan penghapusan data demo berdasarkan prefix `FC-DEMO-*` saja.

## Pemeriksaan yang belum berhasil dijalankan

`npm install` dua kali berhenti karena timeout pada lingkungan pembuatan. Akibatnya dependency lokal tidak tersedia, sehingga hal berikut belum dapat diklaim lulus:

- `npm run db:validate` / validasi Prisma schema.
- `npx prisma generate` dan `npm run setup` terhadap PostgreSQL.
- `npm run typecheck` penuh.
- `npm run build` production.
- Pengujian integrasi, keamanan, upload/download, SLA cron, dan E2E.

Lakukan validasi sesuai `docs/VALIDATION-2.2.md` sebelum deployment. Jangan menjalankan seed pada database produksi.
