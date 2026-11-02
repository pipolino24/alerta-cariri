'use client';

import MapaServico, { useVer } from './MapaDinamico';
import { AlertaRisco, CabecalhoArea, EscadaReclamacao, ListaRelatos, Numero, PaginaArea, PontosQueVoltam, QuemResolve, Secao } from './pecas';
import { useRelatos, type Relato } from './useRelatos';

// Porcentagem de "Sim" entre quem respondeu Sim ou Não (quem não respondeu ou não sabe fica fora).
function pct(rs: Relato[], campo: string) {
  const base = rs.filter((r) => r.detalhes[campo] === 'Sim' || r.detalhes[campo] === 'Não');
  return base.length ? `${Math.round((base.filter((r) => r.detalhes[campo] === 'Sim').length / base.length) * 100)}%` : '—';
}
const respondeu = (rs: Relato[], campo: string) => rs.filter((r) => r.detalhes[campo] === 'Sim' || r.detalhes[campo] === 'Não').length;

// Mês a mês: o que só aparece com chuva (drenagem) e o que corre sempre (rede de esgoto).
function ChuvaOuSempre({ relatos }: { relatos: Relato[] }) {
  const meses = Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (5 - i)); return d.toLocaleDateString('sv-SE').slice(0, 7); });
  const dados = meses.map((m) => {
    const rs = relatos.filter((r) => r.occurred_on.startsWith(m));
    // quem não respondeu (ou não sabe) não vira "sempre": fica numa faixa própria
    return { m, chuva: rs.filter((r) => r.detalhes.chuva === 'Sim').length, sempre: rs.filter((r) => r.detalhes.chuva === 'Não').length, semResposta: rs.filter((r) => r.detalhes.chuva !== 'Sim' && r.detalhes.chuva !== 'Não').length };
  });
  const max = Math.max(1, ...dados.map((d) => d.chuva + d.sempre + d.semResposta));
  const nome = (m: string) => new Date(m + '-15').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  return (
    <div className="card p-5">
      <div role="img" aria-label={`Relatos por mês: ${dados.map((d) => `${nome(d.m)}, ${d.sempre} todo dia, ${d.chuva} só com chuva, ${d.semResposta} sem resposta`).join('; ')}.`} className="flex h-44 items-end gap-3 border-b border-white/10">
        {dados.map((d, i) => (
          <div key={d.m} className="flex h-full flex-1 flex-col justify-end">
            <div className="coluna rounded-t-md bg-white/15" style={{ height: `${(d.semResposta / max) * 100}%`, animationDelay: `${i * 70}ms` }} />
            <div className="coluna bg-[#5EEAD4]" style={{ height: `${(d.chuva / max) * 100}%`, animationDelay: `${i * 70 + 30}ms` }} />
            <div className="coluna bg-[#B08968]" style={{ height: `${(d.sempre / max) * 100}%`, animationDelay: `${i * 70 + 60}ms` }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-3">{dados.map((d) => <span key={d.m} className="flex-1 text-center text-xs capitalize text-ink-muted">{nome(d.m)}</span>)}</div>
      <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm bg-[#B08968]" />corre sempre (rede de esgoto)</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm bg-[#5EEAD4]" />só quando chove (drenagem)</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm bg-white/15" />não respondeu</span>
      </p>
    </div>
  );
}

export default function PaginaEsgoto() {
  const { relatos, erro } = useRelatos('esgoto');
  const [foco, ver] = useVer();
  const rs = relatos ?? [];

  return (
    <PaginaArea area="esgoto">
      <CabecalhoArea
        area="esgoto"
        erro={erro}
        titulo="Esgoto na rua não é normal."
        texto="Esgoto a céu aberto, rede que transborda, bueiro entupido, alagamento. O Crato tem concessão de esgoto: existe uma empresa contratada para isso, e ela pode ser cobrada."
        aoVivo={relatos ? `${rs.filter((r) => !r.resolvido_em).length} problemas em aberto nos últimos 6 meses` : 'carregando…'}
      />
      <AlertaRisco itens={[
        { texto: 'Alagamento com risco ou água entrando em casa?', numero: '153', quem: 'a Defesa Civil' },
        { texto: 'Alguém caiu num bueiro ou cratera?', numero: '193', quem: 'os Bombeiros' },
      ]} />

      <Secao rotulo="Em números" titulo="Como é o problema">
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Numero rotulo="Relatos em 6 meses" valor={rs.length} />
          <Numero rotulo="Só quando chove" valor={pct(rs, 'chuva')} nota={`entre ${respondeu(rs, 'chuva')} que responderam`} />
          <Numero rotulo="Entra nas casas" valor={pct(rs, 'dentro')} nota={`entre ${respondeu(rs, 'dentro')} que responderam`} />
          <Numero rotulo="Risco de queda" valor={pct(rs, 'risco')} nota={`entre ${respondeu(rs, 'risco')} que responderam`} />
        </dl>
      </Secao>

      <Secao rotulo="Chuva ou sempre" titulo="Esgoto ou água da chuva?" texto="Quando o problema só aparece com chuva, a falha costuma ser da drenagem (Prefeitura). Quando corre todo dia, é rede de esgoto (concessionária).">
        {relatos ? <ChuvaOuSempre relatos={rs} /> : <div className="shimmer h-56 rounded-2xl" />}
      </Secao>

      <Secao id="mapa-area" rotulo="Mapa" titulo="Onde corre esgoto">
        <MapaServico relatos={relatos} area="esgoto" foco={foco} />
      </Secao>

      <Secao rotulo="Urgente" titulo="Esgoto entrando em casa" texto="Problemas em aberto em que quem relatou disse que o esgoto chega dentro das casas. É o que mais pesa num pedido à concessionária e à ARCE.">
        {relatos && <ListaRelatos relatos={rs.filter((r) => r.detalhes.dentro === 'Sim' && !r.resolvido_em)} aoVer={ver} max={6} vazio="Nenhum caso em aberto de esgoto entrando em casa." />}
      </Secao>

      <Secao rotulo="Risco de queda" titulo="Bueiro sem tampa e cratera" texto="Buraco aberto em rua ou calçada, em aberto. Com risco para alguém agora, ligue 153.">
        {relatos && <ListaRelatos relatos={rs.filter((r) => (r.subtype === 'Bueiro sem tampa' || r.subtype === 'Cratera ou erosão depois da chuva' || r.detalhes.risco === 'Sim') && !r.resolvido_em)} aoVer={ver} max={6} vazio="Nenhum bueiro sem tampa ou cratera em aberto." />}
      </Secao>

      <Secao rotulo="Pontos que voltam" titulo="O mesmo lugar, de novo" texto="Relatos a menos de 200 metros um do outro. Esgoto que volta sempre no mesmo ponto costuma ser rede subdimensionada ou ligação irregular.">
        {relatos && <PontosQueVoltam relatos={rs} aoVer={ver} vazio="Nenhum ponto com relatos repetidos ainda." />}
      </Secao>

      <Secao rotulo="Recentes" titulo="Últimos relatos">
        {relatos && <ListaRelatos relatos={rs} aoVer={ver} vazio="Nenhum relato de esgoto ou drenagem no período." />}
      </Secao>

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="Esgoto ou água da chuva?">
        <QuemResolve
          pergunta="O que é?"
          opcoes={[
            { rotulo: 'Esgoto', orgaos: ['ambiental', 'arce'], nota: 'A Ambiental Crato é a empresa privada que presta o serviço de esgoto ao município, por concessão. Ela responde à agência reguladora (ARCE).' },
            { rotulo: 'Bueiro e chuva', orgaos: ['servicos', 'defesaCivil'], nota: 'Galeria de água de chuva e bueiro são da Prefeitura. Alagamento com risco: Defesa Civil, 153.' },
          ]}
        />
        <div className="mt-8">
          <EscadaReclamacao passos={[
            { orgao: 'ambiental', quando: 'Primeiro: a concessionária, 24 horas. Anote o protocolo.' },
            { orgao: 'arce', quando: 'Não resolveu no prazo: a agência que regula a concessão.' },
            { orgao: 'ouvidoria', quando: 'A Prefeitura é a dona do contrato e também responde.' },
            { orgao: 'mpce', quando: 'Esgoto que atinge muita gente e segue sem solução: Ministério Público.' },
          ]} />
        </div>
      </Secao>
    </PaginaArea>
  );
}
