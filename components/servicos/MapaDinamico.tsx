'use client';

import { Component, Suspense, lazy, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import CarregandoMapa from '../CarregandoMapa';
import { comportamento } from '@/lib/movimento';
import type { Foco } from './MapaServico';
import type { Relato } from './useRelatos';

const Carregando = () => <div className="relative h-[60dvh] min-h-[380px] overflow-hidden rounded-3xl"><CarregandoMapa /></div>;

// Antes de chegar perto da tela: uma caixa parada (o brilho do "carregando" repintava a tela toda,
// quadro a quadro, durante toda a visita a uma página em que o mapa fica lá embaixo).
const Reservado = () => <div aria-hidden="true" className="h-[60dvh] min-h-[380px] rounded-3xl border border-white/8 bg-white/[.02]" />;
// O MapLibre só existe no navegador: o mapa só monta depois de `perto` (num efeito), nunca no servidor.
// Duas importações: o React guarda a que falhou, e "Tentar de novo" com a mesma só repetia o erro. A
// segunda é a da nova tentativa (depois dela, o aviso oferece recarregar a página).
const Mapa = lazy(() => import('./MapaServico'));
const MapaDeNovo = lazy(() => import('./MapaServico'));
type MapaProps = ComponentProps<typeof import('./MapaServico').default>;

// Mapa que falha (celular sem WebGL, pedaço do código cortado no 3G) não derruba a página inteira:
// só ele vira aviso, e as listas seguem servindo.
export class SemMapa extends Component<{ children: ReactNode; aoTentar?: () => void; aoFalhar?: () => void; texto?: string }, { erro: boolean; tentativas: number }> {
  state = { erro: false, tentativas: 0 };
  static getDerivedStateFromError() { return { erro: true }; }
  componentDidCatch() { this.props.aoFalhar?.(); }
  render() {
    if (!this.state.erro) return this.props.children;
    return (
      <div role="note" data-sem-mapa className="grid min-h-[200px] place-items-center gap-3 rounded-3xl border border-white/8 bg-white/[.03] p-6 text-center text-sm text-ink-muted">
        <span>{this.props.texto ?? 'Não deu para abrir o mapa agora. As listas da página mostram os mesmos relatos.'}</span>
        {/* conexão que caiu no meio do download: tentar de novo pode bastar */}
        {/* depois de uma nova tentativa que falhou, só recarregar a página resolve */}
        {this.state.tentativas < 1
          ? <button type="button" onClick={() => { this.props.aoTentar?.(); this.setState((s) => ({ erro: false, tentativas: s.tentativas + 1 })); }} className="text-sm font-semibold text-ink underline underline-offset-4">Tentar de novo</button>
          : <button type="button" onClick={() => location.reload()} className="text-sm font-semibold text-ink underline underline-offset-4">Recarregar a página</button>}
      </div>
    );
  }
}

// "Ver no mapa" é um aviso (evento), não estado da página: antes, cada toque refazia todas as contas
// da página (calendário, padrões, pontos que voltam) bem na hora em que o mapa começava a voar.
const VER = 'ac-ver-no-mapa';
// para páginas que rolam até o mapa do seu jeito (Saúde): só o aviso
export const verNoMapa = (id: string) => dispatchEvent(new CustomEvent(VER, { detail: id }));

// O mapa (~1,5 MB de código e os blocos do mapa) só baixa quando chega perto da tela ou quando alguém
// pede "ver no mapa": no 3G ele não disputa com os relatos, que são o que a página mostra primeiro.
type Props = Omit<MapaProps, 'foco'> & { foco?: Foco | null; erro?: boolean };
export default function MapaDinamico(props: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  const [perto, setPerto] = useState(false);
  const [foco, setFoco] = useState<Foco | null>(null);
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    const ouvir = (e: Event) => {
      setPerto(true);
      setFoco((f) => ({ id: (e as CustomEvent<string>).detail, vez: (f?.vez ?? 0) + 1 }));
    };
    addEventListener(VER, ouvir);
    const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { setPerto(true); io.disconnect(); } }, { rootMargin: '300px 0px' });
    if (caixa.current) io.observe(caixa.current);
    return () => { removeEventListener(VER, ouvir); io.disconnect(); };
  }, []);
  // Link de um relato (/ruas?ver=id, do botão Compartilhar): quem recebe cai no mapa, com o relato aberto. Só na chegada
  const chegou = useRef(false);
  useEffect(() => {
    if (chegou.current || !props.relatos) return;
    chegou.current = true;
    const id = new URLSearchParams(location.search).get('ver');
    if (id && props.relatos.some((r) => r.id === id)) { verNoMapa(id); caixa.current?.scrollIntoView({ block: 'center' }); }
  }, [props.relatos]);
  return (
    <div ref={caixa}>
      {/* só depois dos relatos: no 3G, o mapa (~460 KB) não disputa com o que a página mostra primeiro. As unidades da
          saúde não dependem dos relatos, então lá ele abre mesmo com a carga falhada */}
      {perto && (props.relatos || (props.erro && props.unidades))
        ? <SemMapa aoTentar={() => setTentativa((t) => t + 1)}><Suspense fallback={<Carregando />}>{tentativa === 0 ? <Mapa {...props} foco={props.foco ?? foco} /> : <MapaDeNovo {...props} foco={props.foco ?? foco} />}</Suspense></SemMapa>
        : <Reservado />}
    </div>
  );
}

// Toque num relato da lista: o mapa voa até ele e abre a ficha. O primeiro item fica `null` (o mapa
// guarda o foco dele); a forma [foco, ver] continua para as páginas não mudarem.
export function useVer(idMapa = 'mapa-area') {
  const ver = (r: Relato) => {
    verNoMapa(r.id);
    // sem mapa (o aviso no lugar dele), rolar até o aviso só tiraria a pessoa da lista
    if (!document.querySelector(`#${idMapa} [data-sem-mapa]`)) document.getElementById(idMapa)?.scrollIntoView({ behavior: comportamento(), block: 'center' });
  };
  return [null as Foco | null, ver] as const;
}
