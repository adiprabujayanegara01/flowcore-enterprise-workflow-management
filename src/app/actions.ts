'use server';

import bcrypt from 'bcryptjs';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import type { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { canAct } from '@/lib/scope';
import { createSession, destroySession, requireUser } from '@/lib/auth';

type Tx = Prisma.TransactionClient;

/* ---------- Autentikasi ---------- */

export async function loginAction(_prev: string | null, fd: FormData): Promise<string | null> {
  const generic = 'Email atau password salah atau akun tidak dapat digunakan.';
  const p = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(Object.fromEntries(fd));
  if (!p.success) return generic;
  const email = p.data.email.trim().toLowerCase();
  const ip = (await import('next/headers')).headers().get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const keyHash = createHash('sha256').update(`${ip}:${email}`).digest('hex');
  const now = new Date();
  const attempt = await db.loginAttempt.findUnique({ where: { keyHash } });
  if (attempt?.lockedUntil && attempt.lockedUntil > now) return generic;
  const u = await db.user.findUnique({ where: { email } });
  const valid = !!u && u.isActive && !u.deletedAt && (!u.lockedUntil || u.lockedUntil <= now) && (await bcrypt.compare(p.data.password, u.passwordHash));
  if (!valid) {
    const freshWindow = !attempt || now.getTime() - attempt.windowStart.getTime() > 15 * 60_000;
    const attempts = freshWindow ? 1 : (attempt?.attempts ?? 0) + 1;
    await db.loginAttempt.upsert({ where: { keyHash }, create: { keyHash, attempts, windowStart: now,
      lockedUntil: attempts >= 5 ? new Date(now.getTime() + 15 * 60_000) : null },
      update: { attempts, windowStart: freshWindow ? now : attempt!.windowStart,
        lockedUntil: attempts >= 5 ? new Date(now.getTime() + 15 * 60_000) : null } });
    if (u) await db.user.update({ where: { id: u.id }, data: { failedLogins: { increment: 1 },
      lockedUntil: attempts >= 5 ? new Date(now.getTime() + 15 * 60_000) : u.lockedUntil } });
    return generic;
  }
  await db.loginAttempt.deleteMany({ where: { keyHash } });
  await db.user.update({ where: { id: u!.id }, data: { failedLogins: 0, lockedUntil: null } });
  await audit(u!.id, 'LOGIN', 'User', u!.id);
  await createSession(u!.id);
  return redirect('/dashboard');
}

export async function logoutAction() {
  const u = await requireUser();
  await audit(u.id, 'LOGOUT', 'User', u.id);
  await destroySession();
  redirect('/login');
}

/* ---------- Mesin workflow (versi ringkas) ---------- */

type FlowStep = { id: string; order: number; name: string; approverRoleCode: string | null; approverUserId: string | null; deadlineHours: number | null; minApprovals: number; conditions: Array<{ field: string; operator: string; value: Prisma.JsonValue; action: string; targetOrder: number | null }> };

function conditionMatches(actual: unknown, operator: string, expected: Prisma.JsonValue): boolean {
  const exp = expected as any;
  switch (operator) {
    case 'eq': return String(actual ?? '') === String(exp ?? '');
    case 'neq': return String(actual ?? '') !== String(exp ?? '');
    case 'gt': return Number(actual) > Number(exp);
    case 'gte': return Number(actual) >= Number(exp);
    case 'lt': return Number(actual) < Number(exp);
    case 'lte': return Number(actual) <= Number(exp);
    case 'in': return Array.isArray(exp) && exp.map(String).includes(String(actual));
    case 'contains': return Array.isArray(actual) ? actual.map(String).includes(String(exp)) : String(actual ?? '').includes(String(exp));
    case 'exists': return actual !== undefined && actual !== null && actual !== '';
    default: throw new Error(`Operator kondisi workflow tidak dikenal: ${operator}`);
  }
}

async function resolveNextStep(tx: Tx, versionId: string, afterOrder: number, requestId: string): Promise<FlowStep | null> {
  const [steps, fields] = await Promise.all([
    tx.workflowStep.findMany({ where: { versionId, order: { gt: afterOrder } }, orderBy: { order: 'asc' }, include: { conditions: { orderBy: [{ priority: 'asc' }, { id: 'asc' }] } } }),
    tx.requestField.findMany({ where: { requestId } }),
  ]);
  const fieldMap = Object.fromEntries(fields.map((f) => [f.key, f.value]));
  const visited = new Set<number>();
  let cursor = steps[0] ?? null;
  while (cursor) {
    if (visited.has(cursor.order)) throw new Error('Terdeteksi siklus pada conditional routing workflow.');
    visited.add(cursor.order);
    let routedOrder: number | null = null;
    let skip = false;
    for (const condition of cursor.conditions) {
      const actual = fieldMap[condition.field];
      if (!conditionMatches(actual, condition.operator, condition.value)) continue;
      if (condition.action === 'SKIP') { skip = true; break; }
      if (condition.action === 'ROUTE') {
        if (!condition.targetOrder || condition.targetOrder <= cursor.order) throw new Error(`Target routing tidak valid pada tahap ${cursor.name}.`);
        routedOrder = condition.targetOrder;
        break;
      }
      throw new Error(`Action kondisi workflow tidak dikenal: ${condition.action}`);
    }
    if (routedOrder !== null) {
      cursor = steps.find((s) => s.order === routedOrder) ?? await tx.workflowStep.findFirst({ where: { versionId, order: routedOrder }, include: { conditions: { orderBy: [{ priority: 'asc' }, { id: 'asc' }] } } });
      if (!cursor) throw new Error('Target routing workflow tidak ditemukan.');
      continue;
    }
    if (!skip) return cursor;
    cursor = steps.find((s) => s.order > cursor!.order) ?? null;
  }
  return null;
}

async function openStep(tx: Tx, r: { id: string; number: string; departmentId: string; requesterId: string; approvalRound: number },
  step: { id: string; name: string; approverRoleCode: string | null; approverUserId: string | null; deadlineHours: number | null; minApprovals: number }) {
  const approvers = step.approverUserId
    ? await tx.user.findMany({ where: { id: step.approverUserId, isActive: true, deletedAt: null, NOT: { id: r.requesterId },
        ...(step.approverRoleCode ? { roles: { some: { role: { code: step.approverRoleCode } } } } : {}),
        ...(step.approverRoleCode && step.approverRoleCode !== 'ADMIN'
          ? { memberships: { some: { departmentId: r.departmentId } } } : {}) } })
    : await tx.user.findMany({ where: { isActive: true, deletedAt: null, NOT: { id: r.requesterId },
        roles: { some: { role: { code: step.approverRoleCode ?? '' } } },
        ...(step.approverRoleCode && step.approverRoleCode !== 'ADMIN'
          ? { memberships: { some: { departmentId: r.departmentId } } } : {}) } });
  if (approvers.length < Math.max(1, step.minApprovals)) {
    throw new Error(`Tahap workflow "${step.name}" membutuhkan ${step.minApprovals} approver, tetapi hanya ${approvers.length} yang memenuhi syarat. Hubungi administrator.`);
  }
  const dueAt = step.deadlineHours ? new Date(Date.now() + step.deadlineHours * 3_600_000) : null;
  await tx.requestApproval.createMany({ data: approvers.map((approver) => ({
    requestId: r.id, stepId: step.id, approverId: approver.id, round: r.approvalRound, dueAt,
  })) });
  await tx.notification.createMany({ data: approvers.map((a) => ({ userId: a.id, type: 'APPROVAL_NEEDED',
    title: `Persetujuan diperlukan: ${r.number}`, body: `Tahap: ${step.name}`, link: '/approvals' })) });
}

async function startFlow(requestId: string, userId: string) {
  await db.$transaction(async (tx) => {
    const r = await tx.request.findUniqueOrThrow({ where: { id: requestId },
      include: { version: { include: { steps: { orderBy: { order: 'asc' } } } } } });
    if (r.requesterId !== userId || !['DRAFT', 'REVISION_REQUIRED'].includes(r.status)) throw new Error('Pengajuan tidak dapat dikirim');
    const first = await resolveNextStep(tx, r.versionId, 0, r.id);
    if (!first) throw new Error('Workflow tidak memiliki tahap aktif setelah evaluasi kondisi.');
    const approvalRound = r.status === 'REVISION_REQUIRED' ? r.approvalRound + 1 : r.approvalRound;
    const locked = await tx.request.updateMany({ where: { id: r.id, rowVersion: r.rowVersion, status: r.status },
      data: { status: 'PENDING_APPROVAL', currentStepOrder: first.order, approvalRound,
        submittedAt: r.submittedAt ?? new Date(), rowVersion: { increment: 1 } } });
    if (locked.count !== 1) throw new Error('Pengajuan sedang diproses. Muat ulang sebelum mengirim kembali.');
    await openStep(tx, { ...r, approvalRound }, first);
  });
  await audit(userId, 'REQUEST_SUBMITTED', 'Request', requestId);
}

/* ---------- Pengajuan ---------- */

const createSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().max(5000).optional(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']),
  workflowId: z.string().uuid(),
  departmentId: z.string().uuid().optional(),
  purpose: z.string().trim().min(2).max(4000),
  neededDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
  estimatedCost: z.string().regex(/^\d{1,12}(\.\d{1,2})?$/).optional().or(z.literal('')),
});

