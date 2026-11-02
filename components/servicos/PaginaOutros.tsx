'use client';

import { useMemo } from 'react';
import MapaServico, { useVer } from './MapaDinamico';
import { PadroesDaArea } from './Padroes';
import { Barras, CabecalhoArea, Categorias, EscadaReclamacao, ListaRelatos, PaginaArea, Secao, contar } from './pecas';
import { diasDesde, nomeLugar, useRelatos } from './useRelatos';

export default function PaginaOutros() {
  const { relatos, erro } = useRelatos('outros', 365);
  const [foco, ver] = useVer();
  const ano = useMemo(() => (relatos ?? []).filter((r) => diasDesde(r.occurred_on) <= 365), [relatos]);
  return (
    <PaginaArea area="outros">
      <CabecalhoArea
        area="outros"
        erro={erro}
        titulo="Serviço público que não funcionou."
        texto="Repartição fechada no horário, atendimento que demorou o dia todo, prédio público sem rampa. O que não cabe nas outras áreas entra aqui."
        aoVivo={relatos ? `${ano.length} relatos no último ano` : 'carregando…'}
      />
      <Secao rotulo="Por tipo" titulo="O que mais aparece">
        <Categorias area="outros" relatos={relatos ?? []} />
      </Secao>
      <Secao id="mapa-area" rotulo="Mapa" titulo="Onde">
        <MapaServico relatos={relatos} area="outros" foco={foco} />
      </Secao>
      <Secao rotulo="Repartições" titulo="Onde o atendimento mais falha" texto="Pelo nome que quem relatou escreveu. Relato sem o nome da repartição fica de fora.">
        {relatos && <div className="card p-6"><Barras linhas={contar(ano, (r) => nomeLugar(r.detalhes.reparticao))} vazio="Nenhuma repartição citada pelo nome ainda." /></div>}
      </Secao>
      <Secao rotulo="Padrões" titulo="Repartição fechada sempre no mesmo dia" texto="A mesma repartição fechada no horário, no mesmo dia da semana, em pelo menos 3 das últimas 8 semanas.">
        {relatos ? <PadroesDaArea area="outros" relatos={relatos} vazio="Nenhum padrão ainda." /> : <div className="shimmer h-32 rounded-2xl" />}
      </Secao>

      <Secao rotulo="Recentes" titulo="Últimos relatos">
        {relatos && <ListaRelatos relatos={relatos} aoVer={ver} vazio="Nenhum relato por enquanto." />}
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
