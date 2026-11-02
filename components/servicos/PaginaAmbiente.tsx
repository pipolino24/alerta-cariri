'use client';

import MapaServico, { useVer } from './MapaDinamico';
import { AlertaRisco, Barras, CabecalhoArea, Categorias, ListaRelatos, PaginaArea, PontosQueVoltam, QuemResolve, Secao, contar } from './pecas';
import { diasDesde, useRelatos, type Relato } from './useRelatos';

// Queimada e fumaça mês a mês, num ano: no Cariri a seca (segundo semestre) aparece aqui.
function FogoNoAno({ relatos }: { relatos: Relato[] }) {
  const meses = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (11 - i)); return d.toLocaleDateString('sv-SE').slice(0, 7); });
  const fogo = relatos.filter((r) => r.subtype === 'Queimada' || r.subtype === 'Fumaça ou cheiro forte');
  const n = meses.map((m) => fogo.filter((r) => r.occurred_on.startsWith(m)).length);
  const max = Math.max(1, ...n);
  const nome = (m: string) => new Date(m + '-15').toLocaleDateString('pt-BR', { month: 'narrow' });
  return (
    <div className="card p-5">
      <div role="img" aria-label={`Queimada e fumaça por mês: ${meses.map((m, i) => `${new Date(m + '-15').toLocaleDateString('pt-BR', { month: 'long' })}, ${n[i]}`).join('; ')}.`} className="flex h-36 items-end gap-1.5 border-b border-white/10">
        {n.map((v, i) => <div key={meses[i]} className="coluna flex-1 rounded-t-md bg-[#FB923C]" style={{ height: v ? `${Math.max(6, (v / max) * 100)}%` : '2px', animationDelay: `${i * 40}ms` }} title={`${v}`} />)}
      </div>
      <div className="mt-2 flex gap-1.5">{meses.map((m) => <span key={m} className="flex-1 text-center text-xs text-ink-muted first-letter:uppercase">{nome(m)}</span>)}</div>
    </div>
  );
}


export default function PaginaAmbiente() {
  const { relatos, erro } = useRelatos('ambiente', 365);
  const [foco, ver] = useVer();
  const rs = relatos ?? [];
  // "acontecendo agora" só vale para hoje e ontem
  const agora = rs.filter((r) => r.detalhes.agora === 'Sim' && diasDesde(r.occurred_on) <= 1 && !r.resolvido_em);
  // árvore que pode cair: em aberto, as com risco declarado primeiro, depois as mais antigas
  const arvores = rs.filter((r) => ['Árvore com risco de cair', 'Poda perto da fiação'].includes(r.subtype) && !r.resolvido_em)
    .sort((a, b) => Number(b.detalhes.risco === 'Sim') - Number(a.detalhes.risco === 'Sim') || a.occurred_on.localeCompare(b.occurred_on));

  return (
    <PaginaArea area="ambiente">
      <CabecalhoArea
        area="ambiente"
        erro={erro}
        titulo="O verde do Crato também se relata."
        texto="Aos pés da Chapada do Araripe: árvore com risco, queimada, lixo no riacho, som alto toda noite, escorpião, animal abandonado."
        aoVivo={relatos ? (agora.length ? `${agora.length} acontecendo agora` : 'nada relatado como “acontecendo agora”') : 'carregando…'}
      />
      <AlertaRisco itens={[
        { texto: 'Fogo agora, perto de casas ou da mata?', numero: '193', quem: 'os Bombeiros' },
        { texto: 'Árvore caída na fiação ou sobre a rua?', numero: '153', quem: 'a Defesa Civil' },
      ]} />

      {agora.length > 0 && (
        <Secao rotulo="Agora" titulo="Acontecendo agora">
          <ListaRelatos relatos={agora} aoVer={ver} />
        </Secao>
      )}

      <Secao rotulo="Árvores" titulo="Árvores que podem cair" texto="Em aberto, primeiro as que quem relatou disse que ameaçam casa, fiação ou gente. Poda perto do fio é com a Enel; árvore na rua, com a Prefeitura.">
        {relatos && <ListaRelatos relatos={arvores} aoVer={ver} max={6} vazio="Nenhuma árvore com risco em aberto." />}
      </Secao>

      <Secao rotulo="Por tipo" titulo="Árvores, poluição e animais">
        <Categorias area="ambiente" relatos={rs} />
      </Secao>

      <Secao rotulo="Fogo" titulo="Queimada e fumaça ao longo do ano" texto="Os últimos 12 meses. Fogo em terreno e na mata se concentra na seca; ver o padrão ajuda a cobrar fiscalização antes do pico.">
        {relatos ? <FogoNoAno relatos={rs} /> : <div className="shimmer h-48 rounded-2xl" />}
      </Secao>

      <Secao rotulo="Som alto" titulo="Quando o som alto incomoda">
        {relatos && (
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <div className="card p-6"><Barras linhas={contar(rs, (r) => r.detalhes.quando_som)} vazio="Nenhum relato de som alto com horário informado." /></div>
            <div>
              <p className="mb-3 text-sm font-semibold">Onde volta a acontecer</p>
              <PontosQueVoltam relatos={rs.filter((r) => r.subtype === 'Som alto recorrente')} aoVer={ver} vazio="Nenhum lugar com relatos repetidos de som alto." />
            </div>
          </div>
        )}
      </Secao>

      <Secao id="mapa-area" rotulo="Mapa" titulo="Onde">
        <MapaServico relatos={relatos} area="ambiente" foco={foco} />
      </Secao>

      <Secao rotulo="Recentes" titulo="Últimos relatos">
        {relatos && <ListaRelatos relatos={rs} aoVer={ver} vazio="Nenhum relato ambiental no período." />}
      </Secao>

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="Cada problema, um caminho">
        <QuemResolve
          pergunta="Do que se trata?"
          opcoes={[
            { rotulo: 'Árvore ou queimada', orgaos: ['meioAmbiente', 'bombeiros'], nota: 'Poda perto da fiação energizada é com a Enel. Corte de árvore sem autorização é infração ambiental.' },
            { rotulo: 'Som alto ou poluição', orgaos: ['meioAmbiente', 'ouvidoria'], nota: 'Som alto de madrugada também pode ser perturbação do sossego: aí é caso de polícia (190).' },
            { rotulo: 'Escorpião, mosquito ou animal', orgaos: ['zoonoses', 'meioAmbiente'], nota: 'O Centro de Zoonoses é da Secretaria Municipal de Saúde. Picada de escorpião é caso de saúde: procure logo a UPA ou o hospital, ou ligue 192.' },
          ]}
        />
      </Secao>
    </PaginaArea>
  );
}
