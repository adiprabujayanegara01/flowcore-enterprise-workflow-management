import { createHmac, randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from './db';

const COOKIE = 'fc_session';
const SESSION_HOURS = 8;
const hashToken = (value: string) => {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error('AUTH_SECRET harus diatur minimal 32 karakter.');
  return createHmac('sha256', secret).update(value).digest('hex');
};

export async function createSession(uid: string) {
  const token = randomBytes(32).toString('base64url');
  const h = headers();
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3_600_000);
  await db.userSession.create({ data: {
    userId: uid, tokenHash: hashToken(token), expiresAt,
    ipAddress: h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
    userAgent: h.get('user-agent')?.slice(0, 500) ?? null,
  } });
  cookies().set(COOKIE, token, { httpOnly: true, sameSite: 'strict', path: '/', expires: expiresAt,
    secure: process.env.NODE_ENV === 'production' });
}

export async function destroySession() {
  const token = cookies().get(COOKIE)?.value;
  if (token) await db.userSession.updateMany({ where: { tokenHash: hashToken(token), revokedAt: null }, data: { revokedAt: new Date() } });
  cookies().delete(COOKIE);
}

export async function currentUser() {
  const token = cookies().get(COOKIE)?.value;
  if (!token) return null;
  const session = await db.userSession.findFirst({
    where: { tokenHash: hashToken(token), revokedAt: null, expiresAt: { gt: new Date() }, user: { isActive: true, deletedAt: null } },
    include: { user: { include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } }, memberships: true } } },
  });
  if (!session) return null;
  // Update last-seen at a low frequency to avoid a write on every request.
  if (Date.now() - session.lastSeenAt.getTime() > 5 * 60_000) {
    await db.userSession.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
  }
  const u = session.user;
  const roleCodes = u.roles.map((r) => r.role.code);
  const permissionCodes: string[] = [...new Set<string>(u.roles.flatMap((r: any) => r.role.permissions.map((p: any) => String(p.permission.code))))];
  return { id: u.id, name: u.name, email: u.email, roleCodes, permissionCodes,
    deptIds: u.memberships.map((m) => m.departmentId) };
}

export type AuthUser = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

export async function requireUser(): Promise<AuthUser> {
  const u = await currentUser();
  if (!u) return redirect('/login');
  return u;
}

export async function requirePermission(permission: string): Promise<AuthUser> {
  const u = await requireUser();
  if (!u.permissionCodes.includes(permission) && !u.roleCodes.includes('SUPER_ADMIN')) redirect('/dashboard');
  return u;
}
