'use client';

import { useState } from 'react';
import { PEDIDOS, PEDIDO_IDS, type PedidoId } from '@/lib/privacidade';

export default function PedidoPrivacidade() {
  const [kind, setKind] = useState<PedidoId>('acesso');
  const [email, setEmail] = useState('');
  const [protocol, setProtocol] = useState('');
  const [message, setMessage] = useState('');
  const [isca, setIsca] = useState('');
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState('');
  const [pronto, setPronto] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErro('');
    const r = await fetch('/api/privacidade', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind, email, protocol, message, website: isca }),
      signal: AbortSignal.timeout?.(20_000),
    }).catch(() => null);
    setBusy(false);
    if (!r?.ok) {
      const d = await r?.json().catch(() => null);
      return setErro(d?.issues?.[0]?.message ?? d?.error ?? 'Não foi possível enviar. Tente de novo em instantes.');
    }
    setPronto(true);
  }

  if (pronto) {
    return (
      <div className="card p-8">
        <p className="eyebrow">Pedido recebido</p>
        <h3 className="mt-3 text-xl font-semibold">Vamos responder no seu e-mail.</h3>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">
          O prazo da lei é de até 15 dias para pedido de acesso e portabilidade. Guarde este e-mail: {email}.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={enviar} className="card space-y-6 p-6 md:p-8">
      <div>
        <h3 className="text-xl font-semibold tracking-[-0.01em]">Fazer um pedido</h3>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          Escolha o que você precisa. Respondemos no e-mail que você informar.
        </p>
      </div>

      <fieldset>
        <legend className="text-sm font-medium">O que você quer</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {PEDIDO_IDS.map((id) => (
            <label
              key={id}
              className={`flex cursor-pointer gap-3 rounded-2xl border p-3 transition-colors ${
                kind === id ? 'border-accent/60 bg-accent/10' : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
              }`}
            >
              <input
                type="radio" name="kind" value={id} checked={kind === id}
                onChange={() => setKind(id)} className="mt-0.5 size-4 shrink-0 accent-accent"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium">{PEDIDOS[id].label}</span>
                <span className="block text-xs leading-relaxed text-ink-muted">{PEDIDOS[id].hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="pp-email" className="block text-sm font-medium">Seu e-mail</label>
          <input
            id="pp-email" type="email" required autoComplete="email" maxLength={160}
            value={email} onChange={(e) => setEmail(e.target.value)} className="field"
          />
        </div>
        <div>
          <label htmlFor="pp-protocolo" className="block text-sm font-medium">
            Protocolo do relato <span className="text-ink-muted">(se houver)</span>
          </label>
          <input
            id="pp-protocolo" maxLength={20} placeholder="AC-XXXXXXXXXXXX"
            value={protocol} onChange={(e) => setProtocol(e.target.value.toUpperCase())} className="field"
          />
        </div>
      </div>

      <div>
        <label htmlFor="pp-mensagem" className="block text-sm font-medium">
          Detalhe o pedido <span className="text-ink-muted">(opcional)</span>
        </label>
        <textarea
          id="pp-mensagem" rows={4} maxLength={2000} value={message}
          onChange={(e) => setMessage(e.target.value)} className="field"
        />
      </div>

      {/* isca anti-robô: pessoa nenhuma enxerga este campo */}
      <input
        type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" value={isca}
        onChange={(e) => setIsca(e.target.value)} className="sr-only"
      />

      {erro && <p role="alert" className="text-xs font-medium text-accent">{erro}</p>}

      <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60 sm:w-auto">
        {busy ? 'Enviando…' : 'Enviar pedido'}
      </button>
    </form>
  );
}
