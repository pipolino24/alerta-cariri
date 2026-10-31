import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import Imprimir from '@/components/Imprimir';
import { CATEGORIES, PERIODS, PERIOD_IDS, type PeriodId } from '@/lib/categories';
import { CITY } from '@/lib/cities';
import { FORMATO_MES, K, MINIMO, boletimDe, mesAnterior, mesSeguinte, nomeDoMes, type Boletim } from '@/lib/boletim';
import { OFICIAIS, PARES, oficialNoMes } from '@/lib/oficiais';

type Props = { params: Promise<{ mes: string }> };

// "Agosto" no botão; o ano só aparece quando muda ("Dezembro de 2025" visto de janeiro)
const curto = (alvo: string, atual: string) => (alvo.slice(0, 4) === atual.slice(0, 4) ? nomeDoMes(alvo).split(' ')[0] : nomeDoMes(alvo));
const dia = (iso: string) => iso.split('-').reverse().slice(0, 2).join('/');
const SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const TURNO: Record<PeriodId, string> = { madrugada: 'madrugada', manha: 'manhã', tarde: 'tarde', noite: 'noite' };
const conta = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { mes } = await params;
  if (!FORMATO_MES.test(mes)) return {};
  return {
    title: `Boletim de ${nomeDoMes(mes).toLowerCase()}`,
    description: `Resumo dos relatos publicados no Alerta Cariri sobre fatos de ${nomeDoMes(mes).toLowerCase()} no ${CITY.label}, com nota de interpretação.`,
  };
}

