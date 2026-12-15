import { db } from '@/lib/db';
import { requirePermission } from '@/lib/auth';
import { createDepartmentAdminAction, createRoleAdminAction, createUserAdminAction, createWorkflowConditionAdminAction, deleteWorkflowConditionAdminAction, setUserStatusAdminAction, revokeUserSessionsAdminAction, updateRolePermissionsAdminAction, updateUserRoleAdminAction } from '../../actions';

export default async function Administration() {
  const user = await requirePermission('user:read');
  const [users, depts, workflows, overdue, people, roles, departments, sessions, permissions, auditLogs, workflowSteps] = await Promise.all([
    db.user.count({ where: { isActive: true, deletedAt: null } }),
    db.department.count({ where: { isActive: true } }),
    db.workflow.count({ where: { isActive: true } }),
    db.requestApproval.count({ where: { decision: 'PENDING', dueAt: { lt: new Date() } } }),
    db.user.findMany({ where: { deletedAt: null }, orderBy: { name: 'asc' }, take: 200,
      include: { roles: { include: { role: true } }, memberships: { include: { department: true } }, sessions: { where: { revokedAt: null, expiresAt: { gt: new Date() } }, select: { id: true } } } }),
    db.role.findMany({ orderBy: { name: 'asc' }, include: { permissions: { select: { permissionId: true } } } }),
    db.department.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
    db.userSession.count({ where: { revokedAt: null, expiresAt: { gt: new Date() } } }),
    db.permission.findMany({ orderBy: { code: 'asc' } }),
    user.permissionCodes.includes('audit:read') ? db.activityLog.findMany({ orderBy: { createdAt: 'desc' }, take: 50, include: { user: { select: { name: true, email: true } } } }) : Promise.resolve([]),
    user.permissionCodes.includes('workflow:manage') ? db.workflowStep.findMany({ where: { version: { isPublished: true } }, orderBy: [{ versionId: 'asc' }, { order: 'asc' }], take: 100, include: { version: { include: { workflow: true } }, conditions: { orderBy: [{ priority: 'asc' }, { id: 'asc' }] } } }) : Promise.resolve([]),
  ]);
  const canManageUsers = user.permissionCodes.includes('user:manage');
  const canManageDepartments = user.permissionCodes.includes('department:manage');
  const canManageRoles = user.permissionCodes.includes('role:manage');
  const assignableRoles = user.roleCodes.includes('SUPER_ADMIN') ? roles : roles.filter(r => !['SUPER_ADMIN','ADMIN'].includes(r.code) && r.permissions.every(rp => user.permissionCodes.includes(rp.permission.code)));
  return <>
    <h1>Administrasi Sistem</h1>
    <p className="page-subtitle">Kelola identitas, unit organisasi, hak akses, dan sesi aktif FlowCore.</p>
    <div className="grid">
      <div className="card stat"><span className="stat-kicker">Pengguna aktif</span><b>{users}</b><span className="stat-label">Akun aktif</span></div>
      <div className="card stat"><span className="stat-kicker">Unit organisasi</span><b>{depts}</b><span className="stat-label">Departemen aktif</span></div>
      <div className="card stat"><span className="stat-kicker">Workflow aktif</span><b>{workflows}</b><span className="stat-label">Proses tersedia</span></div>
      <div className="card stat"><span className="stat-kicker">Approval terlambat</span><b>{overdue}</b><span className="stat-label">Melewati SLA</span></div>
      <div className="card stat"><span className="stat-kicker">Sesi aktif</span><b>{sessions}</b><span className="stat-label">Dapat dicabut admin</span></div>
    </div>
    {canManageUsers && <section className="card">
      <h3>Buat pengguna baru</h3>
      <form action={createUserAdminAction} className="admin-form">
        <input name="name" placeholder="Nama lengkap" required minLength={2} />
        <input name="email" type="email" placeholder="Alamat email" required />
        <input name="password" type="password" placeholder="Password awal (minimal 12 karakter)" required minLength={12} />
        <select name="roleId" required defaultValue=""><option value="" disabled>Pilih role</option>{assignableRoles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
        <select name="departmentId" required defaultValue=""><option value="" disabled>Pilih unit kerja</option>{departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        <button type="submit">Tambah pengguna</button>
      </form>
    </section>}
    {canManageRoles && <section className="card">
      <h3>Buat role baru</h3>
      <form action={createRoleAdminAction} className="row admin-form-inline"><input name="code" placeholder="Kode role (mis. AUDITOR)" required pattern="[A-Za-z0-9_]+"/><input name="name" placeholder="Nama role" required/><button type="submit">Tambah role</button></form>
    </section>}
    {canManageDepartments && <section className="card">
      <h3>Tambah unit kerja</h3>
      <form action={createDepartmentAdminAction} className="row admin-form-inline">
        <input name="code" placeholder="Kode (mis. DATA)" required pattern="[A-Z0-9_-]+" />
        <input name="name" placeholder="Nama unit kerja" required />
        <button type="submit">Tambah unit</button>
      </form>
    </section>}
    <section className="card">
      <div className="section-head"><h3>Direktori pengguna</h3><span className="muted">Menampilkan maksimal 200 akun</span></div>
      <div className="wrap"><table><thead><tr><th>Nama</th><th>Email</th><th>Role</th><th>Unit kerja</th><th>Status</th>{canManageUsers && <th>Aksi</th>}</tr></thead><tbody>
        {people.map(p => <tr key={p.id}><td><b>{p.name}</b></td><td>{p.email}</td><td>{p.roles.map(r => r.role.name).join(', ') || '—'}</td><td>{p.memberships.map(m => m.department.name).join(', ') || '—'}</td><td><span className={`badge ${p.isActive ? 'success' : 'danger'}`}>{p.isActive ? 'Aktif' : 'Nonaktif'}</span></td>
          {canManageUsers && <td><div className="admin-actions">
            <form action={setUserStatusAdminAction}><input type="hidden" name="userId" value={p.id}/><input type="hidden" name="active" value={p.isActive ? 'false' : 'true'}/><button className={p.isActive ? 'bad' : 'sec'}>{p.isActive ? 'Nonaktifkan' : 'Aktifkan'}</button></form>
            {canManageRoles && <form action={updateUserRoleAdminAction}><input type="hidden" name="userId" value={p.id}/><select name="roleId" aria-label={`Ubah role ${p.name}`} defaultValue={p.roles[0]?.roleId ?? ''}>{assignableRoles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select><button className="sec">Simpan role</button></form>}
            {p.sessions.length > 0 && <form action={revokeUserSessionsAdminAction}><input type="hidden" name="userId" value={p.id}/><button className="warn">Cabut {p.sessions.length} sesi</button></form>}
          </div></td>}</tr>)}
      </tbody></table></div>
    </section>
    {user.permissionCodes.includes('workflow:manage') && <section className="card">
      <div className="section-head"><h3>Konfigurasi kondisi workflow</h3><span className="muted">Maksimal 100 tahap terpublikasi</span></div>
      {workflowSteps.map(step => <details key={step.id} className="role-permission"><summary><b>{step.version.workflow.name} · {step.name}</b><span className="muted">Tahap {step.order} · {step.conditions.length} kondisi</span></summary>
        <div className="workflow-condition-list">{step.conditions.map(condition => <div key={condition.id}><code>#{condition.priority} · {condition.field} {condition.operator} {JSON.stringify(condition.value)} → {condition.action}{condition.targetOrder ? ` ${condition.targetOrder}` : ''}</code><form action={deleteWorkflowConditionAdminAction}><input type="hidden" name="conditionId" value={condition.id}/><button className="bad">Hapus</button></form></div>)}</div>
        <form action={createWorkflowConditionAdminAction} className="admin-form"><input type="hidden" name="stepId" value={step.id}/>
          <select name="field" defaultValue="purpose"><option value="purpose">Tujuan pengajuan</option><option value="neededDate">Tanggal dibutuhkan</option><option value="estimatedCost">Estimasi biaya</option></select>
          <select name="operator" defaultValue="eq"><option value="eq">Sama dengan</option><option value="neq">Tidak sama dengan</option><option value="gt">Lebih besar</option><option value="gte">Lebih besar/sama</option><option value="lt">Lebih kecil</option><option value="lte">Lebih kecil/sama</option><option value="in">Termasuk daftar</option><option value="contains">Mengandung</option><option value="exists">Memiliki nilai</option></select>
          <input name="value" placeholder='Nilai (mis. 5000000 atau "urgent")' />
          <select name="action" defaultValue="SKIP"><option value="SKIP">Lewati tahap jika cocok</option><option value="ROUTE">Arahkan ke tahap</option></select>
          <input name="targetOrder" type="number" min={step.order + 1} placeholder="Nomor tahap tujuan (untuk ROUTE)" />
          <input name="priority" type="number" min="1" max="9999" defaultValue="100" placeholder="Urutan kondisi" />
          <button type="submit">Tambah kondisi</button>
        </form>
      </details>)}
    </section>}
    {canManageRoles && <section className="card">
      <div className="section-head"><h3>Matriks hak akses role</h3><span className="muted">Simpan untuk menerapkan permission pada login berikutnya</span></div>
      {roles.map(role => <details key={role.id} className="role-permission"><summary><b>{role.name}</b><span className="muted">{role.permissions.length} permission · {role.code}</span></summary>
        {role.code === 'SUPER_ADMIN' ? <p className="muted">Matriks Super Administrator dikunci untuk mencegah kehilangan akses pemulihan.</p> : <form action={updateRolePermissionsAdminAction} className="role-permission-form"><input type="hidden" name="roleId" value={role.id}/>
          <div className="permission-grid">{permissions.map(permission => <label key={permission.id}><input type="checkbox" name="permissionIds" value={permission.id} defaultChecked={role.permissions.some(rp => rp.permissionId === permission.id)}/><span><code>{permission.code}</code>{permission.name}</span></label>)}</div>
          <button type="submit">Simpan permission {role.name}</button>
        </form>}
      </details>)}
    </section>}
    {user.permissionCodes.includes('audit:read') && <section className="card"><div className="section-head"><h3>Audit trail terbaru</h3><span className="muted">50 aktivitas terakhir · hash integritas</span></div><div className="wrap"><table><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Entitas</th><th>Integritas</th></tr></thead><tbody>{auditLogs.map(log => <tr key={log.id}><td>{log.createdAt.toLocaleString('id-ID')}</td><td>{log.user?.name ?? 'System'}</td><td>{log.action}</td><td>{log.entityType} {log.entityId?.slice(0,8) ?? ''}</td><td><code>{log.integrityHash?.slice(0,16) ?? '—'}…</code></td></tr>)}</tbody></table></div><p className="muted">Hash dicatat per event untuk membantu pemeriksaan integritas. Ini bukan pengganti penyimpanan WORM atau kontrol database terpisah.</p></section>}
    <section className="card">
      <div className="section-head"><h3>Katalog permission</h3><span className="muted">{permissions.length} permission terdaftar</span></div>
      <div className="permission-grid">{permissions.map(p => <div key={p.id}><code>{p.code}</code><span>{p.name}</span></div>)}</div>
      <p className="muted">Permission diterapkan pada sesi pengguna dan diperiksa di server. Perubahan role akan mencabut sesi lama agar hak akses terbaru diterapkan saat login kembali.</p>
    </section>
  </>;
}
