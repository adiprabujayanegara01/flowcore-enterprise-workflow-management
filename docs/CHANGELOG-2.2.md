# FlowCore 2.2 — Enterprise Improvement

## Implementasi pada iterasi ini

- Sesi login opaque token acak yang disimpan dalam bentuk HMAC-SHA-256 hash di database; logout, perubahan role, dan penonaktifan akun mencabut sesi aktif.
- Hak akses diambil dari relasi RolePermission saat sesi diverifikasi dan diperiksa pada halaman serta server action penting.
- Pembatasan login berdasarkan pasangan alamat IP dan email dengan jendela 15 menit dan penguncian setelah lima kegagalan.
- Administrasi: tambah pengguna, tambah role, tambah unit kerja, ubah role pengguna, aktif/nonaktif akun, cabut sesi pengguna, dan atur matriks permission role.
- Proteksi agar matriks role SUPER_ADMIN tidak dapat diubah dari UI, akun Super Administrator terakhir tidak dapat dinonaktifkan/didemote, dan ADMIN tidak dapat memberikan role SUPER_ADMIN.
- Workflow condition evaluator untuk operator `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`, `contains`, `exists`, aksi `SKIP`, dan routing maju menggunakan `targetOrder`.
- Pemeriksaan jumlah approver minimal terhadap `minApprovals` sebelum tahap dibuka, serta nomor putaran approval agar pengajuan revisi tidak menghitung persetujuan dari putaran sebelumnya.
- Upload dokumen privat maksimal 10 MB dengan validasi tipe, signature file, nama acak, permission upload, audit upload/download, dan endpoint download yang menerapkan request scope.
- Eskalasi SLA in-app yang idempotent melalui endpoint cron ber-token.
- Hash integritas per event audit, halaman audit trail terbaru, endpoint spesifikasi OpenAPI, header keamanan, dan volume penyimpanan privat pada Docker Compose.
- Form pengajuan menyimpan tujuan, tanggal kebutuhan, dan estimasi biaya sebagai RequestField agar dapat dipakai pada conditional routing; pemohon dapat memperbarui draft atau pengajuan yang diminta revisi sebelum mengirim ulang.

## Endpoint tambahan

- `POST /api/requests/{id}/files` — upload dokumen.
- `GET /api/files/{fileId}` — download dokumen privat dengan pemeriksaan akses.
- `POST /api/cron/sla` — memproses notifikasi eskalasi SLA; header `Authorization: Bearer <CRON_SECRET>`.
- `GET /api/openapi` — spesifikasi OpenAPI ringkas.

## Batasan yang masih perlu diselesaikan sebelum produksi

- Email provider/SMTP belum diintegrasikan; notifikasi yang berjalan adalah in-app.
- MFA/OTP belum diimplementasikan.
- Workflow Designer drag-and-drop belum tersedia; konfigurasi kondisi dasar sudah tersedia melalui halaman administrasi.
- Form schema belum memiliki UI builder generik; form saat ini memakai field bisnis standar.
- Document versioning belum diaktifkan pada alur upload; tabel versi tersedia untuk iterasi berikutnya.
- Pemindaian malware/antivirus untuk file belum terintegrasi. Upload file kantor baru memeriksa tipe MIME dan signature ZIP; lakukan scanning sebelum penggunaan produksi.
- Export PDF/XLSX belum tersedia; ekspor laporan tetap CSV.
- Backup/restore harus dijalankan melalui infrastruktur PostgreSQL; siapkan retensi, enkripsi backup, dan uji pemulihan.
- Audit hash membantu mendeteksi perubahan pada event yang diperiksa, tetapi belum membentuk hash-chain terurut atau penyimpanan WORM. Untuk compliance, kirim audit ke penyimpanan eksternal immutable.
- Rate limit pasangan IP/email disimpan di database, tetapi deployment multi-region tetap memerlukan gateway/rate limiter terdistribusi dan trusted proxy configuration.
- Belum ada hasil typecheck/build/database integration test yang dapat dinyatakan lulus di lingkungan pembuatan ZIP ini.
