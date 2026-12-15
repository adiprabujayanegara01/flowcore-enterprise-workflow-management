import { db } from '@/lib/db';
import { requirePermission } from '@/lib/auth';
export default async function Workflows() {
 const user=await requirePermission('workflow:read');
 const items=await db.workflow.findMany({where:{isActive:true,OR:[{departmentId:null},{departmentId:{in:user.deptIds}}]},orderBy:{name:'asc'},
 include:{department:true,versions:{where:{isPublished:true},orderBy:{version:'desc'},take:1,include:{steps:{orderBy:{order:'asc'}}}}}});
 return <><h1>Katalog Workflow</h1><p className="page-subtitle">Proses bisnis tersedia bagi unit kerja Anda dan tahapan persetujuannya.</p>
 <div className="grid" style={{gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))'}}>{items.map(w=>{const v=w.versions[0];return <section className="card" key={w.id}>
 <div className="row" style={{justifyContent:'space-between'}}><span className="badge">{w.code}</span><span className="muted">v{v?.version??'—'}</span></div>
 <h3 style={{marginTop:13}}>{w.name}</h3><p className="muted">{w.description}</p><div className="muted">Kategori: {w.category} · Unit: {w.department?.name??'Lintas unit'}</div>
 <div style={{marginTop:18}}><b style={{fontSize:11}}>TAHAPAN PROSES</b>{!v?.steps.length?<p className="muted">Belum ada tahapan terpublikasi.</p>:
 <ol className="workflow-steps">{v.steps.map(st=><li key={st.id}><b>{st.name}</b><span>{st.approverRoleCode??'Penugasan khusus'} · SLA {st.deadlineHours??'—'} jam</span></li>)}</ol>}</div>
 </section>})}</div>{!items.length&&<div className="card empty-state"><b>Belum ada workflow</b>Hubungi administrator untuk mengaktifkan workflow.</div>}</>;
}
