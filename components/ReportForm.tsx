'use client';

import { useEffect, useRef, useState } from 'react';
import Decodifica from './Decodifica';
import CarregandoMapa from './CarregandoMapa';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { BOLETIM, BOLETIM_IDS, CATEGORIES, CATEGORY_IDS, PERIODS, PERIOD_IDS, RELATIONS, RELATION_IDS, ehSensivel, legalOf, type CategoryId } from '@/lib/categories';
import { ACTIVE_CITY, CITIES, CITY_IDS, type CityId } from '@/lib/cities';
import { BAIRROS, BAIRRO_OUTRO } from '@/lib/bairros';
import { coletarDoNavegadorCompleto } from '@/lib/device';
import { norm, type Geocode } from '@/lib/geocode';
import { useSessionUser } from './useSessionUser';
import DatePicker from './DatePicker';
import ProximoPasso from './ProximoPasso';
import { guardarProtocolo } from './ProtocolLookup';
import { descreveAparencia } from '@/lib/aparencia';

const PickMap = dynamic(() => import('./PickMap'), {
  ssr: false,
  loading: () => <div className="relative h-72 md:h-80 baixo:h-[60dvh]"><CarregandoMapa className="rounded-b-2xl" /></div>,
});

const STEPS = ['Onde', 'O que aconteceu', 'Quando', 'Você'] as const;
type Point = { lng: number; lat: number };
type Errors = Record<string, string>;
type Status =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'done'; protocol: string; published: boolean; category: string; subtype: string; boletim: string };
type GeoState = { kind: 'idle' } | { kind: 'loading' } | { kind: 'ok'; accuracy: number } | { kind: 'error'; msg: string };
type CepState = { kind: 'idle' } | { kind: 'loading' } | { kind: 'ok'; g: Geocode } | { kind: 'error'; msg: string };
type View = { center: [number, number]; zoom: number } | null;

