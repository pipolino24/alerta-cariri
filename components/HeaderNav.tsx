'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useVoltarFecha } from './useVoltarFecha';
import { usePathname } from 'next/navigation';
import PainelDuvidas from './duvidas/PainelDuvidas';
import TrocarTema from './TrocarTema';
import { areaDaRota } from '@/lib/areas';

// Só para escolher entre "Entrar" e "Minha conta". A sessão fica em cookie httpOnly,
// que o navegador não deixa ler: o servidor acende a marca "ac-sessao" (sem segredo)
// junto com ela. Relido a cada navegação (o componente re-renderiza quando o caminho muda).
const temSessao = () => /(?:^|; )ac-sessao=1(?:;|$)/.test(document.cookie);
const nenhum = () => () => {};

// Pedido de instalação do navegador (Android/Chrome). Guardado para virar o item
// "Instalar app" do menu em vez da faixa automática do navegador.
type PedidoInstalar = Event & { prompt: () => Promise<void> };

// As áreas (segurança, água, saúde…) ficam no seletor ao lado do logo.
const LINKS = [
  { href: '/#como-funciona', label: 'Como funciona' },
  { href: '/boletim', label: 'Boletim', match: '/boletim' },
  { href: '/protocolo', label: 'Protocolo', match: '/protocolo' },
  { href: '/ajuda', label: 'Ajuda', match: '/ajuda' },
];

// O caminho é dado de URL: numa rota com parâmetro (/boletim/2026-10) ele só existe na hora
// do pedido, e ler usePathname fora de <Suspense> no layout travava a pré-renderização.
// O layout envolve HeaderNav em <Suspense> com MenuBase sem caminho como substituto: o mesmo
// menu, só sem o item aceso, então nada pula na tela enquanto o caminho chega.
export default function HeaderNav() {
  return <MenuBase path={usePathname()} />;
}

