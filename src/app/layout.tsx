import './globals.css';
import type { ReactNode } from 'react';

export const metadata = { title: 'FlowCore', description: 'Enterprise Workflow Management System' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="id"><body>{children}</body></html>;
}
