import { AREAS, CATEGORIAS, type AreaId } from './areas.ts';

// Dados abertos só AGREGADOS: contagem por mês, bairro e categoria. Sem ponto, sem
// texto livre, sem dia: poucos pontos conhecidos já bastam para reidentificar um
// conjunto (Kounadi & Leitner), e planilha de relato por relato circula fácil demais.
// Célula com menos de K relatos sai como "<3", como nas estatísticas oficiais.
export const K = 3;

type Relato = { properties: Record<string, string | null> };

export const COLUNAS = [
  ['mes', 'Mês do fato (AAAA-MM). Casos sensíveis entram pelo mês, como no mapa'],
  ['bairro', 'Bairro ou localidade informada por quem relatou. "Outra localidade" junta crimes e casos sensíveis fora da lista de bairros, para não apontar um sítio, e caso sensível com menos de 3 no mês, no bairro e na categoria'],
  ['area', 'Segurança ou o serviço público (água, esgoto, saúde, ruas…)'],
  ['categoria', 'Grupo do relato dentro da área (não é tipificação jurídica)'],
  ['relatos', `Quantos relatos publicados. Abaixo de ${K}, aparece "<${K}"`],
] as const;

// Bairro digitado à mão pode começar com = + - @: a planilha leria como fórmula.
const texto = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
const celula = (v: string | number) => {
  const s = String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function contagens(relatos: Relato[]) {
  const m = new Map<string, number>();
  for (const { properties: p } of relatos) {
    const chave = [p.occurred_on?.slice(0, 7) ?? '', p.neighborhood ?? '', p.area ?? 'seguranca', p.category ?? ''].join('\u0000');
    m.set(chave, (m.get(chave) ?? 0) + 1);
  }
  return [...m.entries()]
    .map(([k, n]) => {
      const [mes, bairro, area, cat] = k.split('\u0000');
      return { mes, bairro, area: AREAS[area as AreaId]?.curto ?? area, categoria: CATEGORIAS[cat]?.label ?? cat, n };
    })
    .sort((a, b) => b.mes.localeCompare(a.mes) || a.bairro.localeCompare(b.bairro, 'pt-BR') || a.area.localeCompare(b.area, 'pt-BR') || a.categoria.localeCompare(b.categoria, 'pt-BR'));
}

export function paraCsv(relatos: Relato[]) {
  const linhas = contagens(relatos).map((l) =>
    [l.mes, texto(l.bairro), l.area, l.categoria, l.n < K ? `<${K}` : l.n].map(celula).join(';'),
  );
  // BOM + ponto e vírgula: o Excel em português abre direto em colunas, com acentos certos
  return '﻿' + [COLUNAS.map(([c]) => c).join(';'), ...linhas].join('\r\n') + '\r\n';
}

export function baixar(nome: string, conteudo: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