export async function createRequestAction(fd: FormData) {
  const user = await requireUser();
  if (!user.permissionCodes.includes('request:create')) throw new Error('Anda tidak memiliki izin membuat pengajuan.');
  const p = createSchema.parse(Object.fromEntries(fd));
  const deptId = p.departmentId ?? user.deptIds[0];
  if (!deptId || !user.deptIds.includes(deptId)) throw new Error('Pilih unit kerja yang menjadi keanggotaan Anda.');
  const wf = await db.workflow.findFirst({ where: { id: p.workflowId, isActive: true },
    include: { versions: { where: { isPublished: true }, orderBy: { version: 'desc' }, take: 1 } } });
  const ver = wf?.versions[0];
  if (!wf || !ver || (wf.departmentId && (!user.deptIds.includes(wf.departmentId) || wf.departmentId !== deptId))) throw new Error('Workflow tidak tersedia untuk unit kerja yang dipilih.');
  const year = new Date().getFullYear();
  const req = await db.$transaction(async (tx) => {
    const counterKey = `request-${year}`;
    const existingCounter = await tx.sequenceCounter.findUnique({ where: { key: counterKey } });
    const existingRequests = existingCounter ? 0 : await tx.request.count({ where: { number: { startsWith: `FC-${year}-` } } });
    const counter = await tx.sequenceCounter.upsert({
      where: { key: counterKey },
      create: { key: counterKey, value: existingRequests + 1 },
      update: { value: { increment: 1 } },
    });
    return tx.request.create({ data: { number: `FC-${year}-${String(counter.value).padStart(5, '0')}`,
      title: p.title, description: p.description, priority: p.priority, category: wf.category,
      requesterId: user.id, departmentId: deptId, versionId: ver.id,
      fields: { create: [ ...(p.purpose ? [{ key: 'purpose', value: p.purpose }] : []),
        ...(p.neededDate ? [{ key: 'neededDate', value: p.neededDate }] : []),
        ...(p.estimatedCost ? [{ key: 'estimatedCost', value: Number(p.estimatedCost) }] : []) ] } } });
  });
  await audit(user.id, 'REQUEST_CREATED', 'Request', req.id);
  if (fd.get('intent') === 'submit') {
    if (!user.permissionCodes.includes('request:update:own')) throw new Error('Anda tidak memiliki izin mengirim pengajuan.');
    await startFlow(req.id, user.id);
  }
  redirect(`/requests/${req.id}`);
}

