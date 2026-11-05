'use client';

import { useState } from 'react';
import { AREAS, COMUNICADO, COMUNICADO_IDS, MOTIVOS_NAO, ORGAOS, RESPOSTAS_ORGAO, type AreaId, type ComunicadoId, type OrgaoId } from '@/lib/areas';
import OrgaoCartao from './OrgaoCartao';

// "Você comunicou ao órgão?" Mede quanto problema nunca chega a quem resolve, e quem
// comunicou registra a resposta. O protocolo do órgão e o motivo de não comunicar
// ficam só com a administração; canal e resposta aparecem na ficha pública.
export default function Comunicacao({ area, primeiro, erros }: { area: AreaId; primeiro: OrgaoId; erros: Record<string, string> }) {
  const [c, setC] = useState<ComunicadoId | ''>('');
  // quem responde por ESTE tipo vem primeiro: bueiro entupido destacava a Ambiental, e a tela final dizia Serviços Públicos
  const orgaos = [primeiro, ...AREAS[area].orgaos.filter((o) => o !== primeiro)];
  return (
    <fieldset>
      <legend className="text-sm font-medium">Alguém já avisou quem resolve?</legend>
      <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
        O Alerta Cariri não envia o relato a ninguém: ele mostra o problema. Quem resolve é o órgão.
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {COMUNICADO_IDS.map((id) => (
          <label key={id} className="flex cursor-pointer items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-sm transition-colors has-[:checked]:border-(--area)/60 has-[:checked]:bg-(--area)/10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-(--area)">
            <input type="radio" name="comunicado" value={id} required checked={c === id} onChange={() => setC(id)} className="size-4 shrink-0 accent-(--area)" />
            {COMUNICADO[id]}
          </label>
        ))}
      </div>
      {erros.comunicado && <p role="alert" className="mt-1.5 text-xs font-medium text-accent">{erros.comunicado}</p>}

      {c === 'sim' && (
        <div className="entra-dir mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="comunicacao.canal" className="block text-sm font-medium">Para quem?</label>
            <select id="comunicacao.canal" name="comunicacao.canal" defaultValue="" className="field">
              <option value="">Prefiro não dizer</option>
              {orgaos.map((o) => <option key={o} value={o}>{ORGAOS[o].nome}</option>)}
              <option value="outro">Outro órgão</option>
            </select>
          </div>
          <div>
            <label htmlFor="comunicacao.resposta" className="block text-sm font-medium">Teve resposta?</label>
            <select id="comunicacao.resposta" name="comunicacao.resposta" defaultValue="" className="field">
              <option value="">Prefiro não dizer</option>
              {RESPOSTAS_ORGAO.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="comunicacao.protocolo" className="block text-sm font-medium">Número de protocolo do órgão <span className="font-normal text-ink-muted">(opcional, não é publicado)</span></label>
            <input id="comunicacao.protocolo" name="comunicacao.protocolo" maxLength={40} inputMode="text" autoComplete="off" className="field" placeholder="Ex.: 2026/004521" aria-invalid={erros['comunicacao.protocolo'] ? true : undefined} aria-describedby={erros['comunicacao.protocolo'] ? 'comunicacao-protocolo-erro' : undefined} />
            {erros['comunicacao.protocolo'] && <p id="comunicacao-protocolo-erro" role="alert" className="mt-1.5 text-xs font-medium text-accent">{erros['comunicacao.protocolo']}</p>}
          </div>
        </div>
      )}

      {c === 'nao' && (
        <div className="entra-dir mt-5 space-y-4">
          <div>
            <label htmlFor="comunicacao.motivo" className="block text-sm font-medium">Por que não? <span className="font-normal text-ink-muted">(opcional, não é publicado)</span></label>
            <select id="comunicacao.motivo" name="comunicacao.motivo" defaultValue="" className="field">
              <option value="">Prefiro não dizer</option>
              {MOTIVOS_NAO.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <p className="text-xs font-semibold">Se quiser comunicar agora, comece por aqui:</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {orgaos.slice(0, 2).map((o, i) => <OrgaoCartao key={o} id={o} compacto destaque={i === 0} />)}
            </div>
          </div>
        </div>
      )}
    </fieldset>
  );
}