export function MenuBase({ path }: { path: string }) {
  // undefined no servidor: nada aparece até o navegador saber se há sessão
  const user = useSyncExternalStore(nenhum, temSessao, () => undefined);
  const [open, setOpen] = useState(false);
  // o voltar do celular fecha o menu, em vez de sair da página
  const saindo = useVoltarFecha(open, () => setOpen(false));
  const irPeloMenu = (href: string) => () => { if (href !== path) saindo(); setOpen(false); };
  const [instalar, setInstalar] = useState<PedidoInstalar | null>(null);
  // o iPhone não oferece o pedido de instalar: lá o caminho é pelo botão de compartilhar do Safari
  const [noIphone, setNoIphone] = useState(false);
  // O voltar do navegador devolve a rolagem de uma vez: com a animação das âncoras, era mais de um segundo de página correndo
  useEffect(() => {
    const voltou = () => { const h = document.documentElement; h.style.scrollBehavior = 'auto'; setTimeout(() => { h.style.scrollBehavior = ''; }, 400); };
    addEventListener('popstate', voltou);
    return () => removeEventListener('popstate', voltou);
  }, []);
  // Mede o cabeçalho (com o aviso permanente, que muda de linhas conforme a largura) e guarda em --chrome:
  // o mapa ocupa o resto da tela e toda âncora para logo abaixo dele.
  useEffect(() => {
    const header = document.querySelector('header');
    if (!header) return;
    // letra grande no navegador: colado no topo, o cabeçalho tomava 42% da tela do celular, e a página não tinha onde aparecer
    const apply = () => {
      const h = header.getBoundingClientRect().height, alto = h > innerHeight * 0.35;
      header.classList.toggle('!static', alto);
      document.documentElement.style.setProperty('--chrome', alto ? '0px' : `${Math.round(h)}px`);
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(header);
    addEventListener('resize', apply);
    return () => { ro.disconnect(); removeEventListener('resize', apply); };
  }, []);
  useEffect(() => {
    const guardar = (e: Event) => { e.preventDefault(); setInstalar(e as PedidoInstalar); };
    const instalado = () => setInstalar(null);
    window.addEventListener('beforeinstallprompt', guardar);
    window.addEventListener('appinstalled', instalado);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- só o navegador sabe o aparelho
    setNoIphone(/iP(hone|ad|od)/.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches);
    // sem internet, abre uma página com os telefones (public/sw.js), em vez do erro do navegador
    if (process.env.NODE_ENV === 'production') navigator.serviceWorker?.register('/sw.js').catch(() => {});
    return () => {
      window.removeEventListener('beforeinstallprompt', guardar);
      window.removeEventListener('appinstalled', instalado);
    };
  }, []);
  const caixa = useRef<HTMLDivElement>(null);
  const onReport = path === '/relatar';
  // na página de uma área, "Relatar" já abre o formulário dela
  const area = areaDaRota(path);

  // Esc e toque fora fecham o menu. Sem isso ele fica aberto cobrindo a página
  // até a pessoa achar o botão de novo.
  useEffect(() => {
    if (!open) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const fora = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('keydown', tecla);
    document.addEventListener('pointerdown', fora);
    return () => { document.removeEventListener('keydown', tecla); document.removeEventListener('pointerdown', fora); };
  }, [open]);
  // /boletim/2026-10 também acende "Boletim"
  const ativo = (match?: string) => !!match && (path === match || (match !== '/' && path.startsWith(match + '/')));
  const cls = (match?: string) => `transition-colors hover:text-ink ${ativo(match) ? 'text-ink' : 'text-ink-muted'}`;

  return (
    <div ref={caixa} className="contents">
      <nav aria-label="Principal" className="hidden items-center gap-8 text-sm font-medium lg:flex">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className={`nav-link py-2.5 ${cls(l.match)}`} aria-current={ativo(l.match) ? 'page' : undefined}>
            {l.label}
          </Link>
        ))}
      </nav>
      <div className="flex items-center gap-2">
        {/* de 768 a 880 px, com "Iluminação" no seletor e "Tema escuro", o topo passava da tela: a conta fica no Menu */}
        {user ? (
          <Link href="/conta" className="hidden rounded-full px-3 py-2 text-xs font-medium text-ink-muted transition-colors hover:text-ink min-[880px]:inline">Minha conta</Link>
        ) : user === false ? (
          <Link href="/entrar" className="hidden rounded-full px-3 py-2 text-xs font-medium text-ink-muted transition-colors hover:text-ink min-[880px]:inline">Entrar</Link>
        ) : null}
        {/* celular: as dúvidas vão para o menu, o espaço do topo é do seletor de área */}
        <TrocarTema className="max-sm:hidden" comNome />
        <span className="max-md:hidden"><PainelDuvidas /></span>
        {onReport ? (
          // em 320 px, "Ver o mapa" empurrava o Menu para outra linha, e o topo comia um terço da tela
          <Link href="/" className="btn-secondary !px-4 !py-2.5 text-xs"><span className="max-[359px]:hidden">Ver o mapa</span><span className="min-[360px]:hidden">Mapa</span></Link>
        ) : (
          <Link href={area && area !== 'seguranca' ? `/relatar?area=${area}` : '/relatar'} data-tour="relatar" className="btn-primary !px-5 !py-2.5 text-xs">Relatar</Link>
        )}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={open ? 'menu-mobile' : undefined}
          aria-label={open ? 'Fechar menu' : 'Abrir menu'}
          className="flex h-10 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-ink-muted transition-colors hover:bg-white/8 hover:text-ink lg:hidden"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
          {open ? 'Fechar' : 'Menu'}
        </button>
      </div>
      {open && (
        <nav id="menu-mobile" aria-label="Principal (celular)" className="absolute inset-x-3 top-[calc(100%+0.5rem)] max-h-[calc(100dvh-var(--chrome)-1rem)] overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-surface p-2 shadow-[0_24px_60px_-20px_rgba(0,0,0,.8)] lg:hidden">
          {LINKS.map((l) => (
            <Link key={l.href} replace href={l.href} onClick={irPeloMenu(l.href)} className={`block rounded-xl px-4 py-3 text-sm font-medium transition-colors hover:bg-white/8 ${cls(l.match)}`}>
              {l.label}
            </Link>
          ))}
          <TrocarTema naLinha className="sm:hidden" />
          <Link replace href="/duvidas" onClick={irPeloMenu('/duvidas')} className={`block rounded-xl px-4 py-3 text-sm font-medium transition-colors hover:bg-white/8 md:hidden ${cls('/duvidas')}`}>
            Dúvidas
          </Link>
          <Link replace href={user ? '/conta' : '/entrar'} onClick={irPeloMenu(user ? '/conta' : '/entrar')} className="block rounded-xl px-4 py-3 text-sm font-medium text-ink-muted transition-colors hover:bg-white/8">
            {user ? 'Minha conta' : 'Entrar'}
          </Link>
          {instalar && (
            <button
              type="button"
              onClick={() => { setOpen(false); instalar.prompt().finally(() => setInstalar(null)); }}
              className="mt-1 flex w-full items-center gap-2 rounded-xl border-t border-white/8 px-4 py-3 text-left text-sm font-semibold text-amber transition-colors hover:bg-white/8"
            >
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" /></svg>
              Instalar app no celular
            </button>
          )}
          {noIphone && <p className="mt-1 border-t border-white/8 px-4 py-3 text-sm text-ink-muted"><span className="font-semibold text-ink">Instalar no iPhone:</span> no Safari, toque em Compartilhar e em Adicionar à Tela de Início.</p>}
        </nav>
      )}
    </div>
  );
}
