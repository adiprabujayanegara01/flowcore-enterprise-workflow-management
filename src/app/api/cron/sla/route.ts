import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
export const runtime = 'nodejs';
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const now = new Date();
  await db.loginAttempt.deleteMany({ where: { updatedAt: { lt: new Date(now.getTime() - 30 * 24 * 60 * 60_000) } } });
  const overdue = await db.requestApproval.findMany({ where: { decision: 'PENDING', dueAt: { lt: now }, request: { status: 'PENDING_APPROVAL' } },
    include: { request: { include: { department: true } }, step: true, approver: true }, take: 500 });
  let created = 0;
  for (const item of overdue) {
    const result = await db.$transaction(async (tx) => {
      const existing = await tx.slaEscalation.findUnique({ where: { approvalId_level: { approvalId: item.id, level: 1 } } });
      if (existing) return false;
      await tx.slaEscalation.create({ data: { approvalId: item.id, level: 1 } });
      const recipients = new Set<string>();
      if (item.approverId) recipients.add(item.approverId);
      const managers = await tx.user.findMany({ where: { isActive: true, deletedAt: null,
        roles: { some: { role: { code: 'DEPT_MANAGER' } } }, memberships: { some: { departmentId: item.request.departmentId } } }, select: { id: true } });
      managers.forEach((m) => recipients.add(m.id));
      await tx.notification.createMany({ data: [...recipients].map((userId) => ({ userId, type: 'SLA_ESCALATION',
        title: `Eskalasi SLA: ${item.request.number}`, body: `Tahap ${item.step.name} telah melewati tenggat. Mohon tindak lanjut.`, link: `/requests/${item.requestId}` })) });
      return true;
    }).catch(() => false);
    if (result) created++;
  }
  await audit(null, 'SLA_ESCALATION_RUN', 'System', undefined, { overdueFound: overdue.length, notificationsCreated: created });
  return NextResponse.json({ overdueFound: overdue.length, notificationsCreated: created, checkedAt: now.toISOString() });
}
