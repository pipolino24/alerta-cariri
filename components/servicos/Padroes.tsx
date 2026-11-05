'use client';

import { useMemo } from 'react';
import { AREAS, FALTA_DAGUA, type AreaId } from '@/lib/areas';
import { falhaDeColeta } from '@/lib/coleta';
import { acharBairro, bairroOuDistrito } from '@/lib/bairros'; // num sítio, "o ônibus não passa às 6h" pode ser a rotina de quem espera sozinho
import { chaveEscola, nomeLinha, padroesPorDiaDaSemana, padroesPorHora, porVolta, semAcento, type Padrao } from '@/lib/padroes';
import { contar } from './pecas';
import { fechadoHoje, unidadePorNome } from '@/lib/unidades-saude';
import { diaDeAula, diaDeLinha, ehDiaUtil, hojeIso, nomeLugar, soUmaCasa, type Relato } from './useRelatos';

const postoAberto = (r: Relato) => {
  const h = unidadePorNome(r.detalhes.unidade)?.horario;
  return !fechadoHoje(h, new Date(`${r.occurred_on}T12:00:00Z`).getUTCDay()) && !(fechadoHoje(h, 0) && !ehDiaUtil(r.occurred_on));
};

// O que procurar em cada serviço: que relatos, agrupados por quê, por hora ou dia da semana.
// porTipo: procura o padrão de cada tipo de problema separado ("a mesma falta"): sem professor numa
// segunda e sem merenda na outra não são "sem professor às segundas".
type Regra = { tipo: 'hora' | 'semana'; filtro: (r: Relato) => boolean; chave: (r: Relato) => string | undefined; frase?: string; porTipo?: boolean; normal?: (k: string) => string };
const FALTA = FALTA_DAGUA;
// Só em bairro ou distrito: num sítio, o padrão com o nome e o horário é a rotina de uma família
const bairroOficial = (r: Relato) => (bairroOuDistrito(r.neighborhood) ? r.neighborhood : undefined);
// Num sítio, "Topic do Baixio às 5h40" é a rotina de uma família: fora de bairro da lista, só linha com número ou entre cidades.
// (escrito na linha, "Topic Sítio Baixio" também aponta)
const linhaDoPadrao = (r: Relato) => { const lido = nomeLinha(r.detalhes.linha); const n = lido && !/\b(?:s[ií]tio|fazenda|ch[aá]cara|casa)\b/i.test(lido) ? lido : undefined; return acharBairro(r.neighborhood) ? n ?? r.neighborhood : n && /^Linha \d| x /.test(n) ? n : undefined; };
export const REGRAS: Partial<Record<AreaId, Regra[]>> = {
  agua: [
    // a hora é a que notaram, em geral ao acordar: não diz quando a água some
    { tipo: 'hora', filtro: (r) => FALTA.has(r.subtype) && !soUmaCasa(r), chave: bairroOficial, frase: 'notam a falta ou a água fraca' },
    { tipo: 'semana', filtro: (r) => FALTA.has(r.subtype) && !soUmaCasa(r), chave: bairroOficial, frase: 'fica sem água ou com água fraca' },
  ],
  // mau cheiro na mesma hora, em dias diferentes, costuma ser bomba ou extravasor, não um vazamento solto
  esgoto: [{ tipo: 'hora', filtro: (r) => r.subtype === 'Mau cheiro', chave: bairroOficial, frase: 'tem mau cheiro' }],
  // posto fechado não é falha: "às segundas, 3 de 8" saía de duas segundas de feriado, e "aos sábados", de um posto que não abre.
  // Hospital e CAPS III, que abrem todo dia, seguem contando
  saude: [{ tipo: 'semana', filtro: (r) => (r.category === 'saude_atendimento' || r.category === 'saude_insumos') && postoAberto(r), chave: (r) => unidadePorNome(r.detalhes.unidade)?.nome ?? r.detalhes.unidade, porTipo: true }],
  iluminacao: [{ tipo: 'hora', filtro: (r) => (r.subtype === 'Falta de energia' || r.subtype === 'Energia oscilando') && !soUmaCasa(r), chave: bairroOficial, frase: 'fica sem energia ou com energia oscilando' }],
  limpeza: [{ tipo: 'semana', filtro: (r) => falhaDeColeta(r), chave: bairroOficial, frase: 'a coleta falhou' }],
  // turma sem professor sempre no mesmo dia da semana é o horário de um professor, e merenda ruim às terças, o de uma merendeira: não vira padrão público
  // transporte de domingo e merenda de sábado não são falha: nesses dias não tem aula
  educacao: [{ tipo: 'semana', filtro: (r) => diaDeAula(r.occurred_on) && r.category !== 'educacao_estrutura' && r.subtype !== 'Transporte escolar em mau estado' && r.subtype !== 'Turma sem professor' && r.subtype !== 'Merenda ruim' && r.subtype !== 'Falta de vaga em creche ou escola', chave: (r) => nomeLugar(r.detalhes.escola), normal: chaveEscola, porTipo: true }],
  ruas: [{ tipo: 'hora', filtro: (r) => r.subtype === 'Ônibus ou topic não passou' && diaDeLinha(r.occurred_on), chave: linhaDoPadrao, frase: 'o ônibus ou a topic não passa' }],
  // som alto que volta na mesma noite da semana (a hora saiu: era a rotina de um vizinho); queimada de lixo costuma ter hora.
  // Só em bairro da lista: num sítio, o nome e o dia apontam a casa
  ambiente: [
    { tipo: 'semana', filtro: (r) => r.subtype === 'Som alto recorrente', chave: bairroOficial, frase: 'tem som alto' },
    { tipo: 'hora', filtro: (r) => r.subtype === 'Queimada' || r.subtype === 'Fumaça ou cheiro forte', chave: bairroOficial, frase: 'tem queimada ou fumaça' },
  ],
  outros: [{ tipo: 'semana', filtro: (r) => r.subtype === 'Repartição fechada no horário' && ehDiaUtil(r.occurred_on), chave: (r) => nomeLugar(r.detalhes.reparticao), frase: 'fechada no horário' }], // sem o nome, fica de fora (repartições diferentes do mesmo bairro não são "a mesma")
};

