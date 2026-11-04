'use client';

import { useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { AREAS } from '@/lib/areas';
import MapaServico, { useVer } from './MapaDinamico';
import { PadroesDaArea } from './Padroes';
import { Carregando, Barras, CabecalhoArea, Categorias, EscadaReclamacao, EuTambem, LinkCobrar, ListaRelatos, NoSeuBairro, PaginaArea, Secao, TempoDeResposta, VotoSituacao, contar } from './pecas';
import { aHora, semAcento } from '@/lib/padroes';
import { aberto, diasDesde, hojeIso, nomeLugar, useRelatos, type Relato } from './useRelatos';

// A repartição abriu hoje? Antes de sair de casa (e perder o dia de trabalho): se alguém disse que ela
// estava fechada hoje, e em quais dias da semana ela mais aparece fechada nas últimas 8 semanas.
// Escolhe-se pelo nome escrito nos relatos (grafias agrupadas sem acento).
const FECHADA = 'Repartição fechada no horário';
const SEMANA_LONGA = ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'];
function AbriuHoje({ relatos, aoVer }: { relatos: Relato[]; aoVer: (r: Relato) => void }) {
  const id = useId();
  const [escolhida, setEscolhida] = useState('');
  const grafia = new Map<string, string>();
  for (const r of relatos) { const n = nomeLugar(r.detalhes.reparticao); if (n && !grafia.has(semAcento(n))) grafia.set(semAcento(n), n); }
  const nomes = [...grafia.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  if (!nomes.length) return <p className="text-sm text-ink-muted">Nenhuma repartição citada pelo nome ainda. Ao relatar, escreva o nome dela: é assim que esta busca funciona.</p>;
  const fechadas = relatos.filter((r) => r.subtype === FECHADA && semAcento(nomeLugar(r.detalhes.reparticao) ?? '') === semAcento(escolhida));
  const deHoje = fechadas.filter((r) => r.occurred_on === hojeIso());
  // fechada de manhã, aberta à tarde: quem passou depois diz "já abriu" e o aviso deixa de assustar
  const alvo = deHoje.find((r) => aberto(r));
  const dias = [...new Set(fechadas.filter((r) => diasDesde(r.occurred_on) < 56).map((r) => r.occurred_on))];
  const porDia = Array.from({ length: 7 }, (_, d) => dias.filter((x) => new Date(x + 'T12:00:00Z').getUTCDay() === d).length);
  const max = Math.max(...porDia);
  const piores = max >= 2 ? porDia.flatMap((n, d) => (n === max ? [`${d === 0 || d === 6 ? 'aos' : 'às'} ${SEMANA_LONGA[d]}`] : [])) : [];
  return (
    <div className="card p-5 md:p-6">
      <label htmlFor={id} className="text-sm font-semibold">Repartição</label>
      <select id={id} value={escolhida} onChange={(e) => setEscolhida(e.target.value)} className="field max-w-full">
        <option value="">Escolha</option>
        {nomes.map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
      <p role="status" className="mt-4 text-sm">
        {escolhida && (deHoje.length
          ? alvo ? <><span className="font-semibold">Hoje alguém encontrou {escolhida} fechada{alvo.detalhes.hora ? ` ${aHora(alvo.detalhes.hora)}` : ' no horário'}.</span> Ligue antes de ir, se puder.</>
            : <>Hoje encontraram {escolhida} fechada, mas depois disseram que <span className="font-semibold">já abriu</span>.</>
          : <>Ninguém relatou {escolhida} fechada hoje.</>)}
        {escolhida && ` ${dias.length ? `Nas últimas 8 semanas, foi encontrada fechada em ${dias.length} ${dias.length === 1 ? 'dia' : 'dias'}${piores.length ? `, mais ${new Intl.ListFormat('pt-BR', { type: 'conjunction' }).format(piores)}` : ''}.` : 'Nenhum relato de fechada no horário nas últimas 8 semanas.'}`}
      </p>
      {escolhida && (
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          {alvo
            ? <><EuTambem key={alvo.id} r={alvo} rotulo="Também encontrei fechada" /><button type="button" onClick={() => aoVer(alvo)} className="text-sm font-semibold underline decoration-white/25 underline-offset-4">Ver no mapa</button></>
            : <Link href={`/relatar?${new URLSearchParams({ area: 'outros', tipo: FECHADA, reparticao: escolhida })}`} className="btn-area">Encontrei fechada</Link>}
        </div>
      )}
      {escolhida && alvo && <VotoSituacao key={alvo.id} id={alvo.id} continua="Continua fechada" resolveu="Já abriu" className="mt-4 max-w-sm" />}
    </div>
  );
}

export default function PaginaOutros() {
  const { relatos, erro } = useRelatos('outros', 365);
  const [foco, ver] = useVer();
  const ano = useMemo(() => (relatos ?? []).filter((r) => diasDesde(r.occurred_on) <= 365), [relatos]);
  // "Secretaria de Saúde" e "Secretaria de Saude" são uma barra só, com o primeiro nome escrito
  const reparticoes = useMemo(() => {
    const nomes = new Map<string, string>();
    // grafias de todos os relatos (também dos abertos de mais de um ano, que precisam do documento)
    for (const r of relatos ?? []) { const n = nomeLugar(r.detalhes.reparticao); if (n && !nomes.has(semAcento(n))) nomes.set(semAcento(n), n); }
    const nome = (r: (typeof ano)[number]) => { const n = nomeLugar(r.detalhes.reparticao); return n && nomes.get(semAcento(n)); };
    // as que têm algo em aberto ganham o documento para levar ao balcão ou à Ouvidoria
    return { barras: contar(ano, nome), abertas: [...new Set((relatos ?? []).filter((r) => aberto(r)).map(nome).filter((n): n is string => !!n))].slice(0, 6) };
  }, [ano, relatos]);
  return (
    <PaginaArea area="outros">
      <CabecalhoArea
        area="outros"
        erro={erro}
        titulo={<>Serviço público que <span className="t-carimbo">não funcionou</span>.</>}
        texto="Repartição fechada no horário, atendimento que demorou o dia todo, prédio público sem rampa. O que não cabe nas outras áreas entra aqui."
        aoVivo={relatos ? `${ano.length} ${ano.length === 1 ? 'relato' : 'relatos'} no último ano` : 'carregando…'}
      />
      <Secao rotulo="Seu bairro" titulo="No seu bairro">
        {relatos ? <NoSeuBairro relatos={relatos} aoVer={ver} vazio="Nenhum problema de atendimento em aberto no seu bairro." /> : <Carregando erro={erro} className="h-16" />}
      </Secao>
      <Secao rotulo="Por tipo" titulo="O que mais aparece">
        {relatos ? <Categorias area="outros" relatos={ano} /> : <Carregando erro={erro} className="h-24" />}
      </Secao>
      <Secao id="mapa-area" rotulo="Mapa" titulo="Onde">
        <MapaServico relatos={relatos} erro={erro} area="outros" foco={foco} />
      </Secao>
      <Secao rotulo="Hoje" titulo="A repartição abriu hoje?" texto="Antes de sair de casa: veja se alguém encontrou a repartição fechada hoje, e em que dias da semana isso mais acontece.">
        {relatos ? <AbriuHoje relatos={relatos} aoVer={ver} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>
      <Secao rotulo="Repartições" titulo="Onde o atendimento mais falha" texto="Pelo nome que quem relatou escreveu. Relato sem o nome da repartição fica de fora.">
        {relatos ? <div className="card p-6"><Barras linhas={reparticoes.barras} vazio="Nenhuma repartição citada pelo nome ainda." /></div> : <Carregando erro={erro} className="h-32" />}
        {reparticoes.abertas.length > 0 && (
          <div className="mt-4">
            <p className="text-sm font-semibold">Documento para cobrar, repartição por repartição</p>
            <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2">{reparticoes.abertas.map((n) => <li key={n}><LinkCobrar area="outros" lugar={n} rotulo={n} /></li>)}</ul>
          </div>
        )}
      </Secao>
      <Secao rotulo="Padrões" titulo="Repartição fechada sempre no mesmo dia" texto="A mesma repartição fechada no horário, no mesmo dia da semana, em pelo menos 3 das últimas 8 semanas.">
        {relatos ? <PadroesDaArea area="outros" relatos={relatos} vazio="Nada se repetiu ainda." /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      <Secao rotulo="Recentes" titulo="Últimos relatos">
        {relatos ? <ListaRelatos relatos={relatos} aoVer={ver} vazio="Nenhum relato por enquanto." /> : <Carregando erro={erro} className="h-32" />}
      </Secao>
      <Secao rotulo="Prazo" titulo="Quanto tempo leva para resolver" texto="Do relato até alguém dizer que resolveu, entre os casos já resolvidos.">
        {relatos ? <TempoDeResposta relatos={relatos} grupo={(r) => AREAS.outros.categorias[r.category as keyof typeof AREAS.outros.categorias]?.label} ordem={Object.values(AREAS.outros.categorias).map((c) => c.label)} vazio="Ainda não há casos resolvidos para medir." /> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="Os canais que valem para tudo">
        <EscadaReclamacao passos={[
          { orgao: 'ouvidoria', quando: 'Serviço da Prefeitura: a Ouvidoria não pode recusar e tem 30 dias.' },
          { orgao: 'ceara155', quando: 'Órgão do Governo do Estado: Ceará Transparente.' },
          { orgao: 'defensoria', quando: 'Direito negado (saúde, educação, assistência): orientação de graça.' },
          { orgao: 'mpce', quando: 'Problema coletivo que ninguém resolve: Ministério Público.' },
        ]} />
      </Secao>
    </PaginaArea>
  );
}
