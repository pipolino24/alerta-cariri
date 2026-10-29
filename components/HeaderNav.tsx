'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSessionUser } from './useSessionUser';

const LINKS = [
  { href: '/', label: 'Mapa', match: '/' },
  { href: '/#numeros', label: 'Números' },
  { href: '/#como-funciona', label: 'Como funciona' },
  { href: '/protocolo', label: 'Protocolo', match: '/protocolo' },
];

export default function HeaderNav() {
  const path = usePathname();
  const user = useSessionUser();
  const [open, setOpen] = useState(false);
  const onReport = path === '/relatar';
  const cls = (match?: string) =>
    `transition-colors hover:text-ink ${match && path === match ? 'text-ink' : 'text-ink-muted'}`;

  return (
    <>
      <nav aria-label="Principal" className="hidden items-center gap-8 text-sm font-medium md:flex">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className={cls(l.match)} aria-current={l.match && path === l.match ? 'page' : undefined}>
            {l.label}
          </Link>
        ))}
      </nav>
      <div className="flex items-center gap-2">
        {user ? (
          <Link href="/conta" className="hidden rounded-full px-3 py-2 text-xs font-medium text-ink-muted transition-colors hover:text-ink sm:inline">Minha conta</Link>
        ) : user === null ? (
          <Link href="/entrar" className="hidden rounded-full px-3 py-2 text-xs font-medium text-ink-muted transition-colors hover:text-ink sm:inline">Entrar</Link>
        ) : null}
        {onReport ? (
          <Link href="/" className="btn-secondary !px-4 !py-2.5 text-xs">Ver o mapa</Link>
        ) : (
          <Link href="/relatar" className="btn-primary !px-5 !py-2.5 text-xs">Relatar</Link>
        )}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="menu-mobile"
          aria-label={open ? 'Fechar menu' : 'Abrir menu'}
          className="grid size-10 place-items-center rounded-full text-ink-muted transition-colors hover:bg-white/8 hover:text-ink md:hidden"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </div>
      {open && (
        <nav id="menu-mobile" aria-label="Principal (celular)" className="rise absolute inset-x-3 top-[4.5rem] rounded-2xl border border-white/10 bg-surface p-2 shadow-[0_24px_60px_-20px_rgba(0,0,0,.8)] md:hidden">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className={`block rounded-xl px-4 py-3 text-sm font-medium transition-colors hover:bg-white/8 ${cls(l.match)}`}>
              {l.label}
            </Link>
          ))}
          <Link href={user ? '/conta' : '/entrar'} onClick={() => setOpen(false)} className="block rounded-xl px-4 py-3 text-sm font-medium text-ink-muted transition-colors hover:bg-white/8">
            {user ? 'Minha conta' : 'Entrar'}
          </Link>
        </nav>
      )}
    </>
  );
}
