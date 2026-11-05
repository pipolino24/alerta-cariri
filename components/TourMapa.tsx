'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useVoltarFecha } from './useVoltarFecha';
import { abrirDuvida } from './duvidas/PainelDuvidas';

// Tour guiado: um holofote desliza de um controle a outro e um cartão explica o que
// cada um faz. O alvo é achado por data-tour; o que não está na tela (versão de
// computador no celular e vice-versa) é pulado.
const PASSOS = [
  { alvo: 'mapa', titulo: 'Este é o mapa', texto: 'Cada ponto é o relato de um morador, num local aproximado. Um círculo com número junta relatos próximos: aproxime para separar. Toque num ponto para ler.' },
  { alvo: 'contagem', titulo: 'Quantos relatos', texto: 'O total do recorte que você está vendo. Ele muda quando você filtra.' },
  { alvo: 'filtros', titulo: 'Escolha o que ver', texto: 'Período, tipo de crime, categorias e o seu bairro.' },
  { alvo: 'busca', titulo: 'Vá direto a um lugar', texto: 'Digite uma rua, um bairro ou um CEP e o mapa voa até lá.' },
  { alvo: 'modo', titulo: 'Pontos ou calor', texto: 'O calor mostra onde há mais relatos, não onde é mais perigoso. Mais relatos pode ser só mais gente participando.' },
  { alvo: 'compartilhar', titulo: 'Mande para alguém', texto: 'O link leva o recorte junto: período, tipo e bairro.' },
  { alvo: 'numeros', titulo: 'Os números', texto: 'Gráficos, o dia e o horário com mais relatos, a subnotificação e o boletim do mês.' },
  { alvo: 'relatar', titulo: 'Aconteceu algo?', texto: 'Relate em dois minutos, sem conta. O relato não vai para a polícia: ele entra no mapa, para todo mundo ver.' },
  { alvo: 'duvidas', titulo: 'Ficou alguma dúvida?', texto: 'O que acontece com o relato, relato falso, anonimato, boletim de ocorrência: as respostas estão aqui.' },
] as const;

export const comecarTour = () => window.dispatchEvent(new Event('ac:tour'));

