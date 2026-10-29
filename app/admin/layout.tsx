import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Administração', robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-6xl px-5 pb-24 pt-10">{children}</div>;
}
