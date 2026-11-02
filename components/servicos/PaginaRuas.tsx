'use client';

import MapaServico, { useVer } from './MapaDinamico';
import { PadroesDaArea } from './Padroes';
import { CabecalhoArea, CartaoRelato, Categorias, Estado, ListaRelatos, MuralFotos, PaginaArea, QuemResolve, Secao, Vazio } from './pecas';
import { diasDesde, useRelatos } from './useRelatos';

export default function PaginaRuas() {
  const { relatos, erro } = useRelatos('ruas');
  const [foco, ver] = useVer();
  const rs = relatos ?? [];
  // o que mais gente diz que também enfrenta, entre os que seguem abertos
  const sentidos = rs.filter((r) => !r.resolvido_em && r.confirmacoes + r.votos_aberto > 0).sort((a, b) => b.confirmacoes + b.votos_aberto - (a.confirmacoes + a.votos_aberto)).slice(0, 6);
  // o que está na rua há mais tempo sem conserto (ônibus que não passou é do dia, fica de fora)
  const antigos = rs.filter((r) => !r.resolvido_em && r.category !== 'ruas_transporte').sort((a, b) => a.occurred_on.localeCompare(b.occurred_on)).slice(0, 6);
  const acidentes = rs.filter((r) => r.detalhes.acidente === 'Sim' && !r.resolvido_em).length;

  return (
    <PaginaArea area="ruas">
      <CabecalhoArea
        area="ruas"
        erro={erro}
        titulo="Buraco não é paisagem."
        texto="Buraco, calçamento solto, calçada quebrada, placa caída ou irregular, semáforo apagado. Com foto e lugar, fica difícil dizer que ninguém avisou."
        aoVivo={relatos ? `${rs.filter((r) => !r.resolvido_em).length} problemas em aberto · ${acidentes} já causaram acidente ou queda` : 'carregando…'}
      />

      <Secao rotulo="Fotos" titulo="O que os moradores fotografaram" texto="Toda foto passa pela moderação antes de aparecer. Rosto e placa de carro não são publicados.">
        <MuralFotos relatos={rs} vazio="Ainda sem fotos aprovadas. Ao relatar um buraco, mande até 4 fotos: elas valem mais que qualquer descrição." />
      </Secao>

      <Secao rotulo="Por tipo" titulo="O que mais aparece">
        <Categorias area="ruas" relatos={rs} />
      </Secao>

      <Secao id="mapa-area" rotulo="Mapa" titulo="Rua por rua">
        <MapaServico relatos={relatos} area="ruas" foco={foco} />
      </Secao>

      <Secao rotulo="Há mais tempo" titulo="Abertos há mais tempo" texto="Dias desde o relato, enquanto ninguém disser que consertaram. Se já resolveram, diga no mapa: o contador para.">
        {relatos && (antigos.length ? (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {antigos.map((r, i) => {
              const n = diasDesde(r.occurred_on);
              return (
                <li key={r.id} className="rise min-w-0" style={{ animationDelay: `${i * 50}ms` }}>
                  <button type="button" onClick={() => ver(r)} className="flex w-full items-center gap-4 rounded-3xl border border-white/8 bg-white/[.03] p-4 text-left transition-colors hover:bg-white/[.06]">
                    {/* placa de advertência: preto sobre amarelo, com o filete das placas de trânsito */}
                    <span className="placa-dias">
                      <span className="block text-2xl font-extrabold leading-none tabular-nums">{n}</span>
                      <span className="mt-0.5 block text-[11px] font-bold">{n === 1 ? 'dia' : 'dias'}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2"><span className="line-clamp-2 text-sm font-semibold">{r.subtype}</span><Estado r={r} /></span>
                      <span className="block truncate text-xs text-ink-muted">{r.neighborhood}{r.detalhes.tamanho ? ` · ${r.detalhes.tamanho.toLowerCase()}` : ''}</span>
                      {r.detalhes.acidente === 'Sim' && <span className="mt-1 block text-[11px] font-semibold text-(--area-tinta)">Já causou acidente ou queda</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : <Vazio area="ruas" texto="Nada em aberto por aqui. Viu um buraco? Uma foto e o lugar bastam." />)}
      </Secao>

      <Secao rotulo="Mais sentidos" titulo="O que mais gente enfrenta" texto="Problemas em aberto com mais pessoas dizendo “eu também passo por isso” ou “continua assim”.">
        {relatos && (sentidos.length ? (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {sentidos.map((r) => (
              <li key={r.id} className="min-w-0">
                <CartaoRelato r={r} aoVer={ver} extra={<span className="mt-1.5 block text-[11px] font-semibold text-(--area-tinta)">{r.confirmacoes + r.votos_aberto} pessoa{r.confirmacoes + r.votos_aberto === 1 ? '' : 's'} também {r.confirmacoes + r.votos_aberto === 1 ? 'passa' : 'passam'} por isso</span>} />
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-ink-muted">Ninguém confirmou um problema em aberto ainda. No mapa, abra um relato e toque em “Eu também passo por isso”.</p>)}
      </Secao>

      <Secao rotulo="Transporte" titulo="Ônibus e topic que falham no mesmo horário" texto="Linhas (ou bairros) em que o transporte não passou por volta da mesma hora em pelo menos 3 dias.">
        {relatos ? <PadroesDaArea area="ruas" relatos={rs} vazio="Nenhum padrão de transporte ainda." /> : <div className="shimmer h-32 rounded-2xl" />}
      </Secao>

      <Secao rotulo="Risco" titulo="Já causaram acidente ou queda" texto="Quem relatou disse que alguém já caiu ou bateu ali. É o que mais pesa num pedido de conserto urgente.">
        {relatos && <ListaRelatos relatos={rs.filter((r) => r.detalhes.acidente === 'Sim' && !r.resolvido_em)} aoVer={ver} max={6} vazio="Nenhum problema em aberto com acidente relatado." />}
      </Secao>

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="Depende de onde fica">
        <QuemResolve
          pergunta="Onde é o problema?"
          opcoes={[
            { rotulo: 'Rua ou calçada da cidade', orgaos: ['servicos', 'seinfra', 'ouvidoria'], nota: 'Conservação de rua e calçamento é da Prefeitura. Calçada em frente a imóvel costuma ser do dono, mas a fiscalização é municipal.' },
            { rotulo: 'Placa, faixa ou semáforo', orgaos: ['demutran', 'ouvidoria'], nota: 'Sinalização de trânsito dentro da cidade é do Demutran. Placa irregular (posta sem autorização, que confunde ou esconde outra) também é com ele.' },
            { rotulo: 'Ônibus ou topic', orgaos: ['demutran', 'ouvidoria'] },
            { rotulo: 'Rodovia CE', orgaos: ['sop', 'ceara155'], nota: 'Estrada com placa CE (como a CE-292) é do Governo do Ceará.' },
            { rotulo: 'Rodovia BR', orgaos: ['dnit'], nota: 'Estrada com placa BR é do Governo Federal (DNIT).' },
          ]}
        />
      </Secao>
    </PaginaArea>
  );
}
