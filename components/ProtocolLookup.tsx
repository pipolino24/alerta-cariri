'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Decodifica from './Decodifica';

type Result = { protocol: string; status: 'publicado' | 'retido' | 'removido'; created_at: string; moderated_at: string | null; boletim_registrado: boolean };
type State = { kind: 'idle' } | { kind: 'loading' } | { kind: 'ok'; r: Result } | { kind: 'missing' } | { kind: 'error' };

const STATUS = {
  publicado: { title: 'Publicado no mapa', text: 'O relato está no mapa com localização generalizada. Dados identificáveis foram mascarados.', tone: 'text-[#7BD389]' },
  retido: { title: 'Em revisão', text: 'A checagem automática pediu um olhar humano antes de publicar. Isso costuma levar pouco tempo.', tone: 'text-amber' },
  removido: { title: 'Removido', text: 'A administração tirou este relato do ar. Ele continua registrado de forma privada.', tone: 'text-accent' },
} as const;

// Só consulta o que tem cara de protocolo. "?p=%20" ou "?p=." viravam /api/reports/,
// que é a lista do mapa, e a página quebrava ao ler um status que não existe.
const FORMATO = /^AC-[0-9A-F]{8}$/;

async function lookup(p: string): Promise<State> {
  const protocolo = p.trim().toUpperCase();
  if (!FORMATO.test(protocolo)) return { kind: 'missing' };
  const r = await fetch(`/api/reports/${protocolo}`).catch(() => null);
  if (!r) return { kind: 'error' };
  if (r.status === 404) return { kind: 'missing' };
  if (!r.ok) return { kind: 'error' };
  const j = await r.json().catch(() => null);
  return j && j.status in STATUS ? { kind: 'ok', r: j } : { kind: 'error' };
}

export default function ProtocolLookup() {
  const initial = useSearchParams().get('p') ?? '';
  const [q, setQ] = useState(initial);
  const [st, setSt] = useState<State>({ kind: 'idle' });

  useEffect(() => {
    if (!initial) return;
    let alive = true;
    lookup(initial).then((s) => { if (alive) setSt(s); });
    return () => { alive = false; };
  }, [initial]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    setSt({ kind: 'loading' });
    setSt(await lookup(q));
  }

  return (
    <div className="mt-10 text-left">
      <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value.toUpperCase())}
          placeholder="AC-XXXXXXXX"
          aria-label="Número do protocolo"
          autoComplete="off"
          spellCheck={false}
          className="field !mt-0 flex-1 font-semibold tracking-[0.08em]"
        />
        <button type="submit" className="btn-primary" disabled={st.kind === 'loading'}>{st.kind === 'loading' ? 'Consultando…' : 'Consultar'}</button>
      </form>
      {st.kind === 'ok' && (
        <div className="card rise mt-6 p-7" role="status">
          <p className="rotulo"><Decodifica texto={st.r.protocol} /></p>
          <p className={`mt-3 text-2xl font-bold ${STATUS[st.r.status].tone}`}>{STATUS[st.r.status].title}</p>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">{STATUS[st.r.status].text}</p>
          <p className="mt-4 text-xs text-ink-muted">
            Enviado em {new Date(st.r.created_at).toLocaleDateString('pt-BR')}
            {st.r.moderated_at ? ` · revisado em ${new Date(st.r.moderated_at).toLocaleDateString('pt-BR')}` : ''}
          </p>
          {/* key: trocar de protocolo começa a caixa do zero */}
          <BoletimDepois key={st.r.protocol} protocolo={st.r.protocol} registrado={st.r.boletim_registrado} />
        </div>
      )}
      {st.kind === 'missing' && <p role="alert" className="mt-6 text-sm text-accent">Protocolo não encontrado. Ele tem o formato AC- e 8 letras ou números, como AC-1A2B3C4D.</p>}
      {st.kind === 'error' && <p role="alert" className="mt-6 text-sm text-accent">Não foi possível consultar agora. Tente de novo em instantes.</p>}
    </div>
  );
}

// Quem relatou sem boletim pode voltar e dizer que registrou depois. É o que faz a
// taxa de subnotificação acompanhar o que acontece depois do relato, e não só o dia do envio.
function BoletimDepois({ protocolo, registrado }: { protocolo: string; registrado: boolean }) {
  const [st, setSt] = useState<'' | 'enviando' | 'ok' | 'erro'>(registrado ? 'ok' : '');
  async function marcar() {
    setSt('enviando');
    const r = await fetch(`/api/reports/${protocolo}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ police_report: 'sim' }),
    }).catch(() => null);
    setSt(r?.ok ? 'ok' : 'erro');
  }
  if (st === 'ok') {
    return (
      <p className="mt-6 flex items-center gap-2 border-t border-white/10 pt-5 text-sm text-ink-muted">
        <svg viewBox="0 0 24 24" className="desenha-ja size-4 shrink-0 text-[#7BD389]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path pathLength="1" d="m5 12.5 4.5 4.5L19 7.5" /></svg>
        Boletim de ocorrência registrado. O relato conta como registrado na taxa de subnotificação.
      </p>
    );
  }
  return (
    <div className="mt-6 border-t border-white/10 pt-5">
      <p className="text-sm font-semibold">Registrou o boletim de ocorrência depois?</p>
      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
        Avise aqui. Nada muda no mapa: só a taxa de quantos relatos viram boletim, que aparece somada a todos os outros.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={marcar} disabled={st === 'enviando'} className="btn-secondary text-xs">
          {st === 'enviando' ? 'Salvando…' : 'Sim, registrei'}
        </button>
        <Link href="/ajuda#bo" className="text-xs font-semibold text-amber hover:underline">Ainda não. Como registrar?</Link>
      </div>
      {st === 'erro' && <p role="alert" className="mt-2 text-xs text-accent">Não deu para salvar agora. Tente de novo em instantes.</p>}
    </div>
  );
}
