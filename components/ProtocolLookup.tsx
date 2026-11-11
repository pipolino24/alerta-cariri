'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { hojeNoCrato } from '@/lib/cities';
import { FORMATO_PROTOCOLO } from '@/lib/uuid';

type Result = { protocol: string; status: 'publicado' | 'retido' | 'removido'; created_at: string; moderated_at: string | null; so_mes?: boolean; area?: string; resolvido_em?: string | null; resolvido_por?: string | null; comunicado?: string | null };
type State = { kind: 'idle' } | { kind: 'loading' } | { kind: 'ok'; r: Result } | { kind: 'missing' } | { kind: 'error' };

const STATUS = {
  publicado: { title: 'Publicado no mapa', text: 'O relato está no mapa com localização generalizada. Dados identificáveis foram mascarados.', tone: 'text-ok' },
  retido: { title: 'Em revisão', text: 'Uma pessoa confere o texto e o lugar antes de publicar. Não há prazo garantido.', tone: 'text-amber' },
  removido: { title: 'Removido', text: 'Este relato não está no mapa: pode ter sido por expor alguém, por não seguir as regras ou a seu pedido. Ele continua registrado de forma privada.', tone: 'text-accent' },
} as const;
const naoVaiAoMapa = (r: Result) => r.status === 'publicado' && r.area === 'saude' && !!r.so_mes;

// Só consulta o que tem cara de protocolo. "?p=%20" ou "?p=." viravam /api/reports/,
// que é a lista do mapa, e a página quebrava ao ler um status que não existe.
// caso sensível vem só com o mês: "01/03/2026" seria uma data que não aconteceu
const quando = (iso: string, soMes?: boolean) => new Date(iso).toLocaleDateString('pt-BR', soMes ? { timeZone: 'America/Fortaleza', month: 'long', year: 'numeric' } : { timeZone: 'America/Fortaleza' });

async function lookup(p: string): Promise<State> {
  const protocolo = p.trim().toUpperCase();
  if (!FORMATO_PROTOCOLO.test(protocolo)) return { kind: 'missing' };
  // rede travada: sem limite, "Consultando…" ficava para sempre
  const r = await fetch(`/api/reports/${protocolo}`, { signal: AbortSignal.timeout?.(15_000) }).catch(() => null);
  if (!r) return { kind: 'error' };
  if (r.status === 404) return { kind: 'missing' };
  if (!r.ok) return { kind: 'error' };
  const j = await r.json().catch(() => null);
  return j && j.status in STATUS ? { kind: 'ok', r: j } : { kind: 'error' };
}

// O protocolo chega pela memória da aba, não pelo endereço: /protocolo?p=AC-… ficava no
// histórico do navegador, e num celular dividido quem abrisse o histórico via o relato.
const CHAVE = 'ac-protocolo';
export function guardarProtocolo(p: string) {
  try { sessionStorage.setItem(CHAVE, p); } catch { /* sem armazenamento: a pessoa digita */ }
}
const lerProtocolo = () => { try { return sessionStorage.getItem(CHAVE) ?? ''; } catch { return ''; } };
// apaga só depois da consulta: no modo de desenvolvimento o efeito roda duas vezes, e
// apagar na leitura deixava a segunda rodada (a que vale) sem protocolo
const esquecerProtocolo = () => { try { sessionStorage.removeItem(CHAVE); } catch { /* nada */ } };