const MEDICO = /^falta de (?:médico|especialista)$/i;

export type PadraoDescrito = Padrao & { area: AreaId; frase: string };

// Todos os padrões de uma área. Sem frase fixa, usa o problema mais citado daquele lugar.
export function padroesDaArea(area: AreaId, relatos: Relato[], hoje = hojeIso()): PadraoDescrito[] {
  const out: PadraoDescrito[] = [];
  for (const regra of REGRAS[area] ?? []) {
    const todos = relatos.filter(regra.filtro);
    // (sem Map.groupBy: ainda falta em iPhone com iOS 16)
    const porTipo = new Map<string, Relato[]>();
    // push, não cópia: copiar a lista a cada relato era quadrático nos tipos com muitos relatos
    // num posto pequeno, "falta de médico às segundas" é o horário de uma pessoa, como o do professor na escola: médico e especialista viram "falta atendimento"
    for (const r of todos) { const k = MEDICO.test(r.subtype) ? 'atendimento' : r.subtype; const g = porTipo.get(k); if (g) g.push(r); else porTipo.set(k, [r]); }
    for (const rs of regra.porTipo ? [...porTipo.values()] : [todos]) {
      const achados = regra.tipo === 'hora' ? padroesPorHora(rs, regra.chave, hoje, { separados: area === 'agua' }) : padroesPorDiaDaSemana(rs, regra.chave, hoje, { normal: regra.normal, comFeriado: area === 'agua' });
      for (const p of achados) {
        // sem frase fixa: o problema mais citado NOS DIAS do padrão, naquele lugar
        const dias = new Set(p.dias);
        const frase = regra.frase ?? (contar(rs.filter((r) => (regra.normal ?? semAcento)(regra.chave(r)?.trim() ?? '') === (regra.normal ?? semAcento)(p.chave) && dias.has(r.occurred_on)), (r) => r.subtype, 1)[0]?.rotulo.toLowerCase() ?? 'problema relatado');
        out.push({ ...p, area, frase: MEDICO.test(frase) ? 'falta atendimento' : frase });
      }
    }
  }
  // ordem de tempo (o padrão visto mais recentemente primeiro), nunca "o bairro que mais falha"
  return out.sort((a, b) => b.ultimo.localeCompare(a.ultimo) || a.chave.localeCompare(b.chave, 'pt-BR'));
}

