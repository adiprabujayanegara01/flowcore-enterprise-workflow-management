import Link from 'next/link';
import type { ReactNode } from 'react';
import { requireUser } from '@/lib/auth';
import { logoutAction } from '../actions';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const u = await requireUser();
  const canApprove = u.permissionCodes.includes('approval:read:assigned') || u.roleCodes.includes('SUPER_ADMIN');
  const isAdmin = u.permissionCodes.includes('user:read') || u.roleCodes.includes('SUPER_ADMIN');
  const canReadRequests = ['request:read:own','request:read:department','request:read:all','approval:read:assigned'].some(p => u.permissionCodes.includes(p)) || u.roleCodes.includes('SUPER_ADMIN');
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link href="/dashboard" className="brand"><span className="brand-mark">F</span><span>FlowCore<small>WORKFLOW PLATFORM</small></span></Link>
        <div className="nav-caption">WORKSPACE</div>
        <Link className="nav-link" href="/dashboard">▦ <span>Dashboard</span></Link>
        {canReadRequests && <Link className="nav-link" href="/requests">▤ <span>Pengajuan</span></Link>}
        {u.permissionCodes.includes('workflow:read') && <Link className="nav-link" href="/workflows">⌘ <span>Katalog Workflow</span></Link>}
        {u.permissionCodes.includes('notification:read') && <Link className="nav-link" href="/notifications">♧ <span>Notifikasi</span></Link>}
        {u.permissionCodes.includes('report:read') && <Link className="nav-link" href="/reports">▥ <span>Laporan</span></Link>}
        {canApprove && <Link className="nav-link" href="/approvals">✓ <span>Pusat Persetujuan</span></Link>}
        <div className="nav-caption">ADMINISTRATION</div>
        {isAdmin ? <Link className="nav-link" href="/administration">⚙ <span>Administrasi</span></Link> : <div className="nav-note">Ruang kerja pribadi Anda. Akses data mengikuti peran dan unit kerja.</div>}
        <div className="sidebar-bottom"><div className="avatar">{u.name.split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase()}</div><div className="user-meta"><b>{u.name}</b><span>{u.roleCodes.join(' · ')}</span></div><form action={logoutAction}><button className="logout-button" aria-label="Keluar" title="Keluar">↗</button></form></div>
      </aside>
      <div className="main-shell"><header className="topbar"><div><span className="eyebrow">ENTERPRISE WORKSPACE</span><b>Operations Center</b></div><div className="topbar-right"><span className="live-dot"/> Demo environment <span className="topbar-divider"/>{u.email}</div></header><main className="content">{children}</main></div>
    </div>
  );
}
