import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { JetBrains_Mono, Montserrat } from 'next/font/google';
import Logo from '@/components/Logo';
import { Suspense } from 'react';
import HeaderNav, { MenuBase } from '@/components/HeaderNav';
import AvisoFixo from '@/components/AvisoFixo';
import Movimento from '@/components/Movimento';
import { CITIES } from '@/lib/cities';
import { SITE_URL } from '@/lib/site';
import './globals.css';

const montserrat = Montserrat({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'], variable: '--font-montserrat' });
// só rótulos pequenos: sem pré-carga, para não pesar em toda página (troca quando chegar)
const mono = JetBrains_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-jetbrains', preload: false });

export const metadata: Metadata = {
  // sem isto o Next monta as URLs de compartilhamento a partir do host do pedido
  metadataBase: new URL(SITE_URL),
  title: { default: 'Alerta Cariri', template: '%s · Alerta Cariri' },
  description: 'Mapa colaborativo por um Cariri mais seguro. Relatos comunitários não são ocorrências policiais confirmadas.',
  // iPhone: aberto da tela inicial, vira app de tela cheia com a barra de status escura
  appleWebApp: { capable: true, title: 'Alerta Cariri', statusBarStyle: 'black' },
};
export const viewport: Viewport = { themeColor: '#0B0E12' };

const active = Object.values(CITIES).filter((c) => c.active).map((c) => c.label);
const VERSAO = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local';
const soon = Object.values(CITIES).filter((c) => !c.active).map((c) => c.label);

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // suppressHydrationWarning: extensões (corretor, tradutor) gravam atributos no <html> antes do React
  return (
    <html lang="pt-BR" className={`${montserrat.variable} ${mono.variable}`} suppressHydrationWarning>
      <body className="min-h-dvh flex flex-col">
        <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 btn-primary">
          Ir para o conteúdo
        </a>

        <header className="sticky top-0 z-40 border-b border-white/5 bg-night/70 backdrop-blur-xl">
          <div className="relative flex h-16 items-center justify-between px-5 baixo:h-12">
            <Link href="/" aria-label="Alerta Cariri — início">
              <Logo />
            </Link>
            <Suspense fallback={<MenuBase path="" />}>
              <HeaderNav />
            </Suspense>
          </div>
          <AvisoFixo />
          <div aria-hidden="true" className="progresso-leitura absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-accent/0 via-accent to-amber" />
        </header>
        <Movimento />

        <main id="conteudo" className="flex-1">{children}</main>

        <footer className="border-t border-white/5">
          <div className="mx-auto max-w-6xl px-5 py-14">
            <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
              <div className="max-w-sm">
                <Logo />
                <p className="mt-4 text-sm leading-relaxed text-ink-muted">
                  Projeto de extensão em Direito Penal. Relatos comunitários não são ocorrências policiais confirmadas e a
                  plataforma não substitui os canais oficiais.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-10 text-sm md:grid-cols-3">
                <div>
                  <h2 className="eyebrow">Emergência</h2>
                  <ul className="mt-4 space-y-3 text-ink-muted">
                    <li><span className="font-bold text-ink">190</span> Polícia Militar</li>
                    <li><span className="font-bold text-ink">192</span> SAMU</li>
                    <li><span className="font-bold text-ink">181</span> Disque Denúncia</li>
                    <li><span className="font-bold text-ink">180</span> Central da Mulher</li>
                    <li><span className="font-bold text-ink">100</span> Direitos Humanos</li>
                  </ul>
                  <Link href="/ajuda" className="mt-3 inline-block py-1.5 font-semibold text-amber hover:underline">Toda a rede de apoio</Link>
                </div>
                <div>
                  <h2 className="eyebrow">Navegar</h2>
                  <ul className="mt-3 text-ink-muted">
                    <li><Link href="/" className="inline-block py-1.5 transition-colors hover:text-ink">Mapa</Link></li>
                    <li><Link href="/#numeros" className="inline-block py-1.5 transition-colors hover:text-ink">Números</Link></li>
                    <li><Link href="/#como-funciona" className="inline-block py-1.5 transition-colors hover:text-ink">Como funciona</Link></li>
                    <li><Link href="/relatar" className="inline-block py-1.5 transition-colors hover:text-ink">Relatar</Link></li>
                    <li><Link href="/regras" className="inline-block py-1.5 transition-colors hover:text-ink">Regras do relato</Link></li>
                    <li><Link href="/protocolo" className="inline-block py-1.5 transition-colors hover:text-ink">Consultar protocolo</Link></li>
                    <li><Link href="/duvidas" className="inline-block py-1.5 transition-colors hover:text-ink">Dúvidas frequentes</Link></li>
                    <li><Link href="/ajuda" className="inline-block py-1.5 transition-colors hover:text-ink">Onde buscar ajuda</Link></li>
                    <li><Link href="/boletim" className="inline-block py-1.5 transition-colors hover:text-ink">Boletim mensal</Link></li>
                    <li><Link href="/comparar" className="inline-block py-1.5 transition-colors hover:text-ink">Relatos × dados oficiais</Link></li>
                    <li><Link href="/dados" className="inline-block py-1.5 transition-colors hover:text-ink">Dados abertos</Link></li>
                  </ul>
                </div>
                <div className="col-span-2 md:col-span-1">
                  <h2 className="eyebrow">Cobertura</h2>
                  <p className="mt-4 text-ink-muted"><span className="text-ink">{active.join(', ')}</span> · ativa</p>
                  <p className="mt-1 text-ink-muted">{soon.join(', ')} · em breve</p>
                </div>
              </div>
            </div>
            <div className="mt-12 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-white/5 pt-6 text-xs text-ink-muted">
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                © 2026 Alerta Cariri · Em emergência, ligue 190.
                {/* versão no ar (commit publicado): ajuda a saber o que está rodando quando alguém reporta um problema */}
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                  <span aria-hidden="true" className="radar-dot size-1.5 rounded-full bg-[#7BD389]" />
                  no ar · {VERSAO}
                </span>
              </span>
              <nav aria-label="Documentos" className="flex flex-wrap items-center gap-x-5">
                <Link href="/regras" className="inline-block py-2.5 transition-colors hover:text-ink">Regras do relato</Link>
                <Link href="/termos" className="inline-block py-2.5 transition-colors hover:text-ink">Termos de uso</Link>
                <Link href="/privacidade" className="inline-block py-2.5 transition-colors hover:text-ink">Privacidade</Link>
                <Link href="/admin" className="inline-block py-2.5 transition-colors hover:text-ink">Administração</Link>
              </nav>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