const visivel = (alvo: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-tour="${alvo}"]`)].find((e) => {
    const r = e.getBoundingClientRect();
    return e.offsetParent !== null && r.width > 0 && r.height > 0;
  }) ?? null;

type Caixa = { top: number; left: number; width: number; height: number };

export default function TourMapa() {
  const [passos, setPassos] = useState<(typeof PASSOS)[number][]>([]);
  const [i, setI] = useState(0);
  const [dir, setDir] = useState<'entra-dir' | 'entra-esq'>('entra-dir');
  const [luz, setLuz] = useState<Caixa | null>(null);
  const [vw, setVw] = useState(0);
  const anterior = useRef<HTMLElement | null>(null);
  const proximo = useRef<HTMLButtonElement>(null);
  const cartaoRef = useRef<HTMLDivElement>(null);
  const ativo = passos.length > 0;

  const fechar = useCallback(() => {
    setPassos([]);
    setLuz(null);
    // quem abriu o tour pode ter sumido (boas-vindas, link das dúvidas): o foco volta ao "?" do mapa
    const volta = anterior.current?.isConnected ? anterior.current : document.querySelector<HTMLElement>('[aria-label^="Como usar o mapa"]');
    volta?.focus?.();
  }, []);

  // o voltar do celular sai do tour, em vez de sair da página
  const saindo = useVoltarFecha(ativo, fechar);

  const comecar = useCallback(() => {
    anterior.current = document.activeElement as HTMLElement | null;
    // o tour fala do mapa: rola até ele (há uma explicação acima, e no topo os passos ficavam fora da tela)
    document.getElementById('mapa')?.scrollIntoView({ block: 'start' });
    // espera um quadro: a apresentação de boas-vindas pode estar fechando
    requestAnimationFrame(() => {
      const disponiveis = PASSOS.filter((p) => visivel(p.alvo));
      if (!disponiveis.length) return;
      setDir('entra-dir');
      setI(0);
      setPassos(disponiveis);
    });
  }, []);

  useEffect(() => {
    window.addEventListener('ac:tour', comecar);
    // /#tour (link das dúvidas) começa sozinho, depois que o mapa aparece. Hash e não
    // ?tour=1: o mapa reescreve a busca do endereço com os filtros, mas preserva o hash.
    let t = 0;
    if (location.hash === '#tour') {
      t = window.setTimeout(() => {
        history.replaceState(null, '', location.pathname + location.search);
        comecar();
      }, 1400);
    }
    return () => { window.removeEventListener('ac:tour', comecar); clearTimeout(t); };
  }, [comecar]);

  // Mede o alvo do passo atual e reposiciona em rolagem e mudança de tamanho.
  useLayoutEffect(() => {
    if (!ativo) return;
    const medir = () => {
      const e = visivel(passos[i].alvo);
      setVw(window.innerWidth);
      if (!e) return setLuz(null);
      const r = e.getBoundingClientRect();
      // o mapa ocupa a tela toda: o holofote fica um pouco para dentro dele
      const folga = passos[i].alvo === 'mapa' ? -10 : 8;
      setLuz({ top: r.top - folga, left: r.left - folga, width: r.width + folga * 2, height: r.height + folga * 2 });
    };
    medir();
    window.addEventListener('resize', medir);
    window.addEventListener('scroll', medir, true);
    return () => { window.removeEventListener('resize', medir); window.removeEventListener('scroll', medir, true); };
  }, [ativo, passos, i]);

  const ir = useCallback((n: number) => {
    setDir(n > i ? 'entra-dir' : 'entra-esq');
    if (n >= passos.length) return fechar();
    setI(Math.max(0, n));
  }, [i, passos.length, fechar]);

  useEffect(() => {
    if (!ativo) return;
    proximo.current?.focus({ preventScroll: true });
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fechar();
      else if (e.key === 'ArrowRight') ir(i + 1);
      else if (e.key === 'ArrowLeft') ir(i - 1);
      else if (e.key === 'Tab' && cartaoRef.current) {
        // o foco fica no cartão: a página atrás está escurecida e bloqueada
        const f = [...cartaoRef.current.querySelectorAll<HTMLElement>('button')];
        const dentro = f.includes(document.activeElement as HTMLElement);
        if (!dentro || (e.shiftKey && document.activeElement === f[0]) || (!e.shiftKey && document.activeElement === f[f.length - 1])) {
          e.preventDefault();
          (e.shiftKey ? f[f.length - 1] : f[0])?.focus();
        }
      }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [ativo, i, ir, fechar]);

  if (!ativo) return null;
  const p = passos[i];
  const ultimo = i === passos.length - 1;
  const largura = Math.min(340, vw - 32);
  // (translate, não transform: o transform é da animação de entrada e os dois somam)
  // Cartão: no celular, encosta no alto ou embaixo (longe do alvo); no computador,
  // abaixo do alvo se couber, senão acima, senão por dentro (o mapa).
  let cartao: React.CSSProperties = { width: largura };
  if (luz) {
    const vh = window.innerHeight;
    const centro = luz.left + luz.width / 2;
    const left = Math.max(16, Math.min(vw - largura - 16, centro - largura / 2));
    if (vw < 640) cartao = luz.top + luz.height / 2 > vh / 2 ? { ...cartao, left: 16, top: 16 } : { ...cartao, left: 16, bottom: 16 };
    else if (vh - (luz.top + luz.height) > 290) cartao = { ...cartao, left, top: luz.top + luz.height + 14 };
    else if (luz.top > 290) cartao = { ...cartao, left, top: luz.top - 14, translate: '0 -100%' };
    // tela baixa (celular deitado): no meio da tela, sem o botão Próximo cortado
    else cartao = { ...cartao, left, top: '50%', translate: '0 -50%', maxHeight: 'calc(100dvh - 2rem)', overflowY: 'auto' };
  }

  return (
    <div className="print:hidden">
      {/* bloqueia cliques no resto da página enquanto o tour está aberto */}
      <div className="fixed inset-0 z-[80]" aria-hidden="true" />
      {luz && <div aria-hidden="true" className="tour-luz fixed z-[81]" style={luz} />}
      <div
        ref={cartaoRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-titulo"
        aria-describedby="tour-texto"
        className="tour-cartao fixed z-[82] rounded-3xl border border-white/12 bg-surface p-5 shadow-[0_24px_60px_-18px_rgba(0,0,0,.85)]"
        style={cartao}
      >
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold tabular-nums text-amber">
            {i + 1} de {passos.length}
          </p>
          <button type="button" onClick={fechar} className="-my-2 py-2 text-xs font-medium text-ink-muted hover:text-ink">Pular</button>
        </div>
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/8" aria-hidden="true">
          <div className="h-full rounded-full bg-linear-to-r from-accent to-amber transition-[width] duration-500 ease-out" style={{ width: `${((i + 1) / passos.length) * 100}%` }} />
        </div>
        {/* aria-live: a cada passo o leitor de tela lê o título e o texto novos */}
        <div key={i} className={`${dir} mt-4`} aria-live="polite">
          <h2 id="tour-titulo" className="text-lg font-semibold tracking-[-0.01em]">{p.titulo}</h2>
          <p id="tour-texto" className="mt-1.5 text-sm leading-relaxed text-ink-muted">{p.texto}</p>
        </div>
        <div className="mt-5 flex items-center justify-between gap-2">
          {ultimo ? (
            <button type="button" onClick={() => { saindo(); fechar(); abrirDuvida(); }} className="text-xs font-semibold text-amber underline underline-offset-4">Abrir as dúvidas</button>
          ) : <span />}
          <div className="flex gap-2">
            {i > 0 && <button type="button" onClick={() => ir(i - 1)} className="btn-secondary !px-4 !py-2.5 text-xs">Voltar</button>}
            <button ref={proximo} type="button" onClick={() => ir(i + 1)} className="btn-primary !px-5 !py-2.5 text-xs">
              {ultimo ? 'Concluir' : 'Próximo'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