export default function ProtocolLookup() {
  // ?p= continua valendo para link antigo, mas o site não gera mais esse link
  const doEndereco = useSearchParams().get('p') ?? '';
  const [q, setQ] = useState(doEndereco);
  const [st, setSt] = useState<State>({ kind: 'idle' });

  useEffect(() => {
    const p = doEndereco || lerProtocolo();
    if (!p) return;
    let alive = true;
    lookup(p).then((s) => { if (alive) { esquecerProtocolo(); setQ(p.toUpperCase()); setSt(s); } });
    return () => { alive = false; };
  }, [doEndereco]);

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
          placeholder="AC-XXXXXXXXXXXX"
          aria-label="Número do protocolo"
          autoComplete="off"
          spellCheck={false}
          className="field !mt-0 flex-1 font-semibold tracking-[0.08em]"
        />
        <button type="submit" className="btn-primary" disabled={st.kind === 'loading'}>{st.kind === 'loading' ? 'Consultando…' : 'Consultar'}</button>
      </form>
      {st.kind === 'ok' && (
        <div className="card rise mt-6 p-7" role="status">
          <p className="font-mono text-sm text-ink-muted">{st.r.protocol}</p>
          {/* transporte de paciente e atendimento em casa não vão ao mapa: dizer "está no mapa" seria falso */}
          <p className={`mt-3 text-2xl font-bold ${STATUS[st.r.status].tone}`}>{naoVaiAoMapa(st.r) ? 'Aceito, só no total do mês' : STATUS[st.r.status].title}</p>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            {naoVaiAoMapa(st.r) ? 'Este tipo de relato não aparece no mapa nem nas listas, para não apontar a casa de quem está doente. Ele entra só no total do mês, na página de saúde.' : STATUS[st.r.status].text}
            {st.r.status !== 'publicado' && <>{' '}Dúvida, ou quer pedir a exclusão? <Link href="/privacidade#pedido" className="font-semibold underline underline-offset-4">Fale pelo formulário de privacidade</Link>.</>}
          </p>
          <p className="mt-4 text-xs text-ink-muted">
            Enviado em {quando(st.r.created_at, st.r.so_mes)}
            {st.r.moderated_at ? ` · revisado em ${quando(st.r.moderated_at, st.r.so_mes)}` : ''}
          </p>
          {/* key: trocar de protocolo começa a caixa do zero */}
          {!st.r.area || st.r.area === 'seguranca'
            ? <MarcaDepois key={st.r.protocol} protocolo={st.r.protocol} corpo={{ police_report: 'sim' }} pergunta="Registrou o boletim de ocorrência depois?" texto="Avise aqui. Nada muda no mapa: só a taxa de quantos relatos viram boletim, que aparece somada a todos os outros." botao="Sim, registrei" feito="Anotado. O relato passa a contar como registrado na taxa de subnotificação."><Link href="/ajuda#bo" className="text-xs font-semibold text-amber underline underline-offset-4">Ainda não. Como registrar?</Link></MarcaDepois>
            : st.r.status === 'publicado' && !naoVaiAoMapa(st.r) && <>
                <Resolvido key={st.r.protocol} r={st.r} />
                {/* a tela do envio manda comunicar o órgão, e depois não havia onde dizer que foi feito */}
                {st.r.comunicado !== 'sim' && <MarcaDepois key={`a${st.r.protocol}`} protocolo={st.r.protocol} corpo={{ comunicado: 'sim' }} pergunta="Avisou o órgão depois de relatar?" texto="Avise aqui. O documento de cobrança passa a contar que o órgão já sabia." botao="Sim, já avisei" feito="Anotado. O relato passa a contar como avisado ao órgão." />}
              </>}
        </div>
      )}
      {st.kind === 'missing' && <p role="alert" className="mt-6 text-sm text-accent">Protocolo não encontrado. Ele começa com AC- e segue com letras e números, como AC-1A2B3C4D5E6F.</p>}
      {st.kind === 'error' && <p role="alert" className="mt-6 text-sm text-accent">Não foi possível consultar agora. Tente de novo em instantes.</p>}
    </div>
  );
}

