import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requirePermission } from '@/lib/auth';
import { requestScope } from '@/lib/scope';
function cell(value: unknown) { let s=String(value??''); if(/^[\s]*[=+\-@]/.test(s)) s="'"+s; return `"${s.replace(/"/g,'""')}"`; }
export async function GET(req: NextRequest) {
  const user=await requirePermission('report:export'), fromValue=req.nextUrl.searchParams.get('from'), toValue=req.nextUrl.searchParams.get('to');
  const valid=(v:string|null)=>!!v&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(new Date(`${v}T00:00:00`).getTime());
  if((fromValue&&!valid(fromValue))||(toValue&&!valid(toValue))) return NextResponse.json({error:'Format tanggal harus YYYY-MM-DD.'},{status:400});
  const from=fromValue?new Date(`${fromValue}T00:00:00`):undefined, to=toValue?new Date(`${toValue}T23:59:59.999`):undefined;
  if(from&&to&&from>to) return NextResponse.json({error:'Tanggal awal tidak boleh melewati tanggal akhir.'},{status:400});
  const rows=await db.request.findMany({where:{AND:[requestScope(user),...(from||to?[{createdAt:{...(from?{gte:from}:{}),...(to?{lte:to}:{})}}]:[])]},
    orderBy:{createdAt:'desc'},take:5000,include:{requester:true,department:true}});
  const data=[['Nomor Pengajuan','Judul','Kategori','Pemohon','Unit','Prioritas','Status','Tanggal Dibuat','Tanggal Dikirim','Tanggal Selesai'],
    ...rows.map(r=>[r.number,r.title,r.category,r.requester.name,r.department.name,r.priority,r.status,r.createdAt.toISOString(),r.submittedAt?.toISOString()??'',r.completedAt?.toISOString()??''])];
  const csv='\uFEFF'+data.map(row=>row.map(cell).join(',')).join('\r\n');
  return new NextResponse(csv,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="flowcore-report-${new Date().toISOString().slice(0,10)}.csv"`,'Cache-Control':'no-store'}});
}
