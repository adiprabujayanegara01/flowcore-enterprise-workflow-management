import type { Prisma } from '@prisma/client';
import type { AuthUser } from './auth';

export const isSuper = (u: AuthUser) => u.roleCodes.includes('SUPER_ADMIN');

/** Batas data yang boleh dilihat pengguna (anti-IDOR, dipakai semua query pengajuan). */
export function requestScope(u: AuthUser): Prisma.RequestWhereInput {
  if (u.permissionCodes.includes('request:read:all') || u.roleCodes.includes('SUPER_ADMIN')) return {};
  const or: Prisma.RequestWhereInput[] = [];
  if (u.permissionCodes.includes('request:read:own')) or.push({ requesterId: u.id });
  if (u.permissionCodes.includes('request:read:department') && u.deptIds.length) or.push({ departmentId: { in: u.deptIds } });
  if (u.permissionCodes.includes('approval:read:assigned')) or.push({ approvals: { some: { approverId: u.id } } });
  return or.length ? { OR: or } : { number: '__NO_ACCESS__' };
}

/** Apakah pengguna berwenang memproses tahap dengan role tertentu pada departemen tertentu. */
export function canAct(u: AuthUser, roleCode: string | null, departmentId: string) {
  if (isSuper(u)) return true;
  if (!u.permissionCodes.includes('approval:decide')) return false;
  if (!roleCode || !u.roleCodes.includes(roleCode)) return false;
  if (roleCode === 'ADMIN') return true;
  return u.deptIds.includes(departmentId);
}
