# Validation Checklist — FlowCore 2.2

Jalankan setelah dependency tersedia dan `.env` sudah diatur:

```bash
npm install
npm run db:validate
npx prisma generate
npm run typecheck
npm run build
npm run security:check
npm run setup
```

## Uji penerimaan manual

1. Login akun demo, logout, dan pastikan cookie sesi lama tidak dapat dipakai kembali.
2. Gagal login lima kali untuk pasangan IP/email; pastikan terkunci selama 15 menit.
3. Nonaktifkan akun uji; pastikan sesi akun tersebut ditolak pada request berikutnya.
4. Ubah role/permission; pastikan sesi lama dicabut dan akses baru mengikuti matriks.
5. Pastikan pengguna tidak dapat membaca pengajuan di luar request scope, termasuk dengan mengganti UUID.
6. Uji pengajuan revisi: ubah field pada status REVISION_REQUIRED, kirim ulang, dan pastikan approvalRound bertambah serta keputusan dari putaran sebelumnya tidak dihitung.
7. Uji approval quorum: keputusan pertama tidak menyelesaikan tahap; quorum terpenuhi memajukan workflow.
8. Uji kondisi `SKIP` dan `ROUTE` dengan RequestField yang sesuai; pastikan target routing selalu maju dan tidak membentuk siklus.
9. Uji upload file valid, MIME palsu, signature palsu, file >10 MB, dan akses download lintas pengguna.
10. Jalankan `POST /api/cron/sla` dua kali; notifikasi eskalasi untuk approval yang sama hanya dibuat satu kali.
11. Verifikasi audit event tercatat dan ekspor laporan tetap mengikuti request scope.
12. Jalankan backup PostgreSQL, pulihkan ke database staging, lalu verifikasi jumlah dan konsistensi data.

Jangan memproses data organisasi sungguhan sebelum seluruh tes di atas, security assessment, dan uji pemulihan selesai.
