import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { requestScope } from '@/lib/scope';
import { addCommentAction, cancelAction, submitAction, updateRequestAction } from '../../../actions';

export default async function RequestDetail({ params }: { params: { id: string } }) {
  const u = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  // Scope selalu diterapkan: mengetahui UUID tidak cukup untuk membuka data.
  const r = await db.request.findFirst({ where: { AND: [{ id: params.id }, requestScope(u)] },
    include: { requester: true, department: true, fields: true, attachments: { where: { deletedAt: null }, orderBy: { createdAt: 'desc' } }, approvals: { orderBy: { createdAt: 'asc' }, include: { step: true, approver: true } }, comments: { orderBy: { createdAt: 'asc' }, include: { author: true } } } });
  if (!r) notFound();
  const own = r.requesterId === u.id;
  return (
    <>
      <h1>{r.number} — {r.title}</h1>
      <div className="card">
        <p><span className="badge">{r.status}</span> · Prioritas {r.priority} · {r.department.name} · {r.requester.name}</p>
        <p>{r.description || <span className="muted">Tanpa deskripsi</span>}</p>
        {r.fields.length > 0 && <div className="request-field-grid">{r.fields.map(field => <div key={field.id}><span>{field.key === 'purpose' ? 'Tujuan pengajuan' : field.key === 'neededDate' ? 'Tanggal dibutuhkan' : field.key === 'estimatedCost' ? 'Estimasi biaya' : field.key}</span><b>{typeof field.value === 'string' ? field.value : typeof field.value === 'number' ? field.value.toLocaleString('id-ID') : JSON.stringify(field.value)}</b></div>)}</div>}
        <div className="row">
          {own && u.permissionCodes.includes('request:update:own') && ['DRAFT', 'REVISION_REQUIRED'].includes(r.status) &&
            <form action={submitAction}><input type="hidden" name="requestId" value={r.id} /><button>Kirim{r.status === 'REVISION_REQUIRED' ? ' ulang' : ''}</button></form>}
          {own && u.permissionCodes.includes('request:cancel:own') && ['DRAFT', 'REVISION_REQUIRED', 'PENDING_APPROVAL'].includes(r.status) &&
            <form action={cancelAction}><input type="hidden" name="requestId" value={r.id} /><button className="bad">Batalkan</button></form>}
        </div>
      </div>


      {own && u.permissionCodes.includes('request:update:own') && ['DRAFT','REVISION_REQUIRED'].includes(r.status) && <section className="card">
        <h3>Perbarui pengajuan</h3>
        <form action={updateRequestAction} className="col" style={{maxWidth:'none'}}>
          <input type="hidden" name="requestId" value={r.id}/>
          <label className="field-label">Judul<input name="title" required minLength={3} maxLength={200} defaultValue={r.title}/></label>
          <label className="field-label">Deskripsi<textarea name="description" rows={3} maxLength={5000} defaultValue={r.description ?? ''}/></label>
          <label className="field-label">Prioritas<select name="priority" defaultValue={r.priority}><option value="LOW">Low</option><option value="NORMAL">Normal</option><option value="HIGH">High</option><option value="URGENT">Urgent</option></select></label>
          <label className="field-label">Tujuan pengajuan<textarea name="purpose" required minLength={2} maxLength={4000} defaultValue={String(r.fields.find(f => f.key === 'purpose')?.value ?? '')}/></label>
          <label className="field-label">Tanggal dibutuhkan<input type="date" name="neededDate" defaultValue={String(r.fields.find(f => f.key === 'neededDate')?.value ?? '')}/></label>
          <label className="field-label">Estimasi biaya<input type="number" name="estimatedCost" min="0" step="1000" defaultValue={String(r.fields.find(f => f.key === 'estimatedCost')?.value ?? '')}/></label>
          <button type="submit">Simpan perubahan</button>
        </form>
      </section>}
      <div className="card">
        <div className="section-head"><h3>Dokumen pendukung</h3><span className="muted">PDF, DOCX, XLSX, PNG, JPG · maks. 10 MB</span></div>
        {u.permissionCodes.includes('document:upload') && <form action={`/api/requests/${r.id}/files`} method="post" encType="multipart/form-data" className="row">
          <input type="file" name="file" required accept=".pdf,.docx,.xlsx,.png,.jpg,.jpeg" />
          <input type="text" name="category" placeholder="Kategori dokumen (opsional)" />
          <button type="submit">Unggah dokumen</button>
        </form>}
        {r.attachments.length === 0 ? <p className="muted">Belum ada dokumen terlampir.</p> : <div className="attachment-list">
          {r.attachments.map(file => <div key={file.id}><div><b>{file.originalName}</b><span className="muted">{file.mimeType} · {(file.sizeBytes / 1024).toFixed(0)} KB · {file.createdAt.toLocaleString('id-ID')}</span></div><a href={`/api/files/${file.id}`}>Unduh dokumen</a></div>)}
        </div>}
      </div>
      <div className="card">
        <div className="section-head"><h3>Diskusi dan catatan pengajuan</h3><span className="muted">{r.comments.length} komentar</span></div>
        {r.comments.length === 0 ? <p className="muted">Belum ada diskusi. Gunakan kolom di bawah untuk memberi konteks atau menanggapi pemeriksaan.</p> :
          <div className="col" style={{ maxWidth: 'none' }}>{r.comments.map((c) => <div key={c.id} style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
            <div className="row"><b>{c.author.name}</b><span className="muted">{c.createdAt.toLocaleString('id-ID')}</span></div>
            <p style={{ whiteSpace: 'pre-wrap', margin: '7px 0 0' }}>{c.body}</p>
          </div>)}</div>}
        {u.permissionCodes.includes('request:comment') && <form action={addCommentAction} className="col" style={{ maxWidth: 'none', marginTop: 15 }}>
          <input type="hidden" name="requestId" value={r.id} />
          <textarea name="body" rows={3} minLength={2} maxLength={2000} required placeholder="Tulis komentar, pertanyaan, atau catatan tindak lanjut..." />
          <div><button type="submit">Kirim komentar</button></div>
        </form>}
      </div>
      <div className="card"><h3>Riwayat persetujuan</h3>
        {r.approvals.length === 0 ? <p className="muted">Belum ada.</p> :
          <ul>{r.approvals.map((a) => <li key={a.id}>{a.step.name} (putaran {a.round}): <b>{a.decision}</b>
            {a.approver && <> oleh {a.approver.name}</>}{a.note && <> — “{a.note}”</>}
            {a.decidedAt && <span className="muted"> ({a.decidedAt.toLocaleString('id-ID')})</span>}</li>)}</ul>}
      </div>
    </>
  );
}
