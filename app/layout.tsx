import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { cookies } from 'next/headers';
import { CHAVE_TEMA, ehTema } from '@/lib/tema';
import { JetBrains_Mono, Montserrat } from 'next/font/google';
import Logo from '@/components/Logo';
import { Suspense } from 'react';
import HeaderNav, { MenuBase } from '@/components/HeaderNav';
import SeletorArea, { SeletorBase } from '@/components/SeletorArea';
import AvisoFixo, { AvisoNoPapel } from '@/components/AvisoFixo';
import AvisoIndependente from '@/components/AvisoIndependente';
import { CITIES } from '@/lib/cities';
import { SITE_URL } from '@/lib/site';
import { AREAS, AREA_IDS, rotaDaArea } from '@/lib/areas';
import './globals.css';

const montserrat = Montserrat({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'], variable: '--font-montserrat' });
// só rótulos pequenos: sem pré-carga, para não pesar em toda página (troca quando chegar)
const mono = JetBrains_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-jetbrains', preload: false });

export const metadata: Metadata = {
  // sem isto o Next monta as URLs de compartilhamento a partir do host do pedido
  metadataBase: new URL(SITE_URL),
  title: { default: 'Alerta Cariri · segurança e serviços públicos do Crato', template: '%s · Alerta Cariri' },
  // cada página é a sua própria: "?bairro=&tipo=" não vira outra página na busca, e um recorte não aponta ninguém no Google
  alternates: { canonical: './' },
  description: 'Mapa colaborativo do Crato: segurança e serviços públicos (água, esgoto, saúde, ruas, iluminação e mais), relatados por quem mora aqui.',
  // iPhone: aberto da tela inicial, vira app de tela cheia com a barra de status escura
  appleWebApp: { capable: true, title: 'Alerta Cariri', statusBarStyle: 'black' },
  openGraph: { siteName: 'Alerta Cariri', locale: 'pt_BR', type: 'website' },
};
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F4F2ED' },
    { media: '(prefers-color-scheme: dark)', color: '#0B0E12' },
  ],
};

const active = Object.values(CITIES).filter((c) => c.active).map((c) => c.label);
const VERSAO = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local';
const soon = Object.values(CITIES).filter((c) => !c.active).map((c) => c.label);

// Pode bloquear: sem casca pré-gerada, nada sai antes de ter o nonce.
export const instant = false;

// Toda página é gerada no pedido: é o que deixa o Next marcar cada script com o nonce da
// política de conteúdo (ver middleware.ts). Página pré-gerada não teria o nonce e o
// navegador recusaria os scripts. Os dados continuam em cache ('use cache').
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection();
  const escolhido = (await cookies()).get(CHAVE_TEMA)?.value;
  // suppressHydrationWarning: extensões (corretor, tradutor) gravam atributos no <html> antes do React
  return (
    // data-scroll-behavior: sem ele, cada link interno abria a página nova rolando até o topo por um segundo (Next 16)
    <html lang="pt-BR" data-scroll-behavior="smooth" data-theme={ehTema(escolhido) ? escolhido : undefined} className={`${montserrat.variable} ${mono.variable}`} suppressHydrationWarning>
      <body className="min-h-dvh flex flex-col">
        <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 btn-primary">
          Ir para o conteúdo
        </a>

        {/* janela estreita e baixa (zoom de 400% no PC): fixo, o cabeçalho ocupava 157 px de 256 e quase não sobrava página */}
        <header className="sticky top-0 z-40 border-b border-white/5 bg-night/70 backdrop-blur-xl [@media(max-height:500px)_and_(max-width:29.99rem)]:static">
          <div className="relative flex items-center justify-between gap-x-2 px-3 sm:px-5 min-[30rem]:h-16 estreito:flex-wrap estreito:py-1.5 min-[30rem]:baixo:h-12">
            <div className="flex items-center gap-2 sm:gap-4 estreito:contents">
              <Link href="/" aria-label="Alerta Cariri, página inicial">
                <Logo />
              </Link>
              <span aria-hidden="true" className="h-6 w-px bg-white/10 max-sm:hidden" />
              <Suspense fallback={<SeletorBase path="" />}>
                <SeletorArea />
              </Suspense>
            </div>
            <Suspense fallback={<MenuBase path="" />}>
              <HeaderNav />
            </Suspense>
          </div>
          <AvisoFixo />
          <div aria-hidden="true" className="progresso-leitura absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-accent/0 via-accent to-amber" />
        </header>

        <AvisoNoPapel />
        {/* tabIndex -1: o "Ir para o conteúdo" leva o foco do teclado e do leitor de tela até aqui, não só a rolagem */}
        <main id="conteudo" tabIndex={-1} className="flex-1 outline-none">{children}</main>

        <footer className="border-t border-white/5">
          <div className="mx-auto max-w-6xl px-5 py-14">
            <AvisoIndependente />
            <div className="h-12" />
            <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
              <div className="max-w-sm">
                <Logo />
                <p className="mt-4 text-sm leading-relaxed text-ink-muted">
                  Projeto de extensão em Direito Penal, independente de governo e de polícia. Relatos comunitários de crimes
                  e de problemas nos serviços públicos não são ocorrências confirmadas e a plataforma não substitui os
                  canais oficiais.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-10 text-sm md:grid-cols-3">
                <div>
                  <h2 className="eyebrow">Navegar</h2>
                  <ul className="mt-3 text-ink-muted">
                    <li><Link href="/" className="inline-block py-1.5 transition-colors hover:text-ink">Mapa da segurança</Link></li>
                    <li><Link href="/#numeros" className="inline-block py-1.5 transition-colors hover:text-ink">Números</Link></li>
                    <li><Link href="/#como-funciona" className="inline-block py-1.5 transition-colors hover:text-ink">Como funciona</Link></li>
                    <li><Link href="/relatar" className="inline-block py-1.5 transition-colors hover:text-ink">Relatar</Link></li>
                    <li><Link href="/regras" className="inline-block py-1.5 transition-colors hover:text-ink">Regras do relato</Link></li>
                    <li><Link href="/protocolo" className="inline-block py-1.5 transition-colors hover:text-ink">Consultar protocolo</Link></li>
                    <li><Link href="/duvidas" className="inline-block py-1.5 transition-colors hover:text-ink">Dúvidas frequentes</Link></li>
                    <li><Link href="/ajuda" className="inline-block py-1.5 transition-colors hover:text-ink">Onde buscar ajuda</Link></li>
                    <li><Link href="/boletim" className="inline-block py-1.5 transition-colors hover:text-ink">Boletim mensal</Link></li>
                    <li><Link href="/dados" className="inline-block py-1.5 transition-colors hover:text-ink">Dados abertos</Link></li>
                  </ul>
                </div>
                <div>
                  <h2 className="eyebrow">Serviços públicos</h2>
                  <ul className="mt-3 text-ink-muted">
                    {AREA_IDS.filter((a) => a !== 'seguranca').map((a) => (
                      <li key={a}><Link href={rotaDaArea(a)} className="inline-block py-1.5 transition-colors hover:text-ink">{AREAS[a].curto}</Link></li>
                    ))}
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
                <span className="inline-flex items-center gap-1.5 font-mono text-[0.625rem] uppercase tracking-[0.12em] text-ink-muted">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-[#7BD389]" />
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
