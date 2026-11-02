'use client';

import MapaServico, { useVer } from './MapaDinamico';
import { PadroesDaArea } from './Padroes';
import { CabecalhoArea, Estado, PaginaArea, PontosQueVoltam, QuemResolve, Secao, Vazio } from './pecas';
import { diasDesde, useRelatos } from './useRelatos';

// Iluminação: a página é noite. Os pontos brilham como lâmpadas e a lista conta noites no escuro.
export default function PaginaIluminacao() {
  const { relatos, erro } = useRelatos('iluminacao');
  const [foco, ver] = useVer();
  const rs = relatos ?? [];
  const escuro = rs.filter((r) => r.category === 'iluminacao_publica' && r.subtype !== 'Lâmpada acesa de dia' && !r.resolvido_em)
    .sort((a, b) => a.occurred_on.localeCompare(b.occurred_on)).slice(0, 9);

  return (
    <PaginaArea area="iluminacao" className="noite">
      <div aria-hidden="true" className="estrelas pointer-events-none absolute inset-x-0 top-0 -z-10 h-[700px]" />
      <CabecalhoArea
        area="iluminacao"
        erro={erro}
        titulo={<>A rua <span className="lampada">apagou</span>?</>}
        texto="Lâmpada de poste queimada, rua inteira no escuro, luz acesa de dia, fio caído. No Crato, a lâmpada do poste é com a Prefeitura; a falta de luz em casa, com a Enel."
        aoVivo={relatos ? `${escuro.length ? `${rs.filter((r) => r.category === 'iluminacao_publica' && !r.resolvido_em).length} pontos de iluminação em aberto` : 'nenhum ponto apagado em aberto'}` : 'carregando…'}
      />

      <Secao id="mapa-area" rotulo="Mapa da noite" titulo="Onde a cidade apagou">
        <MapaServico relatos={relatos} area="iluminacao" foco={foco} variante="noite" />
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div className="flex items-start gap-3">
            <dt className="mt-1.5 size-2.5 shrink-0 rounded-full bg-[#FDE68A]"><span className="sr-only">Amarelo</span></dt>
            <dd><span className="font-semibold">Iluminação da rua.</span> <span className="text-ink-muted">Lâmpada, luminária, poste: Prefeitura (Seinfra).</span></dd>
          </div>
          <div className="flex items-start gap-3">
            <dt className="mt-1.5 size-2.5 shrink-0 rounded-full bg-[#F59E0B]"><span className="sr-only">Laranja</span></dt>
            <dd><span className="font-semibold">Energia elétrica.</span> <span className="text-ink-muted">Falta de luz, fio caído: Enel.</span></dd>
          </div>
        </dl>
      </Secao>

      <Secao rotulo="No escuro há mais tempo" titulo="Noites sem luz, contadas" texto="Desde o dia do relato, enquanto ninguém disser que voltou.">
        {relatos && (escuro.length ? (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {escuro.map((r, i) => {
              const n = diasDesde(r.occurred_on);
              return (
                <li key={r.id} className="rise min-w-0" style={{ animationDelay: `${i * 50}ms` }}>
                  <button type="button" onClick={() => ver(r)} className="noite-cartao flex w-full items-center gap-4 rounded-3xl border border-white/8 p-4 text-left">
                    <span className="text-center">
                      <span className="block text-3xl font-extrabold leading-none tabular-nums text-(--area-tinta)">{n}</span>
                      <span className="mt-1 block text-[11px] font-semibold text-ink-muted">noite{n === 1 ? '' : 's'}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2"><span className="truncate text-sm font-semibold">{r.neighborhood}</span><Estado r={r} /></span>
                      <span className="block truncate text-xs text-ink-muted">{r.subtype}{r.detalhes.postes ? ` · ${r.detalhes.postes === '1' ? '1 poste' : r.detalhes.postes.toLowerCase()}` : ''}</span>
                      {r.detalhes.plaqueta && <span className="mt-1 block text-[11px] tabular-nums text-ink-muted">Plaqueta {r.detalhes.plaqueta}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : <Vazio area="iluminacao" texto="Nenhuma rua apagada em aberto. Se a sua está no escuro, relate: com o número da plaqueta do poste, a equipe acha mais rápido." />)}
      </Secao>

      <Secao rotulo="Postes que voltam" titulo="Postes que apagam de novo" texto="Lugares com mais de um relato de iluminação, a menos de 200 metros um do outro. Lâmpada trocada que volta a queimar costuma ser problema na fiação ou no reator, não na lâmpada.">
        {relatos ? <PontosQueVoltam relatos={rs.filter((r) => r.category === 'iluminacao_publica')} aoVer={ver} vazio="Nenhum poste com relatos repetidos." /> : <div className="shimmer h-32 rounded-2xl" />}
      </Secao>

      <Secao rotulo="Energia" titulo="Quedas de energia que se repetem" texto="Bairros em que a energia cai ou oscila por volta da mesma hora em pelo menos 3 dos últimos 30 dias. Energia nas casas é com a Enel; esse histórico ajuda a reclamar na ARCE.">
        {relatos ? <PadroesDaArea area="iluminacao" relatos={rs} vazio="Nenhum padrão de queda de energia ainda." /> : <div className="shimmer h-32 rounded-2xl" />}
      </Secao>

      <Secao rotulo="Plaqueta" titulo="Ache a plaqueta do poste" texto="É o número que a equipe usa para chegar ao poste certo. Com ele no relato, o conserto não depende de alguém procurar rua por rua.">
        <div className="card flex flex-col items-start gap-6 p-6 sm:flex-row sm:items-center">
          <svg viewBox="0 0 120 160" className="h-40 w-auto shrink-0 text-ink-muted" aria-hidden="true">
            <path d="M52 156V40a14 14 0 0 1 14-14h34v8H66a6 6 0 0 0-6 6v116Z" fill="currentColor" opacity=".55" />
            <path d="M88 34h28l-6 14H94Z" fill="#FDE68A" />
            <rect x="44" y="96" width="24" height="16" rx="2" fill="#FDE68A" />
            <path d="M48 101h16M48 106h10" stroke="#0B0E12" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M36 150h40" stroke="currentColor" strokeWidth="6" strokeLinecap="round" opacity=".55" />
          </svg>
          <ol className="space-y-2 text-sm leading-relaxed">
            <li><span className="font-semibold">1.</span> Procure a placa pequena com números presa ao poste.</li>
            <li><span className="font-semibold">2.</span> Anote o que estiver escrito nela. Uma foto da placa também serve.</li>
            <li><span className="font-semibold">3.</span> No relato, escreva o número no campo da plaqueta.</li>
          </ol>
        </div>
      </Secao>

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="Lâmpada ou energia?">
        <QuemResolve
          pergunta="O que aconteceu?"
          opcoes={[
            { rotulo: 'Lâmpada do poste', orgaos: ['seinfra', 'ouvidoria'], nota: 'A iluminação pública do Crato é da Prefeitura, paga pela contribuição de iluminação que vem na conta de luz. Anote o número da plaqueta do poste.' },
            { rotulo: 'Falta de luz em casa', orgaos: ['enel', 'arce'], nota: 'Energia nas casas é com a Enel. Se não resolver, a ARCE regula a distribuidora.' },
            { rotulo: 'Fio caído', orgaos: ['bombeiros', 'enel'], nota: 'Não chegue perto: fio caído pode estar energizado. Ligue primeiro, relate depois.' },
          ]}
        />
      </Secao>
    </PaginaArea>
  );
}
