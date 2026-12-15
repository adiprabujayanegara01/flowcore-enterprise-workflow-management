import Link from 'next/link';
import { db } from '@/lib/db';
import { requirePermission } from '@/lib/auth';
import { canAct, isSuper } from '@/lib/scope';
import { decideAction } from '../../actions';

export default async function Approvals() {
  const u = await requirePermission('approval:read:assigned');
  const pending = await db.requestApproval.findMany({
    where: { decision: 'PENDING', request: { status: 'PENDING_APPROVAL', requesterId: { not: u.id } },
      ...(isSuper(u) ? {} : { OR: [{ approverId: u.id }, { approverId: null, step: { approverRoleCode: { in: u.roleCodes } } }] }) },
    include: { step: true, request: { include: { requester: true, department: true } } }, orderBy: { createdAt: 'asc' } });
  const list = pending.filter((a) => a.approverId === u.id || (!a.approverId && canAct(u, a.step.approverRoleCode, a.request.departmentId)));
  return (
    <>
      <h1>Pusat Persetujuan</h1>
      {list.length === 0 && <div className="card"><p className="muted">Tidak ada pengajuan yang menunggu Anda.</p></div>}
      {list.map((a) => (
        <div className="card" key={a.id}>
          <h3><Link href={`/requests/${a.requestId}`}>{a.request.number}</Link> — {a.request.title}</h3>
          <p className="muted">{a.request.requester.name} · {a.request.department.name} · Tahap: {a.step.name}
            {a.dueAt && <> · Batas: {a.dueAt.toLocaleString('id-ID')}</>}</p>
          <form action={decideAction} className="col">
            <input type="hidden" name="approvalId" value={a.id} />
            <textarea name="note" placeholder="Catatan (wajib untuk tolak / revisi)" rows={2} />
            <div className="row">
              <button name="decision" value="APPROVED">Setujui</button>
              <button name="decision" value="REVISION_REQUESTED" className="warn">Minta revisi</button>
              <button name="decision" value="REJECTED" className="bad">Tolak</button>
            </div>
          </form>
        </div>
      ))}
    </>
  );
}
