import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { ALL_SUBTYPES, CATEGORY_IDS, ehSensivel, type CategoryId } from '@/lib/categories';
import { ACTIVE_CITY, CITIES, CITY_IDS, type CityId } from '@/lib/cities';
import { BAIRROS } from '@/lib/bairros';
import { isCepError, lookupCep } from '@/lib/cep-lookup';
import { describeIssues, filterText } from '@/lib/content-filter';
import { currentUser } from '@/lib/auth';
import { aparelhoHash, exigeRevisao, montarDispositivo } from '@/lib/device';
import { norm } from '@/lib/geocode';
import { chaveIp, clientIp, clientKey, ipHash, limited } from '@/lib/rate-limit';
import { isIsoDate, newProtocol, reportInput, hojeNoCrato } from '@/lib/report-schema';

const invalid = (path: string, message: string, status = 400) =>
  NextResponse.json({ error: 'Dados inválidos', issues: [{ path, message }] }, { status });

export async function POST(req: Request) {
  // Guarda contra martelar o endereço. Não é a cota de relatos: pedidos recusados
  // (texto bloqueado, CEP de fora) não podem gastar a cota de quem está tentando acertar.
  const ip = clientIp(req);
  if (limited(`reportReq:${chaveIp(ip)}`, 20, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'Muitas tentativas em pouco tempo. Aguarde um instante.' }, { status: 429 });
  }

  const parsed = reportInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos', issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) },
      { status: 400 },
    );
  }
  const { website: _honeypot, device: sinais, vincular, ...d } = parsed.data;
  void _honeypot;

  // Nesta fase só aceitamos relatos com CEP da cidade ativa; a checagem vale também para quem chama o API direto.
  const g = await lookupCep(d.cep);
  if (isCepError(g)) return invalid('cep', g.error, g.status === 502 ? 502 : 400);
  if (g.cityId !== d.city || !CITIES[g.cityId].active) {
    return invalid('cep', `Nesta fase só aceitamos relatos com CEP de ${CITIES[ACTIVE_CITY].label}.`);
  }

  // Publicação sem revisão prévia: o filtro bloqueia dados pessoais e ofensas; casos em dúvida ficam retidos.
  const f = filterText(d.description);
  if (f.severity === 'block') return invalid('description', describeIssues(f.issues));
  let status: 'publicado' | 'retido' = f.severity === 'hold' ? 'retido' : 'publicado';

  // O bairro escolhido na lista é seguro; localidade digitada à mão passa pelo mesmo filtro.
  const known = BAIRROS.some((b) => norm(b.name) === norm(d.neighborhood));
  const nb = known ? { severity: 'ok' as const, issues: [], sanitized: d.neighborhood } : filterText(d.neighborhood);
  if (nb.severity === 'block') {
    return invalid('neighborhood', `Use só o nome do lugar. ${describeIssues(nb.issues)}`);
  }
  if (nb.severity === 'hold') status = 'retido';
  d.neighborhood = nb.sanitized;
  const [dup] = await sql`select 1 from reports where description = ${d.description} and created_at > now() - interval '24 hours' limit 1`;
  if (dup) status = 'retido';

  // Aparelho: sinais do navegador + cabeçalhos, com os alertas de fraude calculados.
  // Robô ou formulário preenchido rápido demais não vai direto para o mapa.
  const aparelho = montarDispositivo(req, sinais);
  const suspeito = !sinais || exigeRevisao(sinais);
  if (suspeito) status = 'retido';
  // Caso sensível (violência sexual, doméstica, feminicídio) sempre passa por revisão
  // humana. O mapa já arredonda o lugar e a data, mas o texto livre pode trazer o dia,
  // a hora e um ponto de referência; e publicar na hora deixava saber quando foi enviado.
  const sensivel = ehSensivel(d.category, d.subtype);
  if (sensivel) status = 'retido';

  // Autor (se logado) e IP de envio: só a administração vê.
  const user = await currentUser();
  const protocol = newProtocol();
  const hash = await ipHash(ip);

  // Cota de verdade: dois relatos aceitos por hora por IP, contada NO BANCO.
  // Em memória ela valia por instância da Vercel, e um envio em rajada caía em
  // instâncias diferentes. A trava consultiva serializa os envios do mesmo IP
  // dentro da transação: sem ela, dez pedidos simultâneos contavam zero e
  // passavam todos juntos.
  const row = await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext(${'cota:' + hash}))`;
    const [{ n }] = await tx`select count(*)::int as n from reports where ip_hash = ${hash} and created_at > now() - interval '1 hour'`;
    if (n >= 2) return null;
    const [r] = await tx`
      insert into reports ${tx({
        ...d, cep: g.cep, protocol, status, public_summary: f.sanitized, filter_issues: tx.json([...f.issues, ...nb.issues]),
        sensitive_lock: sensivel,
        user_id: vincular === false ? null : user?.id ?? null, ip, ip_hash: hash, device: tx.json(aparelho), device_hash: await aparelhoHash(aparelho),
      })}
      returning id`;
    if (status === 'retido') {
      const motivo = suspeito
        ? `possível fraude: ${aparelho.alertas.join('; ') || 'sem sinais do navegador'}`
        : dup ? 'texto repetido nas últimas 24h'
        : f.issues.length || nb.issues.length ? [...f.issues, ...nb.issues].map((i) => i.label).join(', ')
        : 'caso sensível: revisão antes de publicar';
      await tx`insert into moderation_log ${tx({ report_id: r.id, action: 'auto_retido', reason: motivo })}`;
    }
    return r;
  });
  if (!row) return NextResponse.json({ error: 'Limite de 2 relatos por hora. Tente novamente mais tarde.' }, { status: 429 });
  return NextResponse.json({ protocol, status }, { status: 201 });
}

export async function GET(req: Request) {
  // Sem limite, variar from/to furava o cache e martelava o banco à vontade.
  if (limited(`mapa:${clientKey(req)}`, 120, 60 * 1000)) {
    return NextResponse.json({ error: 'Muitas consultas em pouco tempo.' }, { status: 429 });
  }
  const q = new URL(req.url).searchParams;
  const to = q.get('to') ?? hojeNoCrato();
  const from = q.get('from') ?? hojeNoCrato(-30);
  if (!isIsoDate(from) || !isIsoDate(to)) return NextResponse.json({ error: 'Datas inválidas' }, { status: 400 });
  // janela de no máximo pouco mais de um ano, e na ordem certa
  const dias = (Date.parse(to) - Date.parse(from)) / 86400_000;
  if (!(dias >= 0 && dias <= 370)) return NextResponse.json({ error: 'Período inválido' }, { status: 400 });
  const city = (q.get('city') ?? ACTIVE_CITY) as CityId;
  if (!CITY_IDS.includes(city)) return NextResponse.json({ error: 'Cidade inválida' }, { status: 400 });
  const catParam = q.get('category');
  const cats = catParam === null ? CATEGORY_IDS : catParam.split(',').filter((c): c is CategoryId => (CATEGORY_IDS as string[]).includes(c));
  if (cats.length === 0) return NextResponse.json({ type: 'FeatureCollection', features: [] });
  const subtype = q.get('subtype') || null;
  if (subtype && !ALL_SUBTYPES.includes(subtype)) return NextResponse.json({ error: 'Tipo inválido' }, { status: 400 });

  // Caso sensível tem a data publicada no dia 1º do mês, para proteger a vítima.
  // Por isso a janela dele é comparada com o mês inteiro: senão um relato do dia 27
  // (publicado como dia 1º) sumiria do recorte "últimos 7 dias".
  const rows = await sql`
    select id, category, subtype, neighborhood, public_summary, occurred_on::text, period, lat, lng,
           (select count(*)::int from report_confirmations c where c.report_id = public_reports.id) as confirmacoes
    from public_reports
    where city = ${city} and category in ${sql(cats)}
      and case when sensitive
               then occurred_on between date_trunc('month', ${from}::date)::date and ${to}
               else occurred_on between ${from} and ${to} end
      ${subtype ? sql`and subtype = ${subtype}` : sql``}
    order by occurred_on desc
    limit 5000`;

  return NextResponse.json(
    {
      type: 'FeatureCollection',
      features: rows.map(({ lat, lng, ...p }) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [lng, lat] },
        properties: p,
      })),
    },
    // s-maxage: a CDN da Vercel guarda a resposta e o mapa deixa de bater no banco a cada
    // visita. Curto de propósito: relato tirado do ar some do mapa em no máximo ~90 s.
    { headers: { 'Cache-Control': 'public, max-age=30, s-maxage=30, stale-while-revalidate=60' } },
  );
}