export async function submitAction(fd: FormData) {
  const user = await requireUser();
  if (!user.permissionCodes.includes('request:update:own')) throw new Error('Anda tidak memiliki izin mengirim pengajuan.');
  const id = z.string().uuid().parse(fd.get('requestId'));
  await startFlow(id, user.id);
  revalidatePath('/requests'); revalidatePath(`/requests/${id}`);
}

export async function cancelAction(fd: FormData) {
  const user = await requireUser();
  if (!user.permissionCodes.includes('request:cancel:own')) throw new Error('Anda tidak memiliki izin membatalkan pengajuan.');
  const id = z.string().uuid().parse(fd.get('requestId'));
  await db.$transaction(async (tx) => {
    const r = await tx.request.findUniqueOrThrow({ where: { id } });
    if (r.requesterId !== user.id || !['DRAFT', 'REVISION_REQUIRED', 'PENDING_APPROVAL'].includes(r.status)) throw new Error('Tidak dapat dibatalkan');
    const locked = await tx.request.updateMany({ where: { id, requesterId: user.id, rowVersion: r.rowVersion, status: r.status },
      data: { status: 'CANCELLED', currentStepOrder: null, rowVersion: { increment: 1 } } });
    if (locked.count !== 1) throw new Error('Pengajuan sedang diproses pengguna lain. Muat ulang halaman.');
    await tx.requestApproval.updateMany({ where: { requestId: id, decision: 'PENDING' }, data: { decision: 'SKIPPED' } });
  });
  await audit(user.id, 'REQUEST_CANCELLED', 'Request', id);
  revalidatePath('/requests'); revalidatePath(`/requests/${id}`);
}


