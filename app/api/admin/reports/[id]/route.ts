import { acharBairro } from '@/lib/bairros';
import { perguntasDe } from '@/lib/areas';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { SUBTIPOS_SENSIVEIS_SQL, ehDomiciliar, ehSensivel } from '@/lib/categories';
import { CATEGORIAS } from '@/lib/areas';
import { sql } from '@/lib/db';
import { ehUuid } from '@/lib/uuid';
import { censurar, descensurar, proximoN, type Censura } from '@/lib/tarja';
import { lerJson } from '@/lib/corpo';

const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('remover'), reason: z.string().trim().max(300).nullable().optional() }),
  z.object({ action: z.literal('publicar') }),
  z.object({ action: z.literal('restaurar') }),
  z.object({ action: z.literal('excluir') }),
  z.object({ action: z.literal('reabrir') }),
  // Tarja: o trecho selecionado no painel some do texto público e vira █████.
  z.object({
    action: z.literal('censurar'),
    trecho: z.string().max(500).refine((t) => t.trim().length >= 2, 'Selecione pelo menos 2 caracteres.')
      .refine((t) => !/[⟦⟧]/.test(t), 'Selecione só texto que ainda não está censurado.'),
  }),
  z.object({ action: z.literal('descensurar'), n: z.number().int().min(1) }),
  z.object({
    action: z.literal('editar'),
    category: z.string().refine((c) => c in CATEGORIAS, 'Categoria inválida'),
    subtype: z.string().min(1),
    neighborhood: z.string().trim().min(2).max(80),
    // só vem quando o admin mexeu no texto; `resumo_antes` é o texto que ele viu (conflito = 409)
    public_summary: z.string().trim().max(2000).optional(),
    // respostas de texto (escola, remédio, rota): o nome que o filtro segurou pode estar aqui. Vazio apaga a resposta
    detalhes: z.record(z.string(), z.string().trim().max(80)).optional(),
    resumo_antes: z.string().nullable().optional(),
    // só com esta marca explícita a proteção reforçada sai; o padrão é manter
    desproteger: z.boolean().optional().default(false),
    // o que o formulário carregou: se outra pessoa trocou o tipo ou o bairro enquanto isso, 409 em vez de desfazer
    antes: z.object({ category: z.string(), subtype: z.string(), neighborhood: z.string() }).optional(),
  }),
]);

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const { id } = await params;
  if (!ehUuid(id)) return NextResponse.json({ error: 'Relato inválido' }, { status: 400 });
  const parsed = input.safeParse(await lerJson(req));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Ação inválida' }, { status: 400 });
  const admin = auth.admin.id;
  const d = parsed.data;

  if (d.action === 'censurar' || d.action === 'descensurar') {
    const [r] = await sql`select public_summary, redactions from reports where id = ${id}`;
    if (!r) return NextResponse.json({ error: 'Relato não encontrado' }, { status: 404 });
    // sem texto público não há o que censurar: cair no texto privado (description) o publicava
    if (r.public_summary == null) return NextResponse.json({ error: 'Este relato não tem texto público.' }, { status: 409 });
    const atual: string = r.public_summary;
    const censuras: Censura[] = Array.isArray(r.redactions) ? r.redactions : [];
    let novoTexto: string;
    let novasCensuras: Censura[];
    let registro: string;

    if (d.action === 'censurar') {
      const n = proximoN(censuras);
      const c = censurar(atual, d.trecho, n);
      if (!c.ocorrencias) {
        return NextResponse.json({ error: 'Esse trecho não está no texto público. Selecione só texto que ainda não foi censurado.' }, { status: 409 });
      }
      novoTexto = c.texto;
      novasCensuras = [...censuras, { n, texto: d.trecho, em: new Date().toISOString(), por: admin }];
      registro = `trecho censurado (${c.ocorrencias}x): "${d.trecho}"`;
    } else {
      const c = censuras.find((x) => x.n === d.n);
      if (!c) return NextResponse.json({ error: 'Essa censura não existe mais.' }, { status: 409 });
      novoTexto = descensurar(atual, c);
      novasCensuras = censuras.filter((x) => x.n !== d.n);
      registro = `censura removida: "${c.texto}"`;
    }

    // Só grava se ninguém mexeu no texto desde a leitura: dois admins censurando
    // ao mesmo tempo não podem apagar a censura um do outro.
    const feito = await sql`
      update reports set public_summary = ${novoTexto}, redactions = ${sql.json(novasCensuras)}, edited_at = now(), edited_by = ${admin}
      where id = ${id} and public_summary is not distinct from ${r.public_summary}
      returning id`;
    if (!feito.length) return NextResponse.json({ error: 'O texto mudou enquanto você editava. Recarregue e tente de novo.' }, { status: 409 });
    await sql`insert into moderation_log ${sql({ report_id: id, action: d.action === 'censurar' ? 'censurado' : 'censura_removida', reason: registro, admin_id: admin })}`;
    return NextResponse.json({ ok: true });
  }

  if (d.action === 'remover') {
    const motivo = d.reason?.trim() || null; // "" vira null: antes gravava vazio e o cartão não mostrava nada
    const feito = await sql`update reports set status = 'removido', removed_reason = ${motivo}, removed_at = now(), removed_by = ${admin} where id = ${id} and status <> 'removido' returning id`;
    if (!feito.length) return NextResponse.json({ error: 'Este relato já está fora do ar (ou foi excluído por outra pessoa).' }, { status: 409 });
    await sql`update report_flags set resolved_at = now(), resolved_by = ${admin}, resolution = 'removido' where report_id = ${id} and resolved_at is null`;
    await sql`insert into moderation_log ${sql({ report_id: id, action: 'removido', reason: motivo, admin_id: admin })}`;
  } else if (d.action === 'publicar' || d.action === 'restaurar') {
    // publicar vale só para retido e restaurar só para removido: um clique (ou atalho) atrasado
    // sobre a lista velha republicava um relato que acabou de ser tirado do ar
    const de = d.action === 'publicar' ? 'retido' : 'removido';
    const feito = await sql`update reports set status = 'publicado', removed_reason = null, removed_at = null, removed_by = null, moderated_at = now()
      where id = ${id} and status = ${de} returning id`;
    if (!feito.length) return NextResponse.json({ error: 'Este relato já foi decidido (por você ou por outra pessoa). A fila foi atualizada.' }, { status: 409 });
    // Publicar é decidir a favor do relato: as denúncias abertas sobre ele ficam
    // resolvidas. Sem isto elas seguiam na fila e a denúncia seguinte derrubava
    // o relato na hora, porque a contagem nunca era zerada.
    await sql`update report_flags set resolved_at = now(), resolved_by = ${admin}, resolution = 'mantido' where report_id = ${id} and resolved_at is null`;
    await sql`insert into moderation_log ${sql({ report_id: id, action: d.action === 'publicar' ? 'publicado' : 'restaurado', admin_id: admin })}`;
  } else if (d.action === 'reabrir') {
    // fechado por engano ou por votos combinados: volta a aberto, e os votos antigos não fecham de novo
    const feito = await sql`update reports set resolvido_em = null, resolvido_por = null, ainda_acontece = 'sim' where id = ${id} and resolvido_em is not null returning id`;
    if (!feito.length) return NextResponse.json({ error: 'Este relato já está em aberto.' }, { status: 409 });
    await sql`delete from report_status_votes where report_id = ${id}`;
    await sql`insert into moderation_log ${sql({ report_id: id, action: 'reaberto', admin_id: admin })}`;
  } else if (d.action === 'excluir') {
    // a exclusão apagaria junto (cascata) a foto guardada como prova para as autoridades
    const [q] = await sql`select 1 from report_photos where report_id = ${id} and status = 'quarentena' limit 1`;
    if (q) return NextResponse.json({ error: 'Este relato tem foto em quarentena (material ilegal). Tire do ar em vez de excluir: a foto fica guardada pelo prazo legal.' }, { status: 409 });
    // Exclusão definitiva: some do banco; o log guarda só a ação, e só se apagou mesmo (clique
    // duplo registrava duas exclusões)
    // o registro de censura guarda o trecho tirado (um nome, um endereço): some junto com o relato
    await sql`update moderation_log set reason = null where report_id = ${id} and action in ('censurado', 'censura_removida')`;
    const [apagado] = await sql`delete from reports where id = ${id} returning protocol`;
    if (!apagado) return NextResponse.json({ error: 'Este relato já foi excluído.' }, { status: 404 });
    await sql`insert into moderation_log ${sql({ report_id: null, action: 'excluido', reason: `relato ${apagado.protocol}`, admin_id: admin })}`;
  } else {
    const cat = CATEGORIAS[d.category];
    if (!cat.subtypes.some((s) => s.label === d.subtype)) return NextResponse.json({ error: 'Tipo não pertence à categoria' }, { status: 400 });
    // Troca de área só entre serviços (esgoto relatado como água, por exemplo). Crime e
    // serviço guardam perguntas diferentes (boletim × órgão comunicado): não se misturam.
    const [atual] = await sql`select area, detalhes->>'unidade' as unidade from reports where id = ${id}`;
    if (!atual) return NextResponse.json({ error: 'Relato não encontrado. Outra pessoa pode tê-lo excluído.' }, { status: 404 });
    if ((atual.area === 'seguranca') !== (cat.area === 'seguranca')) {
      return NextResponse.json({ error: 'Relato de segurança não vira serviço público, nem o contrário.' }, { status: 400 });
    }
    // Reclassificar pode ACRESCENTAR a proteção reforçada, nunca tirar sem querer:
    // sem isto, trocar "Feminicídio" por "Agressão" revelaria o ponto a ~110 m e o dia exato.
    // Tirar a proteção só vale se o tipo NOVO não for sensível (com tipo sensível o mapa protege de qualquer
    // jeito, e a trava desligada sumia com o aviso: a próxima reclassificação revelaria o ponto sem ninguém ver).
    // Sem tirar: a trava fica ligada se já estava, se o tipo antigo (lido na própria linha) ou o novo é sensível.
    const novoSensivel = ehSensivel(d.category, d.subtype) || ehDomiciliar(cat.area, d.subtype, atual.unidade);
    const trava = d.desproteger && !novoSensivel ? sql`sensitive_lock = false,`
      : sql`sensitive_lock = sensitive_lock or category = 'sexual' or subtype = any(${SUBTIPOS_SENSIVEIS_SQL}) or ${novoSensivel},`;
    // texto público só muda se o admin mexeu nele, e só se ninguém mexeu desde que ele abriu o
    // formulário (antes, salvar a troca de bairro regravava o texto velho e desfazia uma censura)
    const resumo = d.public_summary === undefined ? sql`` : sql`public_summary = ${d.public_summary || null},`;
    const conferir = d.public_summary === undefined ? sql`` : sql`and public_summary is not distinct from ${d.resumo_antes ?? null}`;
    const conferirTipo = d.antes ? sql`and category = ${d.antes.category} and subtype = ${d.antes.subtype} and neighborhood = ${d.antes.neighborhood}` : sql``;
    // só o que é resposta de texto deste tipo: opção fechada e campo privado não se editam por aqui
    const textos = perguntasDe(cat.area, d.subtype).filter((q) => q.tipo === 'texto').map((q) => q.id);
    const respostas = Object.entries(d.detalhes ?? {}).filter(([k]) => textos.includes(k));
    const apagar = respostas.filter(([, v]) => !v).map(([k]) => k);
    const detalhes = respostas.length
      ? sql`detalhes = (detalhes || ${sql.json(Object.fromEntries(respostas.filter(([, v]) => v)))}) ${apagar.length ? sql`- ${apagar}::text[]` : sql``},`
      : sql``;
    // bairro da lista com a grafia oficial: "centro" não passava em bairros_oficiais e o caso sensível saía "Outra localidade"
    const bairro = acharBairro(d.neighborhood)?.name ?? d.neighborhood;
    const feito = await sql`update reports set ${trava} ${resumo} ${detalhes} area = ${cat.area}, category = ${d.category}, subtype = ${d.subtype}, neighborhood = ${bairro}, edited_at = now(), edited_by = ${admin} where id = ${id} ${conferir} ${conferirTipo} returning id`;
    if (!feito.length) return NextResponse.json({ error: 'O relato mudou enquanto você editava (outra pessoa trocou o texto, o tipo ou o bairro, ou houve uma censura). Recarregue e tente de novo.' }, { status: 409 });
    await sql`insert into moderation_log ${sql({ report_id: id, action: 'editado', reason: `${d.category}/${d.subtype}${d.desproteger ? ' · proteção reforçada retirada' : ''}`, admin_id: admin })}`;
  }
  return NextResponse.json({ ok: true });
}
