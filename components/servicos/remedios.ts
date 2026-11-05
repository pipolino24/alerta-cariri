import { chaveRemedio, nomeRemedio } from '@/lib/padroes';
import { unidadePorNome } from '@/lib/unidades-saude';
import { aberto, diasDesde, type Relato } from './useRelatos';

// Remédio ou vacina que faltou nos últimos 30 dias, e em quais unidades (a mais recente primeiro).
// Quem precisa de insulina quer saber onde faltou, não só quantas vezes.
export function remediosEmFalta(relatos: Relato[]) {
  const m = new Map<string, { nome: string; onde: Map<string, { n: number; alvo: Relato }> }>();
  for (const r of relatos) {
    // só o que segue em falta: votado como resolvido, sai daqui (a ficha já dizia "em aberto 0")
    const nome = (r.subtype === 'Falta de remédio' || r.subtype === 'Falta de vacina') && diasDesde(r.occurred_on) < 30 && aberto(r) ? nomeRemedio(r.detalhes.remedio) : undefined;
    const k = chaveRemedio(nome);
    if (!nome || !k) continue;
    // sem unidade, o lugar seria o bairro ou um sítio digitado à mão. "USF Seminario" (relato antigo) e "USF Seminário" são um lugar só
    const lugar = r.detalhes.unidade && (unidadePorNome(r.detalhes.unidade)?.nome ?? r.detalhes.unidade);
    if (!lugar) continue;
    const g = m.get(k) ?? { nome, onde: new Map<string, { n: number; alvo: Relato }>() };
    const l = g.onde.get(lugar);
    g.onde.set(lugar, { n: (l?.n ?? 0) + 1, alvo: l && l.alvo.occurred_on >= r.occurred_on ? l.alvo : r });
    m.set(k, g);
  }
  // o nome do remédio diz a doença: com um relato só naquele posto (mesmo que outro posto também cite), aponta quem foi buscar
  return [...m.values()]
    .map((g) => ({ nome: g.nome, onde: [...g.onde.entries()].filter(([, l]) => l.n >= 2).sort((a, b) => b[1].alvo.occurred_on.localeCompare(a[1].alvo.occurred_on)) }))
    .filter((g) => g.onde.length)
    .sort((a, b) => b.onde.length - a.onde.length || a.nome.localeCompare(b.nome, 'pt-BR'))
    .slice(0, 8);
}
