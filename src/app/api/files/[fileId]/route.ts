import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { db } from '@/lib/db';
import { currentUser } from '@/lib/auth';
import { requestScope } from '@/lib/scope';
import { audit } from '@/lib/audit';
export const runtime = 'nodejs';
export async function GET(_req: NextRequest, { params }: { params: { fileId: string } }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sesi tidak valid.' }, { status: 401 });
  const attachment = await db.requestAttachment.findFirst({ where: { id: params.fileId, deletedAt: null, request: requestScope(user) } });
  if (!attachment) return NextResponse.json({ error: 'Dokumen tidak ditemukan atau akses ditolak.' }, { status: 404 });
  const storage = path.resolve(process.env.FC_PRIVATE_STORAGE_DIR ?? '.private-storage');
  const fullPath = path.resolve(storage, attachment.storageKey);
  const relativePath = path.relative(storage, fullPath);
  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) return NextResponse.json({ error: 'Lokasi dokumen tidak valid.' }, { status: 400 });
  let bytes: Buffer;
  try { bytes = await readFile(fullPath); }
  catch { return NextResponse.json({ error: 'File tidak ditemukan di penyimpanan.' }, { status: 404 }); }
  await audit(user.id, 'DOCUMENT_DOWNLOADED', 'RequestAttachment', attachment.id);
  try {
    const safeName = encodeURIComponent(attachment.originalName).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    return new NextResponse(bytes, { headers: { 'Content-Type': attachment.mimeType, 'Content-Length': String(bytes.byteLength),
      'Content-Disposition': `attachment; filename*=UTF-8''${safeName}`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' } });
  } catch { return NextResponse.json({ error: 'Dokumen gagal disiapkan untuk diunduh.' }, { status: 500 }); }
}