// Barras sem JavaScript: a animação é só CSS e some na impressão.
function Barras({ linhas }: { linhas: { chave: string; rotulo: string; cor: string; n: number; texto?: string }[] }) {
  const max = Math.max(1, ...linhas.map((l) => l.n));
  return (
    <ul className="mt-6 space-y-4">
      {linhas.map((l, i) => (
        <li key={l.chave} className="rise" style={{ animationDelay: `${i * 50}ms` }}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2.5">
              <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: l.cor }} />
              <span className="truncate">{l.rotulo}</span>
            </span>
            <span className="shrink-0 tabular-nums text-ink-muted">{l.texto ?? l.n}</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/7">
            <div className="bar h-full rounded-full" style={{ width: `${(l.n / max) * 100}%`, background: l.cor, animationDelay: `${i * 50 + 120}ms` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Numero({ i, rotulo, valor, nota }: { i: number; rotulo: string; valor: React.ReactNode; nota?: string }) {
  return (
    <div className="card rise p-6" style={{ animationDelay: `${120 + i * 60}ms` }}>
      <dt className="flex items-center justify-between gap-2 text-xs font-medium text-ink-muted">
        {rotulo}
        <span aria-hidden="true" className="font-mono text-[10px] text-ink-muted/60">0{i + 1}</span>
      </dt>
      <dd className="mt-3 text-3xl font-bold leading-none tracking-[-0.02em] tabular-nums sm:text-4xl">{valor}</dd>
      {nota && <dd className="mt-2 font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">{nota}</dd>}
    </div>
  );
}

// Nota de interpretação escrita a partir dos números, sempre no mesmo tom: o que
// foi relatado, nunca "o crime aumentou". Bairro não aparece por nome.
function nota(b: Boletim) {
  const frases: string[] = [];
  const quando = b.fechado ? `Em ${nomeDoMes(b.mes).toLowerCase()}` : `De 1º/${b.mes.slice(5)} até ${dia(b.ate)}`;
  frases.push(
    `${quando}, o mapa recebeu ${conta(b.total, 'relato publicado', 'relatos publicados')} de fatos ocorridos no ${CITY.label}` +
      (b.bairros ? `, de ${conta(b.bairros, 'bairro ou localidade', 'bairros ou localidades')}.` : '.'),
  );
  if (b.fechado && b.anterior) {
    frases.push(`No mês anterior foram ${b.anterior}. Diferença entre um mês e outro pode ser mais ou menos gente relatando, e não só mais ou menos crime.`);
  }
  const cat = b.categorias[0];
  const tipo = b.tipos[0];
  if (cat && cat.n >= K && tipo && tipo.n >= K) {
    frases.push(`A categoria com mais relatos foi ${CATEGORIES[cat.id].label.toLowerCase()} (${cat.n}), e o tipo mais citado, ${tipo.tipo.toLowerCase()} (${tipo.n}).`);
  }
  const comDia = b.total - b.sensiveis;
  const turno = PERIOD_IDS.map((p) => [p, b.periodos[p] ?? 0] as const).sort((x, y) => y[1] - x[1])[0];
  if (comDia >= MINIMO && turno[1] > 0) frases.push(`Entre os relatos com dia e horário, o período com mais relatos foi a ${TURNO[turno[0]]} (${turno[1]} de ${comDia}).`);
  if (b.sensiveis) {
    frases.push(`${conta(b.sensiveis, 'relato é', 'relatos são')} de caso sensível (violência sexual, doméstica ou feminicídio): ${b.sensiveis === 1 ? 'entra' : 'entram'} na conta do mês, mas sem dia nem período, para proteger quem sofreu.`);
  }
  if (b.subnotificacao) {
    frases.push(`${b.subnotificacao.percentual}% dos relatos em que a pessoa soube responder não viraram boletim de ocorrência: é o que não aparece em nenhuma estatística oficial.`);
  }
  return frases;
}

// Registro oficial do mesmo mês, ao lado dos relatos e nunca somado a eles.
function OficialDoMes({ b }: { b: Boletim }) {
  const linhas = PARES.map((p) => ({ p, of: oficialNoMes(p.id, b.mes), re: b.tipos.find((t) => t.tipo === p.tipo)?.n ?? 0 }));
  const publicado = linhas.some((l) => l.of !== null);
  return (
    <section className="card reveal mt-4 p-7" aria-labelledby="oficial">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="oficial" className="text-lg font-semibold">No mesmo mês, nos registros oficiais</h2>
        <Link href="/comparar" className="text-xs font-semibold text-amber hover:underline print:hidden">Ver a comparação mês a mês</Link>
      </div>
      {publicado ? (
        <table className="mt-5 w-full text-left text-sm">
          <thead className="font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
            <tr><th scope="col" className="pb-2 font-medium">Tipo</th><th scope="col" className="pb-2 text-right font-medium">Oficial ({OFICIAIS.unidade})</th><th scope="col" className="pb-2 text-right font-medium">Relatos</th></tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.p.id} className="border-t border-white/[.07]">
                <th scope="row" className="py-2.5 font-medium">{l.p.oficial}</th>
                <td className="py-2.5 text-right tabular-nums">{l.of ?? '—'}</td>
                <td className="py-2.5 text-right tabular-nums text-ink-muted">{l.re}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-4 text-sm text-ink-muted">
          O dado oficial deste mês ainda não foi publicado. A base vai até {nomeDoMes(OFICIAIS.ate).toLowerCase()}.
        </p>
      )}
      <p className="mt-4 text-xs leading-relaxed text-ink-muted">
        Fonte: Sinesp (Ministério da Justiça), com dados da SSPDS-CE. São fontes diferentes: o oficial conta vítimas
        registradas; o mapa, relatos da comunidade. Não some as colunas.
      </p>
    </section>
  );
}

async function Conteudo({ params }: Props) {
  const { mes } = await params;
  if (!FORMATO_MES.test(mes) || mes < '2020-01') notFound();
  const b = await boletimDe(mes);
  // mês que ainda não começou: não há o que resumir
  if (b.ate < `${mes}-01`) notFound();
  const detalhe = b.total >= MINIMO;
  const comDia = b.total - b.sensiveis;
  const tipos = b.tipos.filter((t) => t.n >= K).slice(0, 8);
  const proximoExiste = b.fechado;

  return (
    <>
      <header className="rise max-w-3xl">
        <p className="eyebrow">Boletim mensal · {CITY.label}</p>
        <h1 className="mt-3 text-4xl font-bold tracking-[-0.03em] md:text-6xl">{nomeDoMes(mes)}.</h1>
        <p className="mt-4 leading-relaxed text-ink-muted md:text-lg">
          Resumo dos relatos publicados no mapa, contados pela data do fato. Relato da comunidade, não ocorrência policial
          confirmada.
        </p>
        <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[10.5px] uppercase tracking-[0.14em] text-ink-muted">
          <span aria-hidden="true" className={`size-1.5 rounded-full ${b.fechado ? 'bg-[#7BD389]' : 'radar-dot bg-accent'}`} />
          {b.fechado ? 'mês fechado' : `parcial · até ${dia(b.ate)}`}
        </p>
      </header>

      <nav aria-label="Outros meses" className="mt-8 flex flex-wrap items-center gap-2 print:hidden">
        {mesAnterior(mes) >= '2020-01' && (
          <Link href={`/boletim/${mesAnterior(mes)}`} aria-label={`Boletim de ${nomeDoMes(mesAnterior(mes)).toLowerCase()}`} className="btn-secondary text-xs">
            ← {curto(mesAnterior(mes), mes)}
          </Link>
        )}
        {proximoExiste && (
          <Link href={`/boletim/${mesSeguinte(mes)}`} aria-label={`Boletim de ${nomeDoMes(mesSeguinte(mes)).toLowerCase()}`} className="btn-secondary text-xs">
            {curto(mesSeguinte(mes), mes)} →
          </Link>
        )}
        <span className="flex w-full items-center justify-between gap-2 sm:ml-auto sm:w-auto">
          <Link href="/boletim" className="px-3 py-2 text-xs font-semibold text-amber hover:underline">Todos os meses</Link>
          <Imprimir />
        </span>
      </nav>

      <dl className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4">
        <Numero i={0} rotulo="Relatos" valor={b.total} nota={b.fechado ? 'no mês' : 'até agora'} />
        <Numero i={1} rotulo="Mês anterior" valor={b.anterior} nota={nomeDoMes(mesAnterior(mes)).split(' ')[0].toLowerCase()} />
        <Numero i={2} rotulo="Bairros com relato" valor={b.bairros} nota="sem ranking" />
        <Numero i={3} rotulo="Casos sensíveis" valor={b.sensiveis} nota="só pelo mês" />
      </dl>

      {/* A leitura vem antes dos gráficos: quem só olhar uma coisa, que seja esta. */}
      <section aria-labelledby="leitura" className="card rise relative mt-4 overflow-hidden p-7 md:p-9" style={{ animationDelay: '360ms' }}>
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-linear-to-b from-accent to-amber" />
        <p id="leitura" className="eyebrow">Nota de interpretação</p>
        <div className="mt-4 space-y-3 text-[15px] leading-relaxed md:text-base">
          {nota(b).map((f) => <p key={f}>{f}</p>)}
          {!detalhe && <p className="text-ink-muted">Com menos de {MINIMO} relatos, o boletim não detalha categoria, tipo nem horário: números tão pequenos levam a conclusão errada.</p>}
        </div>
      </section>

      {detalhe && (
        <>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <section className="card reveal p-7">
              <h2 className="text-lg font-semibold">Por categoria</h2>
              <Barras
                linhas={b.categorias.map((c) => ({
                  chave: c.id, rotulo: CATEGORIES[c.id].label, cor: CATEGORIES[c.id].color, n: c.n, texto: c.n < K ? `menos de ${K}` : undefined,
                }))}
              />
            </section>
            <section className="card reveal p-7" style={{ '--i': 1 } as React.CSSProperties}>
              <h2 className="text-lg font-semibold">Tipos mais citados</h2>
              {tipos.length ? (
                <Barras linhas={tipos.map((t) => ({ chave: t.tipo, rotulo: t.tipo, cor: CATEGORIES[t.categoria].color, n: t.n }))} />
              ) : (
                <p className="mt-6 text-sm text-ink-muted">Nenhum tipo chegou a {K} relatos.</p>
              )}
              <p className="mt-5 text-xs text-ink-muted">Só tipos com {K} relatos ou mais.</p>
            </section>
          </div>

          {comDia >= MINIMO && (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <section className="card reveal p-7">
                <h2 className="text-lg font-semibold">Período do dia</h2>
                <Barras linhas={PERIOD_IDS.map((p) => ({ chave: p, rotulo: PERIODS[p], cor: '#FF5A3D', n: b.periodos[p] ?? 0 }))} />
              </section>
              <section className="card reveal p-7" style={{ '--i': 1 } as React.CSSProperties}>
                <h2 className="text-lg font-semibold">Dia da semana</h2>
                <Barras linhas={SEMANA.map((d, i) => ({ chave: d, rotulo: d, cor: '#E4AF61', n: b.semana[i] }))} />
              </section>
            </div>
          )}
        </>
      )}

      {b.subnotificacao ? (
        <section className="card reveal mt-4 flex flex-wrap items-center gap-x-8 gap-y-4 p-7">
          <div>
            <p className="eyebrow">Subnotificação</p>
            <p className="mt-2 text-4xl font-bold leading-none tabular-nums text-accent">{b.subnotificacao.percentual}%</p>
          </div>
          <p className="min-w-[240px] flex-1 text-sm leading-relaxed text-ink-muted">
            dos relatos do mês <span className="text-ink">não viraram boletim de ocorrência</span>, entre mais de{' '}
            {b.subnotificacao.base} em que a pessoa soube responder. Número arredondado de 5 em 5.
          </p>
        </section>
      ) : (
        <p className="mt-4 text-xs text-ink-muted">
          Subnotificação:{' '}
          {b.fechado ? 'menos de 30 respostas no mês, então o número não sai.' : 'sai quando o mês fechar.'}
        </p>
      )}

      <OficialDoMes b={b} />

      <section aria-labelledby="como-ler" className="mt-12 grid gap-8 border-t border-white/10 pt-10 md:grid-cols-[220px_1fr]">
        <h2 id="como-ler" className="eyebrow">Como ler este boletim</h2>
        <ul className="space-y-3 text-sm leading-relaxed text-ink-muted">
          {[
            'Cada número é de relatos que a comunidade enviou e que estão no ar. Ninguém conferiu se cada fato aconteceu como foi contado.',
            'Mais relatos pode ser mais participação, não mais crime. Por isso o boletim não diz "aumentou" nem "diminuiu".',
            'Bairro nenhum é citado por nome nem comparado com outro: um bairro onde se relata mais aparece mais, aconteça o que acontecer.',
            'Não some com números da SSPDS ou da polícia: o mesmo fato pode estar nas duas bases.',
            'Um relato tirado do ar pela moderação sai daqui também, em até uma hora. O boletim de um mês pode mudar um pouco depois de fechado.',
          ].map((t) => (
            <li key={t} className="flex gap-3"><span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />{t}</li>
          ))}
        </ul>
      </section>

      <div className="mt-10 flex flex-wrap gap-3 print:hidden">
        <Link href="/" className="btn-primary text-xs">Ver o mapa</Link>
        <Link href="/dados" className="btn-secondary text-xs">Baixar contagens</Link>
        <Link href="/ajuda" className="btn-secondary text-xs">Onde buscar ajuda</Link>
      </div>
      <p className="mt-8 hidden text-xs print:block">Alerta Cariri · projeto de extensão em Direito Penal · alertacariri.dumbledore.com.br/boletim/{mes}</p>
    </>
  );
}

export default function Page(props: Props) {
  return (
    <div className="grade relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(55%_45%_at_50%_0%,rgba(255,90,61,0.13),transparent_70%)]" />
      <div className="relative mx-auto max-w-5xl px-5 pb-24 pt-16 md:pt-20">
        <Suspense fallback={<div className="space-y-4"><div className="shimmer h-40 rounded-2xl" /><div className="shimmer h-28 rounded-2xl" /></div>}>
          <Conteudo params={props.params} />
        </Suspense>
      </div>
    </div>
  );
}