const maskCep = (v: string) => v.replace(/\D/g, '').slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2');
const PRECISION_TEXT = {
  rua: 'Ponto colocado na rua do CEP. Arraste o marcador se precisar ajustar.',
  bairro: 'Centralizamos no bairro do CEP. Toque no mapa para marcar o ponto.',
  cidade: 'Sem coordenadas da rua. Toque no mapa para marcar o ponto.',
} as const;
type FieldEl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function validityMessage(el: FieldEl) {
  const v = el.validity;
  if (v.valid) return '';
  if (v.valueMissing) return 'Preencha este campo.';
  if (v.tooShort) return `Escreva pelo menos ${(el as HTMLTextAreaElement).minLength} caracteres.`;
  if (v.tooLong) return `No máximo ${(el as HTMLTextAreaElement).maxLength} caracteres.`;
  if (v.customError) return el.validationMessage;
  if (v.rangeUnderflow || v.rangeOverflow) return 'Data fora do intervalo aceito.';
  return 'Valor inválido.';
}

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      {children}
      {error ? (
        <p id={`${id}-erro`} role="alert" className="mt-1.5 text-xs font-medium text-accent">{error}</p>
      ) : hint ? (
        <p id={`${id}-dica`} className="mt-1.5 text-xs leading-relaxed text-ink-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export default function ReportForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const steps = useRef<(HTMLDivElement | null)[]>([]);
  const mapBox = useRef<HTMLDivElement>(null);
  // Rastreabilidade (vai só para o painel): quando o formulário abriu, de onde veio
  // o ponto marcado e, se a pessoa tocou em "Estou no local", a leitura do GPS.
  const abertoEm = useRef<number | null>(null);
  const enviando = useRef(false);
  const pontoPor = useRef<'gps' | 'cep' | 'mapa' | undefined>(undefined);
  const gpsLido = useRef<{ lat: number; lng: number; precisao: number; dentroDaCidade: boolean } | undefined>(undefined);
  useEffect(() => {
    abertoEm.current = Date.now();
  }, []);
  const [occurredOn, setOccurredOn] = useState('');

  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [city, setCity] = useState<CityId>(ACTIVE_CITY);
  const [bairro, setBairro] = useState('');
  const [otherName, setOtherName] = useState('');
  const [pt, setPt] = useState<Point | null>(null);
  const [view, setView] = useState<View>(null);
  const [geo, setGeo] = useState<GeoState>({ kind: 'idle' });
  const [cep, setCep] = useState('');
  const [cepSt, setCepSt] = useState<CepState>({ kind: 'idle' });
  const buscaCep = useRef(0); // número de ordem da busca de CEP; só a última vale
  const sessionUser = useSessionUser();
  const [cat, setCat] = useState<CategoryId>('patrimonio');
  const [subtype, setSubtype] = useState('');
  // Com sessão aberta, o relato pode ficar fora da conta. Nos casos sensíveis já vem
  // desmarcado: num celular dividido, a conta aberta pode ser a de outra pessoa.
  const [vincularEscolha, setVincular] = useState<boolean | null>(null);
  const vincular = vincularEscolha ?? !ehSensivel(cat, subtype);
  const [st, setSt] = useState<Status>({ kind: 'idle' });
  // classe de entrada da etapa visível: pela direita ao avançar, pela esquerda ao voltar
  const [entrada, setEntrada] = useState('');
  const [copied, setCopied] = useState(false);
  const [aparencia, setAparencia] = useState<string | null>(null);


  const bairroCenter = BAIRROS.find((b) => b.name === bairro)?.center;
  const mapCenter = view?.center ?? bairroCenter ?? CITIES[city].center;
  const mapZoom = view?.zoom ?? (bairroCenter ? 15 : 13);
  const legal = legalOf(subtype);

  const clearErr = (name: string) => setErrors((prev) => { if (!prev[name]) return prev; const n = { ...prev }; delete n[name]; return n; });
  const placePoint = (p: Point, zoom: number) => { setPt(p); setView({ center: [p.lng, p.lat], zoom }); clearErr('location'); };

  // Localização do aparelho: funciona no computador e no celular (Android/iPhone); o navegador pede permissão.
  function locate() {
    if (!('geolocation' in navigator)) return setGeo({ kind: 'error', msg: 'Seu navegador não oferece localização. Marque o local no mapa.' });
    if (!window.isSecureContext) return setGeo({ kind: 'error', msg: 'A localização só funciona em conexão segura (https). Marque o local no mapa.' });
    setGeo({ kind: 'loading' });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lng: pos.coords.longitude, lat: pos.coords.latitude };
        const b = CITIES[city].bbox;
        const dentro = !(p.lat < b.minLat || p.lat > b.maxLat || p.lng < b.minLng || p.lng > b.maxLng);
        gpsLido.current = { lat: p.lat, lng: p.lng, precisao: Math.round(pos.coords.accuracy), dentroDaCidade: dentro };
        if (!dentro) {
          return setGeo({ kind: 'error', msg: `Você parece estar fora de ${CITIES[city].label}. Marque o local do acontecimento no mapa.` });
        }
        pontoPor.current = 'gps';
        placePoint(p, 16);
        setGeo({ kind: 'ok', accuracy: pos.coords.accuracy });
      },
      (e) =>
        setGeo({
          kind: 'error',
          msg: e.code === e.PERMISSION_DENIED
            ? 'Permissão negada. Libere a localização nas configurações do navegador ou marque o local no mapa.'
            : 'Não foi possível obter sua localização. Tente de novo ou marque o local no mapa.',
        }),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  }

  // CEP: endereço pela BrasilAPI, coordenada da rua pelo OpenStreetMap (ver app/api/geocode).
  // A busca dispara a cada CEP completo digitado. Sem o número de ordem abaixo, a resposta
  // de um CEP corrigido podia chegar ANTES da do CEP errado, e o formulário ficava com o
  // bairro e o ponto do CEP velho — gravando o relato no lugar errado, sem aviso nenhum.
  async function lookupCep(value = cep) {
    const digits = value.replace(/\D/g, '');
    if (digits.length !== 8) return setCepSt({ kind: 'error', msg: 'Digite os 8 números do CEP.' });
    const vez = ++buscaCep.current;
    const atual = () => vez === buscaCep.current;
    setCepSt({ kind: 'loading' });
    const r = await fetch(`/api/geocode?cep=${digits}`).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!atual()) return;
    if (!r?.ok) return setCepSt({ kind: 'error', msg: j?.error ?? 'Não foi possível consultar o CEP agora.' });
    const g = j as Geocode;
    if (!g.cityId) return setCepSt({ kind: 'error', msg: `Este CEP é de ${g.city}/${g.state}, fora da área coberta.` });
    if (!CITIES[g.cityId].active) return setCepSt({ kind: 'error', msg: `Este CEP é de ${g.city}, que ainda não está ativa. Nesta fase, só ${CITIES[city].label}.` });
    if (g.cityId !== city) setCity(g.cityId);
    const b = BAIRROS.find((x) => norm(x.name) === norm(g.neighborhood));
    if (b) setBairro(b.name);
    else if (g.neighborhood) { setBairro(BAIRRO_OUTRO); setOtherName(g.neighborhood); }
    clearErr('bairro');
    // Marca o ponto sempre que vier coordenada, não só na precisão de rua: o ponto é
    // obrigatório para continuar, e antes quem recebia precisão de bairro ficava preso
    // no passo 1 sem outro jeito de marcar além de clicar no mapa.
    if (g.lng != null && g.lat != null) {
      pontoPor.current = 'cep';
      placePoint({ lng: g.lng, lat: g.lat }, g.precision === 'rua' ? 16 : g.precision === 'bairro' ? 15 : 13);
    }
    setCepSt({ kind: 'ok', g });
  }

  function validateStep(i: number): Errors {
    const e: Errors = {};
    steps.current[i]?.querySelectorAll<FieldEl>('input, select, textarea').forEach((el) => {
      if (el.name && el.name !== 'website' && !el.checkValidity()) e[el.name] = validityMessage(el);
    });
    if (i === 0 && !e.cep && cepSt.kind !== 'ok') e.cep = 'Busque um CEP do Crato para continuar.';
    if (i === 0 && !pt) e.location = 'Marque o local aproximado no mapa.';
    return e;
  }

  function showErrors(e: Errors, i: number) {
    setErrors(e);
    setStep(i);
    const first = Object.keys(e)[0];
    requestAnimationFrame(() => {
      const target = first === 'location' ? mapBox.current : steps.current[i]?.querySelector<HTMLElement>(`[name="${first}"]`);
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (target && first !== 'location') target.focus({ preventScroll: true });
    });
  }

  function go(i: number) {
    setErrors({});
    setEntrada(i > step ? 'entra-dir' : 'entra-esq');
    setStep(i);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  function next() {
    const e = validateStep(step);
    if (Object.keys(e).length) return showErrors(e, step);
    go(step + 1);
  }

  async function onSubmit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    // Clique duplo ou Enter duplo mandava dois POSTs e publicava o mesmo relato duas vezes.
    if (enviando.current) return;
    for (let i = 0; i < STEPS.length; i++) {
      const e = validateStep(i);
      if (Object.keys(e).length) return showErrors(e, i);
    }
    enviando.current = true;
    setSt({ kind: 'sending' });
    const fd = new FormData(ev.currentTarget);
    const body = {
      city,
      cep: cep.replace(/\D/g, ''),
      neighborhood: bairro === BAIRRO_OUTRO ? otherName.trim() : bairro,
      category: fd.get('category'),
      subtype: fd.get('subtype'),
      occurred_on: occurredOn,
      period: fd.get('period'),
      description: fd.get('description'),
      relation: fd.get('relation'),
      police_report: fd.get('police_report'),
      ...(sessionUser ? { vincular } : {}),
      website: fd.get('website') ?? '',
      device: await coletarDoNavegadorCompleto({
        tempoNoFormulario: abertoEm.current ? Date.now() - abertoEm.current : undefined,
        pontoPor: pontoPor.current,
        gps: gpsLido.current,
      }),
      ...pt,
    };
    const r = await fetch('/api/reports', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (r?.ok && j?.protocol) {
      setSt({
        kind: 'done', protocol: j.protocol, published: j.status === 'publicado',
        category: String(body.category), subtype: String(body.subtype), boletim: String(body.police_report),
      });
      requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
      return;
    }
    enviando.current = false;
    setSt({ kind: 'idle' });
    const issues: { path: string; message: string }[] = j?.issues ?? [];
    if (issues.length) {
      const e: Errors = {};
      let target = step;
      let achou = false;
      for (const it of issues) {
        const name = it.path === 'lat' || it.path === 'lng' ? 'location' : it.path === 'neighborhood' ? (bairro === BAIRRO_OUTRO ? 'neighborhood_other' : 'bairro') : it.path;
        e[name] = it.message;
        const idx = name === 'location' ? 0 : steps.current.findIndex((s) => s?.querySelector(`[name="${name}"]`));
        if (idx >= 0) { target = Math.min(target, idx); achou = true; }
      }
      // erro sem campo na tela (ex.: dados do aparelho): sem isso o botão voltava e nada aparecia
      if (!achou) e.form = issues[0].message || 'Não foi possível enviar agora. Recarregue a página e tente de novo.';
      return showErrors(e, target);
    }
    setErrors({ form: j?.error ?? 'Não foi possível enviar agora. Tente de novo em instantes.' });
  }

  if (st.kind === 'done') {
    return (
      <div className="card rise grade relative mt-10 overflow-hidden p-8 text-center md:p-12" role="status">
        <span aria-hidden="true" className="anel" style={{ width: 520, animationDuration: '3s' }} />
        <span aria-hidden="true" className="anel" style={{ width: 520, animationDuration: '3s', animationDelay: '1.5s' }} />
        <span className="relative mx-auto mb-5 grid size-16 place-items-center rounded-full bg-accent/15 text-accent">
          <span aria-hidden="true" className="radar-giro" />
          <svg viewBox="0 0 24 24" className="desenha-ja size-8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle pathLength="1" cx="12" cy="12" r="9" /><path pathLength="1" d="m8 12.5 2.7 2.7L16 9.8" />
          </svg>
        </span>
        <p className="eyebrow relative">{st.published ? 'Relato publicado' : 'Relato recebido'}</p>
        <p className="relative mt-4 bg-linear-to-r from-accent to-amber bg-clip-text font-mono text-4xl font-medium tracking-[0.04em] text-transparent md:text-5xl"><Decodifica texto={st.protocol} ms={900} /></p>
        <p className="relative mx-auto mt-5 max-w-md text-sm leading-relaxed text-ink-muted">
          {st.published
            ? 'Seu relato já está no mapa, com localização generalizada e dados identificáveis mascarados. Guarde o protocolo para acompanhar.'
            : ehSensivel(st.category, st.subtype)
              ? 'Casos como este sempre passam por revisão humana antes de ir ao mapa, para proteger quem sofreu. Guarde o protocolo para acompanhar.'
              : 'A checagem automática pediu um olhar humano antes de publicar. Guarde o protocolo: ele é a única forma de acompanhar um relato enviado sem conta.'}
        </p>
        <div className="relative mt-8 flex flex-wrap justify-center gap-3">
          <button type="button" className="btn-secondary" onClick={() => navigator.clipboard?.writeText(st.protocol).then(() => setCopied(true)).catch(() => {})}>
            {copied ? 'Copiado' : 'Copiar protocolo'}
          </button>
          <Link href="/protocolo" onClick={() => guardarProtocolo(st.protocol)} className="btn-secondary">Acompanhar</Link>
          <Link href="/" className="btn-primary">Voltar ao mapa</Link>
        </div>
        <ProximoPasso category={st.category} subtype={st.subtype} boletim={st.boletim} />
      </div>
    );
  }

  const a11y = (name: string, hintId?: string) => ({
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `${name}-erro` : hintId,
  });

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      onChangeCapture={(e) => { const name = (e.target as unknown as FieldEl).name; if (name && errors[name]) setErrors((prev) => { const n = { ...prev }; delete n[name]; return n; }); }}
      noValidate
      className="card mt-10 scroll-mt-24 p-6 text-left md:p-9"
    >
      <ol className="grid grid-cols-4 gap-2" aria-label="Etapas do relato">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? 'step' : undefined}>
            {/* trilho com o preenchimento correndo da esquerda: a barra enche ao avançar */}
            <div className="h-1 overflow-hidden rounded-full bg-white/10">
              <div className={`h-full origin-left rounded-full bg-accent transition-transform duration-500 ease-out ${i <= step ? 'scale-x-100' : 'scale-x-0'}`} />
            </div>
            <span className={`mt-2 block truncate font-mono text-[10px] uppercase tracking-[0.12em] transition-colors ${i === step ? 'text-ink' : i < step ? 'text-accent' : 'text-ink-muted'}`}>
              <span className="opacity-60">0{i + 1}</span> {s}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">Passo {step + 1} de {STEPS.length} · {Math.round(((step + 1) / STEPS.length) * 100)}%</p>

      {/* Passo 1 · Onde */}
      <div ref={(n) => { steps.current[0] = n; }} hidden={step !== 0} className={`mt-2 space-y-6 ${step === 0 ? entrada : ''}`}>
        <h2 className="text-2xl font-bold tracking-[-0.02em]">Onde aconteceu?</h2>

        <Field id="cep" label="CEP do local" error={errors.cep} hint="Nesta fase só aceitamos CEPs do Crato. Não sabe o CEP exato? Use o da rua mais próxima; o ponto você ajusta no mapa.">
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              id="cep"
              name="cep"
              required
              maxLength={9}
              inputMode="numeric"
              autoComplete="off"
              value={cep}
              onChange={(e) => {
                const v = maskCep(e.target.value);
                setCep(v);
                setCepSt({ kind: 'idle' });
                if (v.replace(/\D/g, '').length === 8) lookupCep(v);
              }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); lookupCep(); } }}
              placeholder="63105-000"
              className="field !mt-0 w-44"
              {...a11y('cep', 'cep-dica')}
            />
            <button type="button" onClick={() => lookupCep()} disabled={cepSt.kind === 'loading'} className="btn-secondary !py-2.5 text-xs disabled:opacity-60">
              {cepSt.kind === 'loading' ? 'Buscando…' : 'Buscar'}
            </button>
          </div>
          {cepSt.kind === 'error' && <p role="alert" className="mt-2 text-xs font-medium text-accent">{cepSt.msg}</p>}
          {cepSt.kind === 'ok' && (
            <p className="mt-2 text-xs text-ink-muted" role="status">
              <span className="text-[#7BD389]">✓ CEP do {cepSt.g.city}.</span>{' '}
              <span className="text-ink">{[cepSt.g.street, cepSt.g.neighborhood].filter(Boolean).join(', ')}</span>
              {cepSt.g.precision ? ` — ${PRECISION_TEXT[cepSt.g.precision]}` : ' — Endereço sem coordenadas. Toque no mapa para marcar o ponto.'}
            </p>
          )}
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="city" label="Cidade" error={errors.city}>
            <select id="city" name="city" required className="field" value={city} onChange={(e) => { setCity(e.target.value as CityId); setView(null); }} {...a11y('city')}>
              {CITY_IDS.map((id) => (
                <option key={id} value={id} disabled={!CITIES[id].active}>{CITIES[id].label}{CITIES[id].active ? '' : ' · em breve'}</option>
              ))}
            </select>
          </Field>
          <Field id="bairro" label="Bairro ou localidade" error={errors.bairro} hint="Preenchido pelo CEP; ajuste se precisar.">
            <select id="bairro" name="bairro" required className="field" value={bairro} onChange={(e) => { setBairro(e.target.value); setView(null); }} {...a11y('bairro', 'bairro-dica')}>
              <option value="" disabled>Selecione</option>
              {BAIRROS.map((b) => <option key={b.name} value={b.name}>{b.name}</option>)}
              <option value={BAIRRO_OUTRO}>Outro lugar…</option>
            </select>
          </Field>
        </div>
        {bairro === BAIRRO_OUTRO && (
          <Field id="neighborhood_other" label="Qual localidade?" error={errors.neighborhood_other}>
            <input id="neighborhood_other" name="neighborhood_other" required minLength={2} maxLength={80} className="field" value={otherName} onChange={(e) => setOtherName(e.target.value)} placeholder="Ex.: Sítio Lameiro, distrito de Santa Rosa" {...a11y('neighborhood_other')} />
          </Field>
        )}

        <div ref={mapBox} className="scroll-mt-24 rounded-2xl border border-white/10 bg-white/[0.03] p-4 md:p-5">
          <p className="text-sm font-medium">Ajuste o ponto no mapa</p>
          <p className="mb-3 mt-1.5 text-xs leading-relaxed text-ink-muted">
            Toque no local aproximado ou arraste o marcador. O ponto exato fica em base privada; o mapa público mostra só a área (~100 m).
          </p>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <button type="button" onClick={locate} disabled={geo.kind === 'loading'} className="btn-secondary !py-2.5 text-xs disabled:opacity-60">
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
              </svg>
              {geo.kind === 'loading' ? 'Localizando…' : 'Estou no local: usar minha localização'}
            </button>
            <span className="text-xs text-ink-muted">Computador, Android ou iPhone: o navegador pede permissão.</span>
          </div>
          {geo.kind === 'error' && <p role="alert" className="mb-3 text-xs font-medium text-accent">{geo.msg}</p>}
          {geo.kind === 'ok' && (
            <p className="mb-3 text-xs text-[#7BD389]" role="status">
              Localização obtida (precisão de ~{Math.round(geo.accuracy)} m). Arraste o marcador se precisar ajustar.
            </p>
          )}
          <div className={`overflow-hidden rounded-2xl border transition-colors ${errors.location ? 'border-accent' : 'border-white/10'}`}>
            <PickMap center={mapCenter} zoom={mapZoom} point={pt} active={step === 0} onPick={(p) => { pontoPor.current = 'mapa'; setPt(p); clearErr('location'); }} />
          </div>
          <p className={`mt-2 text-xs ${errors.location ? 'font-medium text-accent' : 'text-ink-muted'}`} aria-live="polite">
            {errors.location ?? (pt ? `Ponto marcado (${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)}).` : 'Nenhum ponto marcado ainda.')}
          </p>
        </div>
      </div>

      {/* Passo 2 · O que aconteceu */}
      <div ref={(n) => { steps.current[1] = n; }} hidden={step !== 1} className={`mt-2 space-y-6 ${step === 1 ? entrada : ''}`}>
        <h2 className="text-2xl font-bold tracking-[-0.02em]">O que aconteceu?</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="category" label="Categoria" error={errors.category}>
            <select id="category" name="category" required className="field" value={cat} onChange={(e) => { setCat(e.target.value as CategoryId); setSubtype(''); }} {...a11y('category')}>
              {CATEGORY_IDS.map((id) => <option key={id} value={id}>{CATEGORIES[id].label}</option>)}
            </select>
          </Field>
          <Field id="subtype" label="Tipo" error={errors.subtype} hint={legal ? `Referência jurídica: ${legal}. A administração pode reclassificar.` : 'Classificação preliminar; a administração pode reclassificar.'}>
            <select id="subtype" name="subtype" required className="field" value={subtype} onChange={(e) => setSubtype(e.target.value)} {...a11y('subtype', 'subtype-dica')}>
              <option value="" disabled>Selecione</option>
              {CATEGORIES[cat].subtypes.map((s) => <option key={s.label} value={s.label}>{s.label}</option>)}
            </select>
          </Field>
        </div>
        <Field id="description" label="Descreva o fato" error={errors.description} hint="Entre 20 e 2000 caracteres. Dados que identifiquem pessoas são recusados pela checagem automática.">
          <textarea id="description" name="description" required minLength={20} maxLength={2000} rows={5} className="field" placeholder="O que você viu ou viveu, sem nomes, placas, endereços exatos ou dados de terceiros." onChange={(e) => setAparencia(descreveAparencia(e.target.value))} {...a11y('description', 'description-dica')} />
        </Field>
        {/* Aviso, não bloqueio: o relato ainda pode ser enviado, mas passa por revisão humana. */}
        <p aria-live="polite" className={aparencia ? 'rise -mt-2 rounded-2xl border border-amber/30 bg-amber/10 px-4 py-3 text-xs leading-relaxed text-ink-muted' : 'sr-only'}>
          {aparencia && (
            <>
              <span className="font-semibold text-amber">“{aparencia}”</span>: descreva o que a pessoa fez, não a cor da
              pele. Isso não ajuda a entender o fato e pode recair sobre quem não tem nada a ver. Com essa descrição, o
              relato passa por revisão antes de ir ao mapa.
            </>
          )}
        </p>

        {/* A regra tem que estar aqui, onde a pessoa escreve. Numa página que
            ninguém abre antes de relatar ela não evita um relato recusado. */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <p className="text-xs font-semibold text-ink">Antes de continuar</p>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
            Não escreva nada que identifique alguém: nome, apelido, endereço, placa ou telefone, nem de quem fez nem de
            quem sofreu. Você pode estar enganado, e acusar quem não fez nada causa um dano que não se desfaz.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-ink-muted">
            <Link href="/regras" className="text-amber hover:underline">Ver as regras do relato</Link>, com exemplo do
            que funciona e do que não funciona.
          </p>
        </div>
      </div>

      {/* Passo 3 · Quando */}
      <div ref={(n) => { steps.current[2] = n; }} hidden={step !== 2} className={`mt-2 space-y-6 ${step === 2 ? entrada : ''}`}>
        <h2 className="text-2xl font-bold tracking-[-0.02em]">Quando foi?</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="occurred_on" label="Data" error={errors.occurred_on} hint="Digite ou escolha no calendário.">
            <DatePicker id="occurred_on" name="occurred_on" value={occurredOn} onChange={setOccurredOn} min="2020-01-01" maxToday required {...a11y('occurred_on', 'occurred_on-dica')} />
          </Field>
          <Field id="period" label="Período do dia" error={errors.period}>
            <select id="period" name="period" required className="field" defaultValue="" {...a11y('period')}>
              <option value="" disabled>Selecione</option>
              {PERIOD_IDS.map((id) => <option key={id} value={id}>{PERIODS[id]}</option>)}
            </select>
          </Field>
        </div>
      </div>

      {/* Passo 4 · Você */}
      <div ref={(n) => { steps.current[3] = n; }} hidden={step !== 3} className={`mt-2 space-y-6 ${step === 3 ? entrada : ''}`}>
        <h2 className="text-2xl font-bold tracking-[-0.02em]">Sobre você</h2>
        <p className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs leading-relaxed text-ink-muted">
          {sessionUser
            ? vincular
              ? <>Relatando com a conta <span className="text-ink">{sessionUser.email}</span>. O relato fica no seu histórico; o mapa nunca mostra quem relatou.</>
              : <>Este relato <span className="text-ink">não vai ficar na conta {sessionUser.email}</span>. Guarde o protocolo: é o único jeito de acompanhar.</>
            : <>Relato anônimo. Se quiser guardar o histórico dos seus relatos, <Link href="/entrar?next=/relatar" className="text-amber hover:underline">entre</Link> ou <Link href="/cadastro" className="text-amber hover:underline">crie uma conta</Link> (opcional).</>}
        </p>
        {sessionUser && (
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" checked={vincular} onChange={(e) => setVincular(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-accent" />
            <span>
              Guardar este relato no histórico da minha conta
              <span className="mt-0.5 block text-xs text-ink-muted">Se outra pessoa usa este celular ou esta conta, deixe desmarcado.</span>
            </span>
          </label>
        )}
        <fieldset>
          <legend className="text-sm font-medium">Sua relação com o fato</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {RELATION_IDS.map((id) => (
              <label key={id} className="cursor-pointer rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-ink-muted transition-[background-color,color,border-color,transform] duration-200 active:scale-95 has-[:checked]:border-accent has-[:checked]:bg-accent has-[:checked]:font-semibold has-[:checked]:text-night has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-night">
                <input type="radio" name="relation" value={id} required className="sr-only" /> {RELATIONS[id]}
              </label>
            ))}
          </div>
          {errors.relation && <p role="alert" className="mt-1.5 text-xs font-medium text-accent">{errors.relation}</p>}
        </fieldset>

        {/* A resposta não aparece no mapa. Serve para medir quanto crime nunca
            chega à polícia — número que só um registro fora dela consegue ter. */}
        <fieldset>
          <legend className="text-sm font-medium">Houve boletim de ocorrência?</legend>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
            Esta resposta não vai para o mapa. Ela entra só na conta de quantos crimes nunca chegam à polícia.
            Não registrar não é problema nenhum aqui.
          </p>
          <div className="mt-3 space-y-2">
            {BOLETIM_IDS.map((id) => (
              <label
                key={id}
                className="flex cursor-pointer items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3 transition-colors has-[:checked]:border-accent/60 has-[:checked]:bg-accent/10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent"
              >
                <input type="radio" name="police_report" value={id} required className="mt-0.5 size-4 shrink-0 accent-accent" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{BOLETIM[id].label}</span>
                  <span className="block text-xs leading-relaxed text-ink-muted">{BOLETIM[id].hint}</span>
                </span>
              </label>
            ))}
          </div>
          {errors.police_report && <p role="alert" className="mt-1.5 text-xs font-medium text-accent">{errors.police_report}</p>}
        </fieldset>

        <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
        <label className="flex items-start gap-3 text-sm leading-relaxed text-ink-muted">
          <input
            type="checkbox" name="consent" required className="mt-1 size-4 rounded accent-accent"
            aria-invalid={errors.consent ? true : undefined}
            aria-describedby={errors.consent ? 'consent-erro' : undefined}
          />
          <span>
            Entendi que o relato é público e não substitui o boletim de ocorrência, que passa por checagem automática e pode
            ser removido pela administração, que não devo incluir dados que identifiquem pessoas, e que o site registra meu
            endereço de IP e informações do aparelho para apurar relatos falsos e abusos. Li os{' '}
            <Link href="/termos" className="text-amber hover:underline">termos de uso</Link> e a{' '}
            <Link href="/privacidade" className="text-amber hover:underline">política de privacidade</Link>.
          </span>
        </label>
        {errors.consent && <p id="consent-erro" role="alert" className="-mt-3 text-xs font-medium text-accent">Marque para continuar.</p>}
      </div>

      {errors.form && <p role="alert" className="mt-6 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm">{errors.form}</p>}

      <div className="mt-10 flex items-center justify-between gap-3">
        <button type="button" onClick={() => go(step - 1)} className={`btn-secondary ${step === 0 ? 'invisible' : ''}`}>Voltar</button>
        {step < STEPS.length - 1 ? (
          <button key="next" type="button" onClick={next} className="btn-primary">Continuar</button>
        ) : (
          <button key="submit" type="submit" disabled={st.kind === 'sending'} className="btn-primary disabled:opacity-60">
            {st.kind === 'sending' ? 'Enviando…' : 'Enviar relato'}
          </button>
        )}
      </div>
    </form>
  );
}
