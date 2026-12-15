import Link from 'next/link';
import { db } from '@/lib/db';
import { requirePermission } from '@/lib/auth';
import { markAllNotificationsReadAction, markNotificationReadAction } from '../../actions';

export default async function Notifications() {
  const user = await requirePermission('notification:read');
  const [items, unread] = await Promise.all([
    db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 100 }),
    db.notification.count({ where: { userId: user.id, readAt: null } }),
  ]);
  return <>
    <div className="section-head"><div><h1>Pusat Notifikasi</h1><p className="page-subtitle">Pemberitahuan aktivitas, persetujuan, dan perubahan pengajuan.</p></div>
      {unread > 0 && <form action={markAllNotificationsReadAction}><button className="sec">Tandai semua dibaca ({unread})</button></form>}
    </div>
    {items.length === 0 ? <div className="card empty-state"><b>Belum ada notifikasi</b>Notifikasi workflow akan muncul di halaman ini.</div> :
      <div className="card">{items.map((item) => <div key={item.id} className="notification-row" style={{ opacity: item.readAt ? .68 : 1 }}>
        <div className="notification-dot" style={{ background: item.readAt ? '#cbd5e1' : '#3267e8' }} />
        <div style={{ flex: 1, minWidth: 0 }}><div className="row"><b>{item.title}</b>{!item.readAt && <span className="badge warning">Baru</span>}</div>
          {item.body && <p className="muted" style={{ margin: '5px 0' }}>{item.body}</p>}<span className="muted">{item.createdAt.toLocaleString('id-ID')}</span>
          {item.link && <div style={{ marginTop: 7 }}><Link href={item.link}>Buka detail →</Link></div>}
        </div>
        {!item.readAt && <form action={markNotificationReadAction}><input type="hidden" name="notificationId" value={item.id}/><button className="sec">Tandai dibaca</button></form>}
      </div>)}</div>}
  </>;
}