/* ---------- Kolaborasi dan notifikasi ---------- */
const commentSchema = z.object({
  requestId: z.string().uuid(),
  body: z.string().trim().min(2, 'Komentar terlalu singkat').max(2000, 'Maksimal 2.000 karakter'),
});

export async function addCommentAction(fd: FormData) {
  const user = await requireUser();
  if (!user.permissionCodes.includes('request:comment')) throw new Error('Anda tidak memiliki izin menambahkan komentar.');
  const p = commentSchema.parse(Object.fromEntries(fd));
  const { requestScope } = await import('@/lib/scope');
  const request = await db.request.findFirst({
    where: { AND: [{ id: p.requestId }, requestScope(user)] },
    select: { id: true, number: true, requesterId: true },
  });
  if (!request) throw new Error('Pengajuan tidak ditemukan atau Anda tidak memiliki akses.');
  const comment = await db.requestComment.create({ data: { requestId: request.id, authorId: user.id, body: p.body } });
  const recipients = new Set<string>([request.requesterId]);
  const assigned = await db.requestApproval.findMany({
    where: { requestId: request.id, decision: 'PENDING', approverId: { not: null } }, select: { approverId: true },
  });
  assigned.forEach((a) => { if (a.approverId) recipients.add(a.approverId); });
  recipients.delete(user.id);
  if (recipients.size) await db.notification.createMany({ data: [...recipients].map((userId) => ({
    userId, type: 'REQUEST_COMMENT', title: `Komentar baru: ${request.number}`,
    body: `${user.name} menambahkan komentar pada pengajuan.`, link: `/requests/${request.id}`,
  })) });
  await audit(user.id, 'REQUEST_COMMENT_ADDED', 'RequestComment', comment.id, { requestId: request.id });
  revalidatePath(`/requests/${request.id}`);
}

