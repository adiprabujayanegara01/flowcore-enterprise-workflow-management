import { headers } from 'next/headers';
import { createHmac } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { db } from './db';

/** Hanya create: audit log bersifat append-only di level aplikasi. */
export async function audit(userId: string | null, action: string, entityType: string,
  entityId?: string, metadata?: Prisma.InputJsonValue) {
  const ip = headers().get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  const createdAt = new Date();
  const payload = JSON.stringify({ userId, action, entityType, entityId: entityId ?? null, ipAddress: ip, metadata: metadata ?? null, createdAt: createdAt.toISOString() });
  const secret = process.env.AUDIT_HASH_SECRET;
if (!secret || secret.length < 32) {
  throw new Error('AUDIT_HASH_SECRET wajib diatur minimal 32 karakter.');
}
  const integrityHash = createHmac('sha256', secret).update(payload).digest('hex');
  await db.activityLog.create({ data: { userId, action, entityType, entityId, ipAddress: ip, metadata, createdAt, integrityHash } });
}
