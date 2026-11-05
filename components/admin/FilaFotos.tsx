'use client';

import { useCallback, useEffect, useState } from 'react';
import { AREAS, ehAreaId, tinta } from '@/lib/areas';
import EditorFoto from './EditorFoto';

type Foto = { id: string; protocol: string; area: string; subtype: string; neighborhood: string; public_summary: string | null; status_relato: string; created_at: string; largura: number; altura: number; bytes: number; ordem: number };

// Fila de fotos. Cada uma chega borrada: o moderador decide abrir (pode ser algo que
// ninguém deveria ver de surpresa). Aprovar publica na ficha; recusar apaga os bytes e
// bloqueia o mesmo arquivo; quarentena é para material ilegal (guardado sob sigilo
// para a comunicação às autoridades).
export default function FilaFotos({ aoMudar }: { aoMudar: () => void }) {
  const [itens, setItens] = useState<Foto[] | null>(null);
  const [abertas, setAbertas] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [editando, setEditando] = useState<Foto | null>(null);
  // a versão nova da imagem: o mesmo endereço, outro conteúdo (o navegador não pode reusar a antiga)
  const [versao, setVersao] = useState<Record<string, number>>({});

  const carregar = useCallback(async () => {
    const r = await fetch('/api/admin/fotos').catch(() => null);
    const d = await r?.json().catch(() => null);
    if (!r?.ok) { setMsg(d?.error ?? 'Não foi possível carregar as fotos.'); setItens([]); return; }
    setItens(d.itens);
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- busca a fila ao abrir a aba
  useEffect(() => { void carregar(); }, [carregar]);

  async function decidir(f: Foto, acao: 'aprovar' | 'recusar' | 'quarentena') {
    let motivo: string | undefined;
    if (acao === 'quarentena') {
      if (!confirm('Quarentena é para material ilegal (abuso, exploração). A foto some de tudo e fica guardada sob sigilo por 6 meses para comunicar às autoridades. Confirmar?')) return;
      motivo = 'material ilegal';
    } else if (acao === 'recusar') {
      const m = prompt('Motivo da recusa (opcional): rosto, placa, fora do assunto…');
      if (m === null) return; // Cancelar não recusa: a recusa apaga a foto para sempre
      motivo = m || undefined;
    }
    setBusy(f.id);
    const r = await fetch(`/api/admin/fotos/${f.id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ acao, motivo }) }).catch(() => null);
    setBusy('');
    if (!r?.ok) { const d = await r?.json().catch(() => null); setMsg(d?.error ?? 'Não deu certo.'); return; }
    setItens((l) => l?.filter((x) => x.id !== f.id) ?? null);
    aoMudar();
    // a fila vem de 100 em 100: quando esta acaba, busca a próxima leva (senão dizia "nenhuma" com fotos esperando)
    if (itens?.length === 1) void carregar();
  }

  if (!itens) return <div className="shimmer mt-6 h-40 rounded-2xl" />;
  const salvo = (f: Foto, aprovada: boolean) => {
    setEditando(null);
    if (aprovada) { setItens((l) => l?.filter((x) => x.id !== f.id) ?? null); aoMudar(); setMsg('Foto corrigida e publicada. O arquivo original ficou bloqueado.'); if (itens?.length === 1) void carregar(); }
    else { setVersao((v) => ({ ...v, [f.id]: (v[f.id] ?? 0) + 1 })); setMsg('Foto corrigida. Ela segue na fila até você aprovar.'); }
  };
  return (
    <div className="mt-6">
      <p className="text-sm text-ink-muted">
        Recuse foto com rosto, placa de carro, nome na placa da obra, documento, criança ou casa identificável. Na dúvida, recuse: o relato segue no ar sem ela.
      </p>
      {msg && <p role="status" className="mt-3 text-sm">{msg}</p>}
      {editando && <EditorFoto id={editando.id} aoFechar={() => setEditando(null)} aoSalvar={(a) => salvo(editando, a)} />}
      {itens.length === 0 ? <p className="mt-6 text-sm text-ink-muted">Nenhuma foto esperando moderação.</p> : (
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {itens.map((f) => {
            const aberta = abertas.has(f.id);
            const a = ehAreaId(f.area) ? AREAS[f.area] : null;
            return (
              <li key={f.id} className="card overflow-hidden">
                <button type="button" onClick={() => setAbertas((s) => new Set(s).add(f.id))} className="relative block aspect-[4/3] w-full overflow-hidden bg-black" aria-label={aberta ? 'Foto aberta' : 'Mostrar a foto'}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- imagem do painel, sem cache e sem otimização */}
                  <img src={`/api/admin/fotos/${f.id}?v=${versao[f.id] ?? 0}`} alt="" className={`size-full object-contain transition-[filter] duration-300 ${aberta ? '' : 'scale-110 blur-2xl'}`} />
                  {!aberta && <span className="absolute inset-0 grid place-items-center text-xs font-semibold">Toque para ver</span>}
                </button>
                <div className="p-4">
                  <p className="text-xs"><span className="font-semibold" style={{ color: a?.cor && tinta(a.cor) }}>{a?.curto ?? f.area}</span> · {f.subtype} · {f.neighborhood}</p>
                  <p className="mt-1 font-mono text-[0.6875rem] text-ink-muted">{f.protocol} · relato {f.status_relato} · {f.largura}×{f.altura} · {Math.round(f.bytes / 1024)} KB</p>
                  {f.public_summary && <p className="mt-2 line-clamp-3 text-xs text-ink-muted">{f.public_summary}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={!!busy || !aberta} onClick={() => decidir(f, 'aprovar')} className="btn-primary !px-3 !py-1.5 text-xs disabled:opacity-40">Aprovar</button>
                    <button type="button" disabled={!!busy || !aberta} onClick={() => setEditando(f)} className="btn-secondary !px-3 !py-1.5 text-xs disabled:opacity-40">Borrar rosto ou placa</button>
                    <button type="button" disabled={!!busy} onClick={() => decidir(f, 'recusar')} className="btn-secondary !px-3 !py-1.5 text-xs">Recusar</button>
                    <button type="button" disabled={!!busy} onClick={() => decidir(f, 'quarentena')} className="btn-secondary !px-3 !py-1.5 text-xs text-accent">Material ilegal</button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