export async function markNotificationReadAction(fd: FormData) {
  const user = await requireUser();
  if (!user.permissionCodes.includes('notification:read')) throw new Error('Tidak berwenang.');
  const id = z.string().uuid().parse(fd.get('notificationId'));
  await db.notification.updateMany({ where: { id, userId: user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath('/notifications');
}

export async function markAllNotificationsReadAction() {
  const user = await requireUser();
  if (!user.permissionCodes.includes('notification:read')) throw new Error('Tidak berwenang.');
  await db.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath('/notifications');
}

/* ---------- Persetujuan ---------- */

const decideSchema = z.object({
  approvalId: z.string().uuid(),
  decision: z.enum(['APPROVED', 'REJECTED', 'REVISION_REQUESTED']),
  note: z.string().trim().max(2000).optional(),
});

export async function decideAction(fd: FormData) {
  const user = await requireUser();
  if (!user.permissionCodes.includes('approval:decide') && !user.roleCodes.includes('SUPER_ADMIN')) throw new Error('Anda tidak memiliki izin memberikan keputusan.');
  const p = decideSchema.parse(Object.fromEntries(fd));
  if (p.decision !== 'APPROVED' && !p.note) throw new Error('Alasan/catatan wajib diisi');

  const result = await db.$transaction(async (tx) => {
    const a = await tx.requestApproval.findUnique({ where: { id: p.approvalId }, include: { step: true, request: true } });
    if (!a || a.decision !== 'PENDING' || a.request.status !== 'PENDING_APPROVAL') throw new Error('Persetujuan sudah diproses');
    if (a.request.requesterId === user.id) throw new Error('Tidak boleh memproses pengajuan sendiri');
    if (a.request.currentStepOrder !== a.step.order) throw new Error('Tahap persetujuan ini sudah tidak aktif.');
    if (a.approverId && a.approverId !== user.id) throw new Error('Persetujuan ini ditugaskan kepada pengguna lain');
    if (a.step.approverRoleCode && !canAct(user, a.step.approverRoleCode, a.request.departmentId)) {
      throw new Error('Role atau unit kerja Anda tidak lagi memenuhi kewenangan persetujuan ini.');
    }
    if (!a.approverId && !a.step.approverRoleCode) throw new Error('Tahap ini belum memiliki penugasan approver yang valid.');
    if (!a.approverId && !canAct(user, a.step.approverRoleCode, a.request.departmentId)) throw new Error('Anda tidak berwenang');

    // Concurrency control: hanya satu transaksi yang lolos untuk rowVersion yang sama.
    const lock = await tx.request.updateMany({ where: { id: a.requestId, rowVersion: a.request.rowVersion },
      data: { rowVersion: { increment: 1 } } });
    if (lock.count !== 1) throw new Error('Pengajuan baru saja diproses pengguna lain');

    await tx.requestApproval.update({ where: { id: a.id },
      data: { decision: p.decision, note: p.note, approverId: user.id, decidedAt: new Date() } });

    let status = a.request.status as string;
    if (p.decision === 'APPROVED') {
      const approvedCount = await tx.requestApproval.count({
        where: { requestId: a.requestId, stepId: a.stepId, round: a.round, decision: 'APPROVED' },
      });
      const requiredApprovals = Math.max(1, a.step.minApprovals);
      if (approvedCount < requiredApprovals) {
        // Quorum belum terpenuhi: tahap tetap terbuka untuk approver lain.
        status = 'PENDING_APPROVAL';
      } else {
        await tx.requestApproval.updateMany({
          where: { requestId: a.requestId, stepId: a.stepId, round: a.round, decision: 'PENDING' },
          data: { decision: 'SKIPPED' },
        });
        const next = await resolveNextStep(tx, a.request.versionId, a.step.order, a.requestId);
        if (next) {
          status = 'PENDING_APPROVAL';
          await tx.request.update({ where: { id: a.requestId }, data: { currentStepOrder: next.order } });
          await openStep(tx, a.request, next);
        } else {
          status = 'COMPLETED';
          await tx.request.update({ where: { id: a.requestId }, data: { status: 'COMPLETED', completedAt: new Date(), currentStepOrder: null } });
        }
      }
    } else {
      status = p.decision === 'REJECTED' ? 'REJECTED' : 'REVISION_REQUIRED';
      await tx.requestApproval.updateMany({
        where: { requestId: a.requestId, stepId: a.stepId, round: a.round, decision: 'PENDING' },
        data: { decision: 'SKIPPED' },
      });
      await tx.request.update({ where: { id: a.requestId }, data: { status, currentStepOrder: null } });
    }
    const label: Record<string, string> = { COMPLETED: 'selesai', REJECTED: 'ditolak',
      REVISION_REQUIRED: 'membutuhkan revisi', PENDING_APPROVAL: 'masih menunggu persetujuan tahap ini atau tahap berikutnya' };
    await tx.notification.create({ data: { userId: a.request.requesterId, type: 'REQUEST_UPDATE',
      title: `Pengajuan ${a.request.number} ${label[status]}`, body: p.note, link: `/requests/${a.requestId}` } });
    return { requestId: a.requestId, stepId: a.stepId };
  });
  await audit(user.id, `APPROVAL_${p.decision}`, 'Request', result.requestId, { stepId: result.stepId, note: p.note ?? null });
  revalidatePath('/approvals'); revalidatePath('/dashboard'); revalidatePath('/requests');
}


/* ---------- Administrasi: pengguna, role, dan unit kerja ---------- */
const adminUserSchema = z.object({ name: z.string().trim().min(2).max(120), email: z.string().email().max(190),
  password: z.string().min(12).max(100), roleId: z.string().uuid(), departmentId: z.string().uuid() });

export async function createUserAdminAction(fd: FormData) {
  const actor = await requireUser();
  if (!actor.permissionCodes.includes('user:manage') && !actor.roleCodes.includes('SUPER_ADMIN')) throw new Error('Tidak berwenang.');
  const p = adminUserSchema.parse(Object.fromEntries(fd));
  const [role, department] = await Promise.all([db.role.findUnique({ where: { id: p.roleId }, include: { permissions: { include: { permission: true } } } }), db.department.findUnique({ where: { id: p.departmentId } })]);
  if (!role || !department || !department.isActive) throw new Error('Role atau unit kerja tidak valid.');
  if (['SUPER_ADMIN', 'ADMIN'].includes(role.code) && !actor.roleCodes.includes('SUPER_ADMIN')) throw new Error('Hanya Super Administrator dapat membuat akun administrator.');
  if (!actor.roleCodes.includes('SUPER_ADMIN') && role.permissions.some((rp) => !actor.permissionCodes.includes(rp.permission.code))) throw new Error('Role memiliki permission di luar kewenangan Anda.');
  const passwordHash = await bcrypt.hash(p.password, 12);
  const user = await db.user.create({ data: { name: p.name, email: p.email.toLowerCase(), passwordHash,
    roles: { create: { roleId: role.id } }, memberships: { create: { departmentId: department.id } } } });
  await audit(actor.id, 'ADMIN_USER_CREATED', 'User', user.id, { role: role.code, department: department.code });
  revalidatePath('/administration');
}

export async function setUserStatusAdminAction(fd: FormData) {
  const actor = await requireUser();
  if (!actor.permissionCodes.includes('user:manage') && !actor.roleCodes.includes('SUPER_ADMIN')) throw new Error('Tidak berwenang.');
  const id = z.string().uuid().parse(fd.get('userId'));
  const active = z.enum(['true','false']).parse(fd.get('active')) === 'true';
  if (id === actor.id && !active) throw new Error('Anda tidak dapat menonaktifkan akun sendiri.');
  const target = await db.user.findUniqueOrThrow({ where: { id }, include: { roles: { include: { role: true } } } });
  if (target.roles.some((r) => r.role.code === 'SUPER_ADMIN')) {
    if (!actor.roleCodes.includes('SUPER_ADMIN')) throw new Error('Hanya Super Administrator yang dapat mengubah akun Super Administrator.');
    if (!active) {
      const activeSupers = await db.user.count({ where: { isActive: true, deletedAt: null, roles: { some: { role: { code: 'SUPER_ADMIN' } } } } });
      if (activeSupers <= 1) throw new Error('Tidak dapat menonaktifkan satu-satunya Super Administrator aktif.');
    }
  }
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { isActive: active } });
    if (!active) await tx.userSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
  });
  await audit(actor.id, active ? 'ADMIN_USER_ACTIVATED' : 'ADMIN_USER_DEACTIVATED', 'User', id);
  revalidatePath('/administration');
}

