'use client';
import { useFormState } from 'react-dom';
import { loginAction } from '../actions';

export default function LoginPage() {
  const [error, action] = useFormState(loginAction, null);
  return <div className="auth-wrap"><div className="auth-card"><div className="brand" style={{ color: 'var(--primary)', margin: '0 0 28px' }}><span className="brand-mark">F</span><span>FlowCore<small style={{ color: 'var(--muted)' }}>WORKFLOW PLATFORM</small></span></div><h1 style={{ fontSize: 23 }}>Selamat datang kembali</h1><p className="muted" style={{ marginBottom: 25 }}>Masuk untuk melanjutkan ke ruang kerja FlowCore.</p><form action={action} className="col"><label>Email kerja<input name="email" type="email" placeholder="nama@perusahaan.com" required autoComplete="username" /></label><label>Password<input name="password" type="password" placeholder="Masukkan password" required autoComplete="current-password" /></label>{error && <span className="err">{error}</span>}<button type="submit" style={{ marginTop: 5 }}>Masuk ke FlowCore →</button></form><p className="muted" style={{ marginTop: 24, textAlign: 'center' }}>Demo lokal · Gunakan akun demo pada README</p></div></div>;
}