const data = (iso: string) => iso.split('-').reverse().slice(0, 2).join('/');
const unidade = (p: Padrao) => (p.tipo === 'hora' ? 'dias' : p.quando.replace(/^(às|aos) /, ''));
// "dos últimos 30 dias", "dos últimos 8 sábados", "das últimas 8 segundas"
const ultimos = (p: Padrao) => (p.tipo === 'hora' || p.quando.startsWith('aos') ? 'dos últimos' : 'das últimas');

// A hora só diz algo do fato na falta d'água (a hora em que notaram) e no som alto. Nas outras, é a hora em que a pessoa relatou:
// "a coleta não passa aos domingos, por volta das 15h20" não diz nada sobre o caminhão.
const HORA_DO_FATO = new Set<AreaId>(['agua', 'ambiente']);
// Um padrão: a frase e a fita com cada dia (ou semana) observado.
export function LinhaPadrao({ p, mostrarArea = false, acao }: { p: PadraoDescrito; mostrarArea?: boolean; acao?: React.ReactNode }) {
  // som alto aponta um vizinho: a fita e a última data seriam a rotina dele numa lista pública
  const somAlto = p.frase === 'tem som alto';
  return (
    <li className="py-4">
      <p className="text-sm leading-relaxed">
        {mostrarArea && <span className="font-semibold" style={{ color: `color-mix(in oklab, ${AREAS[p.area].cor} var(--tinta), #000)` }}>{AREAS[p.area].curto}. </span>}
        <span className="font-semibold">{p.chave}</span>: {p.frase} {p.quando}
        {p.tipo === 'semana' && p.hora && HORA_DO_FATO.has(p.area) ? `, ${p.area === 'agua' ? 'notada ' : ''}${porVolta(p.hora)}` : ''}.
      </p>
      <p className="mt-0.5 text-xs text-ink-muted">Em {p.vezes} {ultimos(p)} {p.de} {unidade(p)}{somAlto ? '' : `; a última em ${data(p.ultimo)}`}.</p>
      {!somAlto && <div role="img" aria-label={`Aconteceu em ${p.vezes} de ${p.de} ${unidade(p)}`} className={`mt-2 grid gap-[3px] ${p.tipo === 'hora' ? 'grid-cols-[repeat(30,minmax(0,1fr))] max-w-md' : 'grid-cols-8 max-w-[220px]'}`}>
        {p.marcas.map((m, i) => (
          <span key={i} className={`h-2.5 rounded-[2px] ${m ? 'bg-(--area-tinta)' : 'bg-white/8'}`} style={(mostrarArea ? { '--area': AREAS[p.area].cor } : {}) as React.CSSProperties} />
        ))}
      </div>}
      {acao && <div className="mt-2 text-xs font-semibold">{acao}</div>}
    </li>
  );
}

export function PadroesDaArea({ area, relatos, vazio, acao }: { area: AreaId; relatos: Relato[]; vazio: string; acao?: (p: PadraoDescrito) => React.ReactNode }) {
  const lista = useMemo(() => padroesDaArea(area, relatos).slice(0, 8), [area, relatos]);
  if (!lista.length) return <p className="text-sm text-ink-muted">{vazio}</p>;
  return <ul className="divide-y divide-white/8 border-y border-white/8">{lista.map((p) => <LinhaPadrao key={`${p.tipo}${p.chave}${p.quando}${p.frase}`} p={p} acao={acao?.(p)} />)}</ul>;
}
