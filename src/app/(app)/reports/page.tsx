import Link from 'next/link';
import { db } from '@/lib/db';
import { requirePermission } from '@/lib/auth';
import { requestScope } from '@/lib/scope';
type Search = { from?: string; to?: string };
const labels: Record<string,string> = { DRAFT:'Draft', SUBMITTED:'Dikirim', UNDER_REVIEW:'Ditinjau', PENDING_APPROVAL:'Menunggu persetujuan', REVISION_REQUIRED:'Perlu revisi', APPROVED:'Disetujui', REJECTED:'Ditolak', CANCELLED:'Dibatalkan', COMPLETED:'Selesai' };

export default async function Reports({ searchParams }: { searchParams: Search }) {
  const user = await requirePermission('report:read');
  const parseDate = (value?: string, end = false) => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
    const parsed = new Date(`${value}T${end ? '23:59:59.999' : '00:00:00'}`);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  };
  const from = parseDate(searchParams.from);
  const to = parseDate(searchParams.to, true);
  const scope = requestScope(user);
  const where = { AND: [scope, ...(from || to ? [{ createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }] : [])] };
  const [total, groups, rows, completed] = await Promise.all([
    db.request.count({ where }), db.request.groupBy({ by: ['status'], where, _count: { _all: true } }),
    db.request.findMany({ where, orderBy: { createdAt: 'desc' }, take: 100, include: { department: true, requester: true } }),
    db.request.findMany({ where: { AND: [where, { status: 'COMPLETED', submittedAt: { not: null }, completedAt: { not: null } }] }, select: { submittedAt: true, completedAt: true }, take: 1000 }),
  ]);
  const done = groups.find(g => g.status === 'COMPLETED')?._count._all ?? 0;
  const pending = groups.filter(g => ['PENDING_APPROVAL','SUBMITTED','UNDER_REVIEW'].includes(g.status)).reduce((n,g)=>n+g._count._all,0);
  const avg = completed.length ? completed.reduce((n,r)=>n+(r.completedAt!.getTime()-r.submittedAt!.getTime()),0)/completed.length/3600000 : null;
  const qs = new URLSearchParams(); if(searchParams.from) qs.set('from',searchParams.from); if(searchParams.to) qs.set('to',searchParams.to);
  return <>
    <div className="section-head"><div><h1>Laporan & Analitik</h1><p className="page-subtitle">Ringkasan operasional berdasarkan data pengajuan dalam lingkup akses Anda.</p></div>
      {user.permissionCodes.includes('report:export') && <a href={`/api/reports/export${qs.toString()?`?${qs.toString()}`:''}`}><button>Unduh CSV</button></a>}
    </div>
    <form className="card filter-row" method="get"><label>Dari tanggal<input type="date" name="from" defaultValue={searchParams.from??''}/></label>
      <label>Sampai tanggal<input type="date" name="to" defaultValue={searchParams.to??''}/></label><button type="submit">Terapkan filter</button><Link href="/reports">Reset</Link></form>
    <div className="grid">
      <div className="card stat"><span className="stat-kicker">Total pengajuan</span><b>{total}</b><span className="stat-label">Sesuai filter dan akses</span></div>
      <div className="card stat"><span className="stat-kicker">Menunggu proses</span><b>{pending}</b><span className="stat-label">Belum selesai diproses</span></div>
      <div className="card stat"><span className="stat-kicker">Selesai</span><b>{done}</b><span className="stat-label">Pengajuan tuntas</span></div>
      <div className="card stat"><span className="stat-kicker">Rata-rata penyelesaian</span><b>{avg===null?'—':`${avg.toFixed(1)} jam`}</b><span className="stat-label">Berdasarkan {completed.length} data selesai</span></div>
    </div>
    <div className="grid" style={{gridTemplateColumns:'minmax(260px,.8fr) minmax(0,1.5fr)'}}>
      <section className="card"><h3>Distribusi status</h3>{groups.length===0?<p className="muted">Tidak ada data pada periode ini.</p>:groups.map(g=><div key={g.status} style={{margin:'13px 0'}}>
        <div className="row" style={{justifyContent:'space-between',marginBottom:6}}><span>{labels[g.status]??g.status}</span><b>{g._count._all}</b></div>
        <div className="progress-track"><div className="progress-fill" style={{width:`${Math.max(2,g._count._all/Math.max(total,1)*100)}%`}}/></div></div>)}</section>
      <section className="card"><div className="section-head"><h3>Rincian pengajuan</h3><span className="muted">Maksimal 100 baris terbaru</span></div>
        {rows.length===0?<p className="muted">Tidak ada pengajuan.</p>:<div className="wrap"><table><thead><tr><th>Nomor</th><th>Judul</th><th>Unit</th><th>Status</th><th>Tanggal</th></tr></thead><tbody>
          {rows.map(r=><tr key={r.id}><td><Link href={`/requests/${r.id}`}>{r.number}</Link></td><td>{r.title}</td><td>{r.department.name}</td><td>{labels[r.status]??r.status}</td><td>{r.createdAt.toLocaleDateString('id-ID')}</td></tr>)}
        </tbody></table></div>}</section>
    </div>
    <p className="muted">Ekspor mengikuti filter tanggal dan pembatasan akses. Rincian layar dibatasi 100 data terbaru.</p>
  </>;
}
