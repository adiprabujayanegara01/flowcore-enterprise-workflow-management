import { db } from '@/lib/db';
import { requirePermission } from '@/lib/auth';
import { createRequestAction } from '../../../actions';

export default async function NewRequest() {
  const user = await requirePermission('request:create');
  const departments = await db.department.findMany({ where: { id: { in: user.deptIds }, isActive: true }, orderBy: { name: 'asc' } });
  const workflows = await db.workflow.findMany({ where: { isActive: true, OR: [{ departmentId: null }, { departmentId: { in: user.deptIds } }], versions: { some: { isPublished: true } } }, orderBy: { name: 'asc' }, include: { department: true } });
  return (
    <>
      <h1>Pengajuan baru</h1>
      <div className="card">
        <form action={createRequestAction} className="col">
          <select name="departmentId" required defaultValue={departments[0]?.id ?? ''}>{departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          <select name="workflowId" required>{workflows.map((w) => <option key={w.id} value={w.id}>{w.name} — {w.department?.name ?? 'Lintas unit'}</option>)}</select>
          <input name="title" placeholder="Judul pengajuan" required minLength={3} maxLength={200} />
          <textarea name="description" placeholder="Deskripsi singkat" rows={3} maxLength={5000} />
          <label className="field-label">Tujuan pengajuan<textarea name="purpose" placeholder="Jelaskan tujuan dan latar belakang pengajuan" rows={4} maxLength={4000} required /></label>
          <label className="field-label">Tanggal dibutuhkan<input type="date" name="neededDate" /></label>
          <label className="field-label">Estimasi biaya<input type="number" name="estimatedCost" min="0" step="1000" placeholder="Contoh: 2500000" /></label>
          <select name="priority" defaultValue="NORMAL">
            <option value="LOW">Low</option><option value="NORMAL">Normal</option>
            <option value="HIGH">High</option><option value="URGENT">Urgent</option>
          </select>
          <div className="row">
            <button name="intent" value="draft" className="sec">Simpan draft</button>
            {user.permissionCodes.includes('request:update:own') && <button name="intent" value="submit">Kirim</button>}
          </div>
        </form>
      </div>
    </>
  );
}