export async function createDepartmentAdminAction(fd: FormData) {
  const actor = await requireUser();
  if (!actor.permissionCodes.includes('department:manage') && !actor.roleCodes.includes('SUPER_ADMIN')) throw new Error('Tidak berwenang.');
  const p = z.object({ code: z.string().trim().min(2).max(20).regex(/^[A-Z0-9_-]+$/), name: z.string().trim().min(2).max(120) }).parse(Object.fromEntries(fd));
  const dept = await db.department.create({ data: p });
  await audit(actor.id, 'ADMIN_DEPARTMENT_CREATED', 'Department', dept.id, { code: dept.code });
  revalidatePath('/administration');
}

export async function updateUserRoleAdminAction(fd: FormData) {
  const actor = await requireUser();
  if (!actor.permissionCodes.includes('role:manage') && !actor.roleCodes.includes('SUPER_ADMIN')) throw new Error('Tidak berwenang.');
  const p = z.object({ userId: z.string().uuid(), roleId: z.string().uuid() }).parse(Object.fromEntries(fd));
  const [target, role] = await Promise.all([db.user.findUniqueOrThrow({ where: { id: p.userId }, include: { roles: { include: { role: true } } } }), db.role.findUniqueOrThrow({ where: { id: p.roleId }, include: { permissions: { include: { permission: true } } } })]);
  if (target.roles.some((r) => r.role.code === 'SUPER_ADMIN')) {
    const activeSupers = await db.user.count({ where: { isActive: true, deletedAt: null, roles: { some: { role: { code: 'SUPER_ADMIN' } } } } });
    if (activeSupers <= 1) throw new Error('Tidak dapat mengganti role satu-satunya Super Administrator aktif.');
    if (!actor.roleCodes.includes('SUPER_ADMIN')) throw new Error('Tidak dapat mengubah Super Administrator.');
  }
  if (['SUPER_ADMIN', 'ADMIN'].includes(role.code) && !actor.roleCodes.includes('SUPER_ADMIN')) throw new Error('Hanya Super Administrator dapat memberikan role administrator.');
  if (!actor.roleCodes.includes('SUPER_ADMIN') && role.permissions.some((rp) => !actor.permissionCodes.includes(rp.permission.code))) throw new Error('Role memiliki permission di luar kewenangan Anda.');
  await db.$transaction([db.userRole.deleteMany({ where: { userId: p.userId } }), db.userRole.create({ data: { userId: p.userId, roleId: p.roleId } }),
    db.userSession.updateMany({ where: { userId: p.userId, revokedAt: null }, data: { revokedAt: new Date() } })]);
  await audit(actor.id, 'ADMIN_USER_ROLE_CHANGED', 'User', p.userId, { role: role.code });
  revalidatePath('/administration');
}


