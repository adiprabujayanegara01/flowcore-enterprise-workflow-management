import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { db } from '@/lib/db';
import { currentUser } from '@/lib/auth';
import { requestScope } from '@/lib/scope';
import { audit } from '@/lib/audit';

export const runtime = 'nodejs';
const MAX_SIZE = 10 * 1024 * 1024;
const STORAGE = path.resolve(process.env.FC_PRIVATE_STORAGE_DIR ?? '.private-storage');
const allowed = new Map<string, { ext: string; mime: string }>([
  ['application/pdf', { ext: '.pdf', mime: 'application/pdf' }],
  ['image/png', { ext: '.png', mime: 'image/png' }],
  ['image/jpeg', { ext: '.jpg', mime: 'image/jpeg' }],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', { ext: '.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }],
  ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', { ext: '.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }],
]);
function validSignature(bytes: Uint8Array, mime: string) {
  if (mime === 'application/pdf') return new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-';
  if (mime === 'image/png') return bytes.slice(0, 8).join(',') === '137,80,78,71,13,10,26,10';
  if (mime === 'image/jpeg') return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (mime.includes('officedocument')) return bytes[0] === 80 && bytes[1] === 75 && bytes[2] === 3 && bytes[3] === 4;
  return false;
}
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: 'Sesi tidak valid.' }, { status: 401 });
    if (!user.permissionCodes.includes('document:upload')) return NextResponse.json({ error: 'Anda tidak memiliki izin mengunggah dokumen.' }, { status: 403 });
    const request = await db.request.findFirst({ where: { AND: [{ id: params.id }, requestScope(user)] }, select: { id: true, number: true, requesterId: true } });
    if (!request) return NextResponse.json({ error: 'Pengajuan tidak ditemukan atau akses ditolak.' }, { status: 404 });
    const contentLength = Number(req.headers.get('content-length') ?? 0);
    if (contentLength > MAX_SIZE + 1024 * 1024) return NextResponse.json({ error: 'Ukuran request melebihi batas.' }, { status: 413 });
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File) || file.size < 1 || file.size > MAX_SIZE) return NextResponse.json({ error: 'File wajib diisi dan maksimal 10 MB.' }, { status: 400 });
    const descriptor = allowed.get(file.type);
    if (!descriptor) return NextResponse.json({ error: 'Format file tidak didukung.' }, { status: 415 });
    const extension = path.extname(file.name).toLowerCase();
    if (extension !== descriptor.ext && !(descriptor.ext === '.jpg' && extension === '.jpeg')) return NextResponse.json({ error: 'Ekstensi file tidak sesuai dengan tipe file.' }, { status: 415 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!validSignature(bytes, file.type)) return NextResponse.json({ error: 'Isi file tidak sesuai dengan tipe yang diklaim.' }, { status: 415 });
    const storageKey = randomUUID();
    await mkdir(STORAGE, { recursive: true, mode: 0o700 });
    await writeFile(path.join(STORAGE, storageKey), bytes, { flag: 'wx', mode: 0o600 });
    try {
      const attachment = await db.requestAttachment.create({ data: { requestId: request.id, originalName: path.basename(file.name).slice(0, 240),
        storageKey, mimeType: descriptor.mime, sizeBytes: file.size, uploadedById: user.id, category: String(form.get('category') ?? 'Dokumen') } });
      await audit(user.id, 'DOCUMENT_UPLOADED', 'RequestAttachment', attachment.id, { requestId: request.id, sizeBytes: file.size, mimeType: descriptor.mime });
      return NextResponse.redirect(new URL(`/requests/${request.id}`, req.url), 303);
    } catch (error) {
      const { unlink } = await import('node:fs/promises');
      await db.requestAttachment.deleteMany({ where: { storageKey } }).catch(() => undefined);
      await unlink(path.join(STORAGE, storageKey)).catch(() => undefined);
      throw error;
    }
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Upload gagal.' }, { status: 400 });
  }
}
