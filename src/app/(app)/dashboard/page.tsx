import Link from 'next/link';
import { db } from '@/lib/db';
import { requirePermission } from '@/lib/auth';
import { requestScope } from '@/lib/scope';

const statusLabels: Record<string, string> = {
  DRAFT: 'Draft', SUBMITTED: 'Dikirim', UNDER_REVIEW: 'Ditinjau', PENDING_APPROVAL: 'Menunggu persetujuan',
  REVISION_REQUIRED: 'Perlu revisi', APPROVED: 'Disetujui', REJECTED: 'Ditolak', CANCELLED: 'Dibatalkan', COMPLETED: 'Selesai',
};
const statusTone = (s: string) => ['COMPLETED', 'APPROVED'].includes(s) ? 'success' : ['PENDING_APPROVAL', 'UNDER_REVIEW', 'SUBMITTED'].includes(s) ? 'warning' : ['REJECTED'].includes(s) ? 'danger' : '';

export default async function Dashboard() {
  const u = await requirePermission('dashboard:read');
  const where = requestScope(u);
  const [groups, total, recent, departmentGroups, notifications] = await Promise.all([
    db.request.groupBy({ by: ['status'], where, _count: { _all: true } }),
    db.request.count({ where }),
    db.request.findMany({ where, orderBy: { createdAt: 'desc' }, take: 7, include: { requester: true, department: true } }),
    db.request.groupBy({ by: ['departmentId'], where, _count: { _all: true } }),
    db.notification.findMany({ where: { userId: u.id }, orderBy: { createdAt: 'desc' }, take: 4 }),
  ]);
  const count = (s: string) => groups.find((g) => g.status === s)?._count._all ?? 0;
  const completed = await db.request.findMany({ where: { AND: [where, { status: 'COMPLETED', submittedAt: { not: null }, completedAt: { not: null } }] }, select: { submittedAt: true, completedAt: true }, take: 500 });
  const avgHours = completed.length ? completed.reduce((sum, r) => sum + (r.completedAt!.getTime() - r.submittedAt!.getTime()), 0) / completed.length / 3_600_000 : null;
  const deptIds = departmentGroups.map((d) => d.departmentId);
  const deptNames = await db.department.findMany({ where: { id: { in: deptIds } }, select: { id: true, name: true } });
  const maxDept = Math.max(1, ...departmentGroups.map((d) => d._count._all));
  const isAdmin = u.permissionCodes.includes('audit:read') || u.roleCodes.includes('SUPER_ADMIN');
  const logs = isAdmin ? await db.activityLog.findMany({ orderBy: { createdAt: 'desc' }, take: 6, include: { user: true } }) : [];
  const cards = [
    { label: 'Total pengajuan', value: total, hint: 'Dalam lingkup akses Anda', tone: 'blue' },
    { label: 'Menunggu persetujuan', value: count('PENDING_APPROVAL'), hint: 'Membutuhkan tindak lanjut', tone: 'amber' },
    { label: 'Selesai', value: count('COMPLETED'), hint: 'Proses telah dituntaskan', tone: 'green' },
    { label: 'Perlu revisi', value: count('REVISION_REQUIRED'), hint: 'Menunggu perbaikan pemohon', tone: 'red' },
  ];
  return <>
    <div className="section-head"><div><span className="eyebrow muted">RINGKASAN AKTIVITAS</span><h1>Dashboard</h1><p className="page-subtitle">Pantau pengajuan, proses persetujuan, dan aktivitas workflow Anda.</p></div><Link href="/requests/new"><button>＋ Buat pengajuan</button></Link></div>
    <div className="grid">{cards.map((c) => <div className="card stat" key={c.label}><span className="stat-kicker">{c.label}</span><b>{c.value.toLocaleString('id-ID')}</b><span className="stat-label">{c.hint}</span></div>)}</div>
    <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1.55fr) minmax(260px,1fr)' }}>
      <section className="card"><div className="section-head"><h3>Distribusi status pengajuan</h3><span className="muted">Total {total}</span></div>
        {groups.length === 0 ? <div className="empty-state"><b>Belum ada data pengajuan</b>Data akan muncul setelah pengajuan dibuat.</div> : groups.sort((a,b) => b._count._all - a._count._all).map((g) => <div key={g.status} style={{ margin: '13px 0' }}><div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}><span>{statusLabels[g.status] ?? g.status}</span><b>{g._count._all}</b></div><div className="progress-track"><div className="progress-fill" style={{ width: `${Math.max(2, g._count._all / Math.max(total,1) * 100)}%` }}/></div></div>)}
      </section>
      <section className="card"><div className="section-head"><h3>Ringkasan kinerja</h3></div><div style={{ marginBottom: 20 }}><span className="muted">Rata-rata waktu penyelesaian</span><div style={{ font: '800 28px Manrope', marginTop: 5 }}>{avgHours === null ? '—' : `${avgHours.toFixed(1)} jam`}</div><span className="muted">Berdasarkan {completed.length} pengajuan selesai</span></div><div style={{ borderTop: '1px solid var(--border)', paddingTop: 15 }}><span className="muted">Tingkat penyelesaian</span><div style={{ font: '800 22px Manrope', marginTop: 5 }}>{total ? `${Math.round(count('COMPLETED') / total * 100)}%` : '—'}</div><span className="muted">Pengajuan berstatus selesai</span></div></section>
    </div>
    <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1.5fr) minmax(260px,1fr)' }}>
      <section className="card"><div className="section-head"><h3>Pengajuan terbaru</h3><Link href="/requests">Lihat semua →</Link></div>
        {recent.length === 0 ? <div className="empty-state"><b>Belum ada pengajuan</b>Mulai dengan membuat pengajuan pertama.</div> : <div className="wrap"><table><thead><tr><th>Nomor & judul</th><th>Unit</th><th>Status</th><th>Tanggal</th></tr></thead><tbody>{recent.map((r) => <tr key={r.id}><td><Link href={`/requests/${r.id}`}><b>{r.number}</b></Link><div className="muted">{r.title}</div></td><td>{r.department.name}</td><td><span className={`badge ${statusTone(r.status)}`}>{statusLabels[r.status] ?? r.status}</span></td><td>{r.createdAt.toLocaleDateString('id-ID')}</td></tr>)}</tbody></table></div>}
      </section>
      <section className="card"><div className="section-head"><h3>Pengajuan per unit</h3></div>{departmentGroups.length === 0 ? <p className="muted">Belum ada data.</p> : departmentGroups.sort((a,b) => b._count._all - a._count._all).map((d) => <div key={d.departmentId} style={{ margin: '14px 0' }}><div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}><span>{deptNames.find((x) => x.id === d.departmentId)?.name ?? 'Unit'}</span><b>{d._count._all}</b></div><div className="progress-track"><div className="progress-fill" style={{ width: `${d._count._all / maxDept * 100}%` }}/></div></div>)}</section>
    </div>
    <div className="grid" style={{ gridTemplateColumns: isAdmin ? '1fr 1fr' : '1fr' }}>
      <section className="card"><div className="section-head"><h3>Notifikasi terbaru</h3></div>{notifications.length === 0 ? <p className="muted">Tidak ada notifikasi baru.</p> : <ul>{notifications.map((n) => <li key={n.id} style={{ margin: '10px 0' }}><b>{n.title}</b><div className="muted">{n.body} · {n.createdAt.toLocaleString('id-ID')}</div></li>)}</ul>}</section>
      {isAdmin && <section className="card"><div className="section-head"><h3>Aktivitas sistem</h3></div>{logs.length === 0 ? <p className="muted">Belum ada aktivitas.</p> : <ul>{logs.map((l) => <li key={l.id} style={{ margin: '10px 0' }}><b>{l.action}</b><div className="muted">{l.user?.name ?? 'Sistem'} · {l.createdAt.toLocaleString('id-ID')}</div></li>)}</ul>}</section>}
    </div>
  </>;
}
