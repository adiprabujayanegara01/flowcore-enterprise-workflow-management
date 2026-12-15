# FlowCore 2.2 — Katalog Data Demo

Seluruh data berikut adalah data fiktif untuk pengembangan, demonstrasi, dan pengujian. Domain email menggunakan `flowcore.local`; jangan gunakan untuk komunikasi nyata.

## Volume data yang dikonfigurasi oleh seed

| Entitas | Jumlah / cakupan |
|---|---:|
| Pengguna | 131 |
| Unit kerja | 8 |
| Role sistem bawaan | 5 |
| Permission | 23 |
| System settings contoh | 10 |
| Template workflow | 9 |
| Pengajuan demo | 500 |
| Notifikasi demo | 656 (5 per akun + 1 ringkasan) |
| Aktivitas audit demo | 751 (750 aktivitas + 1 ringkasan) |
| Komentar | Subset pengajuan; meliputi pemohon dan pihak pemeriksa |

Angka di atas adalah konfigurasi seed, bukan hasil verifikasi database pada saat paket dibuat.

## Unit kerja

1. Teknologi Informasi (IT)
2. Human Resources (HR)
3. Keuangan (FIN)
4. Operasional (OPS)
5. Legal & Compliance (LEGAL)
6. Procurement & Vendor Management (PROC)
7. Risk Management & Internal Control (RISK)
8. Corporate Communication (COMMS)

## Permission dan pengaturan sistem

Katalog permission memuat 23 hak akses untuk dashboard, pengajuan, komentar, approval, upload/verifikasi dokumen, workflow, pengguna, role, unit, laporan, audit, pengaturan, dan notifikasi. Seed menyediakan pemetaan awal untuk lima role sistem. Pada versi 2.2, permission dari `RolePermission` dibaca pada sesi pengguna dan dapat dikelola untuk role non-SUPER_ADMIN melalui halaman administrasi.

Sepuluh system settings contoh mencakup identitas organisasi, zona waktu, locale, SLA default, status eskalasi, timeout sesi contoh, batas login, status email notification, periode laporan, dan versi dataset. Sebagian pengaturan tersebut masih berupa data konfigurasi contoh dan belum semuanya dihubungkan ke runtime aplikasi.

## Role dan akun demo

- 1 Super Administrator
- 2 Administrator
- 8 Department Manager (1 per unit)
- 24 Approver (3 per unit)
- 96 Employee (12 per unit)

Pola akun: `manager.it@flowcore.local`, `approver.it1@flowcore.local` hingga `approver.it3@flowcore.local`, serta `staff.it01@flowcore.local` hingga `staff.it12@flowcore.local`. Akun super admin: `superadmin@flowcore.local`. Admin contoh: `admin.ops@flowcore.local` dan `admin.hr@flowcore.local`.

Password seluruh akun demo: `Demo@12345`. Akun ini hanya untuk development/demo lokal dan harus dihapus atau dinonaktifkan sebelum deployment publik.

## Template workflow

- Pengajuan Umum
- Permintaan Pengadaan
- Cuti dan Izin
- Permintaan Akses Sistem
- Review Dokumen Kontrak (quorum dua approver pada tahap Legal)
- Perjalanan Dinas
- Reimbursement & Biaya Operasional
- Pelaporan Insiden & Risiko
- Publikasi & Komunikasi Korporat

## Variasi data pengajuan

Pengajuan menggunakan kombinasi status draft, menunggu persetujuan, selesai, ditolak, perlu revisi, dan dibatalkan. Prioritas bervariasi dari rendah hingga urgent. Data tambahan mencakup cost center, lokasi, vendor simulasi, tingkat risiko, dampak bisnis, sumber pendanaan, dan nomor referensi.

Tanggal dibuat tersebar sekitar 2,5 tahun ke belakang agar grafik dan filter periode dapat diuji. Nilai estimasi biaya dan nomor referensi dibuat deterministik agar seed dapat dijalankan berulang.

## Data yang sengaja tidak dipalsukan

Tidak dibuat file attachment palsu atau storage key yang seolah-olah menunjuk file nyata. Modul lampiran membutuhkan objek file privat yang benar-benar tersedia di storage; membuat metadata tanpa file akan menghasilkan tautan rusak dan menyesatkan pengguna.

## Perhatian

Perintah seed menghapus dan membuat ulang pengajuan dengan nomor `FC-DEMO-*`, serta membersihkan tipe notifikasi dan aksi audit demo yang dibuat oleh seed. Jalankan hanya pada database development/demo, bukan production.