export async function createRoleAdminAction(fd: FormData) {
  const actor = await requireUser();
  if (!actor.permissionCodes.includes('role:manage') && !actor.roleCodes.includes('SUPER_ADMIN')) throw new Error('Tidak berwenang.');
  const p = z.object({ code: z.string().trim().toUpperCase().min(2).max(40).regex(/^[A-Z0-9_]+$/), name: z.string().trim().min(2).max(100) }).parse(Object.fromEntries(fd));
  const role = await db.role.create({ data: { ...p, isSystem: false } });
  await audit(actor.id, 'ADMIN_ROLE_CREATED', 'Role', role.id, { code: role.code });
  revalidatePath('/administration');
}

export async function updateRolePermissionsAdminAction(fd: FormData) {
  const actor = await requireUser();
  if (!actor.permissionCodes.includes('role:manage') && !actor.roleCodes.includes('SUPER_ADMIN')) throw new Error('Tidak berwenang.');
  const roleId = z.string().uuid().parse(fd.get('roleId'));
  const permissionIds = [...new Set(fd.getAll('permissionIds').map((v) => z.string().uuid().parse(v)))];
  const role = await db.role.findUniqueOrThrow({ where: { id: roleId } });
  if (role.code === 'SUPER_ADMIN') throw new Error('Matriks permission Super Administrator dikunci untuk mencegah kehilangan akses pemulihan.');
  const selectedPermissions = await db.permission.findMany({ where: { id: { in: permissionIds } }, select: { code: true } });
  if (!actor.roleCodes.includes('SUPER_ADMIN') && selectedPermissions.some((permission) => !actor.permissionCodes.includes(permission.code))) throw new Error('Anda tidak dapat memberikan permission yang tidak dimiliki.');
  await db.$transaction(async (tx) => {
    await tx.rolePermission.deleteMany({ where: { roleId } });
    if (permissionIds.length) await tx.rolePermission.createMany({ data: permissionIds.map((permissionId) => ({ roleId, permissionId })), skipDuplicates: true });
    await tx.userSession.updateMany({ where: { user: { roles: { some: { roleId } } }, revokedAt: null }, data: { revokedAt: new Date() } });
  });
  await audit(actor.id, 'ADMIN_ROLE_PERMISSIONS_UPDATED', 'Role', roleId, { permissionCount: permissionIds.length });
  revalidatePath('/administration');
}


export async function revokeUserSessionsAdminAction(fd: FormData) {
  const actor = await requireUser();
  if (!actor.permissionCodes.includes('user:manage') && !actor.roleCodes.includes('SUPER_ADMIN')) throw new Error('Tidak berwenang.');
  const userId = z.string().uuid().parse(fd.get('userId'));
  const target = await db.user.findUniqueOrThrow({ where: { id: userId }, include: { roles: { include: { role: true } } } });
  if (target.roles.some((r) => r.role.code === 'SUPER_ADMIN') && !actor.roleCodes.includes('SUPER_ADMIN')) throw new Error('Hanya Super Administrator yang dapat mencabut sesi akun Super Administrator.');
  const result = await db.userSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  await audit(actor.id, 'ADMIN_SESSIONS_REVOKED', 'User', userId, { revokedCount: result.count });
  revalidatePath('/administration');
}