// Quem relatou sem boletim pode voltar e dizer que registrou depois. É o que faz a
// taxa de subnotificação acompanhar o que acontece depois do relato, e não só o dia do envio.
// A consulta não diz se já houve boletim: quem acha um protocolo alheio não fica sabendo.
// Marcar de novo não muda nada (a rota só grava "sim").
function MarcaDepois({ protocolo, corpo, pergunta, texto, botao, feito, children }: { protocolo: string; corpo: object; pergunta: string; texto: string; botao: string; feito: string; children?: React.ReactNode }) {
  const [st, setSt] = useState<'' | 'enviando' | 'ok' | 'erro'>('');
  async function marcar() {
    setSt('enviando');
    const r = await fetch(`/api/reports/${protocolo}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout?.(15_000),
    }).catch(() => null);
    setSt(r?.ok ? 'ok' : 'erro');
  }
  if (st === 'ok') {
    return (
      <p className="mt-6 flex items-center gap-2 border-t border-white/10 pt-5 text-sm text-ink-muted">
        <svg viewBox="0 0 24 24" className="desenha-ja size-4 shrink-0 text-ok" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path pathLength="1" d="m5 12.5 4.5 4.5L19 7.5" /></svg>
        {feito}
      </p>
    );
  }
  return (
    <div className="mt-6 border-t border-white/10 pt-5">
      <p className="text-sm font-semibold">{pergunta}</p>
      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
        {texto}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={marcar} disabled={st === 'enviando'} className="btn-secondary text-xs">
          {st === 'enviando' ? 'Salvando…' : botao}
        </button>
        {children}
      </div>
      {st === 'erro' && <p role="alert" className="mt-2 text-xs text-accent">Não deu para salvar agora. Tente de novo em instantes.</p>}
    </div>
  );
}

// Serviço público: quem relatou diz que consertaram (com a data) ou que voltou a
// acontecer. O ponto continua no mapa nos dois casos, só muda de estado.
function Resolvido({ r }: { r: Result }) {
  const [quando, setQuando] = useState(r.resolvido_em ?? '');
  const [resolvido, setResolvido] = useState(!!r.resolvido_em);
  const [st, setSt] = useState<'' | 'enviando' | 'erro'>('');
  const [motivo, setMotivo] = useState('');
  const hoje = hojeNoCrato();
  async function enviar(situacao: 'resolvido' | 'aberto') {
    setSt('enviando');
    const resp = await fetch(`/api/reports/${r.protocol}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(situacao === 'resolvido' ? { situacao, resolvido_em: quando || hoje } : { situacao }),
      signal: AbortSignal.timeout?.(15_000),
    }).catch(() => null);
    // o servidor diz o motivo (resolvido pela moderação não se desfaz aqui): "tente de novo" nunca daria certo
    if (!resp?.ok) { setMotivo((await resp?.json().catch(() => null))?.error ?? ''); return setSt('erro'); }
    setSt('');
    setResolvido(situacao === 'resolvido');
    if (situacao === 'resolvido' && !quando) setQuando(hoje);
  }
  return (
    <div className="mt-6 border-t border-white/10 pt-5">
      {resolvido ? (
        <>
          <p className="flex items-center gap-2 text-sm font-semibold text-ok">
            <svg viewBox="0 0 24 24" className="desenha-ja size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path pathLength="1" d="m5 12.5 4.5 4.5L19 7.5" /></svg>
            Marcado como resolvido{quando ? ` em ${quando.split('-').reverse().join('/')}` : ''}.
          </p>
          <p className="mt-1 text-xs text-ink-muted">O ponto continua no mapa, com anel verde. Voltou a acontecer?</p>
          <button type="button" onClick={() => enviar('aberto')} disabled={st === 'enviando'} className="btn-secondary mt-3 text-xs">Voltou a acontecer</button>
        </>
      ) : (
        <>
          <p className="text-sm font-semibold">Já foi resolvido?</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">Avise quando consertarem: o mapa mostra que resolveu e quanto tempo levou.</p>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="text-xs text-ink-muted">
              Resolvido em
              <input type="date" value={quando} max={hoje} onChange={(e) => setQuando(e.target.value)} className="field !mt-1 !py-2 text-sm" />
            </label>
            <button type="button" onClick={() => enviar('resolvido')} disabled={st === 'enviando'} className="btn-primary text-xs">
              {st === 'enviando' ? 'Salvando…' : 'Sim, resolveram'}
            </button>
          </div>
        </>
      )}
      {st === 'erro' && <p role="alert" className="mt-2 text-xs text-accent">{motivo || 'Não deu para salvar agora. Tente de novo em instantes.'}</p>}
    </div>
  );
}
