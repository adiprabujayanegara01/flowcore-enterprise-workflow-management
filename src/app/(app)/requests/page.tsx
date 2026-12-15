import Link from 'next/link';
import { db } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { requestScope } from '@/lib/scope';

export default async function Requests() {
  const u = await requireUser();
  const list = await db.request.findMany({ where: requestScope(u), orderBy: { createdAt: 'desc' }, take: 50, include: { requester: true } });
  return (
    <>
      <div className="row"><h1 style={{ marginRight: 'auto' }}>Pengajuan</h1>{u.permissionCodes.includes('request:create') && <Link href="/requests/new"><button>+ Pengajuan baru</button></Link>}</div>
      <div className="card wrap">
        {list.length === 0 ? <p className="muted">Belum ada pengajuan.</p> :
          <table><thead><tr><th>Nomor</th><th>Judul</th><th>Status</th><th>Prioritas</th><th>Pemohon</th><th>Dibuat</th></tr></thead>
            <tbody>{list.map((r) => <tr key={r.id}>
              <td><Link href={`/requests/${r.id}`}>{r.number}</Link></td><td>{r.title}</td>
              <td><span className="badge">{r.status}</span></td><td>{r.priority}</td>
              <td>{r.requester.name}</td><td>{r.createdAt.toLocaleDateString('id-ID')}</td></tr>)}</tbody></table>}
      </div>
    </>
  );
}