export async function createWorkflowConditionAdminAction(fd: FormData) {
  const actor = await requireUser();
  if (!actor.permissionCodes.includes('workflow:manage') && !actor.roleCodes.includes('SUPER_ADMIN')) throw new Error('Tidak berwenang.');
  const p = z.object({ stepId: z.string().uuid(), field: z.enum(['purpose','neededDate','estimatedCost']),
    operator: z.enum(['eq','neq','gt','gte','lt','lte','in','contains','exists']), value: z.string().max(500),
    action: z.enum(['SKIP','ROUTE']), targetOrder: z.string().optional(), priority: z.coerce.number().int().min(1).max(9999).default(100) }).parse(Object.fromEntries(fd));
  let value: unknown = p.value;
  if (p.operator !== 'exists') {
    try { value = JSON.parse(p.value); } catch { value = p.value; }
    if (value === null || (!['string','number','boolean'].includes(typeof value) && !(Array.isArray(value) && value.every((v) => ['string','number','boolean'].includes(typeof v))))) {
      throw new Error('Nilai kondisi harus berupa teks, angka, boolean, atau array JSON sederhana.');
    }
    if (p.operator === 'in' && !Array.isArray(value)) throw new Error('Operator IN membutuhkan nilai berupa array JSON.');
  } else value = true;
  const step = await db.workflowStep.findUniqueOrThrow({ where: { id: p.stepId }, include: { version: { include: { steps: { select: { order: true } } } } } });
  let targetOrder: number | null = null;
  if (p.action === 'ROUTE') {
    const parsedTargetOrder = z.coerce.number().int().positive().parse(p.targetOrder);
    if (parsedTargetOrder <= step.order || !step.version.steps.some((s) => s.order === parsedTargetOrder)) throw new Error('Target ROUTE harus merupakan tahap berikutnya yang tersedia dalam workflow yang sama.');
    targetOrder = parsedTargetOrder;
  }
  const condition = await db.workflowCondition.create({ data: { stepId: p.stepId, field: p.field, operator: p.operator,
    value: value as Prisma.InputJsonValue, action: p.action, targetOrder, priority: p.priority } });
  await audit(actor.id, 'WORKFLOW_CONDITION_CREATED', 'WorkflowCondition', condition.id, { stepId: p.stepId, action: p.action });
  revalidatePath('/administration');
}

export async function deleteWorkflowConditionAdminAction(fd: FormData) {
  const actor = await requireUser();
  if (!actor.permissionCodes.includes('workflow:manage') && !actor.roleCodes.includes('SUPER_ADMIN')) throw new Error('Tidak berwenang.');
  const id = z.string().uuid().parse(fd.get('conditionId'));
  const condition = await db.workflowCondition.delete({ where: { id } });
  await audit(actor.id, 'WORKFLOW_CONDITION_DELETED', 'WorkflowCondition', id, { stepId: condition.stepId });
  revalidatePath('/administration');
}


const updateRequestSchema = z.object({ requestId: z.string().uuid(), title: z.string().trim().min(3).max(200),
  description: z.string().max(5000).optional(), priority: z.enum(['LOW','NORMAL','HIGH','URGENT']),
  purpose: z.string().trim().min(2).max(4000), neededDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
  estimatedCost: z.string().regex(/^\d{1,12}(\.\d{1,2})?$/).optional().or(z.literal('')) });

export async function updateRequestAction(fd: FormData) {
  const user = await requireUser();
  if (!user.permissionCodes.includes('request:update:own')) throw new Error('Anda tidak memiliki izin mengubah pengajuan.');
  const p = updateRequestSchema.parse(Object.fromEntries(fd));
  await db.$transaction(async (tx) => {
    const request = await tx.request.findUniqueOrThrow({ where: { id: p.requestId } });
    if (request.requesterId !== user.id || !['DRAFT','REVISION_REQUIRED'].includes(request.status)) throw new Error('Pengajuan tidak dapat diubah pada status saat ini.');
    const locked = await tx.request.updateMany({ where: { id: request.id, requesterId: user.id, status: request.status, rowVersion: request.rowVersion },
      data: { title: p.title, description: p.description, priority: p.priority, rowVersion: { increment: 1 } } });
    if (locked.count !== 1) throw new Error('Pengajuan sedang diproses. Muat ulang halaman.');
    const values: Array<{ key: string; value: Prisma.InputJsonValue }> = [
      { key: 'purpose', value: p.purpose },
      ...(p.neededDate ? [{ key: 'neededDate', value: p.neededDate }] : []),
      ...(p.estimatedCost ? [{ key: 'estimatedCost', value: Number(p.estimatedCost) }] : []),
    ];
    for (const field of values) await tx.requestField.upsert({ where: { requestId_key: { requestId: request.id, key: field.key } },
      update: { value: field.value }, create: { requestId: request.id, key: field.key, value: field.value } });
    if (!p.neededDate) await tx.requestField.deleteMany({ where: { requestId: request.id, key: 'neededDate' } });
    if (!p.estimatedCost) await tx.requestField.deleteMany({ where: { requestId: request.id, key: 'estimatedCost' } });
  });
  await audit(user.id, 'REQUEST_UPDATED', 'Request', p.requestId);
  revalidatePath(`/requests/${p.requestId}`); revalidatePath('/requests');
}
