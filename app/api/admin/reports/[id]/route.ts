import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { ehSensivel } from '@/lib/categories';
import { CATEGORIAS } from '@/lib/areas';
import { sql } from '@/lib/db';
import { ehUuid } from '@/lib/uuid';
import { censurar, descensurar, proximoN, type Censura } from '@/lib/tarja';

const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('remover'), reason: z.string().trim().max(300).nullable().optional() }),
  z.object({ action: z.literal('publicar') }),
  z.object({ action: z.literal('restaurar') }),
  z.object({ action: z.literal('excluir') }),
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
    public_summary: z.string().trim().max(2000),
    // só com esta marca explícita a proteção reforçada sai; o padrão é manter
    desproteger: z.boolean().optional().default(false),
  }),
]);

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const { id } = await params;
  if (!ehUuid(id)) return NextResponse.json({ error: 'Relato inválido' }, { status: 400 });
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Ação inválida' }, { status: 400 });
  const admin = auth.admin.id;
  const d = parsed.data;

  if (d.action === 'censurar' || d.action === 'descensurar') {
    const [r] = await sql`select public_summary, description, redactions from reports where id = ${id}`;
    if (!r) return NextResponse.json({ error: 'Relato não encontrado' }, { status: 404 });
    const atual: string = r.public_summary ?? r.description;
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
    const feito = await sql`update reports set status = 'removido', removed_reason = ${motivo}, removed_at = now(), removed_by = ${admin} where id = ${id} returning id`;
    if (!feito.length) return NextResponse.json({ error: 'Relato não encontrado. Outra pessoa pode tê-lo excluído.' }, { status: 404 });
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
  } else if (d.action === 'excluir') {
    // a exclusão apagaria junto (cascata) a foto guardada como prova para as autoridades
    const [q] = await sql`select 1 from report_photos where report_id = ${id} and status = 'quarentena' limit 1`;
    if (q) return NextResponse.json({ error: 'Este relato tem foto em quarentena (material ilegal). Tire do ar em vez de excluir: a foto fica guardada pelo prazo legal.' }, { status: 409 });
    // Exclusão definitiva: some do banco; o log guarda só a ação.
    await sql`insert into moderation_log ${sql({ report_id: null, action: 'excluido', reason: `relato ${id}`, admin_id: admin })}`;
    await sql`delete from reports where id = ${id}`;
  } else {
    const cat = CATEGORIAS[d.category];
    if (!cat.subtypes.some((s) => s.label === d.subtype)) return NextResponse.json({ error: 'Tipo não pertence à categoria' }, { status: 400 });
    // Troca de área só entre serviços (esgoto relatado como água, por exemplo). Crime e
    // serviço guardam perguntas diferentes (boletim × órgão comunicado): não se misturam.
    const [atual] = await sql`select area from reports where id = ${id}`;
    if (!atual) return NextResponse.json({ error: 'Relato não encontrado. Outra pessoa pode tê-lo excluído.' }, { status: 404 });
    if ((atual.area === 'seguranca') !== (cat.area === 'seguranca')) {
      return NextResponse.json({ error: 'Relato de segurança não vira serviço público, nem o contrário.' }, { status: 400 });
    }
    // Reclassificar pode ACRESCENTAR a proteção reforçada, nunca tirar sem querer:
    // sem isto, trocar "Feminicídio" por "Agressão" revelaria o ponto a ~110 m e o dia exato.
    const trava = d.desproteger ? sql`sensitive_lock = false,` : ehSensivel(d.category, d.subtype) ? sql`sensitive_lock = true,` : sql``;
    const feito = await sql`update reports set ${trava} area = ${cat.area}, category = ${d.category}, subtype = ${d.subtype}, neighborhood = ${d.neighborhood}, public_summary = ${d.public_summary || null}, edited_at = now(), edited_by = ${admin} where id = ${id} returning id`;
    if (!feito.length) return NextResponse.json({ error: 'Relato não encontrado. Outra pessoa pode tê-lo excluído.' }, { status: 404 });
    await sql`insert into moderation_log ${sql({ report_id: id, action: 'editado', reason: `${d.category}/${d.subtype}${d.desproteger ? ' · proteção reforçada retirada' : ''}`, admin_id: admin })}`;
  }
  return NextResponse.json({ ok: true });
}
