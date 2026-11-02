'use client';

import { useMemo } from 'react';
import { BAIRROS } from '@/lib/bairros';
import MapaServico, { useVer } from './MapaDinamico';
import { PadroesDaArea } from './Padroes';
import { CabecalhoArea, CartaoRelato, EscadaReclamacao, MuralFotos, PaginaArea, PontosQueVoltam, Secao, Vazio } from './pecas';
import { diasAcumulados, diasDesde, useMeuBairro, useRelatos, type Relato } from './useRelatos';

const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

// Semana da coleta: em que dia da semana o caminhão falha, bairro a bairro (últimos 60 dias).
// O seu bairro (guardado no aparelho) vem primeiro; depois, os que mais falham.
function SemanaColeta({ relatos }: { relatos: Relato[] }) {
  const [meu, escolher] = useMeuBairro();
  const linhas = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const r of relatos) {
      if (r.subtype !== 'Coleta não passou' || diasDesde(r.occurred_on) > 60) continue;
      const l = m.get(r.neighborhood) ?? new Array(7).fill(0);
      l[new Date(r.occurred_on + 'T12:00:00').getDay()]++;
      m.set(r.neighborhood, l);
    }
    const soma = (l: number[]) => l.reduce((s, n) => s + n, 0);
    return [...m.entries()].sort((a, b) => Number(b[0] === meu) - Number(a[0] === meu) || soma(b[1]) - soma(a[1]) || a[0].localeCompare(b[0], 'pt-BR'));
  }, [relatos, meu]);
  const seletor = (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1">
      <label htmlFor="bairro-coleta" className="text-sm font-semibold">Seu bairro</label>
      <select id="bairro-coleta" value={meu} onChange={(e) => escolher(e.target.value)} className="field !mt-0 !w-auto !py-1.5 text-sm">
        <option value="">Escolha</option>
        {BAIRROS.map((b) => <option key={b.name} value={b.name}>{b.name}</option>)}
      </select>
      {meu && !linhas.some(([b]) => b === meu) && <p className="text-sm text-ink-muted">Nenhuma coleta perdida relatada aí nos últimos 60 dias.</p>}
    </div>
  );
  if (!linhas.length) return <>{seletor}<Vazio area="limpeza" texto="Nenhuma coleta perdida relatada nos últimos 60 dias. O caminhão não passou? Relate o dia: o padrão aparece aqui." /></>;
  return (
    <div className="card overflow-x-auto p-5">
      {seletor}
      <table className="w-full min-w-[330px] border-separate border-spacing-1">
        <caption className="sr-only">Relatos de coleta que não passou, por bairro e dia da semana, nos últimos 60 dias</caption>
        <thead><tr><td />{SEMANA.map((d) => <th key={d} scope="col" className="pb-1 text-[11px] font-medium text-ink-muted">{d}</th>)}</tr></thead>
        <tbody>
          {linhas.map(([b, l], k) => (
            <tr key={b} aria-current={b === meu || undefined}>
              <th scope="row" className={`w-24 max-w-24 truncate pr-2 text-left text-xs sm:w-36 sm:max-w-36 ${b === meu ? 'font-bold text-(--area-tinta)' : 'font-medium'}`}>{b}{b === meu && <span className="sr-only"> (seu bairro)</span>}</th>
              {l.map((n, d) => (
                <td key={d} className="p-0">
                  <span title={`${b}, ${SEMANA[d]}: ${n} relato${n === 1 ? '' : 's'}`} className="celula grid h-9 place-items-center rounded-lg text-xs font-bold tabular-nums" style={{ background: n ? `color-mix(in srgb, var(--area) ${25 + Math.min(n, 4) * 18}%, transparent)` : 'color-mix(in srgb, var(--color-white) 3.5%, transparent)', color: n > 2 ? '#0B0E12' : undefined, animationDelay: `${(k * 7 + d) * 18}ms` }}>
                    {n || ''}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-ink-muted">O número é quantas vezes a coleta não passou naquele dia da semana.</p>
    </div>
  );
}

const acumulando = (r: Relato) => diasAcumulados(r) ?? 0;
function Acumulado({ relatos, aoVer }: { relatos: Relato[]; aoVer: (r: Relato) => void }) {
  const lista = relatos.filter((r) => !r.resolvido_em && diasAcumulados(r) !== null)
    .sort((a, b) => acumulando(b) - acumulando(a)).slice(0, 6);
  if (!lista.length) return <p className="text-sm text-ink-muted">Nenhum problema em aberto com tempo informado.</p>;
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {lista.map((r) => (
        <li key={r.id} className="min-w-0">
          <CartaoRelato r={r} aoVer={aoVer} extra={<span className="mt-1.5 block text-[11px] font-semibold text-(--area-tinta)">Acumulando há pelo menos {acumulando(r)} dias</span>} />
        </li>
      ))}
    </ul>
  );
}

export default function PaginaLimpeza() {
  const { relatos, erro } = useRelatos('limpeza');
  const [foco, ver] = useVer();
  const rs = relatos ?? [];
  const descarte = rs.filter((r) => r.category === 'limpeza_descarte');

  return (
    <PaginaArea area="limpeza">
      <CabecalhoArea
        area="limpeza"
        erro={erro}
        titulo="O lixo passou na sua rua?"
        texto="Coleta que não veio, entulho na calçada, terreno virando lixão, mato tomando a praça. Coleta, varrição e capina são serviços da Prefeitura."
        aoVivo={relatos ? `${rs.filter((r) => r.subtype === 'Coleta não passou' && diasDesde(r.occurred_on) <= 7).length} coletas perdidas relatadas nesta semana` : 'carregando…'}
      />

      <Secao rotulo="Semana da coleta" titulo="Em que dia o caminhão falha" texto="Cada linha é um bairro; cada coluna, um dia da semana. Coluna cheia num bairro é rota com problema, não azar.">
        {relatos ? <SemanaColeta relatos={rs} /> : <div className="shimmer h-48 rounded-3xl" />}
      </Secao>

      <Secao rotulo="Padrões" titulo="Onde a coleta falha sempre no mesmo dia" texto="Bairros em que a coleta não passou no mesmo dia da semana em pelo menos 3 das últimas 8 semanas.">
        {relatos ? <PadroesDaArea area="limpeza" relatos={rs} vazio="Nenhum padrão ainda." /> : <div className="shimmer h-32 rounded-2xl" />}
      </Secao>

      <Secao rotulo="Acumulado" titulo="Lixo parado há mais tempo" texto="Problemas em aberto, do que está acumulando há mais tempo para o mais recente: o tempo que quem relatou informou, mais os dias desde o relato.">
        {relatos && <Acumulado relatos={rs} aoVer={ver} />}
      </Secao>

      <Secao id="mapa-area" rotulo="Mapa" titulo="Lixo, entulho e mato">
        <MapaServico relatos={relatos} area="limpeza" foco={foco} />
      </Secao>

      <Secao rotulo="Descarte irregular" titulo="Pontos que viram lixão" texto="Lugar onde o lixo volta a aparecer. Descarte irregular é infração ambiental.">
        {relatos && <PontosQueVoltam relatos={descarte} aoVer={ver} vazio="Nenhum ponto de descarte com relatos repetidos." />}
        <div className="mt-6"><MuralFotos relatos={descarte} vazio="Sem fotos aprovadas de descarte irregular ainda." /></div>
      </Secao>

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="A quem reclamar, em ordem">
        <EscadaReclamacao passos={[
          { orgao: 'servicos', quando: 'Coleta, varrição e capina: Secretaria de Serviços Públicos.' },
          { orgao: 'meioAmbiente', quando: 'Descarte irregular e terreno sujo: fiscalização ambiental.' },
          { orgao: 'ouvidoria', quando: 'Sem resposta: Ouvidoria da Prefeitura, que tem 30 dias.' },
        ]} />
      </Secao>
    </PaginaArea>
  );
}
