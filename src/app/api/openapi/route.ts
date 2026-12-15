import { NextResponse } from 'next/server';
export async function GET() {
  return NextResponse.json({
    openapi: '3.0.3', info: { title: 'FlowCore API', version: '2.2.0', description: 'API endpoints FlowCore. Autentikasi menggunakan cookie sesi HttpOnly kecuali cron SLA yang memakai Bearer token.' },
    servers: [{ url: '/' }],
    paths: {
      '/api/requests/{id}/files': { post: { summary: 'Unggah dokumen privat untuk pengajuan', security: [{ cookieAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } }], requestBody: { required: true, content: { 'multipart/form-data': { schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' }, category: { type: 'string' } } } } } }, responses: { '303': { description: 'Dokumen tersimpan; browser diarahkan kembali ke detail pengajuan' }, '400': { description: 'Validasi gagal' }, '404': { description: 'Pengajuan tidak ditemukan' } } } },
      '/api/files/{fileId}': { get: { summary: 'Unduh dokumen privat (mengikuti scope pengajuan)', security: [{ cookieAuth: [] }], parameters: [{ in: 'path', name: 'fileId', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { '200': { description: 'File binary' }, '404': { description: 'File tidak ditemukan atau akses ditolak' } } } },
      '/api/reports/export': { get: { summary: 'Ekspor laporan CSV sesuai scope pengguna', security: [{ cookieAuth: [] }], parameters: [{ in: 'query', name: 'from', schema: { type: 'string', format: 'date' } }, { in: 'query', name: 'to', schema: { type: 'string', format: 'date' } }], responses: { '200': { description: 'CSV report' } } } },
      '/api/cron/sla': { post: { summary: 'Memproses eskalasi SLA yang melewati tenggat', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Ringkasan proses eskalasi' }, '401': { description: 'Token tidak valid' } } } },
    },
    components: { securitySchemes: { cookieAuth: { type: 'apiKey', in: 'cookie', name: 'fc_session' }, bearerAuth: { type: 'http', scheme: 'bearer' } } },
  }, { headers: { 'Cache-Control': 'no-store' } });
}
